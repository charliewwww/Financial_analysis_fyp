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
  buildWhatIfNoteText,
  buildWhatIfScenarioSummary,
  computeWhatIfBounds,
  evaluateWhatIfPrice,
  evaluateWhatIfWithFees,
  stepWhatIfPrice,
  WhatIfPriceSimulator,
} from "@/components/WhatIfPriceSimulator";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";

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
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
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

describe("Cycle 105 Track 105A: Broker Fee Reality toggle & net after-fee What-If evaluation", () => {
  it("evaluates exact 2-way broker fees, HKEX 0.10% stamp duty, net P&L, and break-even for 0700.HK (Futu) vs NVDA (IBKR)", () => {
    // 1. HKEX 0700.HK LONG (Futu / Moomoo): 100 sh @ HK$520 -> HK$545 (+1R = +HK$2,500 gross)
    const hkEval = evaluateWhatIfPrice({
      simulatedPrice: 545,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkFees = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 545,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkEval,
      broker: "futu",
    });

    expect(hkFees).toEqual({
      entryFees: 73.42,
      exitFees: 76.63,
      roundTripFees: 150.05,
      stampDutyTotal: 107,
      netPnlAmount: 2349.95,
      netAccountImpactPct: 0.94,
      feeAdjustedBreakEvenPrice: 521.5,
      brokerLabel: "Futu / Moomoo",
    });

    // 2. US NVDA LONG (IBKR): 25 sh @ $200 -> $210 (+1R = +$250 gross, zero stamp duty)
    const usEval = evaluateWhatIfPrice({
      simulatedPrice: 210,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    const usFees = evaluateWhatIfWithFees({
      ticker: "NVDA",
      entryPrice: 200,
      simulatedPrice: 210,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
      evaluation: usEval,
      broker: "ibkr",
    });

    expect(usFees).toEqual({
      entryFees: 1,
      exitFees: 1,
      roundTripFees: 2,
      stampDutyTotal: 0,
      netPnlAmount: 248,
      netAccountImpactPct: 0.99,
      feeAdjustedBreakEvenPrice: 200.08,
      brokerLabel: "IBKR",
    });

    // 3. Defensive zero-account & zero-shares guard returns finite zeroes with zero NaN
    const zeroFees = evaluateWhatIfWithFees({
      ticker: "NVDA",
      entryPrice: 200,
      simulatedPrice: 210,
      shares: 0,
      direction: "LONG",
      accountSize: 0,
      evaluation: {
        ...usEval,
        pnlAmount: 0,
      },
      broker: "ibkr",
    });
    expect(zeroFees.roundTripFees).toBe(0);
    expect(zeroFees.netAccountImpactPct).toBe(0);
    expect(zeroFees.feeAdjustedBreakEvenPrice).toBe(200);
    expect(Number.isFinite(zeroFees.netPnlAmount)).toBe(true);
  });

  it("computes directional LONG vs SHORT fee-adjusted break-even and reveals gross-profit-to-net-loss fee drag", () => {
    // LONG 0700.HK: small +HK$1.00 move (+HK$100 gross) flips to a NET LOSS after HKEX stamp duty + Futu fees
    const smallGreenEval = evaluateWhatIfPrice({
      simulatedPrice: 521,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkDrag = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 521,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: smallGreenEval,
      broker: "Futu / Moomoo",
    });
    expect(smallGreenEval.pnlAmount).toBe(100);
    expect(hkDrag.roundTripFees).toBe(147.85);
    expect(hkDrag.stampDutyTotal).toBe(105);
    expect(hkDrag.netPnlAmount).toBe(-47.85);
    expect(hkDrag.feeAdjustedBreakEvenPrice).toBe(521.48);
    expect(hkDrag.feeAdjustedBreakEvenPrice).toBeGreaterThan(520);

    // SHORT TSLA (Futu): break-even sits BELOW entry price because fees require extra downside
    const shortEval = evaluateWhatIfPrice({
      simulatedPrice: 190,
      entryPrice: 200,
      stopPrice: 210,
      shares: 25,
      direction: "SHORT",
      accountSize: 25_000,
    });
    const shortFees = evaluateWhatIfWithFees({
      ticker: "TSLA",
      entryPrice: 200,
      simulatedPrice: 190,
      shares: 25,
      direction: "SHORT",
      accountSize: 25_000,
      evaluation: shortEval,
      broker: "futu",
    });
    expect(shortFees.roundTripFees).toBe(3.98);
    expect(shortFees.netPnlAmount).toBe(246.02);
    expect(shortFees.feeAdjustedBreakEvenPrice).toBe(199.84);
    expect(shortFees.feeAdjustedBreakEvenPrice).toBeLessThan(200);

    // Extreme low-price SHORT clamps break-even safely at 0 (never negative)
    const pennyShort = evaluateWhatIfWithFees({
      ticker: "PENNY",
      entryPrice: 0.05,
      simulatedPrice: 0.04,
      shares: 10,
      direction: "SHORT",
      accountSize: 10_000,
      evaluation: evaluateWhatIfPrice({
        simulatedPrice: 0.04,
        entryPrice: 0.05,
        stopPrice: 0.06,
        shares: 10,
        direction: "SHORT",
        accountSize: 10_000,
      }),
      broker: "hsbc",
    });
    expect(pennyShort.feeAdjustedBreakEvenPrice).toBe(0);
  });

  it("keeps buildWhatIfScenarioSummary backward-compatible and appends net fee line only when feeImpact is passed", () => {
    const hkEval = evaluateWhatIfPrice({
      simulatedPrice: 545,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkFeeImpact = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 545,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkEval,
      broker: "futu",
    });

    const grossOnly = buildWhatIfScenarioSummary({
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
    expect(grossOnly).not.toContain("Net after");
    expect(grossOnly).not.toContain("Fee break-even");

    const withFees = buildWhatIfScenarioSummary({
      ticker: "0700.HK",
      direction: "LONG",
      currencyPrefix: "HK$",
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      evaluation: hkEval,
      boardLotSize: 100,
      boardLots: 1,
      feeImpact: hkFeeImpact,
    });
    expect(withFees.startsWith(grossOnly)).toBe(true);
    expect(withFees).toContain(
      "Net after Futu / Moomoo fees (-HK$150.05): +HK$2,349.95 · Fee break-even HK$521.50",
    );
  });

  it("toggles whatif-fee-toggle ON/OFF on 0700.HK to show/hide whatif-fee-breakdown, live Net P&L, HKEX stamp duty, break-even, and plays 'tick' sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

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
    const feeToggle = within(simulator).getByTestId("whatif-fee-toggle");

    // Defaults to OFF -> calm initial density, no fee strip rendered
    expect(feeToggle).toHaveAttribute("aria-pressed", "false");
    expect(
      within(simulator).queryByTestId("whatif-fee-breakdown"),
    ).not.toBeInTheDocument();

    // Toggle ON -> plays "tick" and mounts solid fee breakdown for 0700.HK +1R (HK$545)
    fireEvent.click(feeToggle);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(feeToggle).toHaveAttribute("aria-pressed", "true");

    const breakdown = within(simulator).getByTestId("whatif-fee-breakdown");
    const netPnl = within(breakdown).getByTestId("whatif-net-pnl");
    const roundTrip = within(breakdown).getByTestId("whatif-roundtrip-fees");
    const breakEven = within(breakdown).getByTestId("whatif-breakeven-price");

    expect(breakdown).toHaveAttribute("data-broker", "futu");
    expect(breakdown).toHaveAttribute("data-market", "HKEX");
    expect(netPnl).toHaveTextContent("+HK$2,349.95");
    expect(netPnl.className).toContain("text-emerald-700");
    expect(roundTrip).toHaveTextContent("-HK$150.05");
    expect(roundTrip).toHaveTextContent("incl. HKEX stamp duty");
    expect(breakEven).toHaveTextContent("HK$521.50");

    // Snap to Entry 0R (HK$520) -> gross $0 becomes red net loss -HK$146.84 after fees
    fireEvent.click(within(simulator).getByTestId("what-if-preset-entry"));
    expect(netPnl).toHaveTextContent("-HK$146.84");
    expect(netPnl.className).toContain("text-red-700");
    expect(roundTrip).toHaveTextContent("-HK$146.84");
    expect(breakEven).toHaveTextContent("HK$521.47");

    // Toggle OFF -> plays "tick" again and unmounts breakdown cleanly
    fireEvent.click(feeToggle);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(feeToggle).toHaveAttribute("aria-pressed", "false");
    expect(
      within(simulator).queryByTestId("whatif-fee-breakdown"),
    ).not.toBeInTheDocument();
  });

  it("syncs fee schedule live to preferredBroker in risk-profile-store for US NVDA and SHORT TSLA", () => {
    savePersonalRiskProfile({ preferredBroker: "IBKR" });

    const usView = render(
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

    const breakdown = within(simulator).getByTestId("whatif-fee-breakdown");
    expect(breakdown).toHaveAttribute("data-broker", "ibkr");
    expect(breakdown).toHaveAttribute("data-market", "US");
    expect(breakdown).toHaveTextContent("IBKR");
    expect(within(breakdown).getByTestId("whatif-net-pnl")).toHaveTextContent("+$248");
    expect(within(breakdown).getByTestId("whatif-roundtrip-fees")).toHaveTextContent(
      "-$2.00",
    );
    expect(
      within(breakdown).getByTestId("whatif-roundtrip-fees"),
    ).not.toHaveTextContent("HKEX stamp duty");
    expect(within(breakdown).getByTestId("whatif-breakeven-price")).toHaveTextContent(
      "$200.08",
    );

    // Switching saved preferredBroker in risk-profile-store reactively updates live breakdown
    act(() => {
      savePersonalRiskProfile({ preferredBroker: "Futu / Moomoo" });
    });
    expect(breakdown).toHaveAttribute("data-broker", "futu");
    expect(within(breakdown).getByTestId("whatif-net-pnl")).toHaveTextContent(
      "+$246.02",
    );
    expect(within(breakdown).getByTestId("whatif-roundtrip-fees")).toHaveTextContent(
      "-$3.98",
    );
    expect(within(breakdown).getByTestId("whatif-breakeven-price")).toHaveTextContent(
      "$200.16",
    );
    usView.unmount();

    // SHORT TSLA displays fee-adjusted break-even below entry ($199.84)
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
    fireEvent.click(screen.getByTestId("whatif-fee-toggle"));
    expect(screen.getByTestId("whatif-breakeven-price")).toHaveTextContent("$199.84");
    expect(screen.getByTestId("whatif-net-pnl")).toHaveTextContent("+$246.02");
  });

  it("includes net after-fee summary in Copy What-If clipboard output ONLY when Est. Fees is toggled ON", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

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
    const copyBtn = within(simulator).getByTestId("what-if-copy-btn");
    const feeToggle = within(simulator).getByTestId("whatif-fee-toggle");

    // 1. Copy while Est. Fees is OFF -> gross-only 1-line summary
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    const grossPayload = writeText.mock.calls[0][0] as string;
    expect(grossPayload).toContain("**0700.HK (LONG What-If)**");
    expect(grossPayload).not.toContain("Net after");
    expect(grossPayload).not.toContain("Fee break-even");

    // 2. Toggle Est. Fees ON and copy -> appends crisp net-after-fee line
    fireEvent.click(feeToggle);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    const netPayload = writeText.mock.calls[1][0] as string;
    expect(netPayload).toContain(
      "Net after Futu / Moomoo fees (-HK$150.05): +HK$2,349.95 · Fee break-even HK$521.50",
    );

    // 3. Toggle Est. Fees back OFF and copy -> returns to gross-only summary
    fireEvent.click(feeToggle);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledTimes(3);
    const revertedPayload = writeText.mock.calls[2][0] as string;
    expect(revertedPayload).not.toContain("Net after");
    expect(revertedPayload).not.toContain("Fee break-even");
  });

  it("enforces explicit Light & Dark high-contrast toggle styling (zero .al-chip-btn), solid opaque breakdown, mobile wrap guards, and zero .al-glass", () => {
    render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        shares={100}
        direction="LONG"
        accountSize={250_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const feeToggle = within(simulator).getByTestId("whatif-fee-toggle");

    // Inactive neutral styling + print:hidden + zero .al-chip-btn / zero .al-glass
    expect(feeToggle.className).toContain("print:hidden");
    expect(feeToggle.className).toContain("border-[var(--al-outline)]");
    expect(feeToggle.className).toContain("bg-slate-50");
    expect(feeToggle.className).toContain("text-slate-700");
    expect(feeToggle.className).toContain("dark:bg-[#1e293b]");
    expect(feeToggle.className).toContain("dark:text-slate-200");
    expect(feeToggle.className).not.toContain("al-chip-btn");
    expect(feeToggle.className).not.toContain("al-glass");

    // Active brushed-gold high-contrast Light & Dark styling + zero .al-chip-btn
    fireEvent.click(feeToggle);
    expect(feeToggle.className).toContain("border-[var(--al-gold)]");
    expect(feeToggle.className).toContain("bg-[#fef9eb]");
    expect(feeToggle.className).toContain("text-[#7c5a00]");
    expect(feeToggle.className).toContain("dark:bg-[#241d0c]");
    expect(feeToggle.className).toContain("dark:text-[#f5d57a]");
    expect(feeToggle.className).not.toContain("al-chip-btn");
    expect(feeToggle.className).not.toContain("al-glass");

    // Solid opaque breakdown panel + zero .al-glass anywhere in simulator + mobile overflow guards
    const breakdown = within(simulator).getByTestId("whatif-fee-breakdown");
    expect(breakdown.className).toContain("bg-white");
    expect(breakdown.className).toContain("dark:bg-[#161e2e]");
    expect(breakdown.className).toContain("tabular-nums");
    expect(breakdown.className).toContain("min-w-0");
    expect(breakdown.className).toContain("max-w-full");
    expect(breakdown.className).not.toContain("al-glass");
    expect(simulator.querySelector(".al-glass")).toBeNull();
  });
});

describe("Cycle 119 Track 119B: Precision -1/+1 Tick Stepper & 1-Click Save to Note", () => {
  beforeEach(() => {
    clearTickerNotes();
  });

  afterEach(() => {
    clearTickerNotes();
  });

  it("steps US equities cleanly by bounds.step with 2-decimal rounding and [minPrice, maxPrice] clamping", () => {
    const usBounds = { minPrice: 178.6, maxPrice: 232.5, step: 0.05 };

    expect(stepWhatIfPrice(210, 1, usBounds, false)).toBe(210.05);
    expect(stepWhatIfPrice(210, -1, usBounds, false)).toBe(209.95);
    expect(stepWhatIfPrice(210.1, 1, { minPrice: 100, maxPrice: 300, step: 0.2 }, false)).toBe(210.3);

    // Clamps cleanly at bounds
    expect(stepWhatIfPrice(232.5, 1, usBounds, false)).toBe(232.5);
    expect(stepWhatIfPrice(232.48, 1, usBounds, false)).toBe(232.5);
    expect(stepWhatIfPrice(178.6, -1, usBounds, false)).toBe(178.6);
    expect(stepWhatIfPrice(178.62, -1, usBounds, false)).toBe(178.6);

    // Non-finite input falls back safely without NaN
    expect(Number.isFinite(stepWhatIfPrice(Number.NaN, 1, usBounds, false))).toBe(true);
  });

  it("steps HKEX (.HK) prices strictly by HKEX Rule 501 spread ticks including exact band-boundary crossings and clamping", () => {
    // Band boundary HK$100.00: down steps by HK$0.05 -> HK$99.95 (NOT invalid HK$99.90); up steps by HK$0.10 -> HK$100.10
    const b100 = { minPrice: 80, maxPrice: 140, step: 0.05 };
    const downFrom100 = stepWhatIfPrice(100, -1, b100, true);
    const upFrom100 = stepWhatIfPrice(100, 1, b100, true);
    expect(downFrom100).toBe(99.95);
    expect(upFrom100).toBe(100.1);
    expect(isValidHkexTick(downFrom100)).toBe(true);
    expect(isValidHkexTick(upFrom100)).toBe(true);

    // Band boundary HK$200.00: up steps by HK$0.20 -> HK$200.20; down steps by HK$0.10 -> HK$199.90
    const b200 = { minPrice: 160, maxPrice: 260, step: 0.1 };
    expect(stepWhatIfPrice(200, 1, b200, true)).toBe(200.2);
    expect(stepWhatIfPrice(200, -1, b200, true)).toBe(199.9);
    expect(isValidHkexTick(stepWhatIfPrice(200, 1, b200, true))).toBe(true);
    expect(isValidHkexTick(stepWhatIfPrice(200, -1, b200, true))).toBe(true);

    // Mid-band HK$380.00 (HK$200-500 -> HK$0.20 tick): up -> HK$380.20, down -> HK$379.80
    const b380 = { minPrice: 320, maxPrice: 440, step: 0.1 };
    expect(stepWhatIfPrice(380, 1, b380, true)).toBe(380.2);
    expect(stepWhatIfPrice(380, -1, b380, true)).toBe(379.8);
    expect(isValidHkexTick(stepWhatIfPrice(380, 1, b380, true))).toBe(true);

    // Band boundary HK$500.00: down -> HK$499.80 (HK$0.20 tick); up -> HK$500.50 (HK$0.50 tick)
    const b500 = { minPrice: 440, maxPrice: 600, step: 0.1 };
    expect(stepWhatIfPrice(500, -1, b500, true)).toBe(499.8);
    expect(stepWhatIfPrice(500, 1, b500, true)).toBe(500.5);

    // Clamping within [minPrice, maxPrice]
    expect(stepWhatIfPrice(440, -1, b500, true)).toBe(440);
    expect(stepWhatIfPrice(600, 1, b500, true)).toBe(600);
    expect(stepWhatIfPrice(100, -1, { minPrice: 99.98, maxPrice: 120, step: 0.05 }, true)).toBe(99.98);
  });

  it("updates what-if-price-readout and what-if-pnl on US -1/+1 stepper clicks, disables at bounds, and fires playDeskSound('tick')", () => {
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
    const stepperGroup = within(simulator).getByTestId("what-if-stepper-group");
    const stepDown = within(stepperGroup).getByTestId("what-if-step-down");
    const stepUp = within(stepperGroup).getByTestId("what-if-step-up");
    const readout = within(stepperGroup).getByTestId("what-if-price-readout");
    const pnl = within(simulator).getByTestId("what-if-pnl");
    const slider = within(simulator).getByTestId("what-if-slider");

    expect(stepDown).toHaveAttribute("aria-label", "Step simulated price down 1 tick");
    expect(stepUp).toHaveAttribute("aria-label", "Step simulated price up 1 tick");
    expect(stepDown).toBeEnabled();
    expect(stepUp).toBeEnabled();
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(pnl).toHaveTextContent("+$250");

    // Step up 1 tick (+$0.05 -> $210.05, P&L = 10.05 * 25 = +$251.25)
    fireEvent.click(stepUp);
    expect(readout).toHaveTextContent("$210.05 (+5.0%)");
    expect(pnl).toHaveTextContent("+$251.25");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Step down 2 ticks ($210.05 -> $210.00 -> $209.95, P&L = 9.95 * 25 = +$248.75)
    fireEvent.click(stepDown);
    fireEvent.click(stepDown);
    expect(readout).toHaveTextContent("$209.95 (+5.0%)");
    expect(pnl).toHaveTextContent("+$248.75");
    expect(soundSpy).toHaveBeenCalledTimes(3);

    // Move to minPrice ($178.60) -> stepDown disables cleanly, stepUp remains enabled
    fireEvent.change(slider, { target: { value: "178.6" } });
    expect(stepDown).toBeDisabled();
    expect(stepUp).toBeEnabled();

    // Move to maxPrice ($232.50) -> stepUp disables cleanly, stepDown remains enabled
    fireEvent.change(slider, { target: { value: "232.5" } });
    expect(stepUp).toBeDisabled();
    expect(stepDown).toBeEnabled();
  });

  it("steps HKEX (.HK) simulated price interactively along Rule 501 spread ticks including HK$100.00 -> HK$99.95 and HK$380.00 -> HK$380.20", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // 1. Band boundary HK$100.00 (entry 95, stop 90 -> default +1R = HK$100.00)
    const view100 = render(
      <WhatIfPriceSimulator
        ticker="9988.HK"
        currencyPrefix="HK$"
        entryPrice={95}
        stopPrice={90}
        shares={100}
        direction="LONG"
        accountSize={250_000}
      />,
    );

    expect(screen.getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$100.00 (+5.3%)",
    );
    fireEvent.click(screen.getByTestId("what-if-step-down"));
    expect(screen.getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$99.95 (+5.2%)",
    );
    expect(screen.getByTestId("what-if-pnl")).toHaveTextContent("+HK$495");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    view100.unmount();

    // 2. Mid-band HK$380.00 (entry 360, stop 340 -> default +1R = HK$380.00 -> +1 tick = HK$380.20)
    render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={360}
        stopPrice={340}
        shares={100}
        direction="LONG"
        accountSize={250_000}
      />,
    );

    expect(screen.getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$380.00 (+5.6%)",
    );
    fireEvent.click(screen.getByTestId("what-if-step-up"));
    expect(screen.getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$380.20 (+5.6%)",
    );
    expect(screen.getByTestId("what-if-pnl")).toHaveTextContent("+HK$2,020");
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("saves concise <=200-char gross What-If note to ticker-notes-store via what-if-save-note-btn, plays 'complete', and flips to <Check /> Saved to Note with zero duplicate checkmark", () => {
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

    const actionBar = screen.getByTestId("what-if-action-bar");
    const copyBtn = within(actionBar).getByTestId("what-if-copy-btn");
    const saveBtn = within(actionBar).getByTestId("what-if-save-note-btn");

    // Positioned directly after Copy What-If inside what-if-action-bar
    expect(
      Boolean(
        copyBtn.compareDocumentPosition(saveBtn) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(saveBtn).toHaveTextContent("Save to Note");
    expect(saveBtn).toHaveAttribute("data-saved", "false");

    fireEvent.click(saveBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn).toHaveTextContent("Saved to Note");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelector("svg")).not.toBeNull();
    expect(saveBtn.className).toContain("bg-emerald-50");
    expect(saveBtn.className).toContain("dark:bg-emerald-950");

    const saved = getTickerNote("NVDA");
    expect(saved).not.toBeNull();
    expect(saved!.ticker).toBe("NVDA");
    expect(saved!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(saved!.note).toContain("$210.00");
    expect(saved!.note).toContain("+$250");
    expect(saved!.note).toContain("+1.00R");
    expect(saved!.note).toContain("+1.0% acct");
    expect(saved!.note).not.toContain("Fee break-even");
  });

  it("includes net after-fee P&L and fee break-even in saved ticker note when Est. Fees is active (<=200 chars)", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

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

    // Enable Est. Fees (Futu / Moomoo default) then click Save to Note
    fireEvent.click(screen.getByTestId("whatif-fee-toggle"));
    fireEvent.click(screen.getByTestId("what-if-save-note-btn"));

    expect(soundSpy).toHaveBeenCalledWith("complete");

    const saved = getTickerNote("0700.HK");
    expect(saved).not.toBeNull();
    expect(saved!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(saved!.note).toContain("HK$545.00");
    expect(saved!.note).toContain("+HK$2,500");
    expect(saved!.note).toContain("+1.00R");
    expect(saved!.note).toContain("+1.0% acct");
    expect(saved!.note).toContain("Net +HK$2,349.95");
    expect(saved!.note).toContain("HK$521.50");

    // Verify pure helper enforces <=200 chars even under extreme multi-million numbers
    const hugeEval = evaluateWhatIfPrice({
      simulatedPrice: 9995,
      entryPrice: 9000,
      stopPrice: 8500,
      shares: 1000,
      direction: "LONG",
      accountSize: 10_000_000,
    });
    const hugeFees = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 9000,
      simulatedPrice: 9995,
      shares: 1000,
      direction: "LONG",
      accountSize: 10_000_000,
      evaluation: hugeEval,
      broker: "futu",
    });
    const hugeNote = buildWhatIfNoteText({
      direction: "LONG",
      currencyPrefix: "HK$",
      entryPrice: 9000,
      stopPrice: 8500,
      evaluation: hugeEval,
      feeImpact: hugeFees,
    });
    expect(hugeNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
  });

  it("resets Saved to Note feedback cleanly after 2000ms and clears pending timer on unmount", () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    try {
      const { unmount } = render(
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

      const saveBtn = screen.getByTestId("what-if-save-note-btn");

      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveTextContent("Saved to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "true");

      // Still saved just before 2000ms
      act(() => {
        vi.advanceTimersByTime(1999);
      });
      expect(saveBtn).toHaveTextContent("Saved to Note");

      // Resets cleanly at 2000ms
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(saveBtn).toHaveTextContent("Save to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");

      // Trigger save again then unmount mid-timer -> cleans up pending timeout safely
      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveTextContent("Saved to Note");
      const clearCountBeforeUnmount = clearTimeoutSpy.mock.calls.length;

      unmount();
      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThan(
        clearCountBeforeUnmount,
      );

      act(() => {
        vi.advanceTimersByTime(3000);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces zero .al-glass, zero backdrop-blur, print:hidden, solid surfaces, and mobile wrap guards on Cycle 119B stepper & Save to Note controls", () => {
    render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        shares={100}
        direction="LONG"
        accountSize={250_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const stepperGroup = within(simulator).getByTestId("what-if-stepper-group");
    const stepDown = within(stepperGroup).getByTestId("what-if-step-down");
    const stepUp = within(stepperGroup).getByTestId("what-if-step-up");
    const saveBtn = within(simulator).getByTestId("what-if-save-note-btn");

    expect(stepperGroup).toHaveClass("min-w-0", "max-w-full");
    for (const btn of [stepDown, stepUp]) {
      expect(btn).toHaveClass("al-print-hide", "print:hidden", "size-6");
      expect(btn.className).toContain("bg-slate-50");
      expect(btn.className).toContain("dark:bg-[#1e293b]");
      expect(btn.className).toContain("border-[var(--al-outline)]");
      expect(btn.className).toContain("hover:border-[var(--al-gold)]");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
    }

    expect(saveBtn).toHaveClass("al-print-hide", "print:hidden", "shrink-0", "max-w-full");
    expect(saveBtn.className).not.toContain("al-glass");
    expect(saveBtn.className).not.toContain("backdrop-blur");

    // Zero .al-glass or backdrop-blur anywhere inside rendered DOM
    expect(simulator.querySelector(".al-glass")).toBeNull();
    expect(simulator.innerHTML).not.toContain("al-glass");
    expect(simulator.innerHTML).not.toContain("backdrop-blur");
  });
});

describe("Cycle 126 Track 126C: 1-Click Hide $ Privacy Mask & Privacy-Safe Exports", () => {
  beforeEach(() => {
    clearTickerNotes();
  });

  afterEach(() => {
    clearTickerNotes();
  });

  it("masks gross P&L to [Hidden] in buildWhatIfScenarioSummary when hideMoney is true while preserving prices, shares/lots, %, R-multiple, and backward-compat when omitted", () => {
    const usEval = evaluateWhatIfPrice({
      simulatedPrice: 218.4,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });

    const visibleSummary = buildWhatIfScenarioSummary({
      ticker: "NVDA",
      direction: "LONG",
      currencyPrefix: "$",
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      evaluation: usEval,
    });
    expect(visibleSummary).toContain("P&L +$460");
    expect(visibleSummary).not.toContain("[Hidden]");

    const hiddenSummary = buildWhatIfScenarioSummary({
      ticker: "NVDA",
      direction: "LONG",
      currencyPrefix: "$",
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      evaluation: usEval,
      hideMoney: true,
    });
    expect(hiddenSummary).toContain("**NVDA (LONG What-If)**");
    expect(hiddenSummary).toContain("$218.40");
    expect(hiddenSummary).toContain("+9.2% vs $200.00 entry");
    expect(hiddenSummary).toContain("P&L [Hidden] (+1.84R, +1.8% acct)");
    expect(hiddenSummary).toContain("Stop $190.00 · 25 sh [Profit Zone]");
    expect(hiddenSummary).not.toContain("$460");

    // HKEX LONG keeps HKEX Rule 501 tick & board-lot info while masking dollar P&L
    const hkEval = evaluateWhatIfPrice({
      simulatedPrice: 470.25,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkHidden = buildWhatIfScenarioSummary({
      ticker: "0700.HK",
      direction: "LONG",
      currencyPrefix: "HK$",
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      evaluation: hkEval,
      boardLotSize: 100,
      boardLots: 1,
      hideMoney: true,
    });
    expect(hkHidden).toContain("**0700.HK (LONG What-If)**");
    expect(hkHidden).toContain("HK$470.25");
    expect(hkHidden).toContain("HKEX Tick HK$470.20 (HK$0.20 grid)");
    expect(hkHidden).toContain("P&L [Hidden] (-1.99R, -2.0% acct)");
    expect(hkHidden).toContain("100 sh (1 lot)");
    expect(hkHidden).not.toContain("4,975");
  });

  it("masks gross P&L, round-trip fees, and net after-fee P&L to [Hidden] in buildWhatIfScenarioSummary when feeImpact & hideMoney are active while keeping fee break-even price", () => {
    const hkEval = evaluateWhatIfPrice({
      simulatedPrice: 545,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkFees = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 545,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkEval,
      broker: "futu",
    });

    const hiddenWithFees = buildWhatIfScenarioSummary({
      ticker: "0700.HK",
      direction: "LONG",
      currencyPrefix: "HK$",
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      evaluation: hkEval,
      boardLotSize: 100,
      boardLots: 1,
      feeImpact: hkFees,
      hideMoney: true,
    });

    expect(hiddenWithFees).toContain("P&L [Hidden] (+1.00R, +1.0% acct)");
    expect(hiddenWithFees).toContain(
      "Net after Futu / Moomoo fees ([Hidden]): [Hidden] · Fee break-even HK$521.50",
    );
    expect(hiddenWithFees).not.toContain("2,500");
    expect(hiddenWithFees).not.toContain("2,349.95");
    expect(hiddenWithFees).not.toContain("150.05");
  });

  it("redacts dollar P&L and fees to [Hidden] in buildWhatIfNoteText when hideMoney is true (gross & feeImpact) while staying <=200 chars and keeping prices & R-multiples", () => {
    const usEval = evaluateWhatIfPrice({
      simulatedPrice: 210,
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });

    const visibleNote = buildWhatIfNoteText({
      direction: "LONG",
      currencyPrefix: "$",
      entryPrice: 200,
      stopPrice: 190,
      evaluation: usEval,
    });
    expect(visibleNote).toContain("+$250");
    expect(visibleNote).not.toContain("[Hidden]");

    const hiddenGrossNote = buildWhatIfNoteText({
      direction: "LONG",
      currencyPrefix: "$",
      entryPrice: 200,
      stopPrice: 190,
      evaluation: usEval,
      hideMoney: true,
    });
    expect(hiddenGrossNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(hiddenGrossNote).toContain("What-If LONG @ $210.00 (+5.0%): [Hidden]");
    expect(hiddenGrossNote).toContain("+1.00R, +1.0% acct");
    expect(hiddenGrossNote).toContain("Entry $200.00 · Stop $190.00");
    expect(hiddenGrossNote).not.toContain("$250");

    // HKEX with feeImpact (both normal & extreme multi-million numbers) stays <= 200 chars and hides dollar P&L/fees
    const hkEval = evaluateWhatIfPrice({
      simulatedPrice: 545,
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    const hkFees = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 520,
      simulatedPrice: 545,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
      evaluation: hkEval,
      broker: "futu",
    });

    const hiddenFeeNote = buildWhatIfNoteText({
      direction: "LONG",
      currencyPrefix: "HK$",
      entryPrice: 520,
      stopPrice: 495,
      evaluation: hkEval,
      feeImpact: hkFees,
      hideMoney: true,
    });
    expect(hiddenFeeNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(hiddenFeeNote).toContain("HK$545.00 (+4.8%): [Hidden]");
    expect(hiddenFeeNote).toContain("+1.00R, +1.0% acct");
    expect(hiddenFeeNote).toContain("Net [Hidden]");
    expect(hiddenFeeNote).toContain("HK$521.50");
    expect(hiddenFeeNote).not.toContain("2,500");
    expect(hiddenFeeNote).not.toContain("2,349.95");
    expect(hiddenFeeNote).not.toContain("150.05");

    const hugeEval = evaluateWhatIfPrice({
      simulatedPrice: 9995,
      entryPrice: 9000,
      stopPrice: 8500,
      shares: 1000,
      direction: "LONG",
      accountSize: 10_000_000,
    });
    const hugeFees = evaluateWhatIfWithFees({
      ticker: "0700.HK",
      entryPrice: 9000,
      simulatedPrice: 9995,
      shares: 1000,
      direction: "LONG",
      accountSize: 10_000_000,
      evaluation: hugeEval,
      broker: "futu",
    });
    const hugeHiddenNote = buildWhatIfNoteText({
      direction: "LONG",
      currencyPrefix: "HK$",
      entryPrice: 9000,
      stopPrice: 8500,
      evaluation: hugeEval,
      feeImpact: hugeFees,
      hideMoney: true,
    });
    expect(hugeHiddenNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(hugeHiddenNote).toContain("[Hidden]");
    expect(hugeHiddenNote).not.toContain("995,000");
  });

  it("renders what-if-privacy-btn right beside whatif-fee-toggle, toggles brushed-gold Show $ styling with playDeskSound('tick'), and enforces zero glass/blur & print:hidden", () => {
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
    const feeToggle = within(simulator).getByTestId("whatif-fee-toggle");
    const privacyBtn = within(simulator).getByTestId("what-if-privacy-btn");

    // Positioned directly after Est. Fees toggle in header bar
    expect(
      Boolean(
        feeToggle.compareDocumentPosition(privacyBtn) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Default visible state: Hide $, aria-pressed="false", data-hidden="false", neutral Light/Dark pill
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-hidden", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveClass("al-print-hide", "print:hidden", "max-w-full", "shrink-0");
    expect(privacyBtn.className).toContain("border-[var(--al-outline)]");
    expect(privacyBtn.className).toContain("bg-slate-50");
    expect(privacyBtn.className).toContain("text-slate-700");
    expect(privacyBtn.className).toContain("dark:bg-[#1e293b]");
    expect(privacyBtn.className).toContain("dark:text-slate-200");
    expect(privacyBtn.className).not.toContain("al-glass");
    expect(privacyBtn.className).not.toContain("backdrop-blur");
    expect(privacyBtn.className).not.toContain("al-chip-btn");
    expect(privacyBtn.querySelector("svg")).not.toBeNull();

    // Toggle ON -> brushed-gold Show $, aria-pressed="true", data-hidden="true", playDeskSound("tick")
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveAttribute("data-hidden", "true");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("bg-[#fef9eb]");
    expect(privacyBtn.className).toContain("text-[#7c5a00]");
    expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");
    expect(simulator.innerHTML).not.toContain("al-glass");
    expect(simulator.innerHTML).not.toContain("backdrop-blur");
  });

  it("masks on-screen US dollar P&L and fees to •••• when Hide $ is active while keeping price, %, R-Multiple, account %, break-even, presets, stepper, and Arm Alert readable", () => {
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
    fireEvent.click(within(simulator).getByTestId("what-if-privacy-btn"));

    const pnl = within(simulator).getByTestId("what-if-pnl");
    const breakdown = within(simulator).getByTestId("whatif-fee-breakdown");
    const netPnl = within(breakdown).getByTestId("whatif-net-pnl");
    const roundTrip = within(breakdown).getByTestId("whatif-roundtrip-fees");
    const breakEven = within(breakdown).getByTestId("whatif-breakeven-price");
    const slider = within(simulator).getByTestId("what-if-slider");

    // Personal dollar P&L and fees are masked to ••••
    expect(pnl).toHaveTextContent("••••");
    expect(pnl).not.toHaveTextContent("$250");
    expect(netPnl).toHaveTextContent("••••");
    expect(netPnl).not.toHaveTextContent("$248");
    expect(netPnl).toHaveTextContent("(+1.0%)");
    expect(roundTrip).toHaveTextContent("••••");
    expect(roundTrip).not.toHaveTextContent("$2.00");
    expect(breakdown).toHaveTextContent("Entry •••• + Exit ••••");
    expect(breakdown).not.toHaveTextContent("$1.00");
    expect(slider.getAttribute("aria-valuetext")).toContain("P&L hidden");
    expect(slider.getAttribute("aria-valuetext")).not.toContain("$250");

    // Price, %, R-Multiple, Account Impact %, Break-Even, Zone Pill, Stepper, Presets, and Arm Alert stay 100% readable
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$210.00 (+5.0%)",
    );
    expect(within(simulator).getByTestId("what-if-r-multiple")).toHaveTextContent(
      "+1.00R",
    );
    expect(within(simulator).getByTestId("what-if-account-pct")).toHaveTextContent(
      "+1.0%",
    );
    expect(breakEven).toHaveTextContent("$200.08");
    expect(simulator).toHaveTextContent("Profit Zone");
    expect(within(simulator).getByTestId("what-if-arm-alert-btn")).toHaveTextContent(
      "Arm Alert @ $210.00",
    );

    // Presets & stepper remain 100% interactive while masked
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$220.00 (+10.0%)",
    );
    expect(within(simulator).getByTestId("what-if-r-multiple")).toHaveTextContent(
      "+2.00R",
    );
    expect(within(simulator).getByTestId("what-if-account-pct")).toHaveTextContent(
      "+2.0%",
    );
    expect(pnl).toHaveTextContent("••••");
    expect(pnl).not.toHaveTextContent("$500");
  });

  it("masks HKEX 0700.HK Gross P&L, Net P&L, Round-Trip Fees, and 0.10% Stamp Duty dollar readout while keeping HKEX Rule 501 stepper, break-even, and Arm Alert readable", () => {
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
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));

    const breakdown = within(simulator).getByTestId("whatif-fee-breakdown");
    expect(breakdown).toHaveTextContent("incl. HKEX 0.10% stamp duty (HK$107.00)");

    // Activate Hide $ privacy mask
    fireEvent.click(within(simulator).getByTestId("what-if-privacy-btn"));

    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("••••");
    expect(within(simulator).getByTestId("what-if-pnl")).not.toHaveTextContent("2,500");
    expect(within(breakdown).getByTestId("whatif-net-pnl")).toHaveTextContent("••••");
    expect(within(breakdown).getByTestId("whatif-net-pnl")).not.toHaveTextContent(
      "2,349.95",
    );
    expect(within(breakdown).getByTestId("whatif-roundtrip-fees")).toHaveTextContent(
      "••••",
    );
    expect(within(breakdown).getByTestId("whatif-roundtrip-fees")).not.toHaveTextContent(
      "150.05",
    );
    expect(breakdown).toHaveTextContent("incl. HKEX 0.10% stamp duty (••••)");
    expect(breakdown).not.toHaveTextContent("HK$107.00");

    // Break-even price, Rule 501 stepper (+HK$0.50 above HK$500), and Arm Alert stay readable & working
    expect(within(breakdown).getByTestId("whatif-breakeven-price")).toHaveTextContent(
      "HK$521.50",
    );
    fireEvent.click(within(simulator).getByTestId("what-if-step-up"));
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$545.50 (+4.9%)",
    );
    expect(within(simulator).getByTestId("what-if-arm-alert-btn")).toHaveTextContent(
      "Arm Alert @ HK$545.50",
    );
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("••••");
  });

  it("restores exact dollar P&L, net P&L, round-trip fees, and stamp duty readouts cleanly when Show $ is toggled back OFF", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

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
    const privacyBtn = within(simulator).getByTestId("what-if-privacy-btn");

    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("••••");

    // Toggle back OFF -> plays "tick" and restores every exact HK$ readout immediately
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-hidden", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");

    const breakdown = within(simulator).getByTestId("whatif-fee-breakdown");
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("+HK$2,500");
    expect(within(breakdown).getByTestId("whatif-net-pnl")).toHaveTextContent(
      "+HK$2,349.95",
    );
    expect(within(breakdown).getByTestId("whatif-roundtrip-fees")).toHaveTextContent(
      "-HK$150.05",
    );
    expect(breakdown).toHaveTextContent("incl. HKEX 0.10% stamp duty (HK$107.00)");
  });

  it("masks dollar P&L and fees in Copy What-If clipboard output while Hide $ is active and restores raw values after Show $ is turned off", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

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
    const privacyBtn = within(simulator).getByTestId("what-if-privacy-btn");
    const feeToggle = within(simulator).getByTestId("whatif-fee-toggle");
    const copyBtn = within(simulator).getByTestId("what-if-copy-btn");

    // 1. Hide $ ON (gross-only) -> clipboard masks gross P&L to [Hidden]
    fireEvent.click(privacyBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    const maskedGross = writeText.mock.calls[0][0] as string;
    expect(maskedGross).toContain("**0700.HK (LONG What-If)** @ HK$545.00");
    expect(maskedGross).toContain("P&L [Hidden] (+1.00R, +1.0% acct)");
    expect(maskedGross).toContain("100 sh (1 lot)");
    expect(maskedGross).not.toContain("2,500");

    // 2. Enable Est. Fees while Hide $ is ON -> clipboard masks gross P&L, fees, and net P&L, keeps Fee break-even
    fireEvent.click(feeToggle);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    const maskedWithFees = writeText.mock.calls[1][0] as string;
    expect(maskedWithFees).toContain("P&L [Hidden] (+1.00R, +1.0% acct)");
    expect(maskedWithFees).toContain(
      "Net after Futu / Moomoo fees ([Hidden]): [Hidden] · Fee break-even HK$521.50",
    );
    expect(maskedWithFees).not.toContain("2,500");
    expect(maskedWithFees).not.toContain("2,349.95");
    expect(maskedWithFees).not.toContain("150.05");

    // 3. Turn Show $ back OFF -> clipboard restores full dollar readouts
    fireEvent.click(privacyBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledTimes(3);
    const unmaskedWithFees = writeText.mock.calls[2][0] as string;
    expect(unmaskedWithFees).toContain("P&L +HK$2,500");
    expect(unmaskedWithFees).toContain(
      "Net after Futu / Moomoo fees (-HK$150.05): +HK$2,349.95 · Fee break-even HK$521.50",
    );
  });

  it("masks dollar P&L and fees in Save to Note notebook entries while Hide $ is active (<=200 chars) and saves raw dollars once Show $ is toggled off", () => {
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
    const privacyBtn = within(simulator).getByTestId("what-if-privacy-btn");
    const feeToggle = within(simulator).getByTestId("whatif-fee-toggle");
    const saveBtn = within(simulator).getByTestId("what-if-save-note-btn");

    // 1. Save with Hide $ ON (gross-only)
    fireEvent.click(privacyBtn);
    fireEvent.click(saveBtn);
    let saved = getTickerNote("0700.HK");
    expect(saved).not.toBeNull();
    expect(saved!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(saved!.note).toContain("HK$545.00 (+4.8%): [Hidden]");
    expect(saved!.note).toContain("+1.00R, +1.0% acct");
    expect(saved!.note).not.toContain("2,500");

    // 2. Save with Hide $ ON + Est. Fees ON -> redacts gross P&L, net P&L, and fee $, keeps break-even price
    fireEvent.click(feeToggle);
    fireEvent.click(saveBtn);
    saved = getTickerNote("0700.HK");
    expect(saved).not.toBeNull();
    expect(saved!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(saved!.note).toContain("HK$545.00 (+4.8%): [Hidden]");
    expect(saved!.note).toContain("Net [Hidden]");
    expect(saved!.note).toContain("HK$521.50");
    expect(saved!.note).not.toContain("2,500");
    expect(saved!.note).not.toContain("2,349.95");
    expect(saved!.note).not.toContain("150.05");

    // 3. Turn Show $ OFF and save -> restores full dollar P&L & net fee note
    fireEvent.click(privacyBtn);
    fireEvent.click(saveBtn);
    saved = getTickerNote("0700.HK");
    expect(saved).not.toBeNull();
    expect(saved!.note).toContain("+HK$2,500");
    expect(saved!.note).toContain("Net +HK$2,349.95");
    expect(saved!.note).toContain("HK$521.50");
  });
});
