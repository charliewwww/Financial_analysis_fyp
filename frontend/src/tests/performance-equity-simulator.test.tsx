/**
 * Unit & integration tests for Track 91B:
 * Interactive Paper-Equity Track Record Simulator (`PerformanceEquitySimulator.tsx`)
 * mounted cleanly on `/performance` (`frontend/src/app/performance/page.tsx`).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildPaperEquityReportMarkdown,
  buildSimulatedCallLedger,
  computePaperEquityRiskMetrics,
  computePaperEquitySimulation,
  filterCallsForSubset,
  PerformanceEquitySimulator,
  type SimulatedCallLedgerRow,
} from "@/components/PerformanceEquitySimulator";
import type { PerformanceCall, PerformanceReport } from "@/lib/api";
import { computeTradeFeeEstimate } from "@/lib/broker-fees";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";

vi.mock("next/navigation", () => ({
  usePathname: () => "/performance",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchPerformance: vi.fn(),
    resolveOutcomes: vi.fn(),
  };
});

function makeCall(overrides: Partial<PerformanceCall> = {}): PerformanceCall {
  return {
    id: 1,
    source: "analyst",
    ticker: "NVDA",
    agent_name: "Supply Chain Analyst",
    direction: "BULLISH",
    conviction: 4,
    change_pct: 5.0,
    excess_return_pct: 3.0,
    correct: true,
    created_at: "2026-12-05",
    signal_card_id: 501,
    market: "us",
    ...overrides,
  };
}

function makePerformanceReport(
  calls: PerformanceCall[],
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: calls.length,
      scored: calls.filter((c) => c.change_pct != null).length,
      pending: calls.filter((c) => c.change_pct == null).length,
      correct: calls.filter((c) => c.correct === true).length,
      directional_scored: calls.filter((c) => c.change_pct != null).length,
      directional_correct: calls.filter((c) => c.correct === true).length,
    },
    hit_rate: 0.75,
    directional_hit_rate: 0.75,
    wilson_low: 0.35,
    wilson_high: 0.95,
    p_value_vs_coin: 0.25,
    significant: false,
    avg_followed_return_pct: 3.5,
    median_followed_return_pct: 3.5,
    avg_excess_followed_pct: 2.0,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 1.2,
    },
    brier_score: 0.18,
    information_coefficient: 0.3,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [{ key: "us", n: calls.length, correct: 3, hit_rate: 0.75 }],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-12", equity: 1.08 },
    ],
    max_drawdown_pct: 1.5,
    sharpe: 1.6,
    turnover: calls.length,
    cost_per_correct_usd: 0.01,
    estimated_cost_usd: 0.04,
    alerts: [],
    latest: {},
    calls,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  vi.restoreAllMocks();
});

// ── 1. Pure Simulator Engine Math ────────────────────────────────────────────

describe("computePaperEquitySimulation", () => {
  it("handles BULLISH and BEARISH directional polarity, chronological ordering, peak-to-trough max drawdown, and skips pending/HOLD/NO_EDGE calls", () => {
    // Passed out-of-order intentionally to verify chronological ascending sort
    const calls: PerformanceCall[] = [
      // Chronologically #3 (2026-12-10): BEARISH call where stock dropped -8% -> +8% strategy gain (WIN); bench = -8 - (-6) = -2%
      makeCall({
        id: 3,
        ticker: "TSLA",
        direction: "BEARISH",
        change_pct: -8.0,
        excess_return_pct: -6.0,
        correct: true,
        created_at: "2026-12-10",
      }),
      // Excluded: pending call with null change_pct
      makeCall({
        id: 99,
        ticker: "AAPL",
        direction: "BULLISH",
        change_pct: null,
        excess_return_pct: null,
        correct: null,
        created_at: "2026-12-11",
      }),
      // Excluded: non-directional HOLD call
      makeCall({
        id: 98,
        ticker: "MSFT",
        direction: "HOLD",
        change_pct: 1.2,
        excess_return_pct: 0.2,
        correct: true,
        created_at: "2026-12-06",
      }),
      // Excluded: abstention NO_EDGE
      makeCall({
        id: 97,
        ticker: "AMD",
        direction: "NO_EDGE",
        change_pct: -3.0,
        excess_return_pct: -4.0,
        correct: null,
        created_at: "2026-12-07",
      }),
      // Chronologically #1 (2026-12-01): BULLISH +10% -> +10% gain (WIN); bench = 10 - 7 = +3%
      makeCall({
        id: 1,
        ticker: "NVDA",
        direction: "BULLISH",
        change_pct: 10.0,
        excess_return_pct: 7.0,
        correct: true,
        created_at: "2026-12-01",
      }),
      // Chronologically #2 (2026-12-05): BEARISH call where stock rose +5% -> -5% strategy loss (LOSS); bench = 5 - 4 = +1%
      makeCall({
        id: 2,
        ticker: "META",
        direction: "BEARISH",
        change_pct: 5.0,
        excess_return_pct: 4.0,
        correct: false,
        created_at: "2026-12-05",
      }),
    ];

    const res = computePaperEquitySimulation({
      calls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
    });

    // Step 1: 10,000 + 2,000 * 0.10 = 10,200 (peak 10,200)
    // Step 2: 10,200 + 2,040 * (-0.05) = 10,098 (dd = 102 / 10,200 = 1.00%)
    // Step 3: 10,098 + 2,019.6 * 0.08 = 10,259.568 -> 10,259.57
    expect(res.eligibleCount).toBe(3);
    expect(res.winsCount).toBe(2);
    expect(res.lossesCount).toBe(1);
    expect(res.startingCapital).toBe(10_000);
    expect(res.endingEquity).toBeCloseTo(10_259.57, 2);
    expect(res.netPnl).toBeCloseTo(259.57, 2);
    expect(res.netReturnPct).toBeCloseTo(2.6, 2);
    expect(res.maxDrawdownPct).toBeCloseTo(1.0, 2);
    expect(res.totalEstFees).toBe(0);

    // Parallel benchmark (20% slice):
    // Step 1 (+3%): 10,000 + 2,000 * 0.03 = 10,060
    // Step 2 (+1%): 10,060 + 2,012 * 0.01 = 10,080.12
    // Step 3 (-2%): 10,080.12 + 2,016.024 * (-0.02) = 10,039.80
    expect(res.benchmarkEndingEquity).toBeCloseTo(10_039.8, 2);
    expect(res.benchmarkReturnPct).toBeCloseTo(0.4, 2);
    expect(res.alphaReturnPct).toBeCloseTo(2.2, 2);
    expect(res.alphaPnl).toBeCloseTo(219.77, 2);
  });

  it("compounds accurately across 10%, 20%, and 33% position slices and returns null benchmark metrics when excess/benchmark data is absent", () => {
    const calls: PerformanceCall[] = [
      makeCall({
        id: 1,
        direction: "BUY",
        change_pct: 10.0,
        excess_return_pct: null,
        correct: true,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 2,
        direction: "SELL",
        change_pct: -10.0,
        excess_return_pct: null,
        correct: true,
        created_at: "2026-12-08",
      }),
    ];

    const res10 = computePaperEquitySimulation({
      calls,
      startingCapital: 10_000,
      positionSlicePct: 10,
      includeFees: false,
      broker: "futu",
      market: "us",
    });
    const res20 = computePaperEquitySimulation({
      calls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
    });
    const res33 = computePaperEquitySimulation({
      calls,
      startingCapital: 10_000,
      positionSlicePct: 33,
      includeFees: false,
      broker: "futu",
      market: "us",
    });

    // 10%: 10,000 * 1.01 * 1.01 = 10,201.00
    expect(res10.endingEquity).toBe(10_201);
    expect(res10.netReturnPct).toBe(2.01);
    // 20%: 10,000 * 1.02 * 1.02 = 10,404.00
    expect(res20.endingEquity).toBe(10_404);
    expect(res20.netReturnPct).toBe(4.04);
    // 33%: 10,000 * 1.033 * 1.033 = 10,670.89
    expect(res33.endingEquity).toBeCloseTo(10_670.89, 2);
    expect(res33.netReturnPct).toBeCloseTo(6.71, 2);

    // No benchmark/excess values -> all benchmark & alpha outputs are null
    expect(res20.benchmarkEndingEquity).toBeNull();
    expect(res20.benchmarkReturnPct).toBeNull();
    expect(res20.alphaReturnPct).toBeNull();
    expect(res20.alphaPnl).toBeNull();
    expect(res20.maxDrawdownPct).toBe(0);
  });

  it("applies real US vs HKEX round-trip broker fee drag via computeTradeFeeEstimate when includeFees is true", () => {
    const usCalls: PerformanceCall[] = [
      makeCall({
        id: 1,
        ticker: "NVDA",
        direction: "BULLISH",
        change_pct: 6.0,
        excess_return_pct: 4.0,
        correct: true,
        created_at: "2026-12-01",
        market: "us",
      }),
      makeCall({
        id: 2,
        ticker: "LLY",
        direction: "BULLISH",
        change_pct: 4.0,
        excess_return_pct: 2.5,
        correct: true,
        created_at: "2026-12-08",
        market: "us",
      }),
    ];

    const usGross = computePaperEquitySimulation({
      calls: usCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
    });
    const usNet = computePaperEquitySimulation({
      calls: usCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: true,
      broker: "futu",
      market: "us",
    });

    const expectedUsFee1 = computeTradeFeeEstimate({
      market: "US",
      notional: 2_000,
      shares: 20,
      broker: "futu",
      sideCount: 2,
    }).roundTripCost;
    expect(expectedUsFee1).toBeGreaterThan(0);
    expect(usNet.totalEstFees).toBeCloseTo(expectedUsFee1 * 2, 1);
    expect(usNet.endingEquity).toBeLessThan(usGross.endingEquity);
    expect(usNet.alphaReturnPct!).toBeLessThan(usGross.alphaReturnPct!);

    // HKEX includes 0.10% stamp duty + SFC/AFRC/HKEX/CCASS levies + HK$15 Futu fee per side
    const hkCalls: PerformanceCall[] = [
      makeCall({
        id: 10,
        ticker: "0700.HK",
        direction: "BULLISH",
        change_pct: 6.0,
        excess_return_pct: 4.0,
        correct: true,
        created_at: "2026-12-01",
        market: "hk",
      }),
      makeCall({
        id: 11,
        ticker: "9988.HK",
        direction: "BULLISH",
        change_pct: 4.0,
        excess_return_pct: 2.5,
        correct: true,
        created_at: "2026-12-08",
        market: "hk",
      }),
    ];

    const hkGross = computePaperEquitySimulation({
      calls: hkCalls,
      startingCapital: 100_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "hk",
    });
    const hkNet = computePaperEquitySimulation({
      calls: hkCalls,
      startingCapital: 100_000,
      positionSlicePct: 20,
      includeFees: true,
      broker: "futu",
      market: "hk",
    });

    // HK$20,000 slice -> HK$20 stamp + HK$3.70 levies + HK$15 Futu = HK$38.70 one-way => HK$77.40 round-trip
    expect(hkNet.totalEstFees).toBeGreaterThan(150);
    expect(hkNet.endingEquity).toBeLessThan(hkGross.endingEquity);
    // Relative fee drag % in HKEX (stamp duty + levies) exceeds US Futu fee drag %
    const usFeeDragPct = (usNet.totalEstFees / 10_000) * 100;
    const hkFeeDragPct = (hkNet.totalEstFees / 100_000) * 100;
    expect(hkFeeDragPct).toBeGreaterThan(usFeeDragPct);
  });

  it("supports explicit benchmark_return_pct & return_pct/signal/date aliases and handles zero-commission vs HSBC fee profiles safely", () => {
    const extendedCalls = [
      {
        ...makeCall({
          id: 50,
          direction: null,
          change_pct: null,
          excess_return_pct: null,
          created_at: null,
        }),
        signal: "BULLISH",
        return_pct: 6.0,
        benchmark_return_pct: 2.0,
        date: "2026-12-01",
      },
      {
        ...makeCall({
          id: 51,
          direction: null,
          change_pct: null,
          excess_return_pct: null,
          created_at: null,
        }),
        signal: "AVOID",
        return_pct: -4.0,
        benchmark_return_pct: -1.0,
        date: "2026-12-05",
      },
    ] as unknown as PerformanceCall[];

    const zeroUs = computePaperEquitySimulation({
      calls: extendedCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: true,
      broker: "zero",
      market: "us",
    });
    const hsbcUs = computePaperEquitySimulation({
      calls: extendedCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: true,
      broker: "hsbc",
      market: "us",
    });

    expect(zeroUs.eligibleCount).toBe(2);
    expect(zeroUs.winsCount).toBe(2);
    expect(zeroUs.lossesCount).toBe(0);
    expect(zeroUs.totalEstFees).toBe(0);
    expect(zeroUs.benchmarkReturnPct).not.toBeNull();
    expect(zeroUs.alphaReturnPct!).toBeGreaterThan(0);

    // HSBC US min $18/side => $36 round-trip per call => $72 across 2 calls
    expect(hsbcUs.totalEstFees).toBeCloseTo(72, 1);
    expect(hsbcUs.endingEquity).toBeLessThan(zeroUs.endingEquity);
  });

  it("handles zero/invalid startingCapital and extreme losing streaks cleanly without negative equity or NaN", () => {
    const crashCalls: PerformanceCall[] = [
      makeCall({
        id: 70,
        direction: "BULLISH",
        change_pct: -25.0,
        excess_return_pct: -20.0,
        correct: false,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 71,
        direction: "BEARISH",
        change_pct: 30.0,
        excess_return_pct: 25.0,
        correct: false,
        created_at: "2026-12-08",
      }),
    ];

    const lossRes = computePaperEquitySimulation({
      calls: crashCalls,
      startingCapital: 10_000,
      positionSlicePct: 33,
      includeFees: true,
      broker: "ibkr",
      market: "us",
    });
    expect(lossRes.winsCount).toBe(0);
    expect(lossRes.lossesCount).toBe(2);
    expect(lossRes.endingEquity).toBeGreaterThanOrEqual(0);
    expect(lossRes.netPnl).toBeLessThan(0);
    expect(lossRes.maxDrawdownPct).toBeGreaterThan(15);

    const zeroCapRes = computePaperEquitySimulation({
      calls: crashCalls,
      startingCapital: 0,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
    });
    expect(zeroCapRes.startingCapital).toBe(0);
    expect(zeroCapRes.endingEquity).toBe(0);
    expect(zeroCapRes.netReturnPct).toBe(0);
    expect(Number.isNaN(zeroCapRes.maxDrawdownPct)).toBe(false);
  });
});

// ── 2. UI Component Behavior ─────────────────────────────────────────────────

describe("PerformanceEquitySimulator component", () => {
  const sampleUsCalls: PerformanceCall[] = [
    makeCall({
      id: 1,
      ticker: "NVDA",
      direction: "BULLISH",
      change_pct: 8.0,
      excess_return_pct: 5.5,
      correct: true,
      created_at: "2026-12-01",
      market: "us",
    }),
    makeCall({
      id: 2,
      ticker: "MSFT",
      direction: "BULLISH",
      change_pct: -3.0,
      excess_return_pct: -4.0,
      correct: false,
      created_at: "2026-12-04",
      market: "us",
    }),
    makeCall({
      id: 3,
      ticker: "LLY",
      direction: "BEARISH",
      change_pct: -6.0,
      excess_return_pct: -5.0,
      correct: true,
      created_at: "2026-12-08",
      market: "us",
    }),
    makeCall({
      id: 4,
      ticker: "AAPL",
      direction: "BULLISH",
      change_pct: 5.0,
      excess_return_pct: 3.5,
      correct: true,
      created_at: "2026-12-12",
      market: "us",
    }),
  ];

  it("hides cleanly when fewer than 2 resolved directional calls exist", () => {
    const { container, rerender } = render(
      <PerformanceEquitySimulator calls={[]} market="us" />,
    );
    expect(container.firstChild).toBeNull();
    expect(
      screen.queryByTestId("performance-equity-simulator"),
    ).not.toBeInTheDocument();

    rerender(
      <PerformanceEquitySimulator
        calls={[
          makeCall({ id: 1, change_pct: 4.5, correct: true }),
          makeCall({ id: 2, change_pct: null, correct: null }),
          makeCall({ id: 3, direction: "HOLD", change_pct: 0.5, correct: true }),
        ]}
        market="us"
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("updates simulated equity, alpha, drawdown, and Est. Fees interactively on preset & fee toggle clicks while firing playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<PerformanceEquitySimulator calls={sampleUsCalls} market="us" />);

    const card = screen.getByTestId("performance-equity-simulator");
    expect(card).toHaveClass("al-magnetic-card");
    expect(card.className).not.toContain("al-glass");
    expect(card.querySelector(".al-glass")).toBeNull();

    expect(screen.getByTestId("perf-sim-sample-badge")).toHaveTextContent(
      "4 scored calls",
    );
    expect(screen.getByTestId("perf-sim-winloss-value")).toHaveTextContent(
      "3W / 1L",
    );
    expect(screen.getByTestId("perf-sim-fees-readout")).toHaveTextContent(
      "Gross paper",
    );
    expect(screen.getByTestId("perf-sim-disclaimer")).toHaveTextContent(
      "Illustrative fixed-slice paper simulation on audited historical calls — not live brokerage execution or financial advice.",
    );

    // Default US capital is $10k and slice is 20%
    const cap10k = screen.getByTestId("perf-sim-cap-10000");
    const cap25k = screen.getByTestId("perf-sim-cap-25000");
    const cap50k = screen.getByTestId("perf-sim-cap-50000");
    const slice10 = screen.getByTestId("perf-sim-slice-10");
    const slice20 = screen.getByTestId("perf-sim-slice-20");
    const slice33 = screen.getByTestId("perf-sim-slice-33");
    const feeToggle = screen.getByTestId("perf-sim-fee-toggle");

    expect(cap10k).toHaveAttribute("aria-pressed", "true");
    expect(slice20).toHaveAttribute("aria-pressed", "true");
    expect(feeToggle).toHaveAttribute("aria-pressed", "false");
    expect(feeToggle).toHaveTextContent("Est. Fees · Futu / Moomoo");
    expect(feeToggle).toHaveClass("print:hidden");

    const equity10kGross = screen.getByTestId("perf-sim-equity-value").textContent;
    expect(equity10kGross).toMatch(/^\$10,\d{3}$/);

    // Switch starting capital to $50k -> fires tick and scales equity ~5x
    fireEvent.click(cap50k);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(cap50k).toHaveAttribute("aria-pressed", "true");
    expect(cap10k).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("perf-sim-equity-value").textContent).toMatch(
      /^\$51,\d{3}$/,
    );

    // Switch to $25k + 33% slice -> fires tick and scales return & drawdown
    fireEvent.click(cap25k);
    fireEvent.click(slice33);
    expect(slice33).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("perf-sim-kpi-drawdown")).toHaveTextContent(
      "33% slice",
    );

    // Switch back to 10% slice
    fireEvent.click(slice10);
    expect(slice10).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("perf-sim-kpi-drawdown")).toHaveTextContent(
      "10% slice",
    );

    // Enable Est. Fees toggle -> aria-pressed flips true, plays tick, displays Est. fees amount
    const callsBeforeToggle = soundSpy.mock.calls.length;
    fireEvent.click(feeToggle);
    expect(feeToggle).toHaveAttribute("aria-pressed", "true");
    expect(soundSpy.mock.calls.length).toBe(callsBeforeToggle + 1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(screen.getByTestId("perf-sim-fees-readout")).toHaveTextContent(
      /Est\. fees: \$\d+/,
    );
  });

  it("reads preferredBroker from Personal Risk Profile and adapts HKEX presets (HK$100k/250k/500k) and ^HSI benchmark cleanly", () => {
    savePersonalRiskProfile({ preferredBroker: "IBKR" });

    const hkCalls: PerformanceCall[] = [
      makeCall({
        id: 21,
        ticker: "0700.HK",
        direction: "BULLISH",
        change_pct: 7.5,
        excess_return_pct: 5.0,
        correct: true,
        created_at: "2026-12-01",
        market: "hk",
      }),
      makeCall({
        id: 22,
        ticker: "9988.HK",
        direction: "BULLISH",
        change_pct: 4.5,
        excess_return_pct: 3.0,
        correct: true,
        created_at: "2026-12-08",
        market: "hk",
      }),
    ];

    const { rerender } = render(
      <PerformanceEquitySimulator calls={hkCalls} market="hk" />,
    );

    // Picks up IBKR from Personal Risk Profile
    const feeToggle = screen.getByTestId("perf-sim-fee-toggle");
    expect(feeToggle).toHaveTextContent("Est. Fees · IBKR");

    // HKEX presets & ^HSI benchmark
    expect(screen.getByTestId("perf-sim-cap-100000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("perf-sim-cap-250000")).toHaveTextContent(
      "HK$250k",
    );
    expect(screen.getByTestId("perf-sim-cap-500000")).toHaveTextContent(
      "HK$500k",
    );
    expect(screen.getByTestId("perf-sim-kpi-alpha")).toHaveTextContent(
      "Net Alpha vs ^HSI",
    );
    expect(screen.getByTestId("perf-sim-equity-value").textContent).toMatch(
      /^HK\$102,\d{3}$/,
    );

    // Toggle fees ON in HKEX mode -> shows HK$ fees
    fireEvent.click(feeToggle);
    expect(screen.getByTestId("perf-sim-fees-readout")).toHaveTextContent(
      /Est\. fees: HK\$\d+/,
    );

    // Switching market to US resets capital cleanly to $10k without stale HK$ preset
    rerender(<PerformanceEquitySimulator calls={sampleUsCalls} market="us" />);
    expect(screen.getByTestId("perf-sim-cap-10000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("perf-sim-kpi-alpha")).toHaveTextContent(
      "Net Alpha vs SPY",
    );
  });

  it("renders clean 2-bar visual comparison strip contrasting MarketPulse Paper Return vs benchmark", () => {
    render(<PerformanceEquitySimulator calls={sampleUsCalls} market="us" />);

    const strip = screen.getByTestId("perf-sim-comparison-strip");
    expect(strip).toHaveTextContent("MarketPulse Paper (Gross)");
    expect(strip).toHaveTextContent("SPY Benchmark (Same 20% Slice)");
    expect(
      within(strip).getByRole("meter", { name: "MarketPulse paper return" }),
    ).toBeInTheDocument();
    expect(
      within(strip).getByRole("meter", { name: "SPY benchmark return" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    expect(strip).toHaveTextContent("MarketPulse Paper (Net of Est. Fees)");
  });

  it("exports Verified Track Record Proof Card via perf-sim-share-card-btn, plays complete sound, flips to 2s emerald Saved PNG with SVG Check and zero duplicate literal checkmark", async () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const exportSpy = vi
      .spyOn(shareCardExport, "downloadPerformanceProofShareCardPng")
      .mockResolvedValue(true);

    render(<PerformanceEquitySimulator calls={sampleUsCalls} market="us" />);

    // Customize capital ($25k), slice (33%), and fees ON before exporting
    fireEvent.click(screen.getByTestId("perf-sim-cap-25000"));
    fireEvent.click(screen.getByTestId("perf-sim-slice-33"));
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));

    const shareBtn = screen.getByTestId("perf-sim-share-card-btn");
    expect(shareBtn).toHaveTextContent("Share Proof Card");
    expect(shareBtn).toHaveClass("print:hidden");
    expect(shareBtn.className).not.toContain("al-glass");

    await act(async () => {
      fireEvent.click(shareBtn);
    });

    expect(exportSpy).toHaveBeenCalledTimes(1);
    expect(exportSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        marketLabel: "US Equities",
        benchmarkLabel: "SPY",
        currencyPrefix: "$",
        startingCapital: 25_000,
        positionSlicePct: 33,
        includeFees: true,
        brokerLabel: "Futu / Moomoo",
        winsCount: 3,
        lossesCount: 1,
        eligibleCount: 4,
      }),
    );
    expect(soundSpy).toHaveBeenLastCalledWith("complete");

    // Emerald Saved PNG confirmation with SVG Check icon and ZERO literal "✓"
    expect(shareBtn).toHaveTextContent("Saved PNG");
    expect(shareBtn.textContent).not.toContain("✓");
    expect(shareBtn.querySelector("svg")).not.toBeNull();
    expect(shareBtn.className).toContain("emerald");

    // Stays active before 2000ms and reverts cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(shareBtn).toHaveTextContent("Saved PNG");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(shareBtn).toHaveTextContent("Share Proof Card");
  });

  it("clears the 2s Saved PNG timer safely on unmount and ignores failed downloads without flipping state", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const exportSpy = vi
      .spyOn(shareCardExport, "downloadPerformanceProofShareCardPng")
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const { unmount } = render(
      <PerformanceEquitySimulator calls={sampleUsCalls} market="us" />,
    );

    const shareBtn = screen.getByTestId("perf-sim-share-card-btn");

    // Failed export -> stays idle, does not chime complete
    await act(async () => {
      fireEvent.click(shareBtn);
    });
    expect(shareBtn).toHaveTextContent("Share Proof Card");
    expect(soundSpy).not.toHaveBeenCalledWith("complete");

    // Successful export -> arms 2s timer, unmount before expiry clears timeout cleanly
    await act(async () => {
      fireEvent.click(shareBtn);
    });
    expect(shareBtn).toHaveTextContent("Saved PNG");

    const clearsBeforeUnmount = clearTimeoutSpy.mock.calls.length;
    unmount();
    expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThan(
      clearsBeforeUnmount,
    );

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(exportSpy).toHaveBeenCalledTimes(2);
  });
});

// ── 3. Integration with /performance Page & Architecture Guards ──────────────

describe("PerformancePage integration & architecture invariants", () => {
  it("mounts PerformanceEquitySimulator on /performance, reacts live to ticker cross-filters, keeps zero .al-glass, and exports strictly default ONLY", async () => {
    // 1. Strict Next.js 16 page export check
    const pageModule = await import("@/app/performance/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    // 2. Source-level zero legacy glass guard on new component & performance page
    const simSource = fs.readFileSync(
      path.resolve(__dirname, "../components/PerformanceEquitySimulator.tsx"),
      "utf8",
    );
    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/performance/page.tsx"),
      "utf8",
    );
    expect(simSource).not.toMatch(/\bal-glass\b/);
    expect(pageSource).not.toMatch(/\bal-glass\b/);

    // 3. Integration render with live cross-filtering
    const api = await import("@/lib/api");
    const calls: PerformanceCall[] = [
      makeCall({
        id: 101,
        ticker: "NVDA",
        direction: "BULLISH",
        change_pct: 6.5,
        excess_return_pct: 4.5,
        correct: true,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 102,
        ticker: "NVDA",
        direction: "BULLISH",
        change_pct: 4.0,
        excess_return_pct: 2.0,
        correct: true,
        created_at: "2026-12-06",
      }),
      makeCall({
        id: 103,
        ticker: "MSFT",
        direction: "BEARISH",
        change_pct: -3.5,
        excess_return_pct: -4.5,
        correct: true,
        created_at: "2026-12-10",
      }),
    ];
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport(calls),
    );

    const PerformancePage = pageModule.default;
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <PerformancePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const deepToggle = await screen.findByTestId("perf-deep-analytics-toggle");
    fireEvent.click(deepToggle);

    const simulator = await screen.findByTestId("performance-equity-simulator");
    expect(simulator).toBeInTheDocument();
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(within(simulator).getByTestId("perf-sim-sample-badge")).toHaveTextContent(
      "3 scored calls",
    );

    // Cross-filter to NVDA (2 scored calls) -> simulator live-updates to 2 scored calls
    const nvdaRow = screen.getByTestId("ticker-attribution-row-NVDA");
    fireEvent.click(within(nvdaRow).getByRole("button"));
    expect(within(simulator).getByTestId("perf-sim-sample-badge")).toHaveTextContent(
      "2 scored calls",
    );

    // Cross-filter to MSFT (only 1 scored call) -> simulator hides cleanly (< 2)
    const msftRow = screen.getByTestId("ticker-attribution-row-MSFT");
    fireEvent.click(within(msftRow).getByRole("button"));
    expect(
      screen.queryByTestId("performance-equity-simulator"),
    ).not.toBeInTheDocument();

    // Clear ticker filter -> simulator reappears with all 3 scored calls
    fireEvent.click(screen.getByRole("button", { name: /Show all tickers/i }));
    expect(
      screen.getByTestId("performance-equity-simulator"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("perf-sim-sample-badge")).toHaveTextContent(
      "3 scored calls",
    );
  });
});

// ── 4. Cycle 104B: Call Subset Filter Pills & 1-Click Copy Sim Report (.md) ──

describe("Cycle 104B: Call Subset Filter Pills & Copy Sim Report (.md)", () => {
  const mixedCalls: PerformanceCall[] = [
    // #1 BULLISH conv 5 (included in all, bullish, high_conviction)
    makeCall({
      id: 201,
      ticker: "NVDA",
      direction: "BULLISH",
      conviction: 5,
      change_pct: 10.0,
      excess_return_pct: 7.0,
      correct: true,
      created_at: "2026-12-01",
      market: "us",
    }),
    // #2 BULLISH conv 3 (included in all, bullish; excluded from high_conviction)
    makeCall({
      id: 202,
      ticker: "MSFT",
      direction: "BULLISH",
      conviction: 3,
      change_pct: -4.0,
      excess_return_pct: -5.0,
      correct: false,
      created_at: "2026-12-04",
      market: "us",
    }),
    // #3 BEARISH conv 4 (included in all, high_conviction; excluded from bullish)
    makeCall({
      id: 203,
      ticker: "TSLA",
      direction: "BEARISH",
      conviction: 4,
      change_pct: -8.0,
      excess_return_pct: -6.0,
      correct: true,
      created_at: "2026-12-08",
      market: "us",
    }),
    // #4 BULLISH conv 4 (included in all, bullish, high_conviction)
    makeCall({
      id: 204,
      ticker: "LLY",
      direction: "BUY",
      conviction: 4,
      change_pct: 6.0,
      excess_return_pct: 4.0,
      correct: true,
      created_at: "2026-12-12",
      market: "us",
    }),
    // Pending bullish conv 5 (unresolved -> must NOT inflate live eligible counts)
    makeCall({
      id: 205,
      ticker: "AAPL",
      direction: "BULLISH",
      conviction: 5,
      change_pct: null,
      excess_return_pct: null,
      correct: null,
      created_at: "2026-12-15",
      market: "us",
    }),
    // Non-directional HOLD conv 5 (must be excluded from bullish & high_conviction)
    makeCall({
      id: 206,
      ticker: "META",
      direction: "HOLD",
      conviction: 5,
      change_pct: 2.0,
      excess_return_pct: 1.0,
      correct: true,
      created_at: "2026-12-16",
      market: "us",
    }),
  ];

  it("filterCallsForSubset accurately filters 'all', 'bullish' (direction/signal/action), and 'high_conviction' (directional with numeric conviction >= 4), and integrates with computePaperEquitySimulation", () => {
    const aliasCalls = [
      makeCall({ id: 1, direction: "BULLISH", conviction: 4, change_pct: 6 }),
      {
        ...makeCall({ id: 2, direction: null, conviction: 3, change_pct: 4 }),
        signal: "buy",
      },
      {
        ...makeCall({ id: 3, direction: null, conviction: 5, change_pct: 5 }),
        action: " long ",
      },
      makeCall({ id: 4, direction: "BEARISH", conviction: 4.5, change_pct: -7 }),
      makeCall({ id: 5, direction: "SHORT", conviction: 3.9, change_pct: -2 }),
      makeCall({ id: 6, direction: "HOLD", conviction: 5, change_pct: 1 }),
      makeCall({ id: 7, direction: "NO_EDGE", conviction: 5, change_pct: 2 }),
      makeCall({ id: 8, direction: "BULLISH", conviction: null, change_pct: 3 }),
      makeCall({
        id: 9,
        direction: "BEARISH",
        conviction: Number.NaN,
        change_pct: -1,
      }),
    ] as unknown as PerformanceCall[];

    // "all" returns all calls unchanged without mutating input
    const allFiltered = filterCallsForSubset(aliasCalls, "all");
    expect(allFiltered).toHaveLength(aliasCalls.length);
    expect(allFiltered).not.toBe(aliasCalls);
    expect(allFiltered.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);

    // "bullish" keeps BULLISH / BUY / LONG across direction, signal, action
    const bullishFiltered = filterCallsForSubset(aliasCalls, "bullish");
    expect(bullishFiltered.map((c) => c.id)).toEqual([1, 2, 3, 8]);

    // "high_conviction" keeps directional calls with finite numeric conviction >= 4 only
    const highConvFiltered = filterCallsForSubset(aliasCalls, "high_conviction");
    expect(highConvFiltered.map((c) => c.id)).toEqual([1, 3, 4]);

    // computePaperEquitySimulation defaults to "all" when subset is omitted and scopes cleanly when provided
    const simDefault = computePaperEquitySimulation({
      calls: mixedCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
    });
    const simAllExplicit = computePaperEquitySimulation({
      calls: mixedCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
      subset: "all",
    });
    expect(simDefault).toEqual(simAllExplicit);
    expect(simDefault.eligibleCount).toBe(4);

    const simBullish = computePaperEquitySimulation({
      calls: mixedCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
      subset: "bullish",
    });
    expect(simBullish.eligibleCount).toBe(3);
    expect(simBullish.winsCount).toBe(2);
    expect(simBullish.lossesCount).toBe(1);

    const simHighConv = computePaperEquitySimulation({
      calls: mixedCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
      subset: "high_conviction",
    });
    expect(simHighConv.eligibleCount).toBe(3);
    expect(simHighConv.winsCount).toBe(3);
    expect(simHighConv.lossesCount).toBe(0);
    expect(simHighConv.endingEquity).toBeGreaterThan(simDefault.endingEquity);
    expect(simHighConv.maxDrawdownPct).toBe(0);
  });

  it("buildPaperEquityReportMarkdown formats US & HKEX Markdown reports with all required metrics, subset labels, fee drag, and unavailable benchmark fallback", () => {
    const usRes = computePaperEquitySimulation({
      calls: mixedCalls,
      startingCapital: 25_000,
      positionSlicePct: 33,
      includeFees: false,
      broker: "futu",
      market: "us",
      subset: "all",
    });

    const usMd = buildPaperEquityReportMarkdown({
      result: usRes,
      market: "us",
      subset: "all",
      positionSlicePct: 33,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
    });

    expect(usMd).toContain("# MarketPulse Paper-Equity Track Record Simulation");
    expect(usMd).toContain("US");
    expect(usMd).toContain("SPY");
    expect(usMd).toContain("All Directional");
    expect(usMd).toContain("$25,000");
    expect(usMd).toContain("33%");
    expect(usMd).toContain("Excluded (Gross paper · Futu / Moomoo)");
    expect(usMd).toContain("Ending Equity");
    expect(usMd).toContain("Net Return");
    expect(usMd).toContain("Benchmark Return (SPY)");
    expect(usMd).toContain("Alpha vs SPY");
    expect(usMd).toContain("3W / 1L");
    expect(usMd).toContain("Max Drawdown");

    const hkRes = computePaperEquitySimulation({
      calls: [
        makeCall({
          id: 301,
          ticker: "0700.HK",
          direction: "BULLISH",
          conviction: 5,
          change_pct: 8.0,
          excess_return_pct: 5.5,
          correct: true,
          created_at: "2026-12-01",
          market: "hk",
        }),
        makeCall({
          id: 302,
          ticker: "9988.HK",
          direction: "BEARISH",
          conviction: 4,
          change_pct: -5.0,
          excess_return_pct: -3.0,
          correct: true,
          created_at: "2026-12-06",
          market: "hk",
        }),
      ],
      startingCapital: 100_000,
      positionSlicePct: 20,
      includeFees: true,
      broker: "ibkr",
      market: "hk",
      subset: "high_conviction",
    });

    const hkMd = buildPaperEquityReportMarkdown({
      result: hkRes,
      market: "hk",
      subset: "high_conviction",
      positionSlicePct: 20,
      includeFees: true,
      brokerLabel: "IBKR",
    });

    expect(hkMd).toContain("HKEX");
    expect(hkMd).toContain("^HSI");
    expect(hkMd).toContain("High Conviction ≥4");
    expect(hkMd).toContain("HK$100,000");
    expect(hkMd).toContain("Included (IBKR · Est. HK$");
    expect(hkMd).toContain("2W / 0L");

    // Null benchmark fallback renders cleanly as Unavailable
    const noBenchRes = computePaperEquitySimulation({
      calls: [
        makeCall({
          id: 303,
          direction: "BULLISH",
          conviction: 4,
          change_pct: 5.0,
          excess_return_pct: null,
          correct: true,
          created_at: "2026-12-01",
        }),
      ],
      startingCapital: 10_000,
      positionSlicePct: 10,
      includeFees: false,
      broker: "zero",
      market: "us",
      subset: "bullish",
    });
    const noBenchMd = buildPaperEquityReportMarkdown({
      result: noBenchRes,
      market: "us",
      subset: "bullish",
      positionSlicePct: 10,
      includeFees: false,
      brokerLabel: "Zero-Commission",
    });
    expect(noBenchMd).toContain("Bullish Only");
    expect(noBenchMd).toContain("1W / 0L (100% · 1 scored call)");
    expect(noBenchMd).toContain("| Benchmark Return (SPY) | Unavailable |");
    expect(noBenchMd).toContain("| Alpha vs SPY | Unavailable |");
  });

  it("renders subset pills with live eligible counts, plays tick on switch, and recalculates KPIs, Share Proof Card payload, and Copy Report output live", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const exportSpy = vi
      .spyOn(shareCardExport, "downloadPerformanceProofShareCardPng")
      .mockResolvedValue(true);
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<PerformanceEquitySimulator calls={mixedCalls} market="us" />);

    const subsetGroup = screen.getByTestId("perf-sim-subset-group");
    expect(subsetGroup).toHaveClass("print:hidden");

    const allPill = screen.getByTestId("perf-sim-subset-all");
    const bullishPill = screen.getByTestId("perf-sim-subset-bullish");
    const highConvPill = screen.getByTestId("perf-sim-subset-high_conviction");

    expect(allPill).toHaveTextContent("All Calls (4)");
    expect(bullishPill).toHaveTextContent("Bullish Only (3)");
    expect(highConvPill).toHaveTextContent("High Conv ≥4 (3)");
    expect(allPill).toHaveAttribute("aria-pressed", "true");

    const allEquity = screen.getByTestId("perf-sim-equity-value").textContent;
    expect(screen.getByTestId("perf-sim-winloss-value")).toHaveTextContent(
      "3W / 1L",
    );

    // Switch to Bullish Only -> plays tick, updates KPIs, Share Proof Card & Copy Report
    fireEvent.click(bullishPill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(bullishPill).toHaveAttribute("aria-pressed", "true");
    expect(allPill).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("perf-sim-sample-badge")).toHaveTextContent(
      "3 scored calls",
    );
    expect(screen.getByTestId("perf-sim-winloss-value")).toHaveTextContent(
      "2W / 1L",
    );
    expect(screen.getByTestId("perf-sim-equity-value").textContent).not.toBe(
      allEquity,
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-share-card-btn"));
    });
    expect(exportSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        marketLabel: "US Equities · Bullish Only",
        eligibleCount: 3,
        winsCount: 2,
        lossesCount: 1,
      }),
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-copy-btn"));
    });
    const bullishMarkdown = copySpy.mock.calls.at(-1)?.[0] ?? "";
    expect(bullishMarkdown).toContain("- **Subset Filter:** Bullish Only");
    expect(bullishMarkdown).toContain("2W / 1L");

    // Switch to High Conv >=4 -> 3W / 0L, 0.0% drawdown, updates Share Card & Copy Report
    fireEvent.click(highConvPill);
    expect(highConvPill).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("perf-sim-winloss-value")).toHaveTextContent(
      "3W / 0L",
    );
    expect(screen.getByTestId("perf-sim-drawdown-value")).toHaveTextContent(
      "0.0%",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-share-card-btn"));
    });
    expect(exportSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        marketLabel: "US Equities · High Conviction ≥4",
        eligibleCount: 3,
        winsCount: 3,
        lossesCount: 0,
        maxDrawdownPct: 0,
      }),
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-copy-btn"));
    });
    const highConvMarkdown = copySpy.mock.calls.at(-1)?.[0] ?? "";
    expect(highConvMarkdown).toContain(
      "- **Subset Filter:** High Conviction ≥4",
    );
    expect(highConvMarkdown).toContain("3W / 0L");
  });

  it("shows calm inline empty-subset state without crashing or disappearing when a subset matches 0 resolved calls, and switches cleanly back to All Calls", () => {
    const bearishLowConvCalls: PerformanceCall[] = [
      makeCall({
        id: 401,
        ticker: "TSLA",
        direction: "BEARISH",
        conviction: 3,
        change_pct: -6.0,
        excess_return_pct: -4.0,
        correct: true,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 402,
        ticker: "NIO",
        direction: "BEARISH",
        conviction: 2,
        change_pct: -4.0,
        excess_return_pct: -3.0,
        correct: true,
        created_at: "2026-12-05",
      }),
    ];

    render(
      <PerformanceEquitySimulator calls={bearishLowConvCalls} market="us" />,
    );

    expect(screen.getByTestId("perf-sim-subset-all")).toHaveTextContent(
      "All Calls (2)",
    );
    expect(screen.getByTestId("perf-sim-subset-bullish")).toHaveTextContent(
      "Bullish Only (0)",
    );
    expect(
      screen.getByTestId("perf-sim-subset-high_conviction"),
    ).toHaveTextContent("High Conv ≥4 (0)");

    // Switch to Bullish Only (0 matches) -> stays mounted with calm empty state
    fireEvent.click(screen.getByTestId("perf-sim-subset-bullish"));
    expect(
      screen.getByTestId("performance-equity-simulator"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("perf-sim-empty-subset")).toHaveTextContent(
      "No resolved calls match this subset — switch back to All Calls",
    );
    expect(screen.getByTestId("perf-sim-sample-badge")).toHaveTextContent(
      "0 scored calls",
    );
    expect(screen.getByTestId("perf-sim-copy-btn")).toBeDisabled();
    expect(screen.getByTestId("perf-sim-share-card-btn")).toBeDisabled();
    expect(screen.queryByTestId("perf-sim-kpi-equity")).not.toBeInTheDocument();

    // Switch back via empty-state reset button -> KPIs return
    fireEvent.click(screen.getByTestId("perf-sim-empty-reset-btn"));
    expect(screen.queryByTestId("perf-sim-empty-subset")).not.toBeInTheDocument();
    expect(screen.getByTestId("perf-sim-kpi-equity")).toBeInTheDocument();
    expect(screen.getByTestId("perf-sim-copy-btn")).not.toBeDisabled();

    // Switch to High Conv >=4 (0 matches) -> calm empty state again
    fireEvent.click(screen.getByTestId("perf-sim-subset-high_conviction"));
    expect(screen.getByTestId("perf-sim-empty-subset")).toHaveTextContent(
      "No resolved calls match this subset — switch back to All Calls",
    );

    // Switch back via All Calls pill
    fireEvent.click(screen.getByTestId("perf-sim-subset-all"));
    expect(screen.getByTestId("perf-sim-kpi-equity")).toBeInTheDocument();
  });

  it("copies Markdown report via perf-sim-copy-btn beside Share Proof Card, plays tick, shows 2s single-check emerald Copied Report (no literal '✓'), and reverts cleanly", async () => {
    try {
      vi.useFakeTimers();
      const soundSpy = vi
        .spyOn(deskAudio, "playDeskSound")
        .mockReturnValue(true);
      const copySpy = vi
        .spyOn(tearSheet, "copyTextToClipboard")
        .mockResolvedValue(true);

      render(<PerformanceEquitySimulator calls={mixedCalls} market="us" />);

      const copyBtn = screen.getByTestId("perf-sim-copy-btn");
      const shareBtn = screen.getByTestId("perf-sim-share-card-btn");

      expect(copyBtn).toHaveTextContent("Copy Report");
      expect(copyBtn).toHaveClass("print:hidden");
      expect(copyBtn.parentElement).toBe(shareBtn.parentElement);

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedText = copySpy.mock.calls[0][0];
      expect(copiedText).toContain(
        "# MarketPulse Paper-Equity Track Record Simulation",
      );
      expect(copiedText).toContain("- **Market:** US (`SPY` benchmark)");
      expect(copiedText).toContain("- **Subset Filter:** All Directional");
      expect(soundSpy).toHaveBeenLastCalledWith("tick");

      // Single SVG Check icon + Copied Report text, emerald classes, ZERO literal "✓"
      expect(copyBtn).toHaveTextContent("Copied Report");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(copyBtn.className).toContain("emerald");

      // Stays Copied Report before 2000ms and reverts at 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("Copied Report");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Report");
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears the 2s Copied Report timeout on unmount and leaves state unchanged on failed clipboard copy", async () => {
    try {
      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      const soundSpy = vi
        .spyOn(deskAudio, "playDeskSound")
        .mockReturnValue(true);
      const copySpy = vi
        .spyOn(tearSheet, "copyTextToClipboard")
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true);

      const { unmount } = render(
        <PerformanceEquitySimulator calls={mixedCalls} market="us" />,
      );

      const copyBtn = screen.getByTestId("perf-sim-copy-btn");

      // Failed clipboard write -> stays Copy Report, does not play tick
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copy Report");
      expect(soundSpy).not.toHaveBeenCalledWith("tick");

      // Successful write -> flips to Copied Report and arms 2s timer
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied Report");

      // Unmount before expiry clears the pending copy timer cleanly
      const clearsBeforeUnmount = clearTimeoutSpy.mock.calls.length;
      unmount();
      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThan(
        clearsBeforeUnmount,
      );

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(copySpy).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces high-contrast Light & Dark Mode brushed-gold subset pill styling (no .al-chip-btn clash) and zero .al-glass tokens", () => {
    const { container } = render(
      <PerformanceEquitySimulator calls={mixedCalls} market="us" />,
    );

    const allPill = screen.getByTestId("perf-sim-subset-all");
    const bullishPill = screen.getByTestId("perf-sim-subset-bullish");
    const highConvPill = screen.getByTestId("perf-sim-subset-high_conviction");
    const copyBtn = screen.getByTestId("perf-sim-copy-btn");

    // Active pill uses explicit high-contrast Light & Dark Mode brushed-gold tokens, NEVER .al-chip-btn
    expect(allPill.className).toContain("border-[var(--al-gold)]");
    expect(allPill.className).toContain("bg-[#fef9eb]");
    expect(allPill.className).toContain("text-[#7c5a00]");
    expect(allPill.className).toContain("dark:bg-[#241d0c]");
    expect(allPill.className).toContain("dark:text-[#f5d57a]");
    expect(allPill.className).not.toContain("al-chip-btn");

    // Inactive pills use solid neutral surface tokens, NEVER .al-chip-btn
    for (const inactive of [bullishPill, highConvPill]) {
      expect(inactive.className).toContain("border-[var(--al-outline)]");
      expect(inactive.className).toContain("bg-[var(--al-surface-card)]");
      expect(inactive.className).not.toContain("al-chip-btn");
      expect(inactive.className).not.toContain("al-glass");
    }

    // Copy button uses solid high-contrast tokens and zero .al-glass
    expect(copyBtn.className).toContain("border-[var(--al-outline)]");
    expect(copyBtn.className).toContain("bg-[var(--al-surface-card)]");
    expect(copyBtn.className).not.toContain("al-glass");

    // Zero .al-glass anywhere in rendered DOM or source file
    expect(container.querySelector(".al-glass")).toBeNull();
    const simSource = fs.readFileSync(
      path.resolve(__dirname, "../components/PerformanceEquitySimulator.tsx"),
      "utf8",
    );
    expect(simSource).not.toMatch(/\bal-glass\b/);
  });
});

// ── 5. Cycle 123A: Hide $ Privacy Mask & Collapsible Simulated Audit Ledger ──

describe("Cycle 123A: Hide $ Privacy Mask & Collapsible Simulated Audit Ledger", () => {
  const auditCalls: PerformanceCall[] = [
    // Out-of-order on purpose to verify chronological ledger math & newest-first UI order
    makeCall({
      id: 503,
      ticker: "TSLA",
      direction: "BEARISH",
      conviction: 4,
      change_pct: -8.0,
      excess_return_pct: -6.0,
      correct: true,
      created_at: "2026-12-10",
      market: "us",
    }),
    // Noise: pending & HOLD should be excluded from ledger
    makeCall({
      id: 599,
      ticker: "AAPL",
      direction: "BULLISH",
      conviction: 5,
      change_pct: null,
      excess_return_pct: null,
      correct: null,
      created_at: "2026-12-12",
      market: "us",
    }),
    makeCall({
      id: 598,
      ticker: "META",
      direction: "HOLD",
      conviction: 5,
      change_pct: 2.5,
      excess_return_pct: 1.0,
      correct: true,
      created_at: "2026-12-06",
      market: "us",
    }),
    makeCall({
      id: 501,
      ticker: "NVDA",
      direction: "BULLISH",
      conviction: 5,
      change_pct: 10.0,
      excess_return_pct: 7.0,
      correct: true,
      created_at: "2026-12-01",
      market: "us",
    }),
    makeCall({
      id: 502,
      ticker: "MSFT",
      direction: "BULLISH",
      conviction: 3,
      change_pct: -5.0,
      excess_return_pct: -4.0,
      correct: false,
      created_at: "2026-12-05",
      market: "us",
    }),
    makeCall({
      id: 504,
      ticker: "LLY",
      direction: "BUY",
      conviction: 4,
      change_pct: 6.0,
      excess_return_pct: 4.0,
      correct: true,
      created_at: "2026-12-14",
      market: "us",
    }),
  ];

  it("buildSimulatedCallLedger produces exact chronological per-call compounding matching computePaperEquitySimulation with and without fees across US and HKEX", () => {
    const usGrossInput = {
      calls: auditCalls,
      startingCapital: 10_000,
      positionSlicePct: 20 as const,
      includeFees: false,
      broker: "futu" as const,
      market: "us" as const,
    };
    const usGrossSim = computePaperEquitySimulation(usGrossInput);
    const usGrossLedger = buildSimulatedCallLedger(usGrossInput);

    expect(usGrossLedger).toHaveLength(4);
    expect(usGrossLedger.map((r) => r.id)).toEqual([501, 502, 503, 504]);
    expect(usGrossLedger.map((r) => r.ticker)).toEqual([
      "NVDA",
      "MSFT",
      "TSLA",
      "LLY",
    ]);
    expect(usGrossLedger.map((r) => r.direction)).toEqual([
      "BULLISH",
      "BULLISH",
      "BEARISH",
      "BUY",
    ]);
    expect(usGrossLedger.map((r) => r.directionalReturnPct)).toEqual([
      10,
      -5,
      8,
      6,
    ]);
    expect(usGrossLedger.map((r) => r.isWin)).toEqual([true, false, true, true]);
    expect(usGrossLedger.every((r) => r.feeAmount === 0)).toBe(true);

    // Step 1: 10,000 + 2,000 * 10% = 10,200
    expect(usGrossLedger[0].pnlContribution).toBe(200);
    expect(usGrossLedger[0].equityAfter).toBe(10_200);
    // Step 2: 10,200 + 2,040 * -5% = 10,098
    expect(usGrossLedger[1].pnlContribution).toBe(-102);
    expect(usGrossLedger[1].equityAfter).toBe(10_098);
    // Final ledger equityAfter matches simulator endingEquity identically
    expect(usGrossLedger[usGrossLedger.length - 1].equityAfter).toBe(
      usGrossSim.endingEquity,
    );

    // US with Futu fees ON
    const usNetInput = { ...usGrossInput, includeFees: true };
    const usNetSim = computePaperEquitySimulation(usNetInput);
    const usNetLedger = buildSimulatedCallLedger(usNetInput);
    expect(usNetLedger).toHaveLength(4);
    expect(usNetLedger.every((r) => r.feeAmount > 0)).toBe(true);
    expect(usNetLedger[usNetLedger.length - 1].equityAfter).toBe(
      usNetSim.endingEquity,
    );
    const sumUsFees = usNetLedger.reduce((acc, r) => acc + r.feeAmount, 0);
    expect(sumUsFees).toBeCloseTo(usNetSim.totalEstFees, 1);

    // HKEX with IBKR fees ON
    const hkCalls: PerformanceCall[] = [
      makeCall({
        id: 601,
        ticker: "0700.HK",
        direction: "BULLISH",
        conviction: 5,
        change_pct: 7.0,
        excess_return_pct: 4.5,
        correct: true,
        created_at: "2026-12-01",
        market: "hk",
      }),
      makeCall({
        id: 602,
        ticker: "9988.HK",
        direction: "BEARISH",
        conviction: 4,
        change_pct: -4.0,
        excess_return_pct: -2.0,
        correct: true,
        created_at: "2026-12-08",
        market: "hk",
      }),
    ];
    const hkNetInput = {
      calls: hkCalls,
      startingCapital: 100_000,
      positionSlicePct: 33 as const,
      includeFees: true,
      broker: "ibkr" as const,
      market: "hk" as const,
    };
    const hkNetSim = computePaperEquitySimulation(hkNetInput);
    const hkNetLedger = buildSimulatedCallLedger(hkNetInput);
    expect(hkNetLedger).toHaveLength(2);
    expect(hkNetLedger[1].equityAfter).toBe(hkNetSim.endingEquity);
    expect(
      hkNetLedger.reduce((acc, r) => acc + r.feeAmount, 0),
    ).toBeCloseTo(hkNetSim.totalEstFees, 1);

    // Empty / invalid capital returns []
    expect(
      buildSimulatedCallLedger({ ...usGrossInput, startingCapital: 0 }),
    ).toEqual([]);
    expect(buildSimulatedCallLedger({ ...usGrossInput, calls: [] })).toEqual([]);
  });

  it("buildSimulatedCallLedger respects 'bullish' and 'high_conviction' subsets with exact compound parity", () => {
    const bullishInput = {
      calls: auditCalls,
      startingCapital: 25_000,
      positionSlicePct: 20 as const,
      includeFees: true,
      broker: "futu" as const,
      market: "us" as const,
      subset: "bullish" as const,
    };
    const bullishSim = computePaperEquitySimulation(bullishInput);
    const bullishLedger = buildSimulatedCallLedger(bullishInput);

    expect(bullishLedger.map((r) => r.ticker)).toEqual(["NVDA", "MSFT", "LLY"]);
    expect(bullishLedger[bullishLedger.length - 1].equityAfter).toBe(
      bullishSim.endingEquity,
    );

    const highConvInput = {
      ...bullishInput,
      subset: "high_conviction" as const,
    };
    const highConvSim = computePaperEquitySimulation(highConvInput);
    const highConvLedger = buildSimulatedCallLedger(highConvInput);

    expect(highConvLedger.map((r) => r.ticker)).toEqual([
      "NVDA",
      "TSLA",
      "LLY",
    ]);
    expect(highConvLedger.every((r) => r.isWin)).toBe(true);
    expect(highConvLedger[highConvLedger.length - 1].equityAfter).toBe(
      highConvSim.endingEquity,
    );
  });

  it("renders perf-sim-ledger-toggle collapsed by default, expands perf-sim-ledger newest-first with accurate rows, collapses cleanly, and fires playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PerformanceEquitySimulator calls={auditCalls} market="us" />);

    const toggleBtn = screen.getByTestId("perf-sim-ledger-toggle");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Inspect Simulated Calls (4)");
    expect(toggleBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(screen.queryByTestId("perf-sim-ledger")).not.toBeInTheDocument();

    // Expand ledger
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(toggleBtn).toHaveTextContent("Hide Simulated Calls (4)");

    const ledger = screen.getByTestId("perf-sim-ledger");
    expect(ledger).toBeInTheDocument();
    expect(ledger.className).toContain("bg-white");
    expect(ledger.className).toContain("dark:bg-[#161e2e]");
    expect(ledger.className).toContain("border-[var(--al-outline)]");
    expect(ledger.className).toContain("rounded-xl");
    expect(
      screen.queryByTestId("perf-sim-ledger-cap-note"),
    ).not.toBeInTheDocument();

    // Rows are newest-first: LLY (2026-12-14), TSLA (2026-12-10), MSFT (2026-12-05), NVDA (2026-12-01)
    const rows = within(ledger).getAllByTestId("perf-sim-ledger-row");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent("LLY");
    expect(rows[0]).toHaveTextContent("BUY");
    expect(rows[0]).toHaveTextContent("+6.0%");
    expect(rows[1]).toHaveTextContent("TSLA");
    expect(rows[1]).toHaveTextContent("BEARISH");
    expect(rows[1]).toHaveTextContent("+8.0%");
    expect(rows[2]).toHaveTextContent("MSFT");
    expect(rows[2]).toHaveTextContent("-5.0%");
    expect(rows[3]).toHaveTextContent("NVDA");
    expect(rows[3]).toHaveTextContent("BULLISH");
    expect(rows[3]).toHaveTextContent("+10.0%");
    expect(rows[3]).toHaveTextContent("+$200");
    expect(rows[3]).toHaveTextContent("$10,200");

    // Switching subset updates toggle count and expanded rows live
    fireEvent.click(screen.getByTestId("perf-sim-subset-bullish"));
    expect(toggleBtn).toHaveTextContent("Hide Simulated Calls (3)");
    expect(
      within(screen.getByTestId("perf-sim-ledger")).getAllByTestId(
        "perf-sim-ledger-row",
      ),
    ).toHaveLength(3);

    // Collapse cleanly and fire tick again
    const ticksBeforeCollapse = soundSpy.mock.calls.filter(
      ([kind]) => kind === "tick",
    ).length;
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Inspect Simulated Calls (3)");
    expect(screen.queryByTestId("perf-sim-ledger")).not.toBeInTheDocument();
    expect(
      soundSpy.mock.calls.filter(([kind]) => kind === "tick").length,
    ).toBe(ticksBeforeCollapse + 1);
  });

  it("caps the expanded ledger preview to the latest 12 calls newest-first and shows 'Showing latest 12 of N' when > 12", () => {
    const fifteenCalls: PerformanceCall[] = Array.from({ length: 15 }, (_, i) => {
      const n = i + 1;
      const day = String(n).padStart(2, "0");
      return makeCall({
        id: 700 + n,
        ticker: `TK${String(n).padStart(2, "0")}`,
        direction: n % 2 === 0 ? "BEARISH" : "BULLISH",
        conviction: 4,
        change_pct: n % 2 === 0 ? -4.0 : 5.0,
        excess_return_pct: 2.0,
        correct: true,
        created_at: `2026-12-${day}`,
        market: "us",
      });
    });

    render(<PerformanceEquitySimulator calls={fifteenCalls} market="us" />);

    const toggleBtn = screen.getByTestId("perf-sim-ledger-toggle");
    expect(toggleBtn).toHaveTextContent("Inspect Simulated Calls (15)");
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("Hide Simulated Calls (15)");

    const ledger = screen.getByTestId("perf-sim-ledger");
    expect(screen.getByTestId("perf-sim-ledger-cap-note")).toHaveTextContent(
      "Showing latest 12 of 15",
    );

    const rows = within(ledger).getAllByTestId("perf-sim-ledger-row");
    expect(rows).toHaveLength(12);
    expect(rows[0]).toHaveTextContent("TK15");
    expect(rows[11]).toHaveTextContent("TK04");
    expect(ledger.textContent).not.toContain("TK03");
    expect(ledger.textContent).not.toContain("TK01");
  });

  it("Hide $ privacy toggle masks dollar equity, P&L, alpha $, fees $, comparison strip $, and expanded ledger dollar columns with '••••' while preserving % and W/L counts + brushed-gold active styling", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PerformanceEquitySimulator calls={auditCalls} market="us" />);

    // Enable fees and expand ledger first so every dollar surface is active
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    const privacyBtn = screen.getByTestId("perf-sim-privacy-btn");
    const copyBtn = screen.getByTestId("perf-sim-copy-btn");
    expect(privacyBtn.parentElement).toBe(copyBtn.parentElement);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(privacyBtn.className).toContain("border-[var(--al-outline)]");
    expect(privacyBtn.className).toContain("bg-[var(--al-surface-card)]");

    // Pre-mask sanity: raw dollars visible
    expect(screen.getByTestId("perf-sim-equity-value").textContent).toMatch(
      /^\$10,\d{3}$/,
    );
    expect(screen.getByTestId("perf-sim-fees-readout").textContent).toMatch(
      /Est\. fees: \$\d+/,
    );

    // Click Hide $
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveTextContent("Show $");

    // Active brushed-gold high-contrast tokens
    expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("bg-[#fef9eb]");
    expect(privacyBtn.className).toContain("text-[#7c5a00]");
    expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");

    // All dollar surfaces masked with "••••" and zero "$" leaked
    const equityVal = screen.getByTestId("perf-sim-equity-value");
    expect(equityVal).toHaveTextContent("••••");
    expect(equityVal.textContent).not.toContain("$");

    const netReturn = screen.getByTestId("perf-sim-net-return");
    expect(netReturn.textContent).toMatch(/[+-]\d+\.\d%/);
    expect(netReturn).toHaveTextContent("••••");
    expect(netReturn.textContent).not.toContain("$");

    const alphaVal = screen.getByTestId("perf-sim-alpha-value");
    expect(alphaVal.textContent).toMatch(/[+-]\d+\.\d%/);
    const alphaPnl = screen.getByTestId("perf-sim-alpha-pnl");
    expect(alphaPnl).toHaveTextContent("•••• vs SPY");
    expect(alphaPnl.textContent).not.toContain("$");

    const drawdownVal = screen.getByTestId("perf-sim-drawdown-value");
    expect(drawdownVal.textContent).toMatch(/-?\d+\.\d%/);

    const winLossVal = screen.getByTestId("perf-sim-winloss-value");
    expect(winLossVal).toHaveTextContent("3W / 1L");
    expect(winLossVal).toHaveTextContent("(75%)");

    const feesReadout = screen.getByTestId("perf-sim-fees-readout");
    expect(feesReadout).toHaveTextContent("Est. fees: ••••");
    expect(feesReadout.textContent).not.toContain("$");

    const strip = screen.getByTestId("perf-sim-comparison-strip");
    expect(strip.textContent).toContain("••••");
    expect(strip.textContent).toMatch(/[+-]\d+\.\d%/);
    expect(strip.textContent).not.toContain("$");

    const ledger = screen.getByTestId("perf-sim-ledger");
    expect(ledger.textContent).not.toContain("$");
    const ledgerReturns = within(ledger).getAllByTestId(
      "perf-sim-ledger-return",
    );
    const ledgerPnls = within(ledger).getAllByTestId("perf-sim-ledger-pnl");
    const ledgerEquities = within(ledger).getAllByTestId(
      "perf-sim-ledger-equity",
    );
    expect(ledgerReturns).toHaveLength(4);
    for (const ret of ledgerReturns) {
      expect(ret.textContent).toMatch(/[+-]\d+\.\d%/);
    }
    for (const pnl of ledgerPnls) {
      expect(pnl).toHaveTextContent("••••");
    }
    for (const eq of ledgerEquities) {
      expect(eq).toHaveTextContent("Eq ••••");
    }

    // Click Show $ -> unmasks cleanly
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(screen.getByTestId("perf-sim-equity-value").textContent).toMatch(
      /^\$10,\d{3}$/,
    );
    expect(screen.getByTestId("perf-sim-fees-readout").textContent).toMatch(
      /Est\. fees: \$\d+/,
    );
    expect(screen.getByTestId("perf-sim-ledger").textContent).toContain("$");
  });

  it("Hide $ masks HKEX HK$ amounts across KPI tiles, comparison strip, fees, and expanded ledger without hiding % or ^HSI alpha", () => {
    const hkCalls: PerformanceCall[] = [
      makeCall({
        id: 801,
        ticker: "0700.HK",
        direction: "BULLISH",
        conviction: 5,
        change_pct: 8.0,
        excess_return_pct: 5.5,
        correct: true,
        created_at: "2026-12-01",
        market: "hk",
      }),
      makeCall({
        id: 802,
        ticker: "9988.HK",
        direction: "BEARISH",
        conviction: 4,
        change_pct: -5.0,
        excess_return_pct: -3.5,
        correct: true,
        created_at: "2026-12-06",
        market: "hk",
      }),
    ];

    render(<PerformanceEquitySimulator calls={hkCalls} market="hk" />);
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    fireEvent.click(screen.getByTestId("perf-sim-privacy-btn"));

    expect(screen.getByTestId("perf-sim-equity-value")).toHaveTextContent("••••");
    expect(screen.getByTestId("perf-sim-alpha-pnl")).toHaveTextContent(
      "•••• vs ^HSI",
    );
    expect(screen.getByTestId("perf-sim-fees-readout")).toHaveTextContent(
      "Est. fees: ••••",
    );
    expect(screen.getByTestId("perf-sim-winloss-value")).toHaveTextContent(
      "2W / 0L",
    );
    expect(
      screen.getByTestId("perf-sim-comparison-strip").textContent,
    ).not.toContain("HK$");
    expect(screen.getByTestId("perf-sim-ledger").textContent).not.toContain(
      "HK$",
    );
    expect(screen.getByTestId("perf-sim-ledger")).toHaveTextContent("0700.HK");
    expect(screen.getByTestId("perf-sim-ledger")).toHaveTextContent("+8.0%");
  });

  it("buildPaperEquityReportMarkdown & Copy Report respect hideMoney: true with [Hidden] and zero raw dollar totals leaked", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    // 1. Direct unit check — US with fees ON + hideMoney: true
    const usRes = computePaperEquitySimulation({
      calls: auditCalls,
      startingCapital: 25_000,
      positionSlicePct: 20,
      includeFees: true,
      broker: "futu",
      market: "us",
      subset: "all",
    });

    const maskedUsMd = buildPaperEquityReportMarkdown({
      result: usRes,
      market: "us",
      subset: "all",
      positionSlicePct: 20,
      includeFees: true,
      brokerLabel: "Futu / Moomoo",
      hideMoney: true,
    });

    expect(maskedUsMd).toContain("- **Starting Capital:** [Hidden]");
    expect(maskedUsMd).toContain(
      "- **Broker Fee Drag:** Included (Futu / Moomoo · Est. [Hidden])",
    );
    expect(maskedUsMd).toContain("| Ending Equity | [Hidden] |");
    expect(maskedUsMd).toMatch(/\| Net Return \| [+-]\d+\.\d% \|/);
    expect(maskedUsMd).toMatch(
      /\| Benchmark Return \(SPY\) \| [+-]\d+\.\d% \(\[Hidden\]\) \|/,
    );
    expect(maskedUsMd).toMatch(
      /\| Alpha vs SPY \| [+-]\d+\.\d% \(\[Hidden\]\) \|/,
    );
    expect(maskedUsMd).toContain("3W / 1L (75% · 4 scored calls)");
    expect(maskedUsMd).toMatch(/\| Max Drawdown \| -?\d+\.\d% \|/);
    // Zero raw currency signs or dollar totals leaked anywhere
    expect(maskedUsMd).not.toContain("$");
    expect(maskedUsMd).not.toContain("25,000");

    // 2. Direct unit check — HKEX with fees ON + hideMoney: true
    const hkRes = computePaperEquitySimulation({
      calls: [
        makeCall({
          id: 901,
          ticker: "0700.HK",
          direction: "BULLISH",
          conviction: 5,
          change_pct: 6.0,
          excess_return_pct: 4.0,
          correct: true,
          created_at: "2026-12-01",
          market: "hk",
        }),
      ],
      startingCapital: 100_000,
      positionSlicePct: 20,
      includeFees: true,
      broker: "ibkr",
      market: "hk",
      subset: "all",
    });
    const maskedHkMd = buildPaperEquityReportMarkdown({
      result: hkRes,
      market: "hk",
      subset: "all",
      positionSlicePct: 20,
      includeFees: true,
      brokerLabel: "IBKR",
      hideMoney: true,
    });
    expect(maskedHkMd).not.toContain("HK$");
    expect(maskedHkMd).not.toContain("$");
    expect(maskedHkMd).not.toContain("100,000");
    expect(maskedHkMd).toContain("[Hidden]");
    expect(maskedHkMd).toContain("1W / 0L (100% · 1 scored call)");

    // 3. Component integration — Hide $ ON -> Copy Report copies privacy-masked Markdown
    render(<PerformanceEquitySimulator calls={auditCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    fireEvent.click(screen.getByTestId("perf-sim-privacy-btn"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-copy-btn"));
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copied = copySpy.mock.calls[0][0];
    expect(copied).toContain("- **Starting Capital:** [Hidden]");
    expect(copied).toContain("| Ending Equity | [Hidden] |");
    expect(copied).toContain("Est. [Hidden]");
    expect(copied).not.toContain("$");
    expect(copied).not.toContain("10,000");
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, print:hidden controls, and ledger placement directly above perf-sim-disclaimer", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <PerformanceEquitySimulator calls={auditCalls} market="us" />,
    );

    fireEvent.click(screen.getByTestId("perf-sim-privacy-btn"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-copy-btn"));
    });

    // Zero .al-glass & zero backdrop-blur in DOM
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Zero duplicate literal "✓" anywhere in rendered simulator
    const card = screen.getByTestId("performance-equity-simulator");
    expect(card.textContent).not.toContain("✓");
    const copyBtn = screen.getByTestId("perf-sim-copy-btn");
    expect(copyBtn).toHaveTextContent("Copied Report");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    // Privacy button & ledger toggle both have print:hidden & al-print-hide
    expect(screen.getByTestId("perf-sim-privacy-btn")).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );
    expect(screen.getByTestId("perf-sim-ledger-toggle")).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );

    // Ledger section appears directly before perf-sim-disclaimer in DOM order
    const ledgerWrapper = screen.getByTestId("perf-sim-ledger-toggle")
      .parentElement;
    const disclaimer = screen.getByTestId("perf-sim-disclaimer");
    expect(ledgerWrapper?.nextElementSibling).toBe(disclaimer);

    // Source-level invariants: zero .al-glass, zero backdrop-blur, zero setState inside useEffect
    const simSource = fs.readFileSync(
      path.resolve(__dirname, "../components/PerformanceEquitySimulator.tsx"),
      "utf8",
    );
    expect(simSource).not.toMatch(/\bal-glass\b/);
    expect(simSource).not.toMatch(/\bbackdrop-blur\b/);
    const useEffectBlocks = simSource.match(/useEffect\s*\([\s\S]*?\n  \}\s*,/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });
});

// ── 6. Track 144C: Institutional Risk & Streak Diagnostics ───────────────────

describe("Track 144C: Institutional Risk & Streak Diagnostics", () => {
  const diagnosticCalls: PerformanceCall[] = [
    // #1 2026-12-01 BULLISH conv 5: +12.0% WIN
    makeCall({
      id: 9101,
      ticker: "NVDA",
      direction: "BULLISH",
      conviction: 5,
      change_pct: 12.0,
      excess_return_pct: 9.0,
      correct: true,
      created_at: "2026-12-01",
      market: "us",
    }),
    // #2 2026-12-03 BULLISH conv 3: -4.0% LOSS
    makeCall({
      id: 9102,
      ticker: "META",
      direction: "BULLISH",
      conviction: 3,
      change_pct: -4.0,
      excess_return_pct: -5.0,
      correct: false,
      created_at: "2026-12-03",
      market: "us",
    }),
    // #3 2026-12-05 BEARISH conv 4: stock -8.0% -> +8.0% WIN
    makeCall({
      id: 9103,
      ticker: "TSLA",
      direction: "BEARISH",
      conviction: 4,
      change_pct: -8.0,
      excess_return_pct: -6.0,
      correct: true,
      created_at: "2026-12-05",
      market: "us",
    }),
    // #4 2026-12-08 BULLISH conv 4: +4.0% WIN (streak W2)
    makeCall({
      id: 9104,
      ticker: "LLY",
      direction: "BULLISH",
      conviction: 4,
      change_pct: 4.0,
      excess_return_pct: 2.5,
      correct: true,
      created_at: "2026-12-08",
      market: "us",
    }),
    // #5 2026-12-10 BULLISH conv 2: -6.0% LOSS
    makeCall({
      id: 9105,
      ticker: "AMD",
      direction: "BULLISH",
      conviction: 2,
      change_pct: -6.0,
      excess_return_pct: -7.0,
      correct: false,
      created_at: "2026-12-10",
      market: "us",
    }),
  ];

  function makeLedgerRow(
    overrides: Partial<SimulatedCallLedgerRow>,
  ): SimulatedCallLedgerRow {
    return {
      id: 1,
      ticker: "NVDA",
      date: "2026-12-01",
      direction: "BULLISH",
      directionalReturnPct: 5.0,
      pnlContribution: 100,
      feeAmount: 0,
      equityAfter: 10_100,
      isWin: true,
      ...overrides,
    };
  }

  it("computePaperEquityRiskMetrics computes exact Profit Factor, Payoff Ratio, Avg Win/Loss %, Max Win/Loss Streaks, and Best/Worst Call for mixed trades", () => {
    const ledger: SimulatedCallLedgerRow[] = [
      makeLedgerRow({
        id: 1,
        ticker: "NVDA",
        date: "2026-12-01",
        directionalReturnPct: 14.2,
        pnlContribution: 284,
        isWin: true,
      }),
      makeLedgerRow({
        id: 2,
        ticker: "AMD",
        date: "2026-12-03",
        directionalReturnPct: -4.8,
        pnlContribution: -98.73,
        isWin: false,
      }),
      makeLedgerRow({
        id: 3,
        ticker: "MSFT",
        date: "2026-12-05",
        directionalReturnPct: -2.2,
        pnlContribution: -44.82,
        isWin: false,
      }),
      makeLedgerRow({
        id: 4,
        ticker: "TSLA",
        date: "2026-12-08",
        directionalReturnPct: 6.4,
        pnlContribution: 129.8,
        isWin: true,
      }),
      makeLedgerRow({
        id: 5,
        ticker: "LLY",
        date: "2026-12-10",
        directionalReturnPct: 3.4,
        pnlContribution: 69.84,
        isWin: true,
      }),
      makeLedgerRow({
        id: 6,
        ticker: "AAPL",
        date: "2026-12-12",
        directionalReturnPct: 1.6,
        pnlContribution: 33.1,
        isWin: true,
      }),
    ];

    const metrics = computePaperEquityRiskMetrics(ledger);

    // grossWinsPnl = 284 + 129.8 + 69.84 + 33.1 = 516.74
    // grossLossesAbs = 98.73 + 44.82 = 143.55
    // profitFactor = 516.74 / 143.55 = 3.5997 -> 3.6
    expect(metrics.allWins).toBe(false);
    expect(metrics.profitFactor).toBe(3.6);
    // avgWinPct = (14.2 + 6.4 + 3.4 + 1.6) / 4 = 25.6 / 4 = 6.4
    expect(metrics.avgWinPct).toBe(6.4);
    // avgLossPct = (-4.8 + -2.2) / 2 = -3.5
    expect(metrics.avgLossPct).toBe(-3.5);
    // payoffRatio = 6.4 / 3.5 = 1.82857 -> 1.83
    expect(metrics.payoffRatio).toBe(1.83);
    expect(metrics.maxConsecutiveWins).toBe(3);
    expect(metrics.maxConsecutiveLosses).toBe(2);
    expect(metrics.bestCall).toEqual({
      ticker: "NVDA",
      date: "2026-12-01",
      directionalReturnPct: 14.2,
      pnlContribution: 284,
    });
    expect(metrics.worstCall).toEqual({
      ticker: "AMD",
      date: "2026-12-03",
      directionalReturnPct: -4.8,
      pnlContribution: -98.73,
    });
  });

  it("computePaperEquityRiskMetrics handles all-wins gracefully with allWins: true and profitFactor: null (never NaN or Infinity)", () => {
    const ledger: SimulatedCallLedgerRow[] = [
      makeLedgerRow({
        id: 1,
        ticker: "NVDA",
        date: "2026-12-01",
        directionalReturnPct: 10.0,
        pnlContribution: 200,
        isWin: true,
      }),
      makeLedgerRow({
        id: 2,
        ticker: "LLY",
        date: "2026-12-05",
        directionalReturnPct: 4.0,
        pnlContribution: 81.6,
        isWin: true,
      }),
      makeLedgerRow({
        id: 3,
        ticker: "TSLA",
        date: "2026-12-09",
        directionalReturnPct: 7.0,
        pnlContribution: 143.94,
        isWin: true,
      }),
    ];

    const metrics = computePaperEquityRiskMetrics(ledger);

    expect(metrics.allWins).toBe(true);
    expect(metrics.profitFactor).toBeNull();
    expect(metrics.avgWinPct).toBe(7);
    expect(metrics.avgLossPct).toBeNull();
    expect(metrics.payoffRatio).toBeNull();
    expect(metrics.maxConsecutiveWins).toBe(3);
    expect(metrics.maxConsecutiveLosses).toBe(0);
    expect(metrics.bestCall?.ticker).toBe("NVDA");
    expect(metrics.bestCall?.directionalReturnPct).toBe(10);
    expect(metrics.worstCall?.ticker).toBe("LLY");
    expect(metrics.worstCall?.directionalReturnPct).toBe(4);
  });

  it("computePaperEquityRiskMetrics handles all-losses cleanly with profitFactor: 0 and allWins: false", () => {
    const ledger: SimulatedCallLedgerRow[] = [
      makeLedgerRow({
        id: 1,
        ticker: "9988.HK",
        date: "2026-12-01",
        directionalReturnPct: -5.5,
        pnlContribution: -1100,
        isWin: false,
      }),
      makeLedgerRow({
        id: 2,
        ticker: "0700.HK",
        date: "2026-12-04",
        directionalReturnPct: -2.5,
        pnlContribution: -494.5,
        isWin: false,
      }),
    ];

    const metrics = computePaperEquityRiskMetrics(ledger);

    expect(metrics.allWins).toBe(false);
    expect(metrics.profitFactor).toBe(0);
    expect(metrics.avgWinPct).toBeNull();
    expect(metrics.avgLossPct).toBe(-4);
    expect(metrics.payoffRatio).toBeNull();
    expect(metrics.maxConsecutiveWins).toBe(0);
    expect(metrics.maxConsecutiveLosses).toBe(2);
    expect(metrics.bestCall?.ticker).toBe("0700.HK");
    expect(metrics.bestCall?.directionalReturnPct).toBe(-2.5);
    expect(metrics.worstCall?.ticker).toBe("9988.HK");
    expect(metrics.worstCall?.directionalReturnPct).toBe(-5.5);
  });

  it("computePaperEquityRiskMetrics returns safe null/zero defaults for an empty ledger", () => {
    expect(computePaperEquityRiskMetrics([])).toEqual({
      profitFactor: null,
      allWins: false,
      avgWinPct: null,
      avgLossPct: null,
      payoffRatio: null,
      maxConsecutiveWins: 0,
      maxConsecutiveLosses: 0,
      bestCall: null,
      worstCall: null,
    });
  });

  it("computePaperEquityRiskMetrics guards flat 0% losses against division by zero and reflects fee-dragged P&L in profitFactor", () => {
    const flatLossLedger: SimulatedCallLedgerRow[] = [
      makeLedgerRow({
        id: 1,
        ticker: "NVDA",
        directionalReturnPct: 5.0,
        pnlContribution: 100,
        isWin: true,
      }),
      makeLedgerRow({
        id: 2,
        ticker: "META",
        directionalReturnPct: 0,
        pnlContribution: -4,
        feeAmount: 4,
        isWin: false,
      }),
    ];

    const flatMetrics = computePaperEquityRiskMetrics(flatLossLedger);
    expect(flatMetrics.avgWinPct).toBe(5);
    expect(flatMetrics.avgLossPct).toBe(0);
    expect(flatMetrics.payoffRatio).toBeNull();
    expect(flatMetrics.profitFactor).toBe(25);
    expect(flatMetrics.allWins).toBe(false);

    // Fee drag lowers profitFactor compared to gross paper simulation
    const grossLedger = buildSimulatedCallLedger({
      calls: diagnosticCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
    });
    const netLedger = buildSimulatedCallLedger({
      calls: diagnosticCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: true,
      broker: "futu",
      market: "us",
    });
    const grossMetrics = computePaperEquityRiskMetrics(grossLedger);
    const netMetrics = computePaperEquityRiskMetrics(netLedger);

    expect(grossMetrics.profitFactor).not.toBeNull();
    expect(netMetrics.profitFactor).not.toBeNull();
    expect(netMetrics.profitFactor!).toBeLessThan(grossMetrics.profitFactor!);
  });

  it("computePaperEquityRiskMetrics tracks global max win/loss streaks across alternating sequences", () => {
    const pattern: boolean[] = [
      true,
      true,
      false,
      false,
      false,
      true,
      true,
      true,
      true,
      false,
    ];
    const ledger: SimulatedCallLedgerRow[] = pattern.map((isWin, idx) =>
      makeLedgerRow({
        id: idx + 1,
        ticker: `T${idx + 1}`,
        date: `2026-12-${String(idx + 1).padStart(2, "0")}`,
        directionalReturnPct: isWin ? 3.0 : -2.0,
        pnlContribution: isWin ? 60 : -40,
        isWin,
      }),
    );

    const metrics = computePaperEquityRiskMetrics(ledger);
    expect(metrics.maxConsecutiveWins).toBe(4);
    expect(metrics.maxConsecutiveLosses).toBe(3);
  });

  it("renders perf-sim-risk-metrics-strip with all 4 solid editorial tiles below the primary KPI grid", () => {
    render(<PerformanceEquitySimulator calls={diagnosticCalls} market="us" />);

    const strip = screen.getByTestId("perf-sim-risk-metrics-strip");
    expect(strip).toBeInTheDocument();
    expect(strip.className).toContain("grid-cols-2");
    expect(strip.className).toContain("lg:grid-cols-4");

    const pfTile = screen.getByTestId("perf-sim-profit-factor");
    const payoffTile = screen.getByTestId("perf-sim-payoff-ratio");
    const streakTile = screen.getByTestId("perf-sim-streak");
    const extremesTile = screen.getByTestId("perf-sim-extremes");

    for (const tile of [pfTile, payoffTile, streakTile, extremesTile]) {
      expect(strip).toContainElement(tile);
      expect(tile.className).toContain("bg-slate-50");
      expect(tile.className).toContain("dark:bg-[#0f172a]");
      expect(tile.className).toContain("border-[var(--al-outline)]");
      expect(tile.className).toContain("min-w-0");
      expect(tile.className).not.toContain("al-glass");
      expect(tile.className).not.toContain("backdrop-blur");
    }

    // diagnosticCalls gross: wins (+12%, +8%, +4% -> avg +8.0%), losses (-4%, -6% -> avg -5.0%), payoff 1.60×
    expect(pfTile).toHaveTextContent("Profit Factor");
    expect(pfTile.textContent).toMatch(/\d+\.\d{2}×/);
    expect(payoffTile).toHaveTextContent("Payoff Ratio");
    expect(payoffTile).toHaveTextContent("1.60×");
    expect(payoffTile).toHaveTextContent("+8.0% / -5.0%");
    expect(streakTile).toHaveTextContent("Max Streaks");
    expect(streakTile).toHaveTextContent("W2 / L1");
    expect(streakTile).toHaveTextContent("Max win / loss streak");
    expect(extremesTile).toHaveTextContent("Best / Worst Call");
    expect(extremesTile).toHaveTextContent("NVDA +12.0%");
    expect(extremesTile).toHaveTextContent("AMD -6.0%");
  });

  it("hides perf-sim-risk-metrics-strip when 0 eligible calls match the active subset and restores it on All Calls", () => {
    const bearishOnly: PerformanceCall[] = [
      makeCall({
        id: 9201,
        ticker: "TSLA",
        direction: "BEARISH",
        conviction: 3,
        change_pct: -6.0,
        correct: true,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 9202,
        ticker: "NIO",
        direction: "BEARISH",
        conviction: 2,
        change_pct: 3.0,
        correct: false,
        created_at: "2026-12-05",
      }),
    ];

    render(<PerformanceEquitySimulator calls={bearishOnly} market="us" />);
    expect(screen.getByTestId("perf-sim-risk-metrics-strip")).toBeInTheDocument();

    // Switch to Bullish Only (0 matches) -> strip hides cleanly
    fireEvent.click(screen.getByTestId("perf-sim-subset-bullish"));
    expect(
      screen.queryByTestId("perf-sim-risk-metrics-strip"),
    ).not.toBeInTheDocument();

    // Reset back to All Calls -> strip reappears
    fireEvent.click(screen.getByTestId("perf-sim-empty-reset-btn"));
    expect(screen.getByTestId("perf-sim-risk-metrics-strip")).toBeInTheDocument();
  });

  it("styles Profit Factor across emerald (>=1.5 and all-wins ∞), brushed-gold (1.0–1.49), and rose (<1.0)", () => {
    // 1. All wins -> ∞ + All wins + emerald
    const allWinCalls: PerformanceCall[] = [
      makeCall({
        id: 9301,
        ticker: "NVDA",
        direction: "BULLISH",
        change_pct: 8.0,
        correct: true,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 9302,
        ticker: "LLY",
        direction: "BULLISH",
        change_pct: 4.0,
        correct: true,
        created_at: "2026-12-05",
      }),
    ];
    const { rerender } = render(
      <PerformanceEquitySimulator calls={allWinCalls} market="us" />,
    );
    let pfTile = screen.getByTestId("perf-sim-profit-factor");
    expect(pfTile).toHaveTextContent("∞");
    expect(pfTile).toHaveTextContent("All wins");
    expect(pfTile.textContent).not.toContain("NaN");
    expect(pfTile.textContent).not.toContain("Infinity");
    expect(pfTile.innerHTML).toContain("text-emerald-700");

    // 2. Brushed-gold band (1.0–1.49): +6% win vs -5% loss -> PF ≈ 1.19×
    const goldCalls: PerformanceCall[] = [
      makeCall({
        id: 9303,
        ticker: "NVDA",
        direction: "BULLISH",
        change_pct: 6.0,
        correct: true,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 9304,
        ticker: "AMD",
        direction: "BULLISH",
        change_pct: -5.0,
        correct: false,
        created_at: "2026-12-05",
      }),
    ];
    rerender(<PerformanceEquitySimulator calls={goldCalls} market="us" />);
    pfTile = screen.getByTestId("perf-sim-profit-factor");
    expect(pfTile).toHaveTextContent("1.19×");
    expect(pfTile.innerHTML).toContain("text-[#9a6f00]");
    expect(pfTile.innerHTML).toContain("dark:text-[#f5d57a]");

    // 3. Rose band (<1.0): +2% win vs -6% loss -> PF ≈ 0.33×
    const roseCalls: PerformanceCall[] = [
      makeCall({
        id: 9305,
        ticker: "NVDA",
        direction: "BULLISH",
        change_pct: 2.0,
        correct: true,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 9306,
        ticker: "AMD",
        direction: "BULLISH",
        change_pct: -6.0,
        correct: false,
        created_at: "2026-12-05",
      }),
    ];
    rerender(<PerformanceEquitySimulator calls={roseCalls} market="us" />);
    pfTile = screen.getByTestId("perf-sim-profit-factor");
    expect(pfTile).toHaveTextContent("0.33×");
    expect(pfTile.innerHTML).toContain("text-rose-700");
  });

  it("highlights maxConsecutiveLosses >= 3 in amber (L3) and rose (L4+)", () => {
    const threeLossCalls: PerformanceCall[] = [
      makeCall({ id: 9401, ticker: "A", direction: "BULLISH", change_pct: 5.0, correct: true, created_at: "2026-12-01" }),
      makeCall({ id: 9402, ticker: "B", direction: "BULLISH", change_pct: -3.0, correct: false, created_at: "2026-12-02" }),
      makeCall({ id: 9403, ticker: "C", direction: "BULLISH", change_pct: -2.0, correct: false, created_at: "2026-12-03" }),
      makeCall({ id: 9404, ticker: "D", direction: "BULLISH", change_pct: -4.0, correct: false, created_at: "2026-12-04" }),
    ];

    const { rerender } = render(
      <PerformanceEquitySimulator calls={threeLossCalls} market="us" />,
    );
    let streakTile = screen.getByTestId("perf-sim-streak");
    expect(streakTile).toHaveTextContent("W1 / L3");
    expect(streakTile.innerHTML).toContain("text-amber-700");

    const fourLossCalls: PerformanceCall[] = [
      ...threeLossCalls,
      makeCall({ id: 9405, ticker: "E", direction: "BULLISH", change_pct: -5.0, correct: false, created_at: "2026-12-05" }),
    ];
    rerender(<PerformanceEquitySimulator calls={fourLossCalls} market="us" />);
    streakTile = screen.getByTestId("perf-sim-streak");
    expect(streakTile).toHaveTextContent("W1 / L4");
    expect(streakTile.innerHTML).toContain("text-rose-700");
  });

  it("recalculates all 4 diagnostic tiles live when toggling Bullish Only, High Conv ≥4, Slice %, and Include Fees", () => {
    render(<PerformanceEquitySimulator calls={diagnosticCalls} market="us" />);

    const pfTile = screen.getByTestId("perf-sim-profit-factor");
    const payoffTile = screen.getByTestId("perf-sim-payoff-ratio");
    const streakTile = screen.getByTestId("perf-sim-streak");
    const extremesTile = screen.getByTestId("perf-sim-extremes");

    // Baseline All Calls (Gross)
    const grossAllPf = pfTile.textContent;
    expect(payoffTile).toHaveTextContent("1.60×");
    expect(streakTile).toHaveTextContent("W2 / L1");
    expect(extremesTile).toHaveTextContent("NVDA +12.0%");
    expect(extremesTile).toHaveTextContent("AMD -6.0%");

    // 1. Toggle Include Fees ON -> profitFactor decreases live due to broker fee drag
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    const netAllPf = pfTile.textContent;
    expect(netAllPf).not.toBe(grossAllPf);

    // 2. Toggle Slice 10% (with fees ON) -> fixed per-trade fee drag alters profitFactor
    fireEvent.click(screen.getByTestId("perf-sim-slice-10"));
    const netSlice10Pf = pfTile.textContent;
    expect(netSlice10Pf).not.toBe(netAllPf);

    // Reset fees OFF and slice 20%
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    fireEvent.click(screen.getByTestId("perf-sim-slice-20"));

    // 3. Toggle Bullish Only (excludes TSLA BEARISH +8.0%) -> avgWin drops from +8.0% to +8.0% (12 & 4 -> 8.0), streak W1 / L1
    fireEvent.click(screen.getByTestId("perf-sim-subset-bullish"));
    expect(streakTile).toHaveTextContent("W1 / L1");
    expect(pfTile.textContent).not.toBe(grossAllPf);

    // 4. Toggle High Conv ≥4 (NVDA +12%, TSLA +8%, LLY +4% -> ALL WINS!) -> ∞ / All wins, W3 / L0, worst call LLY +4.0%
    fireEvent.click(screen.getByTestId("perf-sim-subset-high_conviction"));
    expect(pfTile).toHaveTextContent("∞");
    expect(pfTile).toHaveTextContent("All wins");
    expect(payoffTile).toHaveTextContent("—");
    expect(payoffTile).toHaveTextContent("+8.0% / —");
    expect(streakTile).toHaveTextContent("W3 / L0");
    expect(extremesTile).toHaveTextContent("NVDA +12.0%");
    expect(extremesTile).toHaveTextContent("LLY +4.0%");
  });

  it("updates diagnostics live when switching between US and HKEX markets including HK tickers and HKEX stamp duty drag", () => {
    const hkCalls: PerformanceCall[] = [
      makeCall({
        id: 9501,
        ticker: "0700.HK",
        direction: "BULLISH",
        conviction: 5,
        change_pct: 9.5,
        correct: true,
        created_at: "2026-12-01",
        market: "hk",
      }),
      makeCall({
        id: 9502,
        ticker: "9988.HK",
        direction: "BULLISH",
        conviction: 4,
        change_pct: -4.8,
        correct: false,
        created_at: "2026-12-05",
        market: "hk",
      }),
    ];

    const { rerender } = render(
      <PerformanceEquitySimulator calls={diagnosticCalls} market="us" />,
    );
    expect(screen.getByTestId("perf-sim-extremes")).toHaveTextContent(
      "NVDA +12.0%",
    );

    rerender(<PerformanceEquitySimulator calls={hkCalls} market="hk" />);
    expect(screen.getByTestId("perf-sim-extremes")).toHaveTextContent(
      "0700.HK +9.5%",
    );
    expect(screen.getByTestId("perf-sim-extremes")).toHaveTextContent(
      "9988.HK -4.8%",
    );
    expect(screen.getByTestId("perf-sim-payoff-ratio")).toHaveTextContent(
      "1.98×",
    );

    const hkGrossPf = screen.getByTestId("perf-sim-profit-factor").textContent;
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    expect(screen.getByTestId("perf-sim-profit-factor").textContent).not.toBe(
      hkGrossPf,
    );
  });

  it("keeps all 4 risk diagnostic tiles 100% readable with zero raw dollar leaks when Hide $ privacy mask is active (US & HK)", () => {
    const hkCalls: PerformanceCall[] = [
      makeCall({
        id: 9601,
        ticker: "0700.HK",
        direction: "BULLISH",
        change_pct: 10.0,
        correct: true,
        created_at: "2026-12-01",
        market: "hk",
      }),
      makeCall({
        id: 9602,
        ticker: "9988.HK",
        direction: "BULLISH",
        change_pct: -5.0,
        correct: false,
        created_at: "2026-12-05",
        market: "hk",
      }),
    ];

    const { rerender } = render(
      <PerformanceEquitySimulator calls={diagnosticCalls} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-privacy-btn"));

    // Equity is masked, but all 4 risk diagnostic tiles remain fully readable with ZERO "$"
    expect(screen.getByTestId("perf-sim-equity-value")).toHaveTextContent("••••");
    const strip = screen.getByTestId("perf-sim-risk-metrics-strip");
    expect(strip.textContent).not.toContain("$");
    expect(strip.textContent).not.toContain("••••");
    expect(screen.getByTestId("perf-sim-profit-factor").textContent).toMatch(
      /\d+\.\d{2}×/,
    );
    expect(screen.getByTestId("perf-sim-payoff-ratio")).toHaveTextContent(
      "1.60×",
    );
    expect(screen.getByTestId("perf-sim-payoff-ratio")).toHaveTextContent(
      "+8.0% / -5.0%",
    );
    expect(screen.getByTestId("perf-sim-streak")).toHaveTextContent("W2 / L1");
    expect(screen.getByTestId("perf-sim-extremes")).toHaveTextContent(
      "NVDA +12.0%",
    );
    expect(screen.getByTestId("perf-sim-extremes")).toHaveTextContent(
      "AMD -6.0%",
    );

    // HK market under Hide $ -> zero "HK$" or "$" in strip
    rerender(<PerformanceEquitySimulator calls={hkCalls} market="hk" />);
    const hkStrip = screen.getByTestId("perf-sim-risk-metrics-strip");
    expect(hkStrip.textContent).not.toContain("HK$");
    expect(hkStrip.textContent).not.toContain("$");
    expect(hkStrip).toHaveTextContent("0700.HK +10.0%");
    expect(hkStrip).toHaveTextContent("9988.HK -5.0%");
  });

  it("buildPaperEquityReportMarkdown preserves 100% backward compatibility when riskMetrics is omitted, null, or eligibleCount is 0", () => {
    const res = computePaperEquitySimulation({
      calls: diagnosticCalls,
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
    });

    const mdOmitted = buildPaperEquityReportMarkdown({
      result: res,
      market: "us",
      subset: "all",
      positionSlicePct: 20,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
    });
    const mdNull = buildPaperEquityReportMarkdown({
      result: res,
      market: "us",
      subset: "all",
      positionSlicePct: 20,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
      riskMetrics: null,
    });

    expect(mdOmitted).toBe(mdNull);
    expect(mdOmitted).not.toContain("## Risk & Streak Diagnostics");
    expect(mdOmitted).not.toContain("Profit Factor");

    // Empty eligibleCount with riskMetrics provided -> does not append diagnostics table
    const emptyRes = computePaperEquitySimulation({
      calls: [],
      startingCapital: 10_000,
      positionSlicePct: 20,
      includeFees: false,
      broker: "futu",
      market: "us",
    });
    const emptyMetrics = computePaperEquityRiskMetrics([]);
    const mdEmpty = buildPaperEquityReportMarkdown({
      result: emptyRes,
      market: "us",
      subset: "all",
      positionSlicePct: 20,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
      riskMetrics: emptyMetrics,
    });
    expect(mdEmpty).not.toContain("## Risk & Streak Diagnostics");
  });

  it("buildPaperEquityReportMarkdown appends privacy-safe Risk & Streak Diagnostics table for mixed trades and all-wins when riskMetrics is provided", () => {
    const simInput = {
      calls: diagnosticCalls,
      startingCapital: 25_000,
      positionSlicePct: 20 as const,
      includeFees: false,
      broker: "futu" as const,
      market: "us" as const,
    };
    const res = computePaperEquitySimulation(simInput);
    const ledger = buildSimulatedCallLedger(simInput);
    const metrics = computePaperEquityRiskMetrics(ledger);

    const md = buildPaperEquityReportMarkdown({
      result: res,
      market: "us",
      subset: "all",
      positionSlicePct: 20,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
      hideMoney: true,
      riskMetrics: metrics,
    });

    expect(md).toContain("## Risk & Streak Diagnostics");
    expect(md).toContain(`| Profit Factor | ${metrics.profitFactor!.toFixed(2)}× |`);
    expect(md).toContain(
      "| Payoff Ratio (Avg Win / Loss) | 1.60× (+8.0% / -5.0%) |",
    );
    expect(md).toContain("| Max Win / Loss Streak | W2 / L1 |");
    expect(md).toContain("| Best / Worst Call | NVDA +12.0% / AMD -6.0% |");
    expect(md).not.toContain("$");

    // All-wins subset -> formats Profit Factor as ∞ (All wins)
    const highConvInput = { ...simInput, subset: "high_conviction" as const };
    const hcRes = computePaperEquitySimulation(highConvInput);
    const hcMetrics = computePaperEquityRiskMetrics(
      buildSimulatedCallLedger(highConvInput),
    );
    const hcMd = buildPaperEquityReportMarkdown({
      result: hcRes,
      market: "us",
      subset: "high_conviction",
      positionSlicePct: 20,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
      riskMetrics: hcMetrics,
    });
    expect(hcMd).toContain("| Profit Factor | ∞ (All wins) |");
    expect(hcMd).toContain("| Payoff Ratio (Avg Win / Loss) | — (+8.0% / —) |");
    expect(hcMd).toContain("| Max Win / Loss Streak | W3 / L0 |");
    expect(hcMd).toContain("| Best / Worst Call | NVDA +12.0% / LLY +4.0% |");
  });

  it("syncs live Risk & Streak Diagnostics into clipboard Markdown via Copy Report across subsets, fees, and Hide $ mode", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<PerformanceEquitySimulator calls={diagnosticCalls} market="us" />);

    // Copy on All Calls + Hide $ ON -> includes diagnostics & zero "$"
    fireEvent.click(screen.getByTestId("perf-sim-privacy-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-copy-btn"));
    });

    const copiedMasked = copySpy.mock.calls.at(-1)?.[0] ?? "";
    expect(copiedMasked).toContain("## Risk & Streak Diagnostics");
    expect(copiedMasked).toContain("1.60× (+8.0% / -5.0%)");
    expect(copiedMasked).toContain("W2 / L1");
    expect(copiedMasked).toContain("NVDA +12.0% / AMD -6.0%");
    expect(copiedMasked).not.toContain("$");

    // Switch to High Conv ≥4 -> Copy Report updates live to ∞ (All wins) & W3 / L0
    fireEvent.click(screen.getByTestId("perf-sim-subset-high_conviction"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-copy-btn"));
    });

    const copiedHighConv = copySpy.mock.calls.at(-1)?.[0] ?? "";
    expect(copiedHighConv).toContain("## Risk & Streak Diagnostics");
    expect(copiedHighConv).toContain("| Profit Factor | ∞ (All wins) |");
    expect(copiedHighConv).toContain("| Max Win / Loss Streak | W3 / L0 |");
    expect(copiedHighConv).not.toContain("$");
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, and DOM placement right below primary equity KPI grid", () => {
    const { container } = render(
      <PerformanceEquitySimulator calls={diagnosticCalls} market="us" />,
    );

    const primaryKpiGrid =
      screen.getByTestId("perf-sim-kpi-equity").parentElement;
    const riskStrip = screen.getByTestId("perf-sim-risk-metrics-strip");
    const comparisonStrip = screen.getByTestId("perf-sim-comparison-strip");
    const ledgerWrapper = screen.getByTestId("perf-sim-ledger-toggle")
      .parentElement;
    const disclaimer = screen.getByTestId("perf-sim-disclaimer");

    // Placed right below primary KPI grid and above comparison/ledger/footer
    expect(primaryKpiGrid?.nextElementSibling).toBe(riskStrip);
    expect(riskStrip.nextElementSibling).toBe(comparisonStrip);
    expect(ledgerWrapper?.nextElementSibling).toBe(disclaimer);

    // Zero .al-glass, zero backdrop-blur, zero literal "✓"
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(riskStrip.textContent).not.toContain("✓");

    const simSource = fs.readFileSync(
      path.resolve(__dirname, "../components/PerformanceEquitySimulator.tsx"),
      "utf8",
    );
    expect(simSource).not.toMatch(/\bal-glass\b/);
    expect(simSource).not.toMatch(/\bbackdrop-blur\b/);
  });
});
