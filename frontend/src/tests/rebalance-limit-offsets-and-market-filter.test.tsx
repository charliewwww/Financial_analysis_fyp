/**
 * Unit & component tests for Cycle 189 Track 189A (205th Vitest Suite):
 * PortfolioRebalanceCard Mode-Aware 1-Click Limit Price Offset Presets
 * (+2% / +5% / +10% Trim, -2% / -5% / -8% Add with SEHK Rule 501 tick-snapping)
 * AND Conditional Dual-Market Holding Selector Filter (All / HKEX / US).
 *
 * Covers (20 tests):
 * - 7 pure unit tests: REBALANCE_LIMIT_OFFSET_PRESETS,
 *   filterRebalanceHoldingsByMarket, and computeOffsetLimitPrice (invalid
 *   guards, US 2dp rounding, HKEX Rule 501 up/down/nearest tick-snapping).
 * - 6 dual-market holding selector filter component tests: conditional hiding
 *   for single-market books, brushed-gold active styling & counts, seamless
 *   active holding auto-resolution, preserving active holding on same-market
 *   filter & tick-sound deduplication, external focusCommand coherence, and
 *   graceful fallback when a dual-market book becomes single-market.
 * - 7 mode-aware 1-click limit offset preset component tests: Trim <-> Add
 *   chip toggling, US Trim & Add live KPI/highlight updates, HKEX Rule 501
 *   tick-snapped Trim & Add offsets, manual-input matching + feedback clearing,
 *   end-to-end propagation into Copy Broker Order / Arm Alert / Apply / Hide $,
 *   and responsive / editorial surface guardrails.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  computeOffsetLimitPrice,
  filterRebalanceHoldingsByMarket,
  PortfolioRebalanceCard,
  REBALANCE_LIMIT_OFFSET_PRESETS,
  type RebalanceFocusCommand,
  type RebalanceHoldingInput,
} from "@/components/PortfolioRebalanceCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

function readLevelAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as LevelAlertRule[];
}

const NVDA_HOLDING: RebalanceHoldingInput = {
  id: "h-nvda",
  ticker: "NVDA",
  shares: 100,
  avgCost: 100,
  spotPrice: 150,
  currency: "USD",
  market: "US",
  boardLot: null,
};

const NVDA_UNDERWATER: RebalanceHoldingInput = {
  id: "h-nvda-uw",
  ticker: "NVDA",
  shares: 100,
  avgCost: 150,
  spotPrice: 120,
  currency: "USD",
  market: "US",
  boardLot: null,
};

const MSFT_HOLDING: RebalanceHoldingInput = {
  id: "h-msft",
  ticker: "MSFT",
  shares: 40,
  avgCost: 390,
  spotPrice: 440,
  currency: "USD",
  market: "US",
  boardLot: null,
};

const TENCENT_HOLDING: RebalanceHoldingInput = {
  id: "h-0700",
  ticker: "0700.HK",
  shares: 200,
  avgCost: 350,
  spotPrice: 395,
  currency: "HKD",
  market: "HKEX",
  boardLot: 100,
};

const AIA_HOLDING: RebalanceHoldingInput = {
  id: "h-1299",
  ticker: "1299.HK",
  shares: 1_000,
  avgCost: 68,
  spotPrice: 72,
  currency: "HKD",
  market: "HKEX",
  boardLot: 200,
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTickerNotes();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTickerNotes();
  resetPersonalRiskProfile();
});

// ── 1. Pure Helpers & Constants (7 tests) ────────────────────────────────────

describe("REBALANCE_LIMIT_OFFSET_PRESETS, filterRebalanceHoldingsByMarket & computeOffsetLimitPrice", () => {
  it("exports exact mode-aware trim (+2/+5/+10) and add (-2/-5/-8) limit offset presets", () => {
    expect(REBALANCE_LIMIT_OFFSET_PRESETS.trim).toEqual([2, 5, 10]);
    expect(REBALANCE_LIMIT_OFFSET_PRESETS.add).toEqual([-2, -5, -8]);
  });

  it("filters holdings cleanly by market without mutating the input array and detects .HK suffixes", () => {
    const suffixOnlyHk: RebalanceHoldingInput = {
      id: "h-9988",
      ticker: "9988.hk",
      shares: 100,
      avgCost: 85,
      spotPrice: 92,
      currency: "HKD",
      market: "US",
      boardLot: 100,
    };
    const mixed: readonly RebalanceHoldingInput[] = [
      TENCENT_HOLDING,
      NVDA_HOLDING,
      suffixOnlyHk,
      MSFT_HOLDING,
    ];

    const allCopy = filterRebalanceHoldingsByMarket(mixed, "all");
    expect(allCopy).toEqual(mixed);
    expect(allCopy).not.toBe(mixed);

    const hkOnly = filterRebalanceHoldingsByMarket(mixed, "hk");
    expect(hkOnly.map((h) => h.ticker)).toEqual(["0700.HK", "9988.hk"]);

    const usOnly = filterRebalanceHoldingsByMarket(mixed, "us");
    expect(usOnly.map((h) => h.ticker)).toEqual(["NVDA", "MSFT"]);

    // Original input remains untouched
    expect(mixed).toHaveLength(4);
    expect(filterRebalanceHoldingsByMarket([NVDA_HOLDING], "hk")).toEqual([]);
    expect(filterRebalanceHoldingsByMarket([TENCENT_HOLDING], "us")).toEqual(
      [],
    );
  });

  it("returns null from computeOffsetLimitPrice for non-positive/non-finite inputs, <= -100% offsets, or sub-cent US prices", () => {
    expect(
      computeOffsetLimitPrice({ spotPrice: 0, offsetPct: 5, isHkex: false }),
    ).toBeNull();
    expect(
      computeOffsetLimitPrice({ spotPrice: -100, offsetPct: 5, isHkex: false }),
    ).toBeNull();
    expect(
      computeOffsetLimitPrice({
        spotPrice: Number.NaN,
        offsetPct: 5,
        isHkex: true,
      }),
    ).toBeNull();
    expect(
      computeOffsetLimitPrice({
        spotPrice: Number.POSITIVE_INFINITY,
        offsetPct: 2,
        isHkex: false,
      }),
    ).toBeNull();
    expect(
      computeOffsetLimitPrice({
        spotPrice: 150,
        offsetPct: Number.NaN,
        isHkex: false,
      }),
    ).toBeNull();
    expect(
      computeOffsetLimitPrice({
        spotPrice: 150,
        offsetPct: Number.NEGATIVE_INFINITY,
        isHkex: true,
      }),
    ).toBeNull();
    expect(
      computeOffsetLimitPrice({ spotPrice: 150, offsetPct: -100, isHkex: false }),
    ).toBeNull();
    expect(
      computeOffsetLimitPrice({ spotPrice: 150, offsetPct: -120, isHkex: true }),
    ).toBeNull();
    expect(
      computeOffsetLimitPrice({
        spotPrice: 0.001,
        offsetPct: 0,
        isHkex: false,
      }),
    ).toBeNull();
  });

  it("rounds US offset limit prices cleanly to 2 decimal places across Trim, Add, and 0% offsets", () => {
    expect(
      computeOffsetLimitPrice({ spotPrice: 150, offsetPct: 2, isHkex: false }),
    ).toBe(153);
    expect(
      computeOffsetLimitPrice({ spotPrice: 150, offsetPct: 5, isHkex: false }),
    ).toBe(157.5);
    expect(
      computeOffsetLimitPrice({ spotPrice: 150, offsetPct: 10, isHkex: false }),
    ).toBe(165);
    expect(
      computeOffsetLimitPrice({ spotPrice: 150, offsetPct: -2, isHkex: false }),
    ).toBe(147);
    expect(
      computeOffsetLimitPrice({ spotPrice: 150, offsetPct: -5, isHkex: false }),
    ).toBe(142.5);
    expect(
      computeOffsetLimitPrice({ spotPrice: 150, offsetPct: -8, isHkex: false }),
    ).toBe(138);

    // Non-exact decimal prices round cleanly to 2dp
    expect(
      computeOffsetLimitPrice({
        spotPrice: 123.45,
        offsetPct: 2,
        isHkex: false,
      }),
    ).toBe(125.92);
    expect(
      computeOffsetLimitPrice({
        spotPrice: 123.45,
        offsetPct: -5,
        isHkex: false,
      }),
    ).toBe(117.28);
    expect(
      computeOffsetLimitPrice({
        spotPrice: 123.456,
        offsetPct: 0,
        isHkex: false,
      }),
    ).toBe(123.46);
  });

  it("snaps HKEX positive Trim offsets strictly UP onto official SEHK Rule 501 spread ticks across bands", () => {
    // [200, 500) band -> HK$0.20 tick
    expect(
      computeOffsetLimitPrice({ spotPrice: 395, offsetPct: 2, isHkex: true }),
    ).toBe(403); // raw 402.90 -> up 403.00
    expect(
      computeOffsetLimitPrice({ spotPrice: 395, offsetPct: 5, isHkex: true }),
    ).toBe(414.8); // raw 414.75 -> up 414.80
    expect(
      computeOffsetLimitPrice({ spotPrice: 395, offsetPct: 10, isHkex: true }),
    ).toBe(434.6); // raw 434.50 -> up 434.60

    // [20, 100) band -> HK$0.05 tick
    expect(
      computeOffsetLimitPrice({ spotPrice: 72, offsetPct: 2, isHkex: true }),
    ).toBe(73.45); // raw 73.44 -> up 73.45
    expect(
      computeOffsetLimitPrice({ spotPrice: 72, offsetPct: 5, isHkex: true }),
    ).toBe(75.6); // exact on tick

    // [0.25, 0.50) penny band -> HK$0.005 tick
    expect(
      computeOffsetLimitPrice({ spotPrice: 0.35, offsetPct: 2, isHkex: true }),
    ).toBe(0.36); // raw 0.357 -> up 0.360

    // [500, 1000) band -> HK$0.50 tick
    expect(
      computeOffsetLimitPrice({ spotPrice: 510, offsetPct: 2, isHkex: true }),
    ).toBe(520.5); // raw 520.20 -> up 520.50
  });

  it("snaps HKEX negative Add offsets strictly DOWN onto official SEHK Rule 501 spread ticks across bands", () => {
    // [200, 500) band -> HK$0.20 tick
    expect(
      computeOffsetLimitPrice({ spotPrice: 395, offsetPct: -2, isHkex: true }),
    ).toBe(387); // raw 387.10 -> down 387.00
    expect(
      computeOffsetLimitPrice({ spotPrice: 395, offsetPct: -5, isHkex: true }),
    ).toBe(375.2); // raw 375.25 -> down 375.20
    expect(
      computeOffsetLimitPrice({ spotPrice: 395, offsetPct: -8, isHkex: true }),
    ).toBe(363.4); // exact on tick

    // [20, 100) band -> HK$0.05 tick
    expect(
      computeOffsetLimitPrice({ spotPrice: 72, offsetPct: -2, isHkex: true }),
    ).toBe(70.55); // raw 70.56 -> down 70.55
    expect(
      computeOffsetLimitPrice({ spotPrice: 72, offsetPct: -8, isHkex: true }),
    ).toBe(66.2); // raw 66.24 -> down 66.20

    // [0.25, 0.50) penny band -> HK$0.005 tick
    expect(
      computeOffsetLimitPrice({ spotPrice: 0.35, offsetPct: -2, isHkex: true }),
    ).toBe(0.34); // raw 0.343 -> down 0.340

    // [500, 1000) band -> HK$0.50 tick
    expect(
      computeOffsetLimitPrice({ spotPrice: 540, offsetPct: -2, isHkex: true }),
    ).toBe(529); // raw 529.20 -> down 529.00
  });

  it("snaps HKEX 0% offsets using nearest SEHK Rule 501 spread tick", () => {
    expect(
      computeOffsetLimitPrice({
        spotPrice: 395.08,
        offsetPct: 0,
        isHkex: true,
      }),
    ).toBe(395);
    expect(
      computeOffsetLimitPrice({
        spotPrice: 395.12,
        offsetPct: 0,
        isHkex: true,
      }),
    ).toBe(395.2);
    expect(
      computeOffsetLimitPrice({
        spotPrice: 0.353,
        offsetPct: 0,
        isHkex: true,
      }),
    ).toBe(0.355);
  });
});

// ── 2. Conditional Dual-Market Holding Selector Filter (6 tests) ─────────────

describe("PortfolioRebalanceCard conditional dual-market holding selector filter", () => {
  it("hides the market filter pill bar completely for single-market US-only or HKEX-only portfolios", () => {
    const { rerender } = render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING, MSFT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    expect(
      screen.queryByTestId("rebalance-holding-market-filter"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("rebalance-holding-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("rebalance-holding-MSFT")).toBeInTheDocument();

    rerender(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, AIA_HOLDING]}
        idleCashUsd={0}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    expect(
      screen.queryByTestId("rebalance-holding-market-filter"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("rebalance-holding-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("rebalance-holding-1299.HK")).toBeInTheDocument();
  });

  it("renders All/HKEX/US filter counts with role='group', aria-pressed, data-active, and brushed-gold Light/Dark active styling for dual-market holdings", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, AIA_HOLDING, NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const filterGroup = screen.getByTestId("rebalance-holding-market-filter");
    expect(filterGroup).toHaveAttribute("role", "group");
    expect(filterGroup).toHaveAttribute(
      "aria-label",
      "Filter holdings by market",
    );

    const allBtn = screen.getByTestId("rebalance-holding-market-all");
    const hkBtn = screen.getByTestId("rebalance-holding-market-hk");
    const usBtn = screen.getByTestId("rebalance-holding-market-us");

    expect(allBtn).toHaveTextContent("All (3)");
    expect(hkBtn).toHaveTextContent("HKEX (2)");
    expect(usBtn).toHaveTextContent("US (1)");

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("data-active", "true");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");

    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn).toHaveAttribute("data-active", "false");
    expect(usBtn).toHaveAttribute("aria-pressed", "false");
    expect(usBtn).toHaveAttribute("data-active", "false");
  });

  it("filters visible holding pills and seamlessly auto-selects visibleHoldings[0] when switching away from the active holding's market", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, AIA_HOLDING, NVDA_HOLDING, MSFT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={500_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    // Initially active: 0700.HK (100 sh trim preset), set a custom limit draft
    expect(screen.getByTestId("rebalance-holding-0700.HK")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "420" },
    });
    expect(screen.getByTestId("rebalance-limit-price-input")).toHaveValue(420);

    // Switch market filter to US -> hides HKEX pills, auto-selects NVDA (visibleHoldings[0]), resets limit draft & shares
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("rebalance-holding-market-us"));

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("rebalance-holding-market-us")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-holding-market-us")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(
      screen.queryByTestId("rebalance-holding-0700.HK"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("rebalance-holding-1299.HK"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("rebalance-holding-NVDA")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-holding-MSFT")).toBeInTheDocument();
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(25);
    expect(screen.getByTestId("rebalance-limit-price-input")).toHaveValue(null);
    expect(screen.getByTestId("rebalance-limit-price-input")).toHaveAttribute(
      "placeholder",
      "$150.00",
    );

    // Switch back to All -> shows all 4 holdings while keeping NVDA selected
    fireEvent.click(screen.getByTestId("rebalance-holding-market-all"));
    expect(screen.getByTestId("rebalance-holding-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("rebalance-holding-1299.HK")).toBeInTheDocument();
    expect(screen.getByTestId("rebalance-holding-NVDA")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-holding-MSFT")).toBeInTheDocument();
  });

  it("preserves the active holding & limit draft when filtering to its own market and fires playDeskSound('tick') strictly on filter change", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, AIA_HOLDING, NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    // Active holding is 0700.HK; enter custom limit price 414.80
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "414.80" },
    });

    // Clicking All when already on All does NOT fire audio
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("rebalance-holding-market-all"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching from All -> HKEX keeps 0700.HK & custom limit draft intact and plays 1 tick
    fireEvent.click(screen.getByTestId("rebalance-holding-market-hk"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("rebalance-holding-0700.HK")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-limit-price-input")).toHaveValue(
      414.8,
    );
    expect(
      screen.queryByTestId("rebalance-holding-NVDA"),
    ).not.toBeInTheDocument();

    // Re-clicking HKEX while already active does NOT fire audio
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("rebalance-holding-market-hk"));
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("resets market filter cleanly to All when an external focusCommand targets a holding in another market while preserving filter for same-market targets", () => {
    const holdings = [TENCENT_HOLDING, AIA_HOLDING, NVDA_HOLDING];
    const { rerender } = render(
      <PortfolioRebalanceCard
        holdings={holdings}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
        focusCommand={null}
      />,
    );

    // Filter to HKEX only
    fireEvent.click(screen.getByTestId("rebalance-holding-market-hk"));
    expect(
      screen.queryByTestId("rebalance-holding-NVDA"),
    ).not.toBeInTheDocument();

    // External focusCommand targets NVDA (US) -> resets market filter to All so NVDA is visible & active
    const focusUs: RebalanceFocusCommand = {
      ticker: "NVDA",
      mode: "add",
      seq: 1,
    };
    rerender(
      <PortfolioRebalanceCard
        holdings={holdings}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
        focusCommand={focusUs}
      />,
    );

    expect(screen.getByTestId("rebalance-holding-market-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-holding-NVDA")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-mode-add")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Filter to HKEX again, then focusCommand targets 1299.HK (same market) -> stays on HKEX
    fireEvent.click(screen.getByTestId("rebalance-holding-market-hk"));
    const focusHk: RebalanceFocusCommand = {
      ticker: "1299.HK",
      mode: "trim",
      seq: 2,
    };
    rerender(
      <PortfolioRebalanceCard
        holdings={holdings}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
        focusCommand={focusHk}
      />,
    );

    expect(screen.getByTestId("rebalance-holding-market-hk")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-holding-1299.HK")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.queryByTestId("rebalance-holding-NVDA"),
    ).not.toBeInTheDocument();
  });

  it("derives effectiveHoldingMarket='all' and hides the filter seamlessly when a dual-market portfolio becomes single-market", () => {
    const { rerender } = render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    // Filter to US so only NVDA is visible
    fireEvent.click(screen.getByTestId("rebalance-holding-market-us"));
    expect(screen.getByTestId("rebalance-holding-NVDA")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Parent removes NVDA -> book is now single-market HKEX only
    rerender(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    expect(
      screen.queryByTestId("rebalance-holding-market-filter"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("rebalance-holding-0700.HK")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

// ── 3. Mode-Aware 1-Click Limit Price Offset Presets (7 tests) ───────────────

describe("PortfolioRebalanceCard mode-aware 1-click limit price offset presets", () => {
  it("renders Trim offsets (+2%, +5%, +10%) inside rebalance-limit-price-group and switches cleanly to Add offsets (-2%, -5%, -8%) on mode toggle", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    const limitGroup = screen.getByTestId("rebalance-limit-price-group");
    const offsetsGroup = screen.getByTestId("rebalance-limit-offsets");
    expect(limitGroup).toContainElement(offsetsGroup);
    expect(offsetsGroup).toHaveAttribute("role", "group");
    expect(offsetsGroup).toHaveAttribute(
      "aria-label",
      "Quick limit price offsets",
    );

    // Trim mode pills
    const trim2 = screen.getByTestId("rebalance-limit-offset-2");
    const trim5 = screen.getByTestId("rebalance-limit-offset-5");
    const trim10 = screen.getByTestId("rebalance-limit-offset-10");
    expect(trim2).toHaveTextContent("+2%");
    expect(trim5).toHaveTextContent("+5%");
    expect(trim10).toHaveTextContent("+10%");
    for (const pill of [trim2, trim5, trim10]) {
      expect(pill).toHaveAttribute("aria-pressed", "false");
      expect(pill).toHaveAttribute("data-active", "false");
    }
    expect(
      screen.queryByTestId("rebalance-limit-offset--2"),
    ).not.toBeInTheDocument();

    // Switch to Add mode -> renders -2%, -5%, -8%
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    const add2 = screen.getByTestId("rebalance-limit-offset--2");
    const add5 = screen.getByTestId("rebalance-limit-offset--5");
    const add8 = screen.getByTestId("rebalance-limit-offset--8");
    expect(add2).toHaveTextContent("-2%");
    expect(add5).toHaveTextContent("-5%");
    expect(add8).toHaveTextContent("-8%");
    for (const pill of [add2, add5, add8]) {
      expect(pill).toHaveAttribute("aria-pressed", "false");
      expect(pill).toHaveAttribute("data-active", "false");
    }
    expect(
      screen.queryByTestId("rebalance-limit-offset-2"),
    ).not.toBeInTheDocument();

    // Switch back to Trim mode -> restores +2%, +5%, +10%
    fireEvent.click(screen.getByTestId("rebalance-mode-trim"));
    expect(screen.getByTestId("rebalance-limit-offset-2")).toBeInTheDocument();
    expect(
      screen.queryByTestId("rebalance-limit-offset--2"),
    ).not.toBeInTheDocument();
  });

  it("populates US Trim offset limit prices (+2%/+5%/+10%), highlights active pill in brushed-gold, updates Trim KPIs, and fires playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    const limitInput = screen.getByTestId("rebalance-limit-price-input");
    const offset5 = screen.getByTestId("rebalance-limit-offset-5");
    const offset10 = screen.getByTestId("rebalance-limit-offset-10");

    // Click +10% on NVDA (spot $150 -> $165.00; 25 sh Trim -> Cash Freed +$4,125, Realized +$1,625.00)
    fireEvent.click(offset10);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(limitInput).toHaveValue(165);
    expect(offset10).toHaveAttribute("aria-pressed", "true");
    expect(offset10).toHaveAttribute("data-active", "true");
    expect(offset10.className).toContain("border-[var(--al-gold)]");
    expect(offset10.className).toContain("bg-[#fef9eb]");
    expect(offset10.className).toContain("text-[#7c5a00]");
    expect(offset10.className).toContain("dark:bg-[#241d0c]");
    expect(offset10.className).toContain("dark:text-[#f5d57a]");
    expect(offset5).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "+10.0% vs spot",
    );
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "+$4,125",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "+$1,625.00",
    );

    // Click +5% -> updates to $157.50, flips brushed-gold highlight to +5%
    fireEvent.click(offset5);
    expect(limitInput).toHaveValue(157.5);
    expect(offset5).toHaveAttribute("aria-pressed", "true");
    expect(offset5).toHaveAttribute("data-active", "true");
    expect(offset10).toHaveAttribute("aria-pressed", "false");
    expect(offset10).toHaveAttribute("data-active", "false");
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "+5.0% vs spot",
    );

    // Click Use Spot -> clears active highlight on all offset pills
    fireEvent.click(screen.getByTestId("rebalance-limit-price-reset"));
    expect(offset5).toHaveAttribute("aria-pressed", "false");
    expect(offset5).toHaveAttribute("data-active", "false");
    expect(limitInput).toHaveValue(null);
  });

  it("populates US Add pullback offsets (-2%/-5%/-8%), highlights active pill, and updates Cash Deployed & Blended Avg Cost", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_UNDERWATER]}
        idleCashUsd={20_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "100" },
    });

    const limitInput = screen.getByTestId("rebalance-limit-price-input");
    const add5 = screen.getByTestId("rebalance-limit-offset--5");
    const add8 = screen.getByTestId("rebalance-limit-offset--8");

    // -5% of $120 = $114.00 -> 100 sh = $11,400, new avg = (150*100 + 114*100)/200 = $132.00
    soundSpy.mockClear();
    fireEvent.click(add5);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(limitInput).toHaveValue(114);
    expect(add5).toHaveAttribute("aria-pressed", "true");
    expect(add5).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "-5.0% vs spot",
    );
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "$11,400",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "$132.00",
    );

    // -8% of $120 = $110.40 -> 100 sh = $11,040, new avg = $130.20
    fireEvent.click(add8);
    expect(limitInput).toHaveValue(110.4);
    expect(add8).toHaveAttribute("aria-pressed", "true");
    expect(add5).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "$11,040",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "$130.20",
    );
  });

  it("applies automatic SEHK Rule 501 tick-snapping (UP in Trim, DOWN in Add) on HKEX holdings (0700.HK & 1299.HK) with zero off-tick warning", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, AIA_HOLDING]}
        idleCashUsd={0}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const limitInput = screen.getByTestId("rebalance-limit-price-input");

    // 0700.HK spot HK$395 -> Trim +2% = 402.90 -> snapped UP to HK$403.00 (exact Rule 501 tick)
    fireEvent.click(screen.getByTestId("rebalance-limit-offset-2"));
    expect(limitInput).toHaveValue(403);
    expect(screen.getByTestId("rebalance-limit-offset-2")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(
      screen.queryByTestId("rebalance-limit-tick-snap-note"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "+HK$40,300",
    );

    // Trim +5% = 414.75 -> snapped UP to HK$414.80
    fireEvent.click(screen.getByTestId("rebalance-limit-offset-5"));
    expect(limitInput).toHaveValue(414.8);
    expect(screen.getByTestId("rebalance-limit-offset-5")).toHaveAttribute(
      "data-active",
      "true",
    );

    // Switch to Add mode -> -2% = 387.10 -> snapped DOWN to HK$387.00; -5% = 375.25 -> snapped DOWN to HK$375.20
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.click(screen.getByTestId("rebalance-limit-offset--2"));
    expect(limitInput).toHaveValue(387);
    expect(screen.getByTestId("rebalance-limit-offset--2")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(
      screen.queryByTestId("rebalance-limit-tick-snap-note"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("rebalance-limit-offset--5"));
    expect(limitInput).toHaveValue(375.2);
    expect(screen.getByTestId("rebalance-limit-offset--5")).toHaveAttribute(
      "data-active",
      "true",
    );

    // Switch to 1299.HK (spot HK$72, HK$0.05 tick band) -> Add -2% = 70.56 -> snapped DOWN to HK$70.55
    fireEvent.click(screen.getByTestId("rebalance-holding-1299.HK"));
    fireEvent.click(screen.getByTestId("rebalance-limit-offset--2"));
    expect(limitInput).toHaveValue(70.55);
    expect(screen.getByTestId("rebalance-limit-offset--2")).toHaveAttribute(
      "data-active",
      "true",
    );

    // Trim +2% = 73.44 -> snapped UP to HK$73.45
    fireEvent.click(screen.getByTestId("rebalance-mode-trim"));
    fireEvent.click(screen.getByTestId("rebalance-limit-offset-2"));
    expect(limitInput).toHaveValue(73.45);
    expect(screen.getByTestId("rebalance-limit-offset-2")).toHaveAttribute(
      "data-active",
      "true",
    );
  });

  it("highlights matching offset pill on manual price entry and clears target-weight, Save Note, and Armed Alert feedback when clicking an offset", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    const limitInput = screen.getByTestId("rebalance-limit-price-input");
    const offset5 = screen.getByTestId("rebalance-limit-offset-5");

    // Manual entry matching +5% ($157.50) activates the +5% offset pill automatically
    fireEvent.change(limitInput, { target: { value: "157.5" } });
    expect(offset5).toHaveAttribute("aria-pressed", "true");
    expect(offset5).toHaveAttribute("data-active", "true");

    // Manual entry not matching any preset deactivates all pills
    fireEvent.change(limitInput, { target: { value: "158" } });
    expect(offset5).toHaveAttribute("aria-pressed", "false");
    expect(offset5).toHaveAttribute("data-active", "false");

    // Arm target preset, save note, and arm alert -> clicking +2% offset clears all three cleanly
    fireEvent.click(screen.getByTestId("rebalance-target-weight-15"));
    fireEvent.click(screen.getByTestId("rebalance-save-note-btn"));
    fireEvent.click(screen.getByTestId("rebalance-arm-alert-btn"));

    expect(screen.getByTestId("rebalance-target-weight-15")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-save-note-btn")).toHaveAttribute(
      "data-saved",
      "true",
    );
    expect(screen.getByTestId("rebalance-arm-alert-btn")).toHaveAttribute(
      "data-armed",
      "true",
    );

    fireEvent.click(screen.getByTestId("rebalance-limit-offset-2"));
    expect(limitInput).toHaveValue(153);
    expect(screen.getByTestId("rebalance-target-weight-15")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("rebalance-save-note-btn")).toHaveAttribute(
      "data-saved",
      "false",
    );
    expect(screen.getByTestId("rebalance-arm-alert-btn")).toHaveAttribute(
      "data-armed",
      "false",
    );
  });

  it("propagates 1-click HKEX offset limit prices into Copy Broker Order, Arm Alert, and Apply Trim while honoring Hide $ privacy masking", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const onApply = vi.fn();

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
        onApplyRebalance={onApply}
      />,
    );

    // Enable Hide $ privacy mask and click +5% on 0700.HK (spot HK$395 -> HK$414.80)
    fireEvent.click(screen.getByTestId("rebalance-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("rebalance-limit-offset-5"));

    expect(screen.getByTestId("rebalance-limit-price-input")).toHaveValue(
      414.8,
    );
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("••••");
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "••••",
    );

    // Copy Broker Order emits tick-snapped Limit @ HK$414.80 with [Hidden] money
    await act(async () => {
      fireEvent.click(screen.getByTestId("rebalance-copy-order-btn"));
    });
    const copied = writeText.mock.calls[0][0] as string;
    expect(copied.split("\n")[0]).toBe(
      "SELL (TRIM) 0700.HK · 100 sh (1 lot) · Limit @ HK$414.80 (HKEX tick HK$0.20)",
    );
    expect(copied).toContain("Realized P&L [Hidden]");

    // Arm Trim Alert persists exact 414.8 limit price while retaining armedSpot=395
    fireEvent.click(screen.getByTestId("rebalance-arm-alert-btn"));
    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      id: "0700.HK:rebalance-trim",
      price: 414.8,
      armedSpot: 395,
      kind: "target",
      direction: "above",
    });

    // Apply Trim forwards executionPrice=414.8 & isCustomLimit=true
    fireEvent.click(screen.getByTestId("rebalance-apply-btn"));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "trim",
        ticker: "0700.HK",
        actionShares: 100,
        executionPrice: 414.8,
        spotPrice: 414.8,
        isCustomLimit: true,
        cashDeltaLocal: 41_480,
      }),
    );
  });

  it("enforces mobile-safe responsive flex-wrap layout, print:hidden, zero literal checkmarks, zero useEffect state writes for new features, and solid editorial surfaces", () => {
    const { container } = render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");
    const marketFilter = screen.getByTestId("rebalance-holding-market-filter");
    const offsetsGroup = screen.getByTestId("rebalance-limit-offsets");

    for (const el of [marketFilter, offsetsGroup]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
      expect(el.className).toContain("flex-wrap");
    }
    expect(marketFilter).toHaveClass("al-print-hide", "print:hidden");

    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");

    expect(container.querySelector(`.${forbiddenGlassToken}`)).toBeNull();
    expect(card.innerHTML).not.toContain(forbiddenGlassToken);
    expect(card.innerHTML).not.toContain(forbiddenBlurToken);
    expect(card.textContent).not.toContain("\u2713");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PortfolioRebalanceCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(new RegExp(`\\b${forbiddenGlassToken}\\b`));
    expect(source).not.toMatch(new RegExp(`\\b${forbiddenBlurToken}\\b`));
    expect(source).not.toContain("\u2713");

    // Verify neither new state setter is ever invoked inside a useEffect hook
    const effectBlocks = source.match(/useEffect\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\);/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toContain("setHoldingMarketFilter");
      expect(block).not.toContain("setLimitPriceDraft");
      expect(block).not.toContain("setSelectedTicker");
    }
  });
});
