/**
 * Unit & integration tests for Cycle 181 — Track 181C:
 * ListBoard (/list) Conditional 1-Click `Mark Filtered Done (N)` & Stacked `Reset Filters (N)` Accelerator.
 *
 * Covers:
 * - Pure helpers: `computeUnreviewedFilteredTickers` and `countActiveListFilters`
 * - Conditional `Mark Filtered Done (N)` (`list-mark-filtered-reviewed-btn`, threshold >= 2)
 * - 2-second solid emerald confirmation badge (`list-mark-filtered-done-badge`) + unmount cleanup
 * - `Unreviewed (N)` auto-clear interoperability (zero stale empty screen) & HKEX scoping
 * - Conditional stacked `Reset Filters (N)` (`list-active-filters-reset-btn`, threshold >= 2)
 * - Solid editorial styling, single SVG checkmarks, `al-print-hide print:hidden`, and mobile-safe layout
 */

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

import {
  ListBoard,
  clearListCatalystCache,
  computeUnreviewedFilteredTickers,
  countActiveListFilters,
} from "@/components/ListBoard";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import type { MarketQuotesResponse, PerformanceReport } from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
}));

vi.mock("@/lib/api", () => ({
  addToWatchlist: vi.fn(),
  cancelBatch: vi.fn(),
  createBatch: vi.fn(),
  fetchAgents: vi.fn(),
  fetchBatch: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchRun: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
  previewBatch: vi.fn(),
  removeFromWatchlist: vi.fn(),
  retryBatch: vi.fn(),
  triggerBoardRun: vi.fn(),
}));

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

function renderWithProviders(ui: React.ReactElement) {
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

function MarketSwitchControls() {
  const { market, setMarket } = useMarket();
  return (
    <div>
      <span data-testid="test-active-market">{market}</span>
      <button
        type="button"
        data-testid="test-switch-us"
        onClick={() => setMarket("us")}
      >
        US
      </button>
      <button
        type="button"
        data-testid="test-switch-hk"
        onClick={() => setMarket("hk")}
      >
        HK
      </button>
    </div>
  );
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function readStoredReviewedTickers(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

function seedReviewedTicker(ticker: string): void {
  const sym = ticker.trim().toUpperCase();
  const key = getCommuteReviewedStorageKey();
  const existing = readStoredReviewedTickers();
  if (!existing.includes(sym)) {
    existing.push(sym);
  }
  window.localStorage.setItem(key, JSON.stringify(existing));
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 18101,
    ticker: "NVDA",
    run_id: "run-181",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Blackwell rack shipments accelerate hyperscaler demand.",
    key_catalyst: "CoWoS allocation expansion",
    key_risk: "Export license tightening",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    llm_model: "ollama/qwen3.5:9b",
    llm_prompt_tokens: 10_000,
    llm_completion_tokens: 2_000,
    created_at: "2026-12-20T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeUsQuotes(): MarketQuotesResponse {
  return {
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: 5,
    rows: [
      {
        ticker: "NVDA",
        sectors: ["AI & Semiconductors"],
        price: 196.4,
        change_1d_pct: 4.2,
        change_1w_pct: 5.1,
        volume: 42_000_000,
        error: null,
      },
      {
        ticker: "AMD",
        sectors: ["AI & Semiconductors"],
        price: 162.8,
        change_1d_pct: 1.8,
        change_1w_pct: 2.3,
        volume: 31_000_000,
        error: null,
      },
      {
        ticker: "MSFT",
        sectors: ["Cloud & Software"],
        price: 448.2,
        change_1d_pct: 0.7,
        change_1w_pct: 1.4,
        volume: 18_500_000,
        error: null,
      },
      {
        ticker: "TSLA",
        sectors: ["EV & Autonomy"],
        price: 230.1,
        change_1d_pct: -3.6,
        change_1w_pct: -4.2,
        volume: 55_000_000,
        error: null,
      },
      {
        ticker: "AAPL",
        sectors: ["Consumer Tech"],
        price: 224.5,
        change_1d_pct: 0.3,
        change_1w_pct: 0.9,
        volume: 28_000_000,
        error: null,
      },
    ],
  };
}

function makeHkQuotes(): MarketQuotesResponse {
  return {
    market: { id: "hk", name: "Hong Kong", currency: "HKD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: 3,
    rows: [
      {
        ticker: "0700.HK",
        sectors: ["China Tech"],
        price: 412.6,
        change_1d_pct: 3.4,
        change_1w_pct: 4.0,
        volume: 15_000_000,
        error: null,
      },
      {
        ticker: "9988.HK",
        sectors: ["China Tech"],
        price: 92.8,
        change_1d_pct: 1.9,
        change_1w_pct: 2.1,
        volume: 24_000_000,
        error: null,
      },
      {
        ticker: "1299.HK",
        sectors: ["Financials"],
        price: 62.1,
        change_1d_pct: -0.5,
        change_1w_pct: -0.9,
        volume: 9_000_000,
        error: null,
      },
    ],
  };
}

function makePerformance(): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: { calls: 4, scored: 3, pending: 1, correct: 2 },
    hit_rate: 0.67,
    directional_hit_rate: 0.67,
    wilson_low: 0.3,
    wilson_high: 0.9,
    p_value_vs_coin: 0.5,
    significant: false,
    avg_followed_return_pct: 2.0,
    median_followed_return_pct: 1.5,
    avg_excess_followed_pct: 1.1,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 0.8,
    },
    brier_score: 0.2,
    information_coefficient: 0.2,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: 1.0,
    sharpe: 1.0,
    turnover: 1,
    cost_per_correct_usd: 0,
    estimated_cost_usd: 0,
    alerts: [],
    latest: {},
    calls: [],
  };
}

function makeCoveredUsCards(): SignalCard[] {
  return [
    makeCard({
      id: 18101,
      ticker: "NVDA",
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.9,
    }),
    makeCard({
      id: 18102,
      ticker: "AMD",
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.84,
    }),
    makeCard({
      id: 18103,
      ticker: "MSFT",
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.82,
    }),
    makeCard({
      id: 18104,
      ticker: "TSLA",
      signal: "BEARISH",
      conviction: 3,
      confidence: 0.78,
    }),
  ];
}

function setupStandardApiMocks(
  cards: SignalCard[] = makeCoveredUsCards(),
  quotesImpl?: (mkt: string) => MarketQuotesResponse,
): void {
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (mkt) =>
    quotesImpl
      ? quotesImpl(mkt)
      : mkt === "hk"
        ? makeHkQuotes()
        : makeUsQuotes(),
  );
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 100,
  });
  vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-24T00:00:00Z",
    items: [],
  });
}

