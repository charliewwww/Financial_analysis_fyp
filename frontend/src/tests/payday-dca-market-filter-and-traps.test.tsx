/**
 * Unit & component tests for Cycle 188 Track 188C (204th Vitest Suite):
 * Conditional Allocation Row Filters (`All / HKEX / US` + `Buys Only (N)`) and
 * 1-Click `Arm Limit Traps (N)` (HKEX Rule 501 Tick-Snapped `-2%` Pullback
 * Entry Alerts) inside `PortfolioPaydayDcaCard`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildPaydayPullbackTrapSpecs,
  computePaydayDcaPlan,
  filterPaydayPlanRows,
  PortfolioPaydayDcaCard,
  type PaydayDcaHoldingInput,
  type PaydayDcaPlan,
  type PaydayDcaRow,
} from "@/components/PortfolioPaydayDcaCard";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import * as levelAlertsStore from "@/lib/level-alerts-store";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  getPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";

const FORBIDDEN_GLASS_CLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_PREFIX = ["backdrop", "blur"].join("-");
const FORBIDDEN_GLASS_RE = new RegExp(`\\b${FORBIDDEN_GLASS_CLASS}\\b`);
const FORBIDDEN_BLUR_RE = new RegExp(
  `\\b${FORBIDDEN_BLUR_PREFIX}(?:-[a-z0-9[\\]().]+)?(?![a-z0-9_-])`,
  "i",
);

const DUAL_MARKET_MIXED_HOLDINGS: PaydayDcaHoldingInput[] = [
  {
    ticker: "0700.HK",
    shares: 100,
    spotPrice: 395,
    currency: "HKD",
    boardLot: 100,
    signal: "BULLISH",
    conviction: 4,
  }, // 1 lot = HK$39,500 -> save_for_lot on HK$10,000
  {
    ticker: "1299.HK",
    shares: 400,
    spotPrice: 70,
    currency: "HKD",
    boardLot: 200,
    signal: "BULLISH",
    conviction: 4,
  }, // 1 lot = HK$14,000 -> save_for_lot on HK$10,000, buy on HK$30,000+
  {
    ticker: "NVDA",
    shares: 15,
    spotPrice: 149.87,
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

const DUAL_MARKET_ALL_BUY_HOLDINGS: PaydayDcaHoldingInput[] = [
  {
    ticker: "0005.HK",
    shares: 400,
    spotPrice: 75.3,
    currency: "HKD",
    boardLot: 400,
    signal: "BULLISH",
    conviction: 4,
  }, // 1 lot = HK$30,120 (~50.7% wt)
  {
    ticker: "NVDA",
    shares: 25,
    spotPrice: 150,
    currency: "USD",
    signal: "BULLISH",
    conviction: 5,
  }, // ~49.3% wt -> both buy cleanly on HK$80,000
];

const SINGLE_MARKET_ALL_BUY_HOLDINGS: PaydayDcaHoldingInput[] = [
  { ticker: "NVDA", shares: 10, spotPrice: 100, currency: "USD" },
  { ticker: "MSFT", shares: 10, spotPrice: 200, currency: "USD" },
];

const SINGLE_MARKET_MIXED_HOLDINGS: PaydayDcaHoldingInput[] = [
  { ticker: "NVDA", shares: 10, spotPrice: 100, currency: "USD" },
  { ticker: "MSFT", shares: 10, spotPrice: 200, currency: "USD" },
  { ticker: "JPM", shares: 35, spotPrice: 200, currency: "USD" }, // 70% -> capped at 50%
];

function readStoredLevelAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as LevelAlertRule[];
}

function assertSolidNonGlassDom(root: HTMLElement): void {
  expect(root.querySelector(`.${FORBIDDEN_GLASS_CLASS}`)).toBeNull();
  expect(root.innerHTML).not.toContain(FORBIDDEN_GLASS_CLASS);
  expect(root.innerHTML).not.toContain(FORBIDDEN_BLUR_PREFIX);
  const allNodes = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of allNodes) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(cls).not.toMatch(FORBIDDEN_BLUR_RE);
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearTickerNotes();
  resetPersonalRiskProfile();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearTickerNotes();
  resetPersonalRiskProfile();
});

// ── 1. Pure Helpers: filterPaydayPlanRows & buildPaydayPullbackTrapSpecs (7 tests)

describe("filterPaydayPlanRows & buildPaydayPullbackTrapSpecs pure helpers", () => {
  it("filterPaydayPlanRows is pure, non-mutating, preserves order on default/all options, and handles empty input", () => {
    const plan = computePaydayDcaPlan({
      holdings: DUAL_MARKET_MIXED_HOLDINGS,
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "underweight",
      maxSingleNameCapPct: 60,
    });
    const snapshot = [...plan.rows];

    const omitted = filterPaydayPlanRows(plan.rows);
    const explicitAll = filterPaydayPlanRows(plan.rows, {
      market: "all",
      buysOnly: false,
    });

    expect(omitted).toEqual(snapshot);
    expect(omitted).not.toBe(plan.rows);
    expect(explicitAll).toEqual(snapshot);
    expect(plan.rows).toEqual(snapshot);
    expect(filterPaydayPlanRows([])).toEqual([]);
  });

  it("filterPaydayPlanRows filters accurately by market ('hk' vs 'us') using isHkex and currency", () => {
    const plan = computePaydayDcaPlan({
      holdings: DUAL_MARKET_MIXED_HOLDINGS,
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "underweight",
      maxSingleNameCapPct: 60,
    });

    const hkRows = filterPaydayPlanRows(plan.rows, { market: "hk" });
    const usRows = filterPaydayPlanRows(plan.rows, { market: "us" });

    expect(hkRows.map((r) => r.ticker).sort()).toEqual(["0700.HK", "1299.HK"]);
    expect(usRows.map((r) => r.ticker).sort()).toEqual(["INTC", "NVDA"]);

    // Also verifies HKD currency fallback even when isHkex is false on a synthetic row
    const syntheticHkdRow: PaydayDcaRow = {
      ...plan.rows[0],
      ticker: "CUSTOM_HKD",
      currency: "HKD",
      isHkex: false,
    };
    expect(
      filterPaydayPlanRows([syntheticHkdRow], { market: "hk" }),
    ).toHaveLength(1);
    expect(
      filterPaydayPlanRows([syntheticHkdRow], { market: "us" }),
    ).toHaveLength(0);
  });

  it("filterPaydayPlanRows filters strictly by buysOnly (status === 'buy' && suggestedShares > 0) and composes with market", () => {
    const plan = computePaydayDcaPlan({
      holdings: DUAL_MARKET_MIXED_HOLDINGS,
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "conviction",
      maxSingleNameCapPct: 50,
    });

    const zeroShareBuyEdge: PaydayDcaRow = {
      ...plan.rows.find((r) => r.ticker === "NVDA")!,
      ticker: "ZERO_BUY",
      status: "buy",
      suggestedShares: 0,
    };
    const combinedRows = [...plan.rows, zeroShareBuyEdge];

    const buysOnlyRows = filterPaydayPlanRows(combinedRows, { buysOnly: true });
    expect(buysOnlyRows.length).toBeGreaterThanOrEqual(1);
    for (const row of buysOnlyRows) {
      expect(row.status).toBe("buy");
      expect(row.suggestedShares).toBeGreaterThan(0);
    }
    expect(buysOnlyRows.some((r) => r.ticker === "ZERO_BUY")).toBe(false);
    expect(buysOnlyRows.some((r) => r.ticker === "INTC")).toBe(false);

    // Composed HK + buysOnly when all HKEX names are save_for_lot on HK$10,000 -> []
    const smallPlan = computePaydayDcaPlan({
      holdings: DUAL_MARKET_MIXED_HOLDINGS,
      depositDisplay: 10_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "underweight",
      maxSingleNameCapPct: 60,
    });
    expect(
      filterPaydayPlanRows(smallPlan.rows, { market: "hk", buysOnly: true }),
    ).toEqual([]);
    expect(
      filterPaydayPlanRows(smallPlan.rows, { market: "us", buysOnly: true })
        .map((r) => r.ticker)
        .sort(),
    ).toEqual(["INTC", "NVDA"]);
  });

  it("buildPaydayPullbackTrapSpecs computes -2% pullback alerts with HKEX Rule 501 downward tick snapping and US 2-decimal rounding", () => {
    const holdings: PaydayDcaHoldingInput[] = [
      {
        ticker: "0700.HK",
        shares: 100,
        spotPrice: 395, // 395 * 0.98 = 387.1 -> HKEX 200-500 band tick 0.20 -> down to 387.0
        currency: "HKD",
        boardLot: 100,
      },
      {
        ticker: "0005.HK",
        shares: 400,
        spotPrice: 75.3, // 75.3 * 0.98 = 73.794 -> HKEX 20-100 band tick 0.05 -> down to 73.75
        currency: "HKD",
        boardLot: 400,
      },
      {
        ticker: "NVDA",
        shares: 10,
        spotPrice: 149.87, // 149.87 * 0.98 = 146.8726 -> US round2 = 146.87
        currency: "USD",
      },
      {
        ticker: "INTC",
        shares: 40,
        spotPrice: 25,
        currency: "USD",
        signal: "BEARISH",
      },
    ];

    const plan = computePaydayDcaPlan({
      holdings,
      depositDisplay: 160_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "conviction",
      maxSingleNameCapPct: 80,
    });

    const specs = buildPaydayPullbackTrapSpecs(plan, holdings);
    const byTicker = new Map(specs.map((s) => [s.ticker, s]));

    expect(specs).toHaveLength(3);
    expect(byTicker.has("INTC")).toBe(false);

    const tencent = byTicker.get("0700.HK")!;
    expect(tencent).toEqual({
      id: "0700.HK:payday_entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Payday Pullback (-2%)",
      price: 387,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 395,
    });
    expect(isValidHkexTick(tencent.price)).toBe(true);
    expect(tencent.price).toBeLessThanOrEqual(395 * 0.98);

    const hsbc = byTicker.get("0005.HK")!;
    expect(hsbc).toEqual({
      id: "0005.HK:payday_entry",
      ticker: "0005.HK",
      kind: "entry",
      label: "Payday Pullback (-2%)",
      price: 73.75,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 75.3,
    });
    expect(isValidHkexTick(hsbc.price)).toBe(true);
    expect(hsbc.price).toBeLessThanOrEqual(75.3 * 0.98);

    const nvda = byTicker.get("NVDA")!;
    expect(nvda).toEqual({
      id: "NVDA:payday_entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Payday Pullback (-2%)",
      price: 146.87,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 149.87,
    });
  });

  it("buildPaydayPullbackTrapSpecs falls back to actualSpendLocal / suggestedShares when holdings omit spot and deduplicates normalized tickers", () => {
    const basePlan = computePaydayDcaPlan({
      holdings: [
        { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" },
        {
          ticker: "1299.HK",
          shares: 200,
          spotPrice: 70,
          currency: "HKD",
          boardLot: 200,
        },
      ],
      depositDisplay: 40_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 80,
    });

    const nvdaRow = basePlan.rows.find((r) => r.ticker === "NVDA")!;
    const aiaRow = basePlan.rows.find((r) => r.ticker === "1299.HK")!;
    const planWithDuplicate: PaydayDcaPlan = {
      ...basePlan,
      rows: [
        nvdaRow,
        { ...nvdaRow, ticker: " nvda " },
        aiaRow,
      ],
    };

    // Pass empty holdings -> resolves spot from actualSpendLocal / suggestedShares
    const specs = buildPaydayPullbackTrapSpecs(planWithDuplicate, []);
    expect(specs).toHaveLength(2);

    const byTicker = new Map(specs.map((s) => [s.ticker, s]));
    expect(byTicker.get("NVDA")?.price).toBe(147); // 150 * 0.98
    expect(byTicker.get("NVDA")?.armedSpot).toBe(150);
    expect(byTicker.get("1299.HK")?.price).toBe(68.6); // 70 * 0.98 = 68.60 (valid 0.05 tick)
    expect(byTicker.get("1299.HK")?.armedSpot).toBe(70);
  });

  it("buildPaydayPullbackTrapSpecs clamps pullbackPct strictly within [0.5, 10] and falls back to 2 on non-finite input", () => {
    const holdings: PaydayDcaHoldingInput[] = [
      { ticker: "NVDA", shares: 10, spotPrice: 200, currency: "USD" },
    ];
    const plan = computePaydayDcaPlan({
      holdings,
      depositDisplay: 1_000,
      displayCurrency: "USD",
      strategy: "underweight",
      maxSingleNameCapPct: 100,
    });

    const clampedLow = buildPaydayPullbackTrapSpecs(plan, holdings, 0.1);
    expect(clampedLow[0]?.price).toBe(199); // 200 * (1 - 0.005)
    expect(clampedLow[0]?.label).toBe("Payday Pullback (-0.5%)");

    const clampedHigh = buildPaydayPullbackTrapSpecs(plan, holdings, 25);
    expect(clampedHigh[0]?.price).toBe(180); // 200 * (1 - 0.10)
    expect(clampedHigh[0]?.label).toBe("Payday Pullback (-10%)");

    const fallbackNaN = buildPaydayPullbackTrapSpecs(plan, holdings, Number.NaN);
    expect(fallbackNaN[0]?.price).toBe(196); // 200 * (1 - 0.02)
    expect(fallbackNaN[0]?.label).toBe("Payday Pullback (-2%)");
  });

  it("buildPaydayPullbackTrapSpecs returns [] when plan has zero executable buy rows", () => {
    const lotBlockedPlan = computePaydayDcaPlan({
      holdings: [
        {
          ticker: "0700.HK",
          shares: 100,
          spotPrice: 395,
          currency: "HKD",
          boardLot: 100,
        },
      ],
      depositDisplay: 10_000,
      displayCurrency: "HKD",
      strategy: "underweight",
      maxSingleNameCapPct: 100,
    });
    expect(lotBlockedPlan.rows[0]?.status).toBe("save_for_lot");
    expect(buildPaydayPullbackTrapSpecs(lotBlockedPlan, [])).toEqual([]);

    const emptyPlan = computePaydayDcaPlan({
      holdings: [],
      depositDisplay: 1_500,
      displayCurrency: "USD",
      strategy: "underweight",
    });
    expect(buildPaydayPullbackTrapSpecs(emptyPlan, [])).toEqual([]);
  });
});

// ── 2. Conditional Allocation List Controls Bar (7 tests) ────────────────────

describe("PortfolioPaydayDcaCard conditional market & buys-only allocation controls", () => {
  it("hides payday-list-controls on single-market all-buy books and renders ONLY Buys Only (N) on single-market mixed-status books", () => {
    const { rerender } = render(
      <PortfolioPaydayDcaCard
        holdings={SINGLE_MARKET_ALL_BUY_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={90}
      />,
    );

    // Single-market all-buy -> zero visual clutter
    expect(
      screen.queryByTestId("payday-list-controls"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("payday-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("payday-buys-only-btn"),
    ).not.toBeInTheDocument();

    // Single-market mixed statuses (NVDA buy, MSFT buy, JPM capped) -> shows ONLY Buys Only (2)
    rerender(
      <PortfolioPaydayDcaCard
        holdings={SINGLE_MARKET_MIXED_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    expect(screen.getByTestId("payday-list-controls")).toBeInTheDocument();
    expect(
      screen.queryByTestId("payday-market-filter"),
    ).not.toBeInTheDocument();
    const buysOnlyBtn = screen.getByTestId("payday-buys-only-btn");
    expect(buysOnlyBtn).toHaveTextContent("Buys Only (2)");
    expect(buysOnlyBtn).toHaveAttribute("aria-pressed", "false");
    expect(buysOnlyBtn).toHaveAttribute("data-active", "false");
  });

  it("renders ONLY market filter on dual-market all-buy books and BOTH market filter + Buys Only on dual-market mixed books with brushed-gold active styling", () => {
    const { rerender } = render(
      <PortfolioPaydayDcaCard
        holdings={DUAL_MARKET_ALL_BUY_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={90}
      />,
    );

    // Set deposit HK$80,000 so both 0005.HK (1 lot HK$30,120) and NVDA are "buy"
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "80000" },
    });

    expect(screen.getByTestId("payday-list-controls")).toBeInTheDocument();
    const marketGroup = screen.getByTestId("payday-market-filter");
    expect(marketGroup).toHaveAttribute("role", "group");
    expect(marketGroup).toHaveAttribute(
      "aria-label",
      "Filter payday allocations by market",
    );
    expect(screen.getByTestId("payday-market-all")).toHaveTextContent("All (2)");
    expect(screen.getByTestId("payday-market-hk")).toHaveTextContent("HKEX (1)");
    expect(screen.getByTestId("payday-market-us")).toHaveTextContent("US (1)");
    expect(
      screen.queryByTestId("payday-buys-only-btn"),
    ).not.toBeInTheDocument();

    // Dual-market mixed statuses -> renders BOTH market group and Buys Only (2)
    rerender(
      <PortfolioPaydayDcaCard
        holdings={DUAL_MARKET_MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "10000" },
    });

    const allBtn = screen.getByTestId("payday-market-all");
    expect(allBtn).toHaveTextContent("All (4)");
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("data-active", "true");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");
    expect(screen.getByTestId("payday-market-hk")).toHaveTextContent("HKEX (2)");
    expect(screen.getByTestId("payday-market-us")).toHaveTextContent("US (2)");
    expect(screen.getByTestId("payday-buys-only-btn")).toHaveTextContent(
      "Buys Only (2)",
    );
    expect(screen.queryByTestId("payday-list-count")).not.toBeInTheDocument();
  });

  it("filters rows live across All / HKEX / US, displays payday-list-count when active, and plays tick strictly on change", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={DUAL_MARKET_MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    const allBtn = screen.getByTestId("payday-market-all");
    const hkBtn = screen.getByTestId("payday-market-hk");
    const usBtn = screen.getByTestId("payday-market-us");

    // Re-clicking active All is silent
    fireEvent.click(allBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to HKEX -> plays 1 tick, shows only HKEX rows, shows Showing 2 of 4
    fireEvent.click(hkBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("data-active", "true");
    expect(hkBtn.className).toContain("bg-[#fef9eb]");
    expect(screen.getByTestId("payday-list-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(screen.getByTestId("payday-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("payday-row-1299.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("payday-row-NVDA")).not.toBeInTheDocument();
    expect(screen.queryByTestId("payday-row-INTC")).not.toBeInTheDocument();

    // Re-clicking active HKEX is silent
    soundSpy.mockClear();
    fireEvent.click(hkBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to US -> plays 1 tick, shows only US rows
    fireEvent.click(usBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("payday-list-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(screen.getByTestId("payday-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("payday-row-INTC")).toBeInTheDocument();
    expect(screen.queryByTestId("payday-row-0700.HK")).not.toBeInTheDocument();

    // Switch back to All -> plays 1 tick, hides count badge, restores all 4 rows
    soundSpy.mockClear();
    fireEvent.click(allBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("payday-list-count")).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("payday-row-NVDA")).toBeInTheDocument();
  });

  it("toggles Buys Only (N) with brushed-gold active styling, tick audio, and exact row filtering", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={DUAL_MARKET_MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    const buysBtn = screen.getByTestId("payday-buys-only-btn");
    fireEvent.click(buysBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(buysBtn).toHaveAttribute("aria-pressed", "true");
    expect(buysBtn).toHaveAttribute("data-active", "true");
    expect(buysBtn.className).toContain("border-[var(--al-gold)]");
    expect(buysBtn.className).toContain("bg-[#fef9eb]");
    expect(buysBtn.className).toContain("text-[#7c5a00]");
    expect(buysBtn.className).toContain("dark:bg-[#241d0c]");
    expect(buysBtn.className).toContain("dark:text-[#f5d57a]");
    expect(screen.getByTestId("payday-list-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(screen.getByTestId("payday-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("payday-row-INTC")).toBeInTheDocument();
    expect(screen.queryByTestId("payday-row-0700.HK")).not.toBeInTheDocument();
    expect(screen.queryByTestId("payday-row-1299.HK")).not.toBeInTheDocument();

    // Toggle OFF -> restores all 4 rows
    soundSpy.mockClear();
    fireEvent.click(buysBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(buysBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("payday-list-count")).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-row-0700.HK")).toBeInTheDocument();
  });

  it("renders graceful empty state when HKEX + Buys Only matches 0 rows and resets both filters via 1-click Reset Filters", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={DUAL_MARKET_MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    // On default HK$10,000, both HKEX rows (0700.HK, 1299.HK) are save_for_lot -> HKEX + Buys Only = 0 rows
    fireEvent.click(screen.getByTestId("payday-market-hk"));
    fireEvent.click(screen.getByTestId("payday-buys-only-btn"));

    expect(screen.getByTestId("payday-list-count")).toHaveTextContent(
      "Showing 0 of 4",
    );
    const emptyState = screen.getByTestId("payday-list-empty-state");
    expect(emptyState).toBeInTheDocument();
    expect(emptyState).toHaveAttribute("role", "status");
    const resetBtn = screen.getByTestId("payday-list-reset-btn");
    expect(resetBtn).toHaveTextContent("Reset Filters");

    soundSpy.mockClear();
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("payday-list-empty-state"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("payday-list-count")).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-market-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("payday-buys-only-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("payday-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("payday-row-NVDA")).toBeInTheDocument();
  });

  it("derives effectiveMarketFilter and effectiveBuysOnly without stale lockouts when holdings change", () => {
    const { rerender } = render(
      <PortfolioPaydayDcaCard
        holdings={DUAL_MARKET_MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    // Activate HKEX + Buys Only (currently showing 0 rows empty state)
    fireEvent.click(screen.getByTestId("payday-market-hk"));
    fireEvent.click(screen.getByTestId("payday-buys-only-btn"));
    expect(screen.getByTestId("payday-list-empty-state")).toBeInTheDocument();

    // Rerender with single-market all-buy US holdings -> derived effective filters auto-clear cleanly!
    rerender(
      <PortfolioPaydayDcaCard
        holdings={SINGLE_MARKET_ALL_BUY_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.8}
        maxSingleNameCapPct={90}
      />,
    );

    expect(
      screen.queryByTestId("payday-list-controls"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("payday-list-empty-state"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("payday-row-MSFT")).toBeInTheDocument();
  });

  it("keeps KPIs, Copy Payday Plan, Record Payday Fill, Save Note, and Arm Limit Traps operating on the FULL plan while visual row filters are active", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    upsertPortfolioHolding({
      id: "pf-1299-full",
      ticker: "1299.HK",
      shares: 200,
      avgCost: 65,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      id: "pf-nvda-full",
      ticker: "NVDA",
      shares: 10,
      avgCost: 130,
      currency: "USD",
    });

    const holdings: PaydayDcaHoldingInput[] = [
      {
        ticker: "1299.HK",
        shares: 200,
        spotPrice: 70,
        currency: "HKD",
        boardLot: 200,
      },
      { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" },
    ];

    render(
      <PortfolioPaydayDcaCard
        holdings={holdings}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={80}
      />,
    );

    // HK$25,000 + Non-Tech -> BOTH 1299.HK (1 lot = HK$14,000) and NVDA (5 sh = HK$5,850) buy
    fireEvent.click(screen.getByTestId("payday-preset-25000"));
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));

    const allocatedBefore =
      screen.getByTestId("payday-kpi-allocated").textContent;
    expect(screen.getByTestId("payday-arm-alerts-btn")).toHaveTextContent(
      "Arm 2 Limit Traps",
    );

    // Visually filter down to US only (only NVDA visible in list)
    fireEvent.click(screen.getByTestId("payday-market-us"));
    expect(screen.queryByTestId("payday-row-1299.HK")).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-row-NVDA")).toBeInTheDocument();

    // 1. KPI allocated & order count remain on the FULL plan
    expect(screen.getByTestId("payday-kpi-allocated").textContent).toBe(
      allocatedBefore,
    );
    expect(screen.getByTestId("payday-kpi-grid")).toHaveTextContent("2 orders");
    expect(screen.getByTestId("payday-arm-alerts-btn")).toHaveTextContent(
      "Arm 2 Limit Traps",
    );

    // 2. Copy Payday Plan exports BOTH 1299.HK and NVDA
    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });
    const copiedMd = copySpy.mock.calls[0][0];
    expect(copiedMd).toContain("| 1299.HK |");
    expect(copiedMd).toContain("| NVDA |");

    // 3. Save Note saves under full-plan topBuyRow (1299.HK, even though filtered out visually!)
    fireEvent.click(screen.getByTestId("payday-save-note-btn"));
    expect(getTickerNote("1299.HK")?.note).toContain("1299.HK");

    // 4. Record Payday Fill records BOTH 1299.HK and NVDA into portfolio-store
    fireEvent.click(screen.getByTestId("payday-apply-plan-btn"));
    const storedMap = new Map(
      getPortfolioState().holdings.map((h) => [h.ticker, h]),
    );
    expect(storedMap.get("1299.HK")?.shares).toBe(400);
    expect(storedMap.get("NVDA")?.shares).toBe(15);
  });
});

// ── 3. 1-Click Arm Limit Traps (N) & Editorial Craft Guards (6 tests) ────────

describe("PortfolioPaydayDcaCard 1-Click Arm Limit Traps & Editorial Craft Guards", () => {
  it("renders Arm N Limit Trap(s) with singular/plural copy when buy orders exist and hides completely when 0 buys exist", () => {
    const { rerender } = render(
      <PortfolioPaydayDcaCard
        holdings={[
          {
            ticker: "0700.HK",
            shares: 100,
            spotPrice: 395,
            currency: "HKD",
            boardLot: 100,
          },
        ]}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={100}
      />,
    );

    // Default HK$10,000 < 1 lot (HK$39,500) -> 0 buy orders -> button hidden
    expect(
      screen.queryByTestId("payday-arm-alerts-btn"),
    ).not.toBeInTheDocument();

    // Deposit HK$40,000 -> 1 buy order -> singular "Arm 1 Limit Trap"
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "40000" },
    });
    const singularBtn = screen.getByTestId("payday-arm-alerts-btn");
    expect(singularBtn).toHaveTextContent("Arm 1 Limit Trap");
    expect(singularBtn).toHaveAttribute("data-armed", "false");
    expect(singularBtn.querySelectorAll("svg")).toHaveLength(1);

    // Rerender with 2 buy orders -> plural "Arm 2 Limit Traps"
    rerender(
      <PortfolioPaydayDcaCard
        holdings={SINGLE_MARKET_MIXED_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );
    expect(screen.getByTestId("payday-arm-alerts-btn")).toHaveTextContent(
      "Arm 2 Limit Traps",
    );

    // Deposit 0 -> button hides cleanly
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "0" },
    });
    expect(
      screen.queryByTestId("payday-arm-alerts-btn"),
    ).not.toBeInTheDocument();
  });

  it("arms HKEX tick-snapped & US pullback entry alerts via upsertSingleLevelAlert, plays 'arm', and flips to solid emerald with single Check SVG and zero literal checkmarks", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const upsertSpy = vi.spyOn(levelAlertsStore, "upsertSingleLevelAlert");

    render(
      <PortfolioPaydayDcaCard
        holdings={DUAL_MARKET_ALL_BUY_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={90}
      />,
    );

    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "80000" },
    });

    const armBtn = screen.getByTestId("payday-arm-alerts-btn");
    expect(armBtn).toHaveTextContent("Arm 2 Limit Traps");

    fireEvent.click(armBtn);

    expect(upsertSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("arm");

    // Solid emerald confirmation with single Check SVG & ZERO literal ✓/✔
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveTextContent("Armed 2 Traps");
    expect(armBtn.textContent).not.toContain("✓");
    expect(armBtn.textContent).not.toContain("✔");
    expect(armBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(armBtn.className).toContain("border-emerald-600");
    expect(armBtn.className).toContain("bg-emerald-600");
    expect(armBtn.className).toContain("text-white");
    expect(armBtn.className).toContain("dark:border-emerald-500");
    expect(armBtn.className).toContain("dark:bg-emerald-500");
    expect(armBtn.className).toContain("dark:text-slate-950");

    // Stored Level Alerts match exact tick-snapped HKEX + 2-decimal US specs
    const stored = readStoredLevelAlerts();
    const byId = new Map(stored.map((item) => [item.id, item]));
    expect(stored).toHaveLength(2);

    const hsbcAlert = byId.get("0005.HK:payday_entry")!;
    expect(hsbcAlert).toMatchObject({
      id: "0005.HK:payday_entry",
      ticker: "0005.HK",
      kind: "entry",
      label: "Payday Pullback (-2%)",
      price: 73.75, // 75.3 * 0.98 = 73.794 -> snapped down to 73.75 (0.05 tick)
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 75.3,
    });
    expect(isValidHkexTick(hsbcAlert.price)).toBe(true);

    const nvdaAlert = byId.get("NVDA:payday_entry")!;
    expect(nvdaAlert).toMatchObject({
      id: "NVDA:payday_entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Payday Pullback (-2%)",
      price: 147,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 150,
    });
  });

  it("reverts armed emerald state after exactly 2000ms and clears pending arm timer cleanly on unmount", () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

      const { unmount } = render(
        <PortfolioPaydayDcaCard
          holdings={SINGLE_MARKET_ALL_BUY_HOLDINGS}
          displayCurrency="USD"
          fxRate={7.78}
          maxSingleNameCapPct={90}
        />,
      );

      const armBtn = screen.getByTestId("payday-arm-alerts-btn");
      fireEvent.click(armBtn);
      expect(armBtn).toHaveAttribute("data-armed", "true");
      expect(armBtn).toHaveTextContent("Armed 2 Traps");

      act(() => {
        vi.advanceTimersByTime(1999);
      });
      expect(armBtn).toHaveAttribute("data-armed", "true");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(armBtn).toHaveAttribute("data-armed", "false");
      expect(armBtn).toHaveTextContent("Arm 2 Limit Traps");

      // Re-arm and unmount mid-window -> clearTimeout cleans up pending timer
      clearTimeoutSpy.mockClear();
      fireEvent.click(armBtn);
      expect(armBtn).toHaveAttribute("data-armed", "true");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(4000);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("auto-resets armed confirmation immediately when trapScopeKey changes (skip, deposit, or spot price change)", () => {
    const { rerender } = render(
      <PortfolioPaydayDcaCard
        holdings={SINGLE_MARKET_ALL_BUY_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={90}
      />,
    );

    const armBtn = screen.getByTestId("payday-arm-alerts-btn");

    // 1. Arm -> skip NVDA -> trapScopeKey changes -> resets immediately to "Arm 1 Limit Trap"
    fireEvent.click(armBtn);
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveTextContent("Armed 2 Traps");

    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn).toHaveTextContent("Arm 1 Limit Trap");

    // 2. Arm singular trap -> spot price changes via rerender -> resets immediately
    fireEvent.click(armBtn);
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveTextContent("Armed 1 Trap");

    rerender(
      <PortfolioPaydayDcaCard
        holdings={[
          { ticker: "NVDA", shares: 10, spotPrice: 100, currency: "USD" },
          { ticker: "MSFT", shares: 10, spotPrice: 210, currency: "USD" },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={90}
      />,
    );
    expect(screen.getByTestId("payday-arm-alerts-btn")).toHaveAttribute(
      "data-armed",
      "false",
    );
    expect(screen.getByTestId("payday-arm-alerts-btn")).toHaveTextContent(
      "Arm 1 Limit Trap",
    );
  });

  it("upserts payday traps idempotently without removing sibling stop/target alerts and stays leak-free under Hide $ privacy mode", () => {
    // Seed existing sibling stop alert on NVDA
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop (-6%)",
      price: 94,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 100,
    });

    render(
      <PortfolioPaydayDcaCard
        holdings={SINGLE_MARKET_ALL_BUY_HOLDINGS}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={90}
      />,
    );

    // Enable Hide $ privacy mode
    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));
    const armBtn = screen.getByTestId("payday-arm-alerts-btn");
    expect(armBtn.textContent).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);

    // Arm twice -> still only 3 total alerts (NVDA:stop + NVDA:payday_entry + MSFT:payday_entry)
    fireEvent.click(armBtn);
    fireEvent.click(armBtn);

    expect(armBtn.textContent).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
    const stored = readStoredLevelAlerts();
    expect(stored).toHaveLength(3);
    expect(stored.map((a) => a.id).sort()).toEqual([
      "MSFT:payday_entry",
      "NVDA:payday_entry",
      "NVDA:stop",
    ]);
  });

  it("enforces static & rendered DOM craft guardrails: zero forbidden glass/blur tokens, zero useEffect setState, print hygiene, and mobile-safe wrap", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/PortfolioPaydayDcaCard.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    // Strict zero forbidden tokens anywhere in PortfolioPaydayDcaCard.tsx (including comments)
    expect(source).not.toContain(FORBIDDEN_GLASS_CLASS);
    expect(source).not.toContain(FORBIDDEN_BLUR_PREFIX);

    // Zero setState inside any useEffect block
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
    const useEffectBlocks =
      codeOnly.match(/useEffect\s*\([\s\S]*?\n\s*\},\s*\[[^\]]*\]\s*\);/g) ??
      [];
    expect(useEffectBlocks.length).toBeGreaterThanOrEqual(1);
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    // Rendered DOM audit across default, filtered, empty-state, and armed states
    const { container } = render(
      <PortfolioPaydayDcaCard
        holdings={DUAL_MARKET_MIXED_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    assertSolidNonGlassDom(container);

    const listControls = screen.getByTestId("payday-list-controls");
    expect(listControls.className).toContain("al-print-hide");
    expect(listControls.className).toContain("print:hidden");
    expect(listControls.className).toContain("min-w-0");
    expect(listControls.className).toContain("max-w-full");
    expect(listControls.className).toContain("flex-wrap");

    const armBtn = screen.getByTestId("payday-arm-alerts-btn");
    expect(armBtn.className).toContain("al-print-hide");
    expect(armBtn.className).toContain("print:hidden");
    expect(armBtn.className).toContain("max-w-full");

    // Empty state + Armed state DOM hygiene
    fireEvent.click(screen.getByTestId("payday-market-hk"));
    fireEvent.click(screen.getByTestId("payday-buys-only-btn"));
    fireEvent.click(armBtn);
    assertSolidNonGlassDom(container);

    const card = screen.getByTestId("portfolio-payday-dca-card");
    expect(card.textContent).not.toContain("✓✓");
    expect(card.textContent).not.toContain("✔");
  });
});
