/**
 * Unit & component tests for Milestone Cycle 178 Track 178B (175th Vitest Suite):
 * Live `/performance` PerTickerAttribution 3-Lens Sort (`Calls` / `Hit Rate %` / `Avg Return`)
 * & Sorted 1-Click `Copy Matrix` Markdown Export.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PerformanceCall, PerformanceReport } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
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
    change_pct: 4.0,
    excess_return_pct: 2.0,
    correct: true,
    created_at: "2026-12-10",
    signal_card_id: 501,
    market: "us",
    ...overrides,
  };
}

function makeReport(
  calls: PerformanceCall[],
  market: "us" | "hk" = "us",
): PerformanceReport {
  const scored = calls.filter((c) => c.correct != null);
  const correct = calls.filter((c) => c.correct === true);
  const hitRate = scored.length > 0 ? correct.length / scored.length : null;
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: calls.length,
      scored: scored.length,
      pending: calls.filter((c) => c.correct == null && c.change_pct == null)
        .length,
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
    avg_followed_return_pct: 2.8,
    median_followed_return_pct: 2.6,
    avg_excess_followed_pct: 1.4,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 1.1,
    },
    brier_score: 0.18,
    information_coefficient: 0.31,
    calibration: [],
    by_agent: [
      {
        key: "Supply Chain Analyst",
        n: scored.length,
        correct: correct.length,
        hit_rate: hitRate,
      },
    ],
    by_source: [
      {
        key: "analyst",
        n: scored.length,
        correct: correct.length,
        hit_rate: hitRate,
      },
    ],
    by_market: [
      {
        key: market,
        n: scored.length,
        correct: correct.length,
        hit_rate: hitRate,
      },
    ],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-12", equity: 1.07 },
    ],
    max_drawdown_pct: 1.3,
    sharpe: 1.55,
    turnover: scored.length,
    cost_per_correct_usd: 0.014,
    estimated_cost_usd: 0.07,
    alerts: [],
    latest: {},
    calls,
  };
}

/**
 * 4-ticker US fixture whose 3 sort lenses produce 3 distinct orders:
 * - NVDA: 3 scored (2/3 = 66.7%) + 1 pending, avgReturn +2.50%, avgExcess +1.20%
 * - LLY:  2 scored (2/2 = 100.0%),            avgReturn +3.50%, avgExcess +2.00%
 * - MSFT: 2 scored (1/2 = 50.0%),             avgReturn -1.00%, avgExcess -1.50%
 * - TSLA: 1 scored (1/1 = 100.0%),            avgReturn +8.40%, avgExcess +6.10%
 *
 * Expected orders:
 * - Calls:      NVDA -> LLY -> MSFT -> TSLA
 * - Hit Rate %: LLY -> TSLA -> NVDA -> MSFT
 * - Avg Return: TSLA -> LLY -> NVDA -> MSFT
 */
