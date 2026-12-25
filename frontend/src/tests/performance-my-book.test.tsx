/**
 * Cycle 116 Track 116A — `/performance` My Book Only (N) Track Record Filter
 * & Live `In Book` Micro-Badges on Owned Tickers.
 * Cycle 134 Track 134B — `/performance` Conditional `★ Pinned (N)` Stalking
 * Track-Record Filter & `★ Pinned` Micro-Badges.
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
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PerformanceCall, PerformanceReport } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  removePinnedTicker,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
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

async function expandDeepAnalytics() {
  fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  window.history.replaceState({}, "", "/performance");
  mockedFetchPerformance.mockReset();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  window.history.replaceState({}, "", "/performance");
  vi.restoreAllMocks();
});

describe("Cycle 116A: /performance My Book Only filter & In Book micro-badges", () => {
  it("keeps performance-my-book-filter-btn and In Book badges completely hidden when portfolio is empty or has no overlap with evaluated calls", async () => {
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    const { unmount } = renderPerformancePage();

    await expandDeepAnalytics();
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
    await expandDeepAnalytics();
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

    await expandDeepAnalytics();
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

    await expandDeepAnalytics();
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

    await expandDeepAnalytics();
    soundSpy.mockClear();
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

    await expandDeepAnalytics();
    soundSpy.mockClear();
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

    await expandDeepAnalytics();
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

describe("Cycle 134B: /performance Pinned (N) filter & ★ Pinned micro-badges", () => {
  it("hides perf-filter-pinned and perf-pinned-badge completely when 0 pinned tickers match evaluated calls", async () => {
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    const { unmount } = renderPerformancePage();

    await expandDeepAnalytics();
    await screen.findByTestId("ticker-attribution-section");
    expect(screen.queryByTestId("perf-filter-pinned")).not.toBeInTheDocument();
    expect(screen.queryByTestId("perf-pinned-badge")).not.toBeInTheDocument();
    unmount();

    // Pin unrelated tickers (AAPL & HKEX 0700.HK) while active US calls are NVDA, MSFT, LLY
    togglePinnedTicker("AAPL");
    togglePinnedTicker("0700.HK");

    renderPerformancePage();
    await expandDeepAnalytics();
    await screen.findByTestId("ticker-attribution-section");

    expect(screen.queryByTestId("perf-filter-pinned")).not.toBeInTheDocument();
    expect(screen.queryByTestId("perf-pinned-badge")).not.toBeInTheDocument();
  });

  it("appears with exact US call count, inactive solid styling, and renders brushed-gold perf-pinned-badge exclusively on pinned attribution & calls rows", async () => {
    togglePinnedTicker("nvda");
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    renderPerformancePage();

    await expandDeepAnalytics();
    const pinnedBtn = await screen.findByTestId("perf-filter-pinned");
    expect(pinnedBtn).toBeInTheDocument();
    expect(pinnedBtn).toHaveTextContent("Pinned (2)");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinnedBtn).toHaveAttribute("data-active", "false");
    expect(pinnedBtn.className).toContain("al-print-hide");
    expect(pinnedBtn.className).toContain("print:hidden");
    expect(pinnedBtn.className).toContain("whitespace-nowrap");
    expect(pinnedBtn.className).toContain("bg-slate-50");
    expect(pinnedBtn.className).toContain("text-slate-700");
    expect(pinnedBtn.className).toContain("dark:bg-[#1e293b]");
    expect(pinnedBtn.className).toContain("dark:text-slate-200");

    const starSvg = pinnedBtn.querySelector("svg");
    expect(starSvg).not.toBeNull();
    expect(starSvg?.getAttribute("class") ?? "").not.toContain("fill-current");

    // Attribution row badge appears exclusively on NVDA
    const nvdaAttrRow = screen.getByTestId("ticker-attribution-row-NVDA");
    const nvdaAttrBadge = within(nvdaAttrRow).getByTestId("perf-pinned-badge");
    expect(nvdaAttrBadge).toHaveTextContent("★ Pinned");
    expect(nvdaAttrBadge.className).toContain("border-[var(--al-gold)]");
    expect(nvdaAttrBadge.className).toContain("bg-[#fef9eb]");
    expect(nvdaAttrBadge.className).toContain("text-[#7c5a00]");
    expect(nvdaAttrBadge.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaAttrBadge.className).toContain("dark:text-[#f5d57a]");

    expect(
      within(screen.getByTestId("ticker-attribution-row-MSFT")).queryByTestId(
        "perf-pinned-badge",
      ),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("ticker-attribution-row-LLY")).queryByTestId(
        "perf-pinned-badge",
      ),
    ).not.toBeInTheDocument();

    // Calls ledger renders 2 perf-pinned-badge pills for the 2 NVDA calls
    const callsSection = screen.getByTestId("scored-calls-section");
    const callPinnedBadges = within(callsSection).getAllByTestId(
      "perf-pinned-badge",
    );
    expect(callPinnedBadges).toHaveLength(2);
    for (const badge of callPinnedBadges) {
      expect(badge).toHaveTextContent("★ Pinned");
    }
  });

  it("normalizes short HKEX pins (700.hk -> 0700.HK and 5.hk -> 0005.HK) to match evaluated HKEX calls and filters strictly to pinned HKEX rows", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    togglePinnedTicker("700.hk");
    togglePinnedTicker("5.hk");

    mockedFetchPerformance.mockImplementation(async (params) => {
      if (params?.market === "hk") {
        return makeReport(HK_SAMPLE_CALLS, "hk");
      }
      return makeReport(US_SAMPLE_CALLS, "us");
    });

    renderPerformancePage();

    await expandDeepAnalytics();
    const pinnedBtn = await screen.findByTestId("perf-filter-pinned");
    expect(pinnedBtn).toHaveTextContent("Pinned (3)");

    expect(
      within(screen.getByTestId("ticker-attribution-row-0700.HK")).getByTestId(
        "perf-pinned-badge",
      ),
    ).toHaveTextContent("★ Pinned");
    expect(
      within(screen.getByTestId("ticker-attribution-row-0005.HK")).getByTestId(
        "perf-pinned-badge",
      ),
    ).toHaveTextContent("★ Pinned");
    expect(
      within(screen.getByTestId("ticker-attribution-row-9988.HK")).queryByTestId(
        "perf-pinned-badge",
      ),
    ).not.toBeInTheDocument();

    fireEvent.click(pinnedBtn);
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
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
    expect(
      within(callsSection).getByTestId("calls-pinned-badge"),
    ).toHaveTextContent("★ Pinned · 3 of 5");
    expect(within(callsSection).queryByText("9988.HK")).not.toBeInTheDocument();
    expect(within(callsSection).getAllByText("0700.HK")).toHaveLength(2);
    expect(within(callsSection).getAllByText("0005.HK")).toHaveLength(1);
    expect(
      within(screen.getByTestId("performance-equity-simulator")).getByTestId(
        "perf-sim-sample-badge",
      ),
    ).toHaveTextContent("3 scored calls");
  });

  it("toggles brushed-gold active state with filled Star, plays tick sound, and filters Calls Ledger, Per-Ticker Attribution, and PerformanceEquitySimulator", async () => {
    togglePinnedTicker("NVDA");
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    await expandDeepAnalytics();
    soundSpy.mockClear();
    const pinnedBtn = await screen.findByTestId("perf-filter-pinned");
    expect(
      within(screen.getByTestId("performance-equity-simulator")).getByTestId(
        "perf-sim-sample-badge",
      ),
    ).toHaveTextContent("5 scored calls");

    fireEvent.click(pinnedBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinnedBtn).toHaveAttribute("data-active", "true");
    expect(pinnedBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinnedBtn.className).toContain("bg-[#fef9eb]");
    expect(pinnedBtn.className).toContain("text-[#7c5a00]");
    expect(pinnedBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinnedBtn.className).toContain("dark:text-[#f5d57a]");
    expect(pinnedBtn.querySelector("svg")?.getAttribute("class") ?? "").toContain(
      "fill-current",
    );

    // Attribution narrowed strictly to NVDA
    expect(
      screen.getByTestId("ticker-attribution-pinned-badge"),
    ).toHaveTextContent("★ Pinned · 1 ticker");
    expect(
      screen.getByTestId("ticker-attribution-row-NVDA"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-LLY"),
    ).not.toBeInTheDocument();

    // Calls ledger narrowed strictly to NVDA
    const callsSection = screen.getByTestId("scored-calls-section");
    expect(
      within(callsSection).getByTestId("calls-pinned-badge"),
    ).toHaveTextContent("★ Pinned · 2 of 5");
    expect(within(callsSection).getAllByText("NVDA")).toHaveLength(2);
    expect(within(callsSection).queryByText("MSFT")).not.toBeInTheDocument();
    expect(within(callsSection).queryByText("LLY")).not.toBeInTheDocument();

    // PerformanceEquitySimulator updates strictly to the 2 pinned NVDA calls
    expect(
      within(screen.getByTestId("performance-equity-simulator")).getByTestId(
        "perf-sim-sample-badge",
      ),
    ).toHaveTextContent("2 scored calls");

    // Toggle OFF restores full dataset & inactive styling
    fireEvent.click(pinnedBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinnedBtn).toHaveAttribute("data-active", "false");
    expect(pinnedBtn.className).toContain("bg-slate-50");
    expect(
      screen.getByTestId("ticker-attribution-row-MSFT"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("performance-equity-simulator")).getByTestId(
        "perf-sim-sample-badge",
      ),
    ).toHaveTextContent("5 scored calls");
  });

  it("sits right beside My Book and composes cleanly with My Book, ticker drill-down, and Desk source filters", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 410 });
    togglePinnedTicker("NVDA");
    togglePinnedTicker("LLY");

    const houseCalls: PerformanceCall[] = [
      makeCall({
        id: 301,
        source: "house",
        ticker: "NVDA",
        agent_name: "Chief Strategist",
        direction: "BUY",
        change_pct: 8.2,
        excess_return_pct: 5.4,
        correct: true,
        created_at: "2026-12-09",
        signal_card_id: null,
        verdict_id: 901,
        market: "us",
      }),
      makeCall({
        id: 302,
        source: "house",
        ticker: "NVDA",
        agent_name: "Chief Strategist",
        direction: "BUY",
        change_pct: 3.4,
        excess_return_pct: 1.7,
        correct: true,
        created_at: "2026-12-11",
        signal_card_id: null,
        verdict_id: 902,
        market: "us",
      }),
      makeCall({
        id: 303,
        source: "house",
        ticker: "MSFT",
        agent_name: "Chief Strategist",
        direction: "BUY",
        change_pct: 2.1,
        excess_return_pct: 0.4,
        correct: true,
        created_at: "2026-12-12",
        signal_card_id: null,
        verdict_id: 903,
        market: "us",
      }),
    ];

    mockedFetchPerformance.mockImplementation(async (params) => {
      if (params?.source === "house") {
        return makeReport(houseCalls, "us");
      }
      return makeReport(US_SAMPLE_CALLS, "us");
    });

    renderPerformancePage();

    await expandDeepAnalytics();
    const myBookBtn = await screen.findByTestId("performance-my-book-filter-btn");
    const pinnedBtn = screen.getByTestId("perf-filter-pinned");

    // Rendered right beside My Book in the same filter group
    expect(myBookBtn.nextElementSibling).toBe(pinnedBtn);
    expect(myBookBtn).toHaveTextContent("My Book (4)");
    expect(pinnedBtn).toHaveTextContent("Pinned (3)");

    // Select incompatible non-pinned ticker MSFT first, then activate Pinned -> clears MSFT drill-down
    const msftRow = screen.getByTestId("ticker-attribution-row-MSFT");
    fireEvent.click(within(msftRow).getByRole("button"));
    expect(screen.getByTestId("calls-ticker-badge")).toHaveTextContent(
      "MSFT · 2 of 5",
    );

    fireEvent.click(pinnedBtn);
    expect(screen.queryByTestId("calls-ticker-badge")).not.toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-NVDA"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-LLY"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-MSFT"),
    ).not.toBeInTheDocument();

    // Compose My Book + Pinned -> intersection leaves only NVDA (held AND pinned)
    fireEvent.click(myBookBtn);
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("ticker-attribution-row-NVDA"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-LLY"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("performance-equity-simulator")).getByTestId(
        "perf-sim-sample-badge",
      ),
    ).toHaveTextContent("2 scored calls");

    // Compose with Desk = House -> Pinned count updates to (2) and keeps strictly NVDA house calls
    const deskGroup = screen.getByRole("group", {
      name: "Filter by desk source",
    });
    fireEvent.click(within(deskGroup).getByRole("button", { name: "House" }));

    await waitFor(() => {
      expect(screen.getByTestId("perf-filter-pinned")).toHaveTextContent(
        "Pinned (2)",
      );
    });
    expect(
      screen.getByTestId("performance-my-book-filter-btn"),
    ).toHaveTextContent("My Book (3)");
    expect(
      screen.getByTestId("ticker-attribution-row-NVDA"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("scored-calls-section")).getByTestId(
        "calls-pinned-badge",
      ),
    ).toHaveTextContent("★ Pinned · 2 of 3");
    expect(
      within(screen.getByTestId("performance-equity-simulator")).getByTestId(
        "perf-sim-sample-badge",
      ),
    ).toHaveTextContent("2 scored calls");
  });

  it("auto-clears cleanly with zero stale empty-state trap when pinned tickers are removed live", async () => {
    togglePinnedTicker("NVDA");
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    renderPerformancePage();

    await expandDeepAnalytics();
    const pinnedBtn = await screen.findByTestId("perf-filter-pinned");
    fireEvent.click(pinnedBtn);
    expect(screen.getByTestId("active-filter-chip-pinned")).toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-row-MSFT"),
    ).not.toBeInTheDocument();

    // Remove the last matching pin live -> button hides and full dataset restores automatically
    act(() => {
      removePinnedTicker("NVDA");
    });

    expect(screen.queryByTestId("perf-filter-pinned")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("active-filter-chip-pinned"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("perf-pinned-badge")).not.toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-NVDA"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-MSFT"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-LLY"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("scored-calls-section")).getByText("5 total"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("performance-equity-simulator")).getByTestId(
        "perf-sim-sample-badge",
      ),
    ).toHaveTextContent("5 scored calls");
  });

  it("clears pinnedOnly cleanly via Reset all button and via removable active-filter-chip-pinned", async () => {
    togglePinnedTicker("NVDA");
    togglePinnedTicker("LLY");
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    await expandDeepAnalytics();
    soundSpy.mockClear();
    const pinnedBtn = await screen.findByTestId("perf-filter-pinned");
    fireEvent.click(pinnedBtn);
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");

    // Also drill down to NVDA so multiple chips appear in Active Filters banner
    fireEvent.click(
      within(screen.getByTestId("ticker-attribution-row-NVDA")).getByRole(
        "button",
      ),
    );
    expect(screen.getByTestId("active-filter-chip-pinned")).toBeInTheDocument();
    expect(screen.getByTestId("active-filter-chip-ticker")).toBeInTheDocument();

    // Reset all clears both pinnedOnly and ticker drill-down cleanly
    fireEvent.click(screen.getByRole("button", { name: /Reset all/i }));
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByTestId("active-filters-banner"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-attribution-row-MSFT"),
    ).toBeInTheDocument();

    // Re-activate Pinned and clear via its own active filter chip
    fireEvent.click(pinnedBtn);
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByTestId("active-filter-chip-pinned"));
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("ticker-attribution-row-MSFT"),
    ).toBeInTheDocument();
  });

  it("updates Copy Track Record Markdown and print masthead with Pinned Only scope and strictly visible filtered calls", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    togglePinnedTicker("NVDA");
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    try {
      renderPerformancePage();

      const pinnedBtn = await screen.findByTestId("perf-filter-pinned");
      const copyBtn = screen.getByTestId("performance-copy-record-btn");

      // Activate Pinned Only -> Copy Track Record narrows to NVDA and adds Pinned Only scope note
      fireEvent.click(pinnedBtn);
      expect(screen.getByTestId("performance-print-filters")).toHaveTextContent(
        "Pinned Only (2)",
      );

      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });

      const pinnedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(pinnedMd).toContain("**Scope:** Pinned Only");
      expect(pinnedMd).toContain("| Scored Calls | 2 |");
      expect(pinnedMd).toContain("| Directional Hit Rate | 100.0% (2/2) |");
      expect(pinnedMd).toContain("| Pending / Total | 0 pending / 2 total |");
      expect(pinnedMd).toContain("| NVDA | 2 | 100.0% (2/2) |");
      expect(pinnedMd).not.toContain("| MSFT |");
      expect(pinnedMd).not.toContain("| LLY |");

      // Toggle Pinned OFF -> Copy Track Record restores full scope without Pinned Only note
      fireEvent.click(pinnedBtn);
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(2);
      });

      const fullMd = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(fullMd).not.toContain("Pinned Only");
      expect(fullMd).toContain("| NVDA |");
      expect(fullMd).toContain("| MSFT |");
      expect(fullMd).toContain("| LLY |");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("enforces strict export default ONLY, zero .al-glass, zero backdrop-blur, print:hidden, and mobile-safe flex-wrap invariants", async () => {
    const pageModule = await import("@/app/performance/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/performance/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(/\bal-glass\b/);
    expect(pageSource).not.toMatch(/\bbackdrop-blur\b/);
    expect(pageSource).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m,
    );

    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    togglePinnedTicker("NVDA");
    mockedFetchPerformance.mockResolvedValue(makeReport(US_SAMPLE_CALLS, "us"));

    const { container } = renderPerformancePage();
    const pinnedBtn = await screen.findByTestId("perf-filter-pinned");
    fireEvent.click(pinnedBtn);

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();

    expect(pinnedBtn.className).toContain("al-print-hide");
    expect(pinnedBtn.className).toContain("print:hidden");
    expect(pinnedBtn.className).toContain("whitespace-nowrap");
    expect(pinnedBtn.className).toContain("max-w-full");
    expect(pinnedBtn.className).toContain("shrink-0");
    expect(pinnedBtn.className).not.toContain("al-glass");
    expect(pinnedBtn.className).not.toContain("backdrop-blur");
    expect(pinnedBtn.className).not.toContain("al-chip-btn");

    const group = pinnedBtn.closest('[role="group"]');
    expect(group).not.toBeNull();
    expect(group?.className).toContain("min-w-0");
    expect(group?.className).toContain("max-w-full");
    expect(group?.className).toContain("flex-wrap");

    const pinnedBadges = screen.getAllByTestId("perf-pinned-badge");
    expect(pinnedBadges.length).toBeGreaterThanOrEqual(2);
    for (const badge of pinnedBadges) {
      expect(badge.className).not.toContain("al-glass");
      expect(badge.className).not.toContain("backdrop-blur");
    }
  });
});
