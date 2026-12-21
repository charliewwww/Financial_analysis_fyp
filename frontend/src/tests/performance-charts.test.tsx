import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  BaselineComparisonChart,
  CalibrationPlot,
  EquityCurveChart,
  formatChartDate,
  formatPaperEquityValue,
  OutcomeStreakRibbon,
} from "@/components/PerformanceCharts";
import { MarketProvider } from "@/lib/market-context";
import type { PerformanceCall, PerformanceReport } from "@/lib/api";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/performance",
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchPerformance: vi.fn(),
    resolveOutcomes: vi.fn(),
  };
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.clearAllMocks();
});

// ── formatChartDate ──────────────────────────────────────────────────────────

describe("formatChartDate", () => {
  it("formats ISO dates deterministically in en-US without timezone drift", () => {
    expect(formatChartDate("2026-12-11")).toBe("Dec 11, 2026");
    expect(formatChartDate("2026-12-11", { includeYear: false })).toBe("Dec 11");
    expect(formatChartDate(null)).toBe("Start");
  });
});

// ── 1. EquityCurveChart ──────────────────────────────────────────────────────

describe("EquityCurveChart", () => {
  const risingPoints = [
    { date: null, equity: 1.0 },
    { date: "2026-12-04", equity: 1.032 },
    { date: "2026-12-11", equity: 1.084 },
  ];

  it("renders responsive 640x180 SVG, 1.00x breakeven line, emerald stroke when >= 1, and interactive hover readout", () => {
    render(<EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} />);

    const wrapper = screen.getByTestId("equity-curve-chart");
    expect(wrapper).toHaveAttribute("data-polarity", "positive");

    const svg = screen.getByRole("img", {
      name: /House paper equity curve across 3 points, ending at 1\.084x \(\+8\.4%\)/i,
    });
    expect(svg).toHaveAttribute("viewBox", "0 0 640 180");
    expect(svg.getAttribute("class")).toContain("w-full");
    expect(svg.getAttribute("class")).toContain("h-44");

    const breakeven = screen.getByTestId("equity-breakeven-line");
    expect(breakeven).toHaveAttribute("stroke-dasharray", "4 4");
    expect(screen.getByText("1.00×")).toBeInTheDocument();

    const path = screen.getByTestId("equity-curve-path");
    expect(path).toHaveAttribute("stroke", "var(--al-bullish)");
    expect(screen.getByTestId("equity-start-marker")).toBeInTheDocument();
    expect(screen.getByTestId("equity-end-marker")).toBeInTheDocument();
    expect(screen.getByText("Max DD 2.4%")).toBeInTheDocument();

    // Default live readout displays ending point in en-US
    const readout = screen.getByTestId("equity-curve-readout");
    expect(readout).toHaveTextContent("Dec 11, 2026 · +8.4% · 1.084×");

    // Hovering an earlier point updates both live readout and floating readout
    const midHit = screen.getByTestId("equity-point-1");
    fireEvent.mouseEnter(midHit);
    expect(readout).toHaveTextContent("Dec 4, 2026 · +3.2% · 1.032×");
    const floating = screen.getByTestId("equity-floating-readout");
    expect(floating).toHaveTextContent("Dec 4, 2026 · +3.2% · 1.032×");

    // Leaving resets readout back to ending point and hides floating overlay
    fireEvent.mouseLeave(svg);
    expect(readout).toHaveTextContent("Dec 11, 2026 · +8.4% · 1.084×");
    expect(screen.queryByTestId("equity-floating-readout")).not.toBeInTheDocument();

    // Keyboard focus on Start point updates readout, blur resets it
    const startHit = screen.getByTestId("equity-point-0");
    fireEvent.focus(startHit);
    expect(readout).toHaveTextContent("Start · 0.0% · 1.000×");
    fireEvent.blur(startHit);
    expect(readout).toHaveTextContent("Dec 11, 2026 · +8.4% · 1.084×");
  });

  it("uses crimson stroke when ending equity is below 1.00", () => {
    render(
      <EquityCurveChart
        points={[
          { date: null, equity: 1.0 },
          { date: "2026-12-11", equity: 0.945 },
        ]}
        maxDrawdownPct={5.5}
      />,
    );

    expect(screen.getByTestId("equity-curve-chart")).toHaveAttribute(
      "data-polarity",
      "negative",
    );
    expect(screen.getByTestId("equity-curve-path")).toHaveAttribute(
      "stroke",
      "var(--al-bearish)",
    );
    expect(screen.getByTestId("equity-curve-readout")).toHaveTextContent(
      "Dec 11, 2026 · -5.5% · 0.945×",
    );
  });

  it("handles < 2 points gracefully with calm placeholders", () => {
    const { rerender } = render(<EquityCurveChart points={[]} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      /Awaiting scored house calls/i,
    );

    rerender(<EquityCurveChart points={[{ date: null, equity: 1.0 }]} />);
    expect(screen.getByRole("status")).toHaveTextContent("Start · 0.0% · 1.000×");
    expect(screen.getByRole("status")).toHaveTextContent(
      /Awaiting additional scored house calls/i,
    );
  });

  it("defaults to 1.00× multiplier without paper balance or disclaimer until a capital lens is selected", () => {
    render(<EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} />);

    const toggle = screen.getByTestId("equity-capital-toggle");
    expect(toggle).toBeInTheDocument();
    expect(screen.getByTestId("equity-capital-multiplier")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("equity-capital-multiplier")).toHaveTextContent("1.00×");
    expect(screen.getByTestId("equity-capital-10000")).toHaveTextContent("$10k");
    expect(screen.getByTestId("equity-capital-25000")).toHaveTextContent("$25k");
    expect(screen.queryByTestId("equity-paper-balance")).not.toBeInTheDocument();
    expect(screen.queryByTestId("equity-paper-disclaimer")).not.toBeInTheDocument();
    expect(screen.getByTestId("equity-curve-readout")).toHaveTextContent(
      "Dec 11, 2026 · +8.4% · 1.084×",
    );
  });

  it("simulates US $10k and $25k paper balances, live hover tooltip P&L, and transparent disclaimer", () => {
    render(<EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} market="us" />);

    const svg = screen.getByRole("img");
    const btn10k = screen.getByTestId("equity-capital-10000");
    const btn25k = screen.getByTestId("equity-capital-25000");
    const btnMult = screen.getByTestId("equity-capital-multiplier");

    fireEvent.click(btn10k);
    expect(btn10k).toHaveAttribute("aria-pressed", "true");
    expect(btnMult).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "$10,840 (+$840 · +8.4%)",
    );
    expect(screen.getByTestId("equity-paper-disclaimer")).toHaveTextContent(
      "Hypothetical equal-weight paper simulation on resolved calls · excludes commissions & slippage · not financial advice.",
    );

    // Hovering an earlier point updates both top paper balance and SVG floating tooltip
    fireEvent.mouseEnter(screen.getByTestId("equity-point-1"));
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "$10,320 (+$320 · +3.2%)",
    );
    expect(screen.getByTestId("equity-floating-readout")).toHaveTextContent(
      "Dec 4, 2026 · $10,320 (+$320 · +3.2%)",
    );
    fireEvent.mouseLeave(svg);
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "$10,840 (+$840 · +8.4%)",
    );

    // Switching to $25k recalculates exact ending balance and P&L
    fireEvent.click(btn25k);
    expect(btn25k).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "$27,100 (+$2,100 · +8.4%)",
    );
    expect(screen.getByTestId("equity-paper-disclaimer")).toBeInTheDocument();

    // Returning to 1.00× restores default multiplier readout and hides disclaimer
    fireEvent.click(btnMult);
    expect(btnMult).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("equity-paper-balance")).not.toBeInTheDocument();
    expect(screen.queryByTestId("equity-paper-disclaimer")).not.toBeInTheDocument();
    expect(screen.getByTestId("equity-curve-readout")).toHaveTextContent(
      "Dec 11, 2026 · +8.4% · 1.084×",
    );
  });

  it("renders HK$100k and HK$250k presets in market='hk', computes HK$ paper balances, and resets on market switch", () => {
    const { rerender } = render(
      <EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} market="hk" />,
    );

    const btn100k = screen.getByTestId("equity-capital-100000");
    const btn250k = screen.getByTestId("equity-capital-250000");
    expect(btn100k).toHaveTextContent("HK$100k");
    expect(btn250k).toHaveTextContent("HK$250k");
    expect(screen.queryByTestId("equity-capital-10000")).not.toBeInTheDocument();
    expect(screen.queryByTestId("equity-capital-25000")).not.toBeInTheDocument();

    fireEvent.click(btn100k);
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "HK$108,400 (+HK$8,400 · +8.4%)",
    );
    expect(screen.getByTestId("equity-paper-disclaimer")).toBeInTheDocument();

    fireEvent.click(btn250k);
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "HK$271,000 (+HK$21,000 · +8.4%)",
    );

    // Hovering updates floating tooltip in HK$
    fireEvent.mouseEnter(screen.getByTestId("equity-point-1"));
    expect(screen.getByTestId("equity-floating-readout")).toHaveTextContent(
      "Dec 4, 2026 · HK$258,000 (+HK$8,000 · +3.2%)",
    );

    // Switching market to US smoothly resets back to 1.00× default with US presets
    rerender(
      <EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} market="us" />,
    );
    expect(screen.getByTestId("equity-capital-multiplier")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("equity-capital-10000")).toBeInTheDocument();
    expect(screen.queryByTestId("equity-paper-balance")).not.toBeInTheDocument();
    expect(screen.queryByTestId("equity-paper-disclaimer")).not.toBeInTheDocument();
  });

  it("formats negative paper P&L accurately under formatPaperEquityValue and drawdown curves", () => {
    expect(formatPaperEquityValue(1.043, null, "us")).toEqual({
      primary: "1.04×",
      deltaLabel: "+4.3%",
    });
    expect(formatPaperEquityValue(1.043, 10_000, "us")).toEqual({
      primary: "$10,430",
      deltaLabel: "+$430 · +4.3%",
    });
    expect(formatPaperEquityValue(1.043, 100_000, "hk")).toEqual({
      primary: "HK$104,300",
      deltaLabel: "+HK$4,300 · +4.3%",
    });
    expect(formatPaperEquityValue(0.945, 10_000, "us")).toEqual({
      primary: "$9,450",
      deltaLabel: "-$550 · -5.5%",
    });
    expect(formatPaperEquityValue(1.0, 100_000, "hk")).toEqual({
      primary: "HK$100,000",
      deltaLabel: "HK$0 · 0.0%",
    });

    render(
      <EquityCurveChart
        points={[
          { date: null, equity: 1.0 },
          { date: "2026-12-11", equity: 0.945 },
        ]}
        maxDrawdownPct={5.5}
        market="hk"
      />,
    );

    fireEvent.click(screen.getByTestId("equity-capital-100000"));
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "HK$94,500 (-HK$5,500 · -5.5%)",
    );
  });
});

