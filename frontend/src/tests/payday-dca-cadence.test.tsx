/**
 * Unit & component tests for Cycle 159 Track 159B:
 * PortfolioPaydayDcaCard Payday Cadence Selector (Monthly 12× / Bi-Weekly 26× / Quarterly 4×).
 *
 * Covers:
 * - Pure helpers: `PAYDAY_CADENCE_MULTIPLIERS`, `PAYDAY_CADENCE_LABELS`,
 *   `computeAnnualizedPaydayPace` (default monthly 12× backward compatibility,
 *   biweekly 26×, quarterly 4×, HKEX board-lot/share scaling, empty/zero/invalid edge cases),
 *   and `buildPaydayDcaMarkdown` cadence + `hideMoney: true` privacy masking
 * - Component UI: `payday-cadence-bar` inside `payday-annual-pace-strip`, default active
 *   brushed-gold pill (`Monthly 12×`), live scaling for `Bi-Weekly 26×` & `Quarterly 4×`,
 *   tactile `playDeskSound("tick")` only on inactive pill clicks, `Hide $` privacy mask
 *   across all 3 cadences with zero `$`/`HK$` leaks, `Copy Payday Plan` cadence export,
 *   HKD & USD currency support, `print:hidden` & mobile-safe classes, 0-buy save_for_lot
 *   scaling, and strict zero `.al-glass` / zero `backdrop-blur` craft invariants
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildPaydayDcaMarkdown,
  computeAnnualizedPaydayPace,
  computePaydayDcaPlan,
  PAYDAY_CADENCE_LABELS,
  PAYDAY_CADENCE_MULTIPLIERS,
  PortfolioPaydayDcaCard,
  type PaydayDcaCadence,
  type PaydayDcaHoldingInput,
  type PaydayDcaPlan,
} from "@/components/PortfolioPaydayDcaCard";
import * as deskAudio from "@/lib/desk-audio";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";

const MIXED_HOLDINGS: PaydayDcaHoldingInput[] = [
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
    shares: 400,
    spotPrice: 70,
    currency: "HKD",
    boardLot: 200,
    signal: "BULLISH",
    conviction: 4,
  },
  {
    ticker: "NVDA",
    shares: 15,
    spotPrice: 150,
    currency: "USD",
    signal: "BULLISH",
    conviction: 5,
  },
  {
    ticker: "INTC",
    shares: 40,
    spotPrice: 25,
    currency: "USD",
    signal: "BEARISH",
    conviction: 2,
  },
];

const USD_HOLDINGS: PaydayDcaHoldingInput[] = [
  { ticker: "NVDA", shares: 10, spotPrice: 100, currency: "USD" },
  { ticker: "MSFT", shares: 10, spotPrice: 200, currency: "USD" },
  { ticker: "JPM", shares: 35, spotPrice: 200, currency: "USD" },
];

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

// ── 1. Pure Unit Tests (7 tests) ─────────────────────────────────────────────

describe("Payday DCA cadence pure math & Markdown helpers", () => {
  it("exports exact PAYDAY_CADENCE_MULTIPLIERS and PAYDAY_CADENCE_LABELS constants", () => {
    expect(PAYDAY_CADENCE_MULTIPLIERS).toEqual({
      monthly: 12,
      biweekly: 26,
      quarterly: 4,
    });
    expect(PAYDAY_CADENCE_LABELS).toEqual({
      monthly: "Monthly (12×)",
      biweekly: "Bi-Weekly (26×)",
      quarterly: "Quarterly (4×)",
    });
  });

  it("computeAnnualizedPaydayPace defaults to monthly (12×) when called with 1 arg while preserving strict 6-key backward compatibility", () => {
    const usdPlan = computePaydayDcaPlan({
      holdings: USD_HOLDINGS,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });

    // Legacy 1-arg call keeps exact 6-key enumerable equality
    const defaultPace = computeAnnualizedPaydayPace(usdPlan);
    expect(defaultPace).toEqual({
      annualDepositDisplay: 18_000,
      annualDeployedDisplay: 16_800,
      annualCarryOverDisplay: 1_200,
      deploymentPct: 93.3,
      buyOrdersPerMonth: 2,
      projectedAnnualOrders: 24,
    });
    expect(defaultPace.cadence).toBe("monthly");
    expect(defaultPace.depositsPerYear).toBe(12);
    expect(defaultPace.projectedAnnualShares).toBe(144); // (10 + 2) * 12
    expect(defaultPace.projectedAnnualLots).toBe(0);

    // Explicit 2-arg monthly call exposes identical values as enumerable properties
    const explicitMonthly = computeAnnualizedPaydayPace(usdPlan, "monthly");
    expect(explicitMonthly).toEqual({
      annualDepositDisplay: 18_000,
      annualDeployedDisplay: 16_800,
      annualCarryOverDisplay: 1_200,
      deploymentPct: 93.3,
      buyOrdersPerMonth: 2,
      projectedAnnualOrders: 24,
      cadence: "monthly",
      depositsPerYear: 12,
      projectedAnnualShares: 144,
      projectedAnnualLots: 0,
    });
  });

  it("computeAnnualizedPaydayPace scales deposit, deployed, carry-over residual, orders, and shares by 26× for biweekly cadence", () => {
    const usdPlan = computePaydayDcaPlan({
      holdings: USD_HOLDINGS,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });

    const biweeklyPace = computeAnnualizedPaydayPace(usdPlan, "biweekly");
    expect(biweeklyPace).toEqual({
      annualDepositDisplay: 39_000, // 1,500 * 26
      annualDeployedDisplay: 36_400, // 1,400 * 26
      annualCarryOverDisplay: 2_600, // 100 * 26
      deploymentPct: 93.3,
      buyOrdersPerMonth: 2,
      projectedAnnualOrders: 52, // 2 * 26
      cadence: "biweekly",
      depositsPerYear: 26,
      projectedAnnualShares: 312, // 12 * 26
      projectedAnnualLots: 0,
    });
  });

  it("computeAnnualizedPaydayPace scales deposit, deployed, carry-over residual, orders, and shares by 4× for quarterly cadence", () => {
    const usdPlan = computePaydayDcaPlan({
      holdings: USD_HOLDINGS,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });

    const quarterlyPace = computeAnnualizedPaydayPace(usdPlan, "quarterly");
    expect(quarterlyPace).toEqual({
      annualDepositDisplay: 6_000, // 1,500 * 4
      annualDeployedDisplay: 5_600, // 1,400 * 4
      annualCarryOverDisplay: 400, // 100 * 4
      deploymentPct: 93.3,
      buyOrdersPerMonth: 2,
      projectedAnnualOrders: 8, // 2 * 4
      cadence: "quarterly",
      depositsPerYear: 4,
      projectedAnnualShares: 48, // 12 * 4
      projectedAnnualLots: 0,
    });
  });

  it("computeAnnualizedPaydayPace scales HKEX board lots and combined HK/US shares cleanly across all 3 cadences", () => {
    const hkdCrossPlan = computePaydayDcaPlan({
      holdings: [
        {
          ticker: "1299.HK",
          shares: 200,
          spotPrice: 70,
          currency: "HKD",
          boardLot: 200,
        },
        {
          ticker: "0700.HK",
          shares: 100,
          spotPrice: 390,
          currency: "HKD",
          boardLot: 100,
        },
        { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" },
      ],
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 80,
    });

    const buyRows = hkdCrossPlan.rows.filter((r) => r.status === "buy");
    const singleShares = buyRows.reduce((sum, r) => sum + r.suggestedShares, 0);
    const singleLots = buyRows.reduce(
      (sum, r) => sum + (r.isHkex && r.suggestedLots ? r.suggestedLots : 0),
      0,
    );
    expect(singleLots).toBeGreaterThanOrEqual(1);
    expect(singleShares).toBeGreaterThan(200);

    for (const cadence of ["monthly", "biweekly", "quarterly"] as const) {
      const mult = PAYDAY_CADENCE_MULTIPLIERS[cadence];
      const pace = computeAnnualizedPaydayPace(hkdCrossPlan, cadence);
      expect(pace.cadence).toBe(cadence);
      expect(pace.depositsPerYear).toBe(mult);
      expect(pace.annualDepositDisplay).toBe(25_000 * mult);
      expect(pace.annualDeployedDisplay).toBe(
        Math.round(hkdCrossPlan.allocatedDisplay * mult * 100) / 100,
      );
      expect(pace.annualCarryOverDisplay).toBe(
        Math.round(hkdCrossPlan.unallocatedDisplay * mult * 100) / 100,
      );
      expect(pace.projectedAnnualOrders).toBe(buyRows.length * mult);
      expect(pace.projectedAnnualShares).toBe(singleShares * mult);
      expect(pace.projectedAnnualLots).toBe(singleLots * mult);
    }
  });

  it("computeAnnualizedPaydayPace handles empty plans, zero deposits, non-finite fields, and invalid runtime cadence without NaN", () => {
    const emptyPlan = computePaydayDcaPlan({
      holdings: [],
      depositDisplay: 0,
      displayCurrency: "HKD",
      fxRate: 7.78,
      strategy: "underweight",
    });

    for (const cadence of ["monthly", "biweekly", "quarterly"] as const) {
      const pace = computeAnnualizedPaydayPace(emptyPlan, cadence);
      expect(pace).toEqual({
        annualDepositDisplay: 0,
        annualDeployedDisplay: 0,
        annualCarryOverDisplay: 0,
        deploymentPct: 0,
        buyOrdersPerMonth: 0,
        projectedAnnualOrders: 0,
        cadence,
        depositsPerYear: PAYDAY_CADENCE_MULTIPLIERS[cadence],
        projectedAnnualShares: 0,
        projectedAnnualLots: 0,
      });
    }

    // Malformed non-finite plan & invalid cadence fall back safely to monthly (12×) with zero NaN
    const malformedPlan: PaydayDcaPlan = {
      strategy: "underweight",
      depositDisplay: Number.NaN,
      allocatedDisplay: -500,
      unallocatedDisplay: Number.POSITIVE_INFINITY,
      deploymentPct: Number.NaN,
      maxSingleNameCapPct: 30,
      rows: [],
    };
    const safePace = computeAnnualizedPaydayPace(
      malformedPlan,
      "weekly" as unknown as PaydayDcaCadence,
    );
    expect(safePace.cadence).toBe("monthly");
    expect(safePace.depositsPerYear).toBe(12);
    expect(safePace.annualDepositDisplay).toBe(0);
    expect(safePace.annualDeployedDisplay).toBe(0);
    expect(safePace.annualCarryOverDisplay).toBe(0);
    expect(safePace.projectedAnnualShares).toBe(0);
    expect(safePace.projectedAnnualLots).toBe(0);
  });

  it("buildPaydayDcaMarkdown reflects cadence multipliers across object & positional signatures and masks dollar values under hideMoney: true", () => {
    const plan = computePaydayDcaPlan({
      holdings: MIXED_HOLDINGS,
      depositDisplay: 35_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 60,
    });
    const fixedDate = new Date("2026-12-24T08:00:00Z");

    const biweeklyPace = computeAnnualizedPaydayPace(plan, "biweekly");
    const biweeklyMd = buildPaydayDcaMarkdown({
      plan,
      displayPrefix: "HK$",
      brokerLabel: "IBKR",
      now: fixedDate,
      cadence: "biweekly",
    });
    expect(biweeklyMd).toContain("Bi-Weekly (26×)");
    expect(biweeklyMd).toContain("HK$910,000"); // 35,000 * 26
    expect(biweeklyMd).toContain(`${biweeklyPace.projectedAnnualOrders} buys/yr`);

    const quarterlyPace = computeAnnualizedPaydayPace(plan, "quarterly");
    const quarterlyPosMd = buildPaydayDcaMarkdown(
      plan,
      "HK$",
      "IBKR",
      fixedDate,
      { cadence: "quarterly" },
    );
    expect(quarterlyPosMd).toContain("Quarterly (4×)");
    expect(quarterlyPosMd).toContain("HK$140,000"); // 35,000 * 4
    expect(quarterlyPosMd).toContain(
      `${quarterlyPace.projectedAnnualOrders} buys/yr`,
    );

    // Privacy mask across all 3 cadences leaks ZERO currency amounts while preserving cadence labels & counts
    for (const cadence of ["monthly", "biweekly", "quarterly"] as const) {
      const pace = computeAnnualizedPaydayPace(plan, cadence);
      const maskedMd = buildPaydayDcaMarkdown({
        plan,
        displayPrefix: "HK$",
        brokerLabel: "IBKR",
        now: fixedDate,
        hideMoney: true,
        cadence,
      });
      expect(maskedMd).toContain(PAYDAY_CADENCE_LABELS[cadence]);
      expect(maskedMd).toContain(
        `12-Mo Payday Pace: **[Hidden]**/yr deposit · **[Hidden]**/yr deployed (${pace.deploymentPct.toFixed(1)}%) · **${pace.projectedAnnualOrders} buys/yr** · ${PAYDAY_CADENCE_LABELS[cadence]}`,
      );
      expect(maskedMd).toContain("1 lot (200 sh)");
      expect(maskedMd).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
    }
  });
});

// ── 2. Component Tests (11 tests) ────────────────────────────────────────────

describe("PortfolioPaydayDcaCard interactive cadence selector", () => {
  it("renders payday-cadence-bar inside payday-annual-pace-strip with all 3 cadence pills and hides when deposit is 0", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    const cadenceBar = screen.getByTestId("payday-cadence-bar");
    expect(paceStrip).toContainElement(cadenceBar);

    const monthlyBtn = screen.getByTestId("payday-cadence-monthly");
    const biweeklyBtn = screen.getByTestId("payday-cadence-biweekly");
    const quarterlyBtn = screen.getByTestId("payday-cadence-quarterly");

    expect(cadenceBar).toContainElement(monthlyBtn);
    expect(cadenceBar).toContainElement(biweeklyBtn);
    expect(cadenceBar).toContainElement(quarterlyBtn);
    expect(monthlyBtn).toHaveTextContent("Monthly 12×");
    expect(biweeklyBtn).toHaveTextContent("Bi-Weekly 26×");
    expect(quarterlyBtn).toHaveTextContent("Quarterly 4×");

    // Zero deposit hides the annual pace strip & cadence bar cleanly
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "0" },
    });
    expect(
      screen.queryByTestId("payday-annual-pace-strip"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("payday-cadence-bar")).not.toBeInTheDocument();
  });

  it("defaults to Monthly 12× with aria-pressed='true' and brushed-gold active tokens while inactive pills use solid editorial tokens", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const monthlyBtn = screen.getByTestId("payday-cadence-monthly");
    const biweeklyBtn = screen.getByTestId("payday-cadence-biweekly");
    const quarterlyBtn = screen.getByTestId("payday-cadence-quarterly");

    expect(monthlyBtn).toHaveAttribute("aria-pressed", "true");
    expect(biweeklyBtn).toHaveAttribute("aria-pressed", "false");
    expect(quarterlyBtn).toHaveAttribute("aria-pressed", "false");

    // Active brushed-gold Light/Dark tokens
    expect(monthlyBtn.className).toContain("border-[var(--al-gold)]");
    expect(monthlyBtn.className).toContain("bg-[#fef9eb]");
    expect(monthlyBtn.className).toContain("text-[#7c5a00]");
    expect(monthlyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(monthlyBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive solid editorial tokens
    for (const btn of [biweeklyBtn, quarterlyBtn]) {
      expect(btn.className).toContain("border-[var(--al-outline)]");
      expect(btn.className).toContain("bg-white");
      expect(btn.className).toContain("text-[var(--al-on-surface-muted)]");
      expect(btn.className).toContain("hover:border-[var(--al-gold)]/50");
      expect(btn.className).toContain("dark:bg-[#161e2e]");
    }
  });

  it("clicking Bi-Weekly 26× scales payday-annual-deposit, payday-annual-deployed, and buys/yr live to 26×", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={USD_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    // Baseline Monthly (12×): $1,500 -> $18,000 deposit, $16,800 deployed, 24 buys/yr
    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "$18,000",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "$16,800",
    );
    expect(paceStrip).toHaveTextContent("24 buys/yr");

    // Click Bi-Weekly 26× -> $39,000 deposit, $36,400 deployed, 52 buys/yr
    const biweeklyBtn = screen.getByTestId("payday-cadence-biweekly");
    fireEvent.click(biweeklyBtn);

    expect(biweeklyBtn).toHaveAttribute("aria-pressed", "true");
    expect(biweeklyBtn.className).toContain("bg-[#fef9eb]");
    expect(screen.getByTestId("payday-cadence-monthly")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "$39,000",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "$36,400",
    );
    expect(paceStrip).toHaveTextContent("(93.3%)");
    expect(paceStrip).toHaveTextContent("52 buys/yr");
  });

  it("clicking Quarterly 4× scales payday-annual-deposit, payday-annual-deployed, and buys/yr live to 4× and switches back to Monthly 12×", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={USD_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    const quarterlyBtn = screen.getByTestId("payday-cadence-quarterly");
    const monthlyBtn = screen.getByTestId("payday-cadence-monthly");

    // Click Quarterly 4× -> $6,000 deposit, $5,600 deployed, 8 buys/yr
    fireEvent.click(quarterlyBtn);
    expect(quarterlyBtn).toHaveAttribute("aria-pressed", "true");
    expect(monthlyBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "$6,000",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "$5,600",
    );
    expect(paceStrip).toHaveTextContent("8 buys/yr");

    // Switch back to Monthly 12× -> $18,000 deposit, $16,800 deployed, 24 buys/yr
    fireEvent.click(monthlyBtn);
    expect(monthlyBtn).toHaveAttribute("aria-pressed", "true");
    expect(quarterlyBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "$18,000",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "$16,800",
    );
    expect(paceStrip).toHaveTextContent("24 buys/yr");
  });

  it("fires playDeskSound('tick') when clicking an inactive cadence pill and remains silent on active pill re-click", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={USD_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const monthlyBtn = screen.getByTestId("payday-cadence-monthly");
    const biweeklyBtn = screen.getByTestId("payday-cadence-biweekly");
    const quarterlyBtn = screen.getByTestId("payday-cadence-quarterly");

    // Re-clicking active Monthly pill -> silent
    fireEvent.click(monthlyBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Clicking inactive Bi-Weekly pill -> 1 tick
    fireEvent.click(biweeklyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Re-clicking active Bi-Weekly pill -> silent
    soundSpy.mockClear();
    fireEvent.click(biweeklyBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Clicking inactive Quarterly pill -> 1 tick
    fireEvent.click(quarterlyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Re-clicking active Quarterly pill -> silent
    soundSpy.mockClear();
    fireEvent.click(quarterlyBtn);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("respects Hide $ privacy mask across all 3 cadences with zero $/HK$ leaks while preserving % and share/lot counts", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "35000" },
    });
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));
    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));

    const expectedPlan = computePaydayDcaPlan({
      holdings: MIXED_HOLDINGS,
      depositDisplay: 35_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 60,
    });
    const aiaRow = expectedPlan.rows.find((r) => r.ticker === "1299.HK")!;
    expect(aiaRow.status).toBe("buy");

    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    const kpiGrid = screen.getByTestId("payday-kpi-grid");
    const feeFooter = screen.getByTestId("payday-fee-footer");

    const cadenceButtons: readonly [PaydayDcaCadence, string][] = [
      ["monthly", "payday-cadence-monthly"],
      ["biweekly", "payday-cadence-biweekly"],
      ["quarterly", "payday-cadence-quarterly"],
    ];

    for (const [cadence, testId] of cadenceButtons) {
      fireEvent.click(screen.getByTestId(testId));
      const expectedPace = computeAnnualizedPaydayPace(expectedPlan, cadence);

      expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
        "••••",
      );
      expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
        "••••",
      );
      expect(paceStrip).toHaveTextContent(
        `(${expectedPace.deploymentPct.toFixed(1)}%)`,
      );
      expect(paceStrip).toHaveTextContent(
        `${expectedPace.projectedAnnualOrders} buys/yr`,
      );
      expect(paceStrip.textContent).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
      expect(paceStrip.textContent).not.toContain("$");

      // KPIs, fee footer, and all allocation rows mask every $/HK$ figure while preserving share/lot counts & %
      expect(kpiGrid.textContent).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
      expect(feeFooter.textContent).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
      for (const row of expectedPlan.rows) {
        const rowEl = screen.getByTestId(`payday-row-${row.ticker}`);
        expect(rowEl.textContent).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
      }
      expect(screen.getByTestId("payday-row-1299.HK")).toHaveTextContent(
        `+${aiaRow.suggestedLots} ${aiaRow.suggestedLots === 1 ? "lot" : "lots"} (${aiaRow.suggestedShares} sh)`,
      );
    }
  });

  it("Copy Payday Plan exports Markdown reflecting active Bi-Weekly and Quarterly cadences (both open and Hide $ masked)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioPaydayDcaCard
        holdings={USD_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    // 1. Copy under Bi-Weekly 26×
    fireEvent.click(screen.getByTestId("payday-cadence-biweekly"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const biweeklyMd = copySpy.mock.calls[0][0];
    expect(biweeklyMd).toContain("Bi-Weekly (26×)");
    expect(biweeklyMd).toContain("$39,000");
    expect(biweeklyMd).toContain("$36,400");
    expect(biweeklyMd).toContain("52 buys/yr");

    // 2. Switch to Quarterly 4× + Hide $ -> masked quarterly Markdown with zero $ leaks
    fireEvent.click(screen.getByTestId("payday-cadence-quarterly"));
    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(2);
    const maskedQuarterlyMd = copySpy.mock.calls[1][0];
    expect(maskedQuarterlyMd).toContain("Quarterly (4×)");
    expect(maskedQuarterlyMd).toContain("8 buys/yr");
    expect(maskedQuarterlyMd).toContain("[Hidden]");
    expect(maskedQuarterlyMd).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
  });

  it("works cleanly across HKD & USD display currencies and preserves selected cadence across preset & currency changes", () => {
    const { rerender } = render(
      <PortfolioPaydayDcaCard
        holdings={MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    // HKD default HK$10K -> Bi-Weekly 26× = HK$260,000
    fireEvent.click(screen.getByTestId("payday-cadence-biweekly"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$260,000",
    );

    // Click HK$25K preset -> HK$650,000 at 26×
    fireEvent.click(screen.getByTestId("payday-preset-25000"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$650,000",
    );

    // Switch display currency to USD -> defaults to $1,500 and preserves Bi-Weekly 26× ($39,000)
    rerender(
      <PortfolioPaydayDcaCard
        holdings={MIXED_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );
    expect(screen.getByTestId("payday-cadence-biweekly")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "$39,000",
    );

    // Switch to Quarterly 4× in USD -> $6,000
    fireEvent.click(screen.getByTestId("payday-cadence-quarterly"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "$6,000",
    );
  });

  it("carries print:hidden, al-print-hide, and mobile-safe min-w-0 max-w-full flex-wrap classes on payday-cadence-bar", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    const cadenceBar = screen.getByTestId("payday-cadence-bar");

    expect(paceStrip.className).toContain("min-w-0");
    expect(paceStrip.className).toContain("max-w-full");
    expect(paceStrip.className).toContain("flex-wrap");

    expect(cadenceBar.className).toContain("print:hidden");
    expect(cadenceBar.className).toContain("al-print-hide");
    expect(cadenceBar.className).toContain("flex");
    expect(cadenceBar.className).toContain("min-w-0");
    expect(cadenceBar.className).toContain("max-w-full");
    expect(cadenceBar.className).toContain("flex-wrap");
    expect(cadenceBar.className).toContain("items-center");
    expect(cadenceBar.className).toContain("gap-1.5");

    for (const testId of [
      "payday-cadence-monthly",
      "payday-cadence-biweekly",
      "payday-cadence-quarterly",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
    }
  });

  it("scales annual deposit cleanly across all 3 cadences for 0-buy HKEX save_for_lot plans", () => {
    const lotConstrained: PaydayDcaHoldingInput[] = [
      {
        ticker: "0700.HK",
        shares: 100,
        spotPrice: 390,
        currency: "HKD",
        boardLot: 100,
      },
    ];

    render(
      <PortfolioPaydayDcaCard
        holdings={lotConstrained}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={100}
      />,
    );

    const paceStrip = screen.getByTestId("payday-annual-pace-strip");

    // Monthly: HK$120,000 deposit, HK$0 deployed, 0 buys/yr
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$120,000",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "HK$0",
    );
    expect(paceStrip).toHaveTextContent("0 buys/yr");

    // Bi-Weekly: HK$260,000 deposit, HK$0 deployed, 0 buys/yr
    fireEvent.click(screen.getByTestId("payday-cadence-biweekly"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$260,000",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "HK$0",
    );
    expect(paceStrip).toHaveTextContent("0 buys/yr");

    // Quarterly: HK$40,000 deposit, HK$0 deployed, 0 buys/yr
    fireEvent.click(screen.getByTestId("payday-cadence-quarterly"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$40,000",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "HK$0",
    );
    expect(paceStrip).toHaveTextContent("0 buys/yr");
  });

  it("enforces zero .al-glass and zero backdrop-blur across every cadence and privacy state", () => {
    const { container } = render(
      <PortfolioPaydayDcaCard
        holdings={MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    assertZeroGlassOrBackdropBlur(container);

    fireEvent.click(screen.getByTestId("payday-cadence-biweekly"));
    assertZeroGlassOrBackdropBlur(container);

    fireEvent.click(screen.getByTestId("payday-cadence-quarterly"));
    assertZeroGlassOrBackdropBlur(container);

    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));
    assertZeroGlassOrBackdropBlur(container);
  });
});
