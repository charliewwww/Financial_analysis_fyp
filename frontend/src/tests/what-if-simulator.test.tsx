/**
 * Unit & integration tests for Cycle 70 Track 70C:
 * Interactive 60fps Draggable "What-If" Price & Scenario Simulator.
 *
 * Covers:
 * - Pure math helpers `computeWhatIfBounds` & `evaluateWhatIfPrice` across US LONG ($),
 *   HKEX LONG (HK$ board lots), SHORT setups, extreme clamping, and invalid inputs.
 * - Clean mounting inside `TradeDisciplinePlanner` between `planner-r-ladder` and
 *   `planner-gap-stress-strip`, with `al-print-hide`, `print:hidden`, and zero `al-glass`.
 * - Clicking all 6 instant snap presets (`Gap -5%`, `Stop -1R`, `Entry 0R`, `+1R`, `+2R`, `+3R`),
 *   dragging `what-if-slider`, semantic color transitions, and Reset button.
 * - Live sync on Risk % (1% -> 2%) and Account Size changes, auto-reset on Entry Anchor / ticker
 *   changes, HKEX board-lot display & 0-lot hide guard, and SHORT setup directionality.
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import {
  buildWhatIfAlertSpec,
  buildWhatIfScenarioSummary,
  computeWhatIfBounds,
  evaluateWhatIfPrice,
  WhatIfPriceSimulator,
} from "@/components/WhatIfPriceSimulator";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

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
  clearAllLevelAlerts();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  clearAllLevelAlerts();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("WhatIfPriceSimulator pure math helpers", () => {
  it("computes bounds, step, and 6 presets for US LONG ($), HKEX LONG (HK$), and SHORT setups", () => {
    // 1. US LONG (NVDA): entry $200, stop $190 -> risk $10, min $178.60, max $232.50
    const usLong = computeWhatIfBounds({
      entryPrice: 200,
      stopPrice: 190,
      direction: "LONG",
    });
    expect(usLong).not.toBeNull();
    expect(usLong).toEqual({
      minPrice: 178.6,
      maxPrice: 232.5,
      step: 0.05,
      riskPerShare: 10,
      defaultPrice: 210,
      presets: [
        { id: "gap5", label: "Gap -5%", price: 180.5 },
        { id: "stop", label: "Stop -1R", price: 190 },
        { id: "entry", label: "Entry 0R", price: 200 },
        { id: "r1", label: "+1R", price: 210 },
        { id: "r2", label: "+2R", price: 220 },
        { id: "r3", label: "+3R", price: 230 },
      ],
    });

    // 2. HKEX LONG (0700.HK): entry HK$520, stop HK$495 -> risk HK$25, min 465.30, max 601.25
    const hkLong = computeWhatIfBounds({
      entryPrice: 520,
      stopPrice: 495,
      direction: "LONG",
    });
    expect(hkLong).not.toBeNull();
    expect(hkLong).toEqual({
      minPrice: 465.3,
      maxPrice: 601.25,
      step: 0.1,
      riskPerShare: 25,
      defaultPrice: 545,
      presets: [
        { id: "gap5", label: "Gap -5%", price: 470.25 },
        { id: "stop", label: "Stop -1R", price: 495 },
        { id: "entry", label: "Entry 0R", price: 520 },
        { id: "r1", label: "+1R", price: 545 },
        { id: "r2", label: "+2R", price: 570 },
        { id: "r3", label: "+3R", price: 595 },
      ],
    });

    // 3. SHORT (TSLA): entry $200, stop $210 -> risk $10, min $167.50, max $222.60
    const usShort = computeWhatIfBounds({
      entryPrice: 200,
      stopPrice: 210,
      direction: "SHORT",
    });
    expect(usShort).not.toBeNull();
    expect(usShort).toEqual({
      minPrice: 167.5,
      maxPrice: 222.6,
      step: 0.05,
      riskPerShare: 10,
      defaultPrice: 190,
      presets: [
        { id: "gap5", label: "Gap -5%", price: 220.5 },
        { id: "stop", label: "Stop -1R", price: 210 },
        { id: "entry", label: "Entry 0R", price: 200 },
        { id: "r1", label: "+1R", price: 190 },
        { id: "r2", label: "+2R", price: 180 },
        { id: "r3", label: "+3R", price: 170 },
      ],
    });

    // 4. SHORT extreme wide stop clamps minPrice and deep targets safely at 0.01
    const extremeShort = computeWhatIfBounds({
      entryPrice: 20,
      stopPrice: 35,
      direction: "SHORT",
    });
    expect(extremeShort).not.toBeNull();
    expect(extremeShort!.minPrice).toBe(0.01);
    expect(extremeShort!.maxPrice).toBe(37.1);
    expect(extremeShort!.presets.find((p) => p.id === "r2")?.price).toBe(0.01);
    expect(extremeShort!.presets.find((p) => p.id === "r3")?.price).toBe(0.01);

    // 5. Invalid / directionally incoherent inputs return null
    expect(
      computeWhatIfBounds({ entryPrice: 200, stopPrice: 200, direction: "LONG" }),
    ).toBeNull();
    expect(
      computeWhatIfBounds({ entryPrice: 200, stopPrice: 210, direction: "LONG" }),
    ).toBeNull();
    expect(
      computeWhatIfBounds({ entryPrice: 200, stopPrice: 190, direction: "SHORT" }),
    ).toBeNull();
    expect(
      computeWhatIfBounds({ entryPrice: 0, stopPrice: 10, direction: "SHORT" }),
    ).toBeNull();
    expect(
      computeWhatIfBounds({
        entryPrice: Number.NaN,
        stopPrice: 190,
        direction: "LONG",
      }),
    ).toBeNull();
  });

  it("evaluates exact P&L, R-multiple, % from entry, account impact, and zone across US LONG, HKEX LONG, and SHORT", () => {
    // 1. US LONG (NVDA): entry $200, stop $190, 25 shares, $25,000 account
    const usProfit = evaluateWhatIfPrice({
      simulatedPrice: 218.4,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    expect(usProfit.simulatedPrice).toBe(218.4);
    expect(usProfit.pctFromEntry).toBeCloseTo(9.2, 6);
    expect(usProfit.pnlAmount).toBe(460);
    expect(usProfit.rMultiple).toBeCloseTo(1.84, 6);
    expect(usProfit.accountImpactPct).toBeCloseTo(1.84, 6);
    expect(usProfit.zone).toBe("profit");

    const usBreakeven = evaluateWhatIfPrice({
      simulatedPrice: 200,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    expect(usBreakeven).toEqual({
      simulatedPrice: 200,
      pctFromEntry: 0,
      pnlAmount: 0,
      rMultiple: 0,
      accountImpactPct: 0,
      zone: "breakeven",
    });

    const usStop = evaluateWhatIfPrice({
      simulatedPrice: 190,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    expect(usStop).toEqual({
      simulatedPrice: 190,
      pctFromEntry: -5,
      pnlAmount: -250,
      rMultiple: -1,
      accountImpactPct: -1,
      zone: "loss",
    });

    const usGapDanger = evaluateWhatIfPrice({
      simulatedPrice: 180.5,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    expect(usGapDanger.pnlAmount).toBe(-487.5);
    expect(usGapDanger.rMultiple).toBeCloseTo(-1.95, 6);
    expect(usGapDanger.accountImpactPct).toBeCloseTo(-1.95, 6);
    expect(usGapDanger.pctFromEntry).toBeCloseTo(-9.75, 6);
    expect(usGapDanger.zone).toBe("gap_danger");

    // 2. HKEX LONG (0700.HK): entry HK$520, stop HK$495, 100 sh (1 board lot), HK$250,000 account
    const hkGap5 = evaluateWhatIfPrice({
      simulatedPrice: 470.25,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    expect(hkGap5.pnlAmount).toBe(-4975);
    expect(hkGap5.rMultiple).toBeCloseTo(-1.99, 6);
    expect(hkGap5.accountImpactPct).toBeCloseTo(-1.99, 6);
    expect(hkGap5.zone).toBe("gap_danger");

    const hkR2 = evaluateWhatIfPrice({
      simulatedPrice: 570,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    expect(hkR2.pnlAmount).toBe(5000);
    expect(hkR2.rMultiple).toBe(2);
    expect(hkR2.accountImpactPct).toBe(2);
    expect(hkR2.zone).toBe("profit");

    // 3. SHORT (TSLA): entry $200, stop $210, 25 shares, $25,000 account
    const shortProfit = evaluateWhatIfPrice({
      simulatedPrice: 180,
      entryPrice: 200,
      stopPrice: 210,
      shares: 25,
      direction: "SHORT",
      accountSize: 25_000,
    });
    expect(shortProfit).toEqual({
      simulatedPrice: 180,
      pctFromEntry: -10,
      pnlAmount: 500,
      rMultiple: 2,
      accountImpactPct: 2,
      zone: "profit",
    });

    const shortStop = evaluateWhatIfPrice({
      simulatedPrice: 210,
      entryPrice: 200,
      stopPrice: 210,
      shares: 25,
      direction: "SHORT",
      accountSize: 25_000,
    });
    expect(shortStop).toEqual({
      simulatedPrice: 210,
      pctFromEntry: 5,
      pnlAmount: -250,
      rMultiple: -1,
      accountImpactPct: -1,
      zone: "loss",
    });

    const shortGapDanger = evaluateWhatIfPrice({
      simulatedPrice: 220.5,
      entryPrice: 200,
      stopPrice: 210,
      shares: 25,
      direction: "SHORT",
      accountSize: 25_000,
    });
    expect(shortGapDanger.pnlAmount).toBe(-512.5);
    expect(shortGapDanger.rMultiple).toBeCloseTo(-2.05, 6);
    expect(shortGapDanger.accountImpactPct).toBeCloseTo(-2.05, 6);
    expect(shortGapDanger.zone).toBe("gap_danger");

    // 4. Defensive zero-account / zero-shares guard produces zero NaN / Infinity
    const zeroAccount = evaluateWhatIfPrice({
      simulatedPrice: 210,
      entryPrice: 200,
      stopPrice: 190,
      shares: 0,
      direction: "LONG",
      accountSize: 0,
    });
    expect(zeroAccount.pnlAmount).toBe(0);
    expect(zeroAccount.accountImpactPct).toBe(0);
    expect(Number.isFinite(zeroAccount.rMultiple)).toBe(true);
  });
});

describe("WhatIfPriceSimulator inside TradeDisciplinePlanner", () => {
  it("mounts cleanly between planner-r-ladder and planner-gap-stress-strip with print:hidden, zero al-glass, and live 6-preset & slider updates", () => {
    renderPlanner();

    const ladder = screen.getByTestId("planner-r-ladder");
    const simulator = screen.getByTestId("what-if-price-simulator");
    const gapStrip = screen.getByTestId("planner-gap-stress-strip");

    // Exact document order: planner-r-ladder -> what-if-price-simulator -> planner-gap-stress-strip
    expect(
      Boolean(
        ladder.compareDocumentPosition(simulator) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        simulator.compareDocumentPosition(gapStrip) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Editorial container rules: print hidden, zero overflow utilities, ZERO al-glass anywhere inside
    expect(simulator).toHaveClass("al-print-hide", "print:hidden", "min-w-0", "max-w-full");
    expect(simulator).not.toHaveClass("al-glass");
    expect(simulator.querySelector(".al-glass")).toBeNull();

    // Default initial state starts at +1R ($210.00, +$250, +1.00R, +1.0%)
    const readout = within(simulator).getByTestId("what-if-price-readout");
    const pnl = within(simulator).getByTestId("what-if-pnl");
    const rMult = within(simulator).getByTestId("what-if-r-multiple");
    const acctPct = within(simulator).getByTestId("what-if-account-pct");
    const slider = within(simulator).getByTestId("what-if-slider") as HTMLInputElement;

    expect(simulator).toHaveAttribute("data-zone", "profit");
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(pnl).toHaveTextContent("+$250");
    expect(pnl).toHaveStyle({ color: "var(--al-green-fg)" });
    expect(rMult).toHaveTextContent("+1.00R");
    expect(acctPct).toHaveTextContent("+1.0%");
    expect(within(simulator).getByTestId("what-if-preset-r1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(simulator).queryByTestId("what-if-reset-btn")).not.toBeInTheDocument();

    // Click all 6 scenario snap presets in order: Gap -5% -> Stop -1R -> Entry 0R -> +1R -> +2R -> +3R
    fireEvent.click(within(simulator).getByTestId("what-if-preset-gap5"));
    expect(simulator).toHaveAttribute("data-zone", "gap_danger");
    expect(readout).toHaveTextContent("$180.50 (-9.8%)");
    expect(pnl).toHaveTextContent("-$487.50");
    expect(pnl).toHaveStyle({ color: "var(--al-red-fg)" });
    expect(rMult).toHaveTextContent("-1.95R");
    expect(acctPct).toHaveTextContent("-1.9%");
    expect(within(simulator).getByTestId("what-if-reset-btn")).toBeInTheDocument();

    fireEvent.click(within(simulator).getByTestId("what-if-preset-stop"));
    expect(simulator).toHaveAttribute("data-zone", "loss");
    expect(readout).toHaveTextContent("$190.00 (-5.0%)");
    expect(pnl).toHaveTextContent("-$250");
    expect(pnl).toHaveStyle({ color: "var(--al-red-fg)" });
    expect(rMult).toHaveTextContent("-1.00R");
    expect(acctPct).toHaveTextContent("-1.0%");

    fireEvent.click(within(simulator).getByTestId("what-if-preset-entry"));
    expect(simulator).toHaveAttribute("data-zone", "breakeven");
    expect(readout).toHaveTextContent("$200.00 (0.0%)");
    expect(pnl).toHaveTextContent("$0");
    expect(pnl).toHaveStyle({ color: "var(--al-on-surface-muted)" });
    expect(rMult).toHaveTextContent("0.00R");
    expect(acctPct).toHaveTextContent("0.0%");

    fireEvent.click(within(simulator).getByTestId("what-if-preset-r1"));
    expect(simulator).toHaveAttribute("data-zone", "profit");
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(pnl).toHaveTextContent("+$250");
    expect(rMult).toHaveTextContent("+1.00R");
    expect(acctPct).toHaveTextContent("+1.0%");
    expect(within(simulator).queryByTestId("what-if-reset-btn")).not.toBeInTheDocument();

    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    expect(readout).toHaveTextContent("$220.00 (+10.0%)");
    expect(pnl).toHaveTextContent("+$500");
    expect(rMult).toHaveTextContent("+2.00R");
    expect(acctPct).toHaveTextContent("+2.0%");

    fireEvent.click(within(simulator).getByTestId("what-if-preset-r3"));
    expect(readout).toHaveTextContent("$230.00 (+15.0%)");
    expect(pnl).toHaveTextContent("+$750");
    expect(rMult).toHaveTextContent("+3.00R");
    expect(acctPct).toHaveTextContent("+3.0%");

    // Drag slider smoothly to intermediate fractional price $218.40 (+1.84R -> +$460, +1.8%)
    expect(slider).toHaveAttribute("aria-label", "Simulate exit price");
    fireEvent.change(slider, { target: { value: "218.4" } });
    expect(readout).toHaveTextContent("$218.40 (+9.2%)");
    expect(pnl).toHaveTextContent("+$460");
    expect(rMult).toHaveTextContent("+1.84R");
    expect(acctPct).toHaveTextContent("+1.8%");

    // Drag slider below stop to $185.00 (-1.50R -> -$375, -1.5%)
    fireEvent.change(slider, { target: { value: "185" } });
    expect(simulator).toHaveAttribute("data-zone", "gap_danger");
    expect(readout).toHaveTextContent("$185.00 (-7.5%)");
    expect(pnl).toHaveTextContent("-$375");
    expect(rMult).toHaveTextContent("-1.50R");
    expect(acctPct).toHaveTextContent("-1.5%");

    // Reset button returns cleanly to +1R default
    fireEvent.click(within(simulator).getByTestId("what-if-reset-btn"));
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(pnl).toHaveTextContent("+$250");
    expect(rMult).toHaveTextContent("+1.00R");
    expect(within(simulator).queryByTestId("what-if-reset-btn")).not.toBeInTheDocument();
  });

  it("stays live-synced when TradeDisciplinePlanner Risk % (1% -> 2%) changes and auto-resets when Entry Anchor or ticker changes", () => {
    const view = renderPlanner();

    const simulator = screen.getByTestId("what-if-price-simulator");
    const pnl = within(simulator).getByTestId("what-if-pnl");
    const rMult = within(simulator).getByTestId("what-if-r-multiple");
    const acctPct = within(simulator).getByTestId("what-if-account-pct");
    const readout = within(simulator).getByTestId("what-if-price-readout");

    // Move simulator to +2R ($220.00 -> +$500, +2.00R, +2.0%)
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    expect(readout).toHaveTextContent("$220.00 (+10.0%)");
    expect(pnl).toHaveTextContent("+$500");
    expect(rMult).toHaveTextContent("+2.00R");
    expect(acctPct).toHaveTextContent("+2.0%");

    // Switch Risk % from 1.0% -> 2.0% (shares double 25 -> 50): preserves $220.00 target while doubling P&L & Account Impact!
    const riskGroup = screen.getByRole("group", { name: /max risk per trade/i });
    fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));

    expect(readout).toHaveTextContent("$220.00 (+10.0%)");
    expect(pnl).toHaveTextContent("+$1,000");
    expect(rMult).toHaveTextContent("+2.00R");
    expect(acctPct).toHaveTextContent("+4.0%");

    // Switch Entry Anchor from Spot ($200) -> 20d SMA ($195, stop $190 -> risk $5, new +1R = $200):
    // simulator automatically resets to new anchor's +1R ($200.00)
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "20d SMA" }));

    expect(readout).toHaveTextContent("$200.00 (+2.6%)");
    expect(rMult).toHaveTextContent("+1.00R");
    expect(pnl).toHaveTextContent("+$500");
    expect(acctPct).toHaveTextContent("+2.0%");
    expect(within(simulator).queryByTestId("what-if-reset-btn")).not.toBeInTheDocument();

    // Drag off default, then switch ticker to MSFT -> simulator auto-resets cleanly to MSFT +1R
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r3"));
    expect(readout).toHaveTextContent("$210.00 (+7.7%)");

    view.rerender(
      <TradeDisciplinePlanner
        ticker="MSFT"
        currencyPrefix="$"
        spot={400}
        sma20={392}
        sma50={385}
        support={380}
        resistance={440}
        rsi14={52}
        consensusSignal="BULLISH"
        evidenceScorePct={85}
      />,
    );

    const msftSim = screen.getByTestId("what-if-price-simulator");
    // Entry $400, stop $380 -> risk $20 -> default +1R = $420.00 (+5.0%)
    expect(within(msftSim).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$420.00 (+5.0%)",
    );
    expect(within(msftSim).getByTestId("what-if-r-multiple")).toHaveTextContent(
      "+1.00R",
    );
    expect(within(msftSim).queryByTestId("what-if-reset-btn")).not.toBeInTheDocument();
  });

  it("renders HKEX board-lot HK$ currency inside TradeDisciplinePlanner and hides cleanly on 0-lot or invalid entry", () => {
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

    const simulator = screen.getByTestId("what-if-price-simulator");
    // HK$250k × 1% = HK$2,500 -> 100 sh (1 lot), entry HK$520, stop HK$495, +1R = HK$545
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$545.00 (+4.8%)",
    );
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("+HK$2,500");
    expect(within(simulator).getByTestId("what-if-r-multiple")).toHaveTextContent("+1.00R");
    expect(within(simulator).getByTestId("what-if-account-pct")).toHaveTextContent("+1.0%");
    expect(simulator).toHaveTextContent("100 sh (1 lot)");

    // Snap to Gap -5% (HK$470.25 -> -HK$4,975, -1.99R, -2.0%)
    fireEvent.click(within(simulator).getByTestId("what-if-preset-gap5"));
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$470.25 (-9.6%)",
    );
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("-HK$4,975");
    expect(within(simulator).getByTestId("what-if-r-multiple")).toHaveTextContent("-1.99R");
    expect(within(simulator).getByTestId("what-if-account-pct")).toHaveTextContent("-2.0%");

    // Dropping account to HK$100k yields 0 HKEX lots -> simulator hides cleanly
    const presetGroup = screen.getByRole("group", { name: /account size presets/i });
    fireEvent.click(within(presetGroup).getByRole("button", { name: "HK$100k" }));
    expect(screen.queryByTestId("what-if-price-simulator")).not.toBeInTheDocument();
  });

  it("supports SHORT direction setups inside TradeDisciplinePlanner and hides on invalid standalone inputs", () => {
    renderPlanner({
      ticker: "TSLA",
      currencyPrefix: "$",
      spot: 200,
      sma20: 195,
      sma50: 192,
      support: 190,
      resistance: 220,
      consensusSignal: "BEARISH",
      direction: "SHORT",
    });

    // Entry $200, mirrored SHORT stop $210, 25 shares, default +1R = $190.00 (-5.0% price -> +$250 profit!)
    const simulator = screen.getByTestId("what-if-price-simulator");
    expect(simulator).toHaveAttribute("data-direction", "SHORT");
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$190.00 (-5.0%)",
    );
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("+$250");
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveStyle({
      color: "var(--al-green-fg)",
    });
    expect(within(simulator).getByTestId("what-if-r-multiple")).toHaveTextContent("+1.00R");

    // Gap -5% on SHORT jumps ABOVE stop ($220.50 -> -$512.50, -2.05R)
    fireEvent.click(within(simulator).getByTestId("what-if-preset-gap5"));
    expect(simulator).toHaveAttribute("data-zone", "gap_danger");
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$220.50 (+10.3%)",
    );
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("-$512.50");
    expect(within(simulator).getByTestId("what-if-r-multiple")).toHaveTextContent("-2.05R");

    // Standalone guard returns null when shares === 0 or stop is incoherent
    cleanup();
    const { container } = render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});

describe("Cycle 96 Track 96A: What-If instant execution triggers (Arm Alert & Copy What-If)", () => {
  it("builds smart alert specs via buildWhatIfAlertSpec for US LONG, US SHORT, and HKEX 0700.HK Rule 501 (HK$0.20 grid)", () => {
    // 1. US LONG target above entry
    expect(
      buildWhatIfAlertSpec({
        ticker: " nvda ",
        simulatedPrice: 218.4,
        entryPrice: 200,
        stopPrice: 190,
        direction: "LONG",
        currencyPrefix: "$",
      }),
    ).toEqual({
      id: "NVDA:whatif:above:218.40",
      ticker: "NVDA",
      kind: "target",
      label: "What-If Target",
      price: 218.4,
      direction: "above",
      currencyPrefix: "$",
      isHkexTickSnapped: false,
    });

    // 2. US LONG pullback below entry (above stop)
    expect(
      buildWhatIfAlertSpec({
        ticker: "NVDA",
        simulatedPrice: 195,
        entryPrice: 200,
        stopPrice: 190,
        direction: "LONG",
        currencyPrefix: "$",
      }),
    ).toEqual({
      id: "NVDA:whatif:below:195.00",
      ticker: "NVDA",
      kind: "entry",
      label: "What-If Pullback",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
      isHkexTickSnapped: false,
    });

    // 3. US LONG at or below stop -> kind: "stop", label: "What-If Stop"
    expect(
      buildWhatIfAlertSpec({
        ticker: "NVDA",
        simulatedPrice: 180.5,
        entryPrice: 200,
        stopPrice: 190,
        direction: "LONG",
        currencyPrefix: "$",
      }),
    ).toEqual({
      id: "NVDA:whatif:below:180.50",
      ticker: "NVDA",
      kind: "stop",
      label: "What-If Stop",
      price: 180.5,
      direction: "below",
      currencyPrefix: "$",
      isHkexTickSnapped: false,
    });

    // 4. US SHORT target below entry, bounce entry above entry, and stop above stop
    expect(
      buildWhatIfAlertSpec({
        ticker: "TSLA",
        simulatedPrice: 185,
        entryPrice: 200,
        stopPrice: 210,
        direction: "SHORT",
        currencyPrefix: "$",
      }),
    ).toEqual({
      id: "TSLA:whatif:below:185.00",
      ticker: "TSLA",
      kind: "target",
      label: "What-If Target",
      price: 185,
      direction: "below",
      currencyPrefix: "$",
      isHkexTickSnapped: false,
    });

    expect(
      buildWhatIfAlertSpec({
        ticker: "TSLA",
        simulatedPrice: 205,
        entryPrice: 200,
        stopPrice: 210,
        direction: "SHORT",
        currencyPrefix: "$",
      }),
    ).toEqual({
      id: "TSLA:whatif:above:205.00",
      ticker: "TSLA",
      kind: "entry",
      label: "What-If Bounce",
      price: 205,
      direction: "above",
      currencyPrefix: "$",
      isHkexTickSnapped: false,
    });

    expect(
      buildWhatIfAlertSpec({
        ticker: "TSLA",
        simulatedPrice: 215,
        entryPrice: 200,
        stopPrice: 210,
        direction: "SHORT",
        currencyPrefix: "$",
      }),
    ).toEqual({
      id: "TSLA:whatif:above:215.00",
      ticker: "TSLA",
      kind: "stop",
      label: "What-If Stop",
      price: 215,
      direction: "above",
      currencyPrefix: "$",
      isHkexTickSnapped: false,
    });

    // 5. HKEX 0700.HK Rule 501 tick-snapping on the HK$0.20 grid (HK$200–HK$500 band)
    const hkTarget = buildWhatIfAlertSpec({
      ticker: "0700.HK",
      simulatedPrice: 435.15,
      entryPrice: 410,
      stopPrice: 390,
      direction: "LONG",
      currencyPrefix: "HK$",
    });
    expect(hkTarget).toEqual({
      id: "0700.HK:whatif:above:435.20",
      ticker: "0700.HK",
      kind: "target",
      label: "What-If Target",
      price: 435.2,
      direction: "above",
      currencyPrefix: "HK$",
      isHkexTickSnapped: true,
    });
    expect(isValidHkexTick(hkTarget!.price)).toBe(true);

    const hkPullback = buildWhatIfAlertSpec({
      ticker: "0700.HK",
      simulatedPrice: 402.07,
      entryPrice: 410,
      stopPrice: 390,
      direction: "LONG",
      currencyPrefix: "HK$",
    });
    expect(hkPullback).toEqual({
      id: "0700.HK:whatif:below:402.00",
      ticker: "0700.HK",
      kind: "entry",
      label: "What-If Pullback",
      price: 402,
      direction: "below",
      currencyPrefix: "HK$",
      isHkexTickSnapped: true,
    });
    expect(isValidHkexTick(hkPullback!.price)).toBe(true);

    const hkGapStop = buildWhatIfAlertSpec({
      ticker: "0700.HK",
      simulatedPrice: 470.25,
      entryPrice: 520,
      stopPrice: 495,
      direction: "LONG",
      currencyPrefix: "HK$",
    });
    expect(hkGapStop).toEqual({
      id: "0700.HK:whatif:below:470.20",
      ticker: "0700.HK",
      kind: "stop",
      label: "What-If Stop",
      price: 470.2,
      direction: "below",
      currencyPrefix: "HK$",
      isHkexTickSnapped: true,
    });
    expect(isValidHkexTick(hkGapStop!.price)).toBe(true);

    // Already on-tick HKEX price keeps isHkexTickSnapped: false while staying tick-valid
    const hkAlreadyValid = buildWhatIfAlertSpec({
      ticker: "0700.HK",
      simulatedPrice: 420.2,
      entryPrice: 410,
      stopPrice: 390,
      direction: "LONG",
    });
    expect(hkAlreadyValid?.price).toBe(420.2);
    expect(hkAlreadyValid?.currencyPrefix).toBe("HK$");
    expect(hkAlreadyValid?.isHkexTickSnapped).toBe(false);

    // 6. Entry (0% move) & invalid inputs return null
    expect(
      buildWhatIfAlertSpec({
        ticker: "NVDA",
        simulatedPrice: 200,
        entryPrice: 200,
        stopPrice: 190,
        direction: "LONG",
        currencyPrefix: "$",
      }),
    ).toBeNull();
    expect(
      buildWhatIfAlertSpec({
        ticker: "",
        simulatedPrice: 210,
        entryPrice: 200,
        stopPrice: 190,
        direction: "LONG",
      }),
    ).toBeNull();
    expect(
      buildWhatIfAlertSpec({
        ticker: "NVDA",
        simulatedPrice: 0,
        entryPrice: 200,
        stopPrice: 190,
        direction: "LONG",
      }),
    ).toBeNull();
  });

  it("formats crisp 1-line Markdown summaries via buildWhatIfScenarioSummary with HKEX Rule 501 tick precision", () => {
    const usEval = evaluateWhatIfPrice({
      simulatedPrice: 218.4,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    const usSummary = buildWhatIfScenarioSummary({
      ticker: "NVDA",
      direction: "LONG",
      currencyPrefix: "$",
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      evaluation: usEval,
    });
    expect(usSummary).toContain("**NVDA (LONG What-If)**");
    expect(usSummary).toContain("$218.40");
    expect(usSummary).toContain("+9.2%");
    expect(usSummary).toContain("+$460");
    expect(usSummary).toContain("+1.84R");
    expect(usSummary).toContain("+1.8% acct");
    expect(usSummary).not.toContain("HKEX Tick");

    const hkEval = evaluateWhatIfPrice({
      simulatedPrice: 470.25,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkSummary = buildWhatIfScenarioSummary({
      ticker: "0700.HK",
      direction: "LONG",
      currencyPrefix: "HK$",
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      evaluation: hkEval,
      boardLotSize: 100,
      boardLots: 1,
    });
    expect(hkSummary).toContain("**0700.HK (LONG What-If)**");
    expect(hkSummary).toContain("HK$470.25");
    expect(hkSummary).toContain("-9.6%");
    expect(hkSummary).toContain("HKEX Tick HK$470.20 (HK$0.20 grid)");
    expect(hkSummary).toContain("-HK$4,975");
    expect(hkSummary).toContain("-1.99R");
    expect(hkSummary).toContain("100 sh (1 lot)");
  });

  it("arms and disarms live level alerts via what-if-arm-alert-btn with playDeskSound('arm'), zero duplicate checkmarks, and dark-mode safe gold styling", () => {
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
    const armBtn = within(simulator).getByTestId("what-if-arm-alert-btn");

    // Default +1R ($210.00): unarmed high-contrast gold accent (NO al-chip-btn override conflict)
    expect(armBtn).toBeEnabled();
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn).toHaveTextContent("Arm Alert @ $210.00");
    expect(armBtn.className).toContain("bg-[#fef9eb]");
    expect(armBtn.className).toContain("text-[#7c5a00]");
    expect(armBtn.className).toContain("dark:bg-[#241d0c]");
    expect(armBtn.className).toContain("dark:text-[#f5d57a]");
    expect(armBtn.className).toContain("print:hidden");
    expect(armBtn.className).not.toContain("al-chip-btn");
    expect(armBtn.className).not.toContain("al-glass");

    // Click to arm alert -> persisted in level-alerts-store, plays "arm", flips to emerald <Check /> Alert Armed
    fireEvent.click(armBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("arm");
    expect(armBtn).toHaveAttribute("aria-pressed", "true");
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveTextContent("Alert Armed");
    expect(armBtn.textContent).not.toContain("✓");
    expect(armBtn.querySelector("svg")).not.toBeNull();

    let stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: "NVDA:whatif:above:210.00",
      ticker: "NVDA",
      kind: "target",
      label: "What-If Target",
      price: 210,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 200,
    });

    // Click again to disarm cleanly
    fireEvent.click(armBtn);
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn).toHaveTextContent("Arm Alert @ $210.00");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();

    // Drag to pullback $195.00 -> arms kind:"entry", direction:"below", "What-If Pullback"
    fireEvent.change(within(simulator).getByTestId("what-if-slider"), {
      target: { value: "195" },
    });
    expect(armBtn).toHaveTextContent("Arm Alert @ $195.00");
    fireEvent.click(armBtn);
    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: "NVDA:whatif:below:195.00",
      kind: "entry",
      label: "What-If Pullback",
      price: 195,
      direction: "below",
    });

    // Click Entry 0R preset (0% move) -> arm button cleanly disables
    fireEvent.click(within(simulator).getByTestId("what-if-preset-entry"));
    expect(armBtn).toBeDisabled();
    expect(armBtn).toHaveTextContent("Arm Alert");
  });

  it("arms HKEX Rule 501 tick-snapped alerts for 0700.HK and directional SHORT target alerts for TSLA", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // 1. HKEX 0700.HK Gap -5% (HK$470.25 -> snapped to HK$470.20 on HK$0.20 Rule 501 grid)
    const hkView = render(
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

    const hkSim = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(hkSim).getByTestId("what-if-preset-gap5"));

    const hkArmBtn = within(hkSim).getByTestId("what-if-arm-alert-btn");
    expect(hkArmBtn).toHaveTextContent("Arm Alert @ HK$470.20");
    expect(within(hkSim).getByTestId("what-if-alert-context")).toHaveTextContent(
      "What-If Stop (below HK$470.20 · HKEX Rule 501)",
    );

    fireEvent.click(hkArmBtn);
    expect(soundSpy).toHaveBeenCalledWith("arm");
    expect(hkArmBtn).toHaveTextContent("Alert Armed");
    expect(hkArmBtn.textContent).not.toContain("✓");

    let stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored[0]).toMatchObject({
      id: "0700.HK:whatif:below:470.20",
      ticker: "0700.HK",
      kind: "stop",
      label: "What-If Stop",
      price: 470.2,
      direction: "below",
      currencyPrefix: "HK$",
    });
    expect(isValidHkexTick(stored[0].price)).toBe(true);
    hkView.unmount();

    // 2. US SHORT TSLA (+1R $190.00 -> kind: "target", direction: "below")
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
    const shortArmBtn = screen.getByTestId("what-if-arm-alert-btn");
    expect(shortArmBtn).toHaveTextContent("Arm Alert @ $190.00");
    fireEvent.click(shortArmBtn);

    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored.find((r) => r.id === "TSLA:whatif:below:190.00")).toMatchObject({
      ticker: "TSLA",
      kind: "target",
      label: "What-If Target",
      price: 190,
      direction: "below",
    });
  });

  it("copies What-If scenario via what-if-copy-btn with playDeskSound('tick'), 2s Copied state, zero duplicate checkmarks, unmount timer cleanup, and zero al-glass", async () => {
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
      const actionBar = within(simulator).getByTestId("what-if-action-bar");
      const copyBtn = within(simulator).getByTestId("what-if-copy-btn");

      // Zero .al-glass anywhere, solid editorial surface, mobile flex-wrap & print:hidden guards
      expect(simulator.className).toContain("bg-white");
      expect(simulator.className).toContain("dark:bg-[#161e2e]");
      expect(simulator.className).not.toContain("al-glass");
      expect(simulator.querySelector(".al-glass")).toBeNull();
      expect(actionBar).toHaveClass("flex-wrap", "gap-2", "min-w-0", "max-w-full");
      expect(copyBtn).toHaveClass("print:hidden", "shrink-0");
      expect(copyBtn).toHaveTextContent("Copy What-If");

      // Move to Gap -5% (HK$470.25 -> HKEX Tick HK$470.20) then click Copy What-If
      fireEvent.click(within(simulator).getByTestId("what-if-preset-gap5"));

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const copiedPayload = writeText.mock.calls[0][0] as string;
      expect(copiedPayload).toContain("0700.HK");
      expect(copiedPayload).toContain("HK$470.25");
      expect(copiedPayload).toContain("-9.6%");
      expect(copiedPayload).toContain("HKEX Tick HK$470.20 (HK$0.20 grid)");
      expect(copiedPayload).toContain("-HK$4,975");
      expect(copiedPayload).toContain("-1.99R");

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();

      // Reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(copyBtn).toHaveTextContent("Copy What-If");

      // Trigger another copy and unmount mid-timer -> cleans up pending timeout cleanly
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveTextContent("Copied");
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
});