// ── 2. BaselineComparisonChart ───────────────────────────────────────────────

describe("BaselineComparisonChart", () => {
  it("renders bullet bars, 50% coin-flip guide, Wilson 95% CI whisker, delta badge, and significant pill", () => {
    render(
      <BaselineComparisonChart
        activeHitRate={0.75}
        overallHitRate={0.68}
        wilsonLow={0.58}
        wilsonHigh={0.87}
        baselines={{ coin_flip: 0.5, always_up: 0.56, momentum: 0.52 }}
        significant
        meaningful
      />,
    );

    expect(screen.getByTestId("baseline-delta-badge")).toHaveTextContent(
      "+25.0 pp vs Coin Flip",
    );
    expect(screen.getByTestId("baseline-significance-pill")).toHaveTextContent(
      "Statistically significant",
    );

    expect(
      screen.getByRole("meter", { name: "MarketPulse Active Dir. Hit" }),
    ).toHaveAttribute("aria-valuenow", "75");
    expect(
      screen.getByRole("meter", { name: "Overall Hit (incl. hold)" }),
    ).toHaveAttribute("aria-valuenow", "68");
    expect(screen.getByRole("meter", { name: "Coin Flip (50%)" })).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
    expect(screen.getByRole("meter", { name: "Always-Bullish" })).toHaveAttribute(
      "aria-valuenow",
      "56",
    );
    expect(screen.getByRole("meter", { name: "Prior-1W Momentum" })).toHaveAttribute(
      "aria-valuenow",
      "52",
    );

    const guide = screen.getByTestId("coin-flip-guide");
    expect(guide.style.left).toBe("50%");

    const whisker = screen.getByTestId("wilson-ci-whisker");
    expect(whisker).toHaveAttribute(
      "aria-label",
      "Wilson 95% confidence interval 58.0% to 87.0%",
    );
    expect(whisker.style.left).toBe("58%");
    expect(whisker.style.width).toBe("29%");
  });

  it("renders honest 'Building sample' and handles missing hit rates/baselines", () => {
    const { rerender } = render(
      <BaselineComparisonChart
        activeHitRate={null}
        overallHitRate={null}
        baselines={{ coin_flip: 0.5, always_up: null, momentum: null }}
        significant={false}
        meaningful={false}
      />,
    );

    expect(screen.getByTestId("baseline-delta-badge")).toHaveTextContent(
      "Awaiting scored calls",
    );
    expect(screen.getByTestId("baseline-significance-pill")).toHaveTextContent(
      "Building sample",
    );
    expect(screen.queryByTestId("wilson-ci-whisker")).not.toBeInTheDocument();

    rerender(
      <BaselineComparisonChart
        activeHitRate={0.54}
        overallHitRate={0.54}
        baselines={{ coin_flip: 0.5, always_up: 0.51, momentum: 0.49 }}
        significant={false}
        meaningful
      />,
    );
    expect(screen.getByTestId("baseline-delta-badge")).toHaveTextContent(
      "+4.0 pp vs Coin Flip",
    );
    expect(screen.getByTestId("baseline-significance-pill")).toHaveTextContent(
      "Not yet significant",
    );
  });
});

