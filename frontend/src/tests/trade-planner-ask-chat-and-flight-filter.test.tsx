/**
 * Unit & component tests for Cycle 191 Track 191C (212th Vitest Suite):
 * 1-Click Privacy-Safe `Ask Chat on Plan` and Conditional Pre-Trade Flight Check
 * `Cautions Only (N)` Filter inside `TradeDisciplinePlanner`.
 *
 * Covers:
 * - Pure `filterFlightCheckItems` helper (non-mutating copy vs flagged-only filter)
 * - Pure `buildTradePlanAskChatPrompt` helper (levels, stance, direction, risk cap %,
 *   optional -5% overnight gap equity impact %, active flight cautions / all clear,
 *   defensive stripping of personal balances and newlines, zero balance/share/P&L leaks)
 * - Conditional `planner-flight-cautions-btn` toggle in `planner-flight-check`
 *   (hidden on all-pass or all-flagged, visible on mixed checks, solid brushed-gold
 *   active styling, chip filtering, ticker-switch auto-reset, recovery auto-clear)
 * - `planner-ask-chat-btn` in the action footer dispatching `openEvidenceChat` with
 *   privacy-safe prompt + `playDeskSound("tick")`, syncing live anchor/risk/caution edits
 * - Static craft guard confirming zero forbidden glass/blur tokens and required exports
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildTradePlanAskChatPrompt,
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  computeSingleTradeGapStress,
  computeTradePlan,
  evaluatePreTradeFlightCheck,
  filterFlightCheckItems,
  TradeDisciplinePlanner,
  type FlightCheckItem,
  type TradeDisciplinePlannerProps,
  type TradeGuardrailCheck,
} from "@/components/TradeDisciplinePlanner";
import * as api from "@/lib/api";
import * as chatEvents from "@/lib/chat-events";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

type AskChatEventDetail = OpenEvidenceChatDetail & { prompt?: string };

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

function mockMixedCautionsApi(ticker: string) {
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-20T00:00:00Z",
    items: [
      {
        ticker,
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
}

function mockAllClearApi(ticker: string) {
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-20T00:00:00Z",
    items: [
      {
        ticker,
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
}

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
  vi.mocked(api.fetchMarketCatalysts).mockReset();
  vi.mocked(api.fetchMarketFx).mockReset();
  vi.mocked(api.fetchMarketRegime).mockReset();
  vi.restoreAllMocks();
});

// ── 1. Pure filterFlightCheckItems helper ────────────────────────────────────

describe("filterFlightCheckItems pure helper", () => {
  it("returns a non-mutated shallow copy of all flight checks in original order when cautionsOnly is false", () => {
    const checks: FlightCheckItem[] = [
      { id: "stop", status: "pass", label: "Stop set (-5.0%)" },
      { id: "rr", status: "caution", label: "Tight R:R 1.2:1" },
      { id: "earnings", status: "pass", label: "Earnings >14d" },
      { id: "regime", status: "caution", label: "Risk-Off · VIX 27.4" },
    ];
    const snapshot = checks.map((item) => ({ ...item }));

    const result = filterFlightCheckItems(checks, false);

    expect(result).toEqual(checks);
    expect(result).not.toBe(checks);
    expect(checks).toEqual(snapshot);
  });

  it("returns strictly status !== pass items (caution and neutral) in order without mutating input when cautionsOnly is true", () => {
    const checks: FlightCheckItem[] = [
      { id: "stop", status: "pass", label: "Stop set (-5.0%)" },
      { id: "rr", status: "neutral", label: "Target pending" },
      { id: "earnings", status: "caution", label: "Earnings in 4d" },
      { id: "regime", status: "pass", label: "Risk-On" },
      { id: "lot", status: "caution", label: "Below 1 HKEX lot" },
    ];
    const originalLength = checks.length;

    const result = filterFlightCheckItems(checks, true);

    expect(result.map((item) => item.id)).toEqual(["rr", "earnings", "lot"]);
    expect(result.every((item) => item.status !== "pass")).toBe(true);
    expect(checks).toHaveLength(originalLength);
  });

  it("supports GuardrailStatus checks (pass, caution, flag) and returns empty array when all items pass", () => {
    const guardrails: TradeGuardrailCheck[] = [
      {
        id: "evidence",
        label: "Evidence Backing",
        status: "pass",
        detail: "88%",
      },
      { id: "rr", label: "Reward-to-Risk", status: "flag", detail: "0.9:1" },
      {
        id: "rsi",
        label: "RSI Stretch Guard",
        status: "caution",
        detail: "RSI 74.5",
      },
    ];

    const flagged = filterFlightCheckItems(guardrails, true);
    expect(flagged.map((g) => g.id)).toEqual(["rr", "rsi"]);

    const allPass: FlightCheckItem[] = [
      { id: "stop", status: "pass", label: "Stop set (-5.0%)" },
      { id: "rr", status: "pass", label: "R:R 2.0:1" },
    ];
    expect(filterFlightCheckItems(allPass, true)).toEqual([]);
  });

  it("handles empty check arrays cleanly for both cautionsOnly false and true", () => {
    const empty: FlightCheckItem[] = [];
    const allCopy = filterFlightCheckItems(empty, false);
    const cautionsCopy = filterFlightCheckItems(empty, true);

    expect(allCopy).toEqual([]);
    expect(allCopy).not.toBe(empty);
    expect(cautionsCopy).toEqual([]);
    expect(cautionsCopy).not.toBe(empty);
  });
});

// ── 2. Pure buildTradePlanAskChatPrompt helper ───────────────────────────────

describe("buildTradePlanAskChatPrompt pure helper", () => {
  it("formats a US LONG Bullish plan with entry, stop, base target R:R, risk cap %, -5% gap equity impact %, and All flight checks clear", () => {
    const plan = computeTradePlan({
      ticker: "nvda",
      currencyPrefix: "$",
      spot: 150,
      sma20: 145,
      sma50: 138,
      support: 140,
      resistance: 174,
      rsi14: 55,
      consensusSignal: "BULLISH",
      evidenceScorePct: 86,
      accountSize: 50_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const flightCheck = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: plan.stopPct,
      rr: plan.rrBase,
      daysToEarnings: 45,
      regime: "risk_on",
      vixLevel: 15.2,
    });
    const gapStress = computeSingleTradeGapStress({
      entryPrice: plan.entryPrice,
      stopPrice: plan.stopPrice,
      shares: plan.shares,
      direction: "LONG",
      accountSize: plan.accountSize,
    });

    const prompt = buildTradePlanAskChatPrompt({
      ticker: "  nvda ",
      direction: "LONG",
      consensusSignal: "BULLISH",
      plan,
      flightCheck,
      gapStress,
    });

    expect(gapStress).not.toBeNull();
    expect(prompt).toContain("NVDA LONG plan (Bullish)");
    expect(prompt).toContain("Entry $150.00 (Spot)");
    expect(prompt).toContain("Stop $138.00 (-8.0%, 50d SMA floor)");
    expect(prompt).toContain("Base $174.00 · 2.0:1 R:R");
    expect(prompt).toContain("1.0% risk cap");
    expect(prompt).toContain(
      `Overnight -5% gap equity impact -${(gapStress?.pct5 ?? 0).toFixed(1)}%`,
    );
    expect(prompt).toContain("All flight checks clear");
    expect(prompt).toMatch(/stress-test/i);
    expect(prompt).toMatch(/stop placement/i);
    expect(prompt).toMatch(/thesis invalidation/i);
    expect(prompt).not.toMatch(/[\r\n]/);
  });

  it("includes active Pre-Trade Flight Check caution labels when present instead of All flight checks clear", () => {
    const plan = computeTradePlan({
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
    const flightCheck = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: plan.stopPct,
      rr: plan.rrBase,
      daysToEarnings: 4,
      regime: "risk_off",
      vixLevel: 27.4,
    });

    const prompt = buildTradePlanAskChatPrompt({
      ticker: "NVDA",
      direction: "LONG",
      consensusSignal: "BULLISH",
      plan,
      flightCheck,
      gapStress: null,
    });

    expect(prompt).toContain(
      "Flight cautions: Earnings in 4d, Risk-Off · VIX 27.4",
    );
    expect(prompt).not.toContain("All flight checks clear");
    expect(prompt).toMatch(/cautions before execution/i);
  });

  it("never leaks personal accountSize, positionCost, actualMaxLoss, shares, boardLots, or dollar P&L figures", () => {
    const usPlan = computeTradePlan({
      ticker: "AAPL",
      currencyPrefix: "$",
      spot: 200,
      sma20: 195,
      sma50: 192,
      support: 190,
      resistance: 220,
      rsi14: 52,
      consensusSignal: "BULLISH",
      evidenceScorePct: 85,
      accountSize: 75_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const usFlight = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: usPlan.stopPct,
      rr: usPlan.rrBase,
      daysToEarnings: 30,
      regime: "risk_on",
      vixLevel: 14.8,
    });
    const usGap = computeSingleTradeGapStress({
      entryPrice: usPlan.entryPrice,
      stopPrice: usPlan.stopPrice,
      shares: usPlan.shares,
      direction: "LONG",
      accountSize: usPlan.accountSize,
    });

    const usPrompt = buildTradePlanAskChatPrompt({
      ticker: "AAPL",
      direction: "LONG",
      consensusSignal: "BULLISH",
      plan: usPlan,
      flightCheck: usFlight,
      gapStress: usGap,
    });

    // Account $75,000 -> 75 shares, $15,000 notional, $750 max loss, +$1,500 base reward, $1,500 gap5 loss
    expect(usGap).not.toBeNull();
    expect(usPlan.shares).toBe(75);
    expect(usPlan.positionCost).toBe(15_000);
    expect(usPlan.actualMaxLoss).toBe(750);
    expect(usPrompt).not.toContain("75,000");
    expect(usPrompt).not.toContain("75000");
    expect(usPrompt).not.toContain("15,000");
    expect(usPrompt).not.toContain("15000");
    expect(usPrompt).not.toContain("750");
    expect(usPrompt).not.toContain("1,500");
    expect(usPrompt).not.toMatch(/\b75\s*(?:shares?|sh)\b/i);
    expect(usPrompt).not.toContain(`$${Math.round(usGap?.loss5 ?? 0)}`);

    // HKEX check: 0700.HK on HK$500,000 @ 2% risk -> 400 shares (4 lots), HK$208,000 notional
    const hkPlan = computeTradePlan({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 82,
      accountSize: 500_000,
      riskPct: 2,
      entryAnchor: "spot",
    });
    const hkFlight = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: hkPlan.stopPct,
      rr: hkPlan.rrBase,
      daysToEarnings: 40,
      regime: "neutral",
      vixLevel: 18,
      isBelowOneLot: hkPlan.isBelowOneLot,
    });
    const hkGap = computeSingleTradeGapStress({
      entryPrice: hkPlan.entryPrice,
      stopPrice: hkPlan.stopPrice,
      shares: hkPlan.shares,
      direction: "LONG",
      accountSize: hkPlan.accountSize,
    });

    const hkPrompt = buildTradePlanAskChatPrompt({
      ticker: "0700.HK",
      direction: "LONG",
      consensusSignal: "BULLISH",
      plan: hkPlan,
      flightCheck: hkFlight,
      gapStress: hkGap,
    });

    expect(hkPlan.boardLots).toBe(4);
    expect(hkPrompt).toContain("Entry HK$520.00 (Spot)");
    expect(hkPrompt).toContain("2.0% risk cap");
    expect(hkPrompt).not.toContain("500,000");
    expect(hkPrompt).not.toContain("208,000");
    expect(hkPrompt).not.toContain("10,000");
    expect(hkPrompt).not.toContain("20,000");
    expect(hkPrompt).not.toMatch(/\b400\s*(?:shares?|sh)\b/i);
    expect(hkPrompt).not.toMatch(/\b4\s*lots?\b/i);
  });

  it("supports SHORT direction (derived from BEARISH or explicit) and preserves Below 1 HKEX lot caution", () => {
    const shortPlan = computeTradePlan({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 48,
      consensusSignal: "BEARISH",
      evidenceScorePct: 79,
      accountSize: 100_000,
      riskPct: 1,
      entryAnchor: "sma20",
    });
    const flightCheck = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: shortPlan.stopPct,
      rr: shortPlan.rrBase,
      daysToEarnings: null,
      regime: "cautious",
      vixLevel: 21.5,
      isBelowOneLot: true,
    });

    const prompt = buildTradePlanAskChatPrompt({
      ticker: "0700.hk",
      consensusSignal: "BEARISH",
      plan: shortPlan,
      flightCheck,
      gapStress: null,
    });

    expect(prompt).toContain("0700.HK SHORT plan (Bearish)");
    expect(prompt).toContain("Entry HK$510.00 (20d SMA)");
    expect(prompt).toContain("Cautious · VIX 21.5");
    expect(prompt).toContain("Below 1 HKEX lot");
    expect(prompt).not.toContain("100,000");
  });

  it("omits overnight -5% gap equity impact cleanly when gapStress is null or undefined", () => {
    const plan = computeTradePlan({
      ticker: "MSFT",
      currencyPrefix: "$",
      spot: 400,
      sma20: 392,
      sma50: 380,
      support: 380,
      resistance: 440,
      rsi14: 50,
      consensusSignal: "NEUTRAL",
      evidenceScorePct: 76,
      accountSize: 25_000,
      riskPct: 0.5,
      entryAnchor: "spot",
    });
    const flightCheck = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: plan.stopPct,
      rr: plan.rrBase,
      daysToEarnings: null,
      regime: null,
      vixLevel: null,
    });

    const promptNull = buildTradePlanAskChatPrompt({
      ticker: "MSFT",
      direction: "LONG",
      consensusSignal: "NEUTRAL",
      plan,
      flightCheck,
      gapStress: null,
    });
    const promptUndef = buildTradePlanAskChatPrompt({
      ticker: "MSFT",
      direction: "LONG",
      consensusSignal: "NEUTRAL",
      plan,
      flightCheck,
    });

    expect(promptNull).toContain("0.5% risk cap");
    expect(promptNull).not.toMatch(/overnight -5% gap/i);
    expect(promptUndef).toBe(promptNull);
  });

  it("handles invalid entry (entry <= stop) cleanly with Entry ≤ Stop and omits 0.0:1 R:R", () => {
    const invalidPlan = computeTradePlan({
      ticker: "AMD",
      currencyPrefix: "$",
      spot: 120,
      sma20: 125,
      sma50: 130,
      support: 128,
      resistance: 145,
      rsi14: 44,
      consensusSignal: "MIXED",
      evidenceScorePct: 68,
      accountSize: 25_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const flightCheck = evaluatePreTradeFlightCheck({
      hasValidStop: false,
      stopDistancePct: null,
      rr: null,
      daysToEarnings: null,
      regime: null,
      vixLevel: null,
    });

    const prompt = buildTradePlanAskChatPrompt({
      ticker: "AMD",
      direction: "LONG",
      consensusSignal: "MIXED",
      plan: invalidPlan,
      flightCheck,
      gapStress: null,
    });

    expect(invalidPlan.isEntryInvalid).toBe(true);
    expect(prompt).toContain("AMD LONG plan (Mixed)");
    expect(prompt).toContain("Entry ≤ Stop");
    expect(prompt).not.toContain("0.0:1 R:R");
    expect(prompt).toContain("Flight cautions: Set hard stop, Target pending");
  });

  it("defensively strips accidental personal balance figures, share/lot counts, and newlines from labels", () => {
    const basePlan = computeTradePlan({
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
    const pollutedPlan = {
      ...basePlan,
      anchorLabel: "Spot\n$25,000 acct · 25 shares",
      stopBasisLabel: "50d SMA\r\nHK$250,000 · 3 lots",
    };
    const pollutedFlight = {
      checks: [
        { id: "stop" as const, status: "pass" as const, label: "Stop set (-5.0%)" },
        {
          id: "earnings" as const,
          status: "caution" as const,
          label: "Earnings in 3d\n(-$1,250 · USD 50,000 · 100 sh)",
        },
      ],
      passedCount: 1,
      totalCount: 2,
      cautionCount: 1,
      verdict: "caution" as const,
    };

    const prompt = buildTradePlanAskChatPrompt({
      ticker: " nvda \n ",
      direction: "LONG",
      consensusSignal: "BULLISH",
      plan: pollutedPlan,
      flightCheck: pollutedFlight,
      gapStress: null,
    });

    expect(prompt).not.toMatch(/[\r\n]/);
    expect(prompt).not.toContain("$25,000");
    expect(prompt).not.toContain("25 shares");
    expect(prompt).not.toContain("HK$250,000");
    expect(prompt).not.toContain("3 lots");
    expect(prompt).not.toContain("1,250");
    expect(prompt).not.toContain("50,000");
    expect(prompt).not.toContain("100 sh");
    expect(prompt).toContain("NVDA LONG plan (Bullish)");
    expect(prompt).toContain("Earnings in 3d");
  });
});

// ── 3. Conditional Pre-Trade Flight Check Cautions Only (N) Toggle ───────────

describe("TradeDisciplinePlanner Pre-Trade Flight Check Cautions Only filter", () => {
  it("hides planner-flight-cautions-btn when all flight checks pass (4/4 Clear) and when zero checks pass (invalid entry)", async () => {
    mockAllClearApi("NVDA");
    const clearView = renderPlanner();

    await waitFor(() => {
      expect(
        screen.getByTestId("planner-flight-check-verdict"),
      ).toHaveTextContent("Flight Check: 4/4 Clear");
    });
    expect(
      screen.queryByTestId("planner-flight-cautions-btn"),
    ).not.toBeInTheDocument();
    clearView.unmount();

    // All non-pass (passedCount === 0): spot=120 <= stop=128 with no passing catalyst/regime
    clearPlannerCatalystCache();
    clearPlannerRegimeCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [],
    });
    vi.mocked(api.fetchMarketRegime).mockRejectedValue(new Error("offline"));

    renderPlanner({
      ticker: "AMD",
      spot: 120,
      sma20: 125,
      sma50: 130,
      support: 128,
      resistance: 145,
    });

    expect(
      screen.getByTestId("planner-flight-check-verdict"),
    ).toHaveTextContent("Flight Check: 0/2 · 1 Caution");
    expect(
      screen.queryByTestId("planner-flight-cautions-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders Cautions Only (2) on mixed checks, filters strictly to flagged chips with brushed-gold active style, and fires tick sound", async () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    mockMixedCautionsApi("NVDA");
    renderPlanner();

    const strip = screen.getByTestId("planner-flight-check");
    await waitFor(() => {
      expect(
        within(strip).getByTestId("planner-flight-check-verdict"),
      ).toHaveTextContent("Flight Check: 2/4 · 2 Caution");
    });

    const toggleBtn = within(strip).getByTestId("planner-flight-cautions-btn");
    expect(toggleBtn).toHaveTextContent("Cautions Only (2)");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveAttribute("data-active", "false");
    expect(toggleBtn.className).toContain("al-print-hide");
    expect(toggleBtn.className).toContain("print:hidden");

    // All 4 chips visible initially
    expect(within(strip).getByTestId("planner-flight-check-stop")).toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-rr")).toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-earnings")).toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-regime")).toBeInTheDocument();

    fireEvent.click(toggleBtn);

    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(toggleBtn).toHaveAttribute("data-active", "true");
    expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("bg-[#fef9eb]");
    expect(toggleBtn.className).toContain("text-[#7c5a00]");
    expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
    expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Passing chips hidden; caution chips remain visible
    expect(within(strip).queryByTestId("planner-flight-check-stop")).not.toBeInTheDocument();
    expect(within(strip).queryByTestId("planner-flight-check-rr")).not.toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-earnings")).toHaveTextContent(
      "Earnings in 4d",
    );
    expect(within(strip).getByTestId("planner-flight-check-regime")).toHaveTextContent(
      "Risk-Off · VIX 27.4",
    );
  });

  it("restores all flight check chips on second click and plays tick sound", async () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    mockMixedCautionsApi("NVDA");
    renderPlanner();

    const strip = screen.getByTestId("planner-flight-check");
    const toggleBtn = await within(strip).findByTestId(
      "planner-flight-cautions-btn",
    );

    fireEvent.click(toggleBtn);
    expect(within(strip).queryByTestId("planner-flight-check-stop")).not.toBeInTheDocument();

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveAttribute("data-active", "false");
    expect(within(strip).getByTestId("planner-flight-check-stop")).toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-rr")).toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-earnings")).toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-regime")).toBeInTheDocument();
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith("tick");
  });

  it("resets Cautions Only filter automatically when switching ticker prop", async () => {
    mockMixedCautionsApi("NVDA");
    const { rerender } = renderPlanner({ ticker: "NVDA" });

    const strip = screen.getByTestId("planner-flight-check");
    const toggleBtn = await within(strip).findByTestId(
      "planner-flight-cautions-btn",
    );

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(within(strip).queryByTestId("planner-flight-check-stop")).not.toBeInTheDocument();

    // Switch ticker to 0700.HK (also mixed checks via Risk-Off regime cached)
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [],
    });
    rerender(
      <TradeDisciplinePlanner
        ticker="0700.HK"
        currencyPrefix="HK$"
        spot={520}
        sma20={510}
        sma50={495}
        support={495}
        resistance={570}
        rsi14={55}
        consensusSignal="BULLISH"
        evidenceScorePct={85}
      />,
    );

    const nextToggleBtn = await within(strip).findByTestId(
      "planner-flight-cautions-btn",
    );
    expect(nextToggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(nextToggleBtn).toHaveAttribute("data-active", "false");
    expect(within(strip).getByTestId("planner-flight-check-stop")).toBeInTheDocument();
  });

  it("exits Cautions Only and hides toggle automatically when resolving the sole HKEX below-1-lot caution", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [],
    });
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-20T12:00:00Z",
      regime: "risk_on",
      regime_label: "Risk-On",
      regime_note: "Calm tape.",
      vix_level: 16.0,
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

    const strip = screen.getByTestId("planner-flight-check");
    const toggleBtn = await within(strip).findByTestId(
      "planner-flight-cautions-btn",
    );
    expect(toggleBtn).toHaveTextContent("Cautions Only (1)");

    // Filter down to only the Below 1 HKEX lot caution
    fireEvent.click(toggleBtn);
    expect(within(strip).queryByTestId("planner-flight-check-stop")).not.toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-lot")).toHaveTextContent(
      "Below 1 HKEX lot",
    );

    // Fix via 1-click HKEX recovery chip (Switch to HK$250k -> 1 lot) -> all checks now pass
    fireEvent.click(screen.getByTestId("hkex-recover-capital"));

    expect(
      within(strip).queryByTestId("planner-flight-cautions-btn"),
    ).not.toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-verdict")).toHaveTextContent(
      "Flight Check: 3/3 Clear",
    );
    expect(within(strip).getByTestId("planner-flight-check-stop")).toBeInTheDocument();
    expect(within(strip).getByTestId("planner-flight-check-rr")).toBeInTheDocument();
  });
});

// ── 4. 1-Click Privacy-Safe Ask Chat on Plan Button ──────────────────────────

describe("TradeDisciplinePlanner Ask Chat on Plan button", () => {
  it("renders planner-ask-chat-btn in the action footer alongside all existing footer buttons", () => {
    renderPlanner();

    const askBtn = screen.getByTestId("planner-ask-chat-btn");
    expect(askBtn).toBeInTheDocument();
    expect(askBtn).toHaveTextContent("Ask Chat on Plan");
    expect(askBtn.className).toContain("al-print-hide");
    expect(askBtn.className).toContain("print:hidden");

    // All existing footer action controls remain untouched
    expect(screen.getByTestId("planner-log-journal-btn")).toBeInTheDocument();
    expect(screen.getByTestId("trade-planner-arm-alerts-btn")).toBeInTheDocument();
    expect(screen.getByTestId("planner-save-note-btn")).toBeInTheDocument();
    expect(screen.getByTestId("planner-copy-ticket-btn")).toBeInTheDocument();
    expect(screen.getByTestId("planner-share-card-btn")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /copy broker order plan/i }),
    ).toBeInTheDocument();
  });

  it("dispatches openEvidenceChat with normalized ticker and privacy-safe prompt and fires tick sound", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const openSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const received: AskChatEventDetail[] = [];
    const onOpenChat = (event: Event) => {
      received.push((event as CustomEvent<AskChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);

    try {
      renderPlanner({ ticker: " nvda " });

      fireEvent.click(screen.getByTestId("planner-ask-chat-btn"));

      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(playSpy).toHaveBeenCalledWith("tick");
      expect(received).toHaveLength(1);
      expect(received[0].ticker).toBe("NVDA");
      expect(typeof received[0].prompt).toBe("string");

      const prompt = received[0].prompt ?? "";
      expect(prompt).toContain("NVDA LONG plan (Bullish)");
      expect(prompt).toContain("Entry $200.00 (Spot)");
      expect(prompt).toContain("Stop $190.00 (-5.0%, Technical support)");
      expect(prompt).toContain("Base $220.00 · 2.0:1 R:R");
      expect(prompt).toContain("1.0% risk cap");
      expect(prompt).toContain("Overnight -5% gap equity impact -1.9%");
      expect(prompt).toContain("All flight checks clear");

      // Zero personal accountSize ($25,000), positionCost ($5,000), actualMaxLoss ($250), shares (25), or reward ($500)
      expect(prompt).not.toContain("25,000");
      expect(prompt).not.toContain("$5,000");
      expect(prompt).not.toContain("$250");
      expect(prompt).not.toContain("$500");
      expect(prompt).not.toMatch(/\b25\s*shares?\b/i);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);
    }
  });

  it("reflects live anchor, risk %, flight cautions, and Hide $ privacy mode cleanly for US and HKEX tickers", async () => {
    mockMixedCautionsApi("NVDA");
    const received: AskChatEventDetail[] = [];
    const onOpenChat = (event: Event) => {
      received.push((event as CustomEvent<AskChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);

    try {
      const usView = renderPlanner();

      await waitFor(() => {
        expect(
          screen.getByTestId("planner-flight-check-verdict"),
        ).toHaveTextContent("Flight Check: 2/4 · 2 Caution");
      });

      // Switch to 20d SMA entry anchor, 0.5% risk cap, and Hide $ privacy mode ON
      fireEvent.click(screen.getByRole("button", { name: /20d sma/i }));
      const riskGroup = screen.getByRole("group", {
        name: /max risk per trade/i,
      });
      fireEvent.click(
        within(riskGroup).getByRole("button", { name: /0\.5%.*conservative/i }),
      );
      fireEvent.click(screen.getByTestId("planner-privacy-toggle-btn"));

      fireEvent.click(screen.getByTestId("planner-ask-chat-btn"));

      expect(received).toHaveLength(1);
      const usPrompt = received[0].prompt ?? "";
      expect(usPrompt).toContain("Entry $195.00 (20d SMA)");
      expect(usPrompt).toContain("0.5% risk cap");
      expect(usPrompt).toContain("Earnings in 4d");
      expect(usPrompt).toContain("Risk-Off · VIX 27.4");
      expect(usPrompt).not.toContain("25,000");
      expect(usPrompt).not.toContain("••••");
      usView.unmount();

      // HKEX 0700.HK check
      clearPlannerCatalystCache();
      vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
        as_of: "2026-12-20T00:00:00Z",
        items: [],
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

      fireEvent.click(screen.getByTestId("planner-ask-chat-btn"));
      expect(received).toHaveLength(2);
      expect(received[1].ticker).toBe("0700.HK");
      const hkPrompt = received[1].prompt ?? "";
      expect(hkPrompt).toContain("0700.HK LONG plan (Bullish)");
      expect(hkPrompt).toContain("Entry HK$520.00 (Spot)");
      expect(hkPrompt).not.toContain("250,000");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);
    }
  });

  it("static craft guard: confirms required exports/testids and zero forbidden glass/blur tokens in TradeDisciplinePlanner.tsx", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/TradeDisciplinePlanner.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");

    expect(source).not.toContain(forbiddenGlassToken);
    expect(source).not.toContain(forbiddenBlurToken);
    expect(source).toContain("export interface TradePlanAskChatPromptInput");
    expect(source).toContain("export function filterFlightCheckItems<");
    expect(source).toContain("export function buildTradePlanAskChatPrompt(");
    expect(source).toContain('data-testid="planner-flight-cautions-btn"');
    expect(source).toContain('data-testid="planner-ask-chat-btn"');
  });
});
