/**
 * Unit & integration tests for Cycle 199 — Track 199B (234th Vitest Suite):
 * Smart Top-15 Ticker Row Pagination for `/list` Watchlist
 * (`frontend/src/components/ListBoard.tsx`).
 *
 * Covers:
 * - Exported `DEFAULT_VISIBLE_LIST_ROWS = 15` and pure `sliceVisibleListRows` helper
 * - Default top-15 row slicing for >15 filtered rows (22 rows -> 15 rendered)
 * - Clean omission of `list-rows-pagination-bar` when <= 15 rows match
 * - 1-click expand (`Show all 22`) & collapse (`Show top 15`) with `playDeskSound("tick")`
 *   and `aria-expanded` state transitions
 * - Automatic reset back to top 15 via derived `rowsFilterSignature` across search,
 *   sector, quick stance/signal, sort, investor lens, and US <-> HKEX market switches
 *   with ZERO `setState` in `useEffect`
 * - Complete 22-row preservation across bulk actions (`Copy Shortlist`, `TradingView`,
 *   `Blitz Filtered (22)`, `Mark Filtered Done (22)`, `Scan all (22)`, `Size Top Setups`,
 *   and summary KPI strip counts) while sliced to 15 rendered rows
 * - Clamped keyboard `J`/`K` navigation strictly within `visibleListRows`
 * - Solid high-contrast Light/Dark brushed-gold styling, `al-print-hide print:hidden`,
 *   mobile 390x844 overflow safety, zero nested interactive controls, zero duplicate
 *   checkmarks, zero `.al-glass`, zero `backdrop-blur`, and zero private paths.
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

import {
  DEFAULT_VISIBLE_LIST_ROWS,
  ListBoard,
  clearListCatalystCache,
  sliceVisibleListRows,
} from "@/components/ListBoard";
import { clearPortfolioAllocatorCache } from "@/components/PortfolioRiskAllocator";
import { clearGuardRegimeCache } from "@/components/WatchlistRiskGuard";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import type {
  MarketQuotesResponse,
  PerformanceReport,
  QuoteRow,
} from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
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
  fetchMarketRegime: vi.fn(),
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

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");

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
  const { setMarket } = useMarket();
  return (
    <div>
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

function makeUsRow(idx: number): QuoteRow {
  const rank = idx + 1;
  const padded = String(rank).padStart(2, "0");
  const isSemi = rank <= 18;
  return {
    ticker: `TK${padded}`,
    sectors: [isSemi ? "AI & Semiconductors" : "Healthcare"],
    price: 100 + rank * 5,
    change_1d_pct: Number((25 - rank).toFixed(1)),
    change_1w_pct: Number((rank - 10).toFixed(1)),
    volume: 10_000_000 + rank * 500_000,
    error: null,
  };
}

function makeUsQuotes(count = 22): MarketQuotesResponse {
  const rows = Array.from({ length: count }, (_, idx) => makeUsRow(idx));
  return {
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: rows.length,
    rows,
  };
}

function makeHkQuotes(count = 18): MarketQuotesResponse {
  const rows: QuoteRow[] = Array.from({ length: count }, (_, idx) => {
    const rank = idx + 1;
    const code = String(700 + rank).padStart(4, "0");
    return {
      ticker: `${code}.HK`,
      sectors: [rank <= 10 ? "HK Tech" : "HK Financials"],
      price: 80 + rank * 4,
      change_1d_pct: Number((20 - rank).toFixed(1)),
      change_1w_pct: Number((rank - 5).toFixed(1)),
      volume: 8_000_000 + rank * 250_000,
      error: null,
    };
  });
  return {
    market: { id: "hk", name: "Hong Kong", currency: "HKD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: rows.length,
    rows,
  };
}

function makeCard(
  ticker: string,
  id: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  return {
    id,
    ticker,
    run_id: `run-${id}`,
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: `${ticker} thesis backed by verified order momentum.`,
    key_catalyst: "Capacity ramp ahead of consensus",
    key_risk: "Gross margin normalization",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot: [{ ticker, price: 150, currency: ticker.endsWith(".HK") ? "HKD" : "USD" }],
    technical_snapshot: [
      {
        ticker,
        current_price: 150,
        sma_20: 145,
        sma_50: 138,
        support_level: 140,
        resistance_level: 175,
      },
    ],
    llm_model: "ollama/qwen3.5:9b",
    llm_prompt_tokens: 9_000,
    llm_completion_tokens: 1_500,
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeUsCards(count = 22): SignalCard[] {
  return Array.from({ length: count }, (_, idx) => {
    const rank = idx + 1;
    const padded = String(rank).padStart(2, "0");
    const ticker = `TK${padded}`;
    const isBullish = rank <= 18;
    return makeCard(ticker, 19900 + rank, {
      signal: isBullish ? "BULLISH" : "BEARISH",
      conviction: isBullish ? 4 : 3,
      confidence: Number((0.95 - idx * 0.01).toFixed(2)),
    });
  });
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

function setupApiMocks(options?: {
  usCount?: number;
  hkCount?: number;
  cards?: SignalCard[];
}): void {
  const usCount = options?.usCount ?? 22;
  const hkCount = options?.hkCount ?? 18;
  const cards = options?.cards ?? makeUsCards(usCount);

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (mkt) =>
    mkt === "hk" ? makeHkQuotes(hkCount) : makeUsQuotes(usCount),
  );
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 100,
  });
  vi.mocked(api.fetchSignalCard).mockImplementation(
    async (id) => cards.find((c) => c.id === id) ?? cards[0],
  );
  vi.mocked(api.fetchAgents).mockResolvedValue([
    makeAgent({ id: 1, name: "Supply Chain Analyst" }),
  ]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    regime: "risk_on",
    regime_label: "Risk-On",
    vix_level: 14.5,
    regime_note: "Steady breadth",
    indices: [],
  });
  vi.mocked(api.previewBatch).mockResolvedValue({
    stocks: usCount,
    analysts: 1,
    runs: usCount,
    eta_seconds: 60,
    estimated_cost_usd: 0.02,
    note: "Ready",
    exempt_from_daily_quota: false,
    exempt_from_active_cap: false,
  });
}

function renderedRowTickers(): (string | null)[] {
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
  clearPortfolioAllocatorCache();
  clearGuardRegimeCache();
  deskAudio.setDeskSoundEnabled(false);
  document.body.style.overflow = "";
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearListCatalystCache();
  clearPortfolioAllocatorCache();
  clearGuardRegimeCache();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("Cycle 199B — Smart Top-15 Ticker Row Pagination for /list", () => {
  it("1. exports DEFAULT_VISIBLE_LIST_ROWS = 15 and sliceVisibleListRows slices >15 rows cleanly while returning a shallow copy without mutating input", () => {
    expect(DEFAULT_VISIBLE_LIST_ROWS).toBe(15);

    const input = Array.from({ length: 22 }, (_, i) => `TK${i + 1}`);
    const frozenSnapshot = [...input];
    const sliced = sliceVisibleListRows(input, false);

    expect(sliced).toHaveLength(15);
    expect(sliced[0]).toBe("TK1");
    expect(sliced[14]).toBe("TK15");
    expect(sliced).not.toBe(input);
    expect(input).toEqual(frozenSnapshot);
  });

  it("2. sliceVisibleListRows returns full shallow copy when showAll=true, when rows.length <= limit, and handles custom limit values cleanly", () => {
    const twentyTwo = Array.from({ length: 22 }, (_, i) => i + 1);
    const expanded = sliceVisibleListRows(twentyTwo, true);
    expect(expanded).toEqual(twentyTwo);
    expect(expanded).not.toBe(twentyTwo);

    const exactFifteen = Array.from({ length: 15 }, (_, i) => i + 1);
    const fifteenCopy = sliceVisibleListRows(exactFifteen, false);
    expect(fifteenCopy).toEqual(exactFifteen);
    expect(fifteenCopy).not.toBe(exactFifteen);

    expect(sliceVisibleListRows([], false)).toEqual([]);
    expect(sliceVisibleListRows(twentyTwo, false, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(sliceVisibleListRows(twentyTwo, true, 6)).toHaveLength(22);
  });

  it("3. renders 22 US rows sliced cleanly to top 15 by default with list-rows-pagination-bar showing 'Showing 15 of 22 stocks' and 'Show all 22'", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    const rows = await screen.findAllByTestId("list-quote-row");
    expect(rows).toHaveLength(15);
    expect(rows[0]).toHaveAttribute("data-ticker", "TK01");
    expect(rows[14]).toHaveAttribute("data-ticker", "TK15");

    const bar = screen.getByTestId("list-rows-pagination-bar");
    expect(bar).toHaveTextContent("Showing 15 of 22 stocks");

    const toggleBtn = within(bar).getByTestId("list-rows-toggle-all");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show all 22");
  });

  it("4. omits list-rows-pagination-bar cleanly when filtered rows are <= 15 (exact boundary 15 and 10 rows)", async () => {
    setupApiMocks({ usCount: 15 });
    const first = renderWithProviders(<ListBoard />);

    expect(await screen.findAllByTestId("list-quote-row")).toHaveLength(15);
    expect(
      screen.queryByTestId("list-rows-pagination-bar"),
    ).not.toBeInTheDocument();
    first.unmount();

    setupApiMocks({ usCount: 10 });
    renderWithProviders(<ListBoard />);

    expect(await screen.findAllByTestId("list-quote-row")).toHaveLength(10);
    expect(
      screen.queryByTestId("list-rows-pagination-bar"),
    ).not.toBeInTheDocument();
  });

  it("5. expands from 15 to all 22 rows on clicking list-rows-toggle-all, fires playDeskSound('tick'), sets aria-expanded='true', and updates text to 'Show top 15'", async () => {
    setupApiMocks({ usCount: 22 });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    const toggleBtn = screen.getByTestId("list-rows-toggle-all");

    soundSpy.mockClear();
    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(22);
    expect(screen.getByTestId("list-rows-pagination-bar")).toHaveTextContent(
      "Showing 22 of 22 stocks",
    );
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(toggleBtn).toHaveTextContent("Show top 15");
  });

  it("6. collapses back from 22 to 15 rows on second click, fires playDeskSound('tick'), resets aria-expanded='false', and restores 'Show all 22'", async () => {
    setupApiMocks({ usCount: 22 });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    const toggleBtn = screen.getByTestId("list-rows-toggle-all");

    // Expand to 22
    fireEvent.click(toggleBtn);
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(22);

    // Collapse back to 15
    soundSpy.mockClear();
    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    expect(screen.getByTestId("list-rows-pagination-bar")).toHaveTextContent(
      "Showing 15 of 22 stocks",
    );
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show all 22");
  });

  it("7. auto-resets back to top 15 when search query changes or clears without useEffect setState", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(22);

    // Searching "TK" still matches all 22 rows, yet filter signature resets expansion to top 15
    const searchInput = screen.getByLabelText("Filter by ticker");
    fireEvent.change(searchInput, { target: { value: "TK" } });

    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // Clearing search stays cleanly collapsed at top 15
    fireEvent.click(screen.getByLabelText("Clear ticker filter"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("8. auto-resets back to top 15 when active sector filter changes (18 rows in AI & Semiconductors)", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(22);

    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "AI & Semiconductors" }),
    );

    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    expect(screen.getByTestId("list-rows-pagination-bar")).toHaveTextContent(
      "Showing 15 of 18 stocks",
    );
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveTextContent(
      "Show all 18",
    );
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("9. auto-resets back to top 15 when quick stance/signal filter changes (Bullish covers 18 rows)", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(22);

    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    fireEvent.click(
      within(quickGroup).getByRole("button", { name: /^Bullish/i }),
    );

    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    expect(screen.getByTestId("list-rows-pagination-bar")).toHaveTextContent(
      "Showing 15 of 18 stocks",
    );
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("10. auto-resets back to top 15 when sort order changes (1D -> 1W -> A-Z)", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(22);

    fireEvent.click(screen.getByTestId("list-sort-1w"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    // Highest 1W row is TK22
    expect(renderedRowTickers()[0]).toBe("TK22");

    // Expand under 1W, then switch sort to A-Z -> auto-resets again
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(22);

    fireEvent.click(screen.getByTestId("list-sort-ticker"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(renderedRowTickers()[0]).toBe("TK01");
  });

  it("11. auto-resets back to top 15 when investor lens changes (All -> Commuter)", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(22);

    const lensGroup = screen.getByRole("group", { name: /investor lens/i });
    fireEvent.click(within(lensGroup).getByRole("button", { name: "Commuter" }));

    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("12. auto-resets back to top 15 when switching market (US 22 rows -> HKEX 18 rows) and paginates HKEX tickers cleanly", async () => {
    setupApiMocks({ usCount: 22, hkCount: 18 });
    renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(22);

    fireEvent.click(screen.getByTestId("test-switch-hk"));

    await waitFor(() => {
      expect(renderedRowTickers()[0]).toBe("0701.HK");
    });

    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    expect(screen.getByTestId("list-rows-pagination-bar")).toHaveTextContent(
      "Showing 15 of 18 stocks",
    );
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByTestId("list-rows-toggle-all")).toHaveTextContent(
      "Show all 18",
    );

    // Expanding HKEX shows all 18 rows
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(18);
    expect(renderedRowTickers()[17]).toBe("0718.HK");
  });

  it("13. preserves complete 22-row semantics for Copy Shortlist (.md) while sliced to 15 visible rows", async () => {
    setupApiMocks({ usCount: 22 });
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      renderWithProviders(<ListBoard />);
      expect(await screen.findAllByTestId("list-quote-row")).toHaveLength(15);

      const copyBtn = screen.getByTestId("list-copy-shortlist-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("| TK01 |");
      expect(md).toContain("| TK15 |");
      expect(md).toContain("| TK16 |");
      expect(md).toContain("| TK22 |");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("14. preserves complete 22-row semantics for Copy TradingView while sliced to 15 visible rows", async () => {
    setupApiMocks({ usCount: 22 });
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      renderWithProviders(<ListBoard />);
      expect(await screen.findAllByTestId("list-quote-row")).toHaveLength(15);

      const copyTvBtn = screen.getByTestId("list-copy-tv-btn");
      await act(async () => {
        fireEvent.click(copyTvBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const copied = String(writeText.mock.calls[0]?.[0] ?? "");
      const symbols = copied.split(", ").filter(Boolean);
      expect(symbols).toHaveLength(22);
      expect(symbols[0]).toBe("TK01");
      expect(symbols[21]).toBe("TK22");
      expect(copyTvBtn).toHaveTextContent("Copied TV (22)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("15. preserves complete 22-row semantics for Blitz Filtered (22) and opens InstantThesisPulseModal with full 22-ticker queue while sliced to 15", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    expect(await screen.findAllByTestId("list-quote-row")).toHaveLength(15);

    const blitzBtn = screen.getByTestId("list-blitz-filtered-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Filtered (22)");

    await act(async () => {
      fireEvent.click(blitzBtn);
      await Promise.resolve();
    });

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 22");
  });

  it("16. preserves complete 22-row semantics for Mark Filtered Done (22), Scan all (22), Size Top Setups, and summary strip counts while sliced to 15", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    expect(await screen.findAllByTestId("list-quote-row")).toHaveLength(15);

    // Summary strip & Scan all reflect complete 22-stock filtered universe
    const strip = screen.getByTestId("list-summary-strip");
    expect(strip).toHaveTextContent("22 visible · USD");
    expect(
      screen.getByRole("button", { name: /Scan all \(22\)/i }),
    ).toBeInTheDocument();

    // Size Top Setups opens cleanly against all 22 covered setups
    const allocatorBtn = screen.getByTestId("list-open-allocator-btn");
    expect(allocatorBtn).toBeEnabled();
    fireEvent.click(allocatorBtn);
    expect(
      await screen.findByTestId("portfolio-risk-allocator"),
    ).toBeInTheDocument();
    fireEvent.click(allocatorBtn);

    // Mark Filtered Done marks ALL 22 covered tickers reviewed (not just 15)
    const markBtn = screen.getByTestId("list-mark-filtered-reviewed-btn");
    expect(markBtn).toHaveTextContent("Mark Filtered Done (22)");
    fireEvent.click(markBtn);

    expect(
      screen.getByTestId("list-mark-filtered-done-badge"),
    ).toHaveTextContent("Marked 22 Reviewed");
    expect(readStoredReviewedTickers()).toHaveLength(22);
    expect(readStoredReviewedTickers()).toContain("TK22");
  });

  it("17. clamps keyboard J/K navigation strictly within visibleListRows (0..14 collapsed, 0..21 expanded) so focus never jumps off-screen", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");

    // Press J 20 times while sliced to 15 -> clamps cleanly at index 14 (TK15)
    for (let step = 0; step < 20; step += 1) {
      fireEvent.keyDown(window, { key: "j" });
    }

    const collapsedRows = screen.getAllByTestId("list-quote-row");
    expect(collapsedRows).toHaveLength(15);
    expect(collapsedRows[14]).toHaveAttribute("data-ticker", "TK15");
    expect(collapsedRows[14]).toHaveAttribute("data-keyboard-focused", "true");

    // Press K once -> moves cleanly to index 13 (TK14)
    fireEvent.keyDown(window, { key: "k" });
    expect(collapsedRows[13]).toHaveAttribute("data-ticker", "TK14");
    expect(collapsedRows[13]).toHaveAttribute("data-keyboard-focused", "true");

    // Expand to 22 -> pressing J advances cleanly into rows 16..22 (clamped at TK22)
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    for (let step = 0; step < 12; step += 1) {
      fireEvent.keyDown(window, { key: "j" });
    }
    const expandedRows = screen.getAllByTestId("list-quote-row");
    expect(expandedRows).toHaveLength(22);
    expect(expandedRows[21]).toHaveAttribute("data-ticker", "TK22");
    expect(expandedRows[21]).toHaveAttribute("data-keyboard-focused", "true");

    // Collapsing back to 15 clamps active focus cleanly back to TK15 (never dangling)
    fireEvent.click(screen.getByTestId("list-rows-toggle-all"));
    const reclampedRows = screen.getAllByTestId("list-quote-row");
    expect(reclampedRows).toHaveLength(15);
    expect(reclampedRows[14]).toHaveAttribute("data-ticker", "TK15");
    expect(reclampedRows[14]).toHaveAttribute("data-keyboard-focused", "true");
  });

  it("18. verifies solid high-contrast Light/Dark brushed-gold button classes, solid opaque footer bar, tabular-nums readout, and rotating chevron", async () => {
    setupApiMocks({ usCount: 22 });
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    const bar = screen.getByTestId("list-rows-pagination-bar");
    const toggleBtn = within(bar).getByTestId("list-rows-toggle-all");

    // Solid opaque Light/Dark footer bar
    expect(bar.className).toContain("bg-white");
    expect(bar.className).toContain("dark:bg-[#161e2e]");

    // Tabular-nums count readout
    const countSpan = within(bar).getByText("Showing 15 of 22 stocks");
    expect(countSpan.className).toContain("tabular-nums");

    // Solid high-contrast Light/Dark brushed-gold button
    expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("bg-[#fef9eb]");
    expect(toggleBtn.className).toContain("text-[#7c5a00]");
    expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
    expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");

    // Chevron rotates cleanly on expand
    expect(toggleBtn.querySelector("svg")?.getAttribute("class")).not.toContain(
      "rotate-180",
    );
    fireEvent.click(toggleBtn);
    expect(toggleBtn.querySelector("svg")?.getAttribute("class")).toContain(
      "rotate-180",
    );
  });

  it("19. enforces print-hide, mobile 390x844 overflow safety, zero nested interactive controls, zero duplicate checkmarks, and zero al-glass/backdrop-blur in live DOM", async () => {
    setupApiMocks({ usCount: 22 });
    const { container } = renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    const bar = screen.getByTestId("list-rows-pagination-bar");
    const toggleBtn = within(bar).getByTestId("list-rows-toggle-all");

    expect(bar).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-center",
      "justify-between",
      "gap-2",
    );
    expect(toggleBtn).toHaveClass("max-w-full", "shrink-0", "whitespace-nowrap");

    // Zero nested interactive controls or duplicate checkmarks
    expect(
      toggleBtn.querySelector("a, button, input, select, textarea"),
    ).toBeNull();
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
    expect(container.textContent ?? "").not.toContain("✓✓");

    // Zero .al-glass or backdrop-blur in live DOM
    expect(container.querySelectorAll(`.${FORBIDDEN_GLASS}`)).toHaveLength(0);
    expect(container.innerHTML).not.toContain(FORBIDDEN_GLASS);
    expect(container.innerHTML).not.toContain(FORBIDDEN_BLUR);
  });

  it("20. enforces permanent source-level invariants in ListBoard.tsx (derived rowsFilterSignature pagination with ZERO setState in useEffect, zero glass/blur, zero private paths)", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/ListBoard.tsx"),
      "utf8",
    );

    expect(source).not.toContain(FORBIDDEN_GLASS);
    expect(source).not.toContain(FORBIDDEN_BLUR);
    expect(source).not.toContain(FORBIDDEN_WIN_PATH);
    expect(source).not.toContain("/Users/");

    expect(source).toContain("export const DEFAULT_VISIBLE_LIST_ROWS = 15;");
    expect(source).toContain("export function sliceVisibleListRows");
    expect(source).toContain(
      "const [expandedRowsForFilter, setExpandedRowsForFilter] = useState<string | null>(null);",
    );
    expect(source).toContain(
      "const showAllRows = expandedRowsForFilter === rowsFilterSignature;",
    );
    expect(source).toContain('data-testid="list-rows-pagination-bar"');
    expect(source).toContain('data-testid="list-rows-toggle-all"');

    // Never mutates expandedRowsForFilter inside any useEffect hook
    const effectBlocks = source.match(/useEffect\s*\([\s\S]*?\n\s*\},/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toContain("setExpandedRowsForFilter");
    }
  });
});