// ── 3. CalibrationPlot ───────────────────────────────────────────────────────

describe("CalibrationPlot", () => {
  const sampleBuckets = [
    { bucket: "0.2-0.4", n: 5, avg_predicted: 0.31, actual_up_rate: 0.25 },
    { bucket: "0.6-0.8", n: 14, avg_predicted: 0.72, actual_up_rate: 0.78 },
    { bucket: "0.8-1.0", n: 8, avg_predicted: 0.88, actual_up_rate: 0.85 },
  ];

  it("renders reliability diagram, y=x diagonal, Brier badge, legend rows, and interactive node readout", () => {
    render(<CalibrationPlot buckets={sampleBuckets} brierScore={0.184} />);

    expect(
      screen.getByRole("img", {
        name: /Calibration reliability diagram across 3 probability buckets/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("calibration-perfect-line")).toHaveAttribute(
      "stroke-dasharray",
      "4 4",
    );
    expect(screen.getByTestId("calibration-brier-badge")).toHaveTextContent(
      "Brier 0.184",
    );

    // Compact legend rows rendered underneath
    expect(screen.getByText("0.2-0.4")).toBeInTheDocument();
    expect(screen.getByText("0.6-0.8")).toBeInTheDocument();
    expect(screen.getByText("0.8-1.0")).toBeInTheDocument();

    // Hovering a node updates the interactive readout
    const readout = screen.getByTestId("calibration-readout");
    expect(readout).toHaveTextContent(/Perfect calibration \(y = x\)/i);

    fireEvent.mouseEnter(screen.getByTestId("calibration-node-1"));
    expect(readout).toHaveTextContent(
      "Bucket 0.6-0.8 · Pred 72.0% · Realized 78.0% · n=14",
    );

    fireEvent.focus(screen.getByTestId("calibration-node-2"));
    expect(readout).toHaveTextContent(
      "Bucket 0.8-1.0 · Pred 88.0% · Realized 85.0% · n=8",
    );
  });

  it("renders graceful empty-state fallback when buckets array is empty", () => {
    render(<CalibrationPlot buckets={[]} brierScore={null} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      /Calibration starts once calls include a probability forecast/i,
    );
  });
});

// ── 4. OutcomeStreakRibbon ───────────────────────────────────────────────────

function makeCall(overrides: Partial<PerformanceCall> = {}): PerformanceCall {
  return {
    id: 1,
    source: "house",
    ticker: "NVDA",
    agent_name: null,
    direction: "BULLISH",
    conviction: 4,
    change_pct: 4.3,
    excess_return_pct: 2.1,
    correct: true,
    created_at: "2026-12-11",
    signal_card_id: 42,
    market: "us",
    ...overrides,
  };
}

describe("OutcomeStreakRibbon", () => {
  it("renders clickable blocks, tooltip format, signal links, current streak, and hit/miss/pending tally", () => {
    const calls: PerformanceCall[] = [
      makeCall({ id: 10, ticker: "AAPL", direction: "BUY", change_pct: null, correct: null, signal_card_id: 100 }),
      makeCall({ id: 9, ticker: "NVDA", direction: "BULLISH", change_pct: 4.3, correct: true, signal_card_id: 99 }),
      makeCall({ id: 8, ticker: "MSFT", direction: "BUY", change_pct: 2.1, correct: true, signal_card_id: 98 }),
      makeCall({ id: 7, ticker: "0700.HK", direction: "BEARISH", change_pct: 1.8, correct: false, signal_card_id: null }),
    ];

    render(<OutcomeStreakRibbon calls={calls} />);

    // Current streak ignores leading pending call and reports 2 Hit streak
    expect(screen.getByTestId("current-streak-badge")).toHaveTextContent("2 Hit streak");
    expect(screen.getByTestId("streak-tally")).toHaveTextContent("2 Hit");
    expect(screen.getByTestId("streak-tally")).toHaveTextContent("1 Miss");
    expect(screen.getByTestId("streak-tally")).toHaveTextContent("1 Pending");

    // Tooltip format and signal card links
    const nvdaLink = screen.getByRole("link", {
      name: "NVDA · BULLISH · +4.3% · HIT",
    });
    expect(nvdaLink).toHaveAttribute("href", "/signals/99");
    expect(nvdaLink).toHaveAttribute("title", "NVDA · BULLISH · +4.3% · HIT");

    const pendingLink = screen.getByRole("link", {
      name: "AAPL · BUY · PENDING",
    });
    expect(pendingLink).toHaveAttribute("href", "/signals/100");

    // Call without signal_card_id renders as non-link element with tooltip
    const hkBlock = screen.getByTitle("0700.HK · BEARISH · +1.8% · MISS");
    expect(hkBlock.tagName.toLowerCase()).toBe("span");

    // Hover readout displays en-US formatted date
    fireEvent.mouseEnter(nvdaLink);
    expect(screen.getByTestId("streak-hover-readout")).toHaveTextContent(
      "NVDA · BULLISH · +4.3% · HIT · Dec 11, 2026",
    );
  });

  it("caps displayed blocks at 24 calls and handles miss streaks and empty state", () => {
    const manyCalls = Array.from({ length: 30 }, (_, idx) =>
      makeCall({
        id: 100 - idx,
        ticker: `T${idx}`,
        correct: idx < 3 ? false : true,
        change_pct: idx < 3 ? -2.0 : 3.0,
        signal_card_id: 500 + idx,
      }),
    );

    const { rerender } = render(<OutcomeStreakRibbon calls={manyCalls} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(24);
    expect(screen.getByTestId("current-streak-badge")).toHaveTextContent("3 Miss streak");
    expect(screen.getByText("Showing 24 of 30")).toBeInTheDocument();

    rerender(<OutcomeStreakRibbon calls={[]} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      /No recent calls in this filter yet/i,
    );
  });

  it("uses composite source-id-index keys without duplicate-key warnings", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      render(
        <OutcomeStreakRibbon
          calls={[
            makeCall({ id: 7, source: "house", ticker: "NVDA", correct: true }),
            makeCall({ id: 7, source: "analyst", ticker: "NVDA", correct: false }),
          ]}
        />,
      );
      expect(screen.getAllByRole("listitem")).toHaveLength(2);
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});

// ── 5. PerformancePage Printable Audit Report ────────────────────────────────

function makePerformanceReport(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 24,
      scored: 20,
      pending: 4,
      correct: 16,
      directional_scored: 18,
      directional_correct: 15,
    },
    hit_rate: 0.8,
    directional_hit_rate: 15 / 18,
    directional_p_value: 0.004,
    wilson_low: 0.61,
    wilson_high: 0.94,
    p_value_vs_coin: 0.004,
    significant: true,
    avg_followed_return_pct: 3.25,
    median_followed_return_pct: 2.4,
    avg_excess_followed_pct: 1.9,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.54,
      momentum: 0.51,
      benchmark_avg_pct: 1.35,
    },
    brier_score: 0.17,
    information_coefficient: 0.24,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-11", equity: 1.064 },
    ],
    max_drawdown_pct: -1.4,
    sharpe: 1.65,
    turnover: 18,
    cost_per_correct_usd: null,
    estimated_cost_usd: null,
    alerts: [],
    latest: {},
    calls: [makeCall()],
    ...overrides,
  };
}

