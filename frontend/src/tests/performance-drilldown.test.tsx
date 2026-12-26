/**
 * Unit tests for Cycle 9C:
 * - Interactive BreakdownTable cross-filtering (by_agent & by_horizon with both "5d"/"5" formats)
 * - Active Cross-Filter Pill Banner (removable chips + "Reset all")
 * - Per-Ticker Attribution matrix (deterministic sorting, hit rates, avg return,
 *   avg excess vs SPY/^HSI, bilingual HKEX labels, Desk links)
 * - Live ticker drill-down filtering OutcomeStreakRibbon and Scored Calls list
 */

import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider } from "@/lib/market-context";
import type { PerformanceBreakdown, PerformanceCall, PerformanceReport } from "@/lib/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/performance",
}));

vi.mock("@/lib/api", () => ({
  fetchPerformance: vi.fn(),
  resolveOutcomes: vi.fn(),
}));

import { fetchPerformance } from "@/lib/api";
import PerformancePage from "@/app/performance/page";

const mockedFetchPerformance = vi.mocked(fetchPerformance);

type MockPerformanceReport = PerformanceReport & {
  by_horizon?: PerformanceBreakdown[];
};

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <PerformancePage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

const MULTI_DESK_CALLS: PerformanceCall[] = [
  // NVDA: 3 scored (2 hits, 1 miss -> 66.7%) + 1 pending; avg change = (+6.0 + 3.0 - 1.5)/3 = +2.50%; avg excess = (+4.2 + 1.8 - 2.4)/3 = +1.20%
  {
    id: 101,
    source: "analyst",
    ticker: "NVDA",
    agent_name: "Supply Chain Analyst",
    direction: "BULLISH",
    conviction: 4,
    change_pct: 6.0,
    excess_return_pct: 4.2,
    correct: true,
    created_at: "2026-12-12",
    signal_card_id: 501,
    market: "us",
  },
  {
    id: 102,
    source: "analyst",
    ticker: "NVDA",
    agent_name: "Momentum Analyst",
    direction: "BULLISH",
    conviction: 4,
    change_pct: 3.0,
    excess_return_pct: 1.8,
    correct: true,
    created_at: "2026-12-10",
    signal_card_id: 502,
    market: "us",
  },
  {
    id: 103,
    source: "analyst",
    ticker: "NVDA",
    agent_name: "Risk Analyst",
    direction: "BULLISH",
    conviction: 3,
    change_pct: -1.5,
    excess_return_pct: -2.4,
    correct: false,
    created_at: "2026-12-08",
    signal_card_id: 503,
    market: "us",
  },
  {
    id: 104,
    source: "analyst",
    ticker: "NVDA",
    agent_name: "Supply Chain Analyst",
    direction: "BULLISH",
    conviction: 5,
    change_pct: null,
    excess_return_pct: null,
    correct: null,
    created_at: "2026-12-14",
    signal_card_id: 504,
    market: "us",
  },
  // LLY: 2 scored (2 hits -> 100.0%); avg change = (+4.4 + 2.6)/2 = +3.50%; avg excess = (+2.8 + 1.2)/2 = +2.00%
  {
    id: 201,
    source: "analyst",
    ticker: "LLY",
    agent_name: "Value Analyst",
    direction: "BULLISH",
    conviction: 4,
    change_pct: 4.4,
    excess_return_pct: 2.8,
    correct: true,
    created_at: "2026-12-11",
    signal_card_id: 601,
    market: "us",
  },
  {
    id: 202,
    source: "analyst",
    ticker: "LLY",
    agent_name: "Supply Chain Analyst",
    direction: "BULLISH",
    conviction: 3,
    change_pct: 2.6,
    excess_return_pct: 1.2,
    correct: true,
    created_at: "2026-12-09",
    signal_card_id: 602,
    market: "us",
  },
  // MSFT: 2 scored (1 hit, 1 miss -> 50.0%); avg change = (+2.0 - 4.0)/2 = -1.00%; avg excess = (+0.5 - 3.5)/2 = -1.50%
  {
    id: 301,
    source: "analyst",
    ticker: "MSFT",
    agent_name: "Value Analyst",
    direction: "BULLISH",
    conviction: 3,
    change_pct: 2.0,
    excess_return_pct: 0.5,
    correct: true,
    created_at: "2026-12-07",
    signal_card_id: 701,
    market: "us",
  },
  {
    id: 302,
    source: "analyst",
    ticker: "MSFT",
    agent_name: "Momentum Analyst",
    direction: "BULLISH",
    conviction: 2,
    change_pct: -4.0,
    excess_return_pct: -3.5,
    correct: false,
    created_at: "2026-12-06",
    signal_card_id: 702,
    market: "us",
  },
];