function visibleRowTickers(): (string | null)[] {
  return screen
    .queryAllByTestId("list-quote-row")
    .map((row) => row.getAttribute("data-ticker"));
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearListCatalystCache();
  deskAudio.setDeskSoundEnabled(false);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearListCatalystCache();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure Helpers ──────────────────────────────────────────────────────────

describe("Cycle 181C: ListBoard pure batch-triage & active-filter helpers", () => {
  it("1. computeUnreviewedFilteredTickers deduplicates, uppercases US/HKEX tickers, excludes reviewed entries case-insensitively, and preserves order", () => {
    const visibleCovered = [
      " nvda ",
      "NVDA",
      "0700.hk",
      "msft",
      "0700.HK",
      "tsla",
    ];
    const reviewed = new Set([" msft ", "TSLA"]);

    const result = computeUnreviewedFilteredTickers(visibleCovered, reviewed);
    expect(result).toEqual(["NVDA", "0700.HK"]);
  });

  it("2. computeUnreviewedFilteredTickers returns empty array for empty/blank inputs or when all tickers are reviewed without mutating inputs", () => {
    const input = ["NVDA", "MSFT"] as const;
    const reviewed = new Set(["NVDA", "MSFT"]);

    expect(computeUnreviewedFilteredTickers([], new Set())).toEqual([]);
    expect(computeUnreviewedFilteredTickers(["", "   "], new Set())).toEqual([]);
    expect(computeUnreviewedFilteredTickers(input, reviewed)).toEqual([]);
    expect(input).toEqual(["NVDA", "MSFT"]);
    expect([...reviewed]).toEqual(["NVDA", "MSFT"]);
  });

  it("3. countActiveListFilters returns 0 for default/empty state and counts each individual non-default filter accurately", () => {
    expect(countActiveListFilters({})).toBe(0);
    expect(
      countActiveListFilters({
        query: "   ",
        sector: "all",
        signalFilter: "ALL",
        investorLens: "all",
        inBookOnly: false,
        pinnedOnly: false,
        notedOnly: false,
        unreviewedOnly: false,
        gapsOnly: false,
      }),
    ).toBe(0);

    expect(countActiveListFilters({ query: "NV" })).toBe(1);
    expect(countActiveListFilters({ sector: "AI & Semiconductors" })).toBe(1);
    expect(countActiveListFilters({ signalFilter: "bullish" })).toBe(1);
    expect(countActiveListFilters({ investorLens: "commuter" })).toBe(1);
    expect(countActiveListFilters({ inBookOnly: true })).toBe(1);
    expect(countActiveListFilters({ pinnedOnly: true })).toBe(1);
    expect(countActiveListFilters({ notedOnly: true })).toBe(1);
    expect(countActiveListFilters({ unreviewedOnly: true })).toBe(1);
    expect(countActiveListFilters({ gapsOnly: true })).toBe(1);
  });

  it("4. countActiveListFilters sums stacked filters across all 9 dimensions and prevents double-counting when quickFilter overlaps pinnedOnly or gapsOnly", () => {
    expect(
      countActiveListFilters({
        query: "NVDA",
        sector: "AI & Semiconductors",
        signalFilter: "bullish",
        investorLens: "swing",
        inBookOnly: true,
        pinnedOnly: true,
        notedOnly: true,
        unreviewedOnly: true,
        gapsOnly: true,
      }),
    ).toBe(9);

    expect(
      countActiveListFilters({
        quickFilter: "pinned",
        pinnedOnly: true,
        inBookOnly: true,
      }),
    ).toBe(2);

    expect(
      countActiveListFilters({
        quickFilter: "gaps",
        gapsOnly: true,
        sector: "AI & Semiconductors",
      }),
    ).toBe(2);
  });
});

// ── 2. Conditional Mark Filtered Done (N) ───────────────────────────────────

describe("Cycle 181C: ListBoard conditional Mark Filtered Done (N) accelerator", () => {
  it("5. hides list-mark-filtered-reviewed-btn at 0 or 1 unreviewed covered tickers and shows it beside list-blitz-filtered-btn at >= 2", async () => {
    // 0 covered tickers -> hidden
    setupStandardApiMocks([]);
    const first = renderWithProviders(<ListBoard />);
    await screen.findAllByTestId("list-quote-row");
    expect(
      screen.queryByTestId("list-mark-filtered-reviewed-btn"),
    ).not.toBeInTheDocument();
    first.unmount();

    // 1 unreviewed covered ticker (3 of 4 already reviewed) -> hidden (strictly >= 2)
    seedReviewedTicker("NVDA");
    seedReviewedTicker("AMD");
    seedReviewedTicker("MSFT");
    setupStandardApiMocks(makeCoveredUsCards());
    const second = renderWithProviders(<ListBoard />);
    await screen.findAllByTestId("list-quote-row");
    expect(screen.getByTestId("list-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (4)",
    );
    expect(
      screen.queryByTestId("list-mark-filtered-reviewed-btn"),
    ).not.toBeInTheDocument();
    second.unmount();

    // 2 unreviewed covered tickers -> visible right beside Blitz Filtered
    clearCommuteReviewed();
    seedReviewedTicker("MSFT");
    seedReviewedTicker("TSLA");
    renderWithProviders(<ListBoard />);
    const markBtn = await screen.findByTestId("list-mark-filtered-reviewed-btn");
    const blitzBtn = screen.getByTestId("list-blitz-filtered-btn");
    expect(markBtn).toHaveTextContent("Mark Filtered Done (2)");
    expect(markBtn.parentElement).toBe(blitzBtn.parentElement);
    expect(blitzBtn.nextElementSibling).toBe(markBtn);
  });

  it("6. dynamically updates Mark Filtered Done (N) count across Bullish, Sector, In Book, and Search filters", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 150 });
    upsertPortfolioHolding({ ticker: "AAPL", shares: 5, avgCost: 200 });
    setupStandardApiMocks();

    renderWithProviders(<ListBoard />);
    const markBtn = await screen.findByTestId("list-mark-filtered-reviewed-btn");
    expect(markBtn).toHaveTextContent("Mark Filtered Done (4)");

    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });

    // Bullish -> NVDA, AMD, MSFT (3)
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));
    expect(
      screen.getByTestId("list-mark-filtered-reviewed-btn"),
    ).toHaveTextContent("Mark Filtered Done (3)");

    // + AI & Semiconductors sector -> NVDA, AMD (2)
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "AI & Semiconductors" }),
    );
    expect(
      screen.getByTestId("list-mark-filtered-reviewed-btn"),
    ).toHaveTextContent("Mark Filtered Done (2)");

    // + In Book -> only NVDA (1) -> hides cleanly below threshold 2
    fireEvent.click(within(quickGroup).getByTestId("list-filter-in-book"));
    expect(
      screen.queryByTestId("list-mark-filtered-reviewed-btn"),
    ).not.toBeInTheDocument();

    // Clear filters and search uncovered AAPL -> 0 covered -> stays hidden
    fireEvent.click(screen.getByTestId("list-active-filters-reset-btn"));
    expect(
      screen.getByTestId("list-mark-filtered-reviewed-btn"),
    ).toHaveTextContent("Mark Filtered Done (4)");
    fireEvent.change(screen.getByLabelText("Filter by ticker"), {
      target: { value: "AAPL" },
    });
    expect(
      screen.queryByTestId("list-mark-filtered-reviewed-btn"),
    ).not.toBeInTheDocument();
  });

  it("7. clicking Mark Filtered Done (N) marks ONLY visible filtered covered tickers reviewed, fires playDeskSound('complete'), updates row checks, and shows emerald confirmation badge", async () => {
    setupStandardApiMocks();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<ListBoard />);
      await screen.findByTestId("list-mark-filtered-reviewed-btn");

      const sectorGroup = screen.getByRole("group", {
        name: /filter by sector/i,
      });
      // Narrow to AI & Semiconductors -> NVDA + AMD only (excludes MSFT, TSLA)
      fireEvent.click(
        within(sectorGroup).getByRole("button", { name: "AI & Semiconductors" }),
      );

      const markBtn = screen.getByTestId("list-mark-filtered-reviewed-btn");
      expect(markBtn).toHaveTextContent("Mark Filtered Done (2)");

      soundSpy.mockClear();
      fireEvent.click(markBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(readStoredReviewedTickers().sort()).toEqual(["AMD", "NVDA"]);
      expect(
        screen.queryByTestId("list-mark-filtered-reviewed-btn"),
      ).not.toBeInTheDocument();

      const badge = screen.getByTestId("list-mark-filtered-done-badge");
      expect(badge).toHaveTextContent("Marked 2 Reviewed");
      expect(badge.textContent).not.toContain("✓");
      expect(badge.querySelectorAll("svg")).toHaveLength(1);

      // Both visible rows now show reviewed checkmarks, while Unreviewed (2) reflects MSFT + TSLA still pending
      expect(screen.getAllByTestId("list-reviewed-check")).toHaveLength(2);
      expect(screen.getByTestId("list-filter-unreviewed")).toHaveTextContent(
        "Unreviewed (2)",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("8. displays list-mark-filtered-done-badge for exactly 2000ms and clears it automatically after timeout", async () => {
    setupStandardApiMocks();
    renderWithProviders(<ListBoard />);
    const markBtn = await screen.findByTestId("list-mark-filtered-reviewed-btn");

    vi.useFakeTimers();
    fireEvent.click(markBtn);

    expect(
      screen.getByTestId("list-mark-filtered-done-badge"),
    ).toHaveTextContent("Marked 4 Reviewed");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(
      screen.getByTestId("list-mark-filtered-done-badge"),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(
      screen.queryByTestId("list-mark-filtered-done-badge"),
    ).not.toBeInTheDocument();
  });

  it("9. cleans up pending 2000ms confirmation timer cleanly on component unmount", async () => {
    setupStandardApiMocks();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    const { unmount } = renderWithProviders(<ListBoard />);
    const markBtn = await screen.findByTestId("list-mark-filtered-reviewed-btn");

    vi.useFakeTimers();
    fireEvent.click(markBtn);
    expect(
      screen.getByTestId("list-mark-filtered-done-badge"),
    ).toBeInTheDocument();

    clearTimeoutSpy.mockClear();
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(2500);
      });
    }).not.toThrow();
  });
});