describe("PerformancePage Printable Track Record Audit", () => {
  it("renders Print / PDF beside Export CSV, triggers window.print(), and shows active market/horizon context in the print audit header", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    try {
      const { default: PerformancePage } = await import(
        "@/app/performance/page"
      );
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });

      const { unmount } = render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <PerformancePage />
          </MarketProvider>
        </QueryClientProvider>,
      );

      // Print / PDF button renders immediately beside Export CSV
      const csvBtn = await screen.findByTestId("performance-export-csv-btn");
      const printBtn = screen.getByTestId("performance-print-btn");
      expect(printBtn).toHaveClass("al-chip-btn");
      expect(printBtn).toHaveTextContent("Print / PDF");
      expect(csvBtn.nextElementSibling).toBe(printBtn);

      // Clicking Print / PDF calls window.print()
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Print audit header is hidden on screen and shown in print with active filters & metrics
      const printHeader = screen.getByTestId("performance-print-header");
      expect(printHeader).toHaveClass("hidden", "print:block");
      expect(printHeader).toHaveTextContent(
        "MarketPulse · Verified Track Record Audit",
      );
      expect(printHeader).toHaveTextContent("Market: US");
      expect(printHeader).toHaveTextContent("Horizon: All horizons");
      expect(printHeader).toHaveTextContent("Analyst: All analysts");
      expect(printHeader).toHaveTextContent(/Snapshot Date:\s*\d{4}-\d{2}-\d{2}/);
      expect(printHeader).toHaveTextContent("Hit Rate: 83.3%");
      expect(printHeader).toHaveTextContent("Avg Return: +3.25%");
      expect(printHeader).toHaveTextContent("Scored Signals: 20 (4 pending)");
      expect(printHeader).toHaveTextContent("Benchmark: SPY (+1.35%)");
      expect(printHeader).toHaveTextContent(
        "Zero-lookahead directional audit · Past simulated results do not guarantee future performance.",
      );

      // Interactive filter toolbar is cleanly hidden in print
      const filterRegion = screen.getByRole("region", {
        name: "Performance filters",
      });
      expect(filterRegion).toHaveClass("print:hidden");

      // Changing horizon & analyst updates the print header context live
      fireEvent.click(
        within(filterRegion).getByRole("button", { name: "Short · 5d" }),
      );
      fireEvent.change(
        within(filterRegion).getByRole("textbox", {
          name: "Filter by analyst name",
        }),
        { target: { value: "Supply Chain Analyst" } },
      );

      await waitFor(() => {
        expect(printHeader).toHaveTextContent("Horizon: Short · 5d");
        expect(printHeader).toHaveTextContent("Analyst: Supply Chain Analyst");
      });

      unmount();

      // Re-mount in HKEX market mode and verify HKEX + ^HSI print context
      window.localStorage.setItem("marketpulse-market", "hk");
      const hkQc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={hkQc}>
          <MarketProvider>
            <PerformancePage />
          </MarketProvider>
        </QueryClientProvider>,
      );

      const hkPrintHeader = await screen.findByTestId(
        "performance-print-header",
      );
      await waitFor(() => {
        expect(hkPrintHeader).toHaveTextContent("Market: HKEX");
        expect(hkPrintHeader).toHaveTextContent("Benchmark: ^HSI (+1.35%)");
      });
    } finally {
      printSpy.mockRestore();
    }
  });

  it("renders Copy Track Record (print:hidden) beside Print / PDF, copies structured Markdown reflecting active market/horizon & ticker attribution, flips to emerald ✓ Copied record, and handles clipboard fallback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const api = await import("@/lib/api");
    const usCalls: PerformanceCall[] = [
      makeCall({
        id: 11,
        ticker: "NVDA",
        change_pct: 6.0,
        excess_return_pct: 3.0,
        correct: true,
        market: "us",
      }),
      makeCall({
        id: 12,
        ticker: "NVDA",
        change_pct: 3.0,
        excess_return_pct: 1.5,
        correct: true,
        market: "us",
      }),
      makeCall({
        id: 13,
        ticker: "MSFT",
        change_pct: -1.5,
        excess_return_pct: -2.1,
        correct: false,
        market: "us",
      }),
      makeCall({
        id: 14,
        ticker: "MSFT",
        change_pct: null,
        excess_return_pct: null,
        correct: null,
        market: "us",
      }),
    ];
    const hkCalls: PerformanceCall[] = [
      makeCall({
        id: 21,
        ticker: "0700.HK",
        change_pct: 4.8,
        excess_return_pct: 2.6,
        correct: true,
        market: "hk",
      }),
    ];

    vi.mocked(api.fetchPerformance).mockImplementation(async (params) => {
      if (params?.market === "hk") {
        return makePerformanceReport({
          counts: {
            calls: 1,
            scored: 1,
            pending: 0,
            correct: 1,
            directional_scored: 1,
            directional_correct: 1,
          },
          hit_rate: 1,
          directional_hit_rate: 1,
          avg_followed_return_pct: 4.8,
          avg_excess_followed_pct: 2.6,
          calls: hkCalls,
        });
      }
      return makePerformanceReport({ calls: usCalls });
    });

    try {
      const { default: PerformancePage } = await import(
        "@/app/performance/page"
      );
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });

      const { unmount } = render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <PerformancePage />
          </MarketProvider>
        </QueryClientProvider>,
      );

      const printBtn = await screen.findByTestId("performance-print-btn");
      const copyBtn = screen.getByTestId("performance-copy-record-btn");
      expect(copyBtn).toHaveClass("al-chip-btn", "print:hidden");
      expect(copyBtn).toHaveTextContent("Copy Track Record");
      expect(copyBtn).not.toBeDisabled();
      expect(printBtn.nextElementSibling).toBe(copyBtn);

      // Select Short · 5d horizon filter before copying
      const filterRegion = screen.getByRole("region", {
        name: "Performance filters",
      });
      fireEvent.click(
        within(filterRegion).getByRole("button", { name: "Short · 5d" }),
      );

      await waitFor(() => {
        expect(api.fetchPerformance).toHaveBeenCalledWith(
          expect.objectContaining({ horizon: "5", market: "us" }),
        );
      });

      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(copyBtn).toHaveTextContent("✓ Copied record");
      });

      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      const usMarkdown = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(usMarkdown).toMatch(
        /^# MarketPulse Verified Track Record \(US · Short · 5d · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(usMarkdown).toContain("| Metric | Value |");
      expect(usMarkdown).toContain("| Scored Calls | 20 |");
      expect(usMarkdown).toContain("| Directional Hit Rate | 83.3% (15/18) |");
      expect(usMarkdown).toContain("| Avg Return | +3.25% |");
      expect(usMarkdown).toContain("| Avg Excess vs Benchmark | +1.90% (vs SPY) |");
      expect(usMarkdown).toContain("| Pending / Total | 4 pending / 24 total |");
      expect(usMarkdown).toContain(
        "| Ticker | Scored | Hit Rate | Avg Return | vs Benchmark |",
      );
      expect(usMarkdown).toContain(
        "| NVDA | 2 | 100.0% (2/2) | +4.50% | +2.25% (SPY) |",
      );
      expect(usMarkdown).toContain(
        "| MSFT | 1 | 0.0% (0/1) | -1.50% | -2.10% (SPY) |",
      );
      expect(usMarkdown).toContain(
        "> Generated by MarketPulse · Zero-lookahead out-of-sample Track Record · Not financial advice.",
      );

      // Drill down to NVDA -> copied Markdown narrows KPIs & attribution to NVDA
      const nvdaRow = screen.getByTestId("ticker-attribution-row-NVDA");
      fireEvent.click(within(nvdaRow).getByRole("button"));
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(2);
      });
      const nvdaMarkdown = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(nvdaMarkdown).toContain("**Ticker:** NVDA");
      expect(nvdaMarkdown).toContain("| Scored Calls | 2 |");
      expect(nvdaMarkdown).toContain("| Directional Hit Rate | 100.0% (2/2) |");
      expect(nvdaMarkdown).not.toContain("| MSFT |");

      unmount();

      // Re-mount in HKEX mode with headless clipboard rejection fallback
      window.localStorage.setItem("marketpulse-market", "hk");
      writeText.mockRejectedValueOnce(new Error("NotAllowedError"));
      const hkQc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={hkQc}>
          <MarketProvider>
            <PerformancePage />
          </MarketProvider>
        </QueryClientProvider>,
      );

      const hkCopyBtn = await screen.findByTestId("performance-copy-record-btn");
      await waitFor(() => {
        expect(screen.getByTestId("ticker-attribution-row-0700.HK")).toBeInTheDocument();
      });

      fireEvent.click(hkCopyBtn);

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(3);
        expect(hkCopyBtn).toHaveTextContent("✓ Copied record");
      });
      const hkMarkdown = String(writeText.mock.calls[2]?.[0] ?? "");
      expect(hkMarkdown).toMatch(
        /^# MarketPulse Verified Track Record \(HKEX · All horizons · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(hkMarkdown).toContain(
        "| 0700.HK | 1 | 100.0% (1/1) | +4.80% | +2.60% (^HSI) |",
      );
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });
});

