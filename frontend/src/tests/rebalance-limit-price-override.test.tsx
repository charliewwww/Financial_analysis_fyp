/**
 * Unit & component tests for Cycle 171 Track 171A (154th Vitest Suite):
 * PortfolioRebalanceCard Optional Limit Execution Price Override with
 * Official HKEX Rule 501 Tick-Snap & 1-Click `Use Spot` Reset
 *
 * Covers (18 high-signal tests):
 * - 6 pure unit tests: `resolveRebalanceLimitPrice` (blank/invalid/zero/negative/
 *   sub-cent fallback, US 2dp rounding & delta %, HKEX Rule 501 `"up"` trim snap
 *   and `"down"` add snap across spread bands), `computeRebalancePreview` with
 *   custom `executionPrice`, and `buildRebalanceBrokerOrderTicket` /
 *   `buildRebalanceAlertPayload` custom Limit vs default Spot formatting.
 * - 12 component tests: default blank Spot preservation, US Limit Trim & Limit
 *   Add live KPI updates, HKEX (`0700.HK`) Rule 501 Trim/Add tick-snap captions,
 *   1-click `Use Spot` reset + `playDeskSound("tick")`, automatic holding-switch
 *   reset without `useEffect`, Target-Weight solver integration, `Copy Broker
 *   Order` & `Arm Alert` custom limit propagation, `Apply to Book` fill price
 *   payload, `Hide $` privacy hygiene, mobile-safe responsive layout, and static
 *   source guards (zero `.al-glass`, zero `backdrop-blur`, zero literal checkmarks).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildRebalanceAlertPayload,
  buildRebalanceBrokerOrderTicket,
  computeRebalancePreview,
  PortfolioRebalanceCard,
  resolveRebalanceLimitPrice,
  type RebalanceHoldingInput,
} from "@/components/PortfolioRebalanceCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";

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

const TENCENT_HOLDING: RebalanceHoldingInput = {
  id: "h-0700",
  ticker: "0700.HK",
  shares: 200,
  avgCost: 350,
  spotPrice: 400,
  currency: "HKD",
  market: "HKEX",
  boardLot: 100,
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
});

// ── 1. Pure Deterministic Helper Unit Tests (6 tests) ────────────────────────

describe("resolveRebalanceLimitPrice & pure limit-price helpers", () => {
  it("falls back cleanly to spotPrice on blank, whitespace, invalid, zero, negative, or sub-cent US inputs", () => {
    for (const raw of ["", "   ", "abc", "0", "-50", "NaN", "Infinity", "0.001"]) {
      expect(resolveRebalanceLimitPrice(raw, 150, false, "trim")).toEqual({
        effectivePrice: 150,
        isCustomLimit: false,
        deltaPct: 0,
        wasTickSnapped: false,
        rawParsed: null,
      });
    }

    // Non-positive / non-finite spotPrice is also sanitized cleanly
    expect(resolveRebalanceLimitPrice("", -10, false, "add")).toEqual({
      effectivePrice: 0,
      isCustomLimit: false,
      deltaPct: 0,
      wasTickSnapped: false,
      rawParsed: null,
    });
  });

  it("rounds US custom limit prices cleanly to 2 decimals with wasTickSnapped=false and accurate deltaPct", () => {
    expect(resolveRebalanceLimitPrice("157.5", 150, false, "trim")).toEqual({
      effectivePrice: 157.5,
      isCustomLimit: true,
      deltaPct: 5,
      wasTickSnapped: false,
      rawParsed: 157.5,
    });

    expect(resolveRebalanceLimitPrice("143.7", 150, false, "add")).toEqual({
      effectivePrice: 143.7,
      isCustomLimit: true,
      deltaPct: -4.2,
      wasTickSnapped: false,
      rawParsed: 143.7,
    });

    expect(resolveRebalanceLimitPrice("165.126", 150, false, "trim")).toEqual({
      effectivePrice: 165.13,
      isCustomLimit: true,
      deltaPct: 10.09,
      wasTickSnapped: false,
      rawParsed: 165.126,
    });

    // Entering exact spot still activates custom limit state with 0% delta
    expect(resolveRebalanceLimitPrice("150", 150, false, "trim")).toEqual({
      effectivePrice: 150,
      isCustomLimit: true,
      deltaPct: 0,
      wasTickSnapped: false,
      rawParsed: 150,
    });
  });

  it("snaps HKEX Trim custom limit prices UP to official Rule 501 spread ticks and flags wasTickSnapped accurately", () => {
    // [200, 500) band -> HK$0.20 tick: 420.05 -> 420.20 (+5.05% vs HK$400)
    expect(resolveRebalanceLimitPrice("420.05", 400, true, "trim")).toEqual({
      effectivePrice: 420.2,
      isCustomLimit: true,
      deltaPct: 5.05,
      wasTickSnapped: true,
      rawParsed: 420.05,
    });

    // [20, 100) band -> HK$0.05 tick: 72.03 -> 72.05
    expect(resolveRebalanceLimitPrice("72.03", 70, true, "trim")).toEqual({
      effectivePrice: 72.05,
      isCustomLimit: true,
      deltaPct: 2.93,
      wasTickSnapped: true,
      rawParsed: 72.03,
    });

    // [0.25, 0.50) penny band -> HK$0.005 tick: 0.353 -> 0.355
    expect(resolveRebalanceLimitPrice("0.353", 0.35, true, "trim")).toEqual({
      effectivePrice: 0.355,
      isCustomLimit: true,
      deltaPct: 1.43,
      wasTickSnapped: true,
      rawParsed: 0.353,
    });

    // Exact on-tick HKEX price sets wasTickSnapped=false
    expect(resolveRebalanceLimitPrice("420.20", 400, true, "trim")).toEqual({
      effectivePrice: 420.2,
      isCustomLimit: true,
      deltaPct: 5.05,
      wasTickSnapped: false,
      rawParsed: 420.2,
    });
  });

  it("snaps HKEX Add custom limit prices DOWN to official Rule 501 spread ticks across spread bands", () => {
    // [200, 500) band -> HK$0.20 tick: 380.15 -> 380.00 (-5.0% vs HK$400)
    expect(resolveRebalanceLimitPrice("380.15", 400, true, "add")).toEqual({
      effectivePrice: 380,
      isCustomLimit: true,
      deltaPct: -5,
      wasTickSnapped: true,
      rawParsed: 380.15,
    });

    // [20, 100) band -> HK$0.05 tick: 68.04 -> 68.00
    expect(resolveRebalanceLimitPrice("68.04", 72, true, "add")).toEqual({
      effectivePrice: 68,
      isCustomLimit: true,
      deltaPct: -5.56,
      wasTickSnapped: true,
      rawParsed: 68.04,
    });

    // [500, 1000) band -> HK$0.50 tick: 510.40 -> 510.00
    expect(resolveRebalanceLimitPrice("510.40", 520, true, "add")).toEqual({
      effectivePrice: 510,
      isCustomLimit: true,
      deltaPct: -1.92,
      wasTickSnapped: true,
      rawParsed: 510.4,
    });

    // Exact on-tick Add price sets wasTickSnapped=false
    expect(resolveRebalanceLimitPrice("380.00", 400, true, "add")).toEqual({
      effectivePrice: 380,
      isCustomLimit: true,
      deltaPct: -5,
      wasTickSnapped: false,
      rawParsed: 380,
    });
  });

  it("computes accurate Trim and Add rebalance previews using optional executionPrice while keeping market spotPrice intact", () => {
    // US Limit Trim: 50 sh @ $180 (spot $150, avg $100) -> Cash Freed $9,000, Realized +$4,000, Net BE $20
    const limitTrim = computeRebalancePreview({
      holding: NVDA_HOLDING,
      mode: "trim",
      actionShares: 50,
      executionPrice: 180,
      totalPortfolioEquityDisplay: 50_000,
      fxRate: 7.78,
      displayCurrency: "USD",
    });
    expect(limitTrim).toMatchObject({
      spotPrice: 150,
      executionPrice: 180,
      cashFreedLocal: 9_000,
      realizedPnlLocal: 4_000,
      effectiveBreakEvenPrice: 20,
      isHouseMoney: false,
      newWeightPct: 18,
    });

    // Limit Trim at $200 hits House Money ($0.00 net break-even)
    const houseMoneyTrim = computeRebalancePreview({
      holding: NVDA_HOLDING,
      mode: "trim",
      actionShares: 50,
      executionPrice: 200,
      totalPortfolioEquityDisplay: 50_000,
      fxRate: 7.78,
      displayCurrency: "USD",
    });
    expect(houseMoneyTrim.effectiveBreakEvenPrice).toBe(0);
    expect(houseMoneyTrim.isHouseMoney).toBe(true);

    // US Limit Add on drawdown: 100 sh @ $100 (spot $120, avg $150) -> Cash $10,000, New Avg $125, BE vs spot +4.17%
    const limitAdd = computeRebalancePreview({
      holding: NVDA_UNDERWATER,
      mode: "add",
      actionShares: 100,
      executionPrice: 100,
      totalPortfolioEquityDisplay: 50_000,
      fxRate: 7.78,
      displayCurrency: "USD",
    });
    expect(limitAdd).toMatchObject({
      spotPrice: 120,
      executionPrice: 100,
      cashSpentLocal: 10_000,
      newShares: 200,
      newAvgCost: 125,
      breakEvenMovePct: 4.17,
    });
  });

  it("formats Limit @ order tickets and Limit Trim/Add alert labels when isCustomLimit is true while preserving exact default Spot strings", () => {
    const spotTicket = buildRebalanceBrokerOrderTicket({
      ticker: "NVDA",
      mode: "trim",
      deltaShares: 25,
      executionPrice: 150,
      currency: "USD",
      boardLotSize: null,
      postTradeShares: 75,
      realizedPnlLocal: 1_250,
      newWeightPct: 22.5,
      brokerLabel: "IBKR",
      estimatedFeeLocal: 1.0,
    });
    expect(spotTicket.split("\n")[0]).toBe("SELL (TRIM) NVDA · 25 sh @ $150.00");

    const limitTicket = buildRebalanceBrokerOrderTicket({
      ticker: "NVDA",
      mode: "trim",
      deltaShares: 25,
      executionPrice: 165,
      currency: "USD",
      boardLotSize: null,
      postTradeShares: 75,
      realizedPnlLocal: 1_625,
      newWeightPct: 24.8,
      brokerLabel: "IBKR",
      estimatedFeeLocal: 1.0,
      isCustomLimit: true,
    });
    expect(limitTicket.split("\n")[0]).toBe(
      "SELL (TRIM) NVDA · 25 sh · Limit @ $165.00",
    );

    const defaultAlert = buildRebalanceAlertPayload({
      ticker: "NVDA",
      mode: "trim",
      currency: "USD",
      actionShares: 25,
      spotPrice: 150,
      newWeightPct: 22.5,
    });
    expect(defaultAlert).toEqual({
      ticker: "NVDA",
      currencyPrefix: "$",
      kind: "target",
      direction: "above",
      price: 150,
      label: "Rebalance Trim 25 sh (target 22.5% wt)",
    });

    const limitAlert = buildRebalanceAlertPayload({
      ticker: "0700.HK",
      mode: "add",
      currency: "HKD",
      actionShares: 200,
      spotPrice: 400,
      executionPrice: 380.15,
      isCustomLimit: true,
      newWeightPct: 33.8,
    });
    expect(limitAlert).toEqual({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "entry",
      direction: "below",
      price: 380,
      label: "Rebalance Limit Add 200 sh (target 33.8% wt)",
    });
    expect(limitAlert!.label).not.toContain("$");
    expect(limitAlert!.label).not.toContain("HK$");
  });
});

// ── 2. PortfolioRebalanceCard Component Integration Tests (12 tests) ─────────

describe("PortfolioRebalanceCard optional limit execution price override", () => {
  it("preserves exact Spot KPIs by default when limit input is blank and hides delta badge, Use Spot reset, and tick-snap note", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING, TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    const group = screen.getByTestId("rebalance-limit-price-group");
    const input = screen.getByTestId("rebalance-limit-price-input");

    expect(group).toHaveTextContent("Limit Price (optional)");
    expect(group).toHaveTextContent("$");
    expect(input).toHaveAttribute("type", "number");
    expect(input).toHaveAttribute("inputmode", "decimal");
    expect(input).toHaveAttribute("aria-label", "Optional limit execution price");
    expect(input).toHaveAttribute("placeholder", "$150.00");
    expect(input).toHaveValue(null);

    // Exact default Spot KPIs (NVDA Trim 25 sh @ $150 -> Cash Freed +$3,750, Realized +$1,250.00)
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("+$3,750");
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "+$1,250.00",
    );

    // Conditional limit badges/buttons remain hidden when blank
    expect(
      screen.queryByTestId("rebalance-limit-price-delta"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("rebalance-limit-price-reset"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("rebalance-limit-tick-snap-note"),
    ).not.toBeInTheDocument();
  });

  it("live-updates Cash Freed, Realized P&L, Net Break-Even, delta badge, and shows Use Spot reset when entering a US Limit Trim price", () => {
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

    // Trim 50 sh baseline @ Spot $150 -> Cash Freed +$7,500, Realized +$2,500.00, Net BE $50.00
    fireEvent.click(screen.getByTestId("rebalance-preset-trim-50"));
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("+$7,500");
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "+$2,500.00",
    );
    expect(screen.getByTestId("rebalance-kpi-breakeven")).toHaveTextContent(
      "$50.00",
    );

    // Enter Limit Trim $180 (+20.0% vs spot) -> Cash Freed +$9,000, Realized +$4,000.00, Net BE $20.00
    const limitInput = screen.getByTestId("rebalance-limit-price-input");
    fireEvent.change(limitInput, { target: { value: "180" } });

    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("+$9,000");
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "+$4,000.00",
    );
    expect(screen.getByTestId("rebalance-kpi-breakeven")).toHaveTextContent(
      "$20.00",
    );
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "+20.0% vs spot",
    );
    expect(screen.getByTestId("rebalance-limit-price-reset")).toHaveTextContent(
      "Use Spot",
    );
    expect(
      screen.queryByTestId("rebalance-limit-tick-snap-note"),
    ).not.toBeInTheDocument();

    // Entering exact spot price displays calm "At spot" badge while keeping Use Spot reset available
    fireEvent.change(limitInput, { target: { value: "150" } });
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "At spot",
    );
    expect(screen.getByTestId("rebalance-limit-price-reset")).toBeInTheDocument();
  });

  it("live-updates Cash Required, New Blended Avg Cost, and Net Breakeven vs spot when entering a US Limit Add price below spot", () => {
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

    // Baseline Spot ($120): Cash $12,000, New Avg $135.00, Break-even vs spot +12.5%
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("$12,000");
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "$135.00",
    );
    expect(screen.getByTestId("rebalance-kpi-breakeven")).toHaveTextContent(
      "+12.5%",
    );

    // Enter Limit Add $100 (-16.7% vs spot): Cash $10,000, New Avg $125.00, Break-even vs spot +4.2%
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "100" },
    });

    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("$10,000");
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "$125.00",
    );
    expect(screen.getByTestId("rebalance-kpi-breakeven")).toHaveTextContent(
      "+4.2%",
    );
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "-16.7% vs spot",
    );
  });

  it("snaps HKEX (0700.HK) non-tick Limit Trim input UP per Rule 501, shows rebalance-limit-tick-snap-note, and updates KPIs", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    // Default: 0700.HK Trim 100 sh (1 lot) @ HK$400.00 -> enter off-tick 420.05 -> snaps UP to HK$420.20
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "420.05" },
    });

    expect(
      screen.getByTestId("rebalance-limit-tick-snap-note"),
    ).toHaveTextContent("Snapped to HKEX tick: HK$420.20");
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "+5.1% vs spot",
    );
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "+HK$42,020",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "+HK$7,020.00",
    );
    expect(screen.getByTestId("rebalance-kpi-breakeven")).toHaveTextContent(
      "HK$279.80",
    );
  });

  it("snaps HKEX (0700.HK) non-tick Limit Add input DOWN per Rule 501, updates snap caption & blended avg cost, and hides note on exact tick", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "200" },
    });

    // Off-tick 380.15 in Add mode -> snaps DOWN to HK$380.00 (200 sh = HK$76,000, blended avg HK$365.00)
    const limitInput = screen.getByTestId("rebalance-limit-price-input");
    fireEvent.change(limitInput, { target: { value: "380.15" } });

    expect(
      screen.getByTestId("rebalance-limit-tick-snap-note"),
    ).toHaveTextContent("Snapped to HKEX tick: HK$380.00");
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "-5.0% vs spot",
    );
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "HK$76,000",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "HK$365.00",
    );

    // Exact valid HKEX tick hides the snap caption cleanly
    fireEvent.change(limitInput, { target: { value: "380.00" } });
    expect(
      screen.queryByTestId("rebalance-limit-tick-snap-note"),
    ).not.toBeInTheDocument();
  });

  it("resets cleanly back to Spot KPIs and plays playDeskSound('tick') when clicking Use Spot", () => {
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
    fireEvent.change(limitInput, { target: { value: "180" } });
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("+$4,500");

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("rebalance-limit-price-reset"));

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(limitInput).toHaveValue(null);
    expect(
      screen.queryByTestId("rebalance-limit-price-delta"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("rebalance-limit-price-reset"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("+$3,750");
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "+$1,250.00",
    );
  });

  it("automatically resets custom limit price when switching active holding and updates placeholder & currency prefix", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING, TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const limitInput = screen.getByTestId("rebalance-limit-price-input");
    expect(limitInput).toHaveAttribute("placeholder", "$150.00");

    fireEvent.change(limitInput, { target: { value: "180" } });
    expect(screen.getByTestId("rebalance-limit-price-reset")).toBeInTheDocument();

    // Switch to 0700.HK -> resets custom limit automatically to blank (Spot) with HK$ placeholder
    fireEvent.click(screen.getByTestId("rebalance-holding-0700.HK"));
    expect(limitInput).toHaveValue(null);
    expect(limitInput).toHaveAttribute("placeholder", "HK$400.00");
    expect(screen.getByTestId("rebalance-limit-price-group")).toHaveTextContent(
      "HK$",
    );
    expect(
      screen.queryByTestId("rebalance-limit-price-reset"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("rebalance-limit-price-delta"),
    ).not.toBeInTheDocument();

    // Switching back to NVDA also remains cleanly reset to Spot
    fireEvent.click(screen.getByTestId("rebalance-holding-NVDA"));
    expect(limitInput).toHaveValue(null);
    expect(limitInput).toHaveAttribute("placeholder", "$150.00");
  });

  it("wires effectiveExecutionPrice into the 1-click Target Weight solver when a custom limit price is active", () => {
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

    // At Limit Trim $200: 100 sh = $20,000 (40% of $50k equity) -> target 20% ($10,000) solves Trim 50 sh -> 20.0%
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "200" },
    });
    fireEvent.click(screen.getByTestId("rebalance-target-weight-20"));

    expect(screen.getByTestId("rebalance-mode-trim")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(50);
    expect(
      screen.getByTestId("rebalance-target-weight-status"),
    ).toHaveTextContent("Trim 50 sh → 20.0%");
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "+$10,000",
    );
  });

  it("uses custom Limit @ price in Copy Broker Order (US & HKEX tick-snapped) while preserving exact default Spot format when blank", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING, TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");

    // 1. Default blank -> exact existing Spot ticket format
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    const spotLines = (writeText.mock.calls[0][0] as string).split("\n");
    expect(spotLines[0]).toBe("SELL (TRIM) NVDA · 25 sh @ $150.00");

    // 2. US custom limit $165 -> Limit @ $165.00 + updated realized P&L (+$1,625)
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "165" },
    });
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    const usLimitLines = (writeText.mock.calls[1][0] as string).split("\n");
    expect(usLimitLines[0]).toBe("SELL (TRIM) NVDA · 25 sh · Limit @ $165.00");
    expect(usLimitLines[1]).toContain("Realized P&L +$1,625");

    // 3. HKEX 0700.HK off-tick 420.05 -> Limit @ HK$420.20 (HKEX tick HK$0.20)
    fireEvent.click(screen.getByTestId("rebalance-holding-0700.HK"));
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "420.05" },
    });
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    const hkLimitLines = (writeText.mock.calls[2][0] as string).split("\n");
    expect(hkLimitLines[0]).toBe(
      "SELL (TRIM) 0700.HK · 100 sh (1 lot) · Limit @ HK$420.20 (HKEX tick HK$0.20)",
    );
    expect(hkLimitLines[1]).toContain("Realized P&L +HK$7,020");
  });

  it("arms Limit Trim / Limit Add alerts at effectiveExecutionPrice with original armedSpot and preserves default Spot labels when blank", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING, TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const armBtn = screen.getByTestId("rebalance-arm-alert-btn");

    // 1. Blank limit -> exact existing Spot alert label
    fireEvent.click(armBtn);
    let alerts = readLevelAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      id: "NVDA:rebalance-trim",
      price: 150,
      armedSpot: 150,
      kind: "target",
      direction: "above",
    });
    expect(alerts[0].label).toMatch(/^Rebalance Trim 25 sh \(target \d+\.\d% wt\)$/);

    // 2. US custom Limit Trim $165 -> updates price to 165, keeps armedSpot=150, label reflects Limit Trim
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "165" },
    });
    fireEvent.click(armBtn);
    alerts = readLevelAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      id: "NVDA:rebalance-trim",
      price: 165,
      armedSpot: 150,
      kind: "target",
      direction: "above",
    });
    expect(alerts[0].label).toMatch(
      /^Rebalance Limit Trim 25 sh \(target \d+\.\d% wt\)$/,
    );
    expect(alerts[0].label).not.toContain("$");

    // 3. HKEX 0700.HK Limit Add 380.15 -> snaps DOWN to 380, armedSpot=400, label reflects Limit Add
    fireEvent.click(screen.getByTestId("rebalance-holding-0700.HK"));
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "200" },
    });
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "380.15" },
    });
    fireEvent.click(armBtn);

    alerts = readLevelAlerts();
    const hkLimitAdd = alerts.find((a) => a.id === "0700.HK:rebalance-add");
    expect(hkLimitAdd).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      price: 380,
      armedSpot: 400,
      kind: "entry",
      direction: "below",
      label: "Rebalance Limit Add 200 sh (target 33.8% wt)",
    });
  });

  it("applies custom effectiveExecutionPrice as execution fill price in Apply Trim and Apply Add payloads", () => {
    const onApply = vi.fn();

    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
        onApplyRebalance={onApply}
      />,
    );

    // Apply Limit Trim: 50 sh @ $180 -> cashDeltaLocal +$9,000, realizedPnlLocal +$4,000
    fireEvent.click(screen.getByTestId("rebalance-preset-trim-50"));
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "180" },
    });
    fireEvent.click(screen.getByTestId("rebalance-apply-btn"));

    expect(onApply).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        mode: "trim",
        ticker: "NVDA",
        actionShares: 50,
        newShares: 50,
        cashDeltaLocal: 9_000,
        realizedPnlLocal: 4_000,
        spotPrice: 180,
        executionPrice: 180,
        isCustomLimit: true,
      }),
    );

    // Apply Limit Add: 20 sh @ $120 -> cashDeltaLocal -$2,400, newAvgCost $103.33
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "20" },
    });
    fireEvent.change(screen.getByTestId("rebalance-limit-price-input"), {
      target: { value: "120" },
    });
    fireEvent.click(screen.getByTestId("rebalance-apply-btn"));

    expect(onApply).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        mode: "add",
        ticker: "NVDA",
        actionShares: 20,
        newShares: 120,
        newAvgCost: 103.33,
        cashDeltaLocal: -2_400,
        spotPrice: 120,
        executionPrice: 120,
        isCustomLimit: true,
      }),
    );
  });

  it("preserves Hide $ dollar masking while keeping limit price editable, maintains mobile-safe classes, and enforces zero .al-glass / backdrop-blur", () => {
    const { container } = render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    // Enable Hide $ privacy mask
    fireEvent.click(screen.getByTestId("rebalance-privacy-toggle-btn"));

    // Limit price input remains fully editable; per-share price & delta % stay visible
    const limitInput = screen.getByTestId("rebalance-limit-price-input");
    fireEvent.change(limitInput, { target: { value: "420.05" } });
    expect(limitInput).toHaveValue(420.05);
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "+5.1% vs spot",
    );
    expect(
      screen.getByTestId("rebalance-limit-tick-snap-note"),
    ).toHaveTextContent("Snapped to HKEX tick: HK$420.20");

    // Account wealth figures stay strictly masked as ••••
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("••••");
    expect(screen.getByTestId("rebalance-kpi-cash")).not.toHaveTextContent(
      "42,020",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "••••",
    );
    expect(
      screen.getByTestId("rebalance-kpi-pnl-or-avg"),
    ).not.toHaveTextContent("7,020");
    expect(screen.getByTestId("rebalance-fee-caption")).toHaveTextContent("••••");

    // Mobile-safe & print-hidden layout invariants on the new control
    const limitGroup = screen.getByTestId("rebalance-limit-price-group");
    expect(limitGroup.className).toContain("min-w-0");
    expect(limitGroup.className).toContain("max-w-full");
    expect(limitGroup).toHaveClass("al-print-hide", "print:hidden");

    // Rendered DOM + static source guards: zero .al-glass, zero backdrop-blur, zero literal checkmarks
    const card = screen.getByTestId("portfolio-rebalance-card");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");
    expect(card.textContent).not.toContain("\u2713");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PortfolioRebalanceCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toContain("\u2713");
  });
});