// ── 3. Unreviewed (N) Interoperability & HKEX Market Scoping ────────────────

describe("Cycle 181C: Unreviewed (N) auto-clear interoperability & HKEX market scoping", () => {
  it("10. auto-clears Unreviewed (N) with zero stale empty screen when Mark Filtered Done (N) marks all remaining unreviewed stocks done", async () => {
    seedReviewedTicker("TSLA");
    setupStandardApiMocks();
    renderWithProviders(<ListBoard />);

    const unreviewedBtn = await screen.findByTestId("list-filter-unreviewed");
    expect(unreviewedBtn).toHaveTextContent("Unreviewed (3)");
    fireEvent.click(unreviewedBtn);
    expect(visibleRowTickers()).toEqual(["NVDA", "AMD", "MSFT"]);

    const markBtn = screen.getByTestId("list-mark-filtered-reviewed-btn");
    expect(markBtn).toHaveTextContent("Mark Filtered Done (3)");
    fireEvent.click(markBtn);

    // Unreviewed filter clears cleanly; all 5 market rows remain visible (zero empty state)
    expect(
      screen.queryByTestId("list-filter-unreviewed"),
    ).not.toBeInTheDocument();
    expect(visibleRowTickers()).toEqual(["NVDA", "AMD", "MSFT", "AAPL", "TSLA"]);
    expect(
      screen.getByTestId("list-mark-filtered-done-badge"),
    ).toHaveTextContent("Marked 3 Reviewed");
    expect(screen.getAllByTestId("list-reviewed-check")).toHaveLength(4);
  });

  it("11. clears Unreviewed cleanly when stacked with Bullish while Bearish stock remains unreviewed (no stale empty screen)", async () => {
    setupStandardApiMocks();
    renderWithProviders(<ListBoard />);

    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    await screen.findByTestId("list-filter-unreviewed");

    // Stack Bullish + Unreviewed -> NVDA, AMD, MSFT (TSLA Bearish stays unreviewed outside view)
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));
    fireEvent.click(screen.getByTestId("list-filter-unreviewed"));
    expect(visibleRowTickers()).toEqual(["NVDA", "AMD", "MSFT"]);

    fireEvent.click(screen.getByTestId("list-mark-filtered-reviewed-btn"));

    // Unreviewed auto-clears so Bullish stays populated (never an empty screen!), and TSLA stays Unreviewed (1)
    expect(visibleRowTickers()).toEqual(["NVDA", "AMD", "MSFT"]);
    const unreviewedBtn = screen.getByTestId("list-filter-unreviewed");
    expect(unreviewedBtn).toHaveTextContent("Unreviewed (1)");
    expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(readStoredReviewedTickers().sort()).toEqual(["AMD", "MSFT", "NVDA"]);
  });

  it("12. supports HKEX (.HK) batch marking and scopes the 2-second confirmation badge strictly to the active market", async () => {
    const cards: SignalCard[] = [
      ...makeCoveredUsCards(),
      makeCard({ id: 18111, ticker: "0700.HK", signal: "BULLISH" }),
      makeCard({ id: 18112, ticker: "9988.HK", signal: "BULLISH" }),
    ];
    setupStandardApiMocks(cards);

    renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );

    // Trigger US batch mark -> badge shows in US
    const usMarkBtn = await screen.findByTestId("list-mark-filtered-reviewed-btn");
    fireEvent.click(usMarkBtn);
    expect(
      screen.getByTestId("list-mark-filtered-done-badge"),
    ).toHaveTextContent("Marked 4 Reviewed");

    // Switch immediately to HKEX -> US confirmation badge does not bleed into HKEX
    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await waitFor(() => {
      expect(visibleRowTickers()).toEqual(["0700.HK", "9988.HK", "1299.HK"]);
    });
    expect(
      screen.queryByTestId("list-mark-filtered-done-badge"),
    ).not.toBeInTheDocument();

    // Mark the 2 covered HKEX stocks done
    const hkMarkBtn = screen.getByTestId("list-mark-filtered-reviewed-btn");
    expect(hkMarkBtn).toHaveTextContent("Mark Filtered Done (2)");
    fireEvent.click(hkMarkBtn);

    expect(
      screen.getByTestId("list-mark-filtered-done-badge"),
    ).toHaveTextContent("Marked 2 Reviewed");
    expect(readStoredReviewedTickers()).toEqual(
      expect.arrayContaining(["0700.HK", "9988.HK"]),
    );
  });

  it("13. preserves already-reviewed tickers without toggling them off when marking a mixed filtered list done", async () => {
    seedReviewedTicker("NVDA");
    setupStandardApiMocks();

    renderWithProviders(<ListBoard />);
    await screen.findByTestId("list-mark-filtered-reviewed-btn");

    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    // Bullish has NVDA (already reviewed) + AMD (unreviewed) + MSFT (unreviewed)
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));

    const markBtn = screen.getByTestId("list-mark-filtered-reviewed-btn");
    expect(markBtn).toHaveTextContent("Mark Filtered Done (2)");
    fireEvent.click(markBtn);

    expect(readStoredReviewedTickers().sort()).toEqual(["AMD", "MSFT", "NVDA"]);
    expect(
      screen.getByTestId("list-mark-filtered-done-badge"),
    ).toHaveTextContent("Marked 2 Reviewed");
  });
});