function buildReport(overrides: Partial<MockPerformanceReport> = {}): MockPerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: MULTI_DESK_CALLS.length,
      scored: 7,
      pending: 1,
      correct: 5,
      directional_scored: 7,
      directional_correct: 5,
      neutral_scored: 0,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: 5 / 7,
    directional_hit_rate: 5 / 7,
    directional_wilson_low: 0.36,
    directional_wilson_high: 0.92,
    coverage_rate: 1,
    wilson_low: 0.36,
    wilson_high: 0.92,
    p_value_vs_coin: 0.45,
    significant: false,
    avg_followed_return_pct: 1.79,
    median_followed_return_pct: 2.6,
    avg_excess_followed_pct: 0.66,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.7143,
      momentum: 0.5714,
      benchmark_avg_pct: 1.13,
    },
    brier_score: 0.19,
    information_coefficient: 0.34,
    calibration: [
      { bucket: "0.4-0.7", n: 3, avg_predicted: 0.58, actual_up_rate: 0.67 },
      { bucket: "0.7-1.0", n: 4, avg_predicted: 0.81, actual_up_rate: 0.75 },
    ],
    by_agent: [
      { key: "Supply Chain Analyst", n: 2, correct: 2, hit_rate: 1.0 },
      { key: "Momentum Analyst", n: 2, correct: 1, hit_rate: 0.5 },
      { key: "Value Analyst", n: 2, correct: 2, hit_rate: 1.0 },
      { key: "Risk Analyst", n: 1, correct: 0, hit_rate: 0.0 },
    ],
    by_source: [
      { key: "analyst", n: 7, correct: 5, hit_rate: 5 / 7 },
    ],
    by_market: [
      { key: "us", n: 7, correct: 5, hit_rate: 5 / 7 },
    ],
    by_horizon: [
      { key: "5d", n: 5, correct: 4, hit_rate: 0.8 },
      { key: "63d", n: 2, correct: 1, hit_rate: 0.5 },
    ],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-08", equity: 1.024 },
      { date: "2026-12-12", equity: 1.071 },
    ],
    max_drawdown_pct: 1.4,
    sharpe: 1.62,
    turnover: 7,
    cost_per_correct_usd: 0.018,
    estimated_cost_usd: 0.09,
    alerts: [],
    latest: {},
    calls: MULTI_DESK_CALLS,
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/performance");
  mockedFetchPerformance.mockReset();
});

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/performance");
  vi.clearAllMocks();
});

