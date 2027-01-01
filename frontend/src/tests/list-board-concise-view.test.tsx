/**
 * Unit & integration tests for Cycle 197 — Track 197C (229th Vitest Suite):
 * Radical Conciseness & Collapsible Risk Guard for `/list` Watchlist
 * (`frontend/src/components/ListBoard.tsx`).
 *
 * Covers:
 * - Collapsible `list-risk-guard-section` (`al-print-hide print:hidden`, solid
 *   `bg-white dark:bg-[#161e2e]`) starting collapsed by default (`showRiskGuard = false`)
 * - Toggle button (`list-risk-guard-toggle`, `aria-expanded`, `aria-controls="list-risk-guard-body"`,
 *   zero nested interactive controls, `playDeskSound("tick")`)
 * - Crisp 1-line summary ("Risk Guard & Portfolio Heat" + "Sleep-Well Checks" + solid
 *   brushed-gold/neutral Expand/Hide pill + rotating chevron)
 * - Full interactive WatchlistRiskGuard preservation when expanded (heat ceiling tuner,
 *   health score breakdown drawer, sector filtering, and Ask Chat on Risk dispatch)
 * - Concise copy diet across header, summary KPI captions, batch-scan prompt, and empty states
 * - Measured initial visible word-count reduction vs expanded state + HKEX support
 * - Full preservation of Size Top Setups allocator, 30s Brief, Mark Reviewed, Compare,
 *   and Copy Shortlist while Risk Guard stays collapsed
 * - Guardrails: zero `.al-glass`, zero `backdrop-blur`, zero `setState` in `useEffect`
 *   for risk guard disclosure, zero duplicate checkmarks, zero nested interactive controls,
 *   and mobile 390x844 overflow safety.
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

import { ListBoard, clearListCatalystCache } from "@/components/ListBoard";
import { clearPortfolioAllocatorCache } from "@/components/PortfolioRiskAllocator";
import { clearGuardRegimeCache } from "@/components/WatchlistRiskGuard";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import type { MarketQuotesResponse, PerformanceReport } from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard, WatchlistItem } from "@/types/api";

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

function countVisibleWords(root: HTMLElement): number {
  const clone = root.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".hidden, [aria-hidden='true']").forEach((el) => {
    if (el.classList.contains("hidden")) {
      el.remove();
    }
  });
  return (clone.textContent ?? "")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0).length;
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
    id: 19701,
    ticker: "NVDA",
    run_id: "run-197",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Blackwell rack shipments lift datacenter margin visibility.",
    key_catalyst: "CoWoS wafer capacity ramp",
    key_risk: "Export license tightening",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "NVDA",
        current_price: 196.4,
        sma_20: 190.0,
        sma_50: 182.0,
        support_level: 184.0,
        resistance_level: 222.0,
      },
    ],
    llm_model: "ollama/qwen3.5:9b",
    llm_prompt_tokens: 10_000,
    llm_completion_tokens: 2_000,
    created_at: "2026-12-24T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeUsQuotes(): MarketQuotesResponse {
  return {
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: 4,
    rows: [
      {
        ticker: "NVDA",
        sectors: ["AI & Semiconductors"],
        price: 196.4,
        change_1d_pct: 3.6,
        change_1w_pct: -2.1,
        volume: 42_000_000,
        error: null,
      },
      {
        ticker: "AMD",
        sectors: ["AI & Semiconductors"],
        price: 162.8,
        change_1d_pct: 1.4,
        change_1w_pct: 2.2,
        volume: 31_000_000,
        error: null,
      },
      {
        ticker: "AVGO",
        sectors: ["AI & Semiconductors"],
        price: 178.5,
        change_1d_pct: 0.9,
        change_1w_pct: 1.8,
        volume: 19_000_000,
        error: null,
      },
      {
        ticker: "LLY",
        sectors: ["Healthcare"],
        price: 785.0,
        change_1d_pct: -3.2,
        change_1w_pct: -3.8,
        volume: 4_100_000,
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
        sectors: ["HK Tech"],
        price: 412.6,
        change_1d_pct: 2.4,
        change_1w_pct: 3.8,
        volume: 15_000_000,
        error: null,
      },
      {
        ticker: "9988.HK",
        sectors: ["HK Tech"],
        price: 92.8,
        change_1d_pct: 1.2,
        change_1w_pct: 1.9,
        volume: 24_000_000,
        error: null,
      },
      {
        ticker: "1299.HK",
        sectors: ["HK Financials"],
        price: 62.1,
        change_1d_pct: -0.6,
        change_1w_pct: -1.1,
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

function makeStandardCards(): SignalCard[] {
  return [
    makeCard({
      id: 19701,
      ticker: "NVDA",
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.9,
    }),
    makeCard({
      id: 19702,
      ticker: "AMD",
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.84,
      price_snapshot: [{ ticker: "AMD", price: 162.8, currency: "USD" }],
      technical_snapshot: [
        { ticker: "AMD", support_level: 152.0, resistance_level: 184.0 },
      ],
    }),
    makeCard({
      id: 19703,
      ticker: "AVGO",
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.82,
      price_snapshot: [{ ticker: "AVGO", price: 178.5, currency: "USD" }],
      technical_snapshot: [
        { ticker: "AVGO", support_level: 168.0, resistance_level: 198.0 },
      ],
    }),
    makeCard({
      id: 19704,
      ticker: "LLY",
      signal: "BEARISH",
      conviction: 4,
      confidence: 0.86,
      price_snapshot: [{ ticker: "LLY", price: 785.0, currency: "USD" }],
      technical_snapshot: [
        { ticker: "LLY", support_level: 740.0, resistance_level: 830.0 },
      ],
    }),
    makeCard({
      id: 19705,
      ticker: "0700.HK",
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.88,
    }),
    makeCard({
      id: 19706,
      ticker: "1299.HK",
      signal: "BEARISH",
      conviction: 3,
      confidence: 0.8,
    }),
  ];
}

function setupApiMocks(options?: {
  cards?: SignalCard[];
  watchlist?: WatchlistItem[];
  quotesImpl?: (mkt: string) => MarketQuotesResponse;
}): void {
  const cards = options?.cards ?? makeStandardCards();
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (mkt) =>
    options?.quotesImpl
      ? options.quotesImpl(mkt)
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
  vi.mocked(api.fetchSignalCard).mockImplementation(async (id) => {
    return cards.find((c) => c.id === id) ?? cards[0];
  });
  vi.mocked(api.fetchAgents).mockResolvedValue([
    makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    makeAgent({ id: 2, name: "Momentum Analyst" }),
  ]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue(options?.watchlist ?? []);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-24T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    as_of: "2026-12-24T00:00:00Z",
    regime: "risk_on",
    regime_label: "Risk-On",
    vix_level: 14.5,
    regime_note: "Steady breadth",
    indices: [],
  });
  vi.mocked(api.previewBatch).mockResolvedValue({
    stocks: 4,
    analysts: 2,
    runs: 8,
    eta_seconds: 120,
    estimated_cost_usd: 0.04,
    note: "Ready",
    exempt_from_daily_quota: false,
    exempt_from_active_cap: false,
  });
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

describe("Cycle 197C — Radical Conciseness & Collapsible Risk Guard for /list", () => {
  it("1. renders list-risk-guard-section collapsed by default with aria-expanded='false', aria-controls='list-risk-guard-body', and unmounted WatchlistRiskGuard", async () => {
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    const section = await screen.findByTestId("list-risk-guard-section");
    expect(section.tagName).toBe("SECTION");
    expect(section).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "rounded-2xl",
      "border",
      "bg-white",
    );
    expect(section.className).toContain("border-[var(--al-outline)]");
    expect(section.className).toContain("dark:bg-[#161e2e]");

    const toggle = within(section).getByTestId("list-risk-guard-toggle");
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "list-risk-guard-body");
    expect(toggle).toHaveTextContent("Risk Guard & Portfolio Heat");
    expect(toggle).toHaveTextContent("Sleep-Well Checks");
    expect(within(toggle).getByTestId("list-risk-guard-pill")).toHaveTextContent(
      "Expand",
    );

    expect(screen.queryByTestId("list-risk-guard-body")).not.toBeInTheDocument();
    expect(screen.queryByTestId("watchlist-risk-guard")).not.toBeInTheDocument();
  });

  it("2. expands WatchlistRiskGuard on click with playDeskSound('tick'), switches pill to 'Hide' with rotated chevron, and collapses cleanly back", async () => {
    setupApiMocks();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<ListBoard />);

    const toggle = await screen.findByTestId("list-risk-guard-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    // Expand
    soundSpy.mockClear();
    await act(async () => {
      fireEvent.click(toggle);
      await Promise.resolve();
    });

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const pill = within(toggle).getByTestId("list-risk-guard-pill");
    expect(pill).toHaveTextContent("Hide");
    const chevron = pill.querySelector("svg");
    expect(chevron?.getAttribute("class")).toContain("rotate-180");

    const body = screen.getByTestId("list-risk-guard-body");
    expect(body).toHaveAttribute("id", "list-risk-guard-body");
    expect(within(body).getByTestId("watchlist-risk-guard")).toBeInTheDocument();

    // Collapse cleanly back
    soundSpy.mockClear();
    fireEvent.click(toggle);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(pill).toHaveTextContent("Expand");
    expect(pill.querySelector("svg")?.getAttribute("class")).not.toContain(
      "rotate-180",
    );
    expect(screen.queryByTestId("list-risk-guard-body")).not.toBeInTheDocument();
    expect(screen.queryByTestId("watchlist-risk-guard")).not.toBeInTheDocument();
  });

  it("3. maintains solid opaque Light & Dark brushed-gold tokens when expanded and solid neutral styling when collapsed", async () => {
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    const toggle = await screen.findByTestId("list-risk-guard-toggle");
    const badge = within(toggle).getByTestId("list-risk-guard-badge");
    const pill = within(toggle).getByTestId("list-risk-guard-pill");

    // Collapsed: crisp solid neutral pill & badge
    expect(badge.className).toContain("border-[var(--al-outline)]");
    expect(badge.className).toContain("bg-slate-50");
    expect(badge.className).toContain("dark:bg-[#1e293b]");
    expect(pill.className).toContain("border-[var(--al-outline)]");
    expect(pill.className).toContain("bg-slate-50");
    expect(pill.className).toContain("dark:bg-[#1e293b]");
    expect(pill.className).not.toContain("bg-[#fef9eb]");

    // Expanded: exact solid Light & Dark brushed-gold tokens
    await act(async () => {
      fireEvent.click(toggle);
      await Promise.resolve();
    });
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
    expect(pill.className).toContain("text-[#7c5a00]");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:text-[#f5d57a]");
  });

  it("4. omits list-risk-guard-section cleanly when active scope has fewer than 2 rows", async () => {
    setupApiMocks({
      watchlist: [
        {
          id: 1,
          ticker: "NVDA",
          notes: null,
          sector_id: "ai",
          added_at: "2026-12-20T00:00:00Z",
        },
      ],
    });
    renderWithProviders(<ListBoard />);

    // Default universe has 4 rows -> disclosure bar renders
    expect(await screen.findByTestId("list-risk-guard-section")).toBeInTheDocument();

    // Switching to Favourites (only 1 row) hides disclosure bar cleanly
    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    fireEvent.click(
      within(quickGroup).getByRole("button", { name: /^Favourites/i }),
    );
    expect(
      screen.queryByTestId("list-risk-guard-section"),
    ).not.toBeInTheDocument();

    // Returning to All restores disclosure bar
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^All/i }));
    expect(screen.getByTestId("list-risk-guard-section")).toBeInTheDocument();
  });

  it("5. preserves WatchlistRiskGuard interactive heat ceiling tuner, health score breakdown drawer, and sector filter inside expanded disclosure", async () => {
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    const toggle = await screen.findByTestId("list-risk-guard-toggle");
    await act(async () => {
      fireEvent.click(toggle);
      await Promise.resolve();
    });
    const guard = screen.getByTestId("watchlist-risk-guard");

    // 1. Heat ceiling tuner works live (5% -> 3% flips 4% heat to elevated)
    const heatBudget = within(guard).getByTestId("watchlist-heat-budget");
    expect(heatBudget).toHaveAttribute("data-heat-status", "safe");
    fireEvent.click(within(heatBudget).getByTestId("heat-ceiling-pct-3"));
    expect(heatBudget).toHaveAttribute("data-heat-status", "elevated");

    // 2. Health score breakdown drawer opens via score pill
    fireEvent.click(within(guard).getByTestId("risk-guard-score-pill"));
    expect(within(guard).getByTestId("risk-guard-health-drawer")).toBeInTheDocument();

    // 3. Sector chip filters the watchlist rows to Healthcare (LLY)
    fireEvent.click(
      within(guard).getByRole("button", { name: /Healthcare · 25% \(1\)/i }),
    );
    await waitFor(() => {
      const tickers = screen
        .getAllByTestId("list-quote-row")
        .map((row) => row.getAttribute("data-ticker"));
      expect(tickers).toEqual(["LLY"]);
    });
  });

  it("6. preserves Ask Chat on Risk dispatch inside expanded WatchlistRiskGuard", async () => {
    setupApiMocks();
    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);

    try {
      renderWithProviders(<ListBoard />);
      const toggle = await screen.findByTestId("list-risk-guard-toggle");
      await act(async () => {
        fireEvent.click(toggle);
        await Promise.resolve();
      });

      const askBtn = screen.getByTestId("risk-guard-ask-chat-btn");
      expect(askBtn).toHaveTextContent("Ask Chat on Risk");
      fireEvent.click(askBtn);

      expect(chatListener).toHaveBeenCalledTimes(1);
      const evt = chatListener.mock.calls[0]?.[0] as CustomEvent<
        OpenEvidenceChatDetail & { prompt?: string }
      >;
      expect(evt.detail.ticker).toBe("NVDA");
      expect(evt.detail.prompt).toBeTruthy();
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }
  });

  it("7. trims ListBoard header subtitle to crisp 7-word copy and removes verbose multi-sentence instructions", async () => {
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");

    expect(
      screen.getByRole("heading", { level: 1, name: "Stock list" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Live quotes, desk signals, and one-click scans."),
    ).toBeInTheDocument();

    // Legacy 3-sentence paragraph removed completely
    expect(
      screen.queryByText(/Every name MarketPulse tracks/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/shared 24-slot model pool/i),
    ).not.toBeInTheDocument();
  });

  it("8. tightens summary KPI strip captions cleanly for both empty and populated favourites", async () => {
    setupApiMocks({ watchlist: [] });
    const first = renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    const strip = screen.getByTestId("list-summary-strip");
    expect(strip).toHaveTextContent("75% advancing");
    expect(strip).toHaveTextContent("Tap heart to save");
    expect(strip).not.toHaveTextContent("advancing today");
    expect(strip).not.toHaveTextContent("Tap a heart on any ticker");
    first.unmount();

    setupApiMocks({
      watchlist: [
        {
          id: 1,
          ticker: "NVDA",
          notes: null,
          sector_id: "ai",
          added_at: "2026-12-20T00:00:00Z",
        },
      ],
    });
    renderWithProviders(<ListBoard />);
    await screen.findAllByTestId("list-quote-row");
    const stripWithFav = screen.getByTestId("list-summary-strip");
    await waitFor(() => {
      expect(stripWithFav).toHaveTextContent("Saved in market");
    });
    expect(stripWithFav).not.toHaveTextContent("Pinned in this market");
  });

  it("9. renders concise batch-scan confirmation copy without multi-sentence paragraphs", async () => {
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByRole("button", { name: /Scan all \(4\)/i }));

    expect(screen.getByText("Scan 4 stocks?")).toBeInTheDocument();
    expect(screen.getByText("Skip scanned in last 12h")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/~2 min · 8 runs · Est\. \$0\.04/)).toBeInTheDocument();
    });

    expect(
      screen.queryByText(/Up to 24 model calls run at once/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Skip stocks scanned in the last 12 hours/i),
    ).not.toBeInTheDocument();
  });

  it("10. renders concise 4-8 word empty-state guidance while preserving exact headings and recovery buttons", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 150 });
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");

    // 1. Conflicting search -> concise guidance
    const searchInput = screen.getByLabelText("Filter by ticker");
    fireEvent.change(searchInput, { target: { value: "ZZZZ" } });
    expect(screen.getByText("No tickers match this filter")).toBeInTheDocument();
    expect(
      screen.getByText("Clear search or reset active filters."),
    ).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "" } });

    // 2. In Book + Healthcare -> exact heading + 5-word concise guidance + Clear sector filter CTA
    fireEvent.click(screen.getByTestId("list-filter-in-book"));
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "Healthcare" }),
    );
    expect(
      screen.getByText("No In Book holdings in Healthcare right now."),
    ).toBeInTheDocument();
    expect(screen.getByText("1 held in other sectors.")).toBeInTheDocument();
    expect(screen.getByTestId("list-clear-sector-btn")).toBeInTheDocument();
  });

  it("11. cuts initial visible word count significantly on /list compared to expanded Risk Guard state", async () => {
    setupApiMocks();
    const { container } = renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    const toggle = screen.getByTestId("list-risk-guard-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    const collapsedWords = countVisibleWords(container);

    await act(async () => {
      fireEvent.click(toggle);
      await Promise.resolve();
    });
    expect(screen.getByTestId("watchlist-risk-guard")).toBeInTheDocument();
    const expandedWords = countVisibleWords(container);

    expect(expandedWords - collapsedWords).toBeGreaterThanOrEqual(80);
    expect(collapsedWords).toBeLessThan(expandedWords * 0.8);
  });

  it("12. supports HKEX (.HK) market cleanly with collapsed-by-default Risk Guard and HK Universe scope on expand", async () => {
    setupApiMocks();
    renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByTestId("test-switch-hk"));

    await waitFor(() => {
      const tickers = screen
        .getAllByTestId("list-quote-row")
        .map((row) => row.getAttribute("data-ticker"));
      expect(tickers).toEqual(["0700.HK", "9988.HK", "1299.HK"]);
    });

    const toggle = screen.getByTestId("list-risk-guard-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("watchlist-risk-guard")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(toggle);
      await Promise.resolve();
    });
    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(within(guard).getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "HK Universe",
    );
  });

  it("13. keeps PortfolioRiskAllocator trigger (list-open-allocator-btn) working seamlessly while Risk Guard is collapsed", async () => {
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    const toggle = screen.getByTestId("list-risk-guard-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    const allocatorBtn = screen.getByTestId("list-open-allocator-btn");
    expect(allocatorBtn).toBeEnabled();
    fireEvent.click(allocatorBtn);

    expect(allocatorBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      await screen.findByTestId("portfolio-risk-allocator"),
    ).toBeInTheDocument();
    // Risk Guard remains cleanly collapsed
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("watchlist-risk-guard")).not.toBeInTheDocument();

    fireEvent.click(allocatorBtn);
    expect(
      screen.queryByTestId("portfolio-risk-allocator"),
    ).not.toBeInTheDocument();
  });

  it("14. preserves row 30s Brief drawer action while Risk Guard stays collapsed", async () => {
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    const rows = await screen.findAllByTestId("list-quote-row");
    const nvdaRow = rows.find(
      (row) => row.getAttribute("data-ticker") === "NVDA",
    ) as HTMLElement;

    await act(async () => {
      fireEvent.click(within(nvdaRow).getByTestId("list-row-30s-btn"));
      await Promise.resolve();
    });

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("list-risk-guard-toggle")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("15. preserves Mark Reviewed actions (Mark Filtered Done + row checks) while Risk Guard stays collapsed", async () => {
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    const markBtn = await screen.findByTestId("list-mark-filtered-reviewed-btn");
    expect(markBtn).toHaveTextContent("Mark Filtered Done (4)");
    expect(screen.getByTestId("list-risk-guard-toggle")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    fireEvent.click(markBtn);

    const doneBadge = screen.getByTestId("list-mark-filtered-done-badge");
    expect(doneBadge).toHaveTextContent("Marked 4 Reviewed");
    expect(doneBadge.textContent).not.toContain("✓");
    expect(screen.getAllByTestId("list-reviewed-check")).toHaveLength(4);
    expect(screen.getByTestId("list-risk-guard-toggle")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("16. preserves 2-row Quick-Compare selection and solid floating bar while Risk Guard stays collapsed", async () => {
    setupApiMocks();
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByTestId("list-compare-select-NVDA"));
    fireEvent.click(screen.getByTestId("list-compare-select-LLY"));

    const floatingBar = screen.getByTestId("list-compare-floating-bar");
    expect(
      within(floatingBar).getByTestId("list-compare-launch-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=LLY");
    expect(screen.getByTestId("list-risk-guard-toggle")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("17. preserves Copy Shortlist (.md) action with playDeskSound('tick') and zero duplicate checkmarks while Risk Guard stays collapsed", async () => {
    setupApiMocks();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<ListBoard />);
      await screen.findAllByTestId("list-quote-row");

      const copyBtn = screen.getByTestId("list-copy-shortlist-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(String(writeText.mock.calls[0]?.[0] ?? "")).toContain("| NVDA |");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveTextContent("Copied shortlist");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(screen.getByTestId("list-risk-guard-toggle")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("18. enforces zero nested interactive controls and zero duplicate checkmarks across both collapsed and expanded Risk Guard states", async () => {
    setupApiMocks();
    const { container } = renderWithProviders(<ListBoard />);

    const toggle = await screen.findByTestId("list-risk-guard-toggle");

    // Collapsed state
    expect(toggle.querySelector("a, button, input, select, textarea")).toBeNull();
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
    expect(container.textContent ?? "").not.toContain("✓✓");

    // Expanded state
    await act(async () => {
      fireEvent.click(toggle);
      await Promise.resolve();
    });
    expect(toggle.querySelector("a, button, input, select, textarea")).toBeNull();
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
    expect(container.textContent ?? "").not.toContain("✓✓");
  });

  it("19. enforces mobile 390x844 overflow safety (min-w-0 max-w-full flex-wrap) and print hiding across disclosure controls", async () => {
    setupApiMocks();
    const { container } = renderWithProviders(<ListBoard />);

    const section = await screen.findByTestId("list-risk-guard-section");
    const toggle = within(section).getByTestId("list-risk-guard-toggle");
    const badge = within(toggle).getByTestId("list-risk-guard-badge");
    const pill = within(toggle).getByTestId("list-risk-guard-pill");

    expect(section).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
    );
    expect(toggle).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    expect(badge).toHaveClass("shrink-0", "whitespace-nowrap", "max-w-full");
    expect(pill).toHaveClass("shrink-0", "whitespace-nowrap");

    // Expanded body also carries min-w-0 max-w-full
    await act(async () => {
      fireEvent.click(toggle);
      await Promise.resolve();
    });
    const body = screen.getByTestId("list-risk-guard-body");
    expect(body).toHaveClass("min-w-0", "max-w-full");

    // Zero forbidden glass or backdrop-blur anywhere in live DOM
    expect(container.querySelectorAll(`.${FORBIDDEN_GLASS}`)).toHaveLength(0);
    expect(container.innerHTML).not.toContain(FORBIDDEN_GLASS);
    expect(container.innerHTML).not.toContain(FORBIDDEN_BLUR);
  });

  it("20. enforces permanent source-level invariants in ListBoard.tsx (zero glass/blur, zero private paths, showRiskGuard default false with zero setState in useEffect)", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/ListBoard.tsx"),
      "utf8",
    );

    expect(source).not.toContain(FORBIDDEN_GLASS);
    expect(source).not.toContain(FORBIDDEN_BLUR);
    expect(source).not.toContain(FORBIDDEN_WIN_PATH);
    expect(source).not.toContain("/Users/");

    // Collapsible Risk Guard defaults to false and wires exact ARIA + testids
    expect(source).toContain("const [showRiskGuard, setShowRiskGuard] = useState(false);");
    expect(source).toContain('data-testid="list-risk-guard-section"');
    expect(source).toContain('data-testid="list-risk-guard-toggle"');
    expect(source).toContain("aria-expanded={showRiskGuard}");
    expect(source).toContain('aria-controls="list-risk-guard-body"');

    // Never mutates showRiskGuard inside any useEffect hook
    const effectBlocks = source.match(/useEffect\s*\([\s\S]*?\n\s*\},/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toContain("setShowRiskGuard");
    }
  });
});