// ── 4. Conditional Stacked Reset Filters (N) Accelerator ────────────────────

describe("Cycle 181C: ListBoard conditional stacked Reset Filters (N) chip", () => {
  it("14. stays hidden when 0 or 1 filter is active (search, Bullish, Sector, Investor Lens, In Book, or Unreviewed alone)", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 150 });
    setupStandardApiMocks();

    renderWithProviders(<ListBoard />);
    await screen.findAllByTestId("list-quote-row");

    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });
    const lensGroup = screen.getByRole("group", { name: /investor lens/i });
    const searchInput = screen.getByLabelText("Filter by ticker");

    // 0 filters
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();

    // 1 filter: Bullish alone
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^All/i }));

    // 1 filter: Sector alone
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "AI & Semiconductors" }),
    );
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "All sectors" }),
    );

    // 1 filter: Search alone
    fireEvent.change(searchInput, { target: { value: "NV" } });
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "" } });

    // 1 filter: Investor Lens alone
    fireEvent.click(within(lensGroup).getByRole("button", { name: "Commuter" }));
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("investor-lens-reset"));

    // 1 filter: In Book alone
    fireEvent.click(within(quickGroup).getByTestId("list-filter-in-book"));
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();
    fireEvent.click(within(quickGroup).getByTestId("list-filter-in-book"));

    // 1 filter: Unreviewed alone
    fireEvent.click(within(quickGroup).getByTestId("list-filter-unreviewed"));
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();
  });

  it("15. appears at 2 stacked filters, increments accurately through 6 stacked filters, and hides again when unstacked back to 1", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 150 });
    saveTickerNote("NVDA", "Accumulate on CoWoS ramp");
    setupStandardApiMocks();

    renderWithProviders(<ListBoard />);
    await screen.findAllByTestId("list-quote-row");

    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });
    const lensGroup = screen.getByRole("group", { name: /investor lens/i });
    const searchInput = screen.getByLabelText("Filter by ticker");

    // 1: Bullish -> still hidden
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();

    // 2: + Sector
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "AI & Semiconductors" }),
    );
    expect(
      screen.getByTestId("list-active-filters-reset-btn"),
    ).toHaveTextContent("Reset Filters (2)");

    // 3: + In Book
    fireEvent.click(within(quickGroup).getByTestId("list-filter-in-book"));
    expect(
      screen.getByTestId("list-active-filters-reset-btn"),
    ).toHaveTextContent("Reset Filters (3)");

    // 4: + Noted
    fireEvent.click(within(quickGroup).getByTestId("list-filter-noted"));
    expect(
      screen.getByTestId("list-active-filters-reset-btn"),
    ).toHaveTextContent("Reset Filters (4)");

    // 5: + Unreviewed
    fireEvent.click(within(quickGroup).getByTestId("list-filter-unreviewed"));
    expect(
      screen.getByTestId("list-active-filters-reset-btn"),
    ).toHaveTextContent("Reset Filters (5)");

    // 6: + Commuter lens + Search -> 7!
    fireEvent.click(within(lensGroup).getByRole("button", { name: "Commuter" }));
    expect(
      screen.getByTestId("list-active-filters-reset-btn"),
    ).toHaveTextContent("Reset Filters (6)");
    fireEvent.change(searchInput, { target: { value: "NV" } });
    expect(
      screen.getByTestId("list-active-filters-reset-btn"),
    ).toHaveTextContent("Reset Filters (7)");

    // Unstack back down to 1 -> hides again
    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.click(screen.getByTestId("investor-lens-reset"));
    fireEvent.click(within(quickGroup).getByTestId("list-filter-unreviewed"));
    fireEvent.click(within(quickGroup).getByTestId("list-filter-noted"));
    fireEvent.click(within(quickGroup).getByTestId("list-filter-in-book"));
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "All sectors" }),
    );
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();
  });

  it("16. clicking Reset Filters (N) clears search, sector, stance, investor lens, inBook, noted, and unreviewed in one click and fires playDeskSound('tick')", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 150 });
    saveTickerNote("NVDA", "Core AI infra hold");
    setupStandardApiMocks();

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<ListBoard />);
      await screen.findAllByTestId("list-quote-row");

      const quickGroup = screen.getByRole("group", {
        name: /quick desk intuition filters/i,
      });
      const sectorGroup = screen.getByRole("group", {
        name: /filter by sector/i,
      });
      const lensGroup = screen.getByRole("group", { name: /investor lens/i });
      const searchInput = screen.getByLabelText(
        "Filter by ticker",
      ) as HTMLInputElement;

      fireEvent.change(searchInput, { target: { value: "NV" } });
      fireEvent.click(
        within(sectorGroup).getByRole("button", { name: "AI & Semiconductors" }),
      );
      fireEvent.click(
        within(quickGroup).getByRole("button", { name: /^Bullish/i }),
      );
      fireEvent.click(within(lensGroup).getByRole("button", { name: "Commuter" }));
      fireEvent.click(within(quickGroup).getByTestId("list-filter-in-book"));
      fireEvent.click(within(quickGroup).getByTestId("list-filter-noted"));
      fireEvent.click(within(quickGroup).getByTestId("list-filter-unreviewed"));

      expect(visibleRowTickers()).toEqual(["NVDA"]);
      const resetBtn = screen.getByTestId("list-active-filters-reset-btn");
      expect(resetBtn).toHaveTextContent("Reset Filters (7)");

      soundSpy.mockClear();
      fireEvent.click(resetBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(searchInput.value).toBe("");
      expect(window.localStorage.getItem("marketpulse-investor-lens")).toBe(
        "all",
      );
      expect(
        screen.queryByTestId("investor-lens-caption"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("list-filter-in-book")).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      expect(screen.getByTestId("list-filter-noted")).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      expect(screen.getByTestId("list-filter-unreviewed")).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      expect(
        screen.queryByTestId("list-active-filters-reset-btn"),
      ).not.toBeInTheDocument();
      expect(visibleRowTickers()).toEqual([
        "NVDA",
        "AMD",
        "MSFT",
        "AAPL",
        "TSLA",
      ]);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("17. resets stacked Pinned and Gaps filters cleanly while preserving today's reviewed state and active A–Z sort", async () => {
    togglePinnedTicker("NVDA");
    seedReviewedTicker("MSFT");
    setupStandardApiMocks();

    renderWithProviders(<ListBoard />);
    await screen.findAllByTestId("list-quote-row");

    // Switch sort to A–Z
    fireEvent.click(screen.getByTestId("list-sort-ticker"));
    expect(visibleRowTickers()).toEqual(["AAPL", "AMD", "MSFT", "NVDA", "TSLA"]);

    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });

    // Stack Gaps (NVDA +4.2%, TSLA -3.6%) + EV & Autonomy -> TSLA only -> Reset Filters (2)
    fireEvent.click(within(quickGroup).getByTestId("list-filter-gaps"));
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "EV & Autonomy" }),
    );
    expect(visibleRowTickers()).toEqual(["TSLA"]);
    expect(
      screen.getByTestId("list-active-filters-reset-btn"),
    ).toHaveTextContent("Reset Filters (2)");

    fireEvent.click(screen.getByTestId("list-active-filters-reset-btn"));
    expect(visibleRowTickers()).toEqual(["AAPL", "AMD", "MSFT", "NVDA", "TSLA"]);

    // Stack Pinned + AI & Semiconductors -> NVDA only -> Reset Filters (2)
    fireEvent.click(within(quickGroup).getByTestId("list-filter-pinned"));
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "AI & Semiconductors" }),
    );
    expect(visibleRowTickers()).toEqual(["NVDA"]);
    fireEvent.click(screen.getByTestId("list-active-filters-reset-btn"));

    // Sort stays A–Z and MSFT remains reviewed
    expect(visibleRowTickers()).toEqual(["AAPL", "AMD", "MSFT", "NVDA", "TSLA"]);
    expect(readStoredReviewedTickers()).toEqual(["MSFT"]);
  });

  it("18. automatically hides Reset Filters (2) when Mark Filtered Done clears the stacked Unreviewed filter leaving only 1 filter active", async () => {
    setupStandardApiMocks();
    renderWithProviders(<ListBoard />);

    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    await screen.findByTestId("list-filter-unreviewed");

    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));
    fireEvent.click(screen.getByTestId("list-filter-unreviewed"));
    expect(
      screen.getByTestId("list-active-filters-reset-btn"),
    ).toHaveTextContent("Reset Filters (2)");

    // Mark Filtered Done clears Unreviewed -> only Bullish remains (1 filter) -> Reset Filters disappears
    fireEvent.click(screen.getByTestId("list-mark-filtered-reviewed-btn"));
    expect(
      screen.queryByTestId("list-active-filters-reset-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("list-mark-filtered-done-badge"),
    ).toHaveTextContent("Marked 3 Reviewed");
  });
});

