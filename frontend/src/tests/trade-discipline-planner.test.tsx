/**
 * Unit tests for Track 15C & Cycle 26A:
 * Sleep-Well Set-and-Forget Trade Plan, Position Sizer, HKEX Board-Lot Sizing,
 * and HKEX Decision Desk Context (bilingual name, effective market, inline stale refresh)
 *
 * Covers:
 * - Exact USD position-sizing math ($25,000 × 1% = $250 max loss ÷ risk/share -> shares & R:R)
 * - HKEX board-lot catalog (`getHkexBoardLotSize`) across major HKEX names & US null handling
 * - Authentic whole-lot rounding on 0700.HK (100 sh/lot) and 0005.HK (400 sh/lot), HKEX Board Lot pill,
 *   and 1-lot minimum ticket guardrail warning on small HK$100k accounts
 * - Dynamic updates when switching Risk % (0.5% -> 2.0%) and Entry Anchor (Spot -> 20d SMA)
 * - Anti-FOMO RSI stretch guardrail flagging rsi14 = 74.5 ("Overbought FOMO risk")
 * - Copy Broker Order Plan plaintext clipboard export (with HKEX Board Lot lines for .HK) + 2s confirmation
 * - Safety guards: spot=null returns null, entry <= stop warning with 0 shares (zero NaN/Infinity),
 *   100% cash allocation cap, BEARISH defensive labeling, localStorage persistence, collapse/expand
 * - HKEX-aware TickerBoard DecisionHero bilingual name, HKEX quick picks / helper copy, and inline stale refresh CTA
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildBrokerBracketTicket,
  buildBrokerOrderPlanText,
  buildSingleTradeTicketMarkdown,
  buildTradePlanNoteSummary,
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  computeLadderRungNetProfit,
  computeProfitLadder,
  computeSingleTradeGapStress,
  computeTradePlan,
  evaluatePreTradeFlightCheck,
  getHkexBoardLotSize,
  resolveUpcomingDividendDate,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import type { MarketCatalystItem, MarketRegimeResponse } from "@/lib/api";
import {
  computeFeeAdjustedPlan,
  computeTradeFeeEstimate,
} from "@/lib/broker-fees";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  clearAllLevelAlerts,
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
import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchRuns: vi.fn(),
  fetchRun: vi.fn(),
  fetchMe: vi.fn(),
  fetchMarkets: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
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
  clearTickerNotes();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("TradeDisciplinePlanner", () => {
  it("computes exact USD position-sizing math ($25,000 × 1% risk = $250 max loss) and 4/4 Ready to Stage verdict", () => {
    renderPlanner();

    const card = screen.getByTestId("trade-discipline-planner");
    expect(card).toBeInTheDocument();
    expect(
      screen.getByText("Sleep-Well Trade Plan & Position Sizer"),
    ).toBeInTheDocument();

    // Summary verdict: 4/4 guardrails pass
    const verdict = screen.getByTestId("trade-planner-verdict");
    expect(verdict).toHaveTextContent("4/4 Ready to Stage");
    expect(verdict).toHaveAttribute("data-verdict-status", "pass");

    // Spot = $200.00, stop = min(192, 190) = $190.00 -> risk/share = $10.00
    // $25,000 * 1.0% = $250 -> 25 shares, $5,000 cost (20.0%)
    const entryRow = screen.getByTestId("order-leg-entry");
    expect(entryRow).toHaveTextContent("$200.00");
    expect(entryRow).toHaveTextContent("25 shares (20.0%)");
    expect(entryRow).toHaveTextContent("Capital: $5,000");
    expect(entryRow).toHaveTextContent("Selected anchor (Spot)");

    // Hard stop: $190.00 (-5.0%), Max Loss: -$250 (-1.0%)
    const stopRow = screen.getByTestId("order-leg-stop");
    expect(stopRow).toHaveTextContent("$190.00");
    expect(stopRow).toHaveTextContent("(-5.0%)");
    expect(stopRow).toHaveTextContent("100% exit");
    expect(stopRow).toHaveTextContent("Max Loss: -$250 (-1.0%)");

    // Target 1 (Base): $220.00 (+10.0%) -> +$500 (2.0:1 R)
    const target1Row = screen.getByTestId("order-leg-target1");
    expect(target1Row).toHaveTextContent("$220.00");
    expect(target1Row).toHaveTextContent("(+10.0%)");
    expect(target1Row).toHaveTextContent("Trim 50% / Move stop to BE");
    expect(target1Row).toHaveTextContent("+$500 (2.0:1 R)");

    // Target 2 (Bull): round(220 * 1.075, 2) = $236.50 (+18.3%) -> 25 * 36.50 = +$912.50 (3.6:1 R)
    const target2Row = screen.getByTestId("order-leg-target2");
    expect(target2Row).toHaveTextContent("$236.50");
    expect(target2Row).toHaveTextContent("Exit remaining 50%");
    expect(target2Row).toHaveTextContent("+$912.50 (3.6:1 R)");

    // US tickers do not show HKEX board-lot pill or min-lot warning
    expect(screen.queryByTestId("trade-planner-hkex-lot-pill")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("trade-planner-hkex-min-lot-warning"),
    ).not.toBeInTheDocument();

    // Guardrail checks all pass
    expect(screen.getByTestId("guardrail-evidence")).toHaveAttribute("data-status", "pass");
    expect(screen.getByTestId("guardrail-rr")).toHaveAttribute("data-status", "pass");
    expect(screen.getByTestId("guardrail-rsi")).toHaveAttribute("data-status", "pass");
    expect(screen.getByTestId("guardrail-direction")).toHaveAttribute("data-status", "pass");
  });

  it("formats HKEX (0700.HK) with HK$ currency and HK presets (HK$100k, HK$250k, HK$500k, HK$1M)", () => {
    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58.0,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    const presetGroup = screen.getByRole("group", { name: /account size presets/i });
    expect(within(presetGroup).getByRole("button", { name: "HK$100k" })).toBeInTheDocument();
    expect(within(presetGroup).getByRole("button", { name: "HK$250k" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(presetGroup).getByRole("button", { name: "HK$500k" })).toBeInTheDocument();
    expect(within(presetGroup).getByRole("button", { name: "HK$1M" })).toBeInTheDocument();

    // HKEX Board Lot pill surfaces official 100 sh/lot sizing and per-lot cost (~HK$52,000/lot)
    expect(screen.getByTestId("trade-planner-hkex-lot-pill")).toHaveTextContent(
      "HKEX Board Lot · 100 sh/lot · ~HK$52,000/lot",
    );

    // Default HK$250,000 × 1% = HK$2,500 ÷ (520 - 495 = HK$25) = 100 shares -> 1 whole HKEX board lot (100 sh/lot)
    const entryRow = screen.getByTestId("order-leg-entry");
    expect(entryRow).toHaveTextContent("HK$520.00");
    expect(entryRow).toHaveTextContent("100 sh (1 lot) · 20.8%");
    expect(entryRow).toHaveTextContent("Capital: HK$52,000");

    const stopRow = screen.getByTestId("order-leg-stop");
    expect(stopRow).toHaveTextContent("HK$495.00");
    expect(stopRow).toHaveTextContent("Max Loss: -HK$2,500 (-1.0%)");

    const target1Row = screen.getByTestId("order-leg-target1");
    expect(target1Row).toHaveTextContent("HK$570.00");
    expect(target1Row).toHaveTextContent("+HK$5,000 (2.0:1 R)");

    // Clicking HK$500k doubles position size to 200 shares (2 whole HKEX board lots) and persists to localStorage
    fireEvent.click(within(presetGroup).getByRole("button", { name: "HK$500k" }));
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("200 sh (2 lots) · 20.8%");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -HK$5,000 (-1.0%)");

    const stored = JSON.parse(
      window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}",
    ) as { accountHkd?: number; riskPct?: number };
    expect(stored.accountHkd).toBe(500_000);
    expect(stored.riskPct).toBe(1);
  });

  it("dynamically recalculates share count and R:R when switching Risk % (0.5% -> 2.0%) and Entry Anchor (Spot -> 20d SMA)", () => {
    renderPlanner();

    const riskGroup = screen.getByRole("group", { name: /max risk per trade/i });
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });

    // Switch Risk % to 0.5% -> $125 risk budget / $10 = 12 shares
    fireEvent.click(within(riskGroup).getByRole("button", { name: /0\.5%/i }));
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("12 shares (9.6%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$120 (-0.5%)");
    expect(screen.getByTestId("order-leg-target1")).toHaveTextContent("+$240 (2.0:1 R)");

    // Switch Risk % to 2.0% -> $500 risk budget / $10 = 50 shares
    fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("50 shares (40.0%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$500 (-2.0%)");
    expect(screen.getByTestId("order-leg-target1")).toHaveTextContent("+$1,000 (2.0:1 R)");

    // Switch back to 1.0% and switch Entry Anchor from Spot ($200) -> 20d SMA ($195)
    // Risk/share shrinks from $10 to $5 -> shares double to 50, R:R jumps from 2.0:1 to 5.0:1
    fireEvent.click(within(riskGroup).getByRole("button", { name: /1\.0%/i }));
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "20d SMA" }));

    const entryRow = screen.getByTestId("order-leg-entry");
    expect(entryRow).toHaveTextContent("$195.00");
    expect(entryRow).toHaveTextContent("50 shares (39.0%)");
    expect(entryRow).toHaveTextContent("Capital: $9,750");
    expect(entryRow).toHaveTextContent("Selected anchor (20d SMA)");

    expect(screen.getByTestId("order-leg-target1")).toHaveTextContent("+$1,250 (5.0:1 R)");
    expect(screen.getByTestId("guardrail-rr")).toHaveTextContent("5.0:1");
  });

  it("flags Anti-FOMO RSI stretch guardrail when rsi14 = 74.5 (Overbought FOMO risk)", () => {
    renderPlanner({ rsi14: 74.5 });

    const rsiGuardrail = screen.getByTestId("guardrail-rsi");
    expect(rsiGuardrail).toHaveAttribute("data-status", "caution");
    expect(rsiGuardrail).toHaveTextContent("74.5");
    expect(rsiGuardrail).toHaveTextContent("Overbought FOMO risk");

    // 3/4 checks pass -> 3/4 Review Caution
    const verdict = screen.getByTestId("trade-planner-verdict");
    expect(verdict).toHaveTextContent("3/4 Review Caution");
    expect(verdict).toHaveAttribute("data-verdict-status", "caution");
  });

  it("copies structured Broker Order Plan plaintext to clipboard with 2s Copied plan confirmation", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderPlanner();

    const copyBtn = screen.getByRole("button", {
      name: /copy broker order plan/i,
    });

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0][0] as string;
    expect(copiedText).toContain("MARKETPULSE SLEEP-WELL TRADE PLAN — NVDA");
    expect(copiedText).toContain("1. LIMIT ENTRY");
    expect(copiedText).toContain("$200.00 | 25 shares (20.0%, $5,000) | Anchor: Spot");
    expect(copiedText).toContain("2. HARD STOP-LOSS");
    expect(copiedText).toContain("$190.00 (-5.0%) | 100% exit | Max Loss: -$250 (-1.0%)");
    expect(copiedText).toContain("3. TARGET 1 (BASE)");
    expect(copiedText).toContain("$220.00 (+10.0%) | Trim 50% / Move stop to BE | +$500 (2.0:1 R)");
    expect(copiedText).toContain("4. TARGET 2 (BULL)");
    expect(copiedText).toContain("Math-only sizing helper — not financial advice.");

    // Confirmation holds for 2s then reverts
    expect(
      screen.getByRole("button", { name: /copied plan/i }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(
      screen.getByRole("button", { name: /copied plan/i }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(
      screen.getByRole("button", { name: /copy broker order plan/i }),
    ).toBeInTheDocument();
  });

  it("returns null when spot price telemetry is absent", () => {
    const { container } = renderPlanner({ spot: null });
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId("trade-discipline-planner")).not.toBeInTheDocument();
  });

  it("warns cleanly and sets 0 shares (zero NaN/Infinity) when selected entry is at or below stop", () => {
    renderPlanner({
      spot: 200,
      sma20: 195,
      sma50: 185, // min(185, 190) = 185 -> selecting 50d SMA makes entry === stop
      support: 190,
      resistance: 220,
    });

    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "50d SMA" }));

    expect(screen.getByTestId("trade-planner-stop-warning")).toHaveTextContent(
      "Entry is at or below stop level — pick a higher anchor or wait for structure.",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("0 shares (0.0%)");
    expect(screen.getByTestId("trade-planner-verdict")).toHaveTextContent(
      "Hold Off — Low Edge",
    );
    expect(screen.getByTestId("trade-discipline-planner").textContent).not.toMatch(
      /NaN|Infinity/,
    );
  });

  it("caps position cost at <= 100% of account size and labels BEARISH posture as defensive", () => {
    renderPlanner({
      spot: 100,
      sma20: 99.5,
      sma50: 99.5,
      support: 99.5, // tight $0.50 stop -> $250 / 0.50 = 500 shares ($50k), must cap at 250 shares ($25k)
      resistance: 108,
      consensusSignal: "BEARISH",
    });

    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("250 shares (100.0%)");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("Capital: $25,000");
    expect(screen.getByText("100% cash cap")).toBeInTheDocument();

    const dirGuardrail = screen.getByTestId("guardrail-direction");
    expect(dirGuardrail).toHaveAttribute("data-status", "flag");
    expect(dirGuardrail).toHaveTextContent("Avoid Long");
    expect(screen.getByTestId("trade-planner-verdict")).toHaveTextContent(
      "Hold Off — Low Edge",
    );
  });

  it("supports collapsing to a compact summary ribbon and expanding back", () => {
    renderPlanner();

    fireEvent.click(screen.getByRole("button", { name: /hide/i }));
    expect(screen.getByTestId("trade-planner-collapsed-summary")).toHaveTextContent(
      "25 shares @ $200.00 (Spot)",
    );
    expect(screen.queryByTestId("trade-planner-order-table")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /expand/i }));
    expect(screen.getByTestId("trade-planner-order-table")).toBeInTheDocument();
  });

  it("handles custom numeric account input, localStorage persistence, and explicit bullTarget prop", () => {
    renderPlanner({ bullTarget: 250 });

    // Explicit bullTarget overrides default 1.075x extension: $250.00 (+25.0%) -> 5.0:1 R
    expect(screen.getByTestId("order-leg-target2")).toHaveTextContent("$250.00");
    expect(screen.getByTestId("order-leg-target2")).toHaveTextContent("+$1,250 (5.0:1 R)");

    const input = screen.getByLabelText("Custom account size") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "40000" } });
    fireEvent.blur(input);

    // $40,000 × 1% = $400 ÷ $10 = 40 shares ($8,000 capital, 20.0% alloc)
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("40 shares (20.0%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$400 (-1.0%)");

    const stored = JSON.parse(
      window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}",
    ) as { accountUsd?: number };
    expect(stored.accountUsd).toBe(40_000);
  });

  it("resolves official HKEX board lot sizes via getHkexBoardLotSize and returns null for US tickers", () => {
    expect(getHkexBoardLotSize("0700.HK")).toBe(100);
    expect(getHkexBoardLotSize("9988.HK")).toBe(100);
    expect(getHkexBoardLotSize("3690.HK")).toBe(100);
    expect(getHkexBoardLotSize("0388.HK")).toBe(100);
    expect(getHkexBoardLotSize("9999.HK")).toBe(100);

    expect(getHkexBoardLotSize("1299.HK")).toBe(200);
    expect(getHkexBoardLotSize("1810.HK")).toBe(200);
    expect(getHkexBoardLotSize("2020.HK")).toBe(200);

    expect(getHkexBoardLotSize("0005.HK")).toBe(400);

    expect(getHkexBoardLotSize("0981.HK")).toBe(500);
    expect(getHkexBoardLotSize("1211.HK")).toBe(500);
    expect(getHkexBoardLotSize("0941.HK")).toBe(500);
    expect(getHkexBoardLotSize("2318.HK")).toBe(500);

    expect(getHkexBoardLotSize("9618.HK")).toBe(50);
    expect(getHkexBoardLotSize("9888.HK")).toBe(50);

    expect(getHkexBoardLotSize("1398.HK")).toBe(1000);

    // Fallback for other .HK listings & whitespace/lowercase normalization
    expect(getHkexBoardLotSize("0001.HK")).toBe(100);
    expect(getHkexBoardLotSize("  0700.hk ")).toBe(100);

    // Non-HKEX tickers return null
    expect(getHkexBoardLotSize("NVDA")).toBeNull();
    expect(getHkexBoardLotSize("AAPL")).toBeNull();
    expect(getHkexBoardLotSize("")).toBeNull();
  });

  it("rounds 0700.HK (100 sh/lot) and 0005.HK (400 sh/lot) down to exact whole HKEX board lots and recomputes risk/reward", () => {
    // 0700.HK: HK$250,000 × 1% = HK$2,500 budget ÷ HK$20 risk/sh = 125 raw shares -> rounds down to 1 lot (100 sh)
    const tencentPlan = computeTradePlan({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 388.4,
      sma20: 382,
      sma50: 368.4,
      support: 368.4,
      resistance: 428.4,
      rsi14: 55,
      consensusSignal: "BULLISH",
      evidenceScorePct: 88,
      accountSize: 250_000,
      riskPct: 1,
      entryAnchor: "spot",
    });

    expect(tencentPlan.boardLotSize).toBe(100);
    expect(tencentPlan.boardLots).toBe(1);
    expect(tencentPlan.shares).toBe(100);
    expect(tencentPlan.lotCost).toBe(38_840);
    expect(tencentPlan.oneLotRisk).toBe(2_000);
    expect(tencentPlan.isBelowOneLot).toBe(false);
    expect(tencentPlan.positionCost).toBe(38_840);
    expect(tencentPlan.actualMaxLoss).toBe(2_000);
    expect(tencentPlan.actualRiskPct).toBeCloseTo(0.8, 4);
    expect(tencentPlan.rewardBase).toBe(4_000);

    // 0005.HK (HSBC, 400 sh/lot): HK$250,000 × 1% = HK$2,500 ÷ HK$5 risk/sh = 500 raw shares -> rounds down to 1 lot (400 sh)
    renderPlanner({
      ticker: "0005.HK",
      currencyPrefix: "HK$",
      spot: 75,
      sma20: 73,
      sma50: 70,
      support: 70,
      resistance: 85,
      rsi14: 52,
      consensusSignal: "BULLISH",
      evidenceScorePct: 86,
    });

    expect(screen.getByTestId("trade-planner-hkex-lot-pill")).toHaveTextContent(
      "HKEX Board Lot · 400 sh/lot · ~HK$30,000/lot",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "400 sh (1 lot) · 12.0%",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "Capital: HK$30,000",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -HK$2,000 (-0.8%)",
    );
    expect(screen.getByTestId("order-leg-target1")).toHaveTextContent(
      "+HK$4,000 (2.0:1 R)",
    );
    expect(
      screen.queryByTestId("trade-planner-hkex-min-lot-warning"),
    ).not.toBeInTheDocument();
  });

  it("shows HKEX 1-lot minimum warning on a small HK$100k account when 1 lot exceeds risk budget", () => {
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

    // Switch to HK$100k preset: 1% budget = HK$1,000 < 1-lot risk (100 sh × HK$25 = HK$2,500)
    const presetGroup = screen.getByRole("group", { name: /account size presets/i });
    fireEvent.click(within(presetGroup).getByRole("button", { name: "HK$100k" }));

    const warning = screen.getByTestId("trade-planner-hkex-min-lot-warning");
    expect(warning).toBeInTheDocument();
    expect(warning).toHaveTextContent(
      "1-lot minimum (100 sh) risks HK$2,500 — exceeds 1% budget on this account; increase capital or wait for a tighter entry.",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "0 sh (0 lots) · 0.0%",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -HK$0 (-0.0%)",
    );
    expect(screen.getByTestId("trade-discipline-planner").textContent).not.toMatch(
      /NaN|Infinity/,
    );
  });

  it("includes HKEX Board Lot metadata in copied Broker Order Plan text for .HK tickers and omits it for US", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderPlanner({
      ticker: "0005.HK",
      currencyPrefix: "HK$",
      spot: 75,
      sma20: 73,
      sma50: 70,
      support: 70,
      resistance: 85,
      rsi14: 52,
      consensusSignal: "BULLISH",
      evidenceScorePct: 86,
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /copy broker order plan/i }),
      );
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedHkText = writeText.mock.calls[0][0] as string;
    expect(copiedHkText).toContain("MARKETPULSE SLEEP-WELL TRADE PLAN — 0005.HK");
    expect(copiedHkText).toContain("HKEX Board Lot: 400 sh/lot (1 lot)");
    expect(copiedHkText).toContain("400 sh (1 lot) (12.0%, HK$30,000)");

    // Pure helper check for US ticker: no HKEX Board Lot line
    const usPlan = computeTradePlan({
      ticker: "NVDA",
      currencyPrefix: "$",
      spot: 200,
      sma20: 195,
      sma50: 192,
      support: 190,
      resistance: 220,
      rsi14: 54,
      consensusSignal: "BULLISH",
      evidenceScorePct: 88,
      accountSize: 25_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    expect(buildBrokerOrderPlanText("NVDA", "BULLISH", usPlan)).not.toContain(
      "HKEX Board Lot",
    );
  });

  it("offers 1-click mathematically verified HKEX min-lot recovery chips on 0700.HK near-miss (HK$2,543 > HK$2,500) and each clears the warning", () => {
    const nearMissProps: Partial<TradeDisciplinePlannerProps> = {
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520.43,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    };

    // 1. Pullback recovery: hkex-recover-sma20
    renderPlanner(nearMissProps);
    const warning1 = screen.getByTestId("trade-planner-hkex-min-lot-warning");
    expect(warning1).toHaveTextContent("1-lot minimum (100 sh) risks HK$2,543");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("0 sh (0 lots) · 0.0%");

    const smaBtn = within(warning1).getByTestId("hkex-recover-sma20");
    const risk2Btn = within(warning1).getByTestId("hkex-recover-risk2");
    const capitalBtn = within(warning1).getByTestId("hkex-recover-capital");
    expect(smaBtn).toHaveTextContent("Use 20d SMA (1 lot)");
    expect(risk2Btn).toHaveTextContent("Use 2.0% Risk (1 lot)");
    expect(capitalBtn).toHaveTextContent("Switch to HK$500k (1 lot)");

    fireEvent.click(smaBtn);
    expect(
      screen.queryByTestId("trade-planner-hkex-min-lot-warning"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("HK$510.00");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("100 sh (1 lot)");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("Selected anchor (20d SMA)");

    // 2. Risk-step recovery: hkex-recover-risk2 (persists riskPct = 2)
    cleanup();
    window.localStorage.clear();
    renderPlanner(nearMissProps);
    const warning2 = screen.getByTestId("trade-planner-hkex-min-lot-warning");
    fireEvent.click(within(warning2).getByTestId("hkex-recover-risk2"));
    expect(
      screen.queryByTestId("trade-planner-hkex-min-lot-warning"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("HK$520.43");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("100 sh (1 lot)");
    const storedAfterRisk = JSON.parse(
      window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}",
    ) as { riskPct?: number };
    expect(storedAfterRisk.riskPct).toBe(2);

    // 3. Capital-tier recovery: hkex-recover-capital (persists accountHkd = 500_000)
    cleanup();
    window.localStorage.clear();
    renderPlanner(nearMissProps);
    const warning3 = screen.getByTestId("trade-planner-hkex-min-lot-warning");
    fireEvent.click(within(warning3).getByTestId("hkex-recover-capital"));
    expect(
      screen.queryByTestId("trade-planner-hkex-min-lot-warning"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("HK$520.43");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("100 sh (1 lot)");
    const storedAfterCap = JSON.parse(
      window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}",
    ) as { accountHkd?: number };
    expect(storedAfterCap.accountHkd).toBe(500_000);

    // 4. Mathematical filter: on HK$100k, neither 20d SMA nor 2.0% Risk yields >= 1 lot,
    //    and capital recovery skips HK$250k directly to HK$500k
    cleanup();
    window.localStorage.clear();
    renderPlanner(nearMissProps);
    const presetGroup = screen.getByRole("group", { name: /account size presets/i });
    fireEvent.click(within(presetGroup).getByRole("button", { name: "HK$100k" }));
    const warning100k = screen.getByTestId("trade-planner-hkex-min-lot-warning");
    expect(within(warning100k).queryByTestId("hkex-recover-sma20")).not.toBeInTheDocument();
    expect(within(warning100k).queryByTestId("hkex-recover-risk2")).not.toBeInTheDocument();
    expect(within(warning100k).getByTestId("hkex-recover-capital")).toHaveTextContent(
      "Switch to HK$500k (1 lot)",
    );
  });

  it("renders currency-neutral Est. EPS for HKEX (.HK) tickers, preserves USD $ prefix, and selects upcoming Dec 23 dividend over past ex_dividend_date Dec 2", async () => {
    const api = await import("@/lib/api");
    const refNow = new Date("2026-12-20T12:00:00Z");

    const hkEarningsCatalyst: MarketCatalystItem = {
      ticker: "0700.HK",
      earnings_date: "2027-03-17",
      days_to_earnings: 87,
      is_earnings_estimate: true,
      eps_estimate_avg: 6.25,
      eps_estimate_low: 5.9,
      eps_estimate_high: 6.6,
      revenue_estimate_avg: null,
      ex_dividend_date: null,
      dividend_date: null,
      days_to_dividend: null,
      event_risk_level: "clear",
    };

    const nvdaPastExDivCatalyst: MarketCatalystItem = {
      ticker: "NVDA",
      earnings_date: null,
      days_to_earnings: null,
      is_earnings_estimate: false,
      eps_estimate_avg: null,
      eps_estimate_low: null,
      eps_estimate_high: null,
      revenue_estimate_avg: null,
      ex_dividend_date: "2026-12-02",
      dividend_date: "2026-12-23",
      days_to_dividend: 3,
      event_risk_level: "dividend_soon",
    };

    // Pure helper check: past ex_dividend_date (Dec 2) must NEVER beat upcoming dividend_date (Dec 23)
    expect(resolveUpcomingDividendDate(nvdaPastExDivCatalyst, refNow)).toEqual({
      label: "Div",
      date: "2026-12-23",
    });
    expect(
      resolveUpcomingDividendDate(
        {
          ...nvdaPastExDivCatalyst,
          ex_dividend_date: "2026-12-22",
          dividend_date: "2027-01-08",
          days_to_dividend: 2,
        },
        refNow,
      ),
    ).toEqual({
      label: "Ex-Div",
      date: "2026-12-22",
    });

    // 1. 0700.HK: Est. EPS 6.25 (NO potentially misleading HK$ prefix on reporting-currency EPS)
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [hkEarningsCatalyst],
    });

    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
    });

    const hkPill = await screen.findByTestId("planner-catalyst-pill");
    expect(hkPill).toHaveTextContent("Next Earnings: Mar 17 (87d) · Est. EPS 6.25");
    expect(hkPill).not.toHaveTextContent("HK$6.25");

    // 2. NVDA with past ex_dividend_date ("2026-12-02") & upcoming dividend_date ("2026-12-23"):
    //    renders Dividend: Dec 23 (3d) and NEVER Dec 2
    cleanup();
    clearPlannerCatalystCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [nvdaPastExDivCatalyst],
    });

    renderPlanner({ ticker: "NVDA", currencyPrefix: "$" });

    const nvdaDivPill = await screen.findByTestId("planner-catalyst-pill");
    expect(nvdaDivPill).toHaveTextContent("Dividend: Dec 23 (3d)");
    expect(nvdaDivPill).not.toHaveTextContent("Dec 2 (");

    // 3. US ticker earnings EPS keeps "$" prefix ($2.87)
    cleanup();
    clearPlannerCatalystCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        {
          ...hkEarningsCatalyst,
          ticker: "NVDA",
          earnings_date: "2027-02-24",
          days_to_earnings: 66,
          eps_estimate_avg: 2.87,
        },
      ],
    });

    renderPlanner({ ticker: "NVDA", currencyPrefix: "$" });

    const usPill = await screen.findByTestId("planner-catalyst-pill");
    expect(usPill).toHaveTextContent("Next Earnings: Feb 24 (66d) · Est. EPS $2.87");
  });

  it("renders Macro Regime Context Pill (Risk-On calm vs Risk-Off/Cautious with 1-click Set 0.5% recalculating US shares & HKEX board lots), caches 5m, and omits cleanly when unavailable", async () => {
    const api = await import("@/lib/api");

    const riskOnRegime: MarketRegimeResponse = {
      as_of: "2026-12-20T12:00:00Z",
      regime: "risk_on",
      regime_label: "Risk-On",
      regime_note: "Calm implied volatility and constructive breadth.",
      vix_level: 17.4,
      indices: [],
    };
    const riskOffRegime: MarketRegimeResponse = {
      as_of: "2026-12-20T12:05:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      regime_note: "VIX elevated above 25 — tighten per-trade risk.",
      vix_level: 27.4,
      indices: [],
    };
    const cautiousRegime: MarketRegimeResponse = {
      as_of: "2026-12-20T12:10:00Z",
      regime: "cautious",
      regime_label: "Cautious",
      regime_note: "Elevated volatility — stay selective.",
      vix_level: 22.3,
      indices: [],
    };

    // 1. Risk-On (VIX 17.4): calm pill, NO Set 0.5% CTA even at default 1% risk
    vi.mocked(api.fetchMarketRegime).mockResolvedValue(riskOnRegime);
    const riskOnView = renderPlanner();

    const riskOnPill = await screen.findByTestId("planner-regime-pill");
    expect(riskOnPill).toHaveAttribute("data-regime", "risk_on");
    expect(riskOnPill).toHaveTextContent("Risk-On · VIX 17.4");
    expect(
      screen.queryByTestId("planner-regime-defensive-btn"),
    ).not.toBeInTheDocument();

    // 5-minute module cache avoids re-fetching on remount
    expect(api.fetchMarketRegime).toHaveBeenCalledTimes(1);
    riskOnView.unmount();
    const cachedView = renderPlanner();
    expect(screen.getByTestId("planner-regime-pill")).toHaveTextContent(
      "Risk-On · VIX 17.4",
    );
    expect(api.fetchMarketRegime).toHaveBeenCalledTimes(1);
    cachedView.unmount();

    // 2. Risk-Off (VIX 27.4) on US ticker: displays Risk-Off · VIX 27.4 + Set 0.5% CTA
    //    Clicking Set 0.5% immediately drops risk 1% -> 0.5% & recalculates shares (25 -> 12)
    clearPlannerRegimeCache();
    vi.mocked(api.fetchMarketRegime).mockResolvedValue(riskOffRegime);

    const usRiskOffView = renderPlanner();
    const riskOffPill = await screen.findByTestId("planner-regime-pill");
    expect(riskOffPill).toHaveAttribute("data-regime", "risk_off");
    expect(riskOffPill).toHaveTextContent("Risk-Off · VIX 27.4");

    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("25 shares (20.0%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$250 (-1.0%)");

    const defensiveBtn = screen.getByTestId("planner-regime-defensive-btn");
    expect(defensiveBtn).toHaveTextContent("Set 0.5%");
    fireEvent.click(defensiveBtn);

    const riskGroup = screen.getByRole("group", { name: /max risk per trade/i });
    expect(
      within(riskGroup).getByRole("button", { name: /0\.5%/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("12 shares (9.6%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$120 (-0.5%)");
    expect(
      screen.queryByTestId("planner-regime-defensive-btn"),
    ).not.toBeInTheDocument();

    const storedAfterDefensive = JSON.parse(
      window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}",
    ) as { riskPct?: number };
    expect(storedAfterDefensive.riskPct).toBe(0.5);
    usRiskOffView.unmount();

    // 3. Risk-Off on HKEX ticker (0700.HK on HK$500k @ 1% = 2 lots -> Set 0.5% drops to 1 lot)
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 25_000, accountHkd: 500_000, riskPct: 1 }),
    );
    const hkRiskOffView = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
    });
    expect(screen.getByTestId("planner-regime-pill")).toHaveTextContent(
      "Risk-Off · VIX 27.4",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "200 sh (2 lots) · 20.8%",
    );
    fireEvent.click(screen.getByTestId("planner-regime-defensive-btn"));
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "100 sh (1 lot) · 10.4%",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -HK$2,500 (-0.5%)",
    );
    expect(
      screen.queryByTestId("planner-regime-defensive-btn"),
    ).not.toBeInTheDocument();
    hkRiskOffView.unmount();

    // 4. Cautious (VIX 22.3): displays Cautious · VIX 22.3 + Set 0.5% when risk > 0.5%
    window.localStorage.clear();
    clearPlannerRegimeCache();
    vi.mocked(api.fetchMarketRegime).mockResolvedValue(cautiousRegime);
    const cautiousView = renderPlanner();
    const cautiousPill = await screen.findByTestId("planner-regime-pill");
    expect(cautiousPill).toHaveAttribute("data-regime", "cautious");
    expect(cautiousPill).toHaveTextContent("Cautious · VIX 22.3");
    expect(
      screen.getByTestId("planner-regime-defensive-btn"),
    ).toHaveTextContent("Set 0.5%");
    cautiousView.unmount();

    // 5. Unavailable / rejected endpoint omits planner-regime-pill cleanly
    clearPlannerRegimeCache();
    const callsBeforeFail = vi.mocked(api.fetchMarketRegime).mock.calls.length;
    vi.mocked(api.fetchMarketRegime).mockRejectedValue(
      new Error("Macro regime unavailable"),
    );
    renderPlanner();
    await waitFor(() => {
      expect(api.fetchMarketRegime).toHaveBeenCalledTimes(callsBeforeFail + 1);
    });
    expect(screen.queryByTestId("planner-regime-pill")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("planner-regime-defensive-btn"),
    ).not.toBeInTheDocument();
  });

  it("evaluates Pre-Trade Flight Check via evaluatePreTradeFlightCheck across 4/4 Clear, Tight R:R, Earnings in 4d, Risk-Off VIX, and Below 1 HKEX lot", () => {
    // 1. Calm 4/4 Clear setup
    const clearResult = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: 1.9,
      rr: 2.8,
      daysToEarnings: 42,
      regime: "risk_on",
      vixLevel: 16.4,
    });
    expect(clearResult).toEqual({
      checks: [
        { id: "stop", status: "pass", label: "Stop set (-1.9%)" },
        { id: "rr", status: "pass", label: "R:R 2.8:1" },
        { id: "earnings", status: "pass", label: "Earnings >14d" },
        { id: "regime", status: "pass", label: "Risk-On" },
      ],
      passedCount: 4,
      totalCount: 4,
      cautionCount: 0,
      verdict: "clear",
    });

    // 2. Tight R:R (< 1.5x) caution + Neutral regime pass
    const tightRr = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: 4.0,
      rr: 1.2,
      daysToEarnings: null,
      regime: "neutral",
      vixLevel: 18.2,
    });
    expect(tightRr.verdict).toBe("caution");
    expect(tightRr.passedCount).toBe(2);
    expect(tightRr.totalCount).toBe(3);
    expect(tightRr.cautionCount).toBe(1);
    expect(tightRr.checks).toEqual([
      { id: "stop", status: "pass", label: "Stop set (-4.0%)" },
      { id: "rr", status: "caution", label: "Tight R:R 1.2:1" },
      { id: "regime", status: "pass", label: "Neutral" },
    ]);

    // 3. Imminent Earnings (4d) + Risk-Off VIX caution
    const eventAndMacroCaution = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: 3.5,
      rr: 2.1,
      daysToEarnings: 4,
      regime: "risk_off",
      vixLevel: 28.6,
    });
    expect(eventAndMacroCaution.verdict).toBe("caution");
    expect(eventAndMacroCaution.passedCount).toBe(2);
    expect(eventAndMacroCaution.totalCount).toBe(4);
    expect(eventAndMacroCaution.cautionCount).toBe(2);
    expect(eventAndMacroCaution.checks).toEqual([
      { id: "stop", status: "pass", label: "Stop set (-3.5%)" },
      { id: "rr", status: "pass", label: "R:R 2.1:1" },
      { id: "earnings", status: "caution", label: "Earnings in 4d" },
      { id: "regime", status: "caution", label: "Risk-Off · VIX 28.6" },
    ]);

    // 4. HKEX Below 1 lot floor prevents Clear verdict even when other checks pass
    const belowOneLot = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: 4.8,
      rr: 2.0,
      daysToEarnings: 60,
      regime: "risk_on",
      vixLevel: 17.0,
      isBelowOneLot: true,
    });
    expect(belowOneLot.verdict).toBe("caution");
    expect(belowOneLot.passedCount).toBe(4);
    expect(belowOneLot.totalCount).toBe(5);
    expect(belowOneLot.cautionCount).toBe(1);
    expect(belowOneLot.checks[4]).toEqual({
      id: "lot",
      status: "caution",
      label: "Below 1 HKEX lot",
    });

    // 5. Missing stop & pending target
    const missingStop = evaluatePreTradeFlightCheck({
      hasValidStop: false,
      stopDistancePct: null,
      rr: null,
      daysToEarnings: null,
      regime: null,
      vixLevel: null,
    });
    expect(missingStop.verdict).toBe("caution");
    expect(missingStop.passedCount).toBe(0);
    expect(missingStop.totalCount).toBe(2);
    expect(missingStop.cautionCount).toBe(1);
    expect(missingStop.checks).toEqual([
      { id: "stop", status: "caution", label: "Set hard stop" },
      { id: "rr", status: "neutral", label: "Target pending" },
    ]);
  });

  it("renders planner-flight-check strip as 4/4 Clear on calm Risk-On + >14d earnings and flips to Caution on <=14d earnings, Risk-Off, or HKEX below-1-lot", async () => {
    const api = await import("@/lib/api");

    // 1. Calm 4/4 Clear: Stop (-5.0%), R:R 2.0:1, Earnings >14d (66d), Risk-On
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2027-02-24",
          days_to_earnings: 66,
          is_earnings_estimate: true,
          eps_estimate_avg: 2.87,
          eps_estimate_low: 2.75,
          eps_estimate_high: 3.0,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "clear",
        },
      ],
    });
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-20T12:00:00Z",
      regime: "risk_on",
      regime_label: "Risk-On",
      regime_note: "Calm tape.",
      vix_level: 16.5,
      indices: [],
    });

    const clearView = renderPlanner();
    const flightStrip = screen.getByTestId("planner-flight-check");
    const verdict = screen.getByTestId("planner-flight-check-verdict");

    await waitFor(() => {
      expect(verdict).toHaveTextContent("Flight Check: 4/4 Clear");
    });
    expect(flightStrip).toHaveAttribute("data-verdict", "clear");
    expect(verdict).toHaveAttribute("data-verdict", "clear");
    expect(within(flightStrip).getByTestId("planner-flight-check-stop")).toHaveTextContent(
      "✓ Stop set (-5.0%)",
    );
    expect(within(flightStrip).getByTestId("planner-flight-check-rr")).toHaveTextContent(
      "✓ R:R 2.0:1",
    );
    expect(within(flightStrip).getByTestId("planner-flight-check-earnings")).toHaveTextContent(
      "✓ Earnings >14d",
    );
    expect(within(flightStrip).getByTestId("planner-flight-check-regime")).toHaveTextContent(
      "✓ Risk-On",
    );
    clearView.unmount();

    // 2. Caution: Earnings in 4d + Risk-Off VIX 27.4
    clearPlannerCatalystCache();
    clearPlannerRegimeCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-24",
          days_to_earnings: 4,
          is_earnings_estimate: true,
          eps_estimate_avg: 2.87,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-20T12:05:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      regime_note: "Elevated VIX.",
      vix_level: 27.4,
      indices: [],
    });

    const cautionView = renderPlanner();
    const cautionStrip = screen.getByTestId("planner-flight-check");
    const cautionVerdict = screen.getByTestId("planner-flight-check-verdict");

    await waitFor(() => {
      expect(cautionVerdict).toHaveTextContent("Flight Check: 2/4 · 2 Caution");
    });
    expect(cautionStrip).toHaveAttribute("data-verdict", "caution");
    expect(
      within(cautionStrip).getByTestId("planner-flight-check-earnings"),
    ).toHaveTextContent("Earnings in 4d");
    expect(
      within(cautionStrip).getByTestId("planner-flight-check-regime"),
    ).toHaveTextContent("Risk-Off · VIX 27.4");
    cautionView.unmount();

    // 3. HKEX Below 1 lot (0700.HK on HK$100k): never shows Clear while sizing 0 lots
    clearPlannerCatalystCache();
    clearPlannerRegimeCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [],
    });
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-20T12:00:00Z",
      regime: "risk_on",
      regime_label: "Risk-On",
      regime_note: "Calm tape.",
      vix_level: 16.5,
      indices: [],
    });

    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 25_000, accountHkd: 100_000, riskPct: 1 }),
    );
    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
    });

    const hkVerdict = screen.getByTestId("planner-flight-check-verdict");
    await waitFor(() => {
      expect(hkVerdict).toHaveTextContent("Flight Check: 3/4 · 1 Caution");
    });
    expect(hkVerdict).toHaveAttribute("data-verdict", "caution");
    expect(screen.getByTestId("planner-flight-check-lot")).toHaveTextContent(
      "Below 1 HKEX lot",
    );
  });

  it("renders Cross-Border FX Equivalent Caption (planner-fx-equiv) for US (HKD Equiv) and HKEX (USD Equiv), caches 10m, and omits silently on failure or 0 size", async () => {
    const api = await import("@/lib/api");

    vi.mocked(api.fetchMarketFx).mockResolvedValue({
      pair: "USDHKD",
      rate: 7.78,
      inverse_rate: 1 / 7.78,
      as_of: "2026-12-20T12:00:00Z",
      source: "yfinance",
      cached: false,
    });

    // 1. US ticker (NVDA): $5,000 position × 7.78 = HK$38,900 · $250 max loss × 7.78 = HK$1,945
    const usView = renderPlanner();
    const usFxCaption = await screen.findByTestId("planner-fx-equiv");
    expect(usFxCaption).toHaveTextContent(
      "HKD Equiv ≈ HK$38,900 position · HK$1,945 max loss (@ 7.78 USD/HKD)",
    );
    expect(api.fetchMarketFx).toHaveBeenCalledTimes(1);
    usView.unmount();

    // 2. HKEX ticker (0700.HK) reuses the 10-min module FX cache without re-fetching:
    //    HK$52,000 / 7.78 = $6,684 · HK$2,500 / 7.78 = $321
    const hkView = renderPlanner({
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
    const hkFxCaption = screen.getByTestId("planner-fx-equiv");
    expect(hkFxCaption).toHaveTextContent(
      "USD Equiv ≈ $6,684 position · $321 max loss (@ 7.78 USD/HKD)",
    );
    expect(api.fetchMarketFx).toHaveBeenCalledTimes(1);

    // Switching to HK$100k drops position below 1 HKEX lot (positionCost = 0) -> hides FX caption
    const presetGroup = screen.getByRole("group", { name: /account size presets/i });
    fireEvent.click(within(presetGroup).getByRole("button", { name: "HK$100k" }));
    expect(screen.queryByTestId("planner-fx-equiv")).not.toBeInTheDocument();
    hkView.unmount();

    // 3. Rejected fetchMarketFx fails silently and omits planner-fx-equiv
    clearTradePlannerFxCache();
    vi.mocked(api.fetchMarketFx).mockRejectedValueOnce(new Error("FX feed offline"));
    const failedView = renderPlanner();
    await waitFor(() => {
      expect(api.fetchMarketFx).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByTestId("planner-fx-equiv")).not.toBeInTheDocument();
    failedView.unmount();

    // 4. Invalid rate (<= 0) is also ignored silently
    clearTradePlannerFxCache();
    vi.mocked(api.fetchMarketFx).mockResolvedValueOnce({
      pair: "USDHKD",
      rate: 0,
      inverse_rate: 0,
      as_of: "2026-12-20T12:00:00Z",
      source: "fallback",
      cached: false,
    });
    renderPlanner();
    await waitFor(() => {
      expect(api.fetchMarketFx).toHaveBeenCalledTimes(3);
    });
    expect(screen.queryByTestId("planner-fx-equiv")).not.toBeInTheDocument();
  });

  it("copies broker-ready Trade Ticket Markdown via planner-copy-ticket-btn (print:hidden) with Entry/Stop/Target, Shares/Lots, Flight Check, FX Reference, and 2s emerald confirmation", async () => {
    const api = await import("@/lib/api");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // Pure helper unit checks (US Clear with FX vs BEARISH SHORT without FX)
    const usPlan = computeTradePlan({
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
      accountSize: 25_000,
      riskPct: 1,
      entryAnchor: "sma20",
    });
    const clearFlight = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: usPlan.stopPct,
      rr: usPlan.rrBase,
      daysToEarnings: 66,
      regime: "risk_on",
      vixLevel: 16.5,
    });
    const usTicketMd = buildSingleTradeTicketMarkdown({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      plan: usPlan,
      flightCheck: clearFlight,
      fxRate: 7.78,
    });
    expect(usTicketMd).toContain("# MarketPulse Trade Ticket — NVDA (LONG · Bullish)");
    expect(usTicketMd).toContain("| Entry Price | $195.00 (20d SMA) |");
    expect(usTicketMd).toContain("| Hard Stop | $190.00 (-2.6% · Technical support) |");
    expect(usTicketMd).toContain("| Target 1 | $220.00 (+12.8% · 5.0:1 R:R) |");
    expect(usTicketMd).toContain("| Position Size | 50 shares |");
    expect(usTicketMd).toContain("| Position Notional | $9,750 (39.0% of $25,000) |");
    expect(usTicketMd).toContain("| Max Risk | -$250 (1.0% of account · 1.0% cap) |");
    expect(usTicketMd).toContain("| Pre-Trade Flight Check | 4/4 Clear |");
    expect(usTicketMd).toContain(
      "| FX Reference | HKD Equiv ≈ HK$75,855 position · HK$1,945 max loss (@ 7.78 USD/HKD) |",
    );
    expect(usTicketMd).toContain(
      "> Generated by MarketPulse · Set limit & stop orders before market open · Not financial advice.",
    );

    const bearishTicketMd = buildSingleTradeTicketMarkdown({
      ticker: "TSLA",
      consensusSignal: "BEARISH",
      plan: usPlan,
      flightCheck: clearFlight,
      fxRate: null,
    });
    expect(bearishTicketMd).toContain("# MarketPulse Trade Ticket — TSLA (SHORT · Bearish)");
    expect(bearishTicketMd).not.toContain("FX Reference");

    // Interactive HKEX planner test with live Catalyst + Regime + FX loaded
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        {
          ticker: "0700.HK",
          earnings_date: "2026-12-24",
          days_to_earnings: 4,
          is_earnings_estimate: true,
          eps_estimate_avg: 6.25,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-20T12:00:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      regime_note: "Elevated volatility.",
      vix_level: 27.4,
      indices: [],
    });
    vi.mocked(api.fetchMarketFx).mockResolvedValue({
      pair: "USDHKD",
      rate: 7.78,
      inverse_rate: 1 / 7.78,
      as_of: "2026-12-20T12:00:00Z",
      source: "yfinance",
      cached: false,
    });

    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    // Wait for FX, catalyst, and regime telemetry to settle before copying ticket
    await screen.findByTestId("planner-fx-equiv");
    await waitFor(() => {
      expect(screen.getByTestId("planner-flight-check-verdict")).toHaveTextContent(
        "Flight Check: 2/4 · 2 Caution",
      );
    });

    const copyTicketBtn = screen.getByTestId("planner-copy-ticket-btn");
    expect(copyTicketBtn).toHaveClass("al-chip-btn");
    expect(copyTicketBtn).toHaveClass("print:hidden");
    expect(copyTicketBtn).toHaveTextContent("Copy Ticket");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyTicketBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedTicket = writeText.mock.calls[0][0] as string;
    expect(copiedTicket).toContain(
      "# MarketPulse Trade Ticket — 0700.HK (LONG · Bullish)",
    );
    expect(copiedTicket).toContain("| Entry Price | HK$520.00 (Spot) |");
    expect(copiedTicket).toContain("| Hard Stop | HK$495.00 (-4.8% · 50d SMA floor) |");
    expect(copiedTicket).toContain("| Target 1 | HK$570.00 (+9.6% · 2.0:1 R:R) |");
    expect(copiedTicket).toContain("| Position Size | 100 shares (1 lot · 100 sh/lot) |");
    expect(copiedTicket).toContain("| Position Notional | HK$52,000 (20.8% of HK$250,000) |");
    expect(copiedTicket).toContain("| Max Risk | -HK$2,500 (1.0% of account · 1.0% cap) |");
    expect(copiedTicket).toContain(
      "| Pre-Trade Flight Check | 2/4 · 2 Caution (Earnings in 4d, Risk-Off · VIX 27.4) |",
    );
    expect(copiedTicket).toContain(
      "| FX Reference | USD Equiv ≈ $6,684 position · $321 max loss (@ 7.78 USD/HKD) |",
    );
    expect(copiedTicket).toContain(
      "> Generated by MarketPulse · Set limit & stop orders before market open · Not financial advice.",
    );

    // Emerald confirmation holds for 2s then cleanly reverts
    expect(copyTicketBtn).toHaveTextContent("✓ Copied ticket");
    expect(copyTicketBtn).toHaveStyle({
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
    });

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(copyTicketBtn).toHaveTextContent("✓ Copied ticket");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(copyTicketBtn).toHaveTextContent("Copy Ticket");
  });

  it("computes 1R / 2R / 3R scale-out profit ladder via computeProfitLadder for LONG (NVDA), SHORT (clamping targetPrice <= 0), HKEX board lots (0700.HK), and invalid/zero inputs", () => {
    // 1. LONG NVDA: entry $200, stop $190 ($10 risk/sh), 25 shares
    const nvdaLong = computeProfitLadder({
      entry: 200,
      stop: 190,
      shares: 25,
      direction: "LONG",
    });
    expect(nvdaLong).toEqual([
      {
        multiple: 1,
        label: "1R",
        role: "Move stop to BE",
        targetPrice: 210,
        profitAmount: 250,
        returnPct: 5,
      },
      {
        multiple: 2,
        label: "2R",
        role: "Core trim",
        targetPrice: 220,
        profitAmount: 500,
        returnPct: 10,
      },
      {
        multiple: 3,
        label: "3R",
        role: "Runner",
        targetPrice: 230,
        profitAmount: 750,
        returnPct: 15,
      },
    ]);

    // 2. SHORT normal bearish setup: entry $100, stop $110 ($10 risk/sh), 20 shares
    const shortNormal = computeProfitLadder({
      entry: 100,
      stop: 110,
      shares: 20,
      direction: "SHORT",
    });
    expect(shortNormal).toEqual([
      {
        multiple: 1,
        label: "1R",
        role: "Move stop to BE",
        targetPrice: 90,
        profitAmount: 200,
        returnPct: 10,
      },
      {
        multiple: 2,
        label: "2R",
        role: "Core trim",
        targetPrice: 80,
        profitAmount: 400,
        returnPct: 20,
      },
      {
        multiple: 3,
        label: "3R",
        role: "Runner",
        targetPrice: 70,
        profitAmount: 600,
        returnPct: 30,
      },
    ]);

    // 3. SHORT extreme stop (>50% above entry): entry $100, stop $160 -> 1R = $40, 2R = -$20 (skipped), 3R = -$80 (skipped)
    const shortExtreme = computeProfitLadder({
      entry: 100,
      stop: 160,
      shares: 10,
      direction: "SHORT",
    });
    expect(shortExtreme).toEqual([
      {
        multiple: 1,
        label: "1R",
        role: "Move stop to BE",
        targetPrice: 40,
        profitAmount: 600,
        returnPct: 60,
      },
    ]);

    // SHORT stop >= 100% above entry: all rungs <= 0 -> empty
    expect(
      computeProfitLadder({
        entry: 100,
        stop: 200,
        shares: 10,
        direction: "SHORT",
      }),
    ).toEqual([]);

    // 4. HKEX 0700.HK board-lot position: entry HK$520, stop HK$495 (HK$25 risk/sh), 100 shares (1 lot)
    const hkLong = computeProfitLadder({
      entry: 520,
      stop: 495,
      shares: 100,
      direction: "LONG",
    });
    expect(hkLong).toHaveLength(3);
    expect(hkLong[0]).toMatchObject({
      multiple: 1,
      label: "1R",
      role: "Move stop to BE",
      targetPrice: 545,
      profitAmount: 2500,
    });
    expect(hkLong[0].returnPct).toBeCloseTo((25 / 520) * 100, 5);
    expect(hkLong[1]).toMatchObject({
      multiple: 2,
      label: "2R",
      role: "Core trim",
      targetPrice: 570,
      profitAmount: 5000,
    });
    expect(hkLong[1].returnPct).toBeCloseTo((50 / 520) * 100, 5);
    expect(hkLong[2]).toMatchObject({
      multiple: 3,
      label: "3R",
      role: "Runner",
      targetPrice: 595,
      profitAmount: 7500,
    });
    expect(hkLong[2].returnPct).toBeCloseTo((75 / 520) * 100, 5);

    // 5. Invalid stops, directional incoherence, zero/negative shares, and non-finite inputs return []
    expect(
      computeProfitLadder({ entry: 200, stop: 200, shares: 25, direction: "LONG" }),
    ).toEqual([]);
    expect(
      computeProfitLadder({ entry: 200, stop: 210, shares: 25, direction: "LONG" }),
    ).toEqual([]);
    expect(
      computeProfitLadder({ entry: 200, stop: 190, shares: 25, direction: "SHORT" }),
    ).toEqual([]);
    expect(
      computeProfitLadder({ entry: 200, stop: 200, shares: 25, direction: "SHORT" }),
    ).toEqual([]);
    expect(
      computeProfitLadder({ entry: 200, stop: 190, shares: 0, direction: "LONG" }),
    ).toEqual([]);
    expect(
      computeProfitLadder({ entry: 200, stop: 190, shares: -10, direction: "LONG" }),
    ).toEqual([]);
    expect(
      computeProfitLadder({ entry: 0, stop: 190, shares: 25, direction: "LONG" }),
    ).toEqual([]);
    expect(
      computeProfitLadder({ entry: 200, stop: -5, shares: 25, direction: "LONG" }),
    ).toEqual([]);
    expect(
      computeProfitLadder({ entry: Number.NaN, stop: 190, shares: 25, direction: "LONG" }),
    ).toEqual([]);
  });

  it("renders planner-r-ladder with 1R / 2R / 3R rungs for US ($) and HKEX (HK$), hides on 0-lot or invalid entry, and includes Scale-Out Ladder in Copy Ticket Markdown", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // 1. US ticker (NVDA): Spot $200, Stop $190, 25 shares -> 1R $210 (+$250), 2R $220 (+$500), 3R $230 (+$750)
    const usView = renderPlanner();
    const usLadder = screen.getByTestId("planner-r-ladder");
    expect(usLadder).toHaveTextContent("Scale-out profit ladder (partial trims)");

    const us1r = within(usLadder).getByTestId("planner-r-ladder-1r");
    expect(us1r).toHaveTextContent("1R");
    expect(us1r).toHaveTextContent("Move stop to BE");
    expect(us1r).toHaveTextContent("$210.00");
    expect(us1r).toHaveTextContent("+$250");

    const us2r = within(usLadder).getByTestId("planner-r-ladder-2r");
    expect(us2r).toHaveTextContent("2R");
    expect(us2r).toHaveTextContent("Core trim");
    expect(us2r).toHaveTextContent("$220.00");
    expect(us2r).toHaveTextContent("+$500");

    const us3r = within(usLadder).getByTestId("planner-r-ladder-3r");
    expect(us3r).toHaveTextContent("3R");
    expect(us3r).toHaveTextContent("Runner");
    expect(us3r).toHaveTextContent("$230.00");
    expect(us3r).toHaveTextContent("+$750");

    // Copy Ticket includes Scale-Out Ladder row in copied Markdown
    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0] as string).toContain(
      "| Scale-Out Ladder | 1R: $210.00 (+$250) · 2R: $220.00 (+$500) · 3R: $230.00 (+$750) |",
    );
    usView.unmount();

    // 2. Invalid entry (entry <= stop): hides planner-r-ladder cleanly
    const invalidView = renderPlanner({
      spot: 200,
      sma20: 195,
      sma50: 185,
      support: 190,
      resistance: 220,
    });
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "50d SMA" }));
    expect(screen.queryByTestId("planner-r-ladder")).not.toBeInTheDocument();
    invalidView.unmount();

    // 3. HKEX ticker (0700.HK): Spot HK$520, Stop HK$495, 100 shares (1 lot) -> HK$545 / HK$570 / HK$595
    const hkView = renderPlanner({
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

    const hkLadder = screen.getByTestId("planner-r-ladder");
    expect(within(hkLadder).getByTestId("planner-r-ladder-1r")).toHaveTextContent("HK$545.00");
    expect(within(hkLadder).getByTestId("planner-r-ladder-1r")).toHaveTextContent("+HK$2,500");
    expect(within(hkLadder).getByTestId("planner-r-ladder-2r")).toHaveTextContent("HK$570.00");
    expect(within(hkLadder).getByTestId("planner-r-ladder-2r")).toHaveTextContent("+HK$5,000");
    expect(within(hkLadder).getByTestId("planner-r-ladder-3r")).toHaveTextContent("HK$595.00");
    expect(within(hkLadder).getByTestId("planner-r-ladder-3r")).toHaveTextContent("+HK$7,500");

    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText.mock.calls[1][0] as string).toContain(
      "| Scale-Out Ladder | 1R: HK$545.00 (+HK$2,500) · 2R: HK$570.00 (+HK$5,000) · 3R: HK$595.00 (+HK$7,500) |",
    );

    // Switching to HK$100k drops position to 0 lots (0 shares) -> hides planner-r-ladder cleanly
    const presetGroup = screen.getByRole("group", { name: /account size presets/i });
    fireEvent.click(within(presetGroup).getByRole("button", { name: "HK$100k" }));
    expect(screen.queryByTestId("planner-r-ladder")).not.toBeInTheDocument();

    // Copy Ticket on 0-lot position cleanly omits Scale-Out Ladder row
    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(3);
    expect(writeText.mock.calls[2][0] as string).not.toContain("Scale-Out Ladder");
    hkView.unmount();

    // 4. Pure helper check: optional profitLadder preserves backwards compatibility when omitted
    const samplePlan = computeTradePlan({
      ticker: "NVDA",
      currencyPrefix: "$",
      spot: 140,
      sma20: null,
      sma50: null,
      support: 129.8,
      resistance: 170,
      rsi14: 55,
      consensusSignal: "BULLISH",
      evidenceScorePct: 88,
      accountSize: 25_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const sampleFlight = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: samplePlan.stopPct,
      rr: samplePlan.rrBase,
      daysToEarnings: 40,
      regime: "risk_on",
      vixLevel: 16.5,
    });
    const withoutLadder = buildSingleTradeTicketMarkdown({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      plan: samplePlan,
      flightCheck: sampleFlight,
    });
    expect(withoutLadder).not.toContain("Scale-Out Ladder");

    const withLadder = buildSingleTradeTicketMarkdown({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      plan: samplePlan,
      flightCheck: sampleFlight,
      profitLadder: [
        {
          multiple: 1,
          label: "1R",
          role: "Move stop to BE",
          targetPrice: 150.2,
          profitAmount: 250,
          returnPct: 7.29,
        },
        {
          multiple: 2,
          label: "2R",
          role: "Core trim",
          targetPrice: 160.4,
          profitAmount: 500,
          returnPct: 14.57,
        },
        {
          multiple: 3,
          label: "3R",
          role: "Runner",
          targetPrice: 170.6,
          profitAmount: 750,
          returnPct: 21.86,
        },
      ],
    });
    expect(withLadder).toContain(
      "| Scale-Out Ladder | 1R: $150.20 (+$250) · 2R: $160.40 (+$500) · 3R: $170.60 (+$750) |",
    );
  });

  it("arms and removes 1R / 2R / 3R scale-out target alerts on planner-r-ladder (LONG above & SHORT below), syncs on anchor change, and handles HKEX prefix", () => {
    // 1. LONG NVDA: Spot $200, Stop $190 -> 1R $210, 2R $220, 3R $230
    const longView = renderPlanner();

    const arm1r = screen.getByTestId("planner-r-ladder-arm-1r");
    const arm2r = screen.getByTestId("planner-r-ladder-arm-2r");
    const arm3r = screen.getByTestId("planner-r-ladder-arm-3r");

    expect(arm2r).toHaveAttribute("type", "button");
    expect(arm2r).toHaveClass("print:hidden");
    expect(arm2r).toHaveAttribute("aria-pressed", "false");
    expect(arm2r).toHaveAttribute("aria-label", "Arm 2R scale-out alert at $220.00");
    expect(arm2r).toHaveTextContent("Arm");

    // Click 2R Arm -> persists NVDA:target-2r (direction: "above", "2R Core trim") & flips to ✓ Armed
    fireEvent.click(arm2r);

    expect(arm2r).toHaveTextContent("✓ Armed");
    expect(arm2r).toHaveAttribute("aria-pressed", "true");
    expect(arm2r).toHaveAttribute("data-armed", "true");
    expect(arm2r).toHaveAttribute(
      "aria-label",
      "Remove 2R scale-out alert at $220.00",
    );
    expect(arm2r).toHaveStyle({
      backgroundColor: "var(--al-gold-container)",
      color: "var(--al-gold)",
    });
    expect(arm1r).toHaveAttribute("aria-pressed", "false");
    expect(arm3r).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("trade-planner-arm-alerts-btn")).toHaveTextContent(
      "Alerts Armed (1)",
    );

    let stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: "NVDA:target-2r",
      ticker: "NVDA",
      kind: "target",
      label: "2R Core trim",
      price: 220,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 200,
    });

    // Also arm 1R -> keeps both NVDA:target-1r and NVDA:target-2r without clobbering
    fireEvent.click(arm1r);
    expect(arm1r).toHaveTextContent("✓ Armed");
    expect(arm2r).toHaveTextContent("✓ Armed");
    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(2);
    expect(stored.map((r) => r.id)).toEqual(["NVDA:target-1r", "NVDA:target-2r"]);

    // Clicking 2R again removes ONLY NVDA:target-2r and flips 2R back to Arm
    fireEvent.click(arm2r);
    expect(arm2r).toHaveTextContent("Arm");
    expect(arm2r).toHaveAttribute("aria-pressed", "false");
    expect(arm2r).toHaveAttribute("aria-label", "Arm 2R scale-out alert at $220.00");
    expect(arm1r).toHaveTextContent("✓ Armed");
    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(1);
    expect(stored[0]?.id).toBe("NVDA:target-1r");

    // Switching anchor (Spot $200 -> 20d SMA $195) shifts 1R from $210 to $200 -> flips 1R back to Arm until re-armed
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "20d SMA" }));
    expect(arm1r).toHaveTextContent("Arm");
    expect(arm1r).toHaveAttribute("aria-pressed", "false");
    expect(arm1r).toHaveAttribute("aria-label", "Arm 1R scale-out alert at $200.00");
    fireEvent.click(arm1r);
    expect(arm1r).toHaveTextContent("✓ Armed");
    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: "NVDA:target-1r",
      price: 200,
      direction: "above",
      armedSpot: 195,
    });
    longView.unmount();

    // 2. SHORT plan (explicit direction="SHORT" & BEARISH posture) arms with direction: "below"
    clearAllLevelAlerts();
    const shortView = renderPlanner({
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

    // Risk/share = $10 -> SHORT ladder rungs: 1R $190.00, 2R $180.00, 3R $170.00
    expect(screen.getByTestId("planner-r-ladder-2r")).toHaveTextContent("$180.00");
    const shortArm2r = screen.getByTestId("planner-r-ladder-arm-2r");
    expect(shortArm2r).toHaveAttribute(
      "aria-label",
      "Arm 2R scale-out alert at $180.00",
    );

    fireEvent.click(shortArm2r);
    expect(shortArm2r).toHaveTextContent("✓ Armed");
    expect(shortArm2r).toHaveAttribute("aria-pressed", "true");
    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: "TSLA:target-2r",
      ticker: "TSLA",
      kind: "target",
      label: "2R Core trim",
      price: 180,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
    });

    // Clicking again removes SHORT alert cleanly
    fireEvent.click(shortArm2r);
    expect(shortArm2r).toHaveTextContent("Arm");
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
    shortView.unmount();

    // 3. HKEX ticker (0700.HK) uses HK$ prefix in alert rule & aria-label
    const hkView = renderPlanner({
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
    const hkArm2r = screen.getByTestId("planner-r-ladder-arm-2r");
    expect(hkArm2r).toHaveAttribute(
      "aria-label",
      "Arm 2R scale-out alert at HK$570.00",
    );
    fireEvent.click(hkArm2r);
    expect(hkArm2r).toHaveTextContent("✓ Armed");
    expect(hkArm2r).toHaveAttribute(
      "aria-label",
      "Remove 2R scale-out alert at HK$570.00",
    );
    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored[0]).toMatchObject({
      id: "0700.HK:target-2r",
      ticker: "0700.HK",
      price: 570,
      direction: "above",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });
    hkView.unmount();
  });

  it("computes overnight gap-through-stop stress via computeSingleTradeGapStress for LONG (US & HKEX), SHORT, elevated (>2.5%) threshold, and null on invalid inputs", () => {
    // 1. LONG US (NVDA): entry $200, stop $190, 25 shares, $25,000 account
    //    plannedLoss = $250 (1.0%), gap3 = $184.30 -> loss3 = $392.50 (1.57%), gap5 = $180.50 -> loss5 = $487.50 (1.95%)
    const usLong = computeSingleTradeGapStress({
      entryPrice: 200,
      stopPrice: 190,
      shares: 25,
      direction: "LONG",
      accountSize: 25_000,
    });
    expect(usLong).not.toBeNull();
    expect(usLong).toMatchObject({
      gap3Price: 184.3,
      loss3: 392.5,
      slippage3: 142.5,
      gap5Price: 180.5,
      loss5: 487.5,
      slippage5: 237.5,
      plannedLoss: 250,
      elevated: false,
    });
    expect(usLong!.pct3).toBeCloseTo(1.57, 6);
    expect(usLong!.pct5).toBeCloseTo(1.95, 6);

    // 2. LONG HKEX (0700.HK board-lot sized): entry HK$520, stop HK$495, 100 sh (1 lot), HK$250,000 account
    //    plannedLoss = HK$2,500, gap3 = HK$480.15 -> loss3 = HK$3,985 (1.594%), gap5 = HK$470.25 -> loss5 = HK$4,975 (1.99%)
    const hkLong = computeSingleTradeGapStress({
      entryPrice: 520,
      stopPrice: 495,
      shares: 100,
      direction: "LONG",
      accountSize: 250_000,
    });
    expect(hkLong).not.toBeNull();
    expect(hkLong).toMatchObject({
      gap3Price: 480.15,
      loss3: 3985,
      slippage3: 1485,
      gap5Price: 470.25,
      loss5: 4975,
      slippage5: 2475,
      plannedLoss: 2500,
      elevated: false,
    });
    expect(hkLong!.pct3).toBeCloseTo(1.594, 6);
    expect(hkLong!.pct5).toBeCloseTo(1.99, 6);

    // 3. SHORT setups: normal (<= 2.5%) vs elevated (> 2.5%)
    const shortCalm = computeSingleTradeGapStress({
      entryPrice: 100,
      stopPrice: 110,
      shares: 20,
      direction: "SHORT",
      accountSize: 20_000,
    });
    expect(shortCalm).not.toBeNull();
    expect(shortCalm).toMatchObject({
      gap3Price: 113.3,
      loss3: 266,
      slippage3: 66,
      gap5Price: 115.5,
      loss5: 310,
      slippage5: 110,
      plannedLoss: 200,
      elevated: false,
    });
    expect(shortCalm!.pct3).toBeCloseTo(1.33, 6);
    expect(shortCalm!.pct5).toBeCloseTo(1.55, 6);

    const shortElevated = computeSingleTradeGapStress({
      entryPrice: 100,
      stopPrice: 110,
      shares: 40,
      direction: "SHORT",
      accountSize: 20_000,
    });
    expect(shortElevated).not.toBeNull();
    expect(shortElevated).toMatchObject({
      gap3Price: 113.3,
      loss3: 532,
      slippage3: 132,
      gap5Price: 115.5,
      loss5: 620,
      slippage5: 220,
      plannedLoss: 400,
      elevated: true,
    });
    expect(shortElevated!.pct3).toBeCloseTo(2.66, 6);
    expect(shortElevated!.pct5).toBeCloseTo(3.1, 6);

    // 4. Exact elevated threshold boundary: pct5 === 2.5 -> false, pct5 > 2.5 -> true
    //    entry 100, stop 90, 10 sh -> gap5 = 85.5, loss5 = 145; 145 / 5800 * 100 = 2.5 exactly
    const atBoundary = computeSingleTradeGapStress({
      entryPrice: 100,
      stopPrice: 90,
      shares: 10,
      direction: "LONG",
      accountSize: 5_800,
    });
    expect(atBoundary).not.toBeNull();
    expect(atBoundary!.pct5).toBeCloseTo(2.5, 6);
    expect(atBoundary!.elevated).toBe(false);

    const aboveBoundary = computeSingleTradeGapStress({
      entryPrice: 100,
      stopPrice: 90,
      shares: 10,
      direction: "LONG",
      accountSize: 5_799,
    });
    expect(aboveBoundary).not.toBeNull();
    expect(aboveBoundary!.pct5).toBeGreaterThan(2.5);
    expect(aboveBoundary!.elevated).toBe(true);

    // 5. Invalid, zero, negative, non-finite, or directionally incoherent inputs return null
    expect(
      computeSingleTradeGapStress({
        entryPrice: 200,
        stopPrice: 190,
        shares: 0,
        direction: "LONG",
        accountSize: 25_000,
      }),
    ).toBeNull();
    expect(
      computeSingleTradeGapStress({
        entryPrice: 200,
        stopPrice: 190,
        shares: -5,
        direction: "LONG",
        accountSize: 25_000,
      }),
    ).toBeNull();
    expect(
      computeSingleTradeGapStress({
        entryPrice: 0,
        stopPrice: 190,
        shares: 25,
        direction: "LONG",
        accountSize: 25_000,
      }),
    ).toBeNull();
    expect(
      computeSingleTradeGapStress({
        entryPrice: 200,
        stopPrice: 0,
        shares: 25,
        direction: "LONG",
        accountSize: 25_000,
      }),
    ).toBeNull();
    expect(
      computeSingleTradeGapStress({
        entryPrice: 200,
        stopPrice: 200,
        shares: 25,
        direction: "LONG",
        accountSize: 25_000,
      }),
    ).toBeNull();
    expect(
      computeSingleTradeGapStress({
        entryPrice: 200,
        stopPrice: 200,
        shares: 25,
        direction: "SHORT",
        accountSize: 25_000,
      }),
    ).toBeNull();
    expect(
      computeSingleTradeGapStress({
        entryPrice: 200,
        stopPrice: 190,
        shares: 25,
        direction: "LONG",
        accountSize: 0,
      }),
    ).toBeNull();
    expect(
      computeSingleTradeGapStress({
        entryPrice: 200,
        stopPrice: 210,
        shares: 25,
        direction: "LONG",
        accountSize: 25_000,
      }),
    ).toBeNull();
    expect(
      computeSingleTradeGapStress({
        entryPrice: 200,
        stopPrice: 190,
        shares: 25,
        direction: "SHORT",
        accountSize: 25_000,
      }),
    ).toBeNull();
    expect(
      computeSingleTradeGapStress({
        entryPrice: Number.NaN,
        stopPrice: 190,
        shares: 25,
        direction: "LONG",
        accountSize: 25_000,
      }),
    ).toBeNull();
  });

  it("renders planner-gap-stress-strip below 1R/2R/3R ladder, recalculates dynamically across Risk % (0.5% <-> 2.0%) and Account Size, supports HKEX HK$, and exports inside Copy Ticket Markdown", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // 1. Default US LONG (NVDA): $25k, 1.0% risk -> 25 sh, entry $200, stop $190
    const usView = renderPlanner();
    const ladder = screen.getByTestId("planner-r-ladder");
    const strip = screen.getByTestId("planner-gap-stress-strip");
    const gap3 = within(strip).getByTestId("planner-gap-stress-3pct");
    const gap5 = within(strip).getByTestId("planner-gap-stress-5pct");

    // Strip sits directly below the Scale-Out Profit Ladder in document order
    expect(
      Boolean(
        ladder.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(strip).toHaveTextContent("Overnight Gap Stress (through stop)");
    expect(strip).toHaveAttribute("data-elevated", "false");
    expect(gap3).toHaveTextContent("-3% Gap: -$392.50 (-1.6%)");
    expect(gap3).toHaveStyle({ color: "var(--al-on-surface)" });
    expect(gap5).toHaveTextContent("-5% Gap: -$487.50 (-1.9%)");
    expect(gap5).toHaveAttribute("data-elevated", "false");
    expect(gap5).toHaveStyle({ color: "var(--al-on-surface)" });

    // 2. Switch Risk % to 0.5% (12 shares on $25k): drops loss to -$188.40 (-0.8%) / -$234 (-0.9%), stays calm neutral
    const riskGroup = screen.getByRole("group", { name: /max risk per trade/i });
    fireEvent.click(within(riskGroup).getByRole("button", { name: /0\.5%/i }));
    expect(gap3).toHaveTextContent("-3% Gap: -$188.40 (-0.8%)");
    expect(gap5).toHaveTextContent("-5% Gap: -$234 (-0.9%)");
    expect(gap5).toHaveAttribute("data-elevated", "false");
    expect(gap5).toHaveStyle({ color: "var(--al-on-surface)" });

    // 3. Switch Risk % to 2.0% (50 shares on $25k): jumps to -$785 (-3.1%) / -$975 (-3.9%) -> elevated amber accent ONLY on -5%
    fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));
    expect(strip).toHaveAttribute("data-elevated", "true");
    expect(gap3).toHaveTextContent("-3% Gap: -$785 (-3.1%)");
    expect(gap3).toHaveStyle({ color: "var(--al-on-surface)" });
    expect(gap5).toHaveTextContent("-5% Gap: -$975 (-3.9%)");
    expect(gap5).toHaveAttribute("data-elevated", "true");
    expect(gap5).toHaveStyle({ color: "var(--al-amber-fg)" });

    // 4. Change Account Size ($25k -> $100k at 2.0% risk -> 200 shares): scales currency amounts 4x cleanly
    const presetGroup = screen.getByRole("group", {
      name: /account size presets/i,
    });
    fireEvent.click(within(presetGroup).getByRole("button", { name: "$100k" }));
    expect(gap3).toHaveTextContent("-3% Gap: -$3,140 (-3.1%)");
    expect(gap5).toHaveTextContent("-5% Gap: -$3,900 (-3.9%)");
    expect(gap5).toHaveAttribute("data-elevated", "true");

    // Copy Ticket Markdown includes the updated Overnight Gap Stress line
    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0] as string).toContain(
      "| Overnight Gap Stress | -3% Gap: -$3,140 (-3.1%) · -5% Gap: -$3,900 (-3.9%) |",
    );
    usView.unmount();

    // 5. HKEX ticker (0700.HK): HK$250k, 1.0% risk -> 100 sh (1 lot), entry HK$520, stop HK$495
    window.localStorage.clear();
    const hkView = renderPlanner({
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

    const hkStrip = screen.getByTestId("planner-gap-stress-strip");
    expect(
      within(hkStrip).getByTestId("planner-gap-stress-3pct"),
    ).toHaveTextContent("-3% Gap: -HK$3,985 (-1.6%)");
    expect(
      within(hkStrip).getByTestId("planner-gap-stress-5pct"),
    ).toHaveTextContent("-5% Gap: -HK$4,975 (-2.0%)");
    expect(
      within(hkStrip).getByTestId("planner-gap-stress-5pct"),
    ).toHaveAttribute("data-elevated", "false");

    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText.mock.calls[1][0] as string).toContain(
      "| Overnight Gap Stress | -3% Gap: -HK$3,985 (-1.6%) · -5% Gap: -HK$4,975 (-2.0%) |",
    );

    // Dropping to HK$100k (0 lots) hides gap-stress strip and omits row in Copy Ticket
    const hkPresets = screen.getByRole("group", {
      name: /account size presets/i,
    });
    fireEvent.click(within(hkPresets).getByRole("button", { name: "HK$100k" }));
    expect(
      screen.queryByTestId("planner-gap-stress-strip"),
    ).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(3);
    expect(writeText.mock.calls[2][0] as string).not.toContain(
      "Overnight Gap Stress",
    );
    hkView.unmount();

    // 6. Pure helper check: buildSingleTradeTicketMarkdown derives Overnight Gap Stress automatically when gapStress is omitted
    const samplePlan = computeTradePlan({
      ticker: "NVDA",
      currencyPrefix: "$",
      spot: 200,
      sma20: 195,
      sma50: 192,
      support: 190,
      resistance: 220,
      rsi14: 54,
      consensusSignal: "BULLISH",
      evidenceScorePct: 88,
      accountSize: 25_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const sampleFlight = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: samplePlan.stopPct,
      rr: samplePlan.rrBase,
      daysToEarnings: 40,
      regime: "risk_on",
      vixLevel: 16.5,
    });
    const autoTicketMd = buildSingleTradeTicketMarkdown({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      plan: samplePlan,
      flightCheck: sampleFlight,
    });
    expect(autoTicketMd).toContain(
      "| Overnight Gap Stress | -3% Gap: -$392.50 (-1.6%) · -5% Gap: -$487.50 (-1.9%) |",
    );
  });

  it("arms and disarms all 1R–3R scale-out alerts in 1 click via planner-r-ladder-arm-all-btn, stays synced with individual rungs, preserves Entry/Stop alerts on disarm, and supports US LONG, US SHORT, and HKEX HK$", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketCatalysts).mockReset();
    vi.mocked(api.fetchMarketRegime).mockReset();
    vi.mocked(api.fetchMarketFx).mockReset();

    // 1. US LONG (NVDA): Spot $200, Stop $190 -> 1R $210, 2R $220, 3R $230
    const usView = renderPlanner();
    const ladder = screen.getByTestId("planner-r-ladder");
    const armAllBtn = within(ladder).getByTestId("planner-r-ladder-arm-all-btn");
    const arm1r = within(ladder).getByTestId("planner-r-ladder-arm-1r");
    const arm2r = within(ladder).getByTestId("planner-r-ladder-arm-2r");
    const arm3r = within(ladder).getByTestId("planner-r-ladder-arm-3r");

    expect(armAllBtn).toHaveAttribute("type", "button");
    expect(armAllBtn).toHaveClass("al-chip-btn");
    expect(armAllBtn).toHaveClass("print:hidden");
    expect(armAllBtn).toHaveClass("min-w-0", "max-w-full", "shrink-0", "whitespace-nowrap");
    expect(armAllBtn).toHaveAttribute("aria-pressed", "false");
    expect(armAllBtn).toHaveAttribute("data-armed", "false");
    expect(armAllBtn).toHaveTextContent("Arm All (1R–3R)");

    // Arm base plan Entry/Stop/Target alerts first so we prove Arm All / Disarm All never touches them
    fireEvent.click(screen.getByTestId("trade-planner-arm-alerts-btn"));
    expect(screen.getByTestId("trade-planner-arm-alerts-btn")).toHaveTextContent(
      "Alerts Armed (3)",
    );

    // Click Arm All (1R–3R) -> arms all 3 scale-out alerts simultaneously & preserves Entry/Stop/Target
    fireEvent.click(armAllBtn);

    expect(armAllBtn).toHaveTextContent("✓ 1R–3R Armed");
    expect(armAllBtn).toHaveAttribute("aria-pressed", "true");
    expect(armAllBtn).toHaveAttribute("data-armed", "true");
    expect(armAllBtn).toHaveStyle({
      backgroundColor: "var(--al-gold-container)",
      color: "var(--al-gold)",
    });
    expect(armAllBtn.style.borderColor).toBe("var(--al-gold)");

    for (const rungBtn of [arm1r, arm2r, arm3r]) {
      expect(rungBtn).toHaveTextContent("✓ Armed");
      expect(rungBtn).toHaveAttribute("aria-pressed", "true");
      expect(rungBtn).toHaveAttribute("data-armed", "true");
    }
    expect(screen.getByTestId("trade-planner-arm-alerts-btn")).toHaveTextContent(
      "Alerts Armed (6)",
    );

    let stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(6);
    expect(stored.map((r) => r.id)).toEqual([
      "NVDA:target-1r",
      "NVDA:target-2r",
      "NVDA:target-3r",
      "NVDA:entry",
      "NVDA:stop",
      "NVDA:target",
    ]);
    expect(stored[0]).toMatchObject({
      id: "NVDA:target-1r",
      ticker: "NVDA",
      kind: "target",
      label: "1R Move stop to BE",
      price: 210,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    expect(stored[1]).toMatchObject({
      id: "NVDA:target-2r",
      label: "2R Core trim",
      price: 220,
      direction: "above",
    });
    expect(stored[2]).toMatchObject({
      id: "NVDA:target-3r",
      label: "3R Runner",
      price: 230,
      direction: "above",
    });

    // Disarming 1 individual rung (2R) flips Arm All back to unarmed while keeping 1R & 3R armed
    fireEvent.click(arm2r);
    expect(arm2r).toHaveAttribute("aria-pressed", "false");
    expect(arm1r).toHaveAttribute("aria-pressed", "true");
    expect(arm3r).toHaveAttribute("aria-pressed", "true");
    expect(armAllBtn).toHaveTextContent("Arm All (1R–3R)");
    expect(armAllBtn).toHaveAttribute("aria-pressed", "false");
    expect(armAllBtn).toHaveAttribute("data-armed", "false");

    // Re-arming 2R individually syncs Arm All back to ✓ 1R–3R Armed
    fireEvent.click(arm2r);
    expect(armAllBtn).toHaveTextContent("✓ 1R–3R Armed");
    expect(armAllBtn).toHaveAttribute("aria-pressed", "true");
    expect(armAllBtn).toHaveAttribute("data-armed", "true");

    // Clicking ✓ 1R–3R Armed removes ONLY 1R/2R/3R and preserves Entry/Stop/Target alerts untouched
    fireEvent.click(armAllBtn);
    expect(armAllBtn).toHaveTextContent("Arm All (1R–3R)");
    expect(armAllBtn).toHaveAttribute("aria-pressed", "false");
    expect(armAllBtn).toHaveAttribute("data-armed", "false");
    for (const rungBtn of [arm1r, arm2r, arm3r]) {
      expect(rungBtn).toHaveTextContent("Arm");
      expect(rungBtn).toHaveAttribute("aria-pressed", "false");
      expect(rungBtn).toHaveAttribute("data-armed", "false");
    }

    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored.map((r) => r.id)).toEqual([
      "NVDA:entry",
      "NVDA:stop",
      "NVDA:target",
    ]);
    expect(screen.getByTestId("trade-planner-arm-alerts-btn")).toHaveTextContent(
      "Alerts Armed (3)",
    );
    usView.unmount();

    // 2. US SHORT (TSLA): arms all 3 rungs with direction: "below" and disarms cleanly
    clearAllLevelAlerts();
    const shortView = renderPlanner({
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

    const shortArmAll = screen.getByTestId("planner-r-ladder-arm-all-btn");
    fireEvent.click(shortArmAll);
    expect(shortArmAll).toHaveTextContent("✓ 1R–3R Armed");
    expect(shortArmAll).toHaveAttribute("aria-pressed", "true");

    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(3);
    expect(stored.map((r) => ({ id: r.id, price: r.price, direction: r.direction }))).toEqual([
      { id: "TSLA:target-1r", price: 190, direction: "below" },
      { id: "TSLA:target-2r", price: 180, direction: "below" },
      { id: "TSLA:target-3r", price: 170, direction: "below" },
    ]);

    fireEvent.click(shortArmAll);
    expect(shortArmAll).toHaveTextContent("Arm All (1R–3R)");
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
    shortView.unmount();

    // 3. HKEX LONG (0700.HK): arms all 3 HK$ rungs & preserves HKEX Entry/Stop alerts on disarm
    clearAllLevelAlerts();
    const hkView = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 341,
      sma20: 338,
      sma50: 336,
      support: 334.4,
      resistance: 359.2,
      rsi14: 48,
      consensusSignal: "BULLISH",
      evidenceScorePct: 88,
    });

    fireEvent.click(screen.getByTestId("trade-planner-arm-alerts-btn"));
    const hkArmAll = screen.getByTestId("planner-r-ladder-arm-all-btn");
    fireEvent.click(hkArmAll);

    expect(hkArmAll).toHaveTextContent("✓ 1R–3R Armed");
    expect(hkArmAll).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("planner-r-ladder-arm-1r")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("planner-r-ladder-arm-2r")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("planner-r-ladder-arm-3r")).toHaveAttribute("aria-pressed", "true");

    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored.slice(0, 3)).toMatchObject([
      { id: "0700.HK:target-1r", currencyPrefix: "HK$", price: 347.6, direction: "above", armedSpot: 341 },
      { id: "0700.HK:target-2r", currencyPrefix: "HK$", price: 354.2, direction: "above", armedSpot: 341 },
      { id: "0700.HK:target-3r", currencyPrefix: "HK$", price: 360.8, direction: "above", armedSpot: 341 },
    ]);

    fireEvent.click(hkArmAll);
    expect(hkArmAll).toHaveTextContent("Arm All (1R–3R)");
    expect(hkArmAll).toHaveAttribute("aria-pressed", "false");
    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored.map((r) => r.id)).toEqual([
      "0700.HK:entry",
      "0700.HK:stop",
      "0700.HK:target",
    ]);
    hkView.unmount();
  });

  it("emits Broker Bracket (GTC) order summary line in buildSingleTradeTicketMarkdown and Copy Ticket for HKEX LONG (lots), US LONG, and US SHORT, and omits when shares <= 0", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // 1. Pure helper — HKEX LONG (0700.HK): HK$250k @ 1% risk, Entry HK$341.00, Stop HK$334.40 -> 300 sh (3 lots)
    const hkPlan = computeTradePlan({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 341,
      sma20: 338,
      sma50: 336,
      support: 334.4,
      resistance: 359.2,
      rsi14: 48,
      consensusSignal: "BULLISH",
      evidenceScorePct: 88,
      accountSize: 250_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const hkFlight = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: hkPlan.stopPct,
      rr: hkPlan.rrBase,
      daysToEarnings: 40,
      regime: "risk_on",
      vixLevel: 16.5,
    });
    const hkTicketMd = buildSingleTradeTicketMarkdown({
      ticker: "0700.HK",
      consensusSignal: "BULLISH",
      plan: hkPlan,
      flightCheck: hkFlight,
    });
    expect(hkTicketMd).toContain(
      "- **Broker Bracket (GTC):** LIMIT BUY 300 sh (3 lots) @ HK$341.00 · STOP HK$334.40 · Scale-Out 1R/2R/3R",
    );

    // 2. Pure helper — US SHORT with explicit SHORT stop above entry ($141.22 entry, $150.00 stop, 12 sh)
    const usBasePlan = computeTradePlan({
      ticker: "TSLA",
      currencyPrefix: "$",
      spot: 200,
      sma20: 195,
      sma50: 192,
      support: 190,
      resistance: 220,
      rsi14: 52,
      consensusSignal: "BEARISH",
      evidenceScorePct: 84,
      accountSize: 25_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const usShortCustomMd = buildSingleTradeTicketMarkdown({
      ticker: "TSLA",
      consensusSignal: "BEARISH",
      direction: "SHORT",
      plan: {
        ...usBasePlan,
        entryPrice: 141.22,
        stopPrice: 150,
        riskPerShare: 8.78,
        shares: 12,
      },
      flightCheck: hkFlight,
    });
    expect(usShortCustomMd).toContain(
      "- **Broker Bracket (GTC):** LIMIT SELL 12 sh @ $141.22 · STOP $150.00 · Scale-Out 1R/2R/3R",
    );

    // Pure helper — US SHORT derived directly from computeTradePlan mirrors protective stop above entry ($210.00)
    const usShortDerivedMd = buildSingleTradeTicketMarkdown({
      ticker: "TSLA",
      consensusSignal: "BEARISH",
      direction: "SHORT",
      plan: usBasePlan,
      flightCheck: hkFlight,
    });
    expect(usShortDerivedMd).toContain(
      "- **Broker Bracket (GTC):** LIMIT SELL 25 sh @ $200.00 · STOP $210.00 · Scale-Out 1R/2R/3R",
    );

    // 3. Pure helper — omits Broker Bracket (GTC) cleanly when shares === 0 (e.g. HKEX below 1-lot minimum)
    const zeroLotPlan = computeTradePlan({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 55,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
      accountSize: 100_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    expect(zeroLotPlan.shares).toBe(0);
    const zeroLotMd = buildSingleTradeTicketMarkdown({
      ticker: "0700.HK",
      consensusSignal: "BULLISH",
      plan: zeroLotPlan,
      flightCheck: hkFlight,
    });
    expect(zeroLotMd).not.toContain("Broker Bracket (GTC)");

    // 4. Interactive Copy Ticket button emits crisp Broker Bracket (GTC) for US LONG and HKEX LONG
    const usView = renderPlanner();
    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0] as string).toContain(
      "- **Broker Bracket (GTC):** LIMIT BUY 25 sh @ $200.00 · STOP $190.00 · Scale-Out 1R/2R/3R",
    );
    usView.unmount();

    window.localStorage.clear();
    const hkView = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 341,
      sma20: 338,
      sma50: 336,
      support: 334.4,
      resistance: 359.2,
      rsi14: 48,
      consensusSignal: "BULLISH",
      evidenceScorePct: 88,
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText.mock.calls[1][0] as string).toContain(
      "- **Broker Bracket (GTC):** LIMIT BUY 300 sh (3 lots) @ HK$341.00 · STOP HK$334.40 · Scale-Out 1R/2R/3R",
    );
    hkView.unmount();
  });

  it("builds compact 3-line broker bracket tickets via buildBrokerBracketTicket for US (NVDA), HKEX (0700.HK with board lots + Rule 501 tick rounding), SHORT direction, and net-after-fee suffix", () => {
    // 1. US LONG (NVDA): exact 3-line Futu/IBKR bracket format
    const usLadder = computeProfitLadder({
      entry: 196.4,
      stop: 186.34,
      shares: 20,
      direction: "LONG",
    });
    const usTicket = buildBrokerBracketTicket({
      ticker: "NVDA",
      direction: "LONG",
      currencyPrefix: "$",
      isHk: false,
      shares: 20,
      entryPrice: 196.4,
      anchorLabel: "Spot",
      stopPrice: 186.34,
      ladderRungs: usLadder,
    });
    const usLines = usTicket.split("\n");
    expect(usLines).toHaveLength(3);
    expect(usLines[0]).toBe("BUY NVDA · 20 sh @ $196.40 (Spot)");
    expect(usLines[1]).toBe("STOP LOSS: $186.34 (-5.1% · Max Risk -$201)");
    expect(usLines[2]).toBe(
      "TAKE PROFIT: 1R $206.46 (+$201) · 2R $216.52 (+$402) · 3R $226.58 (+$604)",
    );

    // US LONG with includeEstFees + explicit rungNetProfits appends clean [Net after fees: ...] suffix
    const usTicketWithNet = buildBrokerBracketTicket({
      ticker: "NVDA",
      direction: "LONG",
      currencyPrefix: "$",
      isHk: false,
      shares: 20,
      entryPrice: 196.4,
      anchorLabel: "Spot",
      stopPrice: 186.34,
      ladderRungs: usLadder,
      includeEstFees: true,
      rungNetProfits: [
        { grossProfit: 201.2, roundTripFees: 6.2, netProfit: 195 },
        { grossProfit: 402.4, roundTripFees: 6.4, netProfit: 396 },
        { grossProfit: 603.6, roundTripFees: 5.6, netProfit: 598 },
      ],
    });
    expect(usTicketWithNet.split("\n")).toHaveLength(3);
    expect(usTicketWithNet.split("\n")[2]).toBe(
      "TAKE PROFIT: 1R $206.46 (+$201) · 2R $216.52 (+$402) · 3R $226.58 (+$604) [Net after fees: 1R +$195 · 2R +$396 · 3R +$598]",
    );

    // 2. HKEX LONG (0700.HK): board lot + HKEX Rule 501 tick precision & off-tick stop/target snapping
    const hkLadder = computeProfitLadder({
      entry: 508,
      stop: 488.13, // off-tick in [200, 500) band (tick HK$0.20) -> snaps down to HK$488.00
      shares: 100,
      direction: "LONG",
    });
    const hkTicket = buildBrokerBracketTicket({
      ticker: "0700.HK",
      direction: "LONG",
      currencyPrefix: "HK$",
      isHk: true,
      shares: 100,
      boardLots: 1,
      entryPrice: 508,
      anchorLabel: "Spot",
      stopPrice: 488.13,
      ladderRungs: hkLadder,
      includeEstFees: true,
      brokerProfile: "futu",
    });
    const hkLines = hkTicket.split("\n");
    expect(hkLines).toHaveLength(3);
    expect(hkLines[0]).toBe(
      "BUY 0700.HK · 100 sh (1 lot) @ HK$508.00 (Spot · HKEX tick HK$0.50)",
    );
    expect(hkLines[1]).toBe("STOP LOSS: HK$488.00 (-3.9% · Max Risk -HK$2,000)");
    expect(hkLines[2]).toContain(
      "TAKE PROFIT: 1R HK$528.00 (+HK$2,000) · 2R HK$547.50 (+HK$3,950) · 3R HK$567.50 (+HK$5,950)",
    );
    expect(hkLines[2]).toContain("[Net after fees:");

    // Every single snapped HKEX price in the ticket sits strictly on a valid Rule 501 tick
    expect(isValidHkexTick(508)).toBe(true);
    expect(isValidHkexTick(488)).toBe(true);
    expect(isValidHkexTick(528)).toBe(true);
    expect(isValidHkexTick(547.5)).toBe(true);
    expect(isValidHkexTick(567.5)).toBe(true);

    // 3. SHORT direction emits SHORT verb & snaps HKEX stop UP (never tightens off-tick)
    const hkShortLadder = computeProfitLadder({
      entry: 88.15,
      stop: 91.24, // off-tick in [20, 100) band (tick HK$0.05) -> snaps UP to HK$91.25
      shares: 200,
      direction: "SHORT",
    });
    const hkShortTicket = buildBrokerBracketTicket({
      ticker: "9988.HK",
      direction: "SHORT",
      currencyPrefix: "HK$",
      isHk: true,
      shares: 200,
      boardLots: 2,
      entryPrice: 88.15,
      anchorLabel: "Spot",
      stopPrice: 91.24,
      ladderRungs: hkShortLadder,
    });
    const hkShortLines = hkShortTicket.split("\n");
    expect(hkShortLines).toHaveLength(3);
    expect(hkShortLines[0]).toBe(
      "SHORT 9988.HK · 200 sh (2 lots) @ HK$88.15 (Spot · HKEX tick HK$0.05)",
    );
    expect(hkShortLines[1]).toContain("STOP LOSS: HK$91.25 (+3.5%");
  });

  it("computes exact round-trip execution fees & net rung profit via computeLadderRungNetProfit for US, HKEX, SHORT, fee-wiped, and invalid inputs", () => {
    // 1. US NVDA LONG (Futu): 25 sh @ $200 -> $210 ($1.99 buy + $1.99 sell = $3.98)
    expect(
      computeLadderRungNetProfit({
        entryPrice: 200,
        targetPrice: 210,
        shares: 25,
        brokerProfile: "futu",
        isHk: false,
      }),
    ).toEqual({
      grossProfit: 250,
      roundTripFees: 3.98,
      netProfit: 246.02,
    });

    // 2. HKEX 0700.HK LONG (Futu): 100 sh @ HK$520 -> HK$545 (entry fee HK$73.42 + exit fee HK$76.63 = HK$150.05)
    expect(
      computeLadderRungNetProfit({
        entryPrice: 520,
        targetPrice: 545,
        shares: 100,
        brokerProfile: "futu",
        isHk: true,
      }),
    ).toEqual({
      grossProfit: 2500,
      roundTripFees: 150.05,
      netProfit: 2349.95,
    });

    // 3. HKEX tiny profit wiped out by statutory stamp duty + Futu fees -> negative netProfit
    const wiped = computeLadderRungNetProfit({
      entryPrice: 50,
      targetPrice: 50.2,
      shares: 100,
      brokerProfile: "futu",
      isHk: true,
    });
    expect(wiped.grossProfit).toBe(20);
    expect(wiped.roundTripFees).toBe(45.85);
    expect(wiped.netProfit).toBe(-25.85);

    // 4. US SHORT (IBKR): 25 sh @ $200 -> $190 ($1.00 + $1.00 = $2.00)
    expect(
      computeLadderRungNetProfit({
        entryPrice: 200,
        targetPrice: 190,
        shares: 25,
        brokerProfile: "ibkr",
        isHk: false,
        direction: "SHORT",
      }),
    ).toEqual({
      grossProfit: 250,
      roundTripFees: 2,
      netProfit: 248,
    });

    // 5. Invalid / zero inputs return clean zeros (never NaN/Infinity)
    expect(
      computeLadderRungNetProfit({
        entryPrice: 0,
        targetPrice: 210,
        shares: 25,
        brokerProfile: "futu",
        isHk: false,
      }),
    ).toEqual({ grossProfit: 0, roundTripFees: 0, netProfit: 0 });
  });

  it("copies 3-line broker bracket via planner-copy-bracket-btn, plays tick sound, shows clean single-check Bracket Copied feedback with zero duplicate checkmarks, and cleans up timer", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const { container, unmount } = renderPlanner();

      const ladder = screen.getByTestId("planner-r-ladder");
      const copyBracketBtn = within(ladder).getByTestId(
        "planner-copy-bracket-btn",
      );
      expect(copyBracketBtn).toHaveAttribute("type", "button");
      expect(copyBracketBtn).toHaveClass("print:hidden", "whitespace-nowrap");
      expect(copyBracketBtn).toHaveTextContent("Copy Bracket");
      expect(container.querySelector(".al-glass")).toBeNull();

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(copyBracketBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const copied = writeText.mock.calls[0][0] as string;
      const lines = copied.split("\n");
      expect(lines).toHaveLength(3);
      expect(lines[0]).toBe("BUY NVDA · 25 sh @ $200.00 (Spot)");
      expect(lines[1]).toBe("STOP LOSS: $190.00 (-5.0% · Max Risk -$250)");
      expect(lines[2]).toBe(
        "TAKE PROFIT: 1R $210.00 (+$250) · 2R $220.00 (+$500) · 3R $230.00 (+$750)",
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Single SVG <Check /> + "Bracket Copied" text — strictly ZERO literal "✓"
      expect(copyBracketBtn).toHaveTextContent("Bracket Copied");
      expect(copyBracketBtn.textContent).not.toContain("✓");
      expect(copyBracketBtn.querySelector("svg")).not.toBeNull();

      // Holds for 2s then reverts cleanly to Copy Bracket
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBracketBtn).toHaveTextContent("Bracket Copied");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBracketBtn).toHaveTextContent("Copy Bracket");

      // Click again and unmount mid-timer -> cleans up timer without throwing
      await act(async () => {
        fireEvent.click(copyBracketBtn);
      });
      expect(copyBracketBtn).toHaveTextContent("Bracket Copied");
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      soundSpy.mockRestore();
      resetPersonalRiskProfile();
    }
  });

  it("displays net after-fee profit (planner-r-ladder-net-1r/2r/3r) strictly below gross profit when Est. Fees is toggled ON for US & HKEX, highlights fee-wiped rungs, and hardens dark-mode contrast on planner-fee-toggle", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      resetPersonalRiskProfile();

      // 1. US NVDA ($25k @ 1% = 25 sh, Entry $200, Stop $190 -> gross 1R +$250 / 2R +$500 / 3R +$750)
      const usView = renderPlanner();
      const feeToggle = screen.getByTestId("planner-fee-toggle");

      // Dark-mode contrast hardening: NO al-chip-btn, NO inline style, explicit solid neutral inactive classes
      expect(feeToggle).not.toHaveClass("al-chip-btn");
      expect(feeToggle.getAttribute("style")).toBeNull();
      expect(feeToggle).toHaveAttribute("aria-pressed", "false");
      expect(feeToggle).toHaveAttribute("data-active", "false");
      expect(feeToggle.className).toContain("bg-[var(--al-surface-elevated)]");
      expect(feeToggle.className).toContain("text-[var(--al-on-surface-muted)]");

      // Net ladder lines hidden while Est. Fees is OFF
      expect(
        screen.queryByTestId("planner-r-ladder-net-1r"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("planner-r-ladder-net-2r"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("planner-r-ladder-net-3r"),
      ).not.toBeInTheDocument();

      // Toggle Est. Fees ON -> solid editorial brushed-gold high-contrast classes (light & dark) + net rung readouts
      fireEvent.click(feeToggle);
      expect(feeToggle).toHaveAttribute("aria-pressed", "true");
      expect(feeToggle).toHaveAttribute("data-active", "true");
      expect(feeToggle.getAttribute("style")).toBeNull();
      expect(feeToggle.className).toContain("border-[var(--al-gold)]");
      expect(feeToggle.className).toContain("bg-[#fef9eb]");
      expect(feeToggle.className).toContain("text-[#7c5a00]");
      expect(feeToggle.className).toContain("dark:bg-[#241d0c]");
      expect(feeToggle.className).toContain("dark:text-[#f5d57a]");

      // Futu US fees = $3.98 round-trip -> net strictly below gross (+$246.02 / +$496.02 / +$746.02)
      expect(screen.getByTestId("planner-r-ladder-net-1r")).toHaveTextContent(
        "Net +$246.02 (fees -$3.98)",
      );
      expect(screen.getByTestId("planner-r-ladder-net-2r")).toHaveTextContent(
        "Net +$496.02 (fees -$3.98)",
      );
      expect(screen.getByTestId("planner-r-ladder-net-3r")).toHaveTextContent(
        "Net +$746.02 (fees -$3.98)",
      );

      // Live broker change to IBKR ($2.00 round-trip) updates all 3 rungs cleanly
      act(() => {
        savePersonalRiskProfile({ preferredBroker: "IBKR" });
      });
      expect(screen.getByTestId("planner-r-ladder-net-1r")).toHaveTextContent(
        "Net +$248 (fees -$2)",
      );
      expect(screen.getByTestId("planner-r-ladder-net-2r")).toHaveTextContent(
        "Net +$498 (fees -$2)",
      );
      expect(screen.getByTestId("planner-r-ladder-net-3r")).toHaveTextContent(
        "Net +$748 (fees -$2)",
      );
      expect(usView.container.querySelector(".al-glass")).toBeNull();
      usView.unmount();

      // 2. HKEX 0700.HK (Futu, HK$250k @ 1% = 100 sh / 1 lot, Entry HK$520, Stop HK$495)
      resetPersonalRiskProfile();
      const hkView = renderPlanner({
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

      // Persisted Est. Fees ON renders exact HKEX stamp-duty + levies + Futu fees per rung
      expect(screen.getByTestId("planner-r-ladder-net-1r")).toHaveTextContent(
        "Net +HK$2,349.95 (fees -HK$150.05)",
      );
      expect(screen.getByTestId("planner-r-ladder-net-2r")).toHaveTextContent(
        "Net +HK$4,847.73 (fees -HK$152.27)",
      );
      expect(screen.getByTestId("planner-r-ladder-net-3r")).toHaveTextContent(
        "Net +HK$7,344.52 (fees -HK$155.48)",
      );

      // Copy Bracket while Est. Fees is ON includes HKEX board lots, tick, and [Net after fees: ...]
      await act(async () => {
        fireEvent.click(screen.getByTestId("planner-copy-bracket-btn"));
      });
      expect(writeText).toHaveBeenCalledTimes(1);
      const hkCopied = writeText.mock.calls[0][0] as string;
      expect(hkCopied).toContain(
        "BUY 0700.HK · 100 sh (1 lot) @ HK$520.00 (Spot · HKEX tick HK$0.50)",
      );
      expect(hkCopied).toContain(
        "STOP LOSS: HK$495.00 (-4.8% · Max Risk -HK$2,500)",
      );
      expect(hkCopied).toContain(
        "[Net after fees: 1R +HK$2,350 · 2R +HK$4,848 · 3R +HK$7,345]",
      );
      expect(hkView.container.querySelector(".al-glass")).toBeNull();
      hkView.unmount();

      // 3. Fee-wiped HKEX rung (tiny HK$20 gross profit on 100 sh @ HK$50, Stop HK$49.80, Futu HK$45.85 fees -> -HK$25.85 net)
      const wipedView = renderPlanner({
        ticker: "0001.HK",
        currencyPrefix: "HK$",
        spot: 50,
        sma20: 49.9,
        sma50: 49.8,
        support: 49.8,
        resistance: 52,
        rsi14: 50,
        consensusSignal: "BULLISH",
        evidenceScorePct: 85,
      });
      // Switch account to HK$5,000 so capital cap limits position to 1 lot (100 sh), 1R gross = +HK$20, fees = HK$45.85
      const input = screen.getByLabelText("Custom account size");
      fireEvent.change(input, { target: { value: "5000" } });
      fireEvent.blur(input);

      const wiped1r = screen.getByTestId("planner-r-ladder-net-1r");
      expect(wiped1r).toHaveTextContent("Net -HK$25.85 (fees -HK$45.85)");
      expect(wiped1r).toHaveAttribute("data-net-status", "wiped");
      expect(wiped1r).toHaveStyle({ color: "var(--al-red-fg)" });
      wipedView.unmount();
    } finally {
      resetPersonalRiskProfile();
    }
  });

  // ── Cycle 125 Track 125B: Hide $ Privacy Mask & 1-Click Save Plan to Note ──

  it("builds privacy-safe trade plan note summaries via buildTradePlanNoteSummary for US LONG, HKEX board lots (1 & 2 lots), SHORT direction, and invalid entry", () => {
    // 1. US LONG
    const usSummary = buildTradePlanNoteSummary({
      ticker: "nvda",
      direction: "LONG",
      currencyPrefix: "$",
      anchorLabel: "Spot",
      entryPrice: 195,
      stopPrice: 186,
      targetPrice: 215,
      rrBase: 2.22,
      shares: 42,
    });
    expect(usSummary).toBe(
      "[Trade Plan · LONG] NVDA · 42 sh @ $195.00 (Spot) · Stop $186.00 · Base $215.00 (2.2:1 R)",
    );
    expect(usSummary.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    // 2. HKEX LONG with multiple board lots
    const hkMultiLots = buildTradePlanNoteSummary({
      ticker: "0700.HK",
      direction: "LONG",
      currencyPrefix: "HK$",
      anchorLabel: "Spot",
      entryPrice: 400,
      stopPrice: 380,
      targetPrice: 450,
      rrBase: 2.5,
      shares: 200,
      boardLots: 2,
    });
    expect(hkMultiLots).toBe(
      "[Trade Plan · LONG] 0700.HK · 200 sh (2 lots) @ HK$400.00 (Spot) · Stop HK$380.00 · Base HK$450.00 (2.5:1 R)",
    );

    // 3. HKEX LONG with single board lot (singular "1 lot")
    const hkOneLot = buildTradePlanNoteSummary({
      ticker: "0005.HK",
      direction: "LONG",
      currencyPrefix: "HK$",
      anchorLabel: "20d SMA",
      entryPrice: 73,
      stopPrice: 70,
      targetPrice: 85,
      rrBase: 4,
      shares: 400,
      boardLots: 1,
    });
    expect(hkOneLot).toBe(
      "[Trade Plan · LONG] 0005.HK · 400 sh (1 lot) @ HK$73.00 (20d SMA) · Stop HK$70.00 · Base HK$85.00 (4.0:1 R)",
    );

    // 4. SHORT direction
    const shortSummary = buildTradePlanNoteSummary({
      ticker: "TSLA",
      direction: "SHORT",
      currencyPrefix: "$",
      anchorLabel: "20d SMA",
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      rrBase: 2,
      shares: 25,
    });
    expect(shortSummary).toBe(
      "[Trade Plan · SHORT] TSLA · 25 sh @ $200.00 (20d SMA) · Stop $210.00 · Base $180.00 (2.0:1 R)",
    );

    // 5. Invalid entry fallback never emits NaN or Infinity
    const invalidSummary = buildTradePlanNoteSummary({
      ticker: "NVDA",
      direction: "LONG",
      currencyPrefix: "$",
      anchorLabel: "50d SMA",
      entryPrice: 185,
      stopPrice: 185,
      targetPrice: 220,
      rrBase: Number.NaN,
      shares: 0,
      isEntryInvalid: true,
    });
    expect(invalidSummary).toContain("[Trade Plan · LONG] NVDA");
    expect(invalidSummary).toContain("≤ Stop $185.00");
    expect(invalidSummary).not.toMatch(/NaN|Infinity/);
  });

  it("strictly caps buildTradePlanNoteSummary at TICKER_NOTE_MAX_LENGTH (200 chars) with clean … truncation", () => {
    const oversizedAnchor =
      "Extended multi-timeframe institutional VWAP pullback anchor level with extra desk context ".repeat(
        4,
      );
    const truncated = buildTradePlanNoteSummary({
      ticker: "NVDA",
      direction: "LONG",
      currencyPrefix: "$",
      anchorLabel: `${oversizedAnchor}\nwith newline`,
      entryPrice: 195,
      stopPrice: 186,
      targetPrice: 215,
      rrBase: 2.22,
      shares: 42,
    });

    expect(truncated.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(truncated.endsWith("…")).toBe(true);
    expect(truncated).not.toContain("\n");
    expect(truncated.startsWith("[Trade Plan · LONG] NVDA · 42 sh")).toBe(true);
  });

  it("saves live plan summary via planner-save-note-btn to ticker-notes-store, plays complete sound, renders emerald <Check /> Saved (zero duplicate checkmarks), reverts after 2s, and cleans up timer on unmount", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const { container, unmount } = renderPlanner();

      const saveBtn = screen.getByTestId("planner-save-note-btn");
      expect(saveBtn).toHaveAttribute("type", "button");
      expect(saveBtn).toHaveClass("al-print-hide", "print:hidden");
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).not.toBeDisabled();
      expect(saveBtn).toHaveTextContent("Save Note");
      expect(saveBtn.querySelector("svg")).not.toBeNull();
      expect(container.querySelector(".al-glass")).toBeNull();

      vi.useFakeTimers();

      fireEvent.click(saveBtn);

      // Saved exact privacy-safe summary to ticker-notes-store (no $25,000 account balance leaked)
      const storedNote = getTickerNote("NVDA");
      expect(storedNote).not.toBeNull();
      expect(storedNote!.note).toBe(
        "[Trade Plan · LONG] NVDA · 25 sh @ $200.00 (Spot) · Stop $190.00 · Base $220.00 (2.0:1 R)",
      );
      expect(storedNote!.note).not.toContain("$25,000");
      expect(soundSpy).toHaveBeenCalledWith("complete");

      // Solid emerald feedback with SVG <Check /> + "Saved" and ZERO duplicate "✓"
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn).toHaveTextContent("Saved");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelector("svg")).not.toBeNull();
      expect(saveBtn).toHaveStyle({
        backgroundColor: "var(--al-green-bg)",
        color: "var(--al-green-fg)",
      });

      // Holds for 2000ms then reverts cleanly
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(saveBtn).toHaveTextContent("Saved");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(saveBtn).toHaveTextContent("Save Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");

      // Re-click and unmount mid-timer -> cleans up timeout cleanly without throwing
      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveTextContent("Saved");
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("reflects Entry Anchor & Risk % changes and HKEX board lots in planner-save-note-btn and disables button when entry <= stop", () => {
    // 1. Live US anchor (Spot -> 20d SMA) & risk (1.0% -> 2.0%) updates saved note summary
    const usView = renderPlanner();
    const riskGroup = screen.getByRole("group", { name: /max risk per trade/i });
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });

    fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "20d SMA" }));
    // $25k * 2% = $500 / ($195 - $190 = $5) = 100 shares, R:R = ($220 - $195) / $5 = 5.0:1
    fireEvent.click(screen.getByTestId("planner-save-note-btn"));
    expect(getTickerNote("NVDA")?.note).toBe(
      "[Trade Plan · LONG] NVDA · 100 sh @ $195.00 (20d SMA) · Stop $190.00 · Base $220.00 (5.0:1 R)",
    );
    usView.unmount();

    // 2. HKEX 0700.HK saves whole board-lot summary with HK$ prefix
    window.localStorage.clear();
    clearTickerNotes();
    const hkView = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });
    fireEvent.click(screen.getByTestId("planner-save-note-btn"));
    expect(getTickerNote("0700.HK")?.note).toBe(
      "[Trade Plan · LONG] 0700.HK · 100 sh (1 lot) @ HK$520.00 (Spot) · Stop HK$495.00 · Base HK$570.00 (2.0:1 R)",
    );
    hkView.unmount();

    // 3. Invalid entry (entry <= stop) disables planner-save-note-btn cleanly
    clearTickerNotes();
    renderPlanner({
      spot: 200,
      sma20: 195,
      sma50: 185,
      support: 190,
      resistance: 220,
    });
    const invalidAnchorGroup = screen.getByRole("group", {
      name: /entry anchor/i,
    });
    fireEvent.click(
      within(invalidAnchorGroup).getByRole("button", { name: "50d SMA" }),
    );

    const disabledBtn = screen.getByTestId("planner-save-note-btn");
    expect(disabledBtn).toBeDisabled();
    fireEvent.click(disabledBtn);
    expect(getTickerNote("NVDA")).toBeNull();
  });

  it("masks personal dollar figures with [Hidden] in buildSingleTradeTicketMarkdown when hideMoney: true while preserving prices, shares/lots, % metrics, R:R, flight check, and HKEX tick precision", () => {
    const hkPlan = computeTradePlan({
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
      accountSize: 250_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const hkFlight = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: hkPlan.stopPct,
      rr: hkPlan.rrBase,
      daysToEarnings: 42,
      regime: "risk_on",
      vixLevel: 16.5,
    });
    const hkLadder = computeProfitLadder({
      entry: hkPlan.entryPrice,
      stop: hkPlan.stopPrice,
      shares: hkPlan.shares,
      direction: "LONG",
    });
    const hkGapStress = computeSingleTradeGapStress({
      entryPrice: hkPlan.entryPrice,
      stopPrice: hkPlan.stopPrice,
      shares: hkPlan.shares,
      direction: "LONG",
      accountSize: hkPlan.accountSize,
    });
    const hkFeeEst = computeTradeFeeEstimate({
      market: "HKEX",
      notional: hkPlan.positionCost,
      shares: hkPlan.shares,
      broker: "futu",
      sideCount: 2,
    });
    const hkFeeAdj = computeFeeAdjustedPlan({
      entryPrice: hkPlan.entryPrice,
      stopPrice: hkPlan.stopPrice,
      targetPrice: hkPlan.baseTarget,
      shares: hkPlan.shares,
      direction: "LONG",
      roundTripCost: hkFeeEst.roundTripCost,
    });

    const maskedMd = buildSingleTradeTicketMarkdown({
      ticker: "0700.HK",
      consensusSignal: "BULLISH",
      plan: hkPlan,
      flightCheck: hkFlight,
      fxRate: 7.78,
      profitLadder: hkLadder,
      gapStress: hkGapStress,
      feeSummary: {
        brokerLabel: "Futu",
        estimate: hkFeeEst,
        adjusted: hkFeeAdj,
      },
      hideMoney: true,
    });

    // Preserved geometry, ticker, direction, shares/lots, %, R:R, flight check, HKEX tick
    expect(maskedMd).toContain(
      "# MarketPulse Trade Ticket — 0700.HK (LONG · Bullish)",
    );
    expect(maskedMd).toContain("| Entry Price | HK$520.00 (Spot) |");
    expect(maskedMd).toContain(
      "| Hard Stop | HK$495.00 (-4.8% · 50d SMA floor) |",
    );
    expect(maskedMd).toContain("| Target 1 | HK$570.00 (+9.6% · 2.0:1 R:R) |");
    expect(maskedMd).toContain(
      "| Position Size | 100 shares (1 lot · 100 sh/lot) |",
    );
    expect(maskedMd).toContain("| Pre-Trade Flight Check | 4/4 Clear |");
    expect(maskedMd).toContain(
      "- **Broker Bracket (GTC):** LIMIT BUY 100 sh (1 lot) @ HK$520.00 · STOP HK$495.00 · Scale-Out 1R/2R/3R",
    );
    expect(maskedMd).toContain("- HKEX Tick Precision: HK$0.50");

    // Masked personal dollar fields
    expect(maskedMd).toContain(
      "| Scale-Out Ladder | 1R: HK$545.00 ([Hidden]) · 2R: HK$570.00 ([Hidden]) · 3R: HK$595.00 ([Hidden]) |",
    );
    expect(maskedMd).toContain(
      "| Position Notional | [Hidden] (20.8% of [Hidden]) |",
    );
    expect(maskedMd).toContain(
      "| Max Risk | [Hidden] (1.0% of account · 1.0% cap) |",
    );
    expect(maskedMd).toContain(
      "| Overnight Gap Stress | -3% Gap: [Hidden] (-1.6%) · -5% Gap: [Hidden] (-2.0%) |",
    );
    expect(maskedMd).toContain(
      "| FX Reference | USD Equiv ≈ [Hidden] position · [Hidden] max loss (@ 7.78 USD/HKD) |",
    );
    expect(maskedMd).toContain(
      `- Est. Fees (Futu): [Hidden] (${hkFeeEst.roundTripPct.toFixed(2)}% round-trip) | True Break-Even: HK$${hkFeeAdj.trueBreakEvenPrice.toFixed(2)} | Net Max Loss: [Hidden]`,
    );

    // Zero personal dollar figures leaked
    expect(maskedMd).not.toContain("HK$250,000");
    expect(maskedMd).not.toContain("HK$52,000");
    expect(maskedMd).not.toContain("HK$2,500");
    expect(maskedMd).not.toContain("HK$5,000");
    expect(maskedMd).not.toContain("HK$7,500");
    expect(maskedMd).not.toContain("HK$3,985");
    expect(maskedMd).not.toContain("HK$4,975");
    expect(maskedMd).not.toContain("$6,684");
    expect(maskedMd).not.toContain("$321");
  });

  it("preserves full backward compatibility in buildSingleTradeTicketMarkdown when hideMoney is omitted or false", () => {
    const usPlan = computeTradePlan({
      ticker: "NVDA",
      currencyPrefix: "$",
      spot: 200,
      sma20: 195,
      sma50: 192,
      support: 190,
      resistance: 220,
      rsi14: 54,
      consensusSignal: "BULLISH",
      evidenceScorePct: 88,
      accountSize: 25_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const flight = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: usPlan.stopPct,
      rr: usPlan.rrBase,
      daysToEarnings: 40,
      regime: "risk_on",
      vixLevel: 16.5,
    });
    const ladder = computeProfitLadder({
      entry: usPlan.entryPrice,
      stop: usPlan.stopPrice,
      shares: usPlan.shares,
      direction: "LONG",
    });

    const omittedMd = buildSingleTradeTicketMarkdown({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      plan: usPlan,
      flightCheck: flight,
      profitLadder: ladder,
    });
    const falseMd = buildSingleTradeTicketMarkdown({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      plan: usPlan,
      flightCheck: flight,
      profitLadder: ladder,
      hideMoney: false,
    });

    expect(omittedMd).toBe(falseMd);
    expect(omittedMd).not.toContain("[Hidden]");
    expect(omittedMd).toContain("| Position Notional | $5,000 (20.0% of $25,000) |");
    expect(omittedMd).toContain("| Max Risk | -$250 (1.0% of account · 1.0% cap) |");
    expect(omittedMd).toContain(
      "| Scale-Out Ladder | 1R: $210.00 (+$250) · 2R: $220.00 (+$500) · 3R: $230.00 (+$750) |",
    );
    expect(omittedMd).toContain(
      "| Overnight Gap Stress | -3% Gap: -$392.50 (-1.6%) · -5% Gap: -$487.50 (-1.9%) |",
    );
  });

  it("toggles brushed-gold Hide $ / Show $ privacy mask via planner-privacy-toggle-btn, plays tick sound, masks all on-screen personal dollar amounts to •••• while preserving prices/shares/HKEX lots/%/R:R/verdict, and restores numeric state cleanly", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketFx).mockResolvedValue({
      pair: "USDHKD",
      rate: 7.78,
      inverse_rate: 1 / 7.78,
      as_of: "2026-12-20T12:00:00Z",
      source: "yfinance",
      cached: false,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const { container } = renderPlanner({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        spot: 520,
        sma20: 510,
        sma50: 495,
        support: 495,
        resistance: 570,
        rsi14: 58,
        consensusSignal: "BULLISH",
        evidenceScorePct: 90,
      });

      await screen.findByTestId("planner-fx-equiv");

      // Turn Est. Fees ON so we verify fee reality strip & net ladder profit masking too
      fireEvent.click(screen.getByTestId("planner-fee-toggle"));
      expect(screen.getByTestId("planner-fee-reality-strip")).toBeInTheDocument();

      const privacyBtn = screen.getByTestId("planner-privacy-toggle-btn");
      expect(privacyBtn).toHaveAttribute("type", "button");
      expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
      expect(privacyBtn).toHaveAttribute("data-hidden", "false");
      expect(privacyBtn).toHaveTextContent("Hide $");
      expect(privacyBtn).toHaveClass("al-print-hide", "print:hidden");
      expect(container.querySelector(".al-glass")).toBeNull();

      // Enter custom account size (300000) to confirm toggle never alters stored numeric state
      const customInput = screen.getByLabelText(
        "Custom account size",
      ) as HTMLInputElement;
      fireEvent.change(customInput, { target: { value: "300000" } });
      fireEvent.blur(customInput);
      expect(screen.getByTestId("planner-account-size-readout")).toHaveTextContent(
        "HK$300,000",
      );

      soundSpy.mockClear();

      // Toggle Hide $ ON
      fireEvent.click(privacyBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
      expect(privacyBtn).toHaveAttribute("data-hidden", "true");
      expect(privacyBtn).toHaveTextContent("Show $");
      expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
      expect(privacyBtn.className).toContain("bg-[#fef9eb]");
      expect(privacyBtn.className).toContain("text-[#7c5a00]");
      expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
      expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");

      // Masked on-screen dollar figures -> ••••
      expect(screen.getByTestId("planner-account-size-readout")).toHaveTextContent(
        "••••",
      );
      expect(screen.queryByLabelText("Custom account size")).not.toBeInTheDocument();
      expect(
        screen.getByTestId("planner-custom-account-masked"),
      ).toHaveTextContent("••••");
      expect(screen.getByTestId("planner-max-risk-readout")).toHaveTextContent(
        "•••• cap",
      );

      // Order legs (Desktop & Mobile): Capital, Max Loss $, Reward Base/Bull $ masked; prices, lots, %, R:R preserved
      const entryRow = screen.getByTestId("order-leg-entry");
      expect(entryRow).toHaveTextContent("HK$520.00");
      expect(entryRow).toHaveTextContent("100 sh (1 lot) · 17.3%");
      expect(entryRow).toHaveTextContent("Capital: ••••");
      expect(entryRow).not.toHaveTextContent("HK$52,000");

      const stopRow = screen.getByTestId("order-leg-stop");
      expect(stopRow).toHaveTextContent("HK$495.00");
      expect(stopRow).toHaveTextContent("(-4.8%)");
      expect(stopRow).toHaveTextContent("Max Loss: •••• (-0.8%)");
      expect(stopRow).not.toHaveTextContent("HK$2,500");

      const target1Row = screen.getByTestId("order-leg-target1");
      expect(target1Row).toHaveTextContent("HK$570.00");
      expect(target1Row).toHaveTextContent("•••• (2.0:1 R)");
      expect(target1Row).not.toHaveTextContent("HK$5,000");

      const target2Row = screen.getByTestId("order-leg-target2");
      expect(target2Row).toHaveTextContent("HK$612.75");
      expect(target2Row).toHaveTextContent("•••• (3.7:1 R)");

      expect(screen.getByTestId("mobile-order-leg-entry")).toHaveTextContent(
        "Capital: ••••",
      );
      expect(screen.getByTestId("mobile-order-leg-stop")).toHaveTextContent(
        "Max Loss: •••• (-0.8%)",
      );
      expect(screen.getByTestId("mobile-order-leg-target1")).toHaveTextContent(
        "•••• (2.0:1 R)",
      );

      // FX caption masks cash amounts while preserving live USD/HKD rate
      expect(screen.getByTestId("planner-fx-equiv")).toHaveTextContent(
        "USD Equiv ≈ •••• position · •••• max loss (@ 7.78 USD/HKD)",
      );

      // Fee Reality Strip masks dollar fees & net loss/profit while preserving %, break-even price & Net R:R
      expect(screen.getByTestId("planner-fee-roundtrip")).toHaveTextContent(
        "••••",
      );
      expect(screen.getByTestId("planner-fee-roundtrip")).toHaveTextContent(
        "% drag",
      );
      expect(screen.getByTestId("planner-fee-breakeven")).toHaveTextContent(
        "HK$521.",
      );
      expect(screen.getByTestId("planner-fee-net-loss")).toHaveTextContent(
        "••••",
      );
      expect(screen.getByTestId("planner-fee-net-rr")).toHaveTextContent(
        "Net •••• at Target 1",
      );

      // Profit Ladder keeps 1R/2R/3R prices visible, masks gross & net dollar profit
      const rung1 = screen.getByTestId("planner-r-ladder-1r");
      expect(rung1).toHaveTextContent("HK$545.00");
      expect(rung1).toHaveTextContent("••••");
      expect(rung1).not.toHaveTextContent("+HK$2,500");
      expect(screen.getByTestId("planner-r-ladder-net-1r")).toHaveTextContent(
        "Net •••• (fees ••••)",
      );

      // Gap Stress keeps % visible, masks dollar loss and tooltip slippage
      const gap3 = screen.getByTestId("planner-gap-stress-3pct");
      const gap5 = screen.getByTestId("planner-gap-stress-5pct");
      expect(gap3).toHaveTextContent("-3% Gap: •••• (-1.3%)");
      expect(gap3).toHaveAttribute(
        "title",
        expect.stringContaining("+•••• slippage beyond stop"),
      );
      expect(gap5).toHaveTextContent("-5% Gap: •••• (-1.7%)");
      expect(gap5).toHaveAttribute(
        "title",
        expect.stringContaining("+•••• slippage beyond stop"),
      );

      // Non-personal badges & checks remain 100% visible
      expect(screen.getByTestId("planner-hkex-tick-badge")).toHaveTextContent(
        "HKEX Tick: HK$0.50",
      );
      expect(screen.getByTestId("planner-flight-check")).toBeInTheDocument();
      expect(screen.getByTestId("trade-planner-verdict")).toHaveTextContent(
        "4/4 Ready to Stage",
      );

      // Toggle Show $ back OFF -> restores all values & exact stored custom 300000 input
      fireEvent.click(privacyBtn);
      expect(soundSpy).toHaveBeenCalledTimes(2);
      expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
      expect(privacyBtn).toHaveAttribute("data-hidden", "false");
      expect(privacyBtn).toHaveTextContent("Hide $");
      expect(screen.getByTestId("planner-account-size-readout")).toHaveTextContent(
        "HK$300,000",
      );
      expect(
        (screen.getByLabelText("Custom account size") as HTMLInputElement).value,
      ).toBe("300000");
      expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
        "Capital: HK$52,000",
      );
      expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
        "Max Loss: -HK$2,500 (-0.8%)",
      );
      expect(screen.getByTestId("planner-r-ladder-1r")).toHaveTextContent(
        "+HK$2,500",
      );
      expect(screen.getByTestId("planner-gap-stress-3pct")).toHaveTextContent(
        "-3% Gap: -HK$3,985 (-1.3%)",
      );
    } finally {
      soundSpy.mockRestore();
      vi.mocked(api.fetchMarketFx).mockReset();
    }
  });

  it("masks collapsed summary Max Loss dollar readout to •••• when Hide $ is active while keeping shares, entry/stop prices, and R:R visible", () => {
    renderPlanner();

    // Turn Hide $ ON, then collapse planner via Hide button
    fireEvent.click(screen.getByTestId("planner-privacy-toggle-btn"));
    fireEvent.click(screen.getByRole("button", { name: /hide/i }));

    const collapsed = screen.getByTestId("trade-planner-collapsed-summary");
    expect(collapsed).toHaveTextContent("25 shares @ $200.00 (Spot)");
    expect(collapsed).toHaveTextContent("Stop $190.00");
    expect(collapsed).toHaveTextContent("Base 2.0:1 R");
    expect(collapsed).toHaveTextContent("Max Loss ••••");
    expect(collapsed).not.toHaveTextContent("-$250");

    // Toggle Show $ back while collapsed -> reveals -$250 immediately
    fireEvent.click(screen.getByTestId("planner-privacy-toggle-btn"));
    expect(collapsed).toHaveTextContent("Max Loss -$250");
  });

  it("wires planner-privacy-toggle-btn into Copy Ticket clipboard output, emitting [Hidden] while masked and full dollar figures when unmasked", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderPlanner();

    // Enable Est. Fees AND Hide $ privacy mask
    fireEvent.click(screen.getByTestId("planner-fee-toggle"));
    fireEvent.click(screen.getByTestId("planner-privacy-toggle-btn"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const maskedTicket = writeText.mock.calls[0][0] as string;
    expect(maskedTicket).toContain("| Entry Price | $200.00 (Spot) |");
    expect(maskedTicket).toContain("| Hard Stop | $190.00 (-5.0% · Technical support) |");
    expect(maskedTicket).toContain("| Target 1 | $220.00 (+10.0% · 2.0:1 R:R) |");
    expect(maskedTicket).toContain("| Position Size | 25 shares |");
    expect(maskedTicket).toContain(
      "| Position Notional | [Hidden] (20.0% of [Hidden]) |",
    );
    expect(maskedTicket).toContain(
      "| Max Risk | [Hidden] (1.0% of account · 1.0% cap) |",
    );
    expect(maskedTicket).toContain(
      "| Scale-Out Ladder | 1R: $210.00 ([Hidden]) · 2R: $220.00 ([Hidden]) · 3R: $230.00 ([Hidden]) |",
    );
    expect(maskedTicket).toContain(
      "| Overnight Gap Stress | -3% Gap: [Hidden] (-1.6%) · -5% Gap: [Hidden] (-1.9%) |",
    );
    expect(maskedTicket).toContain("- Est. Fees (Futu / Moomoo): [Hidden]");
    expect(maskedTicket).toContain("| Net Max Loss: [Hidden]");
    expect(maskedTicket).not.toContain("$25,000");
    expect(maskedTicket).not.toContain("$5,000");
    expect(maskedTicket).not.toContain("-$250");
    expect(maskedTicket).not.toContain("+$250");
    expect(maskedTicket).not.toContain("$392.50");

    // Toggle Hide $ OFF and copy again -> full dollar figures restored
    fireEvent.click(screen.getByTestId("planner-privacy-toggle-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(2);
    const unmaskedTicket = writeText.mock.calls[1][0] as string;
    expect(unmaskedTicket).not.toContain("[Hidden]");
    expect(unmaskedTicket).toContain("| Position Notional | $5,000 (20.0% of $25,000) |");
    expect(unmaskedTicket).toContain("| Max Risk | -$250 (1.0% of account · 1.0% cap) |");
  });
});

// ── TickerBoard HKEX Decision Desk Context, Bilingual Name & Inline Refresh ──

describe("TickerBoard HKEX decision desk context, bilingual name & inline refresh", () => {
  const CORE_AGENTS: AgentSummary[] = [
    {
      id: 1,
      name: "Supply Chain Analyst",
      description: "Supply chain lens",
      is_builtin: true,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    },
    {
      id: 2,
      name: "Momentum Analyst",
      description: "Momentum lens",
      is_builtin: true,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    },
  ];

  const STALE_TENCENT_CARD: SignalCard = {
    id: 501,
    ticker: "0700.HK",
    run_id: "run-501",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "WeChat AI ad load and gaming pipeline sustain earnings momentum.",
    key_catalyst: "Mini-shop commerce take rate climbs across Q2.",
    key_risk: "Regulatory shifts in domestic gaming approvals.",
    confidence: 0.88,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "8/10",
    supply_chain_impact: [],
    sources: [
      {
        url: "https://www1.hkexnews.hk/doc.pdf",
        title: "Tencent Q1 Filing",
        domain: "hkexnews.hk",
      },
    ],
    numerical_claims: [{ claim: "Ad revenue +20% YoY", verified: true, source: "HKEX" }],
    sector_context: "HK Tech",
    created_at: "2025-01-01T00:00:00Z", // Stale (>72h old)
    status: "active",
  };

  function renderBoard(ui: React.ReactElement) {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>{ui}</OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );
  }

  it("renders HKEX bilingual name, HKEX quick-pick chips & helper copy for 0700.HK, and triggers board run via inline Refresh CTA", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "hk@desk.io",
      username: "HKCommuter",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [STALE_TENCENT_CARD],
      total: 1,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(STALE_TENCENT_CARD);
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      sectors: [],
    });
    vi.mocked(api.triggerBoardRun).mockResolvedValue({
      ticker: "0700.HK",
      sector_id: "hk_internet",
      dry_run: false,
      runs: [
        {
          run_id: "hk-refresh-1",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "pending",
        },
      ],
    });
    vi.mocked(api.fetchRun).mockResolvedValue({
      run_id: "hk-refresh-1",
      ticker: "0700.HK",
      sector_id: "hk_internet",
      status: "pending",
      current_node: null,
      error: null,
      created_at: "2026-06-12T09:00:00Z",
      started_at: null,
      finished_at: null,
      signal_card_id: null,
      node_executions: [],
    });

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderBoard(<TickerBoard initialTicker="0700.HK" />);

    // Bilingual name appears beside 0700.HK in DecisionHero
    const bilingual = await screen.findByTestId("decision-hero-bilingual-name");
    expect(bilingual).toHaveTextContent("Tencent 騰訊");

    // Effective market switches quick-start chips and search helper copy to HKEX even if default context is US
    expect(screen.getByRole("button", { name: "9988.HK" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "0005.HK" })).toBeInTheDocument();
    expect(
      screen.getByText(/Search any HKEX or US ticker above/i),
    ).toBeInTheDocument();

    // Stale/locked callout renders inline Refresh CTA wired to triggerBoardRun
    const inlineRefresh = screen.getByTestId("decision-hero-inline-refresh");
    expect(inlineRefresh).toHaveTextContent("Refresh 0700.HK Now →");
    expect(inlineRefresh).not.toBeDisabled();

    fireEvent.click(inlineRefresh);

    await waitFor(() => {
      expect(api.triggerBoardRun).toHaveBeenCalledWith({ ticker: "0700.HK" });
    });
  });

  it("renders Retrieval Engine (Hybrid BM25 + PageIndex) for non-admin users instead of a bare dash, and preserves live Vector store counts for admins", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [STALE_TENCENT_CARD],
      total: 1,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(STALE_TENCENT_CARD);
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      sectors: [],
    });

    // Non-admin user: no vectorDbStats query -> crisp Retrieval Engine card, zero bare "—"
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 2,
      email: "reader@desk.io",
      username: "DeskReader",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderBoard(<TickerBoard initialTicker="0700.HK" />);

    const retrievalCard = await screen.findByTestId("ticker-retrieval-engine-card");
    expect(retrievalCard).toHaveTextContent("Retrieval Engine");
    expect(retrievalCard).toHaveTextContent("Hybrid BM25 + PageIndex");
    expect(retrievalCard).toHaveTextContent("Grounded filings & live news");
    expect(retrievalCard).not.toHaveTextContent("—");
    expect(api.fetchVectorDbStats).not.toHaveBeenCalled();

    // Admin user with real vectorDbStats: preserves live indexed count in Vector store
    cleanup();
    vi.clearAllMocks();
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [STALE_TENCENT_CARD],
      total: 1,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(STALE_TENCENT_CARD);
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      sectors: [],
    });
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "admin@desk.io",
      username: "DeskAdmin",
      saved_sectors: [],
      preferences: {},
      role: "admin",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });
    vi.mocked(api.fetchModelCatalog).mockResolvedValue({
      provider: "openai",
      default: "gpt-5",
      options: [],
    });
    vi.mocked(api.fetchVectorDbStats).mockResolvedValue({
      total_docs: 3480,
      news_articles: 1240,
      collections: [],
    });

    renderBoard(<TickerBoard initialTicker="0700.HK" />);

    expect(await screen.findByText("1,240")).toBeInTheDocument();
    expect(screen.getByText(/news articles indexed/i)).toHaveTextContent(
      "news articles indexed · 3,480 total docs",
    );
    expect(
      screen.queryByTestId("ticker-retrieval-engine-card"),
    ).not.toBeInTheDocument();
  });

  it("prefers the newest card's live snapshot (HK$341.00) over an older seeded card (HK$388.40) across Market & news snapshot, PriceLevelRuler, and TradeDisciplinePlanner", async () => {
    const api = await import("@/lib/api");

    const THREE_AGENTS: AgentSummary[] = [
      ...CORE_AGENTS,
      {
        id: 3,
        name: "Value Analyst",
        description: "Value lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ];

    // Older seeded card (#13): higher conviction (5/5) AND more populated fields in
    // price_snapshot / technical_snapshot, representing a stale HK$388.40 run.
    const OLDER_SEEDED_HK: SignalCard = {
      ...STALE_TENCENT_CARD,
      id: 13,
      agent_id: 1,
      conviction: 5,
      confidence: 0.92,
      created_at: "2026-06-10T10:00:00Z",
      price_snapshot: [
        {
          ticker: "0700.HK",
          price: 388.4,
          currency: "HKD",
          change_1d_pct: 1.45,
          change_1w_pct: 3.1,
          volume: 18_500_000,
          market_cap: 3_600_000_000_000,
          pe_ratio: 17.8,
        },
      ],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 388.4,
          trend: "bullish",
          rsi_14: 62,
          macd_signal: "bullish",
          sma_20: 382.0,
          sma_50: 374.2,
          support_level: 374.2,
          resistance_level: 405.0,
        },
      ],
    };

    // Newer live run card (#30): carries today's fresh Yahoo Finance price HK$341.00
    // with richer same-run fields (change_1w_pct, market_cap) than sibling #31.
    const NEWER_LIVE_HK_LIST: SignalCard = {
      ...STALE_TENCENT_CARD,
      id: 30,
      agent_id: 2,
      conviction: 4,
      confidence: 0.86,
      created_at: "2026-06-15T10:00:00Z",
      price_snapshot: [
        {
          ticker: "0700.HK",
          price: 341.0,
          currency: "HKD",
          change_1d_pct: -0.65,
          change_1w_pct: 1.85,
          market_cap: 3_150_000_000_000,
        },
      ],
      technical_snapshot: undefined,
    };

    // Sibling card (#31) from the SAME live run (30s later, same HK$341.00 price)
    // with sparser price_snapshot so same-run tie-breaking prefers #30's richer row.
    const NEWER_LIVE_HK_SIBLING_SPARSE: SignalCard = {
      ...STALE_TENCENT_CARD,
      id: 31,
      agent_id: 3,
      conviction: 4,
      confidence: 0.84,
      created_at: "2026-06-15T10:00:30Z",
      price_snapshot: [
        {
          ticker: "0700.HK",
          price: 341.0,
          currency: "HKD",
        },
      ],
      technical_snapshot: undefined,
    };

    const NEWER_LIVE_HK_DETAIL: SignalCard = {
      ...NEWER_LIVE_HK_SIBLING_SPARSE,
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 341.0,
          trend: "neutral",
          rsi_14: 44,
          macd_signal: "neutral",
          sma_50: 336.0,
          support_level: 334.4,
          resistance_level: 359.2,
        },
      ],
    };

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "hk@desk.io",
      username: "HKCommuter",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(THREE_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [OLDER_SEEDED_HK, NEWER_LIVE_HK_LIST, NEWER_LIVE_HK_SIBLING_SPARSE],
      total: 3,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
      if (id === 31 || id === 30) return { ...NEWER_LIVE_HK_DETAIL, id };
      return OLDER_SEEDED_HK;
    });
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      sectors: [],
    });

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderBoard(<TickerBoard initialTicker="0700.HK" />);

    // Hydrates the newest live-run card (#31) rather than older seeded card #13
    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(31);
    });

    // 1. PriceLevelRuler (visible immediately above tabs) stays coherent on HK$341.00 / HK$334.40 / HK$359.20
    await waitFor(() => {
      const ruler = document.getElementById("price-level-ruler");
      expect(ruler).not.toBeNull();
      expect(ruler).toHaveTextContent("HK$341.00");
      expect(ruler).toHaveTextContent("HK$334.40");
      expect(ruler).toHaveTextContent("HK$359.20");
      expect(ruler).not.toHaveTextContent("HK$388.40");
    });

    // 2. Market & news snapshot (inside Full Dossier tab) displays HK$341.00, keeps same-run richer fields
    //    (+1.85% 1w, mkt cap) from sibling #30, and technicals HK$336.00 (50-day SMA) / RSI 44 (never stale HK$388.40)
    fireEvent.click(await screen.findByTestId("desk-tab-dossier"));
    const snapshotPanel = await screen.findByTestId("market-news-snapshot");
    await waitFor(() => {
      expect(snapshotPanel).toHaveTextContent("HK$341.00");
      expect(snapshotPanel).toHaveTextContent("HK$336.00");
    });
    expect(snapshotPanel).toHaveTextContent("+1.85%");
    expect(snapshotPanel).toHaveTextContent("HK$3.2T mkt cap");
    expect(snapshotPanel).toHaveTextContent("44");
    expect(snapshotPanel).not.toHaveTextContent("HK$388.40");
    expect(snapshotPanel).not.toHaveTextContent("HK$374.20");

    // 3. TradeDisciplinePlanner (inside Trade Plan & Factors tab) stays coherent on HK$341.00
    fireEvent.click(screen.getByTestId("desk-tab-plan"));
    const planner = await screen.findByTestId("trade-discipline-planner");
    expect(within(planner).getByTestId("order-leg-entry")).toHaveTextContent("HK$341.00");
    expect(planner).not.toHaveTextContent("HK$388.40");
  });
});
