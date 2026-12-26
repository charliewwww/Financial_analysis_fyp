/**
 * Unit & component integration tests for Cycle 87 Track 87A:
 * HKEX Stamp Duty & US/HK Broker Fee Reality Engine
 *
 * Covers:
 * - Broker profile resolution (`resolveBrokerFeeProfile`) & labels (`getBrokerFeeProfileLabel`)
 * - HKEX statutory 0.10% stamp duty ceiling rounding (`Math.ceil`), SFC/AFRC/HKEX/CCASS levies
 *   (including HK$2 floor & HK$100 cap), and all 4 broker tiers (`futu`, `ibkr`, `hsbc`, `zero`)
 * - US broker fees & regulatory levies across all 4 tiers (`futu`, `ibkr`, `hsbc`, `zero`)
 * - Invalid / non-positive input guards (zero NaN/Infinity)
 * - `computeFeeAdjustedPlan` for LONG and SHORT directions (true break-even, net max loss, net R:R)
 * - `TradeDisciplinePlanner` `planner-fee-toggle` (default OFF, localStorage persistence, desk tick audio,
 *   HKEX Stamp Duty & US fee reality strip, live broker profile sync, SHORT break-even, Copy Ticket export,
 *   and zero `.al-glass`)
 * - `PortfolioRebalanceCard` `rebalance-fee-caption` (HKEX stamp duty + US 1-way fee, Trim net freed vs
 *   Add total incl. fee, live broker profile reactivity, hidden on 0 shares, and zero `.al-glass`)
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PortfolioRebalanceCard,
  type RebalanceHoldingInput,
} from "@/components/PortfolioRebalanceCard";
import {
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import {
  computeFeeAdjustedPlan,
  computeTradeFeeEstimate,
  getBrokerFeeProfileLabel,
  PLANNER_INCLUDE_FEES_STORAGE_KEY,
  resolveBrokerFeeProfile,
} from "@/lib/broker-fees";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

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

function renderPlanner(overrides: Partial<TradeDisciplinePlannerProps> = {}) {
  const props: TradeDisciplinePlannerProps = {
    ticker: "NVDA",
    currencyPrefix: "$",
    spot: 200,
    sma20: 195,
    sma50: 192,
    support: 190,
    resistance: 220,
    rsi14: 54.2,
    consensusSignal: "BULLISH",
    evidenceScorePct: 88,
    ...overrides,
  };
  return render(<TradeDisciplinePlanner {...props} />);
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure Broker Fee Engine Unit Tests ─────────────────────────────────────

describe("broker-fees pure engine", () => {
  it("maps preferredBroker strings case-insensitively and returns exact display labels", () => {
    expect(resolveBrokerFeeProfile("Futu / Moomoo")).toBe("futu");
    expect(resolveBrokerFeeProfile("MOOMOO SG")).toBe("futu");
    expect(resolveBrokerFeeProfile("IBKR")).toBe("ibkr");
    expect(resolveBrokerFeeProfile("Interactive Brokers HK")).toBe("ibkr");
    expect(resolveBrokerFeeProfile("HSBC HK")).toBe("hsbc");
    expect(resolveBrokerFeeProfile("Hang Seng")).toBe("hsbc");
    expect(resolveBrokerFeeProfile("BOCHK")).toBe("hsbc");
    expect(resolveBrokerFeeProfile("Local Retail Bank")).toBe("hsbc");
    expect(resolveBrokerFeeProfile("Zero Comm")).toBe("zero");
    expect(resolveBrokerFeeProfile("Robinhood")).toBe("zero");
    expect(resolveBrokerFeeProfile("Webull US")).toBe("zero");
    expect(resolveBrokerFeeProfile("Charles Schwab")).toBe("zero");
    expect(resolveBrokerFeeProfile("Fidelity")).toBe("zero");

    // Fallbacks
    expect(resolveBrokerFeeProfile("SoFi / Saxo")).toBe("futu");
    expect(resolveBrokerFeeProfile("Generic")).toBe("futu");
    expect(resolveBrokerFeeProfile("")).toBe("futu");
    expect(resolveBrokerFeeProfile(null)).toBe("futu");
    expect(resolveBrokerFeeProfile(undefined)).toBe("futu");

    expect(getBrokerFeeProfileLabel("futu")).toBe("Futu / Moomoo");
    expect(getBrokerFeeProfileLabel("ibkr")).toBe("IBKR");
    expect(getBrokerFeeProfileLabel("hsbc")).toBe("HK Bank");
    expect(getBrokerFeeProfileLabel("zero")).toBe("$0 Comm");
  });

  it("computes HKEX stamp duty ceiling rounding, SFC/AFRC/HKEX/CCASS levies, and all 4 broker schedules", () => {
    // 100 sh @ HK$341 = HK$34,100 -> stamp duty ceil(34.1) = HK$35; levies = 2.8985 + 2.00 = HK$4.90
    const futu = computeTradeFeeEstimate({
      market: "HKEX",
      notional: 34_100,
      shares: 100,
      broker: "futu",
      sideCount: 2,
    });
    expect(futu).toEqual({
      market: "HKEX",
      broker: "futu",
      sideCount: 2,
      stampDutyOneWay: 35,
      leviesOneWay: 4.9,
      brokerFeeOneWay: 15,
      oneWayCost: 54.9,
      roundTripCost: 109.8,
      totalCost: 109.8,
      oneWayPct: 0.16,
      roundTripPct: 0.32,
    });

    const ibkr = computeTradeFeeEstimate({
      market: "HKEX",
      notional: 34_100,
      shares: 100,
      broker: "ibkr",
      sideCount: 1,
    });
    expect(ibkr).toMatchObject({
      sideCount: 1,
      stampDutyOneWay: 35,
      leviesOneWay: 4.9,
      brokerFeeOneWay: 27.28,
      oneWayCost: 67.18,
      roundTripCost: 134.36,
      totalCost: 67.18,
    });

    const hsbc = computeTradeFeeEstimate({
      market: "HKEX",
      notional: 34_100,
      shares: 100,
      broker: "hsbc",
    });
    expect(hsbc).toMatchObject({
      stampDutyOneWay: 35,
      leviesOneWay: 4.9,
      brokerFeeOneWay: 100,
      oneWayCost: 139.9,
      roundTripCost: 279.8,
    });

    // HKEX statutory stamp duty & levies STILL apply on $0 Comm brokers
    const zero = computeTradeFeeEstimate({
      market: "HKEX",
      notional: 34_100,
      shares: 100,
      broker: "zero",
    });
    expect(zero).toMatchObject({
      stampDutyOneWay: 35,
      leviesOneWay: 4.9,
      brokerFeeOneWay: 0,
      oneWayCost: 39.9,
      roundTripCost: 79.8,
    });

    // Small HKEX ticket enforces min HK$1 stamp duty & min HK$2 CCASS fee
    const smallHk = computeTradeFeeEstimate({
      market: "HKEX",
      notional: 500,
      shares: 100,
      broker: "ibkr",
    });
    expect(smallHk.stampDutyOneWay).toBe(1);
    expect(smallHk.leviesOneWay).toBe(2.04); // 0.0425 + 2
    expect(smallHk.brokerFeeOneWay).toBe(18); // HK$18 IBKR minimum

    // Large HKEX ticket clamps CCASS fee at HK$100 cap and scales HSBC 0.25% commission
    const largeHk = computeTradeFeeEstimate({
      market: "HKEX",
      notional: 6_000_000,
      shares: 10_000,
      broker: "hsbc",
      sideCount: 1,
    });
    expect(largeHk.stampDutyOneWay).toBe(6000);
    expect(largeHk.leviesOneWay).toBe(610); // 510 + 100 cap
    expect(largeHk.brokerFeeOneWay).toBe(15_000);
    expect(largeHk.oneWayCost).toBe(21_610);
    expect(largeHk.totalCost).toBe(21_610);
  });

  it("computes US execution fees and regulatory pass-through across all 4 broker schedules", () => {
    // Standard 25 sh @ $200 = $5,000
    const futu = computeTradeFeeEstimate({
      market: "US",
      notional: 5_000,
      shares: 25,
      broker: "futu",
    });
    expect(futu).toEqual({
      market: "US",
      broker: "futu",
      sideCount: 2,
      stampDutyOneWay: 0,
      leviesOneWay: 0,
      brokerFeeOneWay: 1.99,
      oneWayCost: 1.99,
      roundTripCost: 3.98,
      totalCost: 3.98,
      oneWayPct: 0.04,
      roundTripPct: 0.08,
    });

    // High share count (1,000 sh @ $50 = $50,000) triggers per-share pricing & measurable levies ($0.17)
    const futuLarge = computeTradeFeeEstimate({
      market: "US",
      notional: 50_000,
      shares: 1_000,
      broker: "futu",
    });
    expect(futuLarge.stampDutyOneWay).toBe(0);
    expect(futuLarge.leviesOneWay).toBe(0.17);
    expect(futuLarge.brokerFeeOneWay).toBe(9.9);
    expect(futuLarge.oneWayCost).toBe(10.07);
    expect(futuLarge.roundTripCost).toBe(20.14);

    const ibkrLarge = computeTradeFeeEstimate({
      market: "US",
      notional: 50_000,
      shares: 1_000,
      broker: "ibkr",
    });
    expect(ibkrLarge.leviesOneWay).toBe(0.17);
    expect(ibkrLarge.brokerFeeOneWay).toBe(5);
    expect(ibkrLarge.oneWayCost).toBe(5.17);
    expect(ibkrLarge.roundTripCost).toBe(10.34);

    // HSBC US min $18 vs 0.25%
    const hsbcSmall = computeTradeFeeEstimate({
      market: "US",
      notional: 5_000,
      shares: 25,
      broker: "hsbc",
    });
    expect(hsbcSmall.brokerFeeOneWay).toBe(18);
    expect(hsbcSmall.roundTripCost).toBe(36);

    const hsbcLarge = computeTradeFeeEstimate({
      market: "US",
      notional: 20_000,
      shares: 100,
      broker: "hsbc",
    });
    expect(hsbcLarge.leviesOneWay).toBe(0.02);
    expect(hsbcLarge.brokerFeeOneWay).toBe(50);
    expect(hsbcLarge.oneWayCost).toBe(50.02);

    // Zero commission broker zeroes both brokerFeeOneWay and US levies
    const zeroUs = computeTradeFeeEstimate({
      market: "US",
      notional: 50_000,
      shares: 1_000,
      broker: "zero",
    });
    expect(zeroUs.stampDutyOneWay).toBe(0);
    expect(zeroUs.leviesOneWay).toBe(0);
    expect(zeroUs.brokerFeeOneWay).toBe(0);
    expect(zeroUs.oneWayCost).toBe(0);
    expect(zeroUs.roundTripCost).toBe(0);
  });

  it("caps small US order commissions at 0.5% (Futu) and 1.0% (IBKR) and honors 1-way vs 2-way sideCount", () => {
    // 1 share @ $100 -> Futu capped at 0.5% = $0.50 (below $1.99 floor); IBKR capped at 1% = $1.00
    const futuTiny = computeTradeFeeEstimate({
      market: "US",
      notional: 100,
      shares: 1,
      broker: "futu",
      sideCount: 1,
    });
    expect(futuTiny.brokerFeeOneWay).toBe(0.5);
    expect(futuTiny.oneWayCost).toBe(0.5);
    expect(futuTiny.totalCost).toBe(0.5);
    expect(futuTiny.roundTripCost).toBe(1);
    expect(futuTiny.oneWayPct).toBe(0.5);
    expect(futuTiny.roundTripPct).toBe(1);

    // 1 share @ $50 -> IBKR capped at 1% = $0.50 (below $1.00 floor)
    const ibkrTiny = computeTradeFeeEstimate({
      market: "US",
      notional: 50,
      shares: 1,
      broker: "ibkr",
      sideCount: 2,
    });
    expect(ibkrTiny.brokerFeeOneWay).toBe(0.5);
    expect(ibkrTiny.totalCost).toBe(1);
    expect(ibkrTiny.roundTripCost).toBe(1);
  });

  it("returns clean zeros for invalid, zero, negative, or non-finite inputs", () => {
    for (const bad of [
      { market: "HKEX" as const, notional: 0, shares: 100, broker: "futu" as const },
      { market: "US" as const, notional: -500, shares: 10, broker: "ibkr" as const },
      { market: "HKEX" as const, notional: 50_000, shares: 0, broker: "hsbc" as const },
      { market: "US" as const, notional: Number.NaN, shares: 10, broker: "futu" as const },
    ]) {
      const est = computeTradeFeeEstimate(bad);
      expect(est.stampDutyOneWay).toBe(0);
      expect(est.leviesOneWay).toBe(0);
      expect(est.brokerFeeOneWay).toBe(0);
      expect(est.oneWayCost).toBe(0);
      expect(est.roundTripCost).toBe(0);
      expect(est.totalCost).toBe(0);
      expect(est.oneWayPct).toBe(0);
      expect(est.roundTripPct).toBe(0);
    }

    const emptyAdjusted = computeFeeAdjustedPlan({
      entryPrice: 0,
      stopPrice: 100,
      targetPrice: 120,
      shares: 0,
      direction: "LONG",
      roundTripCost: 10,
    });
    expect(emptyAdjusted).toEqual({
      costPerShare: 0,
      trueBreakEvenPrice: 0,
      grossRisk: 0,
      netMaxLoss: 0,
      grossReward: null,
      netProfitAtTarget: null,
      netRr: null,
      feeDragPctOfRisk: 0,
    });
  });

  it("computes fee-adjusted true break-even, net max loss, and net R:R for LONG and SHORT directions", () => {
    // LONG HKEX 0700.HK: entry HK$520, stop HK$495, target HK$570, 100 sh, roundTripCost HK$146.84
    const longMetrics = computeFeeAdjustedPlan({
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
      shares: 100,
      direction: "LONG",
      roundTripCost: 146.84,
    });
    expect(longMetrics.costPerShare).toBeCloseTo(1.4684, 5);
    expect(longMetrics.trueBreakEvenPrice).toBe(521.47);
    expect(longMetrics.grossRisk).toBe(2500);
    expect(longMetrics.netMaxLoss).toBe(2646.84);
    expect(longMetrics.grossReward).toBe(5000);
    expect(longMetrics.netProfitAtTarget).toBe(4853.16);
    expect(longMetrics.netRr).toBe(1.83);
    expect(longMetrics.feeDragPctOfRisk).toBe(5.87);

    // SHORT US: entry $200, stop $210, target $180, 25 sh, roundTripCost $10.00
    // True break-even shifts BELOW entry ($199.60)
    const shortMetrics = computeFeeAdjustedPlan({
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      shares: 25,
      direction: "SHORT",
      roundTripCost: 10,
    });
    expect(shortMetrics.costPerShare).toBeCloseTo(0.4, 5);
    expect(shortMetrics.trueBreakEvenPrice).toBe(199.6);
    expect(shortMetrics.grossRisk).toBe(250);
    expect(shortMetrics.netMaxLoss).toBe(260);
    expect(shortMetrics.grossReward).toBe(500);
    expect(shortMetrics.netProfitAtTarget).toBe(490);
    expect(shortMetrics.netRr).toBe(1.88);
    expect(shortMetrics.feeDragPctOfRisk).toBe(4);

    // Null target omits reward & netRr cleanly
    const noTarget = computeFeeAdjustedPlan({
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: null,
      shares: 25,
      direction: "LONG",
      roundTripCost: 4,
    });
    expect(noTarget.grossReward).toBeNull();
    expect(noTarget.netProfitAtTarget).toBeNull();
    expect(noTarget.netRr).toBeNull();

    // Fees exceeding gross reward clamp netRr to 0 (never negative)
    const eatenReward = computeFeeAdjustedPlan({
      entryPrice: 100,
      stopPrice: 95,
      targetPrice: 100.1,
      shares: 10,
      direction: "LONG",
      roundTripCost: 20,
    });
    expect(eatenReward.netProfitAtTarget).toBe(-19);
    expect(eatenReward.netRr).toBe(0);
  });
});

// ── 2. TradeDisciplinePlanner Fee Reality Integration ────────────────────────

describe("TradeDisciplinePlanner fee reality engine integration", () => {
  it("defaults Est. Fees toggle OFF, toggles ON with tick sound + localStorage persistence, and renders HKEX Stamp Duty reality strip with zero .al-glass", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    const { container, unmount } = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 56,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    const toggleBtn = screen.getByTestId("planner-fee-toggle");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveClass("print:hidden");
    expect(toggleBtn).toHaveTextContent("Est. Fees");
    expect(
      screen.queryByTestId("planner-fee-reality-strip"),
    ).not.toBeInTheDocument();

    // Toggle ON -> fires tick, persists "1", renders HKEX Stamp Duty breakdown
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(toggleBtn).toHaveTextContent("Est. Fees · Futu / Moomoo");
    expect(window.localStorage.getItem(PLANNER_INCLUDE_FEES_STORAGE_KEY)).toBe(
      "1",
    );

    const strip = screen.getByTestId("planner-fee-reality-strip");
    expect(strip).toHaveAttribute("data-market", "HKEX");
    expect(strip).toHaveAttribute("data-broker", "futu");
    expect(strip).toHaveTextContent(
      "Incl. 0.10% HK Stamp Duty + levies + Futu / Moomoo",
    );
    expect(within(strip).getByTestId("planner-fee-roundtrip")).toHaveTextContent(
      "HK$146.84",
    );
    expect(within(strip).getByTestId("planner-fee-roundtrip")).toHaveTextContent(
      "(0.28% drag)",
    );
    expect(within(strip).getByTestId("planner-fee-breakeven")).toHaveTextContent(
      "HK$521.47",
    );
    expect(within(strip).getByTestId("planner-fee-net-loss")).toHaveTextContent(
      "-HK$2,646.84",
    );
    expect(within(strip).getByTestId("planner-fee-net-rr")).toHaveTextContent(
      "1.83:1",
    );

    // Zero .al-glass invariant
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(strip.innerHTML).not.toContain("al-glass");

    // Remounting preserves persisted ON preference
    unmount();
    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
    });
    expect(screen.getByTestId("planner-fee-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("planner-fee-reality-strip")).toBeInTheDocument();

    // Toggling back OFF writes "0" and hides strip
    fireEvent.click(screen.getByTestId("planner-fee-toggle"));
    expect(window.localStorage.getItem(PLANNER_INCLUDE_FEES_STORAGE_KEY)).toBe(
      "0",
    );
    expect(
      screen.queryByTestId("planner-fee-reality-strip"),
    ).not.toBeInTheDocument();
  });

  it("renders US broker fee reality strip, reacts live to preferredBroker changes in risk-profile-store, and adjusts SHORT break-even downward", () => {
    window.localStorage.setItem(PLANNER_INCLUDE_FEES_STORAGE_KEY, "1");

    const { unmount } = renderPlanner();

    const strip = screen.getByTestId("planner-fee-reality-strip");
    expect(strip).toHaveAttribute("data-market", "US");
    expect(strip).toHaveAttribute("data-broker", "futu");
    expect(strip).toHaveTextContent("Futu / Moomoo est. 2-way fee");
    expect(within(strip).getByTestId("planner-fee-roundtrip")).toHaveTextContent(
      "$3.98",
    );
    expect(within(strip).getByTestId("planner-fee-breakeven")).toHaveTextContent(
      "$200.16",
    );
    expect(within(strip).getByTestId("planner-fee-net-loss")).toHaveTextContent(
      "-$253.98",
    );
    expect(within(strip).getByTestId("planner-fee-net-rr")).toHaveTextContent(
      "1.95:1",
    );

    // Switch preferred broker in risk-profile-store to IBKR -> live update to $2.00 round-trip
    act(() => {
      savePersonalRiskProfile({ preferredBroker: "IBKR" });
    });

    expect(screen.getByTestId("planner-fee-toggle")).toHaveTextContent(
      "Est. Fees · IBKR",
    );
    expect(strip).toHaveAttribute("data-broker", "ibkr");
    expect(strip).toHaveTextContent("IBKR est. 2-way fee");
    expect(within(strip).getByTestId("planner-fee-roundtrip")).toHaveTextContent(
      "$2.00",
    );
    expect(within(strip).getByTestId("planner-fee-breakeven")).toHaveTextContent(
      "$200.08",
    );
    expect(within(strip).getByTestId("planner-fee-net-loss")).toHaveTextContent(
      "-$252.00",
    );
    expect(within(strip).getByTestId("planner-fee-net-rr")).toHaveTextContent(
      "1.98:1",
    );
    unmount();

    // SHORT direction shifts True Break-Even below entry ($200 - $2/25 = $199.92)
    renderPlanner({
      ticker: "TSLA",
      consensusSignal: "BEARISH",
      direction: "SHORT",
    });
    const shortStrip = screen.getByTestId("planner-fee-reality-strip");
    expect(
      within(shortStrip).getByTestId("planner-fee-breakeven"),
    ).toHaveTextContent("$199.92");
  });

  it("appends Est. Fees line to Copy Ticket Markdown ONLY when Est. Fees is toggled ON and hides strip on 0-lot HKEX plans", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 56,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    // 1. Default OFF: Copy Ticket omits Est. Fees line
    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0] as string).not.toContain("- Est. Fees");

    // 2. Toggle ON: Copy Ticket appends Est. Fees, True Break-Even, Net Max Loss, Net R:R
    fireEvent.click(screen.getByTestId("planner-fee-toggle"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    const copiedWithFees = writeText.mock.calls[1][0] as string;
    expect(copiedWithFees).toContain(
      "- Est. Fees (Futu / Moomoo): HK$146.84 (0.28% round-trip) | True Break-Even: HK$521.47 | Net Max Loss: -HK$2,646.84 | Net R:R: 1.83:1",
    );

    // 3. Drop HKEX account to HK$100k (below 1 board lot -> 0 shares) -> fee strip hides cleanly
    const presetGroup = screen.getByRole("group", {
      name: /account size presets/i,
    });
    fireEvent.click(within(presetGroup).getByRole("button", { name: "HK$100k" }));
    expect(
      screen.queryByTestId("planner-fee-reality-strip"),
    ).not.toBeInTheDocument();
  });

  it("recalculates fee reality strip live on entry anchor change and hides cleanly when entry <= stop", () => {
    window.localStorage.setItem(PLANNER_INCLUDE_FEES_STORAGE_KEY, "1");

    renderPlanner({
      ticker: "NVDA",
      currencyPrefix: "$",
      spot: 200,
      sma20: 195,
      sma50: 185,
      support: 190,
      resistance: 220,
    });

    // Spot $200, stop $185 -> risk/sh $15 -> 16 sh ($3,200 notional) -> Futu $3.98 round-trip
    // costPerShare = 3.98 / 16 = 0.24875 -> True BE = $200.25
    const strip = screen.getByTestId("planner-fee-reality-strip");
    expect(within(strip).getByTestId("planner-fee-breakeven")).toHaveTextContent(
      "$200.25",
    );

    // Switch anchor to 20d SMA ($195) -> risk/sh $10 -> 25 sh ($4,875) -> True BE = $195.16
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "20d SMA" }));
    expect(within(strip).getByTestId("planner-fee-breakeven")).toHaveTextContent(
      "$195.16",
    );

    // Switch anchor to 50d SMA ($185 === stop) -> entry invalid -> fee strip hides cleanly
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "50d SMA" }));
    expect(
      screen.queryByTestId("planner-fee-reality-strip"),
    ).not.toBeInTheDocument();
  });
});

// ── 3. PortfolioRebalanceCard 1-Way Fee Caption Integration ──────────────────

describe("PortfolioRebalanceCard 1-way fee caption integration", () => {
  it("renders live 1-way HKEX stamp duty & fee caption for 0700.HK, updates on Trim <-> Add & broker changes, and enforces zero .al-glass", () => {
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

    // Default: 0700.HK Trim 25% = 100 sh @ HK$400 = HK$40,000 notional -> Futu HK$60.40 (0.15%) incl. HK$40 stamp duty
    const caption = screen.getByTestId("rebalance-fee-caption");
    expect(caption).toHaveAttribute("data-market", "HKEX");
    expect(caption).toHaveAttribute("data-broker", "futu");
    expect(caption).toHaveTextContent(
      "Est. 1-way fee (Futu / Moomoo): HK$60.40 (0.15%) (incl. HK$40 stamp duty)",
    );
    expect(caption).toHaveTextContent("Net freed: HK$39,939.60");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(caption.innerHTML).not.toContain("al-glass");

    // Switch to Add mode (200 sh @ HK$400 = HK$80,000 -> Futu HK$103.80, Total incl. fee HK$80,103.80)
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "200" },
    });
    expect(caption).toHaveTextContent(
      "Est. 1-way fee (Futu / Moomoo): HK$103.80 (0.13%) (incl. HK$80 stamp duty)",
    );
    expect(caption).toHaveTextContent("Total incl. fee: HK$80,103.80");

    // Switch preferredBroker in risk-profile-store to IBKR -> live update to HK$152.80 (0.19%)
    act(() => {
      savePersonalRiskProfile({ preferredBroker: "IBKR" });
    });
    expect(caption).toHaveAttribute("data-broker", "ibkr");
    expect(caption).toHaveTextContent(
      "Est. 1-way fee (IBKR): HK$152.80 (0.19%) (incl. HK$80 stamp duty)",
    );
    expect(caption).toHaveTextContent("Total incl. fee: HK$80,152.80");

    // Sub-1-lot add snaps to 0 shares -> caption hides cleanly
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "50" },
    });
    expect(
      screen.queryByTestId("rebalance-fee-caption"),
    ).not.toBeInTheDocument();
  });

  it("renders US 1-way broker fee caption for NVDA without HK stamp duty text and updates across Trim and Add", () => {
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

    // Default: NVDA Trim 25% = 25 sh @ $150 = $3,750 -> Futu $1.99 (0.05%), Net freed $3,748.01
    const caption = screen.getByTestId("rebalance-fee-caption");
    expect(caption).toHaveAttribute("data-market", "US");
    expect(caption).toHaveAttribute("data-broker", "futu");
    expect(caption).toHaveTextContent(
      "Est. 1-way fee (Futu / Moomoo): $1.99 (0.05%)",
    );
    expect(caption).not.toHaveTextContent("stamp duty");
    expect(caption).toHaveTextContent("Net freed: $3,748.01");

    // Switch to Add mode & enter 10 sh ($1,500) -> Total incl. fee $1,501.99
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "10" },
    });
    expect(caption).toHaveTextContent(
      "Est. 1-way fee (Futu / Moomoo): $1.99 (0.13%)",
    );
    expect(caption).toHaveTextContent("Total incl. fee: $1,501.99");

    // Switch broker to IBKR -> $1.00 (0.07%), Total incl. fee $1,501.00
    act(() => {
      savePersonalRiskProfile({ preferredBroker: "IBKR" });
    });
    expect(caption).toHaveTextContent("Est. 1-way fee (IBKR): $1.00 (0.07%)");
    expect(caption).toHaveTextContent("Total incl. fee: $1,501.00");
  });
});