// ── 5. Institutional Craft, Contrast, Print & Mobile-Safe Guardrails ────────

describe("Cycle 181C: Editorial craft, contrast, print-hide & mobile-safe guardrails", () => {
  it("19. renders solid brushed-gold styling on Reset Filters (N) and solid emerald styling with single SVG checkmarks on Mark Filtered Done & confirmation badge", async () => {
    setupStandardApiMocks();
    renderWithProviders(<ListBoard />);

    await screen.findByTestId("list-mark-filtered-reviewed-btn");
    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });

    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "AI & Semiconductors" }),
    );

    const markBtn = screen.getByTestId("list-mark-filtered-reviewed-btn");
    const resetBtn = screen.getByTestId("list-active-filters-reset-btn");

    // Solid brushed-gold high-contrast editorial border on Reset Filters
    expect(resetBtn.className).toContain("border-[var(--al-gold)]");
    expect(resetBtn.className).toContain("bg-[#fef9eb]");
    expect(resetBtn.className).toContain("text-[#7c5a00]");
    expect(resetBtn.className).toContain("dark:bg-[#241d0c]");
    expect(resetBtn.className).toContain("dark:text-[#f5d57a]");
    expect(resetBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(resetBtn.textContent).not.toContain("✓");

    // Solid emerald styling + single Check SVG on Mark Filtered Done button
    expect(markBtn.className).toContain("bg-emerald-50");
    expect(markBtn.className).toContain("text-emerald-800");
    expect(markBtn.className).toContain("dark:bg-[#0f2922]");
    expect(markBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(markBtn.textContent).not.toContain("✓");

    // Click -> solid emerald confirmation badge with role="status", single Check SVG, zero literal "✓"
    fireEvent.click(markBtn);
    const badge = screen.getByTestId("list-mark-filtered-done-badge");
    expect(badge).toHaveAttribute("role", "status");
    expect(badge).toHaveAttribute("aria-live", "polite");
    expect(badge.className).toContain("bg-emerald-50");
    expect(badge.className).toContain("text-emerald-800");
    expect(badge.className).toContain("dark:bg-[#0f2922]");
    expect(badge.querySelectorAll("svg")).toHaveLength(1);
    expect(badge.textContent).not.toContain("✓");
  });

  it("20. enforces zero forbidden glass/blur tokens, print-hiding, and mobile-safe wrapping across all new controls", async () => {
    setupStandardApiMocks();
    const { container } = renderWithProviders(<ListBoard />);

    await screen.findByTestId("list-mark-filtered-reviewed-btn");
    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });

    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "AI & Semiconductors" }),
    );

    const markBtn = screen.getByTestId("list-mark-filtered-reviewed-btn");
    const resetBtn = screen.getByTestId("list-active-filters-reset-btn");

    for (const el of [markBtn, resetBtn]) {
      expect(el).toHaveClass(
        "al-print-hide",
        "print:hidden",
        "whitespace-nowrap",
        "shrink-0",
        "max-w-full",
      );
    }
    expect(quickGroup).toHaveClass("flex-wrap", "min-w-0", "max-w-full");

    // Trigger confirmation badge and verify print-hide + mobile classes + zero forbidden tokens
    fireEvent.click(markBtn);
    const badge = screen.getByTestId("list-mark-filtered-done-badge");
    expect(badge).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "whitespace-nowrap",
      "shrink-0",
      "max-w-full",
    );

    expect(container.querySelectorAll(`.${FORBIDDEN_GLASS_TOKEN}`)).toHaveLength(
      0,
    );
    expect(container.innerHTML).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(container.innerHTML).not.toContain(FORBIDDEN_BLUR_TOKEN);
  });
});