// ── 6. Opaque ActiveFilterBanner & Best-vs-Worst Compare Link ───────────────

describe("PerformancePage Opaque ActiveFilterBanner & Best-vs-Worst Compare Link", () => {
  it("renders performance-best-vs-worst-link with exact top-vs-bottom href and print:hidden when >= 2 evaluated tickers exist", async () => {
    const api = await import("@/lib/api");
    const usCalls: PerformanceCall[] = [
      // NVDA: 3 scored (2/3 = 66.7%, avg +2.50%) — most calls, mid rank
      makeCall({ id: 101, ticker: "NVDA", change_pct: 6.0, excess_return_pct: 4.0, correct: true, market: "us" }),
      makeCall({ id: 102, ticker: "NVDA", change_pct: 3.0, excess_return_pct: 1.5, correct: true, market: "us" }),
      makeCall({ id: 103, ticker: "NVDA", change_pct: -1.5, excess_return_pct: -2.0, correct: false, market: "us" }),
      // LLY: 2 scored (2/2 = 100.0%, avg +4.50%) — top performer
      makeCall({ id: 104, ticker: "LLY", change_pct: 5.0, excess_return_pct: 3.1, correct: true, market: "us" }),
      makeCall({ id: 105, ticker: "LLY", change_pct: 4.0, excess_return_pct: 2.4, correct: true, market: "us" }),
      // MSFT: 2 scored (0/2 = 0.0%, avg -2.00%) — bottom performer
      makeCall({ id: 106, ticker: "MSFT", change_pct: -1.5, excess_return_pct: -2.2, correct: false, market: "us" }),
      makeCall({ id: 107, ticker: "MSFT", change_pct: -2.5, excess_return_pct: -3.1, correct: false, market: "us" }),
    ];
    const hkCalls: PerformanceCall[] = [
      makeCall({ id: 201, ticker: "0700.HK", change_pct: 5.2, excess_return_pct: 3.0, correct: true, market: "hk" }),
      makeCall({ id: 202, ticker: "9988.HK", change_pct: 1.4, excess_return_pct: 0.2, correct: true, market: "hk" }),
      makeCall({ id: 203, ticker: "1299.HK", change_pct: -2.1, excess_return_pct: -3.4, correct: false, market: "hk" }),
    ];

    vi.mocked(api.fetchPerformance).mockImplementation(async (params) =>
      makePerformanceReport({
        calls: params?.market === "hk" ? hkCalls : usCalls,
      }),
    );

    const { default: PerformancePage } = await import("@/app/performance/page");
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { unmount } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <PerformancePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const attrSection = await screen.findByTestId("ticker-attribution-section");
    const compareLink = within(attrSection).getByTestId(
      "performance-best-vs-worst-link",
    );
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=LLY&compare=MSFT",
    );
    expect(compareLink).toHaveTextContent("Compare LLY vs MSFT");
    expect(compareLink).toHaveClass(
      "al-chip-btn",
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "shrink-0",
      "whitespace-nowrap",
    );

    unmount();

    // Verify HKEX best-vs-worst compare link formatting & encoding
    window.localStorage.setItem("marketpulse-market", "hk");
    const hkQc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={hkQc}>
        <MarketProvider>
          <PerformancePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const hkLink = await screen.findByTestId("performance-best-vs-worst-link");
    expect(hkLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=1299.HK",
    );
    expect(hkLink).toHaveTextContent("Compare 0700.HK vs 1299.HK");
    expect(hkLink).toHaveClass("al-print-hide", "print:hidden");
  });

  it("omits performance-best-vs-worst-link cleanly when fewer than 2 distinct tickers have evaluated outcomes", async () => {
    const api = await import("@/lib/api");
    const { default: PerformancePage } = await import("@/app/performance/page");

    // 1) Single ticker with multiple scored calls + a second pending-only ticker
    vi.mocked(api.fetchPerformance).mockResolvedValueOnce(
      makePerformanceReport({
        calls: [
          makeCall({ id: 301, ticker: "NVDA", change_pct: 4.5, correct: true }),
          makeCall({ id: 302, ticker: "NVDA", change_pct: 2.1, correct: true }),
          makeCall({
            id: 303,
            ticker: "TSLA",
            change_pct: null,
            excess_return_pct: null,
            correct: null,
          }),
        ],
      }),
    );

    const qc1 = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { unmount } = render(
      <QueryClientProvider client={qc1}>
        <MarketProvider>
          <PerformancePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findByTestId("ticker-attribution-row-NVDA");
    expect(screen.getByTestId("ticker-attribution-row-TSLA")).toBeInTheDocument();
    expect(
      screen.queryByTestId("performance-best-vs-worst-link"),
    ).not.toBeInTheDocument();
    unmount();

    // 2) Zero calls
    vi.mocked(api.fetchPerformance).mockResolvedValueOnce(
      makePerformanceReport({ calls: [] }),
    );
    const qc2 = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc2}>
        <MarketProvider>
          <PerformancePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findByTestId("ticker-attribution-section");
    expect(
      screen.queryByTestId("performance-best-vs-worst-link"),
    ).not.toBeInTheDocument();
  });

  it("uses opaque editorial card styling with zero al-glass on active-filters-banner and exports strictly default ONLY from performance/page.tsx", async () => {
    const pageModule = await import("@/app/performance/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());

    const PerformancePage = pageModule.default;
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <PerformancePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const filterRegion = await screen.findByRole("region", {
      name: "Performance filters",
    });
    fireEvent.click(
      within(filterRegion).getByRole("button", { name: "Short · 5d" }),
    );

    const banner = await screen.findByTestId("active-filters-banner");
    expect(banner).not.toHaveClass("al-glass");
    expect(banner).toHaveClass(
      "rounded-xl",
      "border",
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-card)]",
      "shadow-2xs",
      "al-print-hide",
      "print:hidden",
    );
  });
});
