/**
 * 199th Vitest Suite — Cycle 187 Track 187A:
 * Interactive Scenario A Pin & Live A vs B Comparison Strip in WhatIfPriceSimulator.
 *
 * Covers:
 * - 7 pure unit tests for `computeWhatIfScenarioDelta` & `buildWhatIfComparisonSummary`
 *   (US LONG, HKEX LONG 0700.HK, SHORT TSLA, fee-adjusted net delta, strict `hideMoney`
 *   redaction, identical baseline, -0 normalization, and non-finite guards).
 * - 13 interactive component & planner integration tests (`what-if-pin-btn`,
 *   `what-if-compare-strip`, `what-if-pin-baseline`, `what-if-compare-delta-*`,
 *   `what-if-jump-pin-btn`, `what-if-copy-compare-btn` 2s emerald timer & unmount
 *   cleanup, `what-if-clear-pin-btn`, `Est. Fees` net delta, `Hide $` privacy mask,
 *   `anchorKey` stale-pin auto-discard, `TradeDisciplinePlanner` live sync, `Reset`
 *   composition, and solid opaque Light/Dark editorial + print/mobile guardrails).
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
} from "@/components/TradeDisciplinePlanner";
import {
  buildWhatIfComparisonSummary,
  computeWhatIfScenarioDelta,
  evaluateWhatIfPrice,
  evaluateWhatIfWithFees,
  WhatIfPriceSimulator,
  type WhatIfEvaluation,
} from "@/components/WhatIfPriceSimulator";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure Unit Tests for Comparison Helpers (7 tests) ──────────────────────

describe("computeWhatIfScenarioDelta & buildWhatIfComparisonSummary pure helpers", () => {
  it("computes exact signed deltas across US LONG, HKEX LONG, and SHORT setups with null netPnlDelta when fees are omitted", () => {
    // 1. US LONG (NVDA): A = +1R ($210) -> B = +2R ($220)
    const usA = evaluateWhatIfPrice({
      simulatedPrice: 210,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    const usB = evaluateWhatIfPrice({
      simulatedPrice: 220,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    expect(
      computeWhatIfScenarioDelta({ baseline: usA, current: usB }),
    ).toEqual({
      priceDelta: 10,
      priceDeltaPct: 4.76,
      rDelta: 1,
      pnlDelta: 250,
      accountImpactDeltaPct: 1,
      netPnlDelta: null,
    });

    // 2. HKEX LONG (0700.HK): A = +2R (HK$570) -> B = Stop -1R (HK$495)
    const hkA = evaluateWhatIfPrice({
      simulatedPrice: 570,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkB = evaluateWhatIfPrice({
      simulatedPrice: 495,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    expect(
      computeWhatIfScenarioDelta({ baseline: hkA, current: hkB }),
    ).toEqual({
      priceDelta: -75,
      priceDeltaPct: -13.16,
      rDelta: -3,
      pnlDelta: -7500,
      accountImpactDeltaPct: -3,
      netPnlDelta: null,
    });

    // 3. SHORT (TSLA): A = +1R ($190) -> B = +2R ($180) (price falls, R & P&L rise)
    const shortA = evaluateWhatIfPrice({
      simulatedPrice: 190,
      entryPrice: 200,
      stopPrice: 210,
      shares: 25,
      direction: "SHORT",
      accountSize: 25_000,
    });
    const shortB = evaluateWhatIfPrice({
      simulatedPrice: 180,
      entryPrice: 200,
      stopPrice: 210,
      shares: 25,
      direction: "SHORT",
      accountSize: 25_000,
    });
    expect(
      computeWhatIfScenarioDelta({ baseline: shortA, current: shortB }),
    ).toEqual({
      priceDelta: -10,
      priceDeltaPct: -5.26,
      rDelta: 1,
      pnlDelta: 250,
      accountImpactDeltaPct: 1,
      netPnlDelta: null,
    });
  });

  it("computes exact netPnlDelta only when both baselineFeeImpact and currentFeeImpact are provided", () => {
    const hkA = evaluateWhatIfPrice({
      simulatedPrice: 545,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkB = evaluateWhatIfPrice({
      simulatedPrice: 570,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const feeA = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 545,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkA,
      broker: "futu",
    });
    const feeB = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 570,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkB,
      broker: "futu",
    });

    const withBoth = computeWhatIfScenarioDelta({
      baseline: hkA,
      current: hkB,
      baselineFeeImpact: feeA,
      currentFeeImpact: feeB,
    });
    const expectedNetDelta =
      Math.round((feeB.netPnlAmount - feeA.netPnlAmount) * 100) / 100;
    expect(withBoth.netPnlDelta).toBe(expectedNetDelta);
    // Higher exit price incurs slightly more HKEX stamp duty & levies than gross delta
    expect(withBoth.netPnlDelta!).toBeLessThan(withBoth.pnlDelta);

    // Partial fee input returns null cleanly
    expect(
      computeWhatIfScenarioDelta({
        baseline: hkA,
        current: hkB,
        baselineFeeImpact: feeA,
        currentFeeImpact: null,
      }).netPnlDelta,
    ).toBeNull();
    expect(
      computeWhatIfScenarioDelta({
        baseline: hkA,
        current: hkB,
        baselineFeeImpact: null,
        currentFeeImpact: feeB,
      }).netPnlDelta,
    ).toBeNull();
  });

  it("normalizes -0 cleanly when B equals A and guards defensively against non-finite or zero-baseline inputs", () => {
    const baseEval: WhatIfEvaluation = {
      simulatedPrice: 210,
      pctFromEntry: 5,
      pnlAmount: 250,
      rMultiple: 1,
      accountImpactPct: 1,
      zone: "profit",
    };
    const sameDelta = computeWhatIfScenarioDelta({
      baseline: baseEval,
      current: { ...baseEval },
    });
    expect(Object.is(sameDelta.priceDelta, -0)).toBe(false);
    expect(Object.is(sameDelta.priceDeltaPct, -0)).toBe(false);
    expect(Object.is(sameDelta.rDelta, -0)).toBe(false);
    expect(Object.is(sameDelta.pnlDelta, -0)).toBe(false);
    expect(Object.is(sameDelta.accountImpactDeltaPct, -0)).toBe(false);
    expect(sameDelta).toEqual({
      priceDelta: 0,
      priceDeltaPct: 0,
      rDelta: 0,
      pnlDelta: 0,
      accountImpactDeltaPct: 0,
      netPnlDelta: null,
    });

    // Zero baseline price avoids division by zero
    const zeroBase = computeWhatIfScenarioDelta({
      baseline: {
        simulatedPrice: 0,
        pctFromEntry: 0,
        pnlAmount: 0,
        rMultiple: 0,
        accountImpactPct: 0,
        zone: "breakeven",
      },
      current: baseEval,
    });
    expect(zeroBase.priceDelta).toBe(210);
    expect(zeroBase.priceDeltaPct).toBe(0);

    // Non-finite inputs return finite 0 values everywhere
    const nonFinite = computeWhatIfScenarioDelta({
      baseline: {
        simulatedPrice: Number.NaN,
        pctFromEntry: Number.NaN,
        pnlAmount: Number.POSITIVE_INFINITY,
        rMultiple: Number.NEGATIVE_INFINITY,
        accountImpactPct: Number.NaN,
        zone: "breakeven",
      },
      current: baseEval,
    });
    expect(nonFinite).toEqual({
      priceDelta: 0,
      priceDeltaPct: 0,
      rDelta: 0,
      pnlDelta: 0,
      accountImpactDeltaPct: 0,
      netPnlDelta: null,
    });
  });

  it("formats crisp gross-only Markdown A vs B summaries for US LONG and SHORT setups", () => {
    const usA = evaluateWhatIfPrice({
      simulatedPrice: 210,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    const usB = evaluateWhatIfPrice({
      simulatedPrice: 220,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });

    const usSummary = buildWhatIfComparisonSummary({
      ticker: "nvda",
      direction: "LONG",
      currencyPrefix: "$",
      baseline: usA,
      current: usB,
    });

    expect(usSummary).toContain("**NVDA (LONG What-If A vs B)**");
    expect(usSummary).toContain("Pinned A: $210.00 (+1.00R, +$250)");
    expect(usSummary).toContain("Current B: $220.00 (+2.00R, +$500)");
    expect(usSummary).toContain(
      "Delta (B - A): +$10.00 (+4.8%) | +1.00R | P&L +$250 (+1.0% acct)",
    );
    expect(usSummary).not.toContain("Net After-Fee Delta");

    const shortA = evaluateWhatIfPrice({
      simulatedPrice: 190,
      entryPrice: 200,
      stopPrice: 210,
      shares: 25,
      direction: "SHORT",
      accountSize: 25_000,
    });
    const shortB = evaluateWhatIfPrice({
      simulatedPrice: 180,
      entryPrice: 200,
      stopPrice: 210,
      shares: 25,
      direction: "SHORT",
      accountSize: 25_000,
    });

    const shortSummary = buildWhatIfComparisonSummary({
      ticker: "TSLA",
      direction: "SHORT",
      currencyPrefix: "$",
      baseline: shortA,
      current: shortB,
    });

    expect(shortSummary).toContain("**TSLA (SHORT What-If A vs B)**");
    expect(shortSummary).toContain(
      "Delta (B - A): -$10.00 (-5.3%) | +1.00R | P&L +$250 (+1.0% acct)",
    );
  });

  it("appends broker-labeled Net After-Fee Delta line when fee impacts are supplied and normalizes fallback ticker/currency", () => {
    const hkA = evaluateWhatIfPrice({
      simulatedPrice: 545,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkB = evaluateWhatIfPrice({
      simulatedPrice: 570,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const feeA = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 545,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkA,
      broker: "futu",
    });
    const feeB = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 570,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkB,
      broker: "futu",
    });

    const summary = buildWhatIfComparisonSummary({
      ticker: " 0700.hk ",
      direction: "LONG",
      currencyPrefix: "",
      baseline: hkA,
      current: hkB,
      baselineFeeImpact: feeA,
      currentFeeImpact: feeB,
    });

    expect(summary).toContain("**0700.HK (LONG What-If A vs B)**");
    expect(summary).toContain("Pinned A: HK$545.00 (+1.00R, +HK$2,500)");
    expect(summary).toContain("Current B: HK$570.00 (+2.00R, +HK$5,000)");
    expect(summary).toContain(
      "Delta (B - A): +HK$25.00 (+4.6%) | +1.00R | P&L +HK$2,500 (+1.0% acct)",
    );
    expect(summary).toContain("Net After-Fee Delta (Futu / Moomoo):");
    expect(summary).toContain("A +HK$2,349.95");

    // Blank ticker falls back to TICKER with $ prefix
    const fallbackSummary = buildWhatIfComparisonSummary({
      ticker: "   ",
      direction: "LONG",
      currencyPrefix: "",
      baseline: hkA,
      current: hkA,
    });
    expect(fallbackSummary).toContain("**TICKER (LONG What-If A vs B)**");
  });

  it("enforces strict hideMoney privacy mask in buildWhatIfComparisonSummary with ZERO personal dollar figures leaked", () => {
    const hkA = evaluateWhatIfPrice({
      simulatedPrice: 545,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkB = evaluateWhatIfPrice({
      simulatedPrice: 570,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const feeA = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 545,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkA,
      broker: "futu",
    });
    const feeB = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 570,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkB,
      broker: "futu",
    });

    const masked = buildWhatIfComparisonSummary({
      ticker: "0700.HK",
      direction: "LONG",
      currencyPrefix: "HK$",
      baseline: hkA,
      current: hkB,
      baselineFeeImpact: feeA,
      currentFeeImpact: feeB,
      hideMoney: true,
    });

    // Prices, %, acct %, and R-multiples stay 100% readable
    expect(masked).toContain("Pinned A: HK$545.00 (+1.00R, [Hidden])");
    expect(masked).toContain("Current B: HK$570.00 (+2.00R, [Hidden])");
    expect(masked).toContain(
      "Delta (B - A): +HK$25.00 (+4.6%) | +1.00R | P&L [Hidden] (+1.0% acct)",
    );
    expect(masked).toContain(
      "Net After-Fee Delta (Futu / Moomoo): [Hidden] (A [Hidden] -> B [Hidden])",
    );

    // ZERO personal P&L or net fee dollar amounts anywhere in output
    expect(masked).not.toContain("2,500");
    expect(masked).not.toContain("5,000");
    expect(masked).not.toContain("2,349");
    expect(masked).not.toContain("4,846");
  });

  it("formats zero-delta summary cleanly when B equals A without -0 artifacts", () => {
    const usA = evaluateWhatIfPrice({
      simulatedPrice: 210,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });

    const sameSummary = buildWhatIfComparisonSummary({
      ticker: "NVDA",
      direction: "LONG",
      currencyPrefix: "$",
      baseline: usA,
      current: usA,
    });

    expect(sameSummary).toContain(
      "Delta (B - A): $0.00 (0.0%) | 0.00R | P&L $0 (0.0% acct)",
    );
    expect(sameSummary).not.toContain("-0.0%");
    expect(sameSummary).not.toContain("-0.00R");
  });
});

// ── 2. Component & Planner Integration Tests (13 tests) ──────────────────────

describe("WhatIfPriceSimulator Scenario A Pin & Live A vs B Comparison Strip", () => {
  it("hides comparison strip initially, pins A on click with brushed-gold Pinned A & 'tick' audio, and unpins on second click", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const actionBar = within(simulator).getByTestId("what-if-action-bar");
    const pinBtn = within(actionBar).getByTestId("what-if-pin-btn");

    // Initially unpinned: strip absent, neutral Pin A label
    expect(
      within(simulator).queryByTestId("what-if-compare-strip"),
    ).not.toBeInTheDocument();
    expect(pinBtn).toHaveTextContent("Pin A");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");

    // Click Pin A -> pins default +1R ($210.00), mounts comparison strip, plays "tick"
    fireEvent.click(pinBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(pinBtn).toHaveTextContent("Pinned A");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(pinBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");
    expect(pinBtn.className).toContain("text-[#7c5a00]");
    expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinBtn.className).toContain("dark:text-[#f5d57a]");

    const strip = within(simulator).getByTestId("what-if-compare-strip");
    expect(within(strip).getByTestId("what-if-pin-baseline")).toHaveTextContent(
      "Pinned A: $210.00 · +1.00R · +$250",
    );
    expect(
      within(strip).getByTestId("what-if-compare-delta-price"),
    ).toHaveTextContent("At Pinned A (0.0%)");
    expect(
      within(strip).getByTestId("what-if-compare-delta-r"),
    ).toHaveTextContent("0.00R");
    expect(
      within(strip).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("$0 (0.0% acct)");
    expect(within(strip).getByTestId("what-if-jump-pin-btn")).toBeDisabled();

    // Clicking Pinned A while still at A unpins cleanly with "tick"
    fireEvent.click(pinBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(
      within(simulator).queryByTestId("what-if-compare-strip"),
    ).not.toBeInTheDocument();
    expect(pinBtn).toHaveTextContent("Pin A");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("updates live Delta (B - A) across preset clicks, slider drag, stepper ticks, and direct price input while flipping button to Re-Pin A", () => {
    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const pinBtn = within(simulator).getByTestId("what-if-pin-btn");

    // Pin default +1R ($210.00)
    fireEvent.click(pinBtn);
    const strip = within(simulator).getByTestId("what-if-compare-strip");

    // 1. Preset click to +2R ($220.00)
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    expect(pinBtn).toHaveTextContent("Re-Pin A");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(within(strip).getByTestId("what-if-jump-pin-btn")).toBeEnabled();
    expect(
      within(strip).getByTestId("what-if-compare-delta-price"),
    ).toHaveTextContent("+$10.00 (+4.8%)");
    expect(
      within(strip).getByTestId("what-if-compare-delta-r"),
    ).toHaveTextContent("+1.00R");
    expect(
      within(strip).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("+$250 (+1.0% acct)");

    // 2. Drag slider down to $205.00 (-$5.00, -2.4%, -0.50R, -$125 vs A)
    fireEvent.change(within(simulator).getByTestId("what-if-slider"), {
      target: { value: "205" },
    });
    expect(
      within(strip).getByTestId("what-if-compare-delta-price"),
    ).toHaveTextContent("-$5.00 (-2.4%)");
    expect(
      within(strip).getByTestId("what-if-compare-delta-r"),
    ).toHaveTextContent("-0.50R");
    expect(
      within(strip).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("-$125 (-0.5% acct)");

    // 3. Stepper +1 tick (+$0.05 -> $205.05: -$4.95 vs A, -2.4%)
    fireEvent.click(within(simulator).getByTestId("what-if-step-up"));
    expect(
      within(strip).getByTestId("what-if-compare-delta-price"),
    ).toHaveTextContent("-$4.95 (-2.4%)");

    // 4. Direct exact price input to $225.00 (+$15.00, +7.1%, +1.50R, +$375 vs A)
    const directInput = within(simulator).getByTestId(
      "what-if-direct-price-input",
    );
    fireEvent.change(directInput, { target: { value: "225" } });
    fireEvent.keyDown(directInput, { key: "Enter" });
    expect(
      within(strip).getByTestId("what-if-compare-delta-price"),
    ).toHaveTextContent("+$15.00 (+7.1%)");
    expect(
      within(strip).getByTestId("what-if-compare-delta-r"),
    ).toHaveTextContent("+1.50R");
    expect(
      within(strip).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("+$375 (+1.5% acct)");
  });

  it("updates Baseline A to current price B on Re-Pin A click with 'tick' audio and resets deltas cleanly", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const pinBtn = within(simulator).getByTestId("what-if-pin-btn");

    // Pin at +1R ($210), move to +3R ($230), then click Re-Pin A
    fireEvent.click(pinBtn);
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r3"));
    soundSpy.mockClear();

    expect(pinBtn).toHaveTextContent("Re-Pin A");
    fireEvent.click(pinBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pinBtn).toHaveTextContent("Pinned A");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");

    const strip = within(simulator).getByTestId("what-if-compare-strip");
    expect(within(strip).getByTestId("what-if-pin-baseline")).toHaveTextContent(
      "Pinned A: $230.00 · +3.00R · +$750",
    );
    expect(
      within(strip).getByTestId("what-if-compare-delta-price"),
    ).toHaveTextContent("At Pinned A (0.0%)");
    expect(
      within(strip).getByTestId("what-if-compare-delta-r"),
    ).toHaveTextContent("0.00R");
    expect(within(strip).getByTestId("what-if-jump-pin-btn")).toBeDisabled();
  });

  it("jumps slider back to pinned baseline A on Jump to A click with 'tick' audio and disables Jump to A once landed", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const pinBtn = within(simulator).getByTestId("what-if-pin-btn");

    // Pin at +2R ($220), move to Stop -1R ($190)
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    fireEvent.click(pinBtn);
    fireEvent.click(within(simulator).getByTestId("what-if-preset-stop"));
    soundSpy.mockClear();

    expect(
      within(simulator).getByTestId("what-if-price-readout"),
    ).toHaveTextContent("$190.00 (-5.0%)");

    const jumpBtn = within(simulator).getByTestId("what-if-jump-pin-btn");
    expect(jumpBtn).toBeEnabled();

    fireEvent.click(jumpBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      within(simulator).getByTestId("what-if-price-readout"),
    ).toHaveTextContent("$220.00 (+10.0%)");
    expect(pinBtn).toHaveTextContent("Pinned A");
    expect(jumpBtn).toBeDisabled();
  });

  it("clears pinned baseline A on Clear Pin click with 'tick' audio while preserving current simulated price B", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    soundSpy.mockClear();

    fireEvent.click(within(simulator).getByTestId("what-if-clear-pin-btn"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      within(simulator).queryByTestId("what-if-compare-strip"),
    ).not.toBeInTheDocument();
    expect(within(simulator).getByTestId("what-if-pin-btn")).toHaveTextContent(
      "Pin A",
    );
    // Current simulated price B ($220.00) remains untouched
    expect(
      within(simulator).getByTestId("what-if-price-readout"),
    ).toHaveTextContent("$220.00 (+10.0%)");
  });

  it("renders HKEX 0700.HK Net After-Fee Delta inside comparison strip only when Est. Fees is active", () => {
    render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        shares={100}
        direction="LONG"
        accountSize={250_000}
        boardLotSize={100}
        boardLots={1}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");

    // Pin +1R (HK$545), move to +2R (HK$570)
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));

    const strip = within(simulator).getByTestId("what-if-compare-strip");
    expect(
      within(strip).queryByTestId("what-if-compare-delta-net"),
    ).not.toBeInTheDocument();
    expect(
      within(strip).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("+HK$2,500 (+1.0% acct)");

    // Toggle Est. Fees ON -> net after-fee delta renders live
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));

    const hkA = evaluateWhatIfPrice({
      simulatedPrice: 545,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkB = evaluateWhatIfPrice({
      simulatedPrice: 570,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const feeA = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 545,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkA,
      broker: "futu",
    });
    const feeB = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 570,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkB,
      broker: "futu",
    });
    const expectedDelta = computeWhatIfScenarioDelta({
      baseline: hkA,
      current: hkB,
      baselineFeeImpact: feeA,
      currentFeeImpact: feeB,
    });

    const netDeltaEl = within(strip).getByTestId("what-if-compare-delta-net");
    expect(netDeltaEl).toHaveTextContent(
      `+HK$${expectedDelta.netPnlDelta!.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    );

    // Toggle Est. Fees OFF -> net delta row hides cleanly
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    expect(
      within(strip).queryByTestId("what-if-compare-delta-net"),
    ).not.toBeInTheDocument();
  });

  it("handles SHORT directional comparison where falling price produces negative price delta and positive R/P&L deltas", () => {
    render(
      <WhatIfPriceSimulator
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        shares={25}
        direction="SHORT"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    // Default SHORT +1R is $190.00 -> pin it, then click +2R ($180.00)
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));

    const strip = within(simulator).getByTestId("what-if-compare-strip");
    expect(within(strip).getByTestId("what-if-pin-baseline")).toHaveTextContent(
      "Pinned A: $190.00 · +1.00R · +$250",
    );
    expect(
      within(strip).getByTestId("what-if-compare-delta-price"),
    ).toHaveTextContent("-$10.00 (-5.3%)");
    expect(
      within(strip).getByTestId("what-if-compare-delta-r"),
    ).toHaveTextContent("+1.00R");
    expect(
      within(strip).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("+$250 (+1.0% acct)");
  });

  it("masks all personal dollar readouts in comparison strip to •••• when Hide $ is active and restores them on Show $", () => {
    savePersonalRiskProfile({ preferredBroker: "IBKR" });

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    fireEvent.click(within(simulator).getByTestId("what-if-privacy-btn"));

    const strip = within(simulator).getByTestId("what-if-compare-strip");
    const baseline = within(strip).getByTestId("what-if-pin-baseline");
    const deltaPrice = within(strip).getByTestId("what-if-compare-delta-price");
    const deltaR = within(strip).getByTestId("what-if-compare-delta-r");
    const deltaPnl = within(strip).getByTestId("what-if-compare-delta-pnl");
    const deltaNet = within(strip).getByTestId("what-if-compare-delta-net");

    // Dollar P&L & net fee delta are masked to ••••
    expect(baseline).toHaveTextContent("Pinned A: $210.00 · +1.00R · ••••");
    expect(baseline).not.toHaveTextContent("$250");
    expect(deltaPnl).toHaveTextContent("•••• (+1.0% acct)");
    expect(deltaPnl).not.toHaveTextContent("$250");
    expect(deltaNet).toHaveTextContent("••••");
    expect(deltaNet).not.toHaveTextContent("$250");

    // Prices, %, and R-multiples remain 100% readable
    expect(deltaPrice).toHaveTextContent("+$10.00 (+4.8%)");
    expect(deltaR).toHaveTextContent("+1.00R");

    // Toggle Show $ back OFF -> exact dollars return immediately
    fireEvent.click(within(simulator).getByTestId("what-if-privacy-btn"));
    expect(baseline).toHaveTextContent("Pinned A: $210.00 · +1.00R · +$250");
    expect(deltaPnl).toHaveTextContent("+$250 (+1.0% acct)");
    expect(deltaNet).toHaveTextContent("+$250");
  });

  it("copies A vs B summary via what-if-copy-compare-btn with 'complete' audio, 2s emerald Copied A/B state, zero duplicate checkmark, unmount cleanup, and unchanged what-if-copy-btn", async () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      const { unmount } = render(
        <WhatIfPriceSimulator
          ticker="0700.HK"
          currencyPrefix="HK$"
          entryPrice={520}
          stopPrice={495}
          shares={100}
          direction="LONG"
          accountSize={250_000}
          boardLotSize={100}
          boardLots={1}
        />,
      );

      const simulator = screen.getByTestId("what-if-price-simulator");
      fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
      fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
      fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
      soundSpy.mockClear();

      const copyCompareBtn = within(simulator).getByTestId(
        "what-if-copy-compare-btn",
      );
      expect(copyCompareBtn).toHaveTextContent("Copy A vs B");

      // 1. Copy visible A vs B comparison with Est. Fees ON
      await act(async () => {
        fireEvent.click(copyCompareBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const visiblePayload = writeText.mock.calls[0][0] as string;
      expect(visiblePayload).toContain("**0700.HK (LONG What-If A vs B)**");
      expect(visiblePayload).toContain("Pinned A: HK$545.00 (+1.00R, +HK$2,500)");
      expect(visiblePayload).toContain("Current B: HK$570.00 (+2.00R, +HK$5,000)");
      expect(visiblePayload).toContain("Net After-Fee Delta (Futu / Moomoo):");

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(copyCompareBtn).toHaveTextContent("Copied A/B");
      expect(copyCompareBtn).toHaveAttribute("data-copied", "true");
      expect(copyCompareBtn.textContent).not.toContain("✓");
      expect(copyCompareBtn.querySelector("svg")).not.toBeNull();
      expect(copyCompareBtn.className).toContain("bg-emerald-50");
      expect(copyCompareBtn.className).toContain("dark:bg-emerald-950");

      // Reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(copyCompareBtn).toHaveTextContent("Copy A vs B");
      expect(copyCompareBtn).toHaveAttribute("data-copied", "false");

      // 2. Enable Hide $ -> Copy A vs B redacts all personal dollar figures
      fireEvent.click(within(simulator).getByTestId("what-if-privacy-btn"));
      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(copyCompareBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(2);
      const maskedPayload = writeText.mock.calls[1][0] as string;
      expect(maskedPayload).toContain("Pinned A: HK$545.00 (+1.00R, [Hidden])");
      expect(maskedPayload).toContain("Current B: HK$570.00 (+2.00R, [Hidden])");
      expect(maskedPayload).toContain("Net After-Fee Delta (Futu / Moomoo): [Hidden]");
      expect(maskedPayload).not.toContain("2,500");
      expect(maskedPayload).not.toContain("5,000");

      // 3. Existing Copy What-If button remains 100% unchanged (plays "tick" & copies single scenario)
      soundSpy.mockClear();
      const singleCopyBtn = within(simulator).getByTestId("what-if-copy-btn");
      await act(async () => {
        fireEvent.click(singleCopyBtn);
        await Promise.resolve();
      });
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(singleCopyBtn).toHaveTextContent("Copied");
      expect(writeText.mock.calls[2][0]).toContain("**0700.HK (LONG What-If)**");

      // 4. Unmount mid-timer cleans up pending timeout cleanly
      const clearCallsBeforeUnmount = clearTimeoutSpy.mock.calls.length;
      unmount();
      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThan(
        clearCallsBeforeUnmount,
      );
      act(() => {
        vi.advanceTimersByTime(3000);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("scopes pinnedSelection strictly by anchorKey so ticker/direction/entry/stop changes discard stale pins while shares/account changes recalculate live", () => {
    const baseProps = {
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG" as const,
      accountSize: 25_000,
    };

    const { rerender } = render(<WhatIfPriceSimulator {...baseProps} />);

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    expect(within(simulator).getByTestId("what-if-compare-strip")).toBeInTheDocument();
    expect(
      within(simulator).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("+$250 (+1.0% acct)");

    // Changing shares (same anchorKey) keeps pin alive and recalculates live (25 -> 50 sh doubles P&L delta)
    rerender(<WhatIfPriceSimulator {...baseProps} shares={50} />);
    expect(within(simulator).getByTestId("what-if-compare-strip")).toBeInTheDocument();
    expect(
      within(simulator).getByTestId("what-if-pin-baseline"),
    ).toHaveTextContent("Pinned A: $210.00 · +1.00R · +$500");
    expect(
      within(simulator).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("+$500 (+2.0% acct)");

    // 1. Switching ticker discards stale pin automatically
    rerender(<WhatIfPriceSimulator {...baseProps} ticker="AAPL" />);
    expect(
      within(simulator).queryByTestId("what-if-compare-strip"),
    ).not.toBeInTheDocument();
    expect(within(simulator).getByTestId("what-if-pin-btn")).toHaveTextContent("Pin A");

    // 2. Switching entryPrice discards stale pin automatically
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    expect(within(simulator).getByTestId("what-if-compare-strip")).toBeInTheDocument();
    rerender(<WhatIfPriceSimulator {...baseProps} ticker="AAPL" entryPrice={202} />);
    expect(
      within(simulator).queryByTestId("what-if-compare-strip"),
    ).not.toBeInTheDocument();

    // 3. Switching stopPrice discards stale pin automatically
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    expect(within(simulator).getByTestId("what-if-compare-strip")).toBeInTheDocument();
    rerender(
      <WhatIfPriceSimulator
        {...baseProps}
        ticker="AAPL"
        entryPrice={202}
        stopPrice={192}
      />,
    );
    expect(
      within(simulator).queryByTestId("what-if-compare-strip"),
    ).not.toBeInTheDocument();

    // 4. Switching direction discards stale pin automatically
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    expect(within(simulator).getByTestId("what-if-compare-strip")).toBeInTheDocument();
    rerender(
      <WhatIfPriceSimulator
        {...baseProps}
        ticker="AAPL"
        entryPrice={202}
        stopPrice={212}
        direction="SHORT"
      />,
    );
    expect(
      within(simulator).queryByTestId("what-if-compare-strip"),
    ).not.toBeInTheDocument();
  });

  it("integrates live inside TradeDisciplinePlanner: updates A vs B on Risk % change and auto-discards pin on Entry Anchor switch", () => {
    render(
      <TradeDisciplinePlanner
        ticker="NVDA"
        currencyPrefix="$"
        spot={200}
        sma20={195}
        sma50={192}
        support={190}
        resistance={220}
        rsi14={54.2}
        consensusSignal="BULLISH"
        evidenceScorePct={88}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));

    expect(
      within(simulator).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("+$250 (+1.0% acct)");

    // Bump Risk % from 1.0% -> 2.0% inside TradeDisciplinePlanner -> doubles P&L delta live while keeping pin
    const riskGroup = screen.getByRole("group", { name: /max risk per trade/i });
    fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));
    expect(
      within(simulator).getByTestId("what-if-compare-strip"),
    ).toBeInTheDocument();
    expect(
      within(simulator).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("+$500 (+2.0% acct)");

    // Switch Entry Anchor to 20d SMA ($195) -> anchorKey changes -> stale pin discarded cleanly
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "20d SMA" }));
    expect(
      within(simulator).queryByTestId("what-if-compare-strip"),
    ).not.toBeInTheDocument();
    expect(within(simulator).getByTestId("what-if-pin-btn")).toHaveTextContent(
      "Pin A",
    );
  });

  it("preserves active Pinned A when Reset returns simulated price B to default +1R", () => {
    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    expect(within(simulator).getByTestId("what-if-pin-btn")).toHaveTextContent(
      "Pinned A",
    );

    // Click Reset -> simulated B returns to +1R ($210), Pinned A stays at +2R ($220)
    fireEvent.click(within(simulator).getByTestId("what-if-reset-btn"));
    expect(
      within(simulator).getByTestId("what-if-price-readout"),
    ).toHaveTextContent("$210.00 (+5.0%)");
    expect(within(simulator).getByTestId("what-if-pin-btn")).toHaveTextContent(
      "Re-Pin A",
    );
    expect(
      within(simulator).getByTestId("what-if-compare-delta-r"),
    ).toHaveTextContent("-1.00R");
    expect(
      within(simulator).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("-$250 (-1.0% acct)");
  });

  it("enforces solid Light/Dark editorial surfaces, print:hidden, mobile overflow guards, and zero forbidden glass/blur classes", () => {
    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const pinBtn = within(simulator).getByTestId("what-if-pin-btn");
    fireEvent.click(pinBtn);

    const strip = within(simulator).getByTestId("what-if-compare-strip");
    const jumpBtn = within(strip).getByTestId("what-if-jump-pin-btn");
    const copyCompareBtn = within(strip).getByTestId("what-if-copy-compare-btn");
    const clearBtn = within(strip).getByTestId("what-if-clear-pin-btn");

    // Solid opaque Light/Dark editorial surface & mobile overflow guards on strip
    expect(strip).toHaveClass(
      "min-w-0",
      "max-w-full",
      "rounded-lg",
      "border",
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "dark:bg-[#1e293b]",
      "px-3",
      "py-2.5",
    );

    // Every interactive button has print:hidden & mobile overflow guards
    for (const btn of [pinBtn, jumpBtn, copyCompareBtn, clearBtn]) {
      expect(btn).toHaveClass(
        "al-print-hide",
        "print:hidden",
        "max-w-full",
        "shrink-0",
      );
      expect(btn.className).not.toContain("al-chip-btn");
    }

    // Zero forbidden glass or blur tokens anywhere in rendered simulator DOM
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    expect(simulator.querySelector(`.${glassToken}`)).toBeNull();
    expect(simulator.innerHTML).not.toContain(glassToken);
    expect(simulator.innerHTML).not.toContain(blurToken);
  });
});
