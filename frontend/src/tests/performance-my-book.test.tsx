/**
 * Cycle 116 Track 116A — `/performance` My Book Only (N) Track Record Filter
 * & Live `In Book` Micro-Badges on Owned Tickers.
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

import type { PerformanceCall, PerformanceReport } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";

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

import { fetchPerformance } from "@/lib/api";
import PerformancePage from "@/app/performance/page";

const mockedFetchPerformance = vi.mocked(fetchPerformance);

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

function makeReport(
  calls: PerformanceCall[],
  market: "us" | "hk" = "us",
): PerformanceReport {
  const scored = calls.filter((c) => c.change_pct != null);
  const correct = calls.filter((c) => c.correct === true);
  const hitRate = scored.length > 0 ? correct.length / scored.length : null;
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: calls.length,
      scored: scored.length,
      pending: calls.filter((c) => c.change_pct == null).length,
      correct: correct.length,
      directional_scored: scored.length,
      directional_correct: correct.length,
    },
    hit_rate: hitRate,
    directional_hit_rate: hitRate,
    wilson_low: 0.4,
    wilson_high: 0.92,
    p_value_vs_coin: 0.18,
    significant: false,
    avg_followed_return_pct: 3.2,
    median_followed_return_pct: 3.0,
    avg_excess_followed_pct: 1.8,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 1.1,
    },
    brier_score: 0.17,
    information_coefficient: 0.32,
    calibration: [],
    by_agent: [
      { key: "Supply Chain Analyst", n: scored.length, correct: correct.length, hit_rate: hitRate },
    ],
    by_source: [
      { key: "analyst", n: scored.length, correct: correct.length, hit_rate: hitRate },
    ],
    by_market: [
      { key: market, n: scored.length, correct: correct.length, hit_rate: hitRate },
    ],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-12", equity: 1.09 },
    ],
    max_drawdown_pct: 1.2,
    sharpe: 1.75,
    turnover: scored.length,
    cost_per_correct_usd: 0.012,
    estimated_cost_usd: 0.05,
    alerts: [],
    latest: {},
    calls,
  };
}

const US_SAMPLE_CALLS: PerformanceCall[] = [
  makeCall({
    id: 101,
    ticker: "NVDA",
    direction: "BULLISH",
    change_pct: 7.5,
    excess_return_pct: 5.0,
    correct: true,
    created_at: "2026-12-02",
    signal_card_id: 501,
    market: "us",
  }),
  makeCall({
    id: 102,
    ticker: "NVDA",
    direction: "BULLISH",
    change_pct: 4.0,
    excess_return_pct: 2.2,
    correct: true,
    created_at: "2026-12-08",
    signal_card_id: 502,
    market: "us",
  }),
  makeCall({
    id: 103,
    ticker: "MSFT",
    direction: "BULLISH",
    change_pct: -2.0,
    excess_return_pct: -3.2,
    correct: false,
    created_at: "2026-12-04",
    signal_card_id: 503,
    market: "us",
  }),
  makeCall({
    id: 104,
    ticker: "MSFT",
    direction: "BEARISH",
    change_pct: -4.5,
    excess_return_pct: -5.5,
    correct: true,
    created_at: "2026-12-10",
    signal_card_id: 504,
    market: "us",
  }),
  makeCall({
    id: 105,
    ticker: "LLY",
    direction: "BULLISH",
    change_pct: 6.0,
    excess_return_pct: 3.8,
    correct: true,
    created_at: "2026-12-12",
    signal_card_id: 505,
    market: "us",
  }),
];

const HK_SAMPLE_CALLS: PerformanceCall[] = [
  makeCall({
    id: 201,
    ticker: "0700.HK",
    direction: "BULLISH",
    change_pct: 6.4,
    excess_return_pct: 4.1,
    correct: true,
    created_at: "2026-12-03",
    signal_card_id: 601,
    market: "hk",
  }),
  makeCall({
    id: 202,
    ticker: "0700.HK",
    direction: "BULLISH",
    change_pct: 3.1,
    excess_return_pct: 1.5,
    correct: true,
    created_at: "2026-12-09",
    signal_card_id: 602,
    market: "hk",
  }),
  makeCall({
    id: 203,
    ticker: "0005.HK",
    direction: "BULLISH",
    change_pct: 2.2,
    excess_return_pct: 0.9,
    correct: true,
    created_at: "2026-12-10",
    signal_card_id: 603,
    market: "hk",
  }),
  makeCall({
    id: 204,
    ticker: "9988.HK",
    direction: "BEARISH",
    change_pct: 3.5,
    excess_return_pct: 2.1,
    correct: false,
    created_at: "2026-12-11",
    signal_card_id: 604,
    market: "hk",
  }),
  makeCall({
    id: 205,
    ticker: "9988.HK",
    direction: "BULLISH",
    change_pct: 5.0,
    excess_return_pct: 3.0,
    correct: true,
    created_at: "2026-12-12",
    signal_card_id: 605,
    market: "hk",
  }),
];

function renderPerformancePage() {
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

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  window.history.replaceState({}, "", "/performance");
  mockedFetchPerformance.mockReset();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  window.history.replaceState({}, "", "/performance");
  vi.restoreAllMocks();
});

describe("Cycle 116A: /performance My Book Only filter & In Book micro-badges", () => {
  it("keeps performance-my-book-filter-btn and In Book badges completely hidden when portfolio is empty or has no overlap with evaluated calls", async () => {
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    const { unmount } = renderPerformancePage();

    await screen.findByTestId("ticker-attribution-section");
    expect(
      screen.queryByTestId("performance-my-book-filter-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-in-book-badge-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-in-book-badge-MSFT"),
    ).not.toBeInTheDocument();
    unmount();

    // Add holdings that do NOT overlap with US_SAMPLE_CALLS (NVDA, MSFT, LLY)
    upsertPortfolioHolding({ ticker: "AAPL", shares: 12, avgCost: 220 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350 });

    renderPerformancePage();
    await screen.findByTestId("ticker-attribution-section");

    expect(
      screen.queryByTestId("performance-my-book-filter-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-in-book-badge-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-in-book-badge-LLY"),
    ).not.toBeInTheDocument();
  });

  it("appears with exact matching call count when holdings overlap and renders brushed-gold In Book micro-badges exclusively on owned tickers in Ticker Attribution", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    renderPerformancePage();

    const myBookBtn = await screen.findByTestId("performance-my-book-filter-btn");
    expect(myBookBtn).toBeInTheDocument();
    expect(myBookBtn).toHaveTextContent("My Book (2)");
    expect(myBookBtn).toHaveAttribute("aria-pressed", "false");
    expect(myBookBtn).toHaveClass("print:hidden");
    expect(myBookBtn.querySelector("svg")).not.toBeNull();

    const nvdaRow = screen.getByTestId("ticker-attribution-row-NVDA");
    const nvdaBadge = within(nvdaRow).getByTestId("perf-in-book-badge-NVDA");
    expect(nvdaBadge).toHaveTextContent("In Book");
    expect(nvdaBadge.className).toContain("border-[var(--al-gold)]");
    expect(nvdaBadge.className).toContain("bg-[#fef9eb]");
    expect(nvdaBadge.className).toContain("text-[#7c5a00]");
    expect(nvdaBadge.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaBadge.className).toContain("dark:text-[#f5d57a]");

    // Non-owned rows do NOT get an In Book micro-badge
    expect(
      screen.queryByTestId("perf-in-book-badge-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-in-book-badge-LLY"),
    ).not.toBeInTheDocument();
  });

  it("normalizes unpadded HKEX holdings (700.HK -> 0700.HK and 5.HK -> 0005.HK) to match evaluated HKEX calls and filters strictly to held HKEX rows", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    upsertPortfolioHolding({ ticker: "700.HK", shares: 200, avgCost: 352 });
    upsertPortfolioHolding({ ticker: "5.HK", shares: 400, avgCost: 70 });

    mockedFetchPerformance.mockImplementation(async (params) => {
      if (params?.market === "hk") {
        return makeReport(HK_SAMPLE_CALLS, "hk");
      }
      return makeReport(US_SAMPLE_CALLS, "us");
    });

    renderPerformancePage();

    const myBookBtn = await screen.findByTestId("performance-my-book-filter-btn");
    expect(myBookBtn).toHaveTextContent("My Book (3)");

    // Canonical 4-digit HKEX badges appear in Ticker Attribution
    expect(
      screen.getByTestId("perf-in-book-badge-0700.HK"),
    ).toHaveTextContent("In Book");
    expect(
      screen.getByTestId("perf-in-book-badge-0005.HK"),
    ).toHaveTextContent("In Book");
    expect(
      screen.queryByTestId("perf-in-book-badge-9988.HK"),
    ).not.toBeInTheDocument();

    // Activating My Book filters out unowned 9988.HK across Attribution and Recent Calls
    fireEvent.click(myBookBtn);
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("ticker-attribution-row-0700.HK"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-0005.HK"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-9988.HK"),
    ).not.toBeInTheDocument();

    const callsSection = screen.getByTestId("scored-calls-section");
    expect(within(callsSection).getByTestId("calls-my-book-badge")).toHaveTextContent(
      "My Book · 3 of 5",
    );
    expect(within(callsSection).queryByText("9988.HK")).not.toBeInTheDocument();
    expect(within(callsSection).getAllByText("0700.HK")).toHaveLength(2);
    expect(within(callsSection).getAllByText("0005.HK")).toHaveLength(1);
  });

  it("toggles aria-pressed='true', applies brushed-gold active styling, plays tick sound, and filters Ticker Attribution, Recent Calls Ledger, and PerformanceEquitySimulator strictly to held tickers", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    const myBookBtn = await screen.findByTestId("performance-my-book-filter-btn");
    const simulator = screen.getByTestId("performance-equity-simulator");
    expect(
      within(simulator).getByTestId("perf-sim-sample-badge"),
    ).toHaveTextContent("5 scored calls");

    fireEvent.click(myBookBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(myBookBtn).toHaveAttribute("data-active", "true");
    expect(myBookBtn.className).toContain("border-[var(--al-gold)]");
    expect(myBookBtn.className).toContain("bg-[#fef9eb]");
    expect(myBookBtn.className).toContain("text-[#7c5a00]");
    expect(myBookBtn.className).toContain("dark:bg-[#241d0c]");
    expect(myBookBtn.className).toContain("dark:text-[#f5d57a]");

    // Ticker Attribution filtered strictly to NVDA
    expect(
      screen.getByTestId("ticker-attribution-row-NVDA"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-LLY"),
    ).not.toBeInTheDocument();

    // Recent Calls Ledger filtered strictly to NVDA (2 of 5)
    const callsSection = screen.getByTestId("scored-calls-section");
    expect(within(callsSection).getByTestId("calls-my-book-badge")).toHaveTextContent(
      "My Book · 2 of 5",
    );
    expect(within(callsSection).getAllByText("NVDA")).toHaveLength(2);
    expect(within(callsSection).queryByText("MSFT")).not.toBeInTheDocument();
    expect(within(callsSection).queryByText("LLY")).not.toBeInTheDocument();

    // PerformanceEquitySimulator live-updates strictly to the 2 held NVDA calls
    expect(
      within(screen.getByTestId("performance-equity-simulator")).getByTestId(
        "perf-sim-sample-badge",
      ),
    ).toHaveTextContent("2 scored calls");
  });

  it("restores the full Ticker Attribution table, Recent Calls ledger, and Simulator cleanly when toggled off or cleared via Active Filters banner", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    const myBookBtn = await screen.findByTestId("performance-my-book-filter-btn");

    // Toggle ON
    fireEvent.click(myBookBtn);
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.queryByTestId("ticker-attribution-row-MSFT"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("active-filter-chip-myBook")).toBeInTheDocument();

    // Toggle OFF via filter button -> restores full list cleanly
    fireEvent.click(myBookBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(myBookBtn).toHaveAttribute("aria-pressed", "false");
    expect(myBookBtn.className).not.toContain("bg-[#fef9eb]");

    expect(
      screen.getByTestId("ticker-attribution-row-NVDA"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-MSFT"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-LLY"),
    ).toBeInTheDocument();

    const callsSection = screen.getByTestId("scored-calls-section");
    expect(within(callsSection).getByText("5 total")).toBeInTheDocument();
    expect(within(callsSection).getAllByText("MSFT")).toHaveLength(2);
    expect(within(callsSection).getAllByText("LLY")).toHaveLength(1);
    expect(
      within(screen.getByTestId("performance-equity-simulator")).getByTestId(
        "perf-sim-sample-badge",
      ),
    ).toHaveTextContent("5 scored calls");

    // Toggle ON again and clear via Active Filters banner chip
    fireEvent.click(myBookBtn);
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByTestId("active-filter-chip-myBook"));
    expect(myBookBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("ticker-attribution-row-MSFT"),
    ).toBeInTheDocument();
  });

  it("clears incompatible non-owned ticker drill-down on My Book activation and auto-recovers cleanly if portfolio is cleared live", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    renderPerformancePage();

    const llyRow = await screen.findByTestId("ticker-attribution-row-LLY");
    fireEvent.click(within(llyRow).getByRole("button"));
    expect(screen.getByTestId("calls-ticker-badge")).toHaveTextContent(
      "LLY · 1 of 5",
    );

    // Clicking My Book clears incompatible LLY drill-down and shows held NVDA calls immediately
    const myBookBtn = screen.getByTestId("performance-my-book-filter-btn");
    fireEvent.click(myBookBtn);
    expect(screen.queryByTestId("calls-ticker-badge")).not.toBeInTheDocument();
    expect(screen.getByTestId("calls-my-book-badge")).toHaveTextContent(
      "My Book · 2 of 5",
    );
    expect(
      screen.getByTestId("ticker-attribution-row-NVDA"),
    ).toBeInTheDocument();

    // Clearing the portfolio live hides the filter button and restores all calls with zero stale trap
    act(() => {
      clearPortfolioState();
    });
    expect(
      screen.queryByTestId("performance-my-book-filter-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-MSFT"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-LLY"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("scored-calls-section")).getByText("5 total"),
    ).toBeInTheDocument();
  });

  it("enforces Next.js 16 strict default-only page export, zero .al-glass tokens, and print-safe high-contrast filter pill invariants", async () => {
    // 1. Strict Next.js 16 App Router export check (ONLY export default)
    const pageModule = await import("@/app/performance/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    // 2. Source-level checks: zero .al-glass anywhere & zero named exports
    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/performance/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(/\bal-glass\b/);
    expect(pageSource).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m,
    );

    // 3. DOM check with active My Book state: zero .al-glass, print:hidden, no .al-chip-btn clash
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    const { container } = renderPerformancePage();
    const myBookBtn = await screen.findByTestId("performance-my-book-filter-btn");
    fireEvent.click(myBookBtn);

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(myBookBtn.className).toContain("print:hidden");
    expect(myBookBtn.className).not.toContain("al-glass");
    expect(myBookBtn.className).not.toContain("al-chip-btn");
  });
});