const MULTI_LENS_US_CALLS: PerformanceCall[] = [
  makeCall({
    id: 101,
    ticker: "NVDA",
    change_pct: 6.0,
    excess_return_pct: 4.2,
    correct: true,
    created_at: "2026-12-12",
  }),
  makeCall({
    id: 102,
    ticker: "NVDA",
    change_pct: 3.0,
    excess_return_pct: 1.8,
    correct: true,
    created_at: "2026-12-10",
  }),
  makeCall({
    id: 103,
    ticker: "NVDA",
    change_pct: -1.5,
    excess_return_pct: -2.4,
    correct: false,
    created_at: "2026-12-08",
  }),
  makeCall({
    id: 104,
    ticker: "NVDA",
    change_pct: null,
    excess_return_pct: null,
    correct: null,
    created_at: "2026-12-14",
  }),
  makeCall({
    id: 201,
    ticker: "LLY",
    change_pct: 4.4,
    excess_return_pct: 2.8,
    correct: true,
    created_at: "2026-12-11",
  }),
  makeCall({
    id: 202,
    ticker: "LLY",
    change_pct: 2.6,
    excess_return_pct: 1.2,
    correct: true,
    created_at: "2026-12-09",
  }),
  makeCall({
    id: 301,
    ticker: "MSFT",
    change_pct: 2.0,
    excess_return_pct: 0.5,
    correct: true,
    created_at: "2026-12-07",
  }),
  makeCall({
    id: 302,
    ticker: "MSFT",
    change_pct: -4.0,
    excess_return_pct: -3.5,
    correct: false,
    created_at: "2026-12-06",
  }),
  makeCall({
    id: 401,
    ticker: "TSLA",
    change_pct: 8.4,
    excess_return_pct: 6.1,
    correct: true,
    created_at: "2026-12-13",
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

function getRenderedAttributionTickers(): string[] {
  const section = screen.getByTestId("ticker-attribution-section");
  const rows = section.querySelectorAll<HTMLElement>(
    '[data-testid^="ticker-attribution-row-"]',
  );
  return Array.from(rows).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace(
      "ticker-attribution-row-",
      "",
    ),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  window.history.replaceState({}, "", "/performance");
  mockedFetchPerformance.mockReset();
  mockedFetchPerformance.mockResolvedValue(
    makeReport(MULTI_LENS_US_CALLS, "us"),
  );
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  window.history.replaceState({}, "", "/performance");
  vi.restoreAllMocks();
});

describe("Cycle 178 Track 178B: /performance 3-Lens Per-Ticker Attribution Sort & Copy Matrix", () => {
  it("enforces strict Next.js 16 default-only page export on app/performance/page.tsx", async () => {
    const pageModule = await import("@/app/performance/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/performance/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m,
    );
  });

  it("preserves exact default Calls order on initial render (scored desc -> hitRate desc -> pending desc -> ticker asc)", async () => {
    renderPerformancePage();

    await expandDeepAnalytics();
    await screen.findByTestId("ticker-attribution-section");
    expect(getRenderedAttributionTickers()).toEqual([
      "NVDA",
      "LLY",
      "MSFT",
      "TSLA",
    ]);
  });

  it("hides both perf-attribution-sort-bar and perf-attribution-copy-btn when 0 tickers exist", async () => {
    mockedFetchPerformance.mockResolvedValue(makeReport([], "us"));

    renderPerformancePage();

    await expandDeepAnalytics();
    const section = await screen.findByTestId("ticker-attribution-section");
    expect(
      within(section).getByText("No calls to attribute in this filter yet."),
    ).toBeInTheDocument();
    expect(
      within(section).queryByTestId("perf-attribution-sort-bar"),
    ).not.toBeInTheDocument();
    expect(
      within(section).queryByTestId("perf-attribution-copy-btn"),
    ).not.toBeInTheDocument();
  });

  it("hides perf-attribution-sort-bar when only 1 ticker exists while keeping perf-attribution-copy-btn visible", async () => {
    mockedFetchPerformance.mockResolvedValue(
      makeReport(
        [
          makeCall({
            id: 1,
            ticker: "NVDA",
            change_pct: 5.5,
            excess_return_pct: 3.1,
            correct: true,
          }),
        ],
        "us",
      ),
    );

    renderPerformancePage();

    await expandDeepAnalytics();
    const section = await screen.findByTestId("ticker-attribution-section");
    expect(getRenderedAttributionTickers()).toEqual(["NVDA"]);
    expect(
      within(section).queryByTestId("perf-attribution-sort-bar"),
    ).not.toBeInTheDocument();
    expect(
      within(section).getByTestId("perf-attribution-copy-btn"),
    ).toBeInTheDocument();
  });

  it("renders perf-attribution-sort-bar with radiogroup/radio WAI-ARIA, print:hidden, mobile-safe flex-wrap, and 3 tactile pills", async () => {
    renderPerformancePage();

    await expandDeepAnalytics();
    const section = await screen.findByTestId("ticker-attribution-section");
    const sortBar = within(section).getByTestId("perf-attribution-sort-bar");

    expect(sortBar).toHaveAttribute("role", "radiogroup");
    expect(sortBar).toHaveAttribute(
      "aria-label",
      "Sort per-ticker attribution",
    );
    expect(sortBar.className).toContain("al-print-hide");
    expect(sortBar.className).toContain("print:hidden");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).toContain("flex-wrap");

    const callsPill = within(sortBar).getByTestId(
      "perf-attribution-sort-calls",
    );
    const accuracyPill = within(sortBar).getByTestId(
      "perf-attribution-sort-accuracy",
    );
    const returnPill = within(sortBar).getByTestId(
      "perf-attribution-sort-return",
    );

    expect(callsPill).toHaveTextContent("Calls");
    expect(accuracyPill).toHaveTextContent("Hit Rate %");
    expect(returnPill).toHaveTextContent("Avg Return");

    expect(callsPill).toHaveAttribute("role", "radio");
    expect(accuracyPill).toHaveAttribute("role", "radio");
    expect(returnPill).toHaveAttribute("role", "radio");

    expect(callsPill).toHaveAttribute("aria-checked", "true");
    expect(callsPill).toHaveAttribute("data-active", "true");
    expect(accuracyPill).toHaveAttribute("aria-checked", "false");
    expect(accuracyPill).toHaveAttribute("data-active", "false");
    expect(returnPill).toHaveAttribute("aria-checked", "false");
    expect(returnPill).toHaveAttribute("data-active", "false");
  });

  it("applies exact brushed-gold Light/Dark active styling and neutral inactive styling with zero .al-chip-btn clash", async () => {
    renderPerformancePage();

    await expandDeepAnalytics();
    const callsPill = await screen.findByTestId("perf-attribution-sort-calls");
    const accuracyPill = screen.getByTestId("perf-attribution-sort-accuracy");
    const returnPill = screen.getByTestId("perf-attribution-sort-return");

    const activeClasses = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ];
    const inactiveClasses = [
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
      "text-[var(--al-on-surface-muted)]",
      "hover:border-[var(--al-gold)]/55",
      "hover:text-[var(--al-on-surface)]",
    ];

    for (const pill of [callsPill, accuracyPill, returnPill]) {
      expect(pill.className).not.toContain("al-chip-btn");
    }

    for (const cls of activeClasses) {
      expect(callsPill.className).toContain(cls);
    }
    for (const cls of inactiveClasses) {
      expect(accuracyPill.className).toContain(cls);
      expect(returnPill.className).toContain(cls);
    }

    fireEvent.click(accuracyPill);
    for (const cls of activeClasses) {
      expect(accuracyPill.className).toContain(cls);
    }
    for (const cls of inactiveClasses) {
      expect(callsPill.className).toContain(cls);
      expect(returnPill.className).toContain(cls);
    }

    fireEvent.click(returnPill);
    for (const cls of activeClasses) {
      expect(returnPill.className).toContain(cls);
    }
    for (const cls of inactiveClasses) {
      expect(callsPill.className).toContain(cls);
      expect(accuracyPill.className).toContain(cls);
    }
  });

  it("reorders ticker attribution rows live across Calls, Hit Rate %, and Avg Return", async () => {
    renderPerformancePage();

    await expandDeepAnalytics();
    const callsPill = await screen.findByTestId("perf-attribution-sort-calls");
    const accuracyPill = screen.getByTestId("perf-attribution-sort-accuracy");
    const returnPill = screen.getByTestId("perf-attribution-sort-return");

    // 1. Default Calls
    expect(getRenderedAttributionTickers()).toEqual([
      "NVDA",
      "LLY",
      "MSFT",
      "TSLA",
    ]);

    // 2. Hit Rate %: LLY (100%, 2 scored) -> TSLA (100%, 1 scored) -> NVDA (66.7%) -> MSFT (50.0%)
    fireEvent.click(accuracyPill);
    expect(accuracyPill).toHaveAttribute("aria-checked", "true");
    expect(accuracyPill).toHaveAttribute("data-active", "true");
    expect(callsPill).toHaveAttribute("aria-checked", "false");
    expect(callsPill).toHaveAttribute("data-active", "false");
    expect(getRenderedAttributionTickers()).toEqual([
      "LLY",
      "TSLA",
      "NVDA",
      "MSFT",
    ]);

    // 3. Avg Return: TSLA (+8.40%) -> LLY (+3.50%) -> NVDA (+2.50%) -> MSFT (-1.00%)
    fireEvent.click(returnPill);
    expect(returnPill).toHaveAttribute("aria-checked", "true");
    expect(returnPill).toHaveAttribute("data-active", "true");
    expect(accuracyPill).toHaveAttribute("aria-checked", "false");
    expect(getRenderedAttributionTickers()).toEqual([
      "TSLA",
      "LLY",
      "NVDA",
      "MSFT",
    ]);

    // 4. Back to Calls
    fireEvent.click(callsPill);
    expect(callsPill).toHaveAttribute("aria-checked", "true");
    expect(getRenderedAttributionTickers()).toEqual([
      "NVDA",
      "LLY",
      "MSFT",
      "TSLA",
    ]);
  });

  it("plays playDeskSound('tick') when switching lenses and stays silent when clicking the already-active lens", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    await expandDeepAnalytics();
    soundSpy.mockClear();
    const callsPill = await screen.findByTestId("perf-attribution-sort-calls");
    const accuracyPill = screen.getByTestId("perf-attribution-sort-accuracy");
    const returnPill = screen.getByTestId("perf-attribution-sort-return");

    // Clicking already-active Calls stays silent
    fireEvent.click(callsPill);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Hit Rate % plays tick
    fireEvent.click(accuracyPill);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Clicking already-active Hit Rate % stays silent
    fireEvent.click(accuracyPill);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching to Avg Return plays tick
    fireEvent.click(returnPill);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Switching back to Calls plays tick
    fireEvent.click(callsPill);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
  });

  it("ranks null hitRate / null avgReturnPct pending-only rows strictly last below 0% hit rate and negative returns", async () => {
    const callsWithNulls: PerformanceCall[] = [
      // Pending-only tickers (null hitRate, null avgReturnPct)
      makeCall({
        id: 1,
        ticker: "AMD",
        change_pct: null,
        excess_return_pct: null,
        correct: null,
      }),
      makeCall({
        id: 2,
        ticker: "AMD",
        change_pct: null,
        excess_return_pct: null,
        correct: null,
      }),
      makeCall({
        id: 3,
        ticker: "META",
        change_pct: null,
        excess_return_pct: null,
        correct: null,
      }),
      // Scored 0% hit rate with negative return -6.50%
      makeCall({
        id: 4,
        ticker: "AAPL",
        change_pct: -6.5,
        excess_return_pct: -8.0,
        correct: false,
      }),
      // Scored 100% hit rate with positive return +4.00%
      makeCall({
        id: 5,
        ticker: "NVDA",
        change_pct: 4.0,
        excess_return_pct: 2.5,
        correct: true,
      }),
    ];
    mockedFetchPerformance.mockResolvedValue(makeReport(callsWithNulls, "us"));

    renderPerformancePage();

    await expandDeepAnalytics();
    await screen.findByTestId("perf-attribution-sort-bar");

    // Calls: NVDA (1 scored, 100%) -> AAPL (1 scored, 0%) -> AMD (0 scored, 2 pending) -> META (0 scored, 1 pending)
    expect(getRenderedAttributionTickers()).toEqual([
      "NVDA",
      "AAPL",
      "AMD",
      "META",
    ]);

    // Hit Rate %: NVDA (100%) -> AAPL (0%) -> AMD (null) -> META (null)
    fireEvent.click(screen.getByTestId("perf-attribution-sort-accuracy"));
    expect(getRenderedAttributionTickers()).toEqual([
      "NVDA",
      "AAPL",
      "AMD",
      "META",
    ]);

    // Avg Return: NVDA (+4.00%) -> AAPL (-6.50%) -> AMD (null) -> META (null)
    fireEvent.click(screen.getByTestId("perf-attribution-sort-return"));
    expect(getRenderedAttributionTickers()).toEqual([
      "NVDA",
      "AAPL",
      "AMD",
      "META",
    ]);
  });

  it("applies exact deterministic tie-breakers on Hit Rate % (scored -> avgReturn -> ticker) and Avg Return (hitRate -> scored -> ticker)", async () => {
    const tieBreakCalls: PerformanceCall[] = [
      // Accuracy tie: AAPL & AMZN both 100%, 1 scored; AMZN has higher avgReturn (+5.0 vs +2.0)
      makeCall({
        id: 1,
        ticker: "AAPL",
        change_pct: 2.0,
        excess_return_pct: 1.0,
        correct: true,
      }),
      makeCall({
        id: 2,
        ticker: "AMZN",
        change_pct: 5.0,
        excess_return_pct: 3.0,
        correct: true,
      }),
      // Return tie with AMZN (+5.0%): GOOGL has 50% hit rate (1 hit +10.0%, 1 miss 0.0% -> avg +5.0%)
      makeCall({
        id: 3,
        ticker: "GOOGL",
        change_pct: 10.0,
        excess_return_pct: 8.0,
        correct: true,
      }),
      makeCall({
        id: 4,
        ticker: "GOOGL",
        change_pct: 0.0,
        excess_return_pct: -1.0,
        correct: false,
      }),
      // Return + hitRate + scored tie with AAPL (+2.0%, 100%, 1 scored): AVGO vs AAPL -> ticker asc ("AAPL" before "AVGO")
      makeCall({
        id: 5,
        ticker: "AVGO",
        change_pct: 2.0,
        excess_return_pct: 1.0,
        correct: true,
      }),
    ];
    mockedFetchPerformance.mockResolvedValue(makeReport(tieBreakCalls, "us"));

    renderPerformancePage();

    await expandDeepAnalytics();
    await screen.findByTestId("perf-attribution-sort-bar");

    // Hit Rate %:
    // 100% group (all 1 scored): AMZN (+5.0%) -> AAPL (+2.0%, A-A) -> AVGO (+2.0%, A-V)
    // 50% group: GOOGL
    fireEvent.click(screen.getByTestId("perf-attribution-sort-accuracy"));
    expect(getRenderedAttributionTickers()).toEqual([
      "AMZN",
      "AAPL",
      "AVGO",
      "GOOGL",
    ]);

    // Avg Return:
    // +5.0% group: AMZN (100% hitRate) -> GOOGL (50% hitRate)
    // +2.0% group (both 100%, 1 scored): AAPL -> AVGO (ticker asc)
    fireEvent.click(screen.getByTestId("perf-attribution-sort-return"));
    expect(getRenderedAttributionTickers()).toEqual([
      "AMZN",
      "GOOGL",
      "AAPL",
      "AVGO",
    ]);
  });

  it("keeps performance-best-vs-worst-link (computeBestVsWorstPair) intact regardless of active attribution sort mode", async () => {
    renderPerformancePage();

    await expandDeepAnalytics();
    const compareLink = await screen.findByTestId(
      "performance-best-vs-worst-link",
    );
    // computeBestVsWorstPair ranks by hitRate desc -> avgReturn desc: top = TSLA (100%, +8.4%), bottom = MSFT (50%, -1.0%)
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=TSLA&compare=MSFT",
    );
    expect(compareLink).toHaveTextContent("Compare TSLA vs MSFT");

    fireEvent.click(screen.getByTestId("perf-attribution-sort-accuracy"));
    expect(
      screen.getByTestId("performance-best-vs-worst-link"),
    ).toHaveAttribute("href", "/tickers?ticker=TSLA&compare=MSFT");

    fireEvent.click(screen.getByTestId("perf-attribution-sort-return"));
    expect(
      screen.getByTestId("performance-best-vs-worst-link"),
    ).toHaveAttribute("href", "/tickers?ticker=TSLA&compare=MSFT");
  });

  it("preserves active ticker drill-down selection and Show all tickers reset while switching sort modes", async () => {
    renderPerformancePage();

    await expandDeepAnalytics();
    const nvdaRow = await screen.findByTestId("ticker-attribution-row-NVDA");
    fireEvent.click(within(nvdaRow).getByRole("button"));

    expect(
      screen.getByTestId("ticker-attribution-active-badge"),
    ).toHaveTextContent("Filtered: NVDA");
    expect(within(nvdaRow).getByRole("button")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Reorder by Avg Return -> NVDA moves to 3rd slot but stays selected & calls remain filtered
    fireEvent.click(screen.getByTestId("perf-attribution-sort-return"));
    expect(getRenderedAttributionTickers()).toEqual([
      "TSLA",
      "LLY",
      "NVDA",
      "MSFT",
    ]);
    expect(
      screen.getByTestId("ticker-attribution-active-badge"),
    ).toHaveTextContent("Filtered: NVDA");
    expect(
      within(screen.getByTestId("ticker-attribution-row-NVDA")).getByRole(
        "button",
      ),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("calls-ticker-badge")).toHaveTextContent(
      "NVDA · 4 of 9",
    );

    // Show all tickers clears drill-down while keeping current sort order
    fireEvent.click(screen.getByRole("button", { name: /Show all tickers/i }));
    expect(
      screen.queryByTestId("ticker-attribution-active-badge"),
    ).not.toBeInTheDocument();
    expect(getRenderedAttributionTickers()).toEqual([
      "TSLA",
      "LLY",
      "NVDA",
      "MSFT",
    ]);
  });

  it("composes cleanly with My Book and Pinned badges and dynamically hides the sort bar when filtered down to 1 ticker", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 140 });
    upsertPortfolioHolding({ ticker: "TSLA", shares: 5, avgCost: 260 });
    togglePinnedTicker("NVDA");

    renderPerformancePage();

    await expandDeepAnalytics();
    const myBookBtn = await screen.findByTestId(
      "performance-my-book-filter-btn",
    );
    const pinnedBtn = screen.getByTestId("perf-filter-pinned");

    // Filter to My Book (2 tickers: NVDA & TSLA) -> sort bar visible and reorders them cleanly
    fireEvent.click(myBookBtn);
    expect(
      screen.getByTestId("ticker-attribution-my-book-badge"),
    ).toHaveTextContent("My Book · 2 tickers");
    expect(screen.getByTestId("perf-attribution-sort-bar")).toBeInTheDocument();
    expect(getRenderedAttributionTickers()).toEqual(["NVDA", "TSLA"]);

    fireEvent.click(screen.getByTestId("perf-attribution-sort-return"));
    expect(getRenderedAttributionTickers()).toEqual(["TSLA", "NVDA"]);
    expect(
      within(screen.getByTestId("ticker-attribution-row-NVDA")).getByTestId(
        "perf-in-book-badge-NVDA",
      ),
    ).toHaveTextContent("In Book");
    expect(
      within(screen.getByTestId("ticker-attribution-row-NVDA")).getByTestId(
        "perf-pinned-badge",
      ),
    ).toHaveTextContent("★ Pinned");

    // Compose with Pinned -> narrows to 1 ticker (NVDA) -> sort bar hides, Copy Matrix remains
    fireEvent.click(pinnedBtn);
    expect(getRenderedAttributionTickers()).toEqual(["NVDA"]);
    expect(
      screen.queryByTestId("perf-attribution-sort-bar"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("perf-attribution-copy-btn"),
    ).toBeInTheDocument();
  });

  it("copies clean Markdown table reflecting default Calls sort order via copyTextToClipboard", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    await expandDeepAnalytics();
    const copyBtn = await screen.findByTestId("perf-attribution-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Matrix");
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    const lines = md.split("\n");

    expect(lines[0]).toBe(
      "# MarketPulse Per-Ticker Attribution (Sorted by Calls)",
    );
    expect(lines[2]).toBe(
      "| Ticker | Company | Hit Rate | Scored | Avg Return | vs Benchmark |",
    );
    expect(lines[3]).toBe("| --- | --- | --- | --- | --- | --- |");
    expect(lines.slice(4)).toEqual([
      "| NVDA | NVIDIA | 66.7% | 2/3 (1 pending) | +2.50% | +1.20% (SPY) |",
      "| LLY | Eli Lilly | 100.0% | 2/2 | +3.50% | +2.00% (SPY) |",
      "| MSFT | Microsoft | 50.0% | 1/2 | -1.00% | -1.50% (SPY) |",
      "| TSLA | Tesla | 100.0% | 1/1 | +8.40% | +6.10% (SPY) |",
    ]);
  });

  it("updates Copy Matrix Markdown header and row order dynamically when sorted by Hit Rate % and Avg Return", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    await expandDeepAnalytics();
    const copyBtn = await screen.findByTestId("perf-attribution-copy-btn");

    // 1. Hit Rate %
    fireEvent.click(screen.getByTestId("perf-attribution-sort-accuracy"));
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const accMd = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(accMd).toContain(
      "# MarketPulse Per-Ticker Attribution (Sorted by Hit Rate %)",
    );
    const accRows = accMd.split("\n").slice(4);
    expect(accRows.map((line) => line.split("|")[1]?.trim())).toEqual([
      "LLY",
      "TSLA",
      "NVDA",
      "MSFT",
    ]);

    // 2. Avg Return
    fireEvent.click(screen.getByTestId("perf-attribution-sort-return"));
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const retMd = String(copySpy.mock.calls[1]?.[0] ?? "");
    expect(retMd).toContain(
      "# MarketPulse Per-Ticker Attribution (Sorted by Avg Return)",
    );
    const retRows = retMd.split("\n").slice(4);
    expect(retRows.map((line) => line.split("|")[1]?.trim())).toEqual([
      "TSLA",
      "LLY",
      "NVDA",
      "MSFT",
    ]);
  });

  it("exports bilingual HKEX company names, ^HSI benchmarks, and em-dash fallback for unlisted tickers in sorted Copy Matrix", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    const hkCalls: PerformanceCall[] = [
      makeCall({
        id: 701,
        ticker: "0700.HK",
        change_pct: 5.2,
        excess_return_pct: 3.1,
        correct: true,
        market: "hk",
      }),
      makeCall({
        id: 702,
        ticker: "9988.HK",
        change_pct: 1.8,
        excess_return_pct: 0.4,
        correct: true,
        market: "hk",
      }),
      makeCall({
        id: 703,
        ticker: "0001.HK",
        change_pct: 7.5,
        excess_return_pct: null,
        correct: true,
        market: "hk",
      }),
    ];
    mockedFetchPerformance.mockResolvedValue(makeReport(hkCalls, "hk"));

    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    await expandDeepAnalytics();
    await screen.findByTestId("ticker-attribution-row-0700.HK");
    fireEvent.click(screen.getByTestId("perf-attribution-sort-return"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-attribution-copy-btn"));
      await Promise.resolve();
    });

    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(md.split("\n").slice(4)).toEqual([
      "| 0001.HK | — | 100.0% | 1/1 | +7.50% | — |",
      "| 0700.HK | Tencent 騰訊 | 100.0% | 1/1 | +5.20% | +3.10% (^HSI) |",
      "| 9988.HK | Alibaba 阿里巴巴 | 100.0% | 1/1 | +1.80% | +0.40% (^HSI) |",
    ]);
  });

  it("flips Copy Matrix to emerald <Check /> + Copied with playDeskSound('complete'), zero literal '✓', and auto-resets after 2000ms", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    await expandDeepAnalytics();
    soundSpy.mockClear();
    const copyBtn = await screen.findByTestId("perf-attribution-copy-btn");
    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveAttribute("data-copy-state", "copied");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).not.toContain("bg-emerald-500/15");
    expect(copyBtn.className).toContain("text-emerald-700");
    expect(copyBtn.className).toContain("dark:text-emerald-300");

    // Still Copied at 1999ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copied");

    // Reverts cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copy Matrix");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveAttribute("data-copy-state", "idle");
  });

  it("resets Copied feedback immediately when the user switches sort lens before the 2000ms timer expires", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    await expandDeepAnalytics();
    const copyBtn = await screen.findByTestId("perf-attribution-copy-btn");
    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn.textContent?.trim()).toBe("Copied");

    // Switching sort lens resets Copy Matrix immediately
    fireEvent.click(screen.getByTestId("perf-attribution-sort-return"));
    expect(copyBtn.textContent?.trim()).toBe("Copy Matrix");
    expect(copyBtn).toHaveAttribute("data-copied", "false");

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copy Matrix");
  });

  it("handles clipboard rejection and false return gracefully with Copy failed state, no crash, and no complete chime", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockRejectedValueOnce(new Error("Clipboard permission denied"))
      .mockResolvedValueOnce(false);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    await expandDeepAnalytics();
    soundSpy.mockClear();
    const copyBtn = await screen.findByTestId("perf-attribution-copy-btn");
    vi.useFakeTimers();

    // 1. Clipboard throws / rejects
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn.textContent?.trim()).toBe("Copy failed");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveAttribute("data-copy-state", "error");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copy Matrix");

    // 2. Clipboard returns false
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn.textContent?.trim()).toBe("Copy failed");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copy Matrix");
  });

  it("cleans up the 2000ms copy timeout on unmount and enforces zero .al-glass, zero backdrop-blur, and zero .al-chip-btn on new controls", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container, unmount } = renderPerformancePage();

    await expandDeepAnalytics();
    const copyBtn = await screen.findByTestId("perf-attribution-copy-btn");
    const sortBar = screen.getByTestId("perf-attribution-sort-bar");
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    // Visual & architecture guards in live DOM
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();
    expect(sortBar.className).not.toContain("al-glass");
    expect(sortBar.className).not.toContain("backdrop-blur");
    expect(copyBtn.className).not.toContain("al-chip-btn");
    expect(copyBtn.className).not.toContain("al-glass");
    expect(copyBtn.className).not.toContain("backdrop-blur");

    // Source-level zero-glass / zero-backdrop-blur guard on app/performance/page.tsx
    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/performance/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(/\bal-glass\b/);
    expect(pageSource).not.toMatch(/\bbackdrop-blur\b/);

    // Unmount cleans up pending copy timeout safely
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();
  });
});