describe("PerformancePage interactive cross-filtering & per-ticker attribution", () => {
  it("cross-filters by analyst desk on BreakdownTable click and displays active filter chip + Reset all", async () => {
    mockedFetchPerformance.mockImplementation(async (params) => {
      if (params?.agent === "Supply Chain Analyst") {
        const scCalls = MULTI_DESK_CALLS.filter(
          (c) => c.agent_name === "Supply Chain Analyst",
        );
        return buildReport({
          counts: { calls: scCalls.length, scored: 2, pending: 1, correct: 2 },
          hit_rate: 1.0,
          directional_hit_rate: 1.0,
          by_agent: [{ key: "Supply Chain Analyst", n: 2, correct: 2, hit_rate: 1.0 }],
          calls: scCalls,
        });
      }
      return buildReport();
    });

    renderPage();

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const agentTable = await screen.findByTestId("breakdown-by-agent");
    expect(within(agentTable).getByText("Click any row to cross-filter")).toBeInTheDocument();
    expect(within(agentTable).getByText("Filter")).toBeInTheDocument();
    expect(screen.queryByTestId("active-filters-banner")).not.toBeInTheDocument();

    const supplyChainBtn = within(agentTable).getByRole("button", {
      name: /Supply Chain Analyst/i,
    });
    expect(supplyChainBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(supplyChainBtn);

    await waitFor(() => {
      expect(mockedFetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({
          agent: "Supply Chain Analyst",
          market: "us",
          source: "all",
          horizon: "all",
        }),
      );
    });

    // Active row state & header badge update
    expect(supplyChainBtn).toHaveAttribute("aria-pressed", "true");
    expect(within(agentTable).getByText("Active")).toBeInTheDocument();

    // Active Cross-Filter Pill Banner renders removable chip + Reset all
    const banner = screen.getByTestId("active-filters-banner");
    const agentChip = within(banner).getByTestId("active-filter-chip-agent");
    expect(agentChip).toHaveTextContent("Analyst:");
    expect(agentChip).toHaveTextContent("Supply Chain Analyst");
    const resetAllBtn = within(banner).getByRole("button", { name: /Reset all/i });
    expect(resetAllBtn).toBeInTheDocument();

    // Clicking the active desk row again toggles the filter back off
    fireEvent.click(supplyChainBtn);

    await waitFor(() => {
      expect(screen.queryByTestId("active-filters-banner")).not.toBeInTheDocument();
    });
    expect(mockedFetchPerformance).toHaveBeenLastCalledWith(
      expect.objectContaining({
        agent: undefined,
        horizon: "all",
        source: "all",
      }),
    );

    // Re-apply via click, then clear using "Reset all"
    fireEvent.click(
      within(screen.getByTestId("breakdown-by-agent")).getByRole("button", {
        name: /Supply Chain Analyst/i,
      }),
    );
    await waitFor(() => {
      expect(screen.getByTestId("active-filters-banner")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Reset all/i }));
    await waitFor(() => {
      expect(screen.queryByTestId("active-filters-banner")).not.toBeInTheDocument();
    });
  });

  it("cross-filters by horizon rows cleanly for both '5d'/'63d' and numeric '252' keys", async () => {
    mockedFetchPerformance.mockResolvedValue(
      buildReport({
        by_horizon: [
          { key: "5d", n: 5, correct: 4, hit_rate: 0.8 },
          { key: "63d", n: 2, correct: 1, hit_rate: 0.5 },
          { key: "252", n: 1, correct: 1, hit_rate: 1.0 },
        ],
      }),
    );

    renderPage();

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const horizonTable = await screen.findByTestId("breakdown-by-horizon");
    const fiveDayBtn = within(horizonTable).getByRole("button", { name: /5d/i });
    fireEvent.click(fiveDayBtn);

    await waitFor(() => {
      expect(mockedFetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({ horizon: "5" }),
      );
    });
    expect(fiveDayBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("active-filter-chip-horizon")).toHaveTextContent(
      "Short · 5d",
    );

    // Switching to numeric "252" format maps cleanly to horizon "252"
    const oneYearBtn = within(horizonTable).getByRole("button", { name: /252/i });
    fireEvent.click(oneYearBtn);

    await waitFor(() => {
      expect(mockedFetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({ horizon: "252" }),
      );
    });
    expect(oneYearBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("active-filter-chip-horizon")).toHaveTextContent(
      "Long · 1y",
    );

    // Clicking active horizon row again resets to "all"
    fireEvent.click(oneYearBtn);
    await waitFor(() => {
      expect(mockedFetchPerformance).toHaveBeenLastCalledWith(
        expect.objectContaining({ horizon: "all" }),
      );
    });
    expect(screen.queryByTestId("active-filters-banner")).not.toBeInTheDocument();
  });

  it("renders Per-Ticker Attribution sorted deterministically and live-filters OutcomeStreakRibbon & Calls on ticker click", async () => {
    mockedFetchPerformance.mockResolvedValue(buildReport());

    renderPage();

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const attrSection = await screen.findByTestId("ticker-attribution-section");

    // Deterministic order: NVDA (3 scored, 66.7%), LLY (2 scored, 100.0%), MSFT (2 scored, 50.0%)
    const tickerButtons = within(attrSection).getAllByRole("button", {
      pressed: false,
    });
    expect(tickerButtons.map((btn) => btn.textContent)).toEqual([
      expect.stringContaining("NVDA"),
      expect.stringContaining("LLY"),
      expect.stringContaining("MSFT"),
    ]);

    // Verify NVDA row metrics, company label, pending badge, benchmark, and Desk link
    const nvdaRow = within(attrSection).getByTestId("ticker-attribution-row-NVDA");
    expect(nvdaRow).toHaveTextContent("NVIDIA");
    expect(nvdaRow).toHaveTextContent("66.7%");
    expect(nvdaRow).toHaveTextContent("2/3");
    expect(nvdaRow).toHaveTextContent("1 pending");
    expect(nvdaRow).toHaveTextContent("+2.50%");
    expect(nvdaRow).toHaveTextContent("vs SPY");
    expect(nvdaRow).toHaveTextContent("+1.20%");
    expect(within(nvdaRow).getByRole("link", { name: /Desk ↗/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );

    // Verify LLY and MSFT metrics
    const llyRow = within(attrSection).getByTestId("ticker-attribution-row-LLY");
    expect(llyRow).toHaveTextContent("Eli Lilly");
    expect(llyRow).toHaveTextContent("100.0%");
    expect(llyRow).toHaveTextContent("2/2");
    expect(llyRow).toHaveTextContent("+3.50%");

    const msftRow = within(attrSection).getByTestId("ticker-attribution-row-MSFT");
    expect(msftRow).toHaveTextContent("Microsoft");
    expect(msftRow).toHaveTextContent("50.0%");
    expect(msftRow).toHaveTextContent("1/2");
    expect(msftRow).toHaveTextContent("-1.00%");

    // Initially, OutcomeStreakRibbon & Calls show all 8 calls (NVDA, LLY, MSFT)
    const ribbon = screen.getByTestId("outcome-streak-ribbon");
    expect(within(ribbon).getAllByRole("listitem")).toHaveLength(8);
    const callsSection = screen.getByTestId("scored-calls-section");
    expect(within(callsSection).getByText("8 total")).toBeInTheDocument();
    expect(within(callsSection).getAllByText("MSFT").length).toBeGreaterThan(0);
    expect(within(callsSection).getAllByText("LLY").length).toBeGreaterThan(0);

    // Click NVDA row -> live-filters both OutcomeStreakRibbon and Calls to NVDA only
    const nvdaToggleBtn = within(nvdaRow).getByRole("button");
    fireEvent.click(nvdaToggleBtn);

    expect(nvdaToggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("ticker-attribution-active-badge")).toHaveTextContent(
      "Filtered: NVDA",
    );
    expect(screen.getByRole("button", { name: /Show all tickers/i })).toBeInTheDocument();
    expect(screen.getByTestId("active-filter-chip-ticker")).toHaveTextContent("NVDA");

    // OutcomeStreakRibbon shows only the 4 NVDA calls (2 Hit, 1 Miss, 1 Pending)
    const filteredRibbon = screen.getByTestId("outcome-streak-ribbon");
    const ribbonItems = within(filteredRibbon).getAllByRole("listitem");
    expect(ribbonItems).toHaveLength(4);
    for (const item of ribbonItems) {
      expect(item).toHaveTextContent("NVDA");
      expect(item).not.toHaveTextContent("MSFT");
      expect(item).not.toHaveTextContent("LLY");
    }
    expect(within(filteredRibbon).getByTestId("streak-filter-badge")).toHaveTextContent("NVDA");
    expect(within(filteredRibbon).getByTestId("streak-tally")).toHaveTextContent("2 Hit");
    expect(within(filteredRibbon).getByTestId("streak-tally")).toHaveTextContent("1 Miss");
    expect(within(filteredRibbon).getByTestId("streak-tally")).toHaveTextContent("1 Pending");

    // Scored Calls section shows only the 4 NVDA calls
    expect(within(callsSection).getByTestId("calls-ticker-badge")).toHaveTextContent(
      "NVDA · 4 of 8",
    );
    expect(within(callsSection).getAllByText("NVDA")).toHaveLength(4);
    expect(within(callsSection).queryByText("MSFT")).not.toBeInTheDocument();
    expect(within(callsSection).queryByText("LLY")).not.toBeInTheDocument();

    // Clicking NVDA row again restores all tickers
    fireEvent.click(nvdaToggleBtn);
    expect(nvdaToggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("ticker-attribution-active-badge")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("outcome-streak-ribbon")).getAllByRole("listitem")).toHaveLength(8);
    expect(within(callsSection).getByText("8 total")).toBeInTheDocument();
    expect(within(callsSection).getAllByText("MSFT").length).toBeGreaterThan(0);
    expect(within(callsSection).getAllByText("LLY").length).toBeGreaterThan(0);

    // Selecting LLY and clearing via "Show all tickers" button also restores all tickers
    fireEvent.click(within(llyRow).getByRole("button"));
    expect(within(screen.getByTestId("outcome-streak-ribbon")).getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /Show all tickers/i }));
    expect(within(screen.getByTestId("outcome-streak-ribbon")).getAllByRole("listitem")).toHaveLength(8);
  });

  it("renders HKEX bilingual subtitles, ^HSI benchmark labels, and Desk links for HK tickers", async () => {
    localStorage.setItem("marketpulse-market", "hk");
    const hkCalls: PerformanceCall[] = [
      {
        id: 401,
        source: "analyst",
        ticker: "0700.HK",
        agent_name: "Supply Chain Analyst",
        direction: "BULLISH",
        conviction: 4,
        change_pct: 5.2,
        excess_return_pct: 3.1,
        correct: true,
        created_at: "2026-12-11",
        signal_card_id: 801,
        market: "hk",
      },
      {
        id: 402,
        source: "analyst",
        ticker: "9988.HK",
        agent_name: "Value Analyst",
        direction: "BULLISH",
        conviction: 3,
        change_pct: 1.8,
        excess_return_pct: 0.4,
        correct: true,
        created_at: "2026-12-10",
        signal_card_id: 802,
        market: "hk",
      },
      {
        id: 403,
        source: "analyst",
        ticker: "1299.HK",
        agent_name: "Risk Analyst",
        direction: "BEARISH",
        conviction: 3,
        change_pct: 2.1,
        excess_return_pct: -0.9,
        correct: false,
        created_at: "2026-12-09",
        signal_card_id: 803,
        market: "hk",
      },
    ];
    mockedFetchPerformance.mockResolvedValue(
      buildReport({
        by_market: [{ key: "hk", n: 3, correct: 2, hit_rate: 2 / 3 }],
        calls: hkCalls,
      }),
    );

    renderPage();

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const attrSection = await screen.findByTestId("ticker-attribution-section");
    const tencentRow = within(attrSection).getByTestId("ticker-attribution-row-0700.HK");
    expect(tencentRow).toHaveTextContent("Tencent 騰訊");
    expect(tencentRow).toHaveTextContent("vs ^HSI");
    expect(within(tencentRow).getByRole("link", { name: /Desk ↗/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK",
    );

    const babaRow = within(attrSection).getByTestId("ticker-attribution-row-9988.HK");
    expect(babaRow).toHaveTextContent("Alibaba 阿里巴巴");

    const aiaRow = within(attrSection).getByTestId("ticker-attribution-row-1299.HK");
    expect(aiaRow).toHaveTextContent("AIA 友邦");
  });

  it("supports individual removable filter chips and Reset all across source, dates, desk, and ticker", async () => {
    mockedFetchPerformance.mockResolvedValue(buildReport());

    renderPage();

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const agentTable = await screen.findByTestId("breakdown-by-agent");
    // Apply analyst, source, start date, end date, and ticker filters simultaneously
    fireEvent.click(within(agentTable).getByRole("button", { name: /Value Analyst/i }));
    fireEvent.click(
      within(screen.getByRole("group", { name: /Filter by desk source/i })).getByRole("button", {
        name: "House",
      }),
    );
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2026-12-15" },
    });
    const msftRow = screen.getByTestId("ticker-attribution-row-MSFT");
    fireEvent.click(within(msftRow).getByRole("button"));

    const banner = screen.getByTestId("active-filters-banner");
    expect(within(banner).getByTestId("active-filter-chip-agent")).toHaveTextContent(
      "Value Analyst",
    );
    expect(within(banner).getByTestId("active-filter-chip-source")).toHaveTextContent("House");
    expect(within(banner).getByTestId("active-filter-chip-dateFrom")).toHaveTextContent(
      "2026-12-01",
    );
    expect(within(banner).getByTestId("active-filter-chip-dateTo")).toHaveTextContent(
      "2026-12-15",
    );
    expect(within(banner).getByTestId("active-filter-chip-ticker")).toHaveTextContent("MSFT");

    // Removing one chip leaves the remaining chips intact
    fireEvent.click(within(banner).getByTestId("active-filter-chip-dateFrom"));
    expect(screen.queryByTestId("active-filter-chip-dateFrom")).not.toBeInTheDocument();
    expect(screen.getByTestId("active-filter-chip-ticker")).toBeInTheDocument();

    // Clicking Reset all clears every active filter at once
    fireEvent.click(within(banner).getByRole("button", { name: /Reset all/i }));
    await waitFor(() => {
      expect(screen.queryByTestId("active-filters-banner")).not.toBeInTheDocument();
    });
    expect(mockedFetchPerformance).toHaveBeenLastCalledWith(
      expect.objectContaining({
        agent: undefined,
        source: "all",
        horizon: "all",
        date_from: undefined,
        date_to: undefined,
      }),
    );
  });

  it("hydrates the analyst filter automatically from ?analyst= in window.location.search and resets cleanly on Reset all", async () => {
    window.history.replaceState({}, "", "/performance?analyst=Risk+Analyst");

    mockedFetchPerformance.mockImplementation(async (params) => {
      if (params?.agent === "Risk Analyst") {
        const riskCalls = MULTI_DESK_CALLS.filter(
          (c) => c.agent_name === "Risk Analyst",
        );
        return buildReport({
          counts: { calls: riskCalls.length, scored: 1, pending: 0, correct: 0 },
          hit_rate: 0.0,
          directional_hit_rate: 0.0,
          by_agent: [{ key: "Risk Analyst", n: 1, correct: 0, hit_rate: 0.0 }],
          calls: riskCalls,
        });
      }
      return buildReport();
    });

    renderPage();

    // Immediately fetches with agent: "Risk Analyst" and displays active Analyst filter chip
    const banner = await screen.findByTestId("active-filters-banner");
    const agentChip = within(banner).getByTestId("active-filter-chip-agent");
    expect(agentChip).toHaveTextContent("Analyst:");
    expect(agentChip).toHaveTextContent("Risk Analyst");

    expect(mockedFetchPerformance).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: "Risk Analyst",
        market: "us",
        source: "all",
        horizon: "all",
      }),
    );

    // Breakdown table row & calls section reflect the hydrated Risk Analyst filter
    fireEvent.click(screen.getByTestId("perf-deep-analytics-toggle"));
    const agentTable = screen.getByTestId("breakdown-by-agent");
    expect(
      within(agentTable).getByRole("button", { name: /Risk Analyst/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(screen.getByTestId("scored-calls-section")).getByText("1 total"),
    ).toBeInTheDocument();

    // Clicking Reset all clears the hydrated analyst filter cleanly and strips ?analyst=
    fireEvent.click(within(banner).getByRole("button", { name: /Reset all/i }));

    await waitFor(() => {
      expect(screen.queryByTestId("active-filters-banner")).not.toBeInTheDocument();
    });
    expect(mockedFetchPerformance).toHaveBeenLastCalledWith(
      expect.objectContaining({
        agent: undefined,
        source: "all",
        horizon: "all",
      }),
    );
    expect(new URLSearchParams(window.location.search).get("analyst")).toBeNull();
    expect(
      await within(screen.getByTestId("scored-calls-section")).findByText("8 total"),
    ).toBeInTheDocument();
  });

  it("renders clean market-specific benchmark copy in US and HKEX modes without duplicated phrasing", async () => {
    mockedFetchPerformance.mockResolvedValue(buildReport());

    // 1. US mode (default)
    renderPage();

    const usHeading = await screen.findByRole("heading", { name: "Performance" });
    const usHeader = usHeading.closest("header");
    expect(usHeader).not.toBeNull();
    expect(usHeader!).toHaveTextContent("Scored calls vs SPY (S&P 500).");
    expect(usHeader!).not.toHaveTextContent("^HSI");
    expect(usHeader!).not.toHaveTextContent(/Hang Seng for US names/i);

    // 2. HKEX mode
    cleanup();
    localStorage.setItem("marketpulse-market", "hk");
    mockedFetchPerformance.mockResolvedValue(
      buildReport({
        by_market: [{ key: "hk", n: 3, correct: 2, hit_rate: 2 / 3 }],
      }),
    );

    renderPage();

    const hkIntro = await screen.findByText(/Scored calls vs \^HSI \(Hang Seng\)\./);
    expect(hkIntro).toBeInTheDocument();
    expect(hkIntro).not.toHaveTextContent("SPY");
    expect(hkIntro).not.toHaveTextContent(/Hang Seng for US names/i);
  });
});
