/**
 * Unit & component tests for Cycle 171 Track 171B (155th Vitest Suite):
 * Per-Holding 1-Click `Skip` / `Include` Payday Toggle with Live Auto-Reallocation
 * and Conditional `Include All (N skipped)` Reset inside `PortfolioPaydayDcaCard`.
 *
 * Covers:
 * - Pure `computePaydayDcaPlan` with optional `excludedTickers` (`ReadonlySet<string>` | `readonly string[]`),
 *   100% parity when omitted/empty, US & HKEX board-lot auto-reallocation under cap guard,
 *   all-holdings-skipped 0-allocation edge case, and strategy interactions (`conviction`, `nontech`)
 * - `buildPaydayDcaMarkdown` skipped status & header reporting, 100% baseline parity at 0 skipped,
 *   and zero-leak `hideMoney: true` privacy masking
 * - Component UI: `payday-skip-toggle-<TICKER>` (`aria-pressed`, brushed-gold `Include`, `Skipped this payday`),
 *   conditional `payday-skip-reset-btn`, live KPI/row/pace/fee updates, `playDeskSound("tick")`,
 *   downstream sync (`Copy Payday Plan`, `Record Payday Fill` + `Undo`, `Hide $` privacy mask),
 *   derived `effectiveSkippedSet` when holdings change, and strict static/DOM zero-glass craft guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildPaydayDcaMarkdown,
  computeAnnualizedPaydayPace,
  computePaydayDcaPlan,
  PortfolioPaydayDcaCard,
  type PaydayDcaHoldingInput,
} from "@/components/PortfolioPaydayDcaCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPortfolioState,
  getPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";

const US_HOLDINGS: PaydayDcaHoldingInput[] = [
  { ticker: "NVDA", shares: 10, spotPrice: 100, currency: "USD" }, // $1,000 (10%)
  { ticker: "MSFT", shares: 10, spotPrice: 200, currency: "USD" }, // $2,000 (20%)
  { ticker: "JPM", shares: 35, spotPrice: 200, currency: "USD" }, // $7,000 (70% -> capped at 50%)
];

const MIXED_HK_US_HOLDINGS: PaydayDcaHoldingInput[] = [
  {
    ticker: "0700.HK",
    shares: 100,
    spotPrice: 390,
    currency: "HKD",
    boardLot: 100,
    signal: "BULLISH",
    conviction: 4,
  },
  {
    ticker: "1299.HK",
    shares: 200,
    spotPrice: 70,
    currency: "HKD",
    boardLot: 200,
    signal: "BULLISH",
    conviction: 4,
  },
  {
    ticker: "NVDA",
    shares: 10,
    spotPrice: 150,
    currency: "USD",
    signal: "BULLISH",
    conviction: 5,
  },
];

const MANUAL_SKIP_NOTE =
  "Skipped for this payday — budget redirected to active holdings.";

function assertZeroGlassOrBackdropBlur(root: HTMLElement): void {
  expect(root.querySelector(".al-glass")).toBeNull();
  expect(root.innerHTML).not.toContain("al-glass");
  expect(root.innerHTML).not.toContain("backdrop-blur");
  const allNodes = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of allNodes) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i);
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  resetPersonalRiskProfile();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  resetPersonalRiskProfile();
});

// ── 1. Pure Planner & Markdown Helpers (7 tests) ─────────────────────────────

describe("computePaydayDcaPlan excludedTickers & Markdown parity", () => {
  it("preserves 100% parity when excludedTickers is omitted, empty array, or empty Set (plan & Markdown)", () => {
    const fixedDate = new Date("2026-12-24T08:00:00Z");
    const baseline = computePaydayDcaPlan({
      holdings: US_HOLDINGS,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });
    const withEmptyArray = computePaydayDcaPlan({
      holdings: US_HOLDINGS,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
      excludedTickers: [],
    });
    const withEmptySet = computePaydayDcaPlan({
      holdings: US_HOLDINGS,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
      excludedTickers: new Set<string>(),
    });

    expect(withEmptyArray).toEqual(baseline);
    expect(withEmptySet).toEqual(baseline);
    expect(baseline.rows.some((r) => r.status === "skipped")).toBe(false);

    const mdBaseline = buildPaydayDcaMarkdown({
      plan: baseline,
      displayPrefix: "$",
      brokerLabel: "Futu / Moomoo",
      now: fixedDate,
    });
    const mdEmptySet = buildPaydayDcaMarkdown({
      plan: withEmptySet,
      displayPrefix: "$",
      brokerLabel: "Futu / Moomoo",
      now: fixedDate,
    });
    expect(mdEmptySet).toBe(mdBaseline);
    expect(mdBaseline).not.toContain("Skipped This Payday");
  });

  it("skips 1 US holding, redirects 100% of deposit to remaining active holdings within cap, and keeps skipped row visible", () => {
    // Baseline: NVDA gets $1,000 (10 sh), MSFT gets $500 (2 sh = $400), JPM capped (>50%)
    // Skip NVDA -> 100% of $1,500 redirects to MSFT -> 7 shares @ $200 = $1,400 ($100 leftover)
    const plan = computePaydayDcaPlan({
      holdings: US_HOLDINGS,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
      excludedTickers: ["NVDA"],
    });

    const byTicker = new Map(plan.rows.map((r) => [r.ticker, r]));
    const nvda = byTicker.get("NVDA")!;
    const msft = byTicker.get("MSFT")!;
    const jpm = byTicker.get("JPM")!;

    expect(nvda.status).toBe("skipped");
    expect(nvda.suggestedShares).toBe(0);
    expect(nvda.suggestedLots).toBeNull();
    expect(nvda.actualSpendLocal).toBe(0);
    expect(nvda.actualSpendDisplay).toBe(0);
    expect(nvda.targetBudgetDisplay).toBe(0);
    expect(nvda.lotProgressPct).toBeNull();
    expect(nvda.postBuyWeightPct).toBe(8.7); // $1,000 / $11,500
    expect(nvda.note).toBe(MANUAL_SKIP_NOTE);

    expect(msft.status).toBe("buy");
    expect(msft.targetBudgetDisplay).toBe(1_500);
    expect(msft.suggestedShares).toBe(7);
    expect(msft.actualSpendLocal).toBe(1_400);
    expect(msft.actualSpendDisplay).toBe(1_400);
    expect(msft.postBuyWeightPct).toBeLessThanOrEqual(50);

    expect(jpm.status).toBe("capped");
    expect(plan.allocatedDisplay).toBe(1_400);
    expect(plan.unallocatedDisplay).toBe(100);
  });

  it("normalizes excludedTickers across ReadonlySet and string[] (lowercase, whitespace, unknown tickers)", () => {
    const fromArray = computePaydayDcaPlan({
      holdings: MIXED_HK_US_HOLDINGS,
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 80,
      excludedTickers: [" 1299.hk ", "NON_EXISTENT", ""],
    });
    const fromSet = computePaydayDcaPlan({
      holdings: MIXED_HK_US_HOLDINGS,
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 80,
      excludedTickers: new Set(["1299.HK"]),
    });

    expect(fromArray).toEqual(fromSet);
    const aia = fromSet.rows.find((r) => r.ticker === "1299.HK")!;
    expect(aia.status).toBe("skipped");
    expect(aia.suggestedLots).toBeNull();
    expect(aia.suggestedShares).toBe(0);
  });

  it("redirects budget cleanly when skipping an HKEX holding while respecting HKEX board-lot rounding and cap guard", () => {
    // Baseline (HK$40,000, underweight, cap 90%):
    // 0700.HK (HK$39,000 current -> ~60.3%), 1299.HK (HK$14,000 -> ~21.6%), NVDA (HK$11,700 -> ~18.1%)
    // Without skipping, 0700.HK gets < HK$39,000 (save_for_lot).
    // Skipping 1299.HK & NVDA redirects all HK$40,000 to 0700.HK -> 1 full HKEX board lot (100 sh = HK$39,000)!
    const basePlan = computePaydayDcaPlan({
      holdings: MIXED_HK_US_HOLDINGS,
      depositDisplay: 40_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "underweight",
      maxSingleNameCapPct: 90,
    });
    const baseTencent = basePlan.rows.find((r) => r.ticker === "0700.HK")!;
    expect(baseTencent.status).toBe("save_for_lot");

    const redirectedToTencent = computePaydayDcaPlan({
      holdings: MIXED_HK_US_HOLDINGS,
      depositDisplay: 40_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "underweight",
      maxSingleNameCapPct: 90,
      excludedTickers: new Set(["1299.HK", "NVDA"]),
    });
    const tencentRow = redirectedToTencent.rows.find(
      (r) => r.ticker === "0700.HK",
    )!;
    expect(tencentRow.status).toBe("buy");
    expect(tencentRow.suggestedLots).toBe(1);
    expect(tencentRow.suggestedShares).toBe(100);
    expect(tencentRow.actualSpendLocal).toBe(39_000);
    expect(tencentRow.actualSpendDisplay).toBe(39_000);
    expect(redirectedToTencent.allocatedDisplay).toBe(39_000);
    expect(redirectedToTencent.unallocatedDisplay).toBe(1_000);

    // Skipping 0700.HK redirects 100% of HK$25,000 across 1299.HK (200 sh/lot) & NVDA
    const skipTencent = computePaydayDcaPlan({
      holdings: MIXED_HK_US_HOLDINGS,
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 80,
      excludedTickers: ["0700.HK"],
    });
    const skipMap = new Map(skipTencent.rows.map((r) => [r.ticker, r]));
    expect(skipMap.get("0700.HK")?.status).toBe("skipped");
    expect(skipMap.get("0700.HK")?.suggestedLots).toBeNull();
    expect(skipMap.get("1299.HK")?.status).toBe("buy");
    expect(skipMap.get("1299.HK")?.suggestedLots).toBe(1);
    expect(skipMap.get("1299.HK")?.suggestedShares).toBe(200);
    expect(skipMap.get("NVDA")?.status).toBe("buy");
    expect(skipMap.get("NVDA")?.suggestedShares).toBeGreaterThanOrEqual(5);
  });

  it("produces 0 allocated, 100% unallocated, and 0 buy rows when ALL holdings are skipped", () => {
    const plan = computePaydayDcaPlan({
      holdings: US_HOLDINGS,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
      excludedTickers: ["NVDA", "MSFT", "JPM"],
    });

    expect(plan.allocatedDisplay).toBe(0);
    expect(plan.unallocatedDisplay).toBe(1_500);
    expect(plan.deploymentPct).toBe(0);
    expect(plan.rows).toHaveLength(3);
    expect(plan.rows.filter((r) => r.status === "buy")).toHaveLength(0);

    for (const row of plan.rows) {
      expect(row.status).toBe("skipped");
      expect(row.suggestedShares).toBe(0);
      expect(row.suggestedLots).toBeNull();
      expect(row.actualSpendLocal).toBe(0);
      expect(row.actualSpendDisplay).toBe(0);
      expect(row.note).toBe(MANUAL_SKIP_NOTE);
    }

    const pace = computeAnnualizedPaydayPace(plan, "monthly");
    expect(pace.annualDepositDisplay).toBe(18_000);
    expect(pace.annualDeployedDisplay).toBe(0);
    expect(pace.annualCarryOverDisplay).toBe(18_000);
    expect(pace.projectedAnnualOrders).toBe(0);
    expect(pace.projectedAnnualShares).toBe(0);
  });

  it("handles conviction & nontech strategy fallbacks and prioritizes manual skip over capped/bearish status", () => {
    const holdings: PaydayDcaHoldingInput[] = [
      {
        ticker: "NVDA",
        shares: 10,
        spotPrice: 100,
        currency: "USD",
        signal: "BULLISH",
        conviction: 5,
      },
      {
        ticker: "INTC",
        shares: 20,
        spotPrice: 50,
        currency: "USD",
        signal: "BEARISH",
        conviction: 3,
      },
      {
        ticker: "JPM",
        shares: 40,
        spotPrice: 200,
        currency: "USD",
        signal: "BULLISH",
        conviction: 4,
      }, // $8,000 -> capped at 50%
    ];

    // Skipping the only non-bearish eligible holding (NVDA) + capped JPM in conviction mode:
    // JPM becomes "skipped" (manual skip beats capped), NVDA becomes "skipped",
    // and INTC receives the redirected deposit instead of deadlocking as skipped_bearish!
    const plan = computePaydayDcaPlan({
      holdings,
      depositDisplay: 1_000,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "conviction",
      maxSingleNameCapPct: 50,
      excludedTickers: new Set(["NVDA", "JPM"]),
    });

    const byTicker = new Map(plan.rows.map((r) => [r.ticker, r]));
    expect(byTicker.get("NVDA")?.status).toBe("skipped");
    expect(byTicker.get("JPM")?.status).toBe("skipped");
    expect(byTicker.get("INTC")?.status).toBe("buy");
    expect(byTicker.get("INTC")?.suggestedShares).toBe(20);
    expect(plan.allocatedDisplay).toBe(1_000);
  });

  it("buildPaydayDcaMarkdown marks skipped rows clearly with reallocated buy amounts and leaks zero $/HK$ under hideMoney: true", () => {
    const plan = computePaydayDcaPlan({
      holdings: US_HOLDINGS,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
      excludedTickers: ["NVDA"],
    });
    const fixedDate = new Date("2026-12-24T08:00:00Z");

    const openMd = buildPaydayDcaMarkdown({
      plan,
      displayPrefix: "$",
      brokerLabel: "IBKR",
      now: fixedDate,
    });
    expect(openMd).toContain("Skipped This Payday: **NVDA** (1 holding)");
    expect(openMd).toContain(
      `| NVDA | Semiconductors & AI Hardware | Skipped | — | — | 8.7% | ${MANUAL_SKIP_NOTE} |`,
    );
    expect(openMd).toContain("| MSFT | Software & Cloud | BUY | 7 sh | $1,400 |");

    const maskedMd = buildPaydayDcaMarkdown({
      plan,
      displayPrefix: "$",
      brokerLabel: "IBKR",
      now: fixedDate,
      hideMoney: true,
    });
    expect(maskedMd).toContain("Skipped This Payday: **NVDA** (1 holding)");
    expect(maskedMd).toContain("| Skipped |");
    expect(maskedMd).toContain("| BUY | 7 sh | [Hidden] |");
    expect(maskedMd).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
  });
});

// ── 2. Interactive Component, Downstream Sync & Guardrails (11 tests) ────────

describe("PortfolioPaydayDcaCard 1-click Skip / Include & Include All", () => {
  it("renders payday-skip-toggle-<TICKER> on every row with aria-pressed='false' and hides payday-skip-reset-btn initially", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    expect(
      screen.queryByTestId("payday-skip-reset-btn"),
    ).not.toBeInTheDocument();

    for (const h of US_HOLDINGS) {
      const row = screen.getByTestId(`payday-row-${h.ticker}`);
      const toggleBtn = screen.getByTestId(`payday-skip-toggle-${h.ticker}`);
      expect(row).toContainElement(toggleBtn);
      expect(toggleBtn).toHaveAttribute("type", "button");
      expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
      expect(toggleBtn).toHaveTextContent("Skip");
      expect(toggleBtn.className).toContain("al-print-hide");
      expect(toggleBtn.className).toContain("print:hidden");
      expect(toggleBtn.className).toContain("border-[var(--al-outline)]");
      expect(toggleBtn.className).toContain("bg-white");
      expect(toggleBtn.className).toContain("dark:bg-[#161e2e]");
    }
  });

  it("clicking Skip toggles aria-pressed='true', switches to brushed-gold Include, shows Skipped this payday, reallocates live, plays tick, and shows Include All (1 skipped)", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    // Baseline: NVDA buys +10 shares, MSFT buys +2 shares
    expect(screen.getByTestId("payday-row-NVDA")).toHaveTextContent(
      "+10 shares",
    );
    expect(screen.getByTestId("payday-row-MSFT")).toHaveTextContent(
      "+2 shares",
    );

    const nvdaToggle = screen.getByTestId("payday-skip-toggle-NVDA");
    fireEvent.click(nvdaToggle);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Skipped row status, badge, note & brushed-gold Include toggle
    const nvdaRow = screen.getByTestId("payday-row-NVDA");
    expect(nvdaRow).toHaveAttribute("data-status", "skipped");
    expect(nvdaRow).toHaveTextContent("Skipped this payday");
    expect(nvdaRow).toHaveTextContent(MANUAL_SKIP_NOTE);

    expect(nvdaToggle).toHaveAttribute("aria-pressed", "true");
    expect(nvdaToggle).toHaveTextContent("Include");
    expect(nvdaToggle.className).toContain("border-[var(--al-gold)]");
    expect(nvdaToggle.className).toContain("bg-[#fef9eb]");
    expect(nvdaToggle.className).toContain("text-[#7c5a00]");
    expect(nvdaToggle.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaToggle.className).toContain("dark:text-[#f5d57a]");

    // Remaining active holding MSFT reallocates live from +2 shares -> +7 shares ($1,400)
    const msftRow = screen.getByTestId("payday-row-MSFT");
    expect(msftRow).toHaveAttribute("data-status", "buy");
    expect(msftRow).toHaveTextContent("+7 shares");
    expect(msftRow).toHaveTextContent("$1,400");

    // Conditional reset button renders with exact count
    const resetBtn = screen.getByTestId("payday-skip-reset-btn");
    expect(resetBtn).toBeInTheDocument();
    expect(resetBtn).toHaveTextContent("Include All (1 skipped)");
    expect(resetBtn.className).toContain("border-[var(--al-gold)]");
    expect(resetBtn.className).toContain("bg-[#fef9eb]");
    expect(resetBtn.className).toContain("text-[#7c5a00]");
    expect(resetBtn.className).toContain("dark:bg-[#241d0c]");
    expect(resetBtn.className).toContain("dark:text-[#f5d57a]");
  });

  it("clicking Include on a skipped row restores original allocation, resets toggle state, plays tick, and hides Include All reset button", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const nvdaToggle = screen.getByTestId("payday-skip-toggle-NVDA");
    fireEvent.click(nvdaToggle);
    expect(screen.getByTestId("payday-row-MSFT")).toHaveTextContent(
      "+7 shares",
    );
    expect(screen.getByTestId("payday-skip-reset-btn")).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(nvdaToggle);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(nvdaToggle).toHaveAttribute("aria-pressed", "false");
    expect(nvdaToggle).toHaveTextContent("Skip");
    expect(screen.getByTestId("payday-row-NVDA")).toHaveAttribute(
      "data-status",
      "buy",
    );
    expect(screen.getByTestId("payday-row-NVDA")).toHaveTextContent(
      "+10 shares",
    );
    expect(screen.getByTestId("payday-row-MSFT")).toHaveTextContent(
      "+2 shares",
    );
    expect(
      screen.queryByTestId("payday-skip-reset-btn"),
    ).not.toBeInTheDocument();
  });

  it("updates Include All (N skipped) for multiple skips and clears all skipped tickers in 1 click via payday-skip-reset-btn", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));
    fireEvent.click(screen.getByTestId("payday-skip-toggle-MSFT"));

    const resetBtn = screen.getByTestId("payday-skip-reset-btn");
    expect(resetBtn).toHaveTextContent("Include All (2 skipped)");
    expect(screen.getByTestId("payday-row-NVDA")).toHaveAttribute(
      "data-status",
      "skipped",
    );
    expect(screen.getByTestId("payday-row-MSFT")).toHaveAttribute(
      "data-status",
      "skipped",
    );

    soundSpy.mockClear();
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("payday-skip-reset-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-row-NVDA")).toHaveAttribute(
      "data-status",
      "buy",
    );
    expect(screen.getByTestId("payday-row-NVDA")).toHaveTextContent(
      "+10 shares",
    );
    expect(screen.getByTestId("payday-row-MSFT")).toHaveAttribute(
      "data-status",
      "buy",
    );
    expect(screen.getByTestId("payday-row-MSFT")).toHaveTextContent(
      "+2 shares",
    );
  });

  it("redirects HKEX payday budget live when skipping HKEX/US rows inside PortfolioPaydayDcaCard", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={MIXED_HK_US_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={90}
      />,
    );

    // Deposit HK$40,000 -> initially 0700.HK is save_for_lot (budget split across 3 holdings)
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "40000" },
    });
    expect(screen.getByTestId("payday-row-0700.HK")).toHaveAttribute(
      "data-status",
      "save_for_lot",
    );

    // Skip 1299.HK and NVDA -> 100% of HK$40,000 redirects to 0700.HK -> 1 full HKEX lot (100 sh, HK$39,000)
    fireEvent.click(screen.getByTestId("payday-skip-toggle-1299.HK"));
    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));

    const tencentRow = screen.getByTestId("payday-row-0700.HK");
    expect(tencentRow).toHaveAttribute("data-status", "buy");
    expect(tencentRow).toHaveTextContent("+1 lot (100 sh)");
    expect(tencentRow).toHaveTextContent("HK$39,000");
    expect(screen.getByTestId("payday-annual-pace-strip")).toHaveTextContent(
      "12 buys/yr",
    );
  });

  it("disables payday-apply-plan-btn, hides payday-save-note-btn, and shows 0% deployed when ALL rows are skipped", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    expect(screen.getByTestId("payday-apply-plan-btn")).not.toBeDisabled();
    expect(screen.getByTestId("payday-save-note-btn")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));
    fireEvent.click(screen.getByTestId("payday-skip-toggle-MSFT"));
    fireEvent.click(screen.getByTestId("payday-skip-toggle-JPM"));

    expect(screen.getByTestId("payday-skip-reset-btn")).toHaveTextContent(
      "Include All (3 skipped)",
    );
    expect(screen.getByTestId("payday-apply-plan-btn")).toBeDisabled();
    expect(
      screen.queryByTestId("payday-save-note-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-kpi-grid")).toHaveTextContent(
      "0.0% deployed",
    );
    expect(screen.getByTestId("payday-kpi-grid")).toHaveTextContent("0 orders");
    expect(screen.getByTestId("payday-annual-pace-strip")).toHaveTextContent(
      "0 buys/yr",
    );
  });

  it("Copy Payday Plan exports reallocated shares & Skipped status, and matches baseline after Include All", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    // 1. Copy baseline before skipping
    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });
    const baselineMd = copySpy.mock.calls[0][0];

    // 2. Skip NVDA and copy reallocated plan
    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });
    const skippedMd = copySpy.mock.calls[1][0];
    expect(skippedMd).toContain("Skipped This Payday: **NVDA** (1 holding)");
    expect(skippedMd).toContain(
      "| NVDA | Semiconductors & AI Hardware | Skipped |",
    );
    expect(skippedMd).toContain("| MSFT | Software & Cloud | BUY | 7 sh |");

    // 3. Reset via Include All and verify copied Markdown matches baseline identically
    fireEvent.click(screen.getByTestId("payday-skip-reset-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });
    const restoredMd = copySpy.mock.calls[2][0];
    expect(restoredMd).toBe(baselineMd);
  });

  it("Record Payday Fill applies ONLY non-skipped buy rows with reallocated shares and leaves skipped holdings untouched", () => {
    upsertPortfolioHolding({
      id: "pf-nvda-skip",
      ticker: "NVDA",
      shares: 10,
      avgCost: 90,
      currency: "USD",
      thesisTag: "Compounder",
      note: "Skipped this cycle",
      addedAt: "2026-01-10T10:00:00.000Z",
    });
    upsertPortfolioHolding({
      id: "pf-msft-buy",
      ticker: "MSFT",
      shares: 10,
      avgCost: 180,
      currency: "USD",
      thesisTag: "Compounder",
      note: "Receives redirected budget",
      addedAt: "2026-01-12T10:00:00.000Z",
    });
    upsertPortfolioHolding({
      id: "pf-jpm-cap",
      ticker: "JPM",
      shares: 35,
      avgCost: 170,
      currency: "USD",
      thesisTag: "Dividend",
      note: "Capped position",
      addedAt: "2026-01-15T10:00:00.000Z",
    });

    render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    // Skip NVDA -> MSFT reallocates to +7 shares @ $200
    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));
    fireEvent.click(screen.getByTestId("payday-apply-plan-btn"));

    const afterApply = new Map(
      getPortfolioState().holdings.map((h) => [h.ticker, h]),
    );
    // NVDA (skipped) & JPM (capped) are 100% untouched
    expect(afterApply.get("NVDA")?.shares).toBe(10);
    expect(afterApply.get("NVDA")?.avgCost).toBe(90);
    expect(afterApply.get("JPM")?.shares).toBe(35);
    expect(afterApply.get("JPM")?.avgCost).toBe(170);

    // MSFT received all 7 reallocated shares: (10*180 + 7*200) / 17 = 188.24
    expect(afterApply.get("MSFT")?.shares).toBe(17);
    expect(afterApply.get("MSFT")?.avgCost).toBe(188.24);
    expect(screen.getByTestId("payday-undo-banner")).toHaveTextContent(
      "Recorded fill across 1 holding",
    );

    // Undo restores MSFT cleanly back to 10 shares @ $180
    fireEvent.click(screen.getByTestId("payday-undo-btn"));
    const afterUndo = new Map(
      getPortfolioState().holdings.map((h) => [h.ticker, h]),
    );
    expect(afterUndo.get("MSFT")?.shares).toBe(10);
    expect(afterUndo.get("MSFT")?.avgCost).toBe(180);
  });

  it("derives effectiveSkippedSet cleanly when holdings prop removes a skipped ticker (no stale count)", () => {
    const { rerender } = render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));
    expect(screen.getByTestId("payday-skip-reset-btn")).toHaveTextContent(
      "Include All (1 skipped)",
    );

    // Remove NVDA from holdings prop -> effectiveSkippedSet intersects cleanly to 0 skipped
    rerender(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS.filter((h) => h.ticker !== "NVDA")}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    expect(
      screen.queryByTestId("payday-skip-reset-btn"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("payday-row-NVDA")).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-row-MSFT")).toHaveAttribute(
      "data-status",
      "buy",
    );
  });

  it("keeps all monetary figures masked under Hide $ privacy mode across reallocated & skipped rows while Skip/Include remains usable", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    // Enable Hide $ privacy mode first, then toggle Skip/Include while masked
    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));

    const nvdaRow = screen.getByTestId("payday-row-NVDA");
    const msftRow = screen.getByTestId("payday-row-MSFT");
    const kpiGrid = screen.getByTestId("payday-kpi-grid");
    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    const feeFooter = screen.getByTestId("payday-fee-footer");

    expect(nvdaRow).toHaveAttribute("data-status", "skipped");
    expect(nvdaRow).toHaveTextContent("Skipped this payday");
    expect(msftRow).toHaveTextContent("+7 shares");
    expect(msftRow).toHaveTextContent("••••");
    expect(screen.getByTestId("payday-kpi-allocated")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("payday-kpi-unallocated")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "••••",
    );

    // Zero raw $ / HK$ leaks anywhere across KPIs, rows, pace strip, or fee footer
    for (const el of [nvdaRow, msftRow, kpiGrid, paceStrip, feeFooter]) {
      expect(el.textContent).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
    }

    // Copied Markdown while masked & skipped leaks zero dollar amounts
    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });
    const maskedMd = copySpy.mock.calls[0][0];
    expect(maskedMd).toContain("Skipped This Payday: **NVDA** (1 holding)");
    expect(maskedMd).toContain("[Hidden]");
    expect(maskedMd).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);

    // Include All works cleanly while still masked
    fireEvent.click(screen.getByTestId("payday-skip-reset-btn"));
    expect(
      screen.queryByTestId("payday-skip-reset-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-row-NVDA")).toHaveTextContent(
      "+10 shares",
    );
    expect(screen.getByTestId("payday-row-NVDA").textContent).not.toMatch(
      /(?:HK\$|US\$|\$)\s?[\d,]+/,
    );
  });

  it("enforces static & DOM craft guards: zero .al-glass, zero backdrop-blur, zero useEffect setState, mobile-safe wrap, and print:hidden", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/PortfolioPaydayDcaCard.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");

    // Static source checks: ZERO .al-glass, ZERO backdrop-blur, ZERO setState inside useEffect
    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(
      /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i,
    );
    const useEffectBlocks =
      codeOnly.match(/useEffect\s*\([\s\S]*?\n\s*\},\s*\[[^\]]*\]\s*\);/g) ??
      [];
    expect(useEffectBlocks.length).toBeGreaterThanOrEqual(1);
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    // Rendered DOM checks across active and skipped states
    const { container } = render(
      <PortfolioPaydayDcaCard
        holdings={US_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );
    assertZeroGlassOrBackdropBlur(container);

    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));
    assertZeroGlassOrBackdropBlur(container);

    const card = screen.getByTestId("portfolio-payday-dca-card");
    const resetBtn = screen.getByTestId("payday-skip-reset-btn");
    const toggleBtn = screen.getByTestId("payday-skip-toggle-NVDA");

    expect(card.textContent).not.toContain("✓✓");
    expect(card.textContent).not.toContain("✔");
    expect(resetBtn.className).toContain("al-print-hide");
    expect(resetBtn.className).toContain("print:hidden");
    expect(resetBtn.className).toContain("max-w-full");
    expect(resetBtn.parentElement?.className).toContain("min-w-0");
    expect(resetBtn.parentElement?.className).toContain("max-w-full");
    expect(resetBtn.parentElement?.className).toContain("flex-wrap");
    expect(toggleBtn.className).toContain("al-print-hide");
    expect(toggleBtn.className).toContain("print:hidden");
    expect(toggleBtn.className).toContain("max-w-full");
  });
});
