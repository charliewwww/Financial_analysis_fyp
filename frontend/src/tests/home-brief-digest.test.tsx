/**
 * Unit tests for streamlined One-Click Market Insight Home (`src/app/page.tsx`):
 * 1. Focused Hero: "One click to market insight.", search launch ("Get Insight →"),
 *    1-click starter stock chips (US & HKEX), and quiet 2-step workflow indicator.
 * 2. Ready-to-Read Market Insights: 3-card Pulse grid, integrated US / HKEX toggle
 *    ("US · 3 covered" | "HKEX · 3 covered"), 1-click Open Insight & Compare links,
 *    and compact single-card preview toggle when a user clicks a Pulse card.
 * 3. Quiet 3-Tile Guide Strip ("How MarketPulse is Organized"): Analyze, Library,
 *    and Track Record with inline live 5d hit rate stat.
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
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  removeLevelAlert,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  removeTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
} from "@/lib/trade-journal-store";
import type {
  MarketCatalystItem,
  MarketQuotesResponse,
  MarketRegimeResponse,
  PerformanceReport,
} from "@/lib/api";
import {
  CommuteBriefPanel,
  clearCommuteCatalystCache,
  clearCommuteQuotesCache,
  clearCommuteRegimeCache,
  resolveUpcomingDividendDate,
} from "@/components/CommuteBriefPanel";
import {
  InstantThesisPulseModal,
  clearInstantPulseCatalystCache,
  clearInstantPulseQuoteCache,
} from "@/components/InstantThesisPulseModal";
import { MobileNav } from "@/components/MobileNav";
import type { Signal, SignalCard } from "@/types/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchPipelineTrust: vi.fn().mockResolvedValue(null),
  fetchPipelineHealth: vi.fn().mockResolvedValue(null),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  createBatch: vi.fn(),
}));

function renderHomePage(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

let nextCardId = 1;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} near-term demand catalyst.`,
    key_risk: `${ticker} margin compression risk.`,
    confidence: 0.85,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-06-15T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function makePerformance(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 12,
      scored: 10,
      pending: 2,
      correct: 7,
      directional_scored: 8,
      directional_correct: 6,
    },
    hit_rate: 0.7,
    directional_hit_rate: 0.75,
    wilson_low: 0.41,
    wilson_high: 0.93,
    p_value_vs_coin: 0.28,
    significant: false,
    avg_followed_return_pct: 2.1,
    median_followed_return_pct: 1.6,
    avg_excess_followed_pct: 1.25,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.52,
      momentum: 0.5,
      benchmark_avg_pct: 0.85,
    },
    brier_score: 0.18,
    information_coefficient: 0.14,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: -2.1,
    sharpe: 1.3,
    turnover: 10,
    cost_per_correct_usd: null,
    estimated_cost_usd: null,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

function buildCrossMarketCards(): SignalCard[] {
  return [
    // NVDA (US): 2 Bull, 1 Neutral, 1 Bear -> BULLISH
    makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
    makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),

    // MSFT (US): 3 Bull, 1 Neutral, 0 Bear -> BULLISH
    makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.84 }),
    makeCard("MSFT", 2, "BULLISH", 3, { confidence: 0.82 }),
    makeCard("MSFT", 3, "BULLISH", 3, { confidence: 0.82 }),
    makeCard("MSFT", 4, "NEUTRAL", 3, { confidence: 0.8 }),

    // LLY (US): 2 Bull, 0 Neutral, 2 Bear -> NEUTRAL
    makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("LLY", 2, "BULLISH", 3, { confidence: 0.84 }),
    makeCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
    makeCard("LLY", 4, "BEARISH", 3, { confidence: 0.82 }),

    // 0700.HK (HKEX): 3 Bull, 1 Neutral, 0 Bear -> BULLISH
    makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
    makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),

    // 9988.HK (HKEX): 1 Bull, 1 Neutral, 2 Bear -> BEARISH
    makeCard("9988.HK", 1, "BEARISH", 4, { confidence: 0.82 }),
    makeCard("9988.HK", 2, "BEARISH", 3, { confidence: 0.8 }),
    makeCard("9988.HK", 3, "NEUTRAL", 2, { confidence: 0.78 }),
    makeCard("9988.HK", 4, "BULLISH", 3, { confidence: 0.78 }),

    // 1299.HK (HKEX): 2 Bull, 2 Neutral, 0 Bear -> BULLISH
    makeCard("1299.HK", 1, "BULLISH", 3, { confidence: 0.8 }),
    makeCard("1299.HK", 2, "BULLISH", 3, { confidence: 0.8 }),
    makeCard("1299.HK", 3, "NEUTRAL", 3, { confidence: 0.78 }),
    makeCard("1299.HK", 4, "NEUTRAL", 3, { confidence: 0.76 }),
  ];
}

beforeEach(() => {
  nextCardId = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  mockPush.mockReset();
});

afterEach(() => {
  cleanup();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  vi.clearAllMocks();
});

describe("HomePage streamlined One-Click Market Insight experience", () => {
  it("renders focused Hero with search launch, 1-click starter chips, US/HKEX market switch, Pulse cards + Compare links, and 3-tile guide strip", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      const api = await import("@/lib/api");
      const allCards = buildCrossMarketCards();

      vi.mocked(api.fetchSignals).mockResolvedValue({
        items: allCards,
        total: allCards.length,
        page: 1,
        page_size: 80,
      });
      vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
      vi.mocked(api.fetchWatchlist).mockResolvedValue([]);

      const { default: HomePage } = await import("@/app/page");
      renderHomePage(<HomePage />);

      // Cross-market signal query loads US + HKEX counts in one fetch
      await waitFor(() => {
        expect(api.fetchSignals).toHaveBeenCalledWith({
          page: 1,
          page_size: 80,
        });
      });

      // Section 1 — Focused Hero (ultra-concise copy, zero workflow noise pills)
      const hero = screen.getByRole("region", {
        name: /one click to market insight/i,
      });
      expect(within(hero).getByText("US & HKEX Equity Research")).toBeInTheDocument();
      expect(
        within(hero).getByRole("heading", { name: "One click to market insight." }),
      ).toBeInTheDocument();
      expect(
        within(hero).getByText("4 AI analysts · cited sources · tracked accuracy."),
      ).toBeInTheDocument();
      expect(within(hero).queryByText("1. Instant 4-Desk Signal")).not.toBeInTheDocument();
      expect(
        within(hero).queryByText("2. Optional Full Dossier & Proof"),
      ).not.toBeInTheDocument();

      // 1-click US starter chips
      expect(within(hero).getByRole("link", { name: /NVDA/i })).toHaveAttribute(
        "href",
        "/tickers?ticker=NVDA",
      );
      expect(within(hero).getByRole("link", { name: /MSFT/i })).toHaveAttribute(
        "href",
        "/tickers?ticker=MSFT",
      );
      expect(within(hero).getByRole("link", { name: /LLY/i })).toHaveAttribute(
        "href",
        "/tickers?ticker=LLY",
      );

      // Search form submits directly to /tickers?ticker=...
      const searchInput = within(hero).getByLabelText(
        /enter ticker symbol for instant market insight/i,
      );
      fireEvent.change(searchInput, { target: { value: "0700.hk" } });
      fireEvent.click(within(hero).getByRole("button", { name: /get insight/i }));
      expect(mockPush).toHaveBeenCalledWith("/tickers?ticker=0700.HK");
      // Submitting an HK ticker syncs market to HKEX; switch back to US to inspect US Pulse grid first
      const toggleGroupAfterSubmit = await screen.findByRole("group", {
        name: /market coverage switch/i,
      });
      fireEvent.click(
        within(toggleGroupAfterSubmit).getByRole("button", { name: /US · 3 covered/i }),
      );

      // Section 2 — Ready-to-Read Market Insights (US)
      const usPulseSection = await screen.findByRole("region", {
        name: /ready-to-read market insights for us/i,
      });
      expect(
        within(usPulseSection).getByRole("button", { name: "US · 3 covered" }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(usPulseSection).getByRole("button", { name: "HKEX · 3 covered" }),
      ).toHaveAttribute("aria-pressed", "false");

      // Open Insight & Compare links for US 3-card grid
      expect(
        within(usPulseSection).getByRole("link", { name: "Open insight for NVDA" }),
      ).toHaveAttribute("href", "/tickers?ticker=NVDA");
      expect(
        within(usPulseSection).getByRole("link", { name: "Compare NVDA with MSFT" }),
      ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");
      expect(
        within(usPulseSection).getByRole("link", { name: "Compare MSFT with LLY" }),
      ).toHaveAttribute("href", "/tickers?ticker=MSFT&compare=LLY");
      expect(
        within(usPulseSection).getByRole("link", { name: "Compare LLY with NVDA" }),
      ).toHaveAttribute("href", "/tickers?ticker=LLY&compare=NVDA");

      // No expanded preview card shown by default until a user clicks a card
      expect(screen.queryByTestId("home-ticker-preview")).not.toBeInTheDocument();

      // Click NVDA card to preview compact summary, then close it
      fireEvent.click(
        within(usPulseSection).getByRole("button", { name: "Preview NVDA insight" }),
      );
      const preview = screen.getByTestId("home-ticker-preview");
      expect(preview).toHaveTextContent("NVDA");
      expect(preview).toHaveTextContent("NVDA near-term demand catalyst.");
      expect(
        within(preview).getByRole("link", { name: /Open Full Dossier/i }),
      ).toHaveAttribute("href", "/tickers?ticker=NVDA");
      expect(
        within(preview).getByRole("link", { name: /Read Signal Card/i }),
      ).toHaveAttribute("href", "/signals/1");

      fireEvent.click(within(preview).getByRole("button", { name: "Close preview" }));
      expect(screen.queryByTestId("home-ticker-preview")).not.toBeInTheDocument();

      // Switch to HKEX via section header toggle
      fireEvent.click(
        within(usPulseSection).getByRole("button", { name: "HKEX · 3 covered" }),
      );
      await waitFor(() => {
        expect(window.localStorage.getItem("marketpulse-market")).toBe("hk");
      });

      const hkPulseSection = screen.getByRole("region", {
        name: /ready-to-read market insights for hkex/i,
      });
      expect(
        within(hkPulseSection).getByRole("link", {
          name: "Compare 0700.HK with 9988.HK",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=0700.HK&compare=9988.HK");
      expect(
        within(hkPulseSection).getByRole("link", {
          name: "Compare 9988.HK with 1299.HK",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=9988.HK&compare=1299.HK");
      expect(
        within(hkPulseSection).getByRole("link", {
          name: "Compare 1299.HK with 0700.HK",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=1299.HK&compare=0700.HK");

      // Hero starter chips switch to HKEX flagships
      expect(within(hero).getByRole("link", { name: /0700\.HK/i })).toHaveAttribute(
        "href",
        "/tickers?ticker=0700.HK",
      );
      expect(within(hero).getByRole("link", { name: /9988\.HK/i })).toHaveAttribute(
        "href",
        "/tickers?ticker=9988.HK",
      );
      expect(within(hero).getByRole("link", { name: /1299\.HK/i })).toHaveAttribute(
        "href",
        "/tickers?ticker=1299.HK",
      );

      // Section 4 — Daily Desk & Tools drawer collapsed by default; redundant App Map removed
      expect(
        screen.queryByRole("region", { name: /how marketpulse is organized/i }),
      ).not.toBeInTheDocument();
      const toolsToggle = screen.getByTestId("home-workspace-tools-toggle");
      expect(toolsToggle).toHaveAttribute("aria-expanded", "false");
      expect(toolsToggle).toHaveTextContent("Daily Desk & Tools");

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("falls back to cross-market Compare peer when only 1 ticker is covered in the active market", async () => {
    const api = await import("@/lib/api");
    const cards: SignalCard[] = [
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("MSFT", 2, "BULLISH", 3, { confidence: 0.84 }),
      makeCard("MSFT", 3, "BULLISH", 3, { confidence: 0.82 }),
      makeCard("MSFT", 4, "NEUTRAL", 3, { confidence: 0.8 }),
      makeCard("0700.HK", 1, "BULLISH", 3, { confidence: 0.8 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);

    const { default: HomePage } = await import("@/app/page");
    renderHomePage(<HomePage />);

    const usPulseSection = await screen.findByRole("region", {
      name: /ready-to-read market insights for us/i,
    });
    expect(
      await within(usPulseSection).findByRole("button", { name: "US · 1 covered" }),
    ).toBeInTheDocument();
    expect(
      within(usPulseSection).getByRole("button", { name: "HKEX · 1 covered" }),
    ).toBeInTheDocument();

    expect(
      within(usPulseSection).getByRole("link", {
        name: "Compare MSFT with 0700.HK",
      }),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT&compare=0700.HK");
  });

  it("renders 60-Second Commute Brief with 3 triage buckets, filters rows, strips citations, copies digest, persists Auto-Brief Routine, and triggers watchlist refresh", async () => {
    const api = await import("@/lib/api");
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const cards: SignalCard[] = [
      // Action / Review (US): NVDA 2B · 1H · 1S, 84% evidence, includes citation tag to strip
      makeCard("NVDA", 1, "BULLISH", 4, {
        confidence: 0.88,
        one_line: "Blackwell rack shipments accelerate hyperscaler revenue [SOURCE: SEC 10-Q p.14].",
      }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
      makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),

      // Action / Review (HKEX): 0700.HK 3B · 1H · 0S, 87% evidence
      makeCard("0700.HK", 1, "BULLISH", 4, {
        confidence: 0.9,
        one_line: "Tencent evergreen gaming and video ads lift margin [SOURCE: HKEX Filing].",
      }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),

      // Watch Levels (US): LLY 2B · 0H · 2S (split desks)
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("LLY", 2, "BULLISH", 3, { confidence: 0.84 }),
      makeCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 4, "BEARISH", 3, { confidence: 0.82 }),

      // Watch Levels (US): AMD 2B · 1H · 1S with < 75% evidence (68%)
      makeCard("AMD", 1, "BULLISH", 3, { confidence: 0.7 }),
      makeCard("AMD", 2, "BULLISH", 3, { confidence: 0.68 }),
      makeCard("AMD", 3, "NEUTRAL", 2, { confidence: 0.66 }),
      makeCard("AMD", 4, "BEARISH", 2, { confidence: 0.68 }),

      // Safe to Ignore (US): AAPL 0B · 4H · 0S (neutral / no clear edge)
      makeCard("AAPL", 1, "NEUTRAL", 2, { confidence: 0.82 }),
      makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
      makeCard("AAPL", 3, "NEUTRAL", 2, { confidence: 0.78 }),
      makeCard("AAPL", 4, "NEUTRAL", 2, { confidence: 0.8 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([
      {
        id: 1,
        ticker: "NVDA",
        notes: null,
        sector_id: "ai",
        added_at: "2026-06-15T00:00:00Z",
      },
    ]);
    vi.mocked(api.createBatch).mockResolvedValue({
      id: "batch-commute-1",
      status: "running",
      stock_count: 4,
      running_count: 4,
      done_count: 0,
      failed_count: 0,
      skipped_count: 0,
      eta_seconds: 60,
      spend_usd: null,
      preflight: {
        stocks: 4,
        analysts: 4,
        runs: 16,
        eta_seconds: 60,
        estimated_cost_usd: null,
        note: "",
        exempt_from_daily_quota: false,
        exempt_from_active_cap: false,
      },
      digest: [],
      failures: [],
      items: [],
    });

    const { default: HomePage } = await import("@/app/page");
    const view = renderHomePage(<HomePage />);
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

    const briefSection = await screen.findByRole("region", {
      name: /60-second commute brief/i,
    });

    expect(
      within(briefSection).getByRole("heading", {
        name: "60-Second Commute Brief",
      }),
    ).toBeInTheDocument();
    expect(
      within(briefSection).getByText(
        /without staying up until 4:00 AM HKT/i,
      ),
    ).toBeInTheDocument();

    // Live session status pills render cleanly
    expect(within(briefSection).getByTestId("session-pill-hkex")).toHaveTextContent(
      /HKEX/,
    );
    expect(within(briefSection).getByTestId("session-pill-us")).toHaveTextContent(
      /US Market/,
    );

    // Wait for rows to populate from signals query
    const nvdaRow = await within(briefSection).findByTestId("commute-row-NVDA");
    expect(nvdaRow).toHaveTextContent("2B · 1H · 1S");
    expect(nvdaRow).toHaveTextContent("84%");
    expect(nvdaRow).toHaveTextContent(
      "Blackwell rack shipments accelerate hyperscaler revenue.",
    );
    expect(nvdaRow).not.toHaveTextContent("[SOURCE:");
    expect(
      within(nvdaRow).getByRole("link", { name: /Open NVDA from commute brief/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      within(nvdaRow).getByRole("link", { name: /Compare NVDA/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=LLY");

    // Verify triage tab counts: All (5), Action / Review (2), Watch Levels (2), Safe to Ignore (1)
    const triageGroup = within(briefSection).getByRole("group", {
      name: /action triage buckets/i,
    });
    const allTab = within(triageGroup).getByRole("button", { name: /All 5/i });
    const actionTab = within(triageGroup).getByRole("button", {
      name: /Action \/ Review 2/i,
    });
    const watchTab = within(triageGroup).getByRole("button", {
      name: /Watch Levels 2/i,
    });
    const ignoreTab = within(triageGroup).getByRole("button", {
      name: /Safe to Ignore 1/i,
    });

    expect(allTab).toHaveAttribute("aria-pressed", "true");

    // Click Action / Review -> shows NVDA and 0700.HK only
    fireEvent.click(actionTab);
    expect(actionTab).toHaveAttribute("aria-pressed", "true");
    expect(within(briefSection).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(within(briefSection).getByTestId("commute-row-0700.HK")).toBeInTheDocument();
    expect(within(briefSection).queryByTestId("commute-row-LLY")).not.toBeInTheDocument();
    expect(within(briefSection).queryByTestId("commute-row-AAPL")).not.toBeInTheDocument();

    // Click Watch Levels -> shows LLY (split) and AMD (<75% evidence)
    fireEvent.click(watchTab);
    expect(within(briefSection).getByTestId("commute-row-LLY")).toBeInTheDocument();
    expect(within(briefSection).getByTestId("commute-row-AMD")).toBeInTheDocument();
    expect(within(briefSection).queryByTestId("commute-row-NVDA")).not.toBeInTheDocument();
    expect(within(briefSection).queryByTestId("commute-row-AAPL")).not.toBeInTheDocument();

    // Click Safe to Ignore -> shows AAPL only
    fireEvent.click(ignoreTab);
    expect(within(briefSection).getByTestId("commute-row-AAPL")).toBeInTheDocument();
    expect(within(briefSection).queryByTestId("commute-row-NVDA")).not.toBeInTheDocument();
    expect(within(briefSection).queryByTestId("commute-row-LLY")).not.toBeInTheDocument();

    // Return to All and test Copy 60s Brief
    fireEvent.click(allTab);
    const copyBtn = within(briefSection).getByRole("button", {
      name: /Copy 60s Brief/i,
    });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    const copiedDigest = writeTextMock.mock.calls[0]?.[0] as string;
    expect(copiedDigest).toContain("MarketPulse Commute Brief · US & HKEX");
    expect(copiedDigest).toContain("Action / Review (2)");
    expect(copiedDigest).toContain("Watch Levels (2)");
    expect(copiedDigest).toContain("Safe to Ignore (1)");
    expect(copiedDigest).toContain("NVDA (NVIDIA)");
    expect(copiedDigest).toContain("0700.HK (Tencent 騰訊)");
    expect(copiedDigest).not.toContain("[SOURCE:");
    expect(
      await within(briefSection).findByRole("button", { name: /Copied brief/i }),
    ).toBeInTheDocument();

    // Auto-Brief Routine drawer is collapsed by default
    expect(
      within(briefSection).queryByTestId("commute-routine-panel"),
    ).not.toBeInTheDocument();

    // Open Auto-Brief Routine drawer and verify defaults + localStorage persistence
    const routineToggle = within(briefSection).getByRole("button", {
      name: /Auto-Brief Routine/i,
    });
    fireEvent.click(routineToggle);
    expect(routineToggle).toHaveAttribute("aria-expanded", "true");

    const routinePanel = within(briefSection).getByTestId("commute-routine-panel");
    const postUsCheckbox = within(routinePanel).getByRole("checkbox", {
      name: "08:15 HKT · Post-US Close Brief",
    });
    const hkLunchCheckbox = within(routinePanel).getByRole("checkbox", {
      name: "12:15 HKT · HKEX Lunch Check",
    });
    const preUsCheckbox = within(routinePanel).getByRole("checkbox", {
      name: "21:00 HKT · Pre-US Open Plan",
    });

    expect(postUsCheckbox).toBeChecked();
    expect(hkLunchCheckbox).toBeChecked();
    expect(preUsCheckbox).not.toBeChecked();

    // Toggle 21:00 HKT ON and 12:15 HKT OFF
    fireEvent.click(preUsCheckbox);
    fireEvent.click(hkLunchCheckbox);

    await waitFor(() => {
      const saved = JSON.parse(
        window.localStorage.getItem("marketpulse-commute-routine") ?? "{}",
      ) as Record<string, boolean>;
      expect(saved).toEqual({
        post_us_close: true,
        hkex_lunch: false,
        pre_us_open: true,
      });
    });

    // Test Refresh Watchlist Now displays instant calm launch confirmation & triggers createBatch for active US market tickers
    const refreshBtn = within(briefSection).getByRole("button", {
      name: /Refresh Watchlist Now/i,
    });
    fireEvent.click(refreshBtn);

    // Instant frame-1 inline launch confirmation alongside RunProgressDock
    const refreshStatus = within(briefSection).getByTestId(
      "commute-refresh-status",
    );
    expect(refreshStatus).toHaveAttribute("role", "status");
    expect(refreshStatus).toHaveTextContent(
      "Scanning 4 stocks — live progress in bottom-left dock",
    );

    await waitFor(() => {
      expect(api.createBatch).toHaveBeenCalledWith({
        tickers: ["NVDA", "LLY", "AMD", "AAPL"],
        skip_if_recent_hours: 0,
      });
    });
    expect(
      within(briefSection).getByTestId("commute-refresh-status"),
    ).toHaveTextContent("Scanning 4 stocks — live progress in bottom-left dock");

    // Remount to verify localStorage routine persistence survives reload
    view.unmount();
    renderHomePage(<HomePage />);
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
    const remountedBrief = await screen.findByRole("region", {
      name: /60-second commute brief/i,
    });
    fireEvent.click(
      within(remountedBrief).getByRole("button", {
        name: /Auto-Brief Routine/i,
      }),
    );
    const remountedPanel = within(remountedBrief).getByTestId(
      "commute-routine-panel",
    );
    expect(
      within(remountedPanel).getByRole("checkbox", {
        name: "08:15 HKT · Post-US Close Brief",
      }),
    ).toBeChecked();
    expect(
      within(remountedPanel).getByRole("checkbox", {
        name: "12:15 HKT · HKEX Lunch Check",
      }),
    ).not.toBeChecked();
    expect(
      within(remountedPanel).getByRole("checkbox", {
        name: "21:00 HKT · Pre-US Open Plan",
      }),
    ).toBeChecked();
  });

  it("computes deterministic HKEX and US Market session labels across trading windows", async () => {
    const { computeMarketSessions } = await import(
      "@/components/CommuteBriefPanel"
    );

    // Mon 2026-06-15 10:15 HKT (02:15 UTC = Sun 22:15 EDT): HKEX Open, US Closed · 21:30 HKT
    const hkMorning = computeMarketSessions(new Date("2026-06-15T02:15:00Z"));
    expect(hkMorning.hkexLabel).toBe("Open");
    expect(hkMorning.usLabel).toBe("Closed · 21:30 HKT");
    expect(hkMorning.hktTime).toBe("10:15");

    // Mon 2026-06-15 12:30 HKT (04:30 UTC): HKEX Lunch
    const hkLunch = computeMarketSessions(new Date("2026-06-15T04:30:00Z"));
    expect(hkLunch.hkexLabel).toBe("Lunch");

    // Mon 2026-06-15 20:00 HKT (12:00 UTC = Mon 08:00 EDT): HKEX After-Hours, US Pre-Market
    const usPreMarket = computeMarketSessions(new Date("2026-06-15T12:00:00Z"));
    expect(usPreMarket.hkexLabel).toBe("After-Hours");
    expect(usPreMarket.usLabel).toBe("Pre-Market");

    // Mon 2026-06-15 22:30 HKT (14:30 UTC = Mon 10:30 EDT): HKEX After-Hours, US Open
    const usOpen = computeMarketSessions(new Date("2026-06-15T14:30:00Z"));
    expect(usOpen.hkexLabel).toBe("After-Hours");
    expect(usOpen.usLabel).toBe("Open");
  });

  it("opens 30-Second Instant Brief drawer instantaneously from Live Market Insights and Commute Brief with 4 desks, synthesis rows, action links, Ask Chat dispatch, and Escape close", async () => {
    const api = await import("@/lib/api");
    const cards: SignalCard[] = [
      // NVDA (US): 2B · 1H · 1S, mean conv 3.5/5, avg evidence 84%, citation tags included to confirm stripping
      makeCard("NVDA", 1, "BULLISH", 4, {
        confidence: 0.88,
        one_line:
          "Blackwell GB200 rack ramp drives hyperscaler upside [SOURCE: SEC 10-Q p.14].",
        key_catalyst:
          "Hyperscaler capex raise and sovereign AI cluster orders [SOURCE: Earnings Call].",
        key_risk:
          "CoWoS packaging bottleneck or close below $118 support [SOURCE: Risk Memo].",
      }),
      makeCard("NVDA", 2, "BULLISH", 4, {
        confidence: 0.86,
        one_line: "Forward PEG remains attractive on datacenter gross margin expansion.",
      }),
      makeCard("NVDA", 3, "NEUTRAL", 3, {
        confidence: 0.82,
        one_line: "Near-term RSI consolidating after multi-week breakout.",
      }),
      makeCard("NVDA", 4, "BEARISH", 3, {
        confidence: 0.8,
        one_line: "Customer concentration and export control headlines cap multiple.",
      }),

      // 0700.HK (HKEX): 3B · 1H · 0S, mean conv 3.8/5, avg evidence 87%
      makeCard("0700.HK", 1, "BULLISH", 4, {
        confidence: 0.9,
        one_line:
          "Tencent evergreen games and Video Accounts lift gross margin [SOURCE: HKEX 2026 Interim].",
        key_catalyst: "HK$100B buyback pace plus AI ad targeting rollout.",
        key_risk: "Domestic macro softness or gaming regulatory slowdown.",
      }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);

    const { default: HomePage } = await import("@/app/page");
    renderHomePage(<HomePage />);

    const usPulseSection = await screen.findByRole("region", {
      name: /ready-to-read market insights for us/i,
    });
    const pulseQuickReadBtn = await within(usPulseSection).findByRole(
      "button",
      { name: "30s Read for NVDA" },
    );

    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

    // Opens synchronously from already-fetched cards with ZERO extra signal fetches
    const signalCallsBefore = vi.mocked(api.fetchSignals).mock.calls.length;
    fireEvent.click(pulseQuickReadBtn);
    expect(vi.mocked(api.fetchSignals).mock.calls.length).toBe(signalCallsBefore);

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(drawer).toHaveAttribute("role", "dialog");
    expect(drawer).toHaveAttribute("aria-modal", "true");
    // Solid elevated surface rule: never al-glass / backdrop-blur on the aside itself
    expect(drawer.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(drawer.className).not.toContain("al-glass");
    expect(drawer.className).not.toContain("backdrop-blur");

    // Header + Headline Strip
    expect(within(drawer).getByText("30-SECOND INSTANT BRIEF")).toBeInTheDocument();
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(drawer).getByText("NVIDIA")).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-consensus-pill")).toHaveTextContent(
      "BULLISH",
    );
    expect(within(drawer).getByTestId("instant-brief-desk-split")).toHaveTextContent(
      "2B · 1H · 1S",
    );
    expect(within(drawer).getByTestId("instant-brief-mean-conviction")).toHaveTextContent(
      "3.5/5",
    );
    expect(within(drawer).getByTestId("instant-brief-audited-evidence")).toHaveTextContent(
      "84%",
    );

    // 3-Row Structured Synthesis (stripped of [SOURCE: ...] tags)
    const synthesis = within(drawer).getByTestId("instant-brief-synthesis");
    expect(within(synthesis).getByText("Core Thesis")).toBeInTheDocument();
    expect(within(synthesis).getByText("Key Catalyst")).toBeInTheDocument();
    expect(within(synthesis).getByText("Invalidation / Risk")).toBeInTheDocument();
    expect(synthesis).toHaveTextContent(
      "Blackwell GB200 rack ramp drives hyperscaler upside.",
    );
    expect(synthesis).toHaveTextContent(
      "Hyperscaler capex raise and sovereign AI cluster orders.",
    );
    expect(synthesis).toHaveTextContent(
      "CoWoS packaging bottleneck or close below $118 support.",
    );
    expect(synthesis).not.toHaveTextContent("[SOURCE:");

    // Compact 4-Desk Votes Table
    const deskTable = within(drawer).getByTestId("instant-brief-desk-table");
    expect(within(deskTable).getByRole("columnheader", { name: "Desk" })).toBeInTheDocument();
    expect(within(deskTable).getByRole("columnheader", { name: "Signal" })).toBeInTheDocument();
    expect(within(deskTable).getByRole("columnheader", { name: "Conv." })).toBeInTheDocument();
    expect(within(deskTable).getByRole("columnheader", { name: "Evidence" })).toBeInTheDocument();
    expect(
      within(deskTable).getByRole("columnheader", { name: "1-Line Read" }),
    ).toBeInTheDocument();
    expect(within(deskTable).getByText("Supply Chain")).toBeInTheDocument();
    expect(within(deskTable).getByText("Value")).toBeInTheDocument();
    expect(within(deskTable).getByText("Momentum")).toBeInTheDocument();
    expect(within(deskTable).getByText("Risk")).toBeInTheDocument();
    expect(deskTable).not.toHaveTextContent("[SOURCE:");

    // Solid Action Footer links
    expect(
      within(drawer).getByRole("link", {
        name: /Open Full Desk & Trade Plan/i,
      }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      within(drawer).getByRole("link", { name: /Jump to Dossier/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA#research-dossier-panel");

    // Escape key closes drawer
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

    // Open directly from Commute Brief row (HKEX stock 0700.HK) after expanding Daily Desk & Tools
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
    const briefSection = screen.getByRole("region", {
      name: /60-second commute brief/i,
    });
    const hkRow = within(briefSection).getByTestId("commute-row-0700.HK");
    fireEvent.click(
      within(hkRow).getByRole("button", {
        name: "30s Read for 0700.HK from commute brief",
      }),
    );

    const hkDrawer = screen.getByTestId("instant-brief-drawer");
    expect(within(hkDrawer).getByRole("heading", { name: "0700.HK" })).toBeInTheDocument();
    expect(within(hkDrawer).getByText("Tencent 騰訊")).toBeInTheDocument();
    expect(within(hkDrawer).getByText("HKEX")).toBeInTheDocument();
    expect(within(hkDrawer).getByTestId("instant-brief-desk-split")).toHaveTextContent(
      "3B · 1H · 0S",
    );
    expect(within(hkDrawer).getByTestId("instant-brief-mean-conviction")).toHaveTextContent(
      "3.8/5",
    );

    // Ask Chat dispatches OPEN_EVIDENCE_CHAT_EVENT with prompt and closes drawer
    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    try {
      fireEvent.click(within(hkDrawer).getByRole("button", { name: /Ask Chat/i }));
      expect(chatListener).toHaveBeenCalledTimes(1);
      const evt = chatListener.mock.calls[0]?.[0] as CustomEvent<
        OpenEvidenceChatDetail & { prompt?: string }
      >;
      expect(evt.detail).toEqual({
        ticker: "0700.HK",
        prompt: expect.stringContaining(
          "Challenge the BULLISH thesis on 0700.HK",
        ),
      });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }

    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
  });

  it("hydrates Key Price Levels Strip (Spot, Stop / Support, Resistance, Spot R:R), reads embedded raw_pipeline_state without extra fetch, omits cleanly when unavailable, and copies structured 30s Brief", async () => {
    const api = await import("@/lib/api");
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const nvdaLead = makeCard("NVDA", 1, "BULLISH", 4, {
      id: 401,
      confidence: 0.88,
      one_line:
        "Blackwell GB200 rack ramp drives hyperscaler upside [SOURCE: SEC 10-Q p.14].",
      key_catalyst:
        "Hyperscaler capex raise and sovereign AI cluster orders [SOURCE: Earnings Call].",
      key_risk: "CoWoS packaging bottleneck or export curb tightening [SOURCE: Risk Memo].",
    });

    const hkEmbeddedCard = {
      ...makeCard("0700.HK", 1, "BULLISH", 4, {
        id: 501,
        confidence: 0.9,
        one_line:
          "Tencent evergreen games and Video Accounts lift gross margin [SOURCE: HKEX 2026 Interim].",
        key_catalyst: "HK$100B buyback pace plus AI ad targeting rollout.",
        key_risk: "Domestic macro softness or gaming regulatory slowdown.",
      }),
      raw_pipeline_state: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [
          {
            ticker: "0700.HK",
            current_price: 388.4,
            support_level: 368.0,
            resistance_level: 439.4,
          },
        ],
      },
    } as SignalCard;

    const cards: SignalCard[] = [
      // NVDA summary cards (no embedded snapshot -> hydrates via fetchSignalCard(401))
      nvdaLead,
      makeCard("NVDA", 2, "BULLISH", 4, {
        id: 402,
        confidence: 0.86,
        one_line: "Forward PEG remains attractive on datacenter gross margin expansion.",
      }),
      makeCard("NVDA", 3, "NEUTRAL", 3, {
        id: 403,
        confidence: 0.82,
        one_line: "Near-term RSI consolidating after multi-week breakout.",
      }),
      makeCard("NVDA", 4, "BEARISH", 3, {
        id: 404,
        confidence: 0.8,
        one_line: "Customer concentration and export control headlines cap multiple.",
      }),

      // MSFT summary card whose detail fetch returns NO technical snapshot -> omits strip cleanly
      makeCard("MSFT", 1, "BULLISH", 4, {
        id: 601,
        confidence: 0.84,
        one_line: "Azure AI workloads accelerate commercial cloud backlog.",
      }),

      // 0700.HK with embedded raw_pipeline_state -> renders HK$ price levels immediately with zero fetchSignalCard call
      hkEmbeddedCard,
      makeCard("0700.HK", 2, "BULLISH", 4, { id: 502, confidence: 0.88 }),
      makeCard("0700.HK", 3, "BULLISH", 4, { id: 503, confidence: 0.88 }),
      makeCard("0700.HK", 4, "NEUTRAL", 3, { id: 504, confidence: 0.82 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
      if (id === 401) {
        return {
          ...nvdaLead,
          price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
          technical_snapshot: [
            {
              ticker: "NVDA",
              current_price: 196.4,
              support_level: 186.34,
              resistance_level: 207.2,
            },
          ],
        };
      }
      return makeCard("MSFT", 1, "BULLISH", 4, {
        id,
        price_snapshot: [],
        technical_snapshot: [],
      });
    });

    const { default: HomePage } = await import("@/app/page");
    renderHomePage(<HomePage />);

    const usPulseSection = await screen.findByRole("region", {
      name: /ready-to-read market insights for us/i,
    });

    // 1. Open NVDA drawer -> hydrates Key Price Levels Strip from fetchSignalCard(401)
    fireEvent.click(
      await within(usPulseSection).findByRole("button", {
        name: "30s Read for NVDA",
      }),
    );

    const drawer = screen.getByTestId("instant-brief-drawer");
    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(401);
    });

    const levelsStrip = await within(drawer).findByTestId(
      "instant-brief-price-levels",
    );
    expect(within(levelsStrip).getByText("Spot")).toBeInTheDocument();
    expect(within(levelsStrip).getByText("Stop / Support")).toBeInTheDocument();
    expect(within(levelsStrip).getByText("Resistance")).toBeInTheDocument();
    expect(within(levelsStrip).getByText("Spot R:R")).toBeInTheDocument();
    expect(levelsStrip).toHaveTextContent("$196.40");
    expect(levelsStrip).toHaveTextContent("$186.34 · -5.1%");
    expect(levelsStrip).toHaveTextContent("$207.20 · +5.5%");
    expect(levelsStrip).toHaveTextContent("1.1:1");
    expect(levelsStrip).not.toHaveTextContent("NaN");

    // 2. Click Copy 30s Brief -> copies structured WhatsApp/Telegram summary & confirms "Copied"
    const copyBtn = within(drawer).getByTestId("instant-brief-copy");
    expect(copyBtn).toHaveTextContent("Copy brief");
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(copyBtn).toHaveTextContent("Copied");
    });

    const copiedText = writeTextMock.mock.calls[0]?.[0] as string;
    expect(copiedText).toContain(
      "MarketPulse 30s Brief · NVDA (BULLISH · 2B · 1H · 1S · 84% evidence)",
    );
    expect(copiedText).toContain(
      "Key Price Levels: Spot $196.40 | Stop / Support $186.34 (-5.1%) | Resistance $207.20 (+5.5%) | Spot R:R 1.1:1",
    );
    expect(copiedText).toContain(
      "Core Thesis: Blackwell GB200 rack ramp drives hyperscaler upside.",
    );
    expect(copiedText).toContain(
      "Key Catalyst: Hyperscaler capex raise and sovereign AI cluster orders.",
    );
    expect(copiedText).toContain(
      "Invalidation: CoWoS packaging bottleneck or export curb tightening.",
    );
    expect(copiedText).toContain("4-Desk Votes:");
    expect(copiedText).toContain("Supply Chain: BULLISH");
    expect(copiedText).toContain("Value: BULLISH");
    expect(copiedText).toContain("Momentum: NEUTRAL");
    expect(copiedText).toContain("Risk: BEARISH");
    expect(copiedText).not.toContain("[SOURCE:");

    // Close NVDA drawer
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

    // 3. Open MSFT drawer (no technical snapshot) -> omits Key Price Levels Strip gracefully
    fireEvent.click(
      within(usPulseSection).getByRole("button", {
        name: "30s Read for MSFT",
      }),
    );
    const msftDrawer = screen.getByTestId("instant-brief-drawer");
    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(601);
    });
    expect(
      within(msftDrawer).queryByTestId("instant-brief-price-levels"),
    ).not.toBeInTheDocument();
    expect(msftDrawer).not.toHaveTextContent("NaN");

    fireEvent.keyDown(document, { key: "Escape" });

    // 4. Open 0700.HK from Commute Brief -> reads embedded raw_pipeline_state with zero extra fetchSignalCard call
    const detailCallsBeforeHk = vi.mocked(api.fetchSignalCard).mock.calls.length;
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
    const briefSection = screen.getByRole("region", {
      name: /60-second commute brief/i,
    });
    const hkRow = within(briefSection).getByTestId("commute-row-0700.HK");
    fireEvent.click(
      within(hkRow).getByRole("button", {
        name: "30s Read for 0700.HK from commute brief",
      }),
    );

    const hkDrawer = screen.getByTestId("instant-brief-drawer");
    const hkLevels = within(hkDrawer).getByTestId("instant-brief-price-levels");
    expect(hkLevels).toHaveTextContent("HK$388.40");
    expect(hkLevels).toHaveTextContent("HK$368.00 · -5.3%");
    expect(hkLevels).toHaveTextContent("HK$439.40 · +13.1%");
    expect(hkLevels).toHaveTextContent("2.5:1");
    expect(vi.mocked(api.fetchSignalCard).mock.calls.length).toBe(
      detailCallsBeforeHk,
    );
  });

  it("supports Commuter Blitz Mode stepper (Prev/Next wrap, ArrowLeft/ArrowRight shortcuts, copied reset, filtered queues, Pulse 3-card queue, and Escape close)", async () => {
    const api = await import("@/lib/api");
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const allCards = buildCrossMarketCards();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: allCards,
      total: allCards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchSignalCard).mockResolvedValue(undefined as never);

    const { default: HomePage } = await import("@/app/page");
    renderHomePage(<HomePage />);
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

    const briefSection = await screen.findByRole("region", {
      name: /60-second commute brief/i,
    });
    const nvdaRow = await within(briefSection).findByTestId("commute-row-NVDA");

    // 1. Open 30s Read from full 6-stock US + HKEX Commute Brief
    const signalCallsBefore = vi.mocked(api.fetchSignals).mock.calls.length;
    fireEvent.click(
      within(nvdaRow).getByRole("button", {
        name: "30s Read for NVDA from commute brief",
      }),
    );

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(drawer.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(drawer.className).not.toContain("al-glass");
    expect(drawer.className).not.toContain("backdrop-blur");

    const stepper = within(drawer).getByTestId("instant-brief-stepper");
    expect(stepper).toHaveTextContent("1 / 6");
    expect(stepper).toHaveTextContent("←/→ step · R review · Esc close");
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-desk-split")).toHaveTextContent(
      "2B · 1H · 1S",
    );

    // Copy NVDA brief first so we can verify copied state resets cleanly on step
    const copyBtn = within(drawer).getByTestId("instant-brief-copy");
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Copied");
    });

    // 2. Click Next -> advances to 2nd ticker (MSFT) at 0ms, updates headline & desks, resets Copied state
    fireEvent.click(
      within(stepper).getByRole("button", { name: "Next stock in brief" }),
    );
    expect(stepper).toHaveTextContent("2 / 6");
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
    expect(within(drawer).getByText("Microsoft")).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-desk-split")).toHaveTextContent(
      "3B · 1H · 0S",
    );
    expect(within(drawer).getByTestId("instant-brief-desk-table")).toHaveTextContent(
      "MSFT desk 1 bullish thesis.",
    );
    expect(copyBtn).toHaveTextContent("Copy brief");
    expect(vi.mocked(api.fetchSignals).mock.calls.length).toBe(signalCallsBefore);

    // 3. ArrowRight steps forward across markets into HKEX (0700.HK -> 3 / 6)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(stepper).toHaveTextContent("3 / 6");
    expect(within(drawer).getByRole("heading", { name: "0700.HK" })).toBeInTheDocument();
    expect(within(drawer).getByText("Tencent 騰訊")).toBeInTheDocument();
    expect(within(drawer).getByText("HKEX")).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-desk-table")).toHaveTextContent(
      "0700.HK desk 1 bullish thesis.",
    );
    expect(vi.mocked(api.fetchSignals).mock.calls.length).toBe(signalCallsBefore);

    // ArrowRight/ArrowLeft fired from an INPUT target must be ignored
    const heroSearchInput = screen.getByLabelText(
      /enter ticker symbol for instant market insight/i,
    );
    fireEvent.keyDown(heroSearchInput, { key: "ArrowRight" });
    expect(stepper).toHaveTextContent("3 / 6");
    expect(within(drawer).getByRole("heading", { name: "0700.HK" })).toBeInTheDocument();

    // 4. ArrowLeft steps backward to MSFT (2 / 6) and NVDA (1 / 6)
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(stepper).toHaveTextContent("2 / 6");
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(stepper).toHaveTextContent("1 / 6");
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();

    // 5. Prev wraps cleanly from 1 / 6 -> 6 / 6 (LLY), and Next wraps from 6 / 6 -> 1 / 6 (NVDA)
    fireEvent.click(
      within(stepper).getByRole("button", { name: "Previous stock in brief" }),
    );
    expect(stepper).toHaveTextContent("6 / 6");
    expect(within(drawer).getByRole("heading", { name: "LLY" })).toBeInTheDocument();
    expect(within(drawer).getByText("Eli Lilly")).toBeInTheDocument();

    fireEvent.click(
      within(stepper).getByRole("button", { name: "Next stock in brief" }),
    );
    expect(stepper).toHaveTextContent("1 / 6");
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();

    // 6. Escape closes drawer cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

    // 7. Filtered Commute Brief passes exact visible queue (Action / Review = 5; Watch Levels = 1 hides stepper)
    const triageGroup = within(briefSection).getByRole("group", {
      name: /action triage buckets/i,
    });
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Action \/ Review 5/i }),
    );
    fireEvent.click(
      within(within(briefSection).getByTestId("commute-row-NVDA")).getByRole(
        "button",
        { name: "30s Read for NVDA from commute brief" },
      ),
    );
    expect(screen.getByTestId("instant-brief-stepper")).toHaveTextContent("1 / 5");
    fireEvent.keyDown(document, { key: "Escape" });

    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Watch Levels 1/i }),
    );
    fireEvent.click(
      within(within(briefSection).getByTestId("commute-row-LLY")).getByRole(
        "button",
        { name: "30s Read for LLY from commute brief" },
      ),
    );
    expect(screen.getByTestId("instant-brief-drawer")).toBeInTheDocument();
    expect(screen.queryByTestId("instant-brief-stepper")).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });

    // 8. Live Market Insights 3-card Pulse queue passes the 3 active-market tickers
    const usPulseSection = screen.getByRole("region", {
      name: /ready-to-read market insights for us/i,
    });
    fireEvent.click(
      within(usPulseSection).getByRole("button", { name: "30s Read for NVDA" }),
    );
    const pulseStepper = screen.getByTestId("instant-brief-stepper");
    expect(pulseStepper).toHaveTextContent("1 / 3");
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(pulseStepper).toHaveTextContent("2 / 3");
    expect(
      within(screen.getByTestId("instant-brief-drawer")).getByRole("heading", {
        name: "MSFT",
      }),
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(pulseStepper).toHaveTextContent("3 / 3");
    expect(
      within(screen.getByTestId("instant-brief-drawer")).getByRole("heading", {
        name: "LLY",
      }),
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
  });

  it("supports Superhuman-Speed Commute Triage Progress (Mark Reviewed, HKT localStorage persistence, clickable dot progress strip, R shortcut auto-advance, and CommuteBriefPanel badges + Reset)", async () => {
    const api = await import("@/lib/api");
    const allCards = buildCrossMarketCards();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: allCards,
      total: allCards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchSignalCard).mockResolvedValue(undefined as never);

    const hktDateKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Hong_Kong",
    }).format(new Date());
    const expectedStorageKey = `marketpulse-commute-reviewed:${hktDateKey}`;

    const { default: HomePage } = await import("@/app/page");
    const view = renderHomePage(<HomePage />);
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

    const briefSection = await screen.findByRole("region", {
      name: /60-second commute brief/i,
    });
    const nvdaRow = await within(briefSection).findByTestId("commute-row-NVDA");

    // Clean initial state: no reviewed badges or summary pill
    expect(
      within(briefSection).queryAllByTestId("commute-reviewed-check"),
    ).toHaveLength(0);
    expect(
      within(briefSection).queryByTestId("commute-reviewed-summary"),
    ).not.toBeInTheDocument();

    // Open 30s Read on NVDA (1 / 6 in Commute Brief queue: NVDA, MSFT, 0700.HK, 9988.HK, 1299.HK, LLY)
    fireEvent.click(
      within(nvdaRow).getByRole("button", {
        name: "30s Read for NVDA from commute brief",
      }),
    );

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(drawer.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(drawer.className).not.toContain("al-glass");
    expect(drawer.className).not.toContain("backdrop-blur");

    const stepper = within(drawer).getByTestId("instant-brief-stepper");
    const dotsStrip = within(stepper).getByTestId("instant-brief-dots");
    const dotButtons = within(dotsStrip).getAllByRole("button");
    expect(dotButtons).toHaveLength(6);
    expect(dotButtons[0]).toHaveAttribute("data-ticker", "NVDA");
    expect(dotButtons[0]).toHaveAttribute("data-active", "true");
    expect(dotButtons[0]).toHaveAttribute("aria-current", "step");

    const markBtn = within(stepper).getByTestId("instant-brief-mark-reviewed");
    expect(markBtn).toHaveAttribute("aria-pressed", "false");
    expect(markBtn).toHaveTextContent("Mark Reviewed");
    expect(
      within(stepper).queryByTestId("instant-brief-reviewed-count"),
    ).not.toBeInTheDocument();

    // 1. Click Mark Reviewed -> updates Reviewed 1/6, persists to HKT localStorage, renders badge in CommuteBriefPanel
    fireEvent.click(markBtn);

    expect(markBtn).toHaveAttribute("aria-pressed", "true");
    expect(markBtn).toHaveTextContent("✓ Reviewed");
    expect(stepper).toHaveTextContent("Reviewed 1/6");
    expect(dotButtons[0]).toHaveAttribute("data-reviewed", "true");
    expect(
      JSON.parse(window.localStorage.getItem(expectedStorageKey) ?? "[]"),
    ).toEqual(["NVDA"]);

    const nvdaCheck = within(nvdaRow).getByTestId("commute-reviewed-check");
    expect(nvdaCheck).toHaveAttribute("title", "Reviewed today");
    expect(nvdaCheck).toHaveTextContent("✓");
    expect(
      within(briefSection).getByTestId("commute-reviewed-summary"),
    ).toHaveTextContent("1/6 reviewed");

    // 2. Click a dot in [data-testid="instant-brief-dots"] -> jumps directly to 0700.HK (3 / 6)
    const hkDot = within(dotsStrip).getByRole("button", {
      name: /Jump to 0700\.HK/i,
    });
    fireEvent.click(hkDot);

    expect(stepper).toHaveTextContent("3 / 6");
    expect(
      within(drawer).getByRole("heading", { name: "0700.HK" }),
    ).toBeInTheDocument();
    expect(hkDot).toHaveAttribute("data-active", "true");
    expect(markBtn).toHaveAttribute("aria-pressed", "false");
    expect(markBtn).toHaveTextContent("Mark Reviewed");

    // 3. Pressing R while typing in an INPUT or with Ctrl modifier is ignored
    const heroSearchInput = screen.getByLabelText(
      /enter ticker symbol for instant market insight/i,
    );
    fireEvent.keyDown(heroSearchInput, { key: "r" });
    fireEvent.keyDown(document, { key: "r", ctrlKey: true });
    expect(stepper).toHaveTextContent("3 / 6");
    expect(stepper).toHaveTextContent("Reviewed 1/6");

    // 4. Press R -> marks 0700.HK reviewed AND automatically advances to next unreviewed stock (9988.HK -> 4 / 6)
    fireEvent.keyDown(document, { key: "r" });
    expect(stepper).toHaveTextContent("Reviewed 2/6");
    expect(stepper).toHaveTextContent("4 / 6");
    expect(
      within(drawer).getByRole("heading", { name: "9988.HK" }),
    ).toBeInTheDocument();
    expect(
      within(
        within(briefSection).getByTestId("commute-row-0700.HK"),
      ).getByTestId("commute-reviewed-check"),
    ).toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem(expectedStorageKey) ?? "[]"),
    ).toEqual(["NVDA", "0700.HK"]);

    // 5. Blitz through 9988.HK -> 1299.HK -> LLY -> wraps around skipping already-reviewed NVDA to MSFT (2 / 6)
    fireEvent.keyDown(document, { key: "R" });
    expect(within(drawer).getByRole("heading", { name: "1299.HK" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "r" });
    expect(within(drawer).getByRole("heading", { name: "LLY" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "r" });
    expect(stepper).toHaveTextContent("Reviewed 5/6");
    expect(stepper).toHaveTextContent("2 / 6");
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();

    // Marking the last remaining unreviewed stock (MSFT) keeps focus on MSFT at Reviewed 6/6
    fireEvent.keyDown(document, { key: "r" });
    expect(stepper).toHaveTextContent("Reviewed 6/6");
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
    expect(markBtn).toHaveAttribute("aria-pressed", "true");

    // Pressing R on an already-reviewed stock toggles it off without jumping away
    fireEvent.keyDown(document, { key: "r" });
    expect(stepper).toHaveTextContent("Reviewed 5/6");
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
    expect(markBtn).toHaveAttribute("aria-pressed", "false");

    // Close drawer and verify CommuteBriefPanel reflects 5/6 reviewed
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
    expect(
      within(briefSection).getAllByTestId("commute-reviewed-check"),
    ).toHaveLength(5);
    expect(
      within(briefSection).getByTestId("commute-reviewed-summary"),
    ).toHaveTextContent("5/6 reviewed");

    // Remount to verify HKT-scoped localStorage persistence survives reload
    view.unmount();
    renderHomePage(<HomePage />);
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
    const remountedBrief = await screen.findByRole("region", {
      name: /60-second commute brief/i,
    });
    expect(
      await within(remountedBrief).findAllByTestId("commute-reviewed-check"),
    ).toHaveLength(5);
    expect(
      within(remountedBrief).getByTestId("commute-reviewed-summary"),
    ).toHaveTextContent("5/6 reviewed");

    // 6. Click Reset in CommuteBriefPanel -> clears reviewed badges and localStorage key
    fireEvent.click(
      within(remountedBrief).getByRole("button", { name: "Reset" }),
    );
    expect(
      within(remountedBrief).queryAllByTestId("commute-reviewed-check"),
    ).toHaveLength(0);
    expect(
      within(remountedBrief).queryByTestId("commute-reviewed-summary"),
    ).not.toBeInTheDocument();
    expect(window.localStorage.getItem(expectedStorageKey)).toBeNull();
  });

  it("toggles CommuteBriefPanel between active market (US Only / HKEX Only) and combined US + HKEX with US/HK row tags and scope-aware Copy 60s Brief", async () => {
    const api = await import("@/lib/api");
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const cards: SignalCard[] = [
      // US Action / Review: NVDA
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
      makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),
      // US Watch Levels: LLY (split)
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 2, "BULLISH", 3, { confidence: 0.82 }),
      makeCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 4, "BEARISH", 3, { confidence: 0.82 }),
      // US Safe to Ignore: AAPL (neutral)
      makeCard("AAPL", 1, "NEUTRAL", 2, { confidence: 0.8 }),
      makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
      // HKEX Action / Review: 0700.HK
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),
      // HKEX Watch Levels: 9988.HK (split)
      makeCard("9988.HK", 1, "BULLISH", 3, { confidence: 0.8 }),
      makeCard("9988.HK", 2, "BEARISH", 3, { confidence: 0.8 }),
      // HKEX Safe to Ignore: 0005.HK (neutral)
      makeCard("0005.HK", 1, "NEUTRAL", 2, { confidence: 0.78 }),
      makeCard("0005.HK", 2, "NEUTRAL", 2, { confidence: 0.78 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([
      {
        id: 1,
        ticker: "NVDA",
        notes: null,
        sector_id: "ai",
        added_at: "2026-06-15T00:00:00Z",
      },
      {
        id: 2,
        ticker: "0700.HK",
        notes: null,
        sector_id: "hk_internet",
        added_at: "2026-06-15T00:00:00Z",
      },
    ]);

    const { default: HomePage } = await import("@/app/page");
    renderHomePage(<HomePage />);
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

    const briefSection = await screen.findByRole("region", {
      name: /60-second commute brief/i,
    });
    await within(briefSection).findByTestId("commute-row-NVDA");

    const scopeToggle = within(briefSection).getByTestId("commute-scope-toggle");
    const activeScopeBtn = within(scopeToggle).getByTestId("commute-scope-active");
    const combinedScopeBtn = within(scopeToggle).getByTestId(
      "commute-scope-combined",
    );

    expect(activeScopeBtn).toHaveTextContent("US Only");
    expect(combinedScopeBtn).toHaveTextContent("US + HKEX");

    // 1. Switch to active market only ("US Only") -> filters strictly to US tickers
    fireEvent.click(activeScopeBtn);
    expect(activeScopeBtn).toHaveAttribute("aria-pressed", "true");
    expect(combinedScopeBtn).toHaveAttribute("aria-pressed", "false");

    const triageGroup = within(briefSection).getByRole("group", {
      name: /action triage buckets/i,
    });
    expect(
      within(triageGroup).getByRole("button", { name: /All 3/i }),
    ).toBeInTheDocument();
    expect(
      within(triageGroup).getByRole("button", { name: /Action \/ Review 1/i }),
    ).toBeInTheDocument();
    expect(
      within(triageGroup).getByRole("button", { name: /Watch Levels 1/i }),
    ).toBeInTheDocument();
    expect(
      within(triageGroup).getByRole("button", { name: /Safe to Ignore 1/i }),
    ).toBeInTheDocument();
    expect(within(briefSection).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(
      within(briefSection).queryByTestId("commute-row-0700.HK"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(briefSection).getByRole("button", { name: /Copy 60s Brief/i }),
    );
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    const usOnlyDigest = writeTextMock.mock.calls[0]?.[0] as string;
    expect(usOnlyDigest).toContain("MarketPulse Commute Brief · US Only");
    expect(usOnlyDigest).toContain("NVDA (NVIDIA)");
    expect(usOnlyDigest).not.toContain("0700.HK");

    // 2. Click US + HKEX -> merges US and HKEX setups across all 3 buckets with US / HK badges
    fireEvent.click(combinedScopeBtn);
    expect(combinedScopeBtn).toHaveAttribute("aria-pressed", "true");
    expect(activeScopeBtn).toHaveAttribute("aria-pressed", "false");

    expect(
      within(triageGroup).getByRole("button", { name: /All 6/i }),
    ).toBeInTheDocument();
    expect(
      within(triageGroup).getByRole("button", { name: /Action \/ Review 2/i }),
    ).toBeInTheDocument();
    expect(
      within(triageGroup).getByRole("button", { name: /Watch Levels 2/i }),
    ).toBeInTheDocument();
    expect(
      within(triageGroup).getByRole("button", { name: /Safe to Ignore 2/i }),
    ).toBeInTheDocument();

    expect(within(briefSection).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(
      within(briefSection).getByTestId("commute-row-0700.HK"),
    ).toBeInTheDocument();
    expect(
      within(briefSection).getByTestId("commute-row-9988.HK"),
    ).toBeInTheDocument();
    expect(
      within(briefSection).getByTestId("commute-row-0005.HK"),
    ).toBeInTheDocument();
    expect(
      within(briefSection).getByTestId("commute-row-market-NVDA"),
    ).toHaveTextContent("US");
    expect(
      within(briefSection).getByTestId("commute-row-market-0700.HK"),
    ).toHaveTextContent("HK");

    fireEvent.click(
      within(briefSection).getByRole("button", {
        name: /Copy 60s Brief|Copied brief/i,
      }),
    );
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(2);
    });
    const combinedDigest = writeTextMock.mock.calls[1]?.[0] as string;
    expect(combinedDigest).toContain("MarketPulse Commute Brief · US & HKEX");
    expect(combinedDigest).toContain("Action / Review (2)");
    expect(combinedDigest).toContain("Watch Levels (2)");
    expect(combinedDigest).toContain("Safe to Ignore (2)");
    expect(combinedDigest).toContain("NVDA (NVIDIA) [US]");
    expect(combinedDigest).toContain("0700.HK (Tencent 騰訊) [HK]");

    // 3. Switch active market to HKEX -> active toggle label updates to "HKEX Only" and scopes to HKEX rows
    const marketSwitch = screen.getByRole("group", {
      name: /market coverage switch/i,
    });
    fireEvent.click(
      within(marketSwitch).getByRole("button", { name: /HKEX · 3 covered/i }),
    );
    expect(activeScopeBtn).toHaveTextContent("HKEX Only");

    fireEvent.click(activeScopeBtn);
    expect(
      within(briefSection).getByTestId("commute-row-0700.HK"),
    ).toBeInTheDocument();
    expect(
      within(briefSection).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(briefSection).getByRole("button", {
        name: /Copy 60s Brief|Copied brief/i,
      }),
    );
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(3);
    });
    const hkOnlyDigest = writeTextMock.mock.calls[2]?.[0] as string;
    expect(hkOnlyDigest).toContain("MarketPulse Commute Brief · HKEX Only");
    expect(hkOnlyDigest).toContain("0700.HK (Tencent 騰訊)");
    expect(hkOnlyDigest).not.toContain("NVDA");
  });

  it("renders 1-click Trade Plan anchor and smart Compare Peer links in InstantThesisPulseModal across US, HKEX, and queue-fallback tickers", async () => {
    const api = await import("@/lib/api");
    const { resolveInstantBriefComparePeer } = await import(
      "@/components/InstantThesisPulseModal"
    );

    const allCards = buildCrossMarketCards();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: allCards,
      total: allCards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchSignalCard).mockResolvedValue(undefined as never);

    const { default: HomePage } = await import("@/app/page");
    renderHomePage(<HomePage />);
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

    const briefSection = await screen.findByRole("region", {
      name: /60-second commute brief/i,
    });
    const nvdaRow = await within(briefSection).findByTestId("commute-row-NVDA");

    // Open NVDA 30s drawer
    fireEvent.click(
      within(nvdaRow).getByRole("button", {
        name: "30s Read for NVDA from commute brief",
      }),
    );

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(drawer.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(drawer.className).not.toContain("backdrop-blur");

    const nvdaTradePlanLink = within(drawer).getByTestId(
      "instant-brief-trade-plan-link",
    );
    expect(nvdaTradePlanLink).toHaveTextContent("Trade Plan");
    expect(nvdaTradePlanLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );

    const nvdaCompareLink = within(drawer).getByTestId(
      "instant-brief-compare-peer-link",
    );
    expect(nvdaCompareLink).toHaveTextContent("Compare vs TSM");
    expect(nvdaCompareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=TSM",
    );

    // Step to MSFT -> Compare vs AMZN
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-trade-plan-link"),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT#trade-discipline-planner");
    expect(
      within(drawer).getByTestId("instant-brief-compare-peer-link"),
    ).toHaveTextContent("Compare vs AMZN");
    expect(
      within(drawer).getByTestId("instant-brief-compare-peer-link"),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT&compare=AMZN");

    // Step to 0700.HK -> Compare vs 9988.HK
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(
      within(drawer).getByRole("heading", { name: "0700.HK" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-trade-plan-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK#trade-discipline-planner");
    expect(
      within(drawer).getByTestId("instant-brief-compare-peer-link"),
    ).toHaveTextContent("Compare vs 9988.HK");
    expect(
      within(drawer).getByTestId("instant-brief-compare-peer-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK&compare=9988.HK");

    // Step to 9988.HK -> Compare vs 0700.HK, then 1299.HK -> Compare vs 0005.HK
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(
      within(drawer).getByTestId("instant-brief-compare-peer-link"),
    ).toHaveAttribute("href", "/tickers?ticker=9988.HK&compare=0700.HK");

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(
      within(drawer).getByTestId("instant-brief-compare-peer-link"),
    ).toHaveAttribute("href", "/tickers?ticker=1299.HK&compare=0005.HK");

    // Verify deterministic top-peer helper & tickerQueue fallback directly
    expect(resolveInstantBriefComparePeer("NVDA")).toBe("TSM");
    expect(resolveInstantBriefComparePeer("AAPL")).toBe("MSFT");
    expect(resolveInstantBriefComparePeer("LLY")).toBe("NVDA");
    expect(resolveInstantBriefComparePeer("0005.HK")).toBe("1299.HK");
    expect(resolveInstantBriefComparePeer("3690.HK")).toBe("0700.HK");
    expect(resolveInstantBriefComparePeer("0981.HK")).toBe("TSM");
    expect(resolveInstantBriefComparePeer("PLTR", ["PLTR", "CRWD", "SNOW"])).toBe(
      "CRWD",
    );
  });

  it("downloads offline Morning Desk Packet (.md) with triage tables, cleaned catalysts, extracted Spot/Stop/Target levels, and flips to Packet saved", async () => {
    const api = await import("@/lib/api");
    const {
      buildCommuteBriefRows,
      buildMorningPacketMarkdown,
      computeMarketSessions,
    } = await import("@/components/CommuteBriefPanel");

    async function readBlobText(blob: Blob): Promise<string> {
      if (typeof blob.text === "function") {
        return blob.text();
      }
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () =>
          reject(reader.error ?? new Error("FileReader failed"));
        reader.readAsText(blob);
      });
    }

    const hkEmbeddedCard = {
      ...makeCard("0700.HK", 1, "BULLISH", 4, {
        confidence: 0.9,
        one_line:
          "Tencent evergreen gaming and Video Accounts expand gross margin [SOURCE: HKEX 2026 Interim].",
        key_catalyst:
          "HK$100B buyback pace plus AI ad targeting rollout [SOURCE: HKEX Filing p.8].",
      }),
      raw_pipeline_state: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [
          {
            ticker: "0700.HK",
            current_price: 388.4,
            support_level: 368.0,
            resistance_level: 439.4,
          },
        ],
      },
    } as SignalCard;

    const cards: SignalCard[] = [
      // Action / Review (US): NVDA with hydrated price_snapshot + technical_snapshot + citation tag in catalyst
      makeCard("NVDA", 1, "BULLISH", 4, {
        confidence: 0.88,
        one_line:
          "Blackwell GB200 rack shipments accelerate hyperscaler demand [SOURCE: SEC 10-Q p.14].",
        key_catalyst:
          "Hyperscaler capex raise and sovereign AI cluster orders [SOURCE: Earnings Call].",
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            current_price: 196.4,
            sma_20: 192.0,
            support_level: 186.34,
            resistance_level: 207.2,
          },
        ],
      }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
      makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),

      // Action / Review (HKEX): 0700.HK with raw_pipeline_state telemetry
      hkEmbeddedCard,
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),

      // Watch Levels (US): LLY split desks, no price levels -> "—"
      makeCard("LLY", 1, "BULLISH", 4, {
        confidence: 0.86,
        key_catalyst: "GLP-1 supply ramp update [SOURCE: FDA Notice].",
      }),
      makeCard("LLY", 2, "BULLISH", 3, { confidence: 0.84 }),
      makeCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 4, "BEARISH", 3, { confidence: 0.82 }),

      // Safe to Ignore (US): AAPL all neutral, no price levels -> "—"
      makeCard("AAPL", 1, "NEUTRAL", 2, {
        confidence: 0.82,
        key_catalyst: "Services run-rate steady; no near-term catalyst edge.",
      }),
      makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);

    let capturedBlob: Blob | null = null;
    let capturedDownloadFilename = "";

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-morning-packet";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedDownloadFilename = this.download;
      });

    try {
      const { default: HomePage } = await import("@/app/page");
      renderHomePage(<HomePage />);
      fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

      const briefSection = await screen.findByRole("region", {
        name: /60-second commute brief/i,
      });
      await within(briefSection).findByTestId("commute-row-NVDA");

      const packetBtn = within(briefSection).getByTestId(
        "commute-download-packet-btn",
      );
      expect(packetBtn.className).toContain("al-chip-btn");
      expect(packetBtn).toHaveTextContent("Morning Packet (.md)");

      vi.useFakeTimers();
      fireEvent.click(packetBtn);

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(capturedDownloadFilename).toMatch(
        /^marketpulse-morning-packet-combined-\d{4}-\d{2}-\d{2}\.md$/,
      );
      expect(packetBtn).toHaveTextContent("Packet saved");

      act(() => {
        vi.advanceTimersByTime(1100);
      });
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
        "blob:mock-morning-packet",
      );

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(packetBtn).toHaveTextContent("Morning Packet (.md)");
      vi.useRealTimers();

      expect(capturedBlob).toBeInstanceOf(Blob);
      const markdown = await readBlobText(capturedBlob!);

      expect(markdown).toContain("# MarketPulse Morning Desk Packet (US & HKEX · ");
      expect(markdown).toContain("HKEX:");
      expect(markdown).toContain("US Market:");
      expect(markdown).toContain("HKT)");
      expect(markdown).toContain("## Action / Review (2)");
      expect(markdown).toContain("## Watch Levels (1)");
      expect(markdown).toContain("## Safe to Ignore (1)");
      expect(markdown).toContain(
        "| Ticker | Market | Consensus | Desk Split | Key Levels (Spot / Stop / Target) | Catalyst / Watchpoint |",
      );
      expect(markdown).toContain("$196.40 / $186.34 / $207.20");
      expect(markdown).toContain("HK$388.40 / HK$368.00 / HK$439.40");
      expect(markdown).toContain(
        "| LLY (Eli Lilly) | US | NEUTRAL (84%) | 2B · 0H · 2S | — | GLP-1 supply ramp update. |",
      );
      expect(markdown).toContain(
        "| AAPL (Apple) | US | NEUTRAL (81%) | 0B · 2H · 0S | — | Services run-rate steady; no near-term catalyst edge. |",
      );
      expect(markdown).toContain(
        "Hyperscaler capex raise and sovereign AI cluster orders.",
      );
      expect(markdown).toContain(
        "HK$100B buyback pace plus AI ad targeting rollout.",
      );
      expect(markdown).not.toContain("[SOURCE:");
      expect(markdown).toContain(
        "Generated by MarketPulse · Zero-lookahead multi-desk triage · Not financial advice.",
      );

      // Verify pure helper omits empty buckets and honors explicit fixed clock & US scope
      const fixedDate = new Date("2026-06-15T02:15:00Z");
      const usActionOnlyRows = buildCommuteBriefRows(cards, "us").filter(
        (row) => row.market === "us" && row.bucket === "action",
      );
      const usPacket = buildMorningPacketMarkdown(
        usActionOnlyRows,
        computeMarketSessions(fixedDate),
        "active",
        fixedDate,
        "us",
      );
      expect(usPacket).toContain(
        "# MarketPulse Morning Desk Packet (US Only · 2026-06-15)",
      );
      expect(usPacket).toContain("## Action / Review (1)");
      expect(usPacket).not.toContain("## Watch Levels");
      expect(usPacket).not.toContain("## Safe to Ignore");
    } finally {
      vi.useRealTimers();
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("arms Entry / Stop / Target alerts with armedSpot into localStorage for eligible Action / Review tickers in 1 click, flips to Action Alerts Armed, and omits the button when 0 Action rows have price levels", async () => {
    const api = await import("@/lib/api");

    // 1. When 0 Action / Review rows have hydrated price levels (even if a Watch Levels row does), omit button cleanly
    const noActionLevelsCards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("LLY", 1, "BULLISH", 4, {
        confidence: 0.84,
        price_snapshot: [{ ticker: "LLY", price: 820, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "LLY",
            current_price: 820,
            support_level: 780,
            resistance_level: 890,
          },
        ],
      }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.84 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: noActionLevelsCards,
      total: noActionLevelsCards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);

    const { default: HomePage } = await import("@/app/page");
    const emptyView = renderHomePage(<HomePage />);
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
    const emptyBrief = await screen.findByRole("region", {
      name: /60-second commute brief/i,
    });
    await within(emptyBrief).findByTestId("commute-row-NVDA");
    expect(
      within(emptyBrief).queryByTestId("commute-arm-active-alerts-btn"),
    ).not.toBeInTheDocument();
    emptyView.unmount();

    // 2. Render with 2 eligible Action / Review tickers (NVDA w/ sma20 + 0700.HK w/ -1% fallback),
    //    1 unhydrated Action / Review ticker (MSFT), and 1 Watch Levels ticker w/ levels (LLY)
    const hkActionCard = {
      ...makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      raw_pipeline_state: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [
          {
            ticker: "0700.HK",
            current_price: 388.4,
            support_level: 368.0,
            resistance_level: 439.4,
          },
        ],
      },
    } as SignalCard;

    const mixedCards: SignalCard[] = [
      // Action / Review (US) — eligible with sma20 between support & spot
      makeCard("NVDA", 1, "BULLISH", 4, {
        confidence: 0.88,
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            current_price: 196.4,
            sma_20: 192.0,
            support_level: 186.34,
            resistance_level: 207.2,
          },
        ],
      }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),

      // Action / Review (HKEX) — eligible without sma20 -> falls back to round2(spot * 0.99) = 384.52
      hkActionCard,
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),

      // Action / Review (US) — no price levels -> NOT eligible
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.84 }),

      // Watch Levels (US) — has valid price levels, but Watch bucket MUST NOT be armed
      makeCard("LLY", 1, "BULLISH", 4, {
        confidence: 0.84,
        price_snapshot: [{ ticker: "LLY", price: 820, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "LLY",
            current_price: 820,
            support_level: 780,
            resistance_level: 890,
          },
        ],
      }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.84 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: mixedCards,
      total: mixedCards.length,
      page: 1,
      page_size: 80,
    });

    try {
      renderHomePage(<HomePage />);
      fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
      const briefSection = await screen.findByRole("region", {
        name: /60-second commute brief/i,
      });
      await within(briefSection).findByTestId("commute-row-NVDA");

      const armBtn = within(briefSection).getByTestId(
        "commute-arm-active-alerts-btn",
      );
      expect(armBtn.className).toContain("al-chip-btn");
      expect(armBtn).toHaveTextContent("Arm Action Alerts (2)");
      expect(armBtn).toHaveAttribute("aria-pressed", "false");
      expect(armBtn).toHaveAttribute("data-armed", "false");

      // Click once -> arms NVDA + 0700.HK (6 total rules) with armedSpot in localStorage
      fireEvent.click(armBtn);

      expect(armBtn).toHaveTextContent("Action Alerts Armed (2)");
      expect(armBtn).toHaveAttribute("aria-pressed", "true");
      expect(armBtn).toHaveAttribute("data-armed", "true");
      expect(
        within(briefSection).getByTestId("commute-arm-alerts-status"),
      ).toHaveTextContent(/Armed 2 action tickers/i);

      const stored = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];

      expect(stored).toHaveLength(6);
      expect(stored.some((r) => r.ticker === "MSFT")).toBe(false);
      expect(stored.some((r) => r.ticker === "LLY")).toBe(false);

      expect(stored.find((r) => r.id === "NVDA:entry")).toMatchObject({
        ticker: "NVDA",
        kind: "entry",
        price: 192,
        direction: "below",
        currencyPrefix: "$",
        armedSpot: 196.4,
      });
      expect(stored.find((r) => r.id === "NVDA:stop")).toMatchObject({
        ticker: "NVDA",
        kind: "stop",
        price: 186.34,
        direction: "below",
        currencyPrefix: "$",
        armedSpot: 196.4,
      });
      expect(stored.find((r) => r.id === "NVDA:target")).toMatchObject({
        ticker: "NVDA",
        kind: "target",
        price: 207.2,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 196.4,
      });

      expect(stored.find((r) => r.id === "0700.HK:entry")).toMatchObject({
        ticker: "0700.HK",
        kind: "entry",
        price: 384.52,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 388.4,
      });
      expect(stored.find((r) => r.id === "0700.HK:stop")).toMatchObject({
        ticker: "0700.HK",
        kind: "stop",
        price: 368,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 388.4,
      });
      expect(stored.find((r) => r.id === "0700.HK:target")).toMatchObject({
        ticker: "0700.HK",
        kind: "target",
        price: 439.4,
        direction: "above",
        currencyPrefix: "HK$",
        armedSpot: 388.4,
      });

      // Clearing alerts via store reactively flips the button back to Arm Action Alerts (2)
      act(() => {
        clearAllLevelAlerts();
      });
      expect(armBtn).toHaveTextContent("Arm Action Alerts (2)");
      expect(armBtn).toHaveAttribute("aria-pressed", "false");
    } finally {
      clearAllLevelAlerts();
    }
  });

  it("lazily hydrates lightweight list cards via fetchSignalCard to render Action row levels strip, Arm Action Alerts (2), and Morning Packet (.md) with real HK$ levels", async () => {
    const api = await import("@/lib/api");

    async function readBlobText(blob: Blob): Promise<string> {
      if (typeof blob.text === "function") {
        return blob.text();
      }
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () =>
          reject(reader.error ?? new Error("FileReader failed"));
        reader.readAsText(blob);
      });
    }

    // Simulate real GET /api/v1/signals lightweight list payload: NO price_snapshot / technical_snapshot.
    // 0700.HK has an older high-conviction card (#13) with stale regex claims alongside newer card (#30)
    // to verify coherent snapshot hydration from the newest run without mixing across dates.
    const tencentNewest = makeCard("0700.HK", 1, "BULLISH", 4, {
      id: 30,
      confidence: 0.88,
      created_at: "2026-06-15T10:00:00Z",
      one_line:
        "Tencent evergreen gaming and AI ad load expand operating margin [SOURCE: HKEX].",
      key_catalyst: "HK$100B buyback pace and Video Accounts monetization.",
      price_snapshot: undefined,
      technical_snapshot: undefined,
    });
    const tencentOlder = makeCard("0700.HK", 2, "BULLISH", 5, {
      id: 13,
      confidence: 0.9,
      created_at: "2026-06-10T10:00:00Z",
      numerical_claims: [
        {
          claim: "0700.HK current price HK$388.40 and 50-day SMA HK$374.20",
          verified: true,
          source: "Market",
        },
      ],
      price_snapshot: undefined,
      technical_snapshot: undefined,
    });
    const babaLead = makeCard("9988.HK", 1, "BULLISH", 4, {
      id: 41,
      confidence: 0.86,
      created_at: "2026-06-15T09:30:00Z",
      one_line: "Alibaba Cloud AI demand and buyback yield anchor re-rating.",
      key_catalyst: "Cloud Intelligence margin inflection and Southbound flows.",
      price_snapshot: undefined,
      technical_snapshot: undefined,
    });

    const listCards: SignalCard[] = [
      tencentNewest,
      tencentOlder,
      makeCard("0700.HK", 3, "BULLISH", 4, {
        id: 14,
        confidence: 0.86,
        created_at: "2026-06-10T10:01:00Z",
      }),
      makeCard("0700.HK", 4, "NEUTRAL", 3, {
        id: 15,
        confidence: 0.8,
        created_at: "2026-06-10T10:02:00Z",
      }),
      babaLead,
      makeCard("9988.HK", 2, "BULLISH", 4, {
        id: 42,
        confidence: 0.84,
        created_at: "2026-06-15T09:31:00Z",
      }),
      makeCard("9988.HK", 3, "BULLISH", 3, {
        id: 43,
        confidence: 0.8,
        created_at: "2026-06-15T09:32:00Z",
      }),
      makeCard("9988.HK", 4, "NEUTRAL", 3, {
        id: 44,
        confidence: 0.78,
        created_at: "2026-06-15T09:33:00Z",
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: listCards,
      total: listCards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
      if (id === 30) {
        return {
          ...tencentNewest,
          price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
          technical_snapshot: [
            {
              ticker: "0700.HK",
              current_price: 341.0,
              support_level: 334.4,
              resistance_level: 359.2,
            },
          ],
        };
      }
      if (id === 41) {
        return {
          ...babaLead,
          price_snapshot: [{ ticker: "9988.HK", price: 92.5, currency: "HKD" }],
          technical_snapshot: [
            {
              ticker: "9988.HK",
              current_price: 92.5,
              support_level: 89.72,
              resistance_level: 100.33,
            },
          ],
        };
      }
      return null as unknown as SignalCard;
    });

    let capturedBlob: Blob | null = null;
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-hydrated-morning-packet";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      const { default: HomePage } = await import("@/app/page");
      renderHomePage(<HomePage />);
      fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

      const briefSection = await screen.findByRole("region", {
        name: /60-second commute brief/i,
      });

      // Hydrates newest card (#30 for 0700.HK, #41 for 9988.HK) via fetchSignalCard
      await waitFor(() => {
        expect(api.fetchSignalCard).toHaveBeenCalledWith(30);
        expect(api.fetchSignalCard).toHaveBeenCalledWith(41);
      });

      // 1. Compact 3-second level strips render coherent hydrated HK$ levels + R:R
      const hkLevels = await within(briefSection).findByTestId(
        "commute-row-levels-0700.HK",
      );
      expect(hkLevels).toHaveTextContent("Spot HK$341.00");
      expect(hkLevels).toHaveTextContent("Stop HK$334.40");
      expect(hkLevels).toHaveTextContent("Target HK$359.20");
      expect(hkLevels).toHaveTextContent("R:R 2.8:1");
      expect(hkLevels).not.toHaveTextContent("388.40");

      const babaLevels = await within(briefSection).findByTestId(
        "commute-row-levels-9988.HK",
      );
      expect(babaLevels).toHaveTextContent("Spot HK$92.50");
      expect(babaLevels).toHaveTextContent("Stop HK$89.72");
      expect(babaLevels).toHaveTextContent("Target HK$100.33");
      expect(babaLevels).toHaveTextContent("R:R 2.8:1");

      // 2. Arm Action Alerts (2) appears and arms 6 HK$ rules into localStorage
      const armBtn = await within(briefSection).findByTestId(
        "commute-arm-active-alerts-btn",
      );
      expect(armBtn).toHaveTextContent("Arm Action Alerts (2)");
      fireEvent.click(armBtn);

      expect(armBtn).toHaveTextContent("Action Alerts Armed (2)");
      expect(armBtn).toHaveAttribute("aria-pressed", "true");

      const stored = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(stored).toHaveLength(6);
      expect(stored.find((r) => r.id === "0700.HK:stop")).toMatchObject({
        ticker: "0700.HK",
        kind: "stop",
        price: 334.4,
        currencyPrefix: "HK$",
        armedSpot: 341,
      });
      expect(stored.find((r) => r.id === "0700.HK:target")).toMatchObject({
        ticker: "0700.HK",
        kind: "target",
        price: 359.2,
        currencyPrefix: "HK$",
        armedSpot: 341,
      });
      expect(stored.find((r) => r.id === "9988.HK:stop")).toMatchObject({
        ticker: "9988.HK",
        kind: "stop",
        price: 89.72,
        currencyPrefix: "HK$",
        armedSpot: 92.5,
      });
      expect(stored.find((r) => r.id === "9988.HK:target")).toMatchObject({
        ticker: "9988.HK",
        kind: "target",
        price: 100.33,
        currencyPrefix: "HK$",
        armedSpot: 92.5,
      });

      // 3. Morning Packet (.md) downloads with hydrated HK$ levels (NOT "—")
      fireEvent.click(
        within(briefSection).getByTestId("commute-download-packet-btn"),
      );
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(capturedBlob).toBeInstanceOf(Blob);
      const markdown = await readBlobText(capturedBlob!);
      expect(markdown).toContain("HK$341.00 / HK$334.40 / HK$359.20");
      expect(markdown).toContain("HK$92.50 / HK$89.72 / HK$100.33");
      expect(markdown).not.toMatch(/\| 0700\.HK [^|]*\|[^|]*\|[^|]*\|[^|]*\| — \|/);
      expect(markdown).not.toMatch(/\| 9988\.HK [^|]*\|[^|]*\|[^|]*\|[^|]*\| — \|/);

      // 4. Standalone render without QueryClientProvider also hydrates cleanly without crashing
      cleanup();
      const { CommuteBriefPanel } = await import(
        "@/components/CommuteBriefPanel"
      );
      render(
        <CommuteBriefPanel cards={listCards} activeMarket="hk" />,
      );
      expect(
        await screen.findByTestId("commute-row-levels-0700.HK"),
      ).toHaveTextContent("Spot HK$341.00");
    } finally {
      cleanup();
      act(() => {
        clearAllLevelAlerts();
      });
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("renders Upcoming Event Radar sorted nearest-first with amber highlight on <=14d earnings, trade-plan links, Morning Packet summary, and omits cleanly when empty", async () => {
    const api = await import("@/lib/api");
    const {
      CommuteBriefPanel,
      buildCommuteBriefRows,
      buildMorningPacketMarkdown,
    } = await import("@/components/CommuteBriefPanel");

    const cards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    ];

    const catalystItems: MarketCatalystItem[] = [
      {
        ticker: "0700.HK",
        earnings_date: "2027-03-17",
        days_to_earnings: 86,
        is_earnings_estimate: true,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "clear",
      },
      {
        ticker: "MSFT",
        earnings_date: "2026-12-26",
        days_to_earnings: 5,
        is_earnings_estimate: false,
        eps_estimate_avg: 3.12,
        eps_estimate_low: 3.04,
        eps_estimate_high: 3.21,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "imminent",
      },
      {
        ticker: "NVDA",
        earnings_date: "2027-02-24",
        days_to_earnings: 66,
        is_earnings_estimate: false,
        eps_estimate_avg: 0.89,
        eps_estimate_low: 0.84,
        eps_estimate_high: 0.95,
        revenue_estimate_avg: null,
        ex_dividend_date: "2026-12-23",
        dividend_date: "2027-01-08",
        days_to_dividend: 2,
        event_risk_level: "dividend_soon",
      },
    ];

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-21T00:00:00Z",
      items: catalystItems,
    });

    const view = render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

    const radar = await screen.findByTestId("commute-catalyst-radar");
    expect(within(radar).getByText("Upcoming Catalysts")).toBeInTheDocument();

    // Sorted nearest-first across US + HKEX: NVDA (2d div), MSFT (5d earnings), 0700.HK (86d earnings)
    const links = within(radar).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("data-testid"))).toEqual([
      "commute-catalyst-chip-NVDA",
      "commute-catalyst-chip-MSFT",
      "commute-catalyst-chip-0700.HK",
    ]);

    const nvdaChip = within(radar).getByTestId("commute-catalyst-chip-NVDA");
    expect(nvdaChip).toHaveTextContent("NVDA Div Dec 23 · 2d");
    expect(nvdaChip).toHaveAttribute("data-catalyst-kind", "dividend");
    expect(nvdaChip).toHaveAttribute("data-catalyst-tone", "dividend_soon");
    expect(nvdaChip).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );

    const msftChip = within(radar).getByTestId("commute-catalyst-chip-MSFT");
    expect(msftChip).toHaveTextContent("MSFT Earnings Dec 26 · 5d");
    expect(msftChip).toHaveAttribute("data-catalyst-kind", "earnings");
    expect(msftChip).toHaveAttribute("data-catalyst-tone", "imminent");
    expect(msftChip.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(msftChip.style.color).toBe("var(--al-amber-fg)");
    expect(msftChip).toHaveAttribute(
      "href",
      "/tickers?ticker=MSFT#trade-discipline-planner",
    );
    expect(msftChip.getAttribute("title")).toContain("Est. EPS 3.12");

    const hkChip = within(radar).getByTestId("commute-catalyst-chip-0700.HK");
    expect(hkChip).toHaveTextContent("0700.HK Earnings Mar 17 · 86d");
    expect(hkChip).toHaveAttribute("data-catalyst-kind", "earnings");
    expect(hkChip).toHaveAttribute("data-catalyst-tone", "neutral");
    expect(hkChip).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK#trade-discipline-planner",
    );

    // Switching scope to US Only filters out 0700.HK cleanly without re-fetching cached tickers
    const callCountBeforeScopeSwitch = vi.mocked(api.fetchMarketCatalysts).mock
      .calls.length;
    fireEvent.click(screen.getByTestId("commute-scope-active"));
    expect(
      within(radar).queryByTestId("commute-catalyst-chip-0700.HK"),
    ).not.toBeInTheDocument();
    expect(
      within(radar).getByTestId("commute-catalyst-chip-NVDA"),
    ).toBeInTheDocument();
    expect(
      within(radar).getByTestId("commute-catalyst-chip-MSFT"),
    ).toBeInTheDocument();
    expect(vi.mocked(api.fetchMarketCatalysts).mock.calls.length).toBe(
      callCountBeforeScopeSwitch,
    );

    // Morning Packet includes optional Upcoming Catalysts 1-line summary and stays backwards-compatible when omitted
    const briefRows = buildCommuteBriefRows(cards, "us");
    const packetWithCatalysts = buildMorningPacketMarkdown(
      briefRows,
      null,
      "combined",
      new Date("2026-12-21T00:00:00Z"),
      "us",
      catalystItems,
    );
    expect(packetWithCatalysts).toContain(
      "**Upcoming Catalysts:** NVDA Div Dec 23 (2d) · MSFT Earnings Dec 26 (5d) · 0700.HK Earnings Mar 17 (86d)",
    );

    const packetWithoutCatalysts = buildMorningPacketMarkdown(
      briefRows,
      null,
      "combined",
      new Date("2026-12-21T00:00:00Z"),
      "us",
    );
    expect(packetWithoutCatalysts).not.toContain("**Upcoming Catalysts:**");

    // Empty response omits commute-catalyst-radar cleanly
    view.unmount();
    clearCommuteCatalystCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-21T00:00:00Z",
      items: [],
    });

    render(<CommuteBriefPanel cards={cards} activeMarket="us" />);
    await waitFor(() => {
      expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(
        callCountBeforeScopeSwitch + 1,
      );
    });
    expect(
      screen.queryByTestId("commute-catalyst-radar"),
    ).not.toBeInTheDocument();
  });

  it("picks upcoming dividend_date (Dec 23) over past ex_dividend_date (Dec 2) for NVDA and toggles Active Plans journal pill reactively", async () => {
    const api = await import("@/lib/api");
    const { CommuteBriefPanel } = await import("@/components/CommuteBriefPanel");

    const refNow = new Date("2026-12-20T12:00:00Z");
    const nvdaPastExDiv: MarketCatalystItem = {
      ticker: "NVDA",
      earnings_date: "2027-02-24",
      days_to_earnings: 66,
      is_earnings_estimate: false,
      eps_estimate_avg: 0.89,
      eps_estimate_low: 0.84,
      eps_estimate_high: 0.95,
      revenue_estimate_avg: null,
      ex_dividend_date: "2026-12-02",
      dividend_date: "2026-12-23",
      days_to_dividend: 3,
      event_risk_level: "dividend_soon",
    };

    // Pure helper unit assertions across upcoming/past date pairs
    expect(resolveUpcomingDividendDate(nvdaPastExDiv, refNow)).toEqual({
      label: "Div",
      date: "2026-12-23",
    });
    expect(
      resolveUpcomingDividendDate(
        {
          ...nvdaPastExDiv,
          ex_dividend_date: "2026-12-22",
          dividend_date: "2027-01-08",
          days_to_dividend: 2,
        },
        refNow,
      ),
    ).toEqual({
      label: "Ex-Div",
      date: "2026-12-22",
    });
    expect(
      resolveUpcomingDividendDate(
        {
          ...nvdaPastExDiv,
          ex_dividend_date: "2026-12-24",
          dividend_date: null,
          days_to_dividend: 4,
        },
        refNow,
      ),
    ).toEqual({
      label: "Ex-Div",
      date: "2026-12-24",
    });
    expect(
      resolveUpcomingDividendDate(
        {
          ...nvdaPastExDiv,
          ex_dividend_date: "2026-12-02",
          dividend_date: "2026-12-10",
          days_to_dividend: null,
        },
        refNow,
      ),
    ).toBeNull();

    const cards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
    ];

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [nvdaPastExDiv],
    });

    render(<CommuteBriefPanel cards={cards} activeMarket="us" now={refNow} />);

    // 1. NVDA catalyst chip renders upcoming Dec 23 (NEVER past Dec 2!)
    const radar = await screen.findByTestId("commute-catalyst-radar");
    const nvdaChip = within(radar).getByTestId("commute-catalyst-chip-NVDA");
    expect(nvdaChip).toHaveTextContent("NVDA Div Dec 23 · 3d");
    expect(nvdaChip).not.toHaveTextContent("Dec 2 ·");
    expect(nvdaChip.getAttribute("title")).toContain("dividend on 2026-12-23");
    expect(nvdaChip.getAttribute("title")).not.toContain("2026-12-02");

    // 2. Active Trade Journal pill omitted when 0 active plans (including when only closed plans exist)
    expect(
      screen.queryByTestId("commute-active-journal-link"),
    ).not.toBeInTheDocument();

    act(() => {
      addTradeJournalEntry({
        id: "closed-plan-1",
        ticker: "MSFT",
        currencyPrefix: "$",
        stance: "BULLISH",
        entryPrice: 410,
        stopPrice: 395,
        targetPrice: 440,
        plannedRr: 2,
        shares: 10,
        notional: 4100,
        riskAmount: 150,
        riskPct: 0.6,
        status: "hit_target",
      });
    });
    expect(
      screen.queryByTestId("commute-active-journal-link"),
    ).not.toBeInTheDocument();

    // Adding an active ("planned") plan surfaces Active Plans (1) -> /profile#trade-journal
    act(() => {
      addTradeJournalEntry({
        id: "active-plan-1",
        ticker: "NVDA",
        currencyPrefix: "$",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 220,
        plannedRr: 2,
        shares: 25,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1,
        status: "planned",
      });
    });

    const journalLink = screen.getByTestId("commute-active-journal-link");
    expect(journalLink).toHaveAttribute("href", "/profile#trade-journal");
    expect(journalLink).toHaveTextContent("Active Plans (1) →");

    // Adding an "open" plan increments live to Active Plans (2)
    act(() => {
      addTradeJournalEntry({
        id: "active-plan-2",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        stance: "BULLISH",
        entryPrice: 520,
        stopPrice: 495,
        targetPrice: 570,
        plannedRr: 2,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 52000,
        riskAmount: 2500,
        riskPct: 1,
        status: "open",
      });
    });
    expect(
      screen.getByTestId("commute-active-journal-link"),
    ).toHaveTextContent("Active Plans (2) →");

    // Clearing the journal hides the pill cleanly again
    act(() => {
      clearTradeJournal();
    });
    expect(
      screen.queryByTestId("commute-active-journal-link"),
    ).not.toBeInTheDocument();
  });

  it("renders Overnight Cross-Market Regime Tape with regime badge, directional chips, VIX thresholds, tooltips, 5-minute cache, Morning Packet (.md) line, and omits cleanly when unavailable", async () => {
    const api = await import("@/lib/api");
    const {
      CommuteBriefPanel,
      buildCommuteBriefRows,
      buildMorningPacketMarkdown,
      computeMarketSessions,
    } = await import("@/components/CommuteBriefPanel");

    async function readBlobText(blob: Blob): Promise<string> {
      if (typeof blob.text === "function") {
        return blob.text();
      }
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () =>
          reject(reader.error ?? new Error("FileReader failed"));
        reader.readAsText(blob);
      });
    }

    const cards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    ];

    const riskOnRegime: MarketRegimeResponse = {
      as_of: "2026-12-21T00:00:00Z",
      regime: "risk_on",
      regime_label: "Risk-On",
      regime_note: "Broad US & HKEX index strength with calm volatility.",
      vix_level: 17.4,
      indices: [
        {
          symbol: "^GSPC",
          label: "S&P 500",
          market: "us",
          last: 7301.33,
          change_1d_pct: 1.46,
          change_5d_pct: 3.33,
        },
        {
          symbol: "^NDX",
          label: "Nasdaq 100",
          market: "us",
          last: 21450.2,
          change_1d_pct: 1.53,
          change_5d_pct: 4.12,
        },
        {
          symbol: "^HSI",
          label: "Hang Seng",
          market: "hk",
          last: 23100.5,
          change_1d_pct: 0.61,
          change_5d_pct: 1.85,
        },
        {
          symbol: "^VIX",
          label: "VIX",
          market: "vol",
          last: 17.4,
          change_1d_pct: -4.2,
          change_5d_pct: -8.15,
        },
      ],
    };

    vi.mocked(api.fetchMarketRegime).mockResolvedValue(riskOnRegime);

    let capturedBlob: Blob | null = null;
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-regime-packet";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      const view = render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

      const tape = await screen.findByTestId("commute-regime-tape");
      const badge = within(tape).getByTestId("commute-regime-badge");
      expect(badge).toHaveTextContent("Risk-On");
      expect(badge).toHaveAttribute("data-variant", "green");
      expect(badge).toHaveAttribute("data-regime", "risk_on");

      const spxChip = within(tape).getByTestId("commute-regime-chip-^GSPC");
      expect(spxChip).toHaveTextContent("S&P 500 +1.46%");
      expect(spxChip).toHaveAttribute("data-regime-tone", "green");
      expect(spxChip).toHaveAttribute(
        "title",
        "S&P 500 7,301.33 · 1D +1.46% · 5D +3.33%",
      );

      const ndxChip = within(tape).getByTestId("commute-regime-chip-^NDX");
      expect(ndxChip).toHaveTextContent("Nasdaq 100 +1.53%");
      expect(ndxChip).toHaveAttribute("data-regime-tone", "green");
      expect(ndxChip).toHaveAttribute(
        "title",
        "Nasdaq 100 21,450.20 · 1D +1.53% · 5D +4.12%",
      );

      const hsiChip = within(tape).getByTestId("commute-regime-chip-^HSI");
      expect(hsiChip).toHaveTextContent("Hang Seng +0.61%");
      expect(hsiChip).toHaveAttribute("data-regime-tone", "green");
      expect(hsiChip).toHaveAttribute(
        "title",
        "Hang Seng 23,100.50 · 1D +0.61% · 5D +1.85%",
      );

      const vixChip = within(tape).getByTestId("commute-regime-chip-^VIX");
      expect(vixChip).toHaveTextContent("VIX 17.4");
      expect(vixChip).toHaveAttribute("data-regime-tone", "muted");
      expect(vixChip).toHaveAttribute(
        "title",
        "VIX 17.4 · 1D -4.20% · 5D -8.15%",
      );

      // Clickable Regime-to-Sectors Bridge links straight to /sectors
      const sectorsLink = within(tape).getByTestId(
        "commute-regime-sectors-link",
      );
      expect(sectorsLink).toHaveAttribute("href", "/sectors");
      expect(sectorsLink).toHaveAttribute(
        "title",
        "Open Sector Rotation Leaderboard",
      );
      expect(sectorsLink).toHaveTextContent("Sectors →");

      // Morning Packet (.md) download from UI includes Overnight Macro Regime line
      fireEvent.click(screen.getByTestId("commute-download-packet-btn"));
      expect(capturedBlob).toBeInstanceOf(Blob);
      const downloadedMd = await readBlobText(capturedBlob!);
      expect(downloadedMd).toContain(
        "**Overnight Macro Regime:** Risk-On (S&P 500 +1.46% · Nasdaq 100 +1.53% · Hang Seng +0.61% · VIX 17.4)",
      );

      // Pure helper places Overnight Macro Regime right under HKT session header & stays backwards-compatible when omitted
      const fixedDate = new Date("2026-12-21T02:15:00Z");
      const briefRows = buildCommuteBriefRows(cards, "us");
      const packetWithRegime = buildMorningPacketMarkdown(
        briefRows,
        computeMarketSessions(fixedDate),
        "combined",
        fixedDate,
        "us",
        undefined,
        riskOnRegime,
      );
      const packetLines = packetWithRegime.split("\n");
      const sessionLineIdx = packetLines.findIndex((line) =>
        line.startsWith("**Sessions:**"),
      );
      expect(sessionLineIdx).toBeGreaterThan(-1);
      expect(packetLines[sessionLineIdx + 1]).toBe(
        "**Overnight Macro Regime:** Risk-On (S&P 500 +1.46% · Nasdaq 100 +1.53% · Hang Seng +0.61% · VIX 17.4)",
      );

      const packetWithoutRegime = buildMorningPacketMarkdown(
        briefRows,
        computeMarketSessions(fixedDate),
        "combined",
        fixedDate,
        "us",
      );
      expect(packetWithoutRegime).not.toContain("**Overnight Macro Regime:**");

      // 5-minute module cache avoids re-fetching on remount
      const callsBeforeRemount = vi.mocked(api.fetchMarketRegime).mock.calls
        .length;
      view.unmount();
      const cachedView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" />,
      );
      expect(screen.getByTestId("commute-regime-tape")).toBeInTheDocument();
      expect(vi.mocked(api.fetchMarketRegime).mock.calls.length).toBe(
        callsBeforeRemount,
      );
      cachedView.unmount();

      // Cautious regime + VIX >= 20 turns amber; Risk-Off + negative index + VIX >= 25 turns crimson
      clearCommuteRegimeCache();
      vi.mocked(api.fetchMarketRegime).mockResolvedValue({
        as_of: "2026-12-21T00:00:00Z",
        regime: "cautious",
        regime_label: "Cautious",
        regime_note: "Elevated implied volatility.",
        vix_level: 22.3,
        indices: [
          {
            symbol: "^GSPC",
            label: "S&P 500",
            market: "us",
            last: 7180.0,
            change_1d_pct: -0.45,
            change_5d_pct: -1.1,
          },
          {
            symbol: "^VIX",
            label: "VIX",
            market: "vol",
            last: 22.3,
            change_1d_pct: 6.1,
            change_5d_pct: 14.5,
          },
        ],
      });
      const cautiousView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" />,
      );
      const cautiousTape = await screen.findByTestId("commute-regime-tape");
      expect(
        within(cautiousTape).getByTestId("commute-regime-badge"),
      ).toHaveAttribute("data-variant", "amber");
      expect(
        within(cautiousTape).getByTestId("commute-regime-chip-^GSPC"),
      ).toHaveTextContent("S&P 500 -0.45%");
      expect(
        within(cautiousTape).getByTestId("commute-regime-chip-^GSPC"),
      ).toHaveAttribute("data-regime-tone", "red");
      expect(
        within(cautiousTape).getByTestId("commute-regime-chip-^VIX"),
      ).toHaveAttribute("data-regime-tone", "amber");
      cautiousView.unmount();

      clearCommuteRegimeCache();
      vi.mocked(api.fetchMarketRegime).mockResolvedValue({
        as_of: "2026-12-21T00:00:00Z",
        regime: "risk_off",
        regime_label: "Risk-Off",
        regime_note: "Volatility spike across US equities.",
        vix_level: 27.8,
        indices: [
          {
            symbol: "^VIX",
            label: "VIX",
            market: "vol",
            last: 27.8,
            change_1d_pct: 15.2,
            change_5d_pct: 28.4,
          },
        ],
      });
      const riskOffView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" />,
      );
      const riskOffTape = await screen.findByTestId("commute-regime-tape");
      expect(
        within(riskOffTape).getByTestId("commute-regime-badge"),
      ).toHaveAttribute("data-variant", "red");
      expect(
        within(riskOffTape).getByTestId("commute-regime-chip-^VIX"),
      ).toHaveAttribute("data-regime-tone", "red");
      riskOffView.unmount();

      // Unavailable / empty indices or API failure omit commute-regime-tape cleanly
      clearCommuteRegimeCache();
      const callsBeforeEmpty = vi.mocked(api.fetchMarketRegime).mock.calls
        .length;
      vi.mocked(api.fetchMarketRegime).mockResolvedValue({
        as_of: "2026-12-21T00:00:00Z",
        regime: "neutral",
        regime_label: "Neutral",
        regime_note: "",
        vix_level: null,
        indices: [
          {
            symbol: "^GSPC",
            label: "S&P 500",
            market: "us",
            last: null,
            change_1d_pct: null,
            change_5d_pct: null,
          },
        ],
      });
      const emptyView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" />,
      );
      await waitFor(() => {
        expect(api.fetchMarketRegime).toHaveBeenCalledTimes(
          callsBeforeEmpty + 1,
        );
      });
      expect(
        screen.queryByTestId("commute-regime-tape"),
      ).not.toBeInTheDocument();
      emptyView.unmount();

      clearCommuteRegimeCache();
      vi.mocked(api.fetchMarketRegime).mockRejectedValue(
        new Error("Regime service offline"),
      );
      render(<CommuteBriefPanel cards={cards} activeMarket="us" />);
      await waitFor(() => {
        expect(api.fetchMarketRegime).toHaveBeenCalledTimes(
          callsBeforeEmpty + 2,
        );
      });
      expect(
        screen.queryByTestId("commute-regime-tape"),
      ).not.toBeInTheDocument();
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("launches 1-click Start 60s Blitz starting on the first unreviewed actionable setup, updates dynamically across US + HKEX vs US Only scopes, flips to Blitz Complete (N/N) · Replay once done, falls back to Watch rows, and omits cleanly when unavailable", async () => {
    const api = await import("@/lib/api");
    const { CommuteBriefPanel } = await import(
      "@/components/CommuteBriefPanel"
    );

    const cards: SignalCard[] = [
      // Action / Review (US): NVDA (2B/1H/1S, 84% evidence)
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
      makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),
      // Action / Review (HKEX): 0700.HK (3B/1H/0S, 87% evidence)
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),
      // Watch Levels (US): LLY (split 2B/2S)
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 2, "BULLISH", 3, { confidence: 0.82 }),
      makeCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 4, "BEARISH", 3, { confidence: 0.82 }),
      // Safe to Ignore (US): AAPL (all neutral)
      makeCard("AAPL", 1, "NEUTRAL", 2, { confidence: 0.8 }),
      makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchSignalCard).mockResolvedValue(undefined as never);

    const { default: HomePage } = await import("@/app/page");
    const homeView = renderHomePage(<HomePage />);
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

    const briefSection = await screen.findByRole("region", {
      name: /60-second commute brief/i,
    });
    await within(briefSection).findByTestId("commute-row-NVDA");

    // 1. Shows Start 60s Blitz (2 left) for the 2 actionable setups (NVDA, 0700.HK)
    const blitzBtn = within(briefSection).getByTestId(
      "commute-start-blitz-btn",
    );
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (2 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-mode", "start");

    // Switching scope to US Only dynamically updates Blitz count & queue (2 left -> 1 left)
    const scopeToggle = within(briefSection).getByTestId("commute-scope-toggle");
    const activeScopeBtn = within(scopeToggle).getByTestId("commute-scope-active");
    const combinedScopeBtn = within(scopeToggle).getByTestId(
      "commute-scope-combined",
    );
    fireEvent.click(activeScopeBtn);
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (1 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-mode", "start");
    fireEvent.click(combinedScopeBtn);
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (2 left)");

    // Clicking opens InstantThesisPulseModal on first unreviewed actionable ticker (NVDA) with 2-stock action queue
    fireEvent.click(blitzBtn);
    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-stepper")).toHaveTextContent(
      "1 / 2",
    );

    // Tap R -> marks NVDA reviewed and advances to 0700.HK; closing shows Start 60s Blitz (1 left)
    fireEvent.keyDown(document, { key: "r" });
    expect(
      within(drawer).getByRole("heading", { name: "0700.HK" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (1 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-mode", "start");

    // Switching to US Only now sees NVDA already reviewed -> calm Blitz Complete (1/1) · Replay!
    fireEvent.click(activeScopeBtn);
    expect(blitzBtn).toHaveTextContent("✓ Blitz Complete (1/1) · Replay");
    expect(blitzBtn).toHaveAttribute("data-blitz-mode", "complete");

    // Switching back to US + HKEX restores Start 60s Blitz (1 left) for remaining 0700.HK
    fireEvent.click(combinedScopeBtn);
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (1 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-mode", "start");

    // Clicking again starts directly on the first unreviewed actionable ticker (0700.HK) with full 2-stock queue
    fireEvent.click(blitzBtn);
    const resumedDrawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(resumedDrawer).getByRole("heading", { name: "0700.HK" }),
    ).toBeInTheDocument();
    expect(
      within(resumedDrawer).getByTestId("instant-brief-stepper"),
    ).toHaveTextContent("1 / 2");

    // Mark 0700.HK reviewed -> both actionable setups reviewed today -> ✓ Blitz Complete (2/2) · Replay
    fireEvent.keyDown(document, { key: "r" });
    fireEvent.keyDown(document, { key: "Escape" });

    expect(blitzBtn).toHaveTextContent("✓ Blitz Complete (2/2) · Replay");
    expect(blitzBtn).toHaveAttribute("data-blitz-mode", "complete");

    // Clicking ✓ Blitz Complete (2/2) · Replay reopens the full 2-stock action queue from NVDA
    fireEvent.click(blitzBtn);
    const replayDrawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(replayDrawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      within(replayDrawer).getByTestId("instant-brief-stepper"),
    ).toHaveTextContent("1 / 2");
    fireEvent.keyDown(document, { key: "Escape" });
    homeView.unmount();

    // 2. Fallback to Watch rows when 0 Action rows exist (unreviewed first, then remaining)
    const watchOnlyCards: SignalCard[] = [
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.84 }),
      makeCard("AMD", 1, "BULLISH", 3, { confidence: 0.68 }),
      makeCard("AMD", 2, "BULLISH", 3, { confidence: 0.68 }),
    ];
    const onQuickBriefMock = vi.fn();
    const watchView = render(
      <CommuteBriefPanel
        cards={watchOnlyCards}
        activeMarket="us"
        reviewedTickers={new Set(["LLY"])}
        onQuickBrief={onQuickBriefMock}
      />,
    );
    const watchBlitzBtn = screen.getByTestId("commute-start-blitz-btn");
    expect(watchBlitzBtn).toHaveTextContent("Start 60s Blitz (1 left)");
    fireEvent.click(watchBlitzBtn);
    expect(onQuickBriefMock).toHaveBeenCalledWith("AMD", ["AMD", "LLY"]);
    watchView.unmount();

    // 3. Omitted cleanly when onQuickBrief is absent OR 0 rows exist in scope
    const noHandlerView = render(
      <CommuteBriefPanel cards={cards} activeMarket="us" />,
    );
    expect(
      screen.queryByTestId("commute-start-blitz-btn"),
    ).not.toBeInTheDocument();
    noHandlerView.unmount();

    render(
      <CommuteBriefPanel
        cards={[]}
        activeMarket="us"
        onQuickBrief={onQuickBriefMock}
      />,
    );
    expect(
      screen.queryByTestId("commute-start-blitz-btn"),
    ).not.toBeInTheDocument();
  });

  it("adapts Start 60s Blitz queue, scope badge, data-blitz-scope, and tooltip to active triage filter (Watch Levels / Safe to Ignore) and market scope (US Only / HKEX Only / US + HKEX)", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketCatalysts).mockReset();
    vi.mocked(api.fetchMarketRegime).mockReset();
    vi.mocked(api.fetchSignalCard).mockReset();

    const { CommuteBriefPanel } = await import(
      "@/components/CommuteBriefPanel"
    );

    const cards: SignalCard[] = [
      // Action / Review (US): NVDA
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      // Action / Review (HKEX): 0700.HK
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      // Watch Levels (US): LLY (84% split) & AMD (68% <75% evidence)
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.84 }),
      makeCard("AMD", 1, "BULLISH", 3, { confidence: 0.68 }),
      makeCard("AMD", 2, "BULLISH", 3, { confidence: 0.68 }),
      // Watch Levels (HKEX): 9988.HK (80% split)
      makeCard("9988.HK", 1, "BULLISH", 3, { confidence: 0.8 }),
      makeCard("9988.HK", 2, "BEARISH", 3, { confidence: 0.8 }),
      // Safe to Ignore (US only): AAPL
      makeCard("AAPL", 1, "NEUTRAL", 2, { confidence: 0.8 }),
      makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
    ];

    const onQuickBrief = vi.fn();
    const usView = render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        onQuickBrief={onQuickBrief}
      />,
    );

    const blitzBtn = screen.getByTestId("commute-start-blitz-btn");
    const scopeToggle = screen.getByTestId("commute-scope-toggle");
    const activeScopeBtn = within(scopeToggle).getByTestId(
      "commute-scope-active",
    );
    const combinedScopeBtn = within(scopeToggle).getByTestId(
      "commute-scope-combined",
    );
    const triageGroup = screen.getByRole("group", {
      name: /action triage buckets/i,
    });

    // 1. Default All + US + HKEX prefers Action / Review queue across both markets
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (2 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-scope", "combined");
    expect(blitzBtn).toHaveAttribute("data-blitz-bucket", "action");
    expect(blitzBtn.getAttribute("title")).toContain(
      "Blitz queue: NVDA, 0700.HK",
    );
    expect(
      within(blitzBtn).queryByTestId("commute-blitz-scope-badge"),
    ).not.toBeInTheDocument();

    // 2. Switching to US Only updates data-blitz-scope, subtle US scope badge, and queue tooltip
    fireEvent.click(activeScopeBtn);
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (1 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-scope", "active");
    expect(blitzBtn).toHaveAttribute("data-blitz-bucket", "action");
    expect(
      within(blitzBtn).getByTestId("commute-blitz-scope-badge"),
    ).toHaveTextContent("US");
    expect(blitzBtn.getAttribute("title")).toContain("Blitz queue: NVDA");
    expect(blitzBtn.getAttribute("title")).not.toContain("0700.HK");

    fireEvent.click(blitzBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("NVDA", ["NVDA"]);

    // 3. Switch back to US + HKEX and filter to Watch Levels -> Blitz queue respects visible Watch rows
    fireEvent.click(combinedScopeBtn);
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Watch Levels 3/i }),
    );
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (3 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-scope", "combined");
    expect(blitzBtn).toHaveAttribute("data-blitz-bucket", "watch");
    expect(blitzBtn.getAttribute("title")).toContain(
      "Blitz queue: LLY, AMD, 9988.HK",
    );

    fireEvent.click(blitzBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("LLY", [
      "LLY",
      "AMD",
      "9988.HK",
    ]);

    // 4. Keep Watch Levels active and switch to US Only -> narrows Blitz queue strictly to US Watch rows
    fireEvent.click(activeScopeBtn);
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (2 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-scope", "active");
    expect(blitzBtn).toHaveAttribute("data-blitz-bucket", "watch");
    expect(
      within(blitzBtn).getByTestId("commute-blitz-scope-badge"),
    ).toHaveTextContent("US");
    expect(blitzBtn.getAttribute("title")).toContain("Blitz queue: LLY, AMD");

    fireEvent.click(blitzBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("LLY", ["LLY", "AMD"]);

    // 5. Filter to Safe to Ignore while on US Only -> Blitz queues AAPL cleanly
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Safe to Ignore 1/i }),
    );
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (1 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-bucket", "ignore");
    expect(blitzBtn.getAttribute("title")).toContain("Blitz queue: AAPL");

    fireEvent.click(blitzBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("AAPL", ["AAPL"]);
    usView.unmount();

    // 6. HKEX active market scope shows HKEX badge, scopes Watch Levels to 9988.HK, and omits Blitz on empty Safe to Ignore tab
    onQuickBrief.mockClear();
    render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="hk"
        onQuickBrief={onQuickBrief}
      />,
    );
    fireEvent.click(screen.getByTestId("commute-scope-active"));
    const hkBlitzBtn = screen.getByTestId("commute-start-blitz-btn");
    expect(hkBlitzBtn).toHaveTextContent("Start 60s Blitz (1 left)");
    expect(hkBlitzBtn).toHaveAttribute("data-blitz-scope", "active");
    expect(
      within(hkBlitzBtn).getByTestId("commute-blitz-scope-badge"),
    ).toHaveTextContent("HKEX");
    expect(hkBlitzBtn.getAttribute("title")).toContain("Blitz queue: 0700.HK");

    const hkTriageGroup = screen.getByRole("group", {
      name: /action triage buckets/i,
    });
    fireEvent.click(
      within(hkTriageGroup).getByRole("button", { name: /Watch Levels 1/i }),
    );
    expect(hkBlitzBtn).toHaveAttribute("data-blitz-bucket", "watch");
    expect(hkBlitzBtn.getAttribute("title")).toContain("Blitz queue: 9988.HK");
    fireEvent.click(hkBlitzBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("9988.HK", ["9988.HK"]);

    // Empty Safe to Ignore tab (0 HKEX neutral rows) cleanly omits the Blitz button
    fireEvent.click(
      within(hkTriageGroup).getByRole("button", { name: /Safe to Ignore 0/i }),
    );
    expect(
      screen.queryByTestId("commute-start-blitz-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders Print-Only Institutional Morning Sheet Masthead as a <section> with scope/triage/regime telemetry, al-print-block rows, and Print Sheet button calling window.print()", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketCatalysts).mockReset();
    vi.mocked(api.fetchSignalCard).mockReset();

    const { CommuteBriefPanel } = await import(
      "@/components/CommuteBriefPanel"
    );

    const cards: SignalCard[] = [
      // Action / Review (US): NVDA
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      // Action / Review (HKEX): 0700.HK
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      // Watch Levels (US): LLY (split)
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.84 }),
      // Safe to Ignore (US): AAPL (neutral)
      makeCard("AAPL", 1, "NEUTRAL", 2, { confidence: 0.8 }),
      makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
    ];

    const regimePayload: MarketRegimeResponse = {
      as_of: "2026-12-21T02:15:00Z",
      regime: "risk_on",
      regime_label: "Risk-On",
      regime_note: "Broad US & HKEX index strength with calm volatility.",
      vix_level: 17.4,
      indices: [
        {
          symbol: "^GSPC",
          label: "S&P 500",
          market: "us",
          last: 7301.33,
          change_1d_pct: 1.46,
          change_5d_pct: 3.33,
        },
        {
          symbol: "^HSI",
          label: "Hang Seng",
          market: "hk",
          last: 23100.5,
          change_1d_pct: 0.61,
          change_5d_pct: 1.85,
        },
      ],
    };
    vi.mocked(api.fetchMarketRegime).mockResolvedValue(regimePayload);

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const fixedNow = new Date("2026-12-21T02:15:00Z"); // 2026-12-21 10:15 HKT

    try {
      const usView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" now={fixedNow} />,
      );

      // Print-only masthead renders as a <section> (never <header>) with hidden print:block
      const masthead = screen.getByTestId("commute-print-masthead");
      expect(masthead.tagName).toBe("SECTION");
      expect(masthead).toHaveClass("hidden", "print:block", "al-print-block");
      expect(masthead).toHaveTextContent(
        "MarketPulse · 60-Second Commute Action Sheet",
      );
      expect(masthead).toHaveTextContent("2026-12-21 · 10:15 HKT");
      expect(masthead).toHaveTextContent("US + HKEX Combined");
      expect(masthead).toHaveTextContent("2 Action · 1 Watch · 1 Ignore");

      // Live Macro Regime label & note hydrate cleanly into print masthead
      await waitFor(() => {
        expect(masthead).toHaveTextContent("Macro Regime: Risk-On");
      });
      expect(masthead).toHaveTextContent(
        "Broad US & HKEX index strength with calm volatility.",
      );

      // Switching scope updates masthead scope label & triage counts
      fireEvent.click(screen.getByTestId("commute-scope-active"));
      expect(masthead).toHaveTextContent("US Equities");
      expect(masthead).toHaveTextContent("1 Action · 1 Watch · 1 Ignore");

      // Main triage rows include al-print-block for clean PDF pagination
      expect(screen.getByTestId("commute-row-NVDA")).toHaveClass(
        "al-print-block",
      );
      expect(screen.getByTestId("commute-row-LLY")).toHaveClass(
        "al-print-block",
      );

      // Print Sheet button sits cleanly in toolbar with print:hidden and calls window.print()
      const printBtn = screen.getByTestId("commute-print-sheet-btn");
      expect(printBtn).toHaveClass("al-chip-btn", "print:hidden");
      expect(printBtn).toHaveTextContent("Print Sheet");
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      usView.unmount();

      // Hong Kong (HKEX) active scope renders Hong Kong (HKEX) and HK-scoped counts
      render(
        <CommuteBriefPanel cards={cards} activeMarket="hk" now={fixedNow} />,
      );
      fireEvent.click(screen.getByTestId("commute-scope-active"));
      const hkMasthead = screen.getByTestId("commute-print-masthead");
      expect(hkMasthead.tagName).toBe("SECTION");
      expect(hkMasthead).toHaveTextContent("Hong Kong (HKEX)");
      expect(hkMasthead).toHaveTextContent("1 Action · 0 Watch · 0 Ignore");
    } finally {
      printSpy.mockRestore();
    }
  });

  it("renders live overnight 1D % move pills and ±3% Gap alerts across US + HKEX combined scope with strict emerald/crimson polarity and 2-minute per-market cache reuse", async () => {
    const api = await import("@/lib/api");
    const { CommuteBriefPanel } = await import(
      "@/components/CommuteBriefPanel"
    );

    const cards: SignalCard[] = [
      // NVDA (US, Action): +4.2% -> emerald Gap +4.2%
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      // MSFT (US, Action): +1.8% -> calm emerald +1.8%
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.82 }),
      // LLY (US, Watch): -1.4% -> calm crimson -1.4%
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.84 }),
      // AAPL (US, Ignore): -0.02% -> neutral muted 0.0%
      makeCard("AAPL", 1, "NEUTRAL", 2, { confidence: 0.8 }),
      makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
      // 0700.HK (HKEX, Action): -3.6% -> crimson Gap -3.6%
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      // 9988.HK (HKEX, Watch): +1.2% -> calm emerald +1.2%
      makeCard("9988.HK", 1, "BULLISH", 3, { confidence: 0.8 }),
      makeCard("9988.HK", 2, "BEARISH", 3, { confidence: 0.8 }),
    ];

    const usQuotes: MarketQuotesResponse = {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766270000,
      count: 4,
      rows: [
        {
          ticker: "nvda",
          sectors: ["ai"],
          price: 196.4,
          change_1d_pct: 4.2,
          change_1w_pct: 6.1,
          volume: 48_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["ai"],
          price: 428.1,
          change_1d_pct: 1.8,
          change_1w_pct: 2.5,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["pharma"],
          price: 812.5,
          change_1d_pct: -1.4,
          change_1w_pct: -0.8,
          volume: 3_100_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["tech"],
          price: 224.0,
          change_1d_pct: -0.02,
          change_1w_pct: 0.2,
          volume: 35_000_000,
          error: null,
        },
      ],
    };

    const hkQuotes: MarketQuotesResponse = {
      market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
      scanned_at: 1766270000,
      count: 2,
      rows: [
        {
          ticker: "0700.hk",
          sectors: ["internet"],
          price: 388.4,
          change_1d_pct: -3.6,
          change_1w_pct: -2.1,
          volume: 22_000_000,
          error: null,
        },
        {
          ticker: "9988.HK",
          sectors: ["internet"],
          price: 92.5,
          change_1d_pct: 1.2,
          change_1w_pct: 3.4,
          volume: 41_000_000,
          error: null,
        },
      ],
    };

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
      market === "hk" ? hkQuotes : usQuotes,
    );

    let nowMs = 1_766_270_000_000;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => nowMs);

    try {
      const view = render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

      // Combined US + HKEX mode hydrates both markets
      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
      });
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(2);

      // Large positive overnight gap (+4.2% -> Gap +4.2%, emerald bg/fg, font-semibold)
      const nvdaPill = await screen.findByTestId("commute-move-1d-NVDA");
      expect(nvdaPill).toHaveTextContent("Gap +4.2%");
      expect(nvdaPill).toHaveAttribute("data-move-tone", "green");
      expect(nvdaPill).toHaveAttribute("data-move-gap", "true");
      expect(nvdaPill).toHaveClass("font-semibold", "tabular-nums");
      expect(nvdaPill.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(nvdaPill.style.color).toBe("var(--al-green-fg)");
      expect(nvdaPill).toHaveAttribute(
        "title",
        "Large ≥3% single-session move — verify entry & stop levels before market open",
      );

      // Large negative overnight gap on HKEX (-3.6% -> Gap -3.6%, crimson bg/fg, font-semibold)
      const hkPill = await screen.findByTestId("commute-move-1d-0700.HK");
      expect(hkPill).toHaveTextContent("Gap -3.6%");
      expect(hkPill).toHaveAttribute("data-move-tone", "red");
      expect(hkPill).toHaveAttribute("data-move-gap", "true");
      expect(hkPill).toHaveClass("font-semibold", "tabular-nums");
      expect(hkPill.style.backgroundColor).toBe("var(--al-red-bg)");
      expect(hkPill.style.color).toBe("var(--al-red-fg)");
      expect(hkPill).toHaveAttribute(
        "title",
        "Large ≥3% single-session move — verify entry & stop levels before market open",
      );

      // Regular positive move (+1.8%, calm emerald)
      const msftPill = screen.getByTestId("commute-move-1d-MSFT");
      expect(msftPill).toHaveTextContent("+1.8%");
      expect(msftPill).toHaveAttribute("data-move-tone", "green");
      expect(msftPill).toHaveAttribute("data-move-gap", "false");
      expect(msftPill.style.color).toBe("var(--al-green-fg)");
      expect(msftPill).toHaveAttribute("title", "1-day price move");

      // Regular negative move (-1.4%, calm crimson)
      const llyPill = screen.getByTestId("commute-move-1d-LLY");
      expect(llyPill).toHaveTextContent("-1.4%");
      expect(llyPill).toHaveAttribute("data-move-tone", "red");
      expect(llyPill).toHaveAttribute("data-move-gap", "false");
      expect(llyPill.style.color).toBe("var(--al-red-fg)");
      expect(llyPill).toHaveAttribute("title", "1-day price move");

      // Near-zero move (-0.02% -> neutral muted 0.0%)
      const aaplPill = screen.getByTestId("commute-move-1d-AAPL");
      expect(aaplPill).toHaveTextContent("0.0%");
      expect(aaplPill).toHaveAttribute("data-move-tone", "muted");
      expect(aaplPill).toHaveAttribute("data-move-gap", "false");
      expect(aaplPill.style.color).toBe("");

      // Secondary HKEX ticker also hydrates from hk market response
      expect(screen.getByTestId("commute-move-1d-9988.HK")).toHaveTextContent(
        "+1.2%",
      );

      // Switching scope & remounting within 2-minute TTL reuses cache with 0 extra fetches
      fireEvent.click(screen.getByTestId("commute-scope-active"));
      expect(screen.getByTestId("commute-move-1d-NVDA")).toHaveTextContent(
        "Gap +4.2%",
      );
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(2);

      nowMs += 60_000; // +1 minute (still within 2-minute TTL)
      view.unmount();
      const cachedView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" />,
      );
      expect(screen.getByTestId("commute-move-1d-NVDA")).toHaveTextContent(
        "Gap +4.2%",
      );
      expect(screen.getByTestId("commute-move-1d-0700.HK")).toHaveTextContent(
        "Gap -3.6%",
      );
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(2);
      cachedView.unmount();

      // Advancing beyond 2-minute TTL expires per-market cache and refetches cleanly
      nowMs += 61_000; // total +121s (> 120s TTL)
      const refreshedView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" />,
      );
      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(4);
      });
      refreshedView.unmount();
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("enriches Morning Packet (.md) and Copy 60s Brief with live 1D moves when hydrated and omits cleanly with zero console errors when fetchMarketQuotes fails or is unavailable", async () => {
    const api = await import("@/lib/api");
    const {
      CommuteBriefPanel,
      buildCommuteBriefRows,
      buildMorningPacketMarkdown,
      computeMarketSessions,
      formatCommuteDigestText,
    } = await import("@/components/CommuteBriefPanel");

    async function readBlobText(blob: Blob): Promise<string> {
      if (typeof blob.text === "function") {
        return blob.text();
      }
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () =>
          reject(reader.error ?? new Error("FileReader failed"));
        reader.readAsText(blob);
      });
    }

    const cards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.84 }),
    ];

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
      market === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
            scanned_at: 1766270000,
            count: 1,
            rows: [
              {
                ticker: "0700.HK",
                sectors: ["internet"],
                price: 388.4,
                change_1d_pct: -3.6,
                change_1w_pct: -1.2,
                volume: 20_000_000,
                error: null,
              },
            ],
          }
        : {
            market: { id: "us", name: "US Equities", currency: "USD" },
            scanned_at: 1766270000,
            count: 2,
            rows: [
              {
                ticker: "NVDA",
                sectors: ["ai"],
                price: 196.4,
                change_1d_pct: 4.2,
                change_1w_pct: 5.5,
                volume: 44_000_000,
                error: null,
              },
              {
                ticker: "LLY",
                sectors: ["pharma"],
                price: 812.5,
                change_1d_pct: -1.4,
                change_1w_pct: -0.9,
                volume: 3_000_000,
                error: null,
              },
            ],
          },
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    let capturedBlob: Blob | null = null;
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-quotes-packet";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      const hydratedView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" />,
      );

      await screen.findByTestId("commute-move-1d-NVDA");
      await screen.findByTestId("commute-move-1d-0700.HK");

      // 1. Morning Packet (.md) includes live 1D moves when hydrated
      fireEvent.click(screen.getByTestId("commute-download-packet-btn"));
      expect(capturedBlob).toBeInstanceOf(Blob);
      const downloadedMd = await readBlobText(capturedBlob!);
      expect(downloadedMd).toContain("NVDA (NVIDIA) · 1D: +4.2% (Gap)");
      expect(downloadedMd).toContain("0700.HK (Tencent 騰訊) · 1D: -3.6% (Gap)");
      expect(downloadedMd).toContain("LLY (Eli Lilly) · 1D: -1.4%");

      // 2. Copy 60s Brief includes live 1D moves when hydrated
      fireEvent.click(screen.getByRole("button", { name: /Copy 60s Brief/i }));
      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledTimes(1);
      });
      const copiedBrief = writeTextMock.mock.calls[0]?.[0] as string;
      expect(copiedBrief).toContain("NVDA (NVIDIA) [US] · 1D: +4.2% (Gap)");
      expect(copiedBrief).toContain(
        "0700.HK (Tencent 騰訊) [HK] · 1D: -3.6% (Gap)",
      );
      expect(copiedBrief).toContain("LLY (Eli Lilly) [US] · 1D: -1.4%");

      // Pure helpers remain strictly backwards-compatible when quotes are omitted
      const fixedDate = new Date("2026-12-21T02:15:00Z");
      const briefRows = buildCommuteBriefRows(cards, "us");
      const mdWithoutQuotes = buildMorningPacketMarkdown(
        briefRows,
        computeMarketSessions(fixedDate),
        "combined",
        fixedDate,
        "us",
      );
      expect(mdWithoutQuotes).not.toContain("1D:");
      const digestWithoutQuotes = formatCommuteDigestText(briefRows, {
        activeFilter: "all",
        sessions: computeMarketSessions(fixedDate),
        scope: "combined",
        activeMarket: "us",
      });
      expect(digestWithoutQuotes).not.toContain("1D:");

      hydratedView.unmount();

      // 3. Rejected fetchMarketQuotes omits 1D pills cleanly with zero console errors
      clearCommuteQuotesCache();
      vi.mocked(api.fetchMarketQuotes).mockRejectedValue(
        new Error("Quotes service offline"),
      );
      const callsBeforeReject = vi.mocked(api.fetchMarketQuotes).mock.calls
        .length;
      const rejectedView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" />,
      );
      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(
          callsBeforeReject + 2,
        );
      });
      expect(
        screen.queryByTestId("commute-move-1d-NVDA"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("commute-move-1d-0700.HK"),
      ).not.toBeInTheDocument();
      rejectedView.unmount();

      // 4. Synchronous throw / missing return value from partial mock omits cleanly with zero errors
      clearCommuteQuotesCache();
      vi.mocked(api.fetchMarketQuotes).mockImplementation(() => {
        throw new Error("fetchMarketQuotes not mocked");
      });
      const thrownView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" />,
      );
      expect(screen.getByTestId("commute-row-NVDA")).toBeInTheDocument();
      expect(
        screen.queryByTestId("commute-move-1d-NVDA"),
      ).not.toBeInTheDocument();
      thrownView.unmount();

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("applies the ±3.0% Gap threshold on the 1-decimal rounded display value so +2.96% / -2.96% render as Gap +3.0% / Gap -3.0% while +2.94% stays regular +2.9%", async () => {
    const api = await import("@/lib/api");
    const { CommuteBriefPanel, buildCommuteMove1dView } = await import(
      "@/components/CommuteBriefPanel"
    );

    // 1. Pure helper checks around the ±3.0% rounding boundary
    expect(buildCommuteMove1dView(2.96)).toMatchObject({
      label: "Gap +3.0%",
      exportText: "1D: +3.0% (Gap)",
      tone: "green",
      isGap: true,
    });
    expect(buildCommuteMove1dView(-2.96)).toMatchObject({
      label: "Gap -3.0%",
      exportText: "1D: -3.0% (Gap)",
      tone: "red",
      isGap: true,
    });
    expect(buildCommuteMove1dView(2.95)).toMatchObject({
      label: "Gap +3.0%",
      exportText: "1D: +3.0% (Gap)",
      tone: "green",
      isGap: true,
    });
    expect(buildCommuteMove1dView(-2.95)).toMatchObject({
      label: "Gap -3.0%",
      exportText: "1D: -3.0% (Gap)",
      tone: "red",
      isGap: true,
    });
    expect(buildCommuteMove1dView(2.94)).toMatchObject({
      label: "+2.9%",
      exportText: "1D: +2.9%",
      tone: "green",
      isGap: false,
    });
    expect(buildCommuteMove1dView(-2.94)).toMatchObject({
      label: "-2.9%",
      exportText: "1D: -2.9%",
      tone: "red",
      isGap: false,
    });

    // 2. Live rendered CommuteBriefPanel pills for MSFT (+2.96%), NVDA (+2.94%), and 0700.HK (-2.96%)
    const cards: SignalCard[] = [
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    ];

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
      market === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
            scanned_at: 1766270000,
            count: 1,
            rows: [
              {
                ticker: "0700.HK",
                sectors: ["internet"],
                price: 341.0,
                change_1d_pct: -2.96,
                change_1w_pct: -1.5,
                volume: 20_000_000,
                error: null,
              },
            ],
          }
        : {
            market: { id: "us", name: "US Equities", currency: "USD" },
            scanned_at: 1766270000,
            count: 2,
            rows: [
              {
                ticker: "MSFT",
                sectors: ["ai"],
                price: 428.1,
                change_1d_pct: 2.96,
                change_1w_pct: 3.1,
                volume: 19_000_000,
                error: null,
              },
              {
                ticker: "NVDA",
                sectors: ["ai"],
                price: 196.4,
                change_1d_pct: 2.94,
                change_1w_pct: 4.2,
                volume: 42_000_000,
                error: null,
              },
            ],
          },
    );

    render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

    const msftPill = await screen.findByTestId("commute-move-1d-MSFT");
    expect(msftPill).toHaveTextContent("Gap +3.0%");
    expect(msftPill).toHaveAttribute("data-move-gap", "true");
    expect(msftPill).toHaveAttribute("data-move-tone", "green");

    const hkPill = await screen.findByTestId("commute-move-1d-0700.HK");
    expect(hkPill).toHaveTextContent("Gap -3.0%");
    expect(hkPill).toHaveAttribute("data-move-gap", "true");
    expect(hkPill).toHaveAttribute("data-move-tone", "red");

    const nvdaPill = await screen.findByTestId("commute-move-1d-NVDA");
    expect(nvdaPill).toHaveTextContent("+2.9%");
    expect(nvdaPill).not.toHaveTextContent("Gap");
    expect(nvdaPill).toHaveAttribute("data-move-gap", "false");
    expect(nvdaPill).toHaveAttribute("data-move-tone", "green");
  });

  it("renders conditional Gaps (N) quick filter pill, filters rows and Start 60s Blitz queue strictly to ≥±3.0% gappers, updates print masthead, supports Show All reset on empty scope, toggles back to All, and stays hidden with 0 gaps", async () => {
    const api = await import("@/lib/api");
    const { CommuteBriefPanel } = await import(
      "@/components/CommuteBriefPanel"
    );

    const cards: SignalCard[] = [
      // NVDA (US, Action): +2.94% -> +2.9% (NOT a gap)
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.88 }),
      // MSFT (US, Action): +2.96% -> Gap +3.0% (IS a gap)
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.84 }),
      // LLY (US, Watch): -1.4% (NOT a gap)
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.84 }),
      // 0700.HK (HKEX, Watch): -3.6% -> Gap -3.6% (IS a gap)
      makeCard("0700.HK", 1, "BULLISH", 3, { confidence: 0.82 }),
      makeCard("0700.HK", 2, "BEARISH", 3, { confidence: 0.82 }),
    ];

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
      market === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
            scanned_at: 1766270000,
            count: 1,
            rows: [
              {
                ticker: "0700.HK",
                sectors: ["internet"],
                price: 388.4,
                change_1d_pct: -3.6,
                change_1w_pct: -2.1,
                volume: 22_000_000,
                error: null,
              },
            ],
          }
        : {
            market: { id: "us", name: "US Equities", currency: "USD" },
            scanned_at: 1766270000,
            count: 3,
            rows: [
              {
                ticker: "NVDA",
                sectors: ["ai"],
                price: 196.4,
                change_1d_pct: 2.94,
                change_1w_pct: 4.1,
                volume: 42_000_000,
                error: null,
              },
              {
                ticker: "MSFT",
                sectors: ["ai"],
                price: 428.1,
                change_1d_pct: 2.96,
                change_1w_pct: 3.1,
                volume: 19_000_000,
                error: null,
              },
              {
                ticker: "LLY",
                sectors: ["pharma"],
                price: 812.5,
                change_1d_pct: -1.4,
                change_1w_pct: -0.9,
                volume: 3_000_000,
                error: null,
              },
            ],
          },
    );

    const onQuickBrief = vi.fn();
    const view = render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        onQuickBrief={onQuickBrief}
      />,
    );

    // 1. Gaps (2) pill hydrates once quotes resolve (+2.96% -> Gap +3.0% & -3.6% -> Gap -3.6%)
    const gapsBtn = await screen.findByTestId("commute-filter-gaps");
    expect(gapsBtn).toHaveTextContent("Gaps (2)");
    expect(gapsBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("commute-move-1d-MSFT")).toHaveTextContent(
      "Gap +3.0%",
    );
    expect(screen.getByTestId("commute-move-1d-0700.HK")).toHaveTextContent(
      "Gap -3.6%",
    );
    expect(screen.getByTestId("commute-move-1d-NVDA")).toHaveTextContent(
      "+2.9%",
    );

    // Default Blitz on All queues Action rows (NVDA, MSFT)
    const blitzBtn = screen.getByTestId("commute-start-blitz-btn");
    expect(blitzBtn.getAttribute("title")).toContain("Blitz queue: NVDA, MSFT");

    // 2. Click Gaps (2) -> strictly filters rows & Blitz queue to MSFT and 0700.HK
    fireEvent.click(gapsBtn);
    expect(gapsBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("commute-row-MSFT")).toBeInTheDocument();
    expect(screen.getByTestId("commute-row-0700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("commute-row-NVDA")).not.toBeInTheDocument();
    expect(screen.queryByTestId("commute-row-LLY")).not.toBeInTheDocument();

    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (2 left)");
    expect(blitzBtn).toHaveAttribute("data-blitz-bucket", "gaps");
    expect(blitzBtn.getAttribute("title")).toContain(
      "Blitz queue: MSFT, 0700.HK",
    );
    expect(blitzBtn.getAttribute("title")).toContain("Gaps (≥3%)");

    fireEvent.click(blitzBtn);
    expect(onQuickBrief).toHaveBeenCalledTimes(1);
    expect(onQuickBrief).toHaveBeenLastCalledWith("MSFT", ["MSFT", "0700.HK"]);

    // Print masthead reflects active Gaps (≥3%) filter
    const masthead = screen.getByTestId("commute-print-masthead");
    expect(masthead).toHaveTextContent("Gaps (≥3%)");

    // 3. Clicking Gaps pill again toggles cleanly back to All
    fireEvent.click(gapsBtn);
    expect(gapsBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("commute-row-MSFT")).toBeInTheDocument();
    expect(screen.getByTestId("commute-row-LLY")).toBeInTheDocument();
    expect(screen.getByTestId("commute-row-0700.HK")).toBeInTheDocument();
    expect(
      screen.queryByTestId("commute-print-active-filter"),
    ).not.toBeInTheDocument();

    // Clicking Gaps then All tab also resets cleanly to All
    fireEvent.click(gapsBtn);
    expect(screen.queryByTestId("commute-row-NVDA")).not.toBeInTheDocument();
    const triageGroup = screen.getByRole("group", {
      name: /action triage buckets/i,
    });
    fireEvent.click(within(triageGroup).getByRole("button", { name: /All 4/i }));
    expect(screen.getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(gapsBtn).toHaveAttribute("aria-pressed", "false");

    view.unmount();

    // 4. Switching scope while activeFilter === "gaps" empties the view -> Show All resets cleanly
    clearCommuteQuotesCache();
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
      market === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
            scanned_at: 1766270000,
            count: 1,
            rows: [
              {
                ticker: "0700.HK",
                sectors: ["internet"],
                price: 388.4,
                change_1d_pct: -3.6,
                change_1w_pct: -2.1,
                volume: 22_000_000,
                error: null,
              },
            ],
          }
        : {
            market: { id: "us", name: "US Equities", currency: "USD" },
            scanned_at: 1766270000,
            count: 3,
            rows: [
              {
                ticker: "NVDA",
                sectors: ["ai"],
                price: 196.4,
                change_1d_pct: 1.8,
                change_1w_pct: 3.1,
                volume: 40_000_000,
                error: null,
              },
              {
                ticker: "MSFT",
                sectors: ["ai"],
                price: 428.1,
                change_1d_pct: 1.1,
                change_1w_pct: 2.0,
                volume: 18_000_000,
                error: null,
              },
              {
                ticker: "LLY",
                sectors: ["pharma"],
                price: 812.5,
                change_1d_pct: -1.4,
                change_1w_pct: -0.9,
                volume: 3_000_000,
                error: null,
              },
            ],
          },
    );

    const scopeEmptyView = render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        onQuickBrief={onQuickBrief}
      />,
    );

    const hkOnlyGapBtn = await screen.findByTestId("commute-filter-gaps");
    expect(hkOnlyGapBtn).toHaveTextContent("Gaps (1)");
    fireEvent.click(hkOnlyGapBtn);
    expect(screen.getByTestId("commute-row-0700.HK")).toBeInTheDocument();

    // Switch to US Only where 0 gaps exist -> empty state + 1-click Show All button
    fireEvent.click(screen.getByTestId("commute-scope-active"));
    expect(screen.getByTestId("commute-filter-gaps")).toHaveTextContent(
      "Gaps (0)",
    );
    expect(
      screen.queryByTestId("commute-start-blitz-btn"),
    ).not.toBeInTheDocument();
    const showAllBtn = screen.getByTestId("commute-gaps-show-all-btn");
    expect(showAllBtn).toHaveTextContent("Show All");

    fireEvent.click(showAllBtn);
    expect(screen.getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(
      screen.queryByTestId("commute-filter-gaps"),
    ).not.toBeInTheDocument();
    scopeEmptyView.unmount();

    // 5. Stays completely hidden when 0 gaps exist across all scoped stocks
    clearCommuteQuotesCache();
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
      market === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
            scanned_at: 1766270000,
            count: 1,
            rows: [
              {
                ticker: "0700.HK",
                sectors: ["internet"],
                price: 388.4,
                change_1d_pct: -2.94,
                change_1w_pct: -1.1,
                volume: 20_000_000,
                error: null,
              },
            ],
          }
        : {
            market: { id: "us", name: "US Equities", currency: "USD" },
            scanned_at: 1766270000,
            count: 2,
            rows: [
              {
                ticker: "NVDA",
                sectors: ["ai"],
                price: 196.4,
                change_1d_pct: 2.94,
                change_1w_pct: 3.1,
                volume: 40_000_000,
                error: null,
              },
              {
                ticker: "MSFT",
                sectors: ["ai"],
                price: 428.1,
                change_1d_pct: 1.2,
                change_1w_pct: 2.0,
                volume: 18_000_000,
                error: null,
              },
            ],
          },
    );

    const zeroGapsView = render(
      <CommuteBriefPanel cards={cards} activeMarket="us" />,
    );
    await screen.findByTestId("commute-move-1d-NVDA");
    await screen.findByTestId("commute-move-1d-0700.HK");
    expect(screen.getByTestId("commute-move-1d-NVDA")).toHaveTextContent(
      "+2.9%",
    );
    expect(screen.getByTestId("commute-move-1d-0700.HK")).toHaveTextContent(
      "-2.9%",
    );
    expect(
      screen.queryByTestId("commute-filter-gaps"),
    ).not.toBeInTheDocument();
    zeroGapsView.unmount();
  });

  it("computes deterministic Morning Readiness summary counts, posture priority ladder, ±3.0% rounding parity, and exportLine via computeCommuteReadinessSummary", async () => {
    const {
      buildCommuteBriefRows,
      buildMorningPacketMarkdown,
      computeCommuteReadinessSummary,
      computeMarketSessions,
    } = await import("@/components/CommuteBriefPanel");

    const cards: SignalCard[] = [
      // Action #1 (US): NVDA
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      // Action #2 (US): MSFT
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.84 }),
      // Watch #1 (US): LLY (split)
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.82 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.82 }),
      // Ignore #1 (US): AAPL
      makeCard("AAPL", 1, "NEUTRAL", 2, { confidence: 0.8 }),
      makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
      // Watch #2 (HKEX): 0700.HK (split)
      makeCard("0700.HK", 1, "BULLISH", 3, { confidence: 0.82 }),
      makeCard("0700.HK", 2, "BEARISH", 3, { confidence: 0.82 }),
      // Ignore #2 (HKEX): 9988.HK
      makeCard("9988.HK", 1, "NEUTRAL", 2, { confidence: 0.78 }),
      makeCard("9988.HK", 2, "NEUTRAL", 2, { confidence: 0.78 }),
    ];

    const rows = buildCommuteBriefRows(cards, "us");
    expect(rows).toHaveLength(6);

    const quotes = {
      NVDA: { change1dPct: 2.96, price: 196.4 }, // rounds to +3.0% -> IS a gap
      MSFT: { change1dPct: 2.94, price: 428.1 }, // rounds to +2.9% -> NOT a gap
      LLY: { change1dPct: -1.4, price: 812.5 },
      "0700.HK": { change1dPct: -0.5, price: 388.4 },
    };

    const catalysts: MarketCatalystItem[] = [
      {
        ticker: "MSFT",
        earnings_date: "2026-12-26",
        days_to_earnings: 5,
        is_earnings_estimate: false,
        eps_estimate_avg: 3.12,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: "2026-12-24",
        dividend_date: "2027-01-05",
        days_to_dividend: 3, // dual imminent event on same ticker counts once
        event_risk_level: "imminent",
      },
      {
        ticker: "0700.HK",
        earnings_date: "2027-03-17",
        days_to_earnings: 86, // > 14d -> not imminent
        is_earnings_estimate: true,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "clear",
      },
      {
        ticker: "TSLA", // out-of-scope ticker must be ignored
        earnings_date: "2026-12-23",
        days_to_earnings: 2,
        is_earnings_estimate: false,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "imminent",
      },
    ];

    const fullSummary = computeCommuteReadinessSummary({
      rows,
      quotes,
      catalysts,
      armedAlertsCount: 3,
      activePlansCount: 1,
      reviewedTickers: new Set(["NVDA", "MSFT", "OUT_OF_SCOPE"]),
    });

    expect(fullSummary).toEqual({
      actionCount: 2,
      gapCount: 1,
      imminentEventCount: 1,
      armedAlertsCount: 3,
      activePlansCount: 1,
      reviewedCount: 2,
      totalScopedCount: 6,
      headlineStatus: "Gap watch",
      exportLine:
        "Readiness: 2 Action · 1 Gap (≥3%) · 1 Event ≤14d · 3 Alerts · 1 Active Plan · 2/6 Reviewed",
    });

    // Posture ladder: Blitz complete > Gap watch > Event guard > Action ready > Monitor
    expect(
      computeCommuteReadinessSummary({
        rows,
        quotes,
        catalysts,
        reviewedCount: 6,
      }).headlineStatus,
    ).toBe("Blitz complete");

    expect(
      computeCommuteReadinessSummary({
        rows,
        catalysts,
      }).headlineStatus,
    ).toBe("Event guard");

    expect(
      computeCommuteReadinessSummary({
        rows,
      }).headlineStatus,
    ).toBe("Action ready");

    const ignoreOnlyRows = rows.filter((row) => row.bucket === "ignore");
    expect(
      computeCommuteReadinessSummary({
        rows: ignoreOnlyRows,
      }).headlineStatus,
    ).toBe("Monitor");

    expect(
      computeCommuteReadinessSummary({
        rows: [],
      }).headlineStatus,
    ).toBe("Monitor");

    // buildMorningPacketMarkdown embeds **Readiness:** when provided and omits cleanly when omitted
    const fixedDate = new Date("2026-12-21T02:15:00Z");
    const mdWithReadiness = buildMorningPacketMarkdown(
      rows,
      computeMarketSessions(fixedDate),
      "combined",
      fixedDate,
      "us",
      catalysts,
      null,
      quotes,
      fullSummary,
    );
    expect(mdWithReadiness).toContain(
      "**Readiness:** 2 Action · 1 Gap (≥3%) · 1 Event ≤14d · 3 Alerts · 1 Active Plan · 2/6 Reviewed",
    );

    const mdWithoutReadiness = buildMorningPacketMarkdown(
      rows,
      computeMarketSessions(fixedDate),
      "combined",
      fixedDate,
      "us",
    );
    expect(mdWithoutReadiness).not.toContain("**Readiness:**");
  });

  it("renders 1-Line Morning Readiness Cockpit Strip with 6 live indicators, interactive Action/Gaps filter toggles, /profile#trade-journal link, restrained accents, Print Masthead, Copy Brief, and Morning Packet (.md) readiness lines", async () => {
    const api = await import("@/lib/api");
    const { CommuteBriefPanel } = await import(
      "@/components/CommuteBriefPanel"
    );

    async function readBlobText(blob: Blob): Promise<string> {
      if (typeof blob.text === "function") {
        return blob.text();
      }
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () =>
          reject(reader.error ?? new Error("FileReader failed"));
        reader.readAsText(blob);
      });
    }

    const cards: SignalCard[] = [
      // Action #1 (US): NVDA (+3.6% gap)
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      // Action #2 (US): MSFT (+1.2%, imminent 5d earnings)
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.84 }),
      // Watch (US): LLY (-1.1%)
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.82 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.82 }),
      // Ignore (HKEX): 0700.HK (-0.4%, 86d earnings -> not imminent)
      makeCard("0700.HK", 1, "NEUTRAL", 2, { confidence: 0.8 }),
      makeCard("0700.HK", 2, "NEUTRAL", 2, { confidence: 0.8 }),
    ];

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
      market === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
            scanned_at: 1766270000,
            count: 1,
            rows: [
              {
                ticker: "0700.HK",
                sectors: ["internet"],
                price: 388.4,
                change_1d_pct: -0.4,
                change_1w_pct: 0.2,
                volume: 20_000_000,
                error: null,
              },
            ],
          }
        : {
            market: { id: "us", name: "US Equities", currency: "USD" },
            scanned_at: 1766270000,
            count: 3,
            rows: [
              {
                ticker: "NVDA",
                sectors: ["ai"],
                price: 196.4,
                change_1d_pct: 3.6,
                change_1w_pct: 5.1,
                volume: 45_000_000,
                error: null,
              },
              {
                ticker: "MSFT",
                sectors: ["ai"],
                price: 428.1,
                change_1d_pct: 1.2,
                change_1w_pct: 2.0,
                volume: 19_000_000,
                error: null,
              },
              {
                ticker: "LLY",
                sectors: ["pharma"],
                price: 812.5,
                change_1d_pct: -1.1,
                change_1w_pct: -0.6,
                volume: 3_000_000,
                error: null,
              },
            ],
          },
    );

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-21T00:00:00Z",
      items: [
        {
          ticker: "MSFT",
          earnings_date: "2026-12-26",
          days_to_earnings: 5,
          is_earnings_estimate: false,
          eps_estimate_avg: 3.12,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
        {
          ticker: "0700.HK",
          earnings_date: "2027-03-17",
          days_to_earnings: 86,
          is_earnings_estimate: true,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "clear",
        },
      ],
    });

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    let capturedBlob: Blob | null = null;
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-readiness-packet";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      // Seed 3 live armed price alerts and 1 active (+ 1 closed) trade plan
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 192,
        entryLabel: "Entry (20d SMA)",
        stopPrice: 186.34,
        targetPrice: 207.2,
        armedSpot: 196.4,
      });
      addTradeJournalEntry({
        id: "readiness-active-plan-1",
        ticker: "NVDA",
        currencyPrefix: "$",
        stance: "BULLISH",
        entryPrice: 192,
        stopPrice: 186.34,
        targetPrice: 207.2,
        plannedRr: 2.68,
        shares: 20,
        notional: 3840,
        riskAmount: 113.2,
        riskPct: 1,
        status: "planned",
      });
      addTradeJournalEntry({
        id: "readiness-closed-plan-1",
        ticker: "MSFT",
        currencyPrefix: "$",
        stance: "BULLISH",
        entryPrice: 410,
        stopPrice: 395,
        targetPrice: 440,
        plannedRr: 2,
        shares: 10,
        notional: 4100,
        riskAmount: 150,
        riskPct: 0.75,
        status: "hit_target",
      });

      const fixedNow = new Date("2026-12-21T00:15:00Z"); // 08:15 HKT
      const view = render(
        <CommuteBriefPanel
          cards={cards}
          activeMarket="us"
          reviewedTickers={new Set(["NVDA"])}
          now={fixedNow}
        />,
      );

      // Wait for live quotes & catalysts to hydrate
      await screen.findByTestId("commute-move-1d-NVDA");
      await screen.findByTestId("commute-catalyst-chip-MSFT");

      const strip = screen.getByTestId("commute-readiness-strip");
      expect(strip).toHaveClass("print:hidden");
      expect(within(strip).getByText("08:15 Readiness")).toBeInTheDocument();
      expect(
        within(strip).getByTestId("readiness-posture-label"),
      ).toHaveTextContent("Gap watch");

      // All 6 readiness indicators render with exact live counts & restrained accents
      const actionPill = within(strip).getByTestId("readiness-action-pill");
      expect(actionPill).toHaveTextContent("2 Action");
      expect(actionPill).toHaveAttribute("aria-pressed", "false");

      const gapsPill = within(strip).getByTestId("readiness-gaps-pill");
      expect(gapsPill).toHaveTextContent("1 Gap");
      expect(gapsPill).toHaveAttribute("data-tone", "amber");
      expect(gapsPill).toHaveAttribute("aria-pressed", "false");
      expect(gapsPill).not.toBeDisabled();
      expect(gapsPill.style.backgroundColor).toBe("var(--al-amber-bg)");
      expect(gapsPill.style.color).toBe("var(--al-amber-fg)");

      const eventsPill = within(strip).getByTestId("readiness-events-pill");
      expect(eventsPill).toHaveTextContent("1 Event ≤14d");
      expect(eventsPill).toHaveAttribute("data-tone", "amber");
      expect(eventsPill.style.backgroundColor).toBe("var(--al-amber-bg)");
      expect(eventsPill.style.color).toBe("var(--al-amber-fg)");

      const alertsPill = within(strip).getByTestId("readiness-alerts-pill");
      expect(alertsPill).toHaveTextContent("3 Armed");

      const plansLink = within(strip).getByTestId("readiness-plans-link");
      expect(plansLink).toHaveTextContent("1 Plan");
      expect(plansLink).toHaveAttribute("href", "/profile#trade-journal");

      const reviewedPill = within(strip).getByTestId("readiness-reviewed-pill");
      expect(reviewedPill).toHaveTextContent("1/4 Reviewed");
      expect(reviewedPill).toHaveAttribute("data-complete", "false");
      expect(reviewedPill.style.backgroundColor).toBe("");

      // 1. Clicking readiness-action-pill filters strictly to Action rows, clicking again resets to All
      fireEvent.click(actionPill);
      expect(actionPill).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("commute-row-NVDA")).toBeInTheDocument();
      expect(screen.getByTestId("commute-row-MSFT")).toBeInTheDocument();
      expect(screen.queryByTestId("commute-row-LLY")).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("commute-row-0700.HK"),
      ).not.toBeInTheDocument();

      fireEvent.click(actionPill);
      expect(actionPill).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByTestId("commute-row-LLY")).toBeInTheDocument();
      expect(screen.getByTestId("commute-row-0700.HK")).toBeInTheDocument();

      // 2. Clicking readiness-gaps-pill filters strictly to ≥±3.0% gap rows, clicking again resets to All
      fireEvent.click(gapsPill);
      expect(gapsPill).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("commute-row-NVDA")).toBeInTheDocument();
      expect(screen.queryByTestId("commute-row-MSFT")).not.toBeInTheDocument();
      expect(screen.queryByTestId("commute-row-LLY")).not.toBeInTheDocument();

      fireEvent.click(gapsPill);
      expect(gapsPill).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByTestId("commute-row-MSFT")).toBeInTheDocument();

      // 3. Print masthead, Copy 60s Brief, and Morning Packet (.md) all include the Readiness summary
      const expectedSummary =
        "Readiness: 2 Action · 1 Gap (≥3%) · 1 Event ≤14d · 3 Alerts · 1 Active Plan · 1/4 Reviewed";

      const masthead = screen.getByTestId("commute-print-masthead");
      expect(
        within(masthead).getByTestId("commute-print-readiness"),
      ).toHaveTextContent(expectedSummary);

      fireEvent.click(screen.getByRole("button", { name: /Copy 60s Brief/i }));
      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledTimes(1);
      });
      const copiedText = writeTextMock.mock.calls[0]?.[0] as string;
      expect(copiedText).toContain(expectedSummary);

      fireEvent.click(screen.getByTestId("commute-download-packet-btn"));
      expect(capturedBlob).toBeInstanceOf(Blob);
      const downloadedMd = await readBlobText(capturedBlob!);
      expect(downloadedMd).toContain(
        "**Readiness:** 2 Action · 1 Gap (≥3%) · 1 Event ≤14d · 3 Alerts · 1 Active Plan · 1/4 Reviewed",
      );

      view.unmount();

      // 4. Zero gaps / zero events stay calm muted; 100% reviewed enables subtle emerald check + Blitz complete posture
      clearCommuteQuotesCache();
      clearCommuteCatalystCache();
      clearAllLevelAlerts();
      clearTradeJournal();
      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766270000,
        count: 0,
        rows: [],
      });
      vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
        as_of: "2026-12-21T00:00:00Z",
        items: [],
      });

      const calmView = render(
        <CommuteBriefPanel
          cards={cards}
          activeMarket="us"
          reviewedTickers={new Set(["NVDA", "MSFT", "LLY", "0700.HK"])}
          now={fixedNow}
        />,
      );

      const calmStrip = screen.getByTestId("commute-readiness-strip");
      expect(
        within(calmStrip).getByTestId("readiness-posture-label"),
      ).toHaveTextContent("Blitz complete");
      const calmGaps = within(calmStrip).getByTestId("readiness-gaps-pill");
      expect(calmGaps).toHaveTextContent("0 Gaps");
      expect(calmGaps).toHaveAttribute("data-tone", "muted");
      expect(calmGaps).toBeDisabled();
      expect(calmGaps.style.backgroundColor).toBe("");

      const calmEvents = within(calmStrip).getByTestId("readiness-events-pill");
      expect(calmEvents).toHaveTextContent("0 Events ≤14d");
      expect(calmEvents).toHaveAttribute("data-tone", "muted");
      expect(calmEvents.style.backgroundColor).toBe("");

      expect(
        within(calmStrip).getByTestId("readiness-alerts-pill"),
      ).toHaveTextContent("0 Armed");
      expect(
        within(calmStrip).getByTestId("readiness-plans-link"),
      ).toHaveTextContent("0 Plans");

      const doneReviewed = within(calmStrip).getByTestId(
        "readiness-reviewed-pill",
      );
      expect(doneReviewed).toHaveTextContent("4/4 Reviewed");
      expect(doneReviewed).toHaveAttribute("data-complete", "true");
      expect(doneReviewed.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(doneReviewed.style.color).toBe("var(--al-green-fg)");
      calmView.unmount();

      // 5. Omitted cleanly while loading or when 0 rows exist
      const loadingView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" isLoading />,
      );
      expect(
        screen.queryByTestId("commute-readiness-strip"),
      ).not.toBeInTheDocument();
      loadingView.unmount();

      render(<CommuteBriefPanel cards={[]} activeMarket="us" />);
      expect(
        screen.queryByTestId("commute-readiness-strip"),
      ).not.toBeInTheDocument();
    } finally {
      act(() => {
        clearAllLevelAlerts();
        clearTradeJournal();
      });
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("builds valid RFC-5545 CRLF calendar (.ics) with enabled weekday HKT routines, <=30d Earnings & Ex-Dividend Event Guard alarms, ICS escaping, and HKT filename", async () => {
    const { buildCommuteCalendarIcs, commuteCalendarFilename } = await import(
      "@/components/CommuteBriefPanel"
    );

    const monMorningHkt = new Date("2026-12-21T00:15:00Z"); // Mon 2026-12-21 08:15 HKT
    expect(commuteCalendarFilename(monMorningHkt)).toBe(
      "marketpulse-commute-2026-12-21.ics",
    );
    // Late UTC rolls into next HKT calendar day (2026-12-22 01:00 HKT)
    expect(commuteCalendarFilename(new Date("2026-12-21T17:00:00Z"))).toBe(
      "marketpulse-commute-2026-12-22.ics",
    );

    const catalysts: Record<string, MarketCatalystItem> = {
      NVDA: {
        ticker: "NVDA",
        earnings_date: "2026-12-26",
        days_to_earnings: 5,
        is_earnings_estimate: false,
        eps_estimate_avg: 0.85,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "imminent",
      },
      "0700.HK": {
        ticker: "0700.HK",
        earnings_date: null,
        days_to_earnings: null,
        is_earnings_estimate: false,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: "2026-12-31",
        dividend_date: "2027-01-14",
        days_to_dividend: 10,
        event_risk_level: "dividend_soon",
      },
      MSFT: {
        ticker: "MSFT",
        earnings_date: "2027-01-20",
        days_to_earnings: 30, // boundary <= 30d -> included
        is_earnings_estimate: true,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "approaching",
      },
      LLY: {
        ticker: "LLY",
        earnings_date: "2027-01-21",
        days_to_earnings: 31, // > 30d -> excluded
        is_earnings_estimate: true,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "clear",
      },
      AAPL: {
        ticker: "AAPL",
        earnings_date: "2026-12-19",
        days_to_earnings: -2, // past -> excluded
        is_earnings_estimate: false,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: "2026-12-10",
        dividend_date: null,
        days_to_dividend: -11, // past -> excluded
        event_risk_level: "clear",
      },
      TSLA: {
        ticker: "TSLA", // not in scopedTickers -> excluded
        earnings_date: "2026-12-23",
        days_to_earnings: 2,
        is_earnings_estimate: false,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "imminent",
      },
    };

    const ics = buildCommuteCalendarIcs({
      routine: {
        post_us_close: true,
        hkex_lunch: false,
        pre_us_open: true,
      },
      catalystsByTicker: catalysts,
      scopedTickers: ["NVDA", "nvda", "0700.HK", "MSFT", "LLY", "AAPL"],
      now: monMorningHkt,
    });

    // Strict RFC-5545 CRLF framing and calendar headers
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replaceAll("\r\n", "")).not.toContain("\n");
    expect(ics).toContain("VERSION:2.0\r\n");
    expect(ics).toContain("PRODID:-//MarketPulse//Commute Brief//EN\r\n");
    expect(ics).toContain("CALSCALE:GREGORIAN\r\n");
    expect(ics).toContain("METHOD:PUBLISH\r\n");
    expect(ics).toContain("X-WR-CALNAME:MarketPulse Commute & Catalysts\r\n");
    expect(ics).toContain("X-WR-TIMEZONE:Asia/Hong_Kong\r\n");
    expect(ics).toContain("DTSTAMP:20261221T001500Z\r\n");

    // Enabled weekday HKT routines included with 5-min VALARM
    expect(ics).toContain(
      "UID:marketpulse-routine-post-us-close@marketpulse.app\r\n",
    );
    expect(ics).toContain("DTSTART;TZID=Asia/Hong_Kong:20261221T081500\r\n");
    expect(ics).toContain("DTEND;TZID=Asia/Hong_Kong:20261221T083000\r\n");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR\r\n");
    expect(ics).toContain(
      "SUMMARY:MarketPulse 08:15 HKT · Post-US Close Brief\r\n",
    );
    expect(ics).toContain("TRIGGER:-PT5M\r\n");

    expect(ics).toContain(
      "UID:marketpulse-routine-pre-us-open@marketpulse.app\r\n",
    );
    expect(ics).toContain("DTSTART;TZID=Asia/Hong_Kong:20261221T210000\r\n");
    expect(ics).toContain("DTEND;TZID=Asia/Hong_Kong:20261221T211500\r\n");
    expect(ics).toContain(
      "SUMMARY:MarketPulse 21:00 HKT · Pre-US Open Plan\r\n",
    );

    // Disabled hkex_lunch omitted cleanly
    expect(ics).not.toContain("marketpulse-routine-hkex-lunch");
    expect(ics).not.toContain("12:15 HKT · HKEX Lunch Check");
    expect(ics).not.toContain("T121500");

    // Upcoming <=30d catalysts emitted as all-day VEVENTs with -P1D alarms (deduplicated)
    expect(
      ics.match(/UID:marketpulse-catalyst-nvda-earnings-20261226@marketpulse\.app/g),
    ).toHaveLength(1);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261226\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20261227\r\n");
    expect(ics).toContain("SUMMARY:MarketPulse Event Guard: NVDA Earnings\r\n");

    // Year-end rollover handled cleanly on 0700.HK Ex-Dividend
    expect(ics).toContain(
      "UID:marketpulse-catalyst-0700-hk-dividend-20261231@marketpulse.app\r\n",
    );
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20270101\r\n");
    expect(ics).toContain(
      "SUMMARY:MarketPulse Event Guard: 0700.HK Ex-Dividend\r\n",
    );
    expect(ics).toContain("TRIGGER:-P1D\r\n");

    // Boundary 30d earnings included
    expect(ics).toContain(
      "UID:marketpulse-catalyst-msft-earnings-20270120@marketpulse.app\r\n",
    );
    expect(ics).toContain("DTSTART;VALUE=DATE:20270120\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20270121\r\n");

    // >30d (LLY), past (AAPL), and unscoped (TSLA) excluded
    expect(ics).not.toContain("Event Guard: LLY");
    expect(ics).not.toContain("Event Guard: AAPL");
    expect(ics).not.toContain("Event Guard: TSLA");

    // Escaped newlines & commas in DESCRIPTION
    expect(ics).toContain("NVDA\\, 0700.HK");
    expect(ics).toContain("Review stops\\, sizing\\, and Trade Plan");

    // Weekend anchor advances routine DTSTART to next Monday HKT
    const satIcs = buildCommuteCalendarIcs({
      routine: {
        post_us_close: false,
        hkex_lunch: true,
        pre_us_open: false,
      },
      scopedTickers: ["A;B\\C,D\nE"],
      now: new Date("2026-12-19T02:00:00Z"), // Sat 2026-12-19 10:00 HKT -> Mon 2026-12-21
    });
    expect(satIcs).toContain("DTSTART;TZID=Asia/Hong_Kong:20261221T121500\r\n");
    expect(satIcs).toContain("DTEND;TZID=Asia/Hong_Kong:20261221T123000\r\n");
    expect(satIcs).toContain(
      "SUMMARY:MarketPulse 12:15 HKT · HKEX Lunch Check\r\n",
    );
    expect(satIcs).toContain("A\\;B\\\\C\\,D\\nE");
  });

  it("renders Add to Calendar (.ics) inside Commute Routine popover, downloads text/calendar .ics with enabled routines + live catalysts, flips to emerald ✓ Saved .ics, and disables only when 0 windows and 0 catalysts <=30d", async () => {
    const api = await import("@/lib/api");
    const { CommuteBriefPanel } = await import(
      "@/components/CommuteBriefPanel"
    );

    async function readBlobText(blob: Blob): Promise<string> {
      if (typeof blob.text === "function") {
        return blob.text();
      }
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () =>
          reject(reader.error ?? new Error("FileReader failed"));
        reader.readAsText(blob);
      });
    }

    const cards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.84 }),
    ];

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-21T00:15:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-26",
          days_to_earnings: 5,
          is_earnings_estimate: false,
          eps_estimate_avg: 0.85,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
        {
          ticker: "0700.HK",
          earnings_date: null,
          days_to_earnings: null,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-29",
          dividend_date: null,
          days_to_dividend: 8,
          event_risk_level: "dividend_soon",
        },
      ],
    });

    let capturedBlob: Blob | null = null;
    let capturedFilename = "";
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-commute-ics";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedFilename = this.download;
      });

    try {
      const fixedNow = new Date("2026-12-21T00:15:00Z"); // Mon 08:15 HKT
      const view = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" now={fixedNow} />,
      );

      await screen.findByTestId("commute-catalyst-chip-NVDA");
      await screen.findByTestId("commute-catalyst-chip-0700.HK");

      // Open Auto-Brief Routine popover
      fireEvent.click(
        screen.getByRole("button", { name: /Auto-Brief Routine/i }),
      );

      const routinePanel = screen.getByTestId("commute-routine-panel");
      expect(routinePanel).toHaveClass("bg-white");
      expect(routinePanel).toHaveClass("dark:bg-[#161e2e]");

      const icsBtn = within(routinePanel).getByTestId("commute-routine-ics-btn");
      expect(icsBtn).not.toBeDisabled();
      expect(icsBtn).toHaveTextContent(/Add to Calendar \(\.ics\)/i);
      expect(icsBtn).toHaveTextContent("4"); // 2 default windows + 2 live catalysts <= 30d
      expect(icsBtn.parentElement).toHaveClass("print:hidden");

      // Click downloads RFC-5545 text/calendar .ics and flips cleanly to emerald ✓ Saved .ics
      fireEvent.click(icsBtn);

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(capturedFilename).toBe("marketpulse-commute-2026-12-21.ics");
      expect(capturedBlob).toBeInstanceOf(Blob);
      expect(capturedBlob!.type).toMatch(/text\/calendar/i);

      const downloadedIcs = await readBlobText(capturedBlob!);
      expect(downloadedIcs).toContain("BEGIN:VCALENDAR\r\n");
      expect(downloadedIcs).toContain(
        "SUMMARY:MarketPulse 08:15 HKT · Post-US Close Brief\r\n",
      );
      expect(downloadedIcs).toContain(
        "SUMMARY:MarketPulse 12:15 HKT · HKEX Lunch Check\r\n",
      );
      expect(downloadedIcs).not.toContain("21:00 HKT · Pre-US Open Plan");
      expect(downloadedIcs).toContain(
        "SUMMARY:MarketPulse Event Guard: NVDA Earnings\r\n",
      );
      expect(downloadedIcs).toContain(
        "SUMMARY:MarketPulse Event Guard: 0700.HK Ex-Dividend\r\n",
      );
      expect(downloadedIcs).toContain("TRIGGER:-P1D\r\n");
      expect(downloadedIcs.endsWith("END:VCALENDAR\r\n")).toBe(true);

      // Flips cleanly to emerald ✓ Saved .ics
      expect(icsBtn).toHaveTextContent("✓ Saved .ics");
      expect(icsBtn).toHaveAttribute("data-saved", "true");
      expect(icsBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(icsBtn.style.color).toBe("var(--al-green-fg)");

      // Unchecking all routine windows still leaves export ENABLED because 2 live catalysts <=30d exist
      fireEvent.click(
        within(routinePanel).getByRole("checkbox", {
          name: "08:15 HKT · Post-US Close Brief",
        }),
      );
      fireEvent.click(
        within(routinePanel).getByRole("checkbox", {
          name: "12:15 HKT · HKEX Lunch Check",
        }),
      );
      expect(icsBtn).not.toBeDisabled();
      expect(icsBtn).toHaveTextContent("2");

      view.unmount();

      // With 0 enabled windows AND 0 upcoming catalysts <=30d, button is cleanly disabled
      clearCommuteCatalystCache();
      vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
        as_of: "2026-12-21T00:15:00Z",
        items: [],
      });

      const emptyView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" now={fixedNow} />,
      );
      fireEvent.click(
        screen.getByRole("button", { name: /Auto-Brief Routine/i }),
      );
      const disabledBtn = screen.getByTestId("commute-routine-ics-btn");
      expect(disabledBtn).toBeDisabled();
      emptyView.unmount();
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("displays live brushed-gold In Book context pill with unrealized % and /portfolio link in InstantThesisPulseModal for owned holdings and omits cleanly when not held", () => {
    try {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 136.5,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 1000,
        avgCost: 400.0,
        currency: "HKD",
      });

      const nvdaCard = makeCard("NVDA", 1, "BULLISH", 4, {
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            current_price: 196.4,
            support_level: 186.34,
            resistance_level: 207.2,
          },
        ],
      });
      const hkCard = makeCard("0700.HK", 1, "BULLISH", 4, {
        price_snapshot: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technical_snapshot: [
          {
            ticker: "0700.HK",
            current_price: 388.4,
            support_level: 368.0,
            resistance_level: 439.4,
          },
        ],
      });
      const msftCard = makeCard("MSFT", 1, "BULLISH", 4, {
        price_snapshot: [{ ticker: "MSFT", price: 428.1, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "MSFT",
            current_price: 428.1,
            support_level: 410.0,
            resistance_level: 455.0,
          },
        ],
      });

      const onClose = vi.fn();
      const view = render(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[nvdaCard]}
          onClose={onClose}
        />,
      );

      const drawer = screen.getByTestId("instant-brief-drawer");
      expect(drawer.innerHTML).not.toContain("al-glass");

      const nvdaPill = within(drawer).getByTestId("pulse-in-book-pill");
      expect(nvdaPill).toHaveAttribute("href", "/portfolio");
      expect(nvdaPill).toHaveTextContent("In Book · 15 sh");
      expect(nvdaPill).toHaveTextContent("+43.9%");
      expect(within(nvdaPill).getByTestId("pulse-in-book-pnl")).toHaveAttribute(
        "data-pnl-polarity",
        "positive",
      );

      // Held HKEX position with negative unrealized % vs drawer spot
      view.rerender(
        <InstantThesisPulseModal
          ticker="0700.HK"
          cards={[hkCard]}
          onClose={onClose}
        />,
      );
      const hkPill = within(drawer).getByTestId("pulse-in-book-pill");
      expect(hkPill).toHaveAttribute("href", "/portfolio");
      expect(hkPill).toHaveTextContent("In Book · 1,000 sh");
      expect(hkPill).toHaveTextContent("-2.9%");
      expect(within(hkPill).getByTestId("pulse-in-book-pnl")).toHaveAttribute(
        "data-pnl-polarity",
        "negative",
      );

      // Clicking pill closes the drawer cleanly for navigation
      fireEvent.click(hkPill);
      expect(onClose).toHaveBeenCalledTimes(1);

      // Unheld ticker omits In Book pill cleanly
      view.rerender(
        <InstantThesisPulseModal
          ticker="MSFT"
          cards={[msftCard]}
          onClose={onClose}
        />,
      );
      expect(
        within(drawer).queryByTestId("pulse-in-book-pill"),
      ).not.toBeInTheDocument();
    } finally {
      clearPortfolioState();
    }
  });

  it("arms protective stop from Key Levels Strip (below for bullish, above for bearish short with stop > spot), plays desk audio arm/tick cues, syncs live with level-alerts-store, and contains zero al-glass", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      const nvdaCard = makeCard("NVDA", 1, "BULLISH", 4, {
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            current_price: 196.4,
            support_level: 186.34,
            resistance_level: 207.2,
          },
        ],
      });
      const tslaBearCard = makeCard("TSLA", 1, "BEARISH", 4, {
        price_snapshot: [{ ticker: "TSLA", price: 250.0, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "TSLA",
            current_price: 250.0,
            support_level: 265.0,
          },
        ],
      });

      const onNavigateTicker = vi.fn();
      const onToggleReviewed = vi.fn();
      const onClose = vi.fn();

      const view = render(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[nvdaCard, tslaBearCard]}
          tickerQueue={["NVDA", "TSLA"]}
          reviewedTickers={new Set()}
          onToggleReviewed={onToggleReviewed}
          onNavigateTicker={onNavigateTicker}
          onClose={onClose}
        />,
      );

      const drawer = screen.getByTestId("instant-brief-drawer");
      expect(drawer.innerHTML).not.toContain("al-glass");

      const levelsStrip = within(drawer).getByTestId(
        "instant-brief-price-levels",
      );
      const armStopBtn = within(levelsStrip).getByTestId("pulse-arm-stop-btn");
      expect(armStopBtn).toHaveClass("print:hidden");
      expect(armStopBtn).toHaveTextContent("Arm Stop");
      expect(armStopBtn).toHaveAttribute("aria-pressed", "false");
      expect(armStopBtn).toHaveAttribute("data-direction", "below");

      // 1-click Arm Stop -> persists stop alert into level-alerts-store, plays "arm", flips emerald
      fireEvent.click(armStopBtn);

      expect(soundSpy).toHaveBeenCalledWith("arm");
      expect(armStopBtn).toHaveTextContent("✓ Stop Armed");
      expect(armStopBtn).toHaveAttribute("aria-pressed", "true");
      expect(armStopBtn).toHaveAttribute("data-armed", "true");
      expect(armStopBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(armStopBtn.style.color).toBe("var(--al-green-fg)");

      const storedAfterNvda = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(storedAfterNvda).toHaveLength(1);
      expect(storedAfterNvda[0]).toMatchObject({
        id: "NVDA:stop",
        ticker: "NVDA",
        kind: "stop",
        price: 186.34,
        direction: "below",
        currencyPrefix: "$",
        armedSpot: 196.4,
      });

      // Live sync: removing alert externally immediately reverts button to Arm Stop
      act(() => {
        removeLevelAlert("NVDA:stop");
      });
      expect(armStopBtn).toHaveTextContent("Arm Stop");
      expect(armStopBtn).toHaveAttribute("aria-pressed", "false");

      // Subtle opt-in "tick" sound cues on Mark Reviewed, Next/Prev, and Copy 30s Brief
      soundSpy.mockClear();
      fireEvent.click(
        within(drawer).getByTestId("instant-brief-mark-reviewed"),
      );
      expect(onToggleReviewed).toHaveBeenCalledWith("NVDA");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      soundSpy.mockClear();
      fireEvent.click(
        within(drawer).getByRole("button", { name: "Next stock in brief" }),
      );
      expect(onNavigateTicker).toHaveBeenCalledWith("TSLA");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      soundSpy.mockClear();
      fireEvent.click(
        within(drawer).getByRole("button", { name: "Previous stock in brief" }),
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");

      soundSpy.mockClear();
      fireEvent.click(within(drawer).getByTestId("instant-brief-copy"));
      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledTimes(1);
        expect(soundSpy).toHaveBeenCalledWith("tick");
      });

      // Bearish short with stop > spot arms with direction: "above"
      soundSpy.mockClear();
      view.rerender(
        <InstantThesisPulseModal
          ticker="TSLA"
          cards={[nvdaCard, tslaBearCard]}
          tickerQueue={["NVDA", "TSLA"]}
          reviewedTickers={new Set()}
          onToggleReviewed={onToggleReviewed}
          onNavigateTicker={onNavigateTicker}
          onClose={onClose}
        />,
      );

      const tslaArmStopBtn = within(drawer).getByTestId("pulse-arm-stop-btn");
      expect(tslaArmStopBtn).toHaveAttribute("data-direction", "above");
      fireEvent.click(tslaArmStopBtn);

      expect(soundSpy).toHaveBeenCalledWith("arm");
      expect(tslaArmStopBtn).toHaveTextContent("✓ Stop Armed");
      const storedAfterTsla = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(storedAfterTsla[0]).toMatchObject({
        id: "TSLA:stop",
        ticker: "TSLA",
        kind: "stop",
        price: 265,
        direction: "above",
        armedSpot: 250,
      });
    } finally {
      soundSpy.mockRestore();
      clearAllLevelAlerts();
    }
  });

  it("displays live Price Alerts summary row in MobileNav with armed/triggered counts, Portfolio & Trade Plan jump links, and zero al-glass", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766270000,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["ai"],
          price: 180.0, // <= 186.34 stop -> triggered!
          change_1d_pct: -2.1,
          change_1w_pct: -1.4,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["ai"],
          price: 430.0, // > 400.0 stop -> watching
          change_1d_pct: 0.5,
          change_1w_pct: 1.2,
          volume: 18_000_000,
          error: null,
        },
      ],
    });

    try {
      render(<MobileNav />);

      // Open drawer with 0 alerts armed
      fireEvent.click(
        screen.getByRole("button", { name: /open navigation menu/i }),
      );
      const drawer = document.getElementById("mobile-nav-drawer");
      expect(drawer).not.toBeNull();
      expect(drawer!.innerHTML).not.toContain("al-glass");
      expect(drawer!.innerHTML).not.toContain("backdrop-blur");

      const summary = within(drawer!).getByTestId("mobile-nav-alerts-summary");
      expect(summary).toHaveTextContent("Price Alerts");
      expect(
        within(summary).getByTestId("mobile-nav-alerts-summary-count"),
      ).toHaveTextContent("0 armed");
      expect(
        within(summary).queryByTestId("mobile-nav-alerts-portfolio-jump"),
      ).not.toBeInTheDocument();

      // Arm 2 stops -> summary updates live, renders Portfolio / Trade Plan quick-jump links, and evaluates triggered quote (NVDA @ $180 <= $186.34)
      act(() => {
        upsertSingleLevelAlert({
          id: "MSFT:stop",
          ticker: "MSFT",
          kind: "stop",
          label: "Hard Stop",
          price: 400.0,
          direction: "below",
          currencyPrefix: "$",
          armedSpot: 430.0,
        });
        upsertSingleLevelAlert({
          id: "NVDA:stop",
          ticker: "NVDA",
          kind: "stop",
          label: "Hard Stop",
          price: 186.34,
          direction: "below",
          currencyPrefix: "$",
          armedSpot: 196.4,
        });
      });

      await waitFor(() => {
        expect(
          within(summary).getByTestId("mobile-nav-alerts-summary-count"),
        ).toHaveTextContent("2 armed · 1 triggered");
      });

      expect(
        within(summary).getByTestId("mobile-nav-alerts-portfolio-jump"),
      ).toHaveAttribute("href", "/portfolio");

      // Trade Plan quick-jump points directly to the top urgent alert ticker
      expect(
        within(summary).getByTestId("mobile-nav-alerts-trade-plan-jump"),
      ).toHaveAttribute(
        "href",
        "/tickers?ticker=NVDA#trade-discipline-planner",
      );

      // Clicking Portfolio quick-jump closes the mobile drawer cleanly
      fireEvent.click(
        within(summary).getByTestId("mobile-nav-alerts-portfolio-jump"),
      );
      expect(document.getElementById("mobile-nav-drawer")).toBeNull();
    } finally {
      clearAllLevelAlerts();
    }
  });
});

describe("Cycle 106 Track 106C — CommuteBriefPanel Personal In Book & Note Overlay + My Book & Notes Quick-Filter", () => {
  function buildPersonalBriefCards(): SignalCard[] {
    return buildCrossMarketCards().map((card) => ({
      ...card,
      price_snapshot: [
        {
          ticker: card.ticker,
          price: 100,
          currency: card.ticker.endsWith(".HK") ? "HKD" : "USD",
        },
      ],
      technical_snapshot: [
        {
          ticker: card.ticker,
          current_price: 100,
          support_level: 92,
          resistance_level: 118,
        },
      ],
    }));
  }

  it("keeps commute-filter-personal and per-row personal badges hidden when portfolio & notes are empty", () => {
    const cards = buildPersonalBriefCards();
    render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

    const panel = screen.getByTestId("commute-brief-panel");
    expect(
      within(panel).queryByTestId("commute-filter-personal"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-in-book-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-note-badge-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-in-book-0700.HK"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-note-badge-0700.HK"),
    ).not.toBeInTheDocument();
  });

  it("displays compact emerald In Book and brushed-gold Note micro-badges with tooltips across US & HKEX tickers (including normalized HKEX codes) and zero nested interactive elements", () => {
    upsertPortfolioHolding({
      ticker: "nvda",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 1000,
      avgCost: 352.0,
      currency: "HKD",
    });
    saveTickerNote("NVDA", "Add on pullback near SMA20; trim above $210");
    saveTickerNote("9988", "Watch HKEX cloud margin inflection before adding");

    const cards = buildPersonalBriefCards();
    render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

    const panel = screen.getByTestId("commute-brief-panel");

    // NVDA (US): owned AND noted
    const nvdaRow = within(panel).getByTestId("commute-row-NVDA");
    const nvdaInBook = within(nvdaRow).getByTestId("commute-in-book-NVDA");
    expect(nvdaInBook).toHaveTextContent("In Book · 15 sh");
    expect(nvdaInBook.className).toContain("border-emerald-500/35");
    expect(nvdaInBook.className).toContain("bg-emerald-50");
    expect(nvdaInBook.className).toContain("text-emerald-800");
    expect(nvdaInBook.className).toContain("dark:border-emerald-400/35");
    expect(nvdaInBook.className).toContain("dark:bg-[#0f2922]");
    expect(nvdaInBook.className).toContain("dark:text-emerald-200");

    const nvdaNote = within(nvdaRow).getByTestId("commute-note-badge-NVDA");
    expect(nvdaNote).toHaveTextContent("Note");
    expect(nvdaNote).toHaveAttribute(
      "title",
      "Add on pullback near SMA20; trim above $210",
    );
    expect(nvdaNote.className).toContain("border-[var(--al-gold)]");
    expect(nvdaNote.className).toContain("bg-[#fef9eb]");
    expect(nvdaNote.className).toContain("text-[#7c5a00]");
    expect(nvdaNote.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaNote.className).toContain("dark:text-[#f5d57a]");

    // 0700.HK (HKEX): owned via "700.hk" normalized to "0700.HK", formatted with thousands separator, no note
    const tencentRow = within(panel).getByTestId("commute-row-0700.HK");
    const tencentInBook = within(tencentRow).getByTestId(
      "commute-in-book-0700.HK",
    );
    expect(tencentInBook).toHaveTextContent("In Book · 1,000 sh");
    expect(
      within(tencentRow).queryByTestId("commute-note-badge-0700.HK"),
    ).not.toBeInTheDocument();

    // 9988.HK (HKEX): noted via bare "9988" normalized to "9988.HK", not owned
    const babaRow = within(panel).getByTestId("commute-row-9988.HK");
    expect(
      within(babaRow).queryByTestId("commute-in-book-9988.HK"),
    ).not.toBeInTheDocument();
    const babaNote = within(babaRow).getByTestId("commute-note-badge-9988.HK");
    expect(babaNote).toHaveTextContent("Note");
    expect(babaNote).toHaveAttribute(
      "title",
      "Watch HKEX cloud margin inflection before adding",
    );

    // Unheld & unnoted rows stay clutter-free
    const msftRow = within(panel).getByTestId("commute-row-MSFT");
    expect(
      within(msftRow).queryByTestId("commute-in-book-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      within(msftRow).queryByTestId("commute-note-badge-MSFT"),
    ).not.toBeInTheDocument();

    // Zero nested <a><button> or <button><a> anywhere inside CommuteBriefPanel
    expect(panel.querySelectorAll("a button, button a")).toHaveLength(0);
  });

  it("renders My Book & Notes (N) deduplicating rows that are both owned and noted and recalculates across market scopes", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Hold through Blackwell ramp");
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352.0,
      currency: "HKD",
    });
    saveTickerNote("9988.HK", "Check HKEX buyback pace");

    const cards = buildPersonalBriefCards();
    render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

    const panel = screen.getByTestId("commute-brief-panel");
    // Combined US + HKEX: NVDA (both owned+noted -> counted once) + 0700.HK + 9988.HK = 3
    const personalBtn = within(panel).getByTestId("commute-filter-personal");
    expect(personalBtn).toHaveTextContent("My Book & Notes (3)");

    // Switch scope to US Only -> only NVDA matches => My Book & Notes (1)
    fireEvent.click(within(panel).getByTestId("commute-scope-active"));
    expect(
      within(panel).getByTestId("commute-filter-personal"),
    ).toHaveTextContent("My Book & Notes (1)");

    // Switch back to US + HKEX -> My Book & Notes (3)
    fireEvent.click(within(panel).getByTestId("commute-scope-combined"));
    expect(
      within(panel).getByTestId("commute-filter-personal"),
    ).toHaveTextContent("My Book & Notes (3)");
  });

  it("filters strictly to owned/noted rows with tick desk sound, high-contrast brushed-gold active & solid neutral inactive styling (no .al-chip-btn, print:hidden), and scopes Copy 60s Brief", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 20,
        avgCost: 140.0,
        currency: "USD",
      });
      saveTickerNote("1299.HK", "Monitor Asia NBV growth cadence");

      const cards = buildPersonalBriefCards();
      render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

      const panel = screen.getByTestId("commute-brief-panel");
      const personalBtn = within(panel).getByTestId("commute-filter-personal");

      // Inactive state: print:hidden, never .al-chip-btn, solid neutral surface
      expect(personalBtn).toHaveClass("print:hidden");
      expect(personalBtn.className).not.toContain("al-chip-btn");
      expect(personalBtn.className).toContain("bg-white");
      expect(personalBtn.className).toContain("dark:bg-[#161e2e]");
      expect(personalBtn).toHaveAttribute("aria-pressed", "false");
      expect(personalBtn).toHaveAttribute("data-active", "false");
      expect(personalBtn).toHaveTextContent("My Book & Notes (2)");

      // Activate personal filter -> plays "tick", applies brushed-gold active classes, filters rows strictly to NVDA & 1299.HK
      fireEvent.click(personalBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(personalBtn).toHaveAttribute("aria-pressed", "true");
      expect(personalBtn).toHaveAttribute("data-active", "true");
      expect(personalBtn.className).toContain("border-[var(--al-gold)]");
      expect(personalBtn.className).toContain("bg-[#fef9eb]");
      expect(personalBtn.className).toContain("text-[#7c5a00]");
      expect(personalBtn.className).toContain("dark:bg-[#241d0c]");
      expect(personalBtn.className).toContain("dark:text-[#f5d57a]");
      expect(personalBtn.className).not.toContain("al-chip-btn");

      expect(
        within(panel).getByTestId("commute-row-NVDA"),
      ).toBeInTheDocument();
      expect(
        within(panel).getByTestId("commute-row-1299.HK"),
      ).toBeInTheDocument();
      expect(
        within(panel).queryByTestId("commute-row-MSFT"),
      ).not.toBeInTheDocument();
      expect(
        within(panel).queryByTestId("commute-row-LLY"),
      ).not.toBeInTheDocument();
      expect(
        within(panel).queryByTestId("commute-row-0700.HK"),
      ).not.toBeInTheDocument();
      expect(
        within(panel).queryByTestId("commute-row-9988.HK"),
      ).not.toBeInTheDocument();

      // Print masthead & Copy 60s Brief reflect My Book & Notes scope
      expect(
        within(panel).getByTestId("commute-print-active-filter"),
      ).toHaveTextContent("Filter: My Book & Notes");

      fireEvent.click(
        within(panel).getByRole("button", { name: /Copy 60s Brief/i }),
      );
      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledTimes(1);
      });
      const copied = writeTextMock.mock.calls[0]?.[0] as string;
      expect(copied).toContain("My Book & Notes (2)");
      expect(copied).toContain("NVDA (NVIDIA)");
      expect(copied).toContain("1299.HK (AIA 友邦)");
      expect(copied).not.toContain("MSFT (Microsoft)");

      // Clicking again plays "tick" and toggles back to All rows
      soundSpy.mockClear();
      fireEvent.click(personalBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(personalBtn).toHaveAttribute("aria-pressed", "false");
      expect(
        within(panel).getByTestId("commute-row-MSFT"),
      ).toBeInTheDocument();
      expect(
        within(panel).getByTestId("commute-row-0700.HK"),
      ).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("seamlessly falls back to All when holdings and notes are cleared live (or scope changes to 0 matches) while personal filter is selected", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 300,
      avgCost: 360.0,
      currency: "HKD",
    });
    saveTickerNote("9988.HK", "Wait for earnings clarity");

    const cards = buildPersonalBriefCards();
    render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

    const panel = screen.getByTestId("commute-brief-panel");
    const triageGroup = within(panel).getByRole("group", {
      name: /action triage buckets/i,
    });

    // Activate My Book & Notes (2) -> shows only 0700.HK & 9988.HK
    fireEvent.click(within(panel).getByTestId("commute-filter-personal"));
    expect(
      within(panel).getByTestId("commute-row-0700.HK"),
    ).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-9988.HK"),
    ).toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();

    // Switching scope to US Only (0 personal matches) falls back seamlessly to All US rows & hides pill
    fireEvent.click(within(panel).getByTestId("commute-scope-active"));
    expect(
      within(panel).queryByTestId("commute-filter-personal"),
    ).not.toBeInTheDocument();
    expect(
      within(triageGroup).getByRole("button", { name: /^All 3$/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-MSFT")).toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-LLY")).toBeInTheDocument();

    // Switch back to US + HKEX, re-verify personal filter, then clear portfolio & notes live
    fireEvent.click(within(panel).getByTestId("commute-scope-combined"));
    if (
      within(panel)
        .getByTestId("commute-filter-personal")
        .getAttribute("aria-pressed") !== "true"
    ) {
      fireEvent.click(within(panel).getByTestId("commute-filter-personal"));
    }
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();

    act(() => {
      clearPortfolioState();
      removeTickerNote("9988.HK");
    });

    // Filter pill unmounts, effectiveFilter falls back to "all", and all 6 cross-market rows render cleanly
    expect(
      within(panel).queryByTestId("commute-filter-personal"),
    ).not.toBeInTheDocument();
    expect(
      within(triageGroup).getByRole("button", { name: /^All 6$/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-0700.HK"),
    ).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-9988.HK"),
    ).toBeInTheDocument();
  });

  it("maintains zero .al-glass classes and zero duplicate checkmarks when personal overlay and filter are active", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135.0,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Core AI infrastructure compounder");

    const cards = buildPersonalBriefCards();
    render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={new Set(["NVDA"])}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    fireEvent.click(within(panel).getByTestId("commute-filter-personal"));

    // Permanent CI guard: zero .al-glass anywhere in rendered HTML
    expect(panel.innerHTML).not.toContain("al-glass");

    // Verify reviewed check pill does not duplicate checkmarks
    const nvdaRow = within(panel).getByTestId("commute-row-NVDA");
    const checkBadge = within(nvdaRow).getByTestId("commute-reviewed-check");
    expect(checkBadge.textContent?.trim()).toBe("✓");
    expect(checkBadge.querySelector("svg")).toBeNull();
  });
});

describe("Cycle 128 Track 128B — CommuteBriefPanel Unreviewed Triage Filter & 1-Click Row Pin Toggle", () => {
  function buildTrack128BCards(): SignalCard[] {
    return buildCrossMarketCards().map((card) => ({
      ...card,
      price_snapshot: [
        {
          ticker: card.ticker,
          price: 100,
          currency: card.ticker.endsWith(".HK") ? "HKD" : "USD",
        },
      ],
      technical_snapshot: [
        {
          ticker: card.ticker,
          current_price: 100,
          support_level: 92,
          resistance_level: 118,
        },
      ],
    }));
  }

  it("hides commute-unreviewed-filter-btn at 0% and 100% reviewed and renders accurate Unreviewed (N) count when partially triaged", () => {
    const cards = buildTrack128BCards();
    const view = render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={new Set()}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    expect(
      within(panel).queryByTestId("commute-unreviewed-filter-btn"),
    ).not.toBeInTheDocument();

    // 2 of 6 rows reviewed -> Unreviewed (4) appears cleanly
    view.rerender(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={new Set(["NVDA", "0700.HK"])}
      />,
    );
    const unreviewedBtn = within(panel).getByTestId(
      "commute-unreviewed-filter-btn",
    );
    expect(unreviewedBtn).toHaveTextContent("Unreviewed (4)");
    expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(unreviewedBtn).toHaveAttribute("data-active", "false");
    expect(unreviewedBtn).toHaveClass("print:hidden");
    expect(unreviewedBtn.className).toContain("bg-white");
    expect(unreviewedBtn.className).toContain("dark:bg-[#161e2e]");

    // 6 of 6 rows reviewed (100%) -> Unreviewed filter disappears cleanly
    view.rerender(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={
          new Set(["NVDA", "MSFT", "LLY", "0700.HK", "9988.HK", "1299.HK"])
        }
      />,
    );
    expect(
      within(panel).queryByTestId("commute-unreviewed-filter-btn"),
    ).not.toBeInTheDocument();
  });

  it("toggles commute-unreviewed-filter-btn ON/OFF, filters out reviewed rows, applies brushed-gold active styling, and plays tick desk audio", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    try {
      const cards = buildTrack128BCards();
      render(
        <CommuteBriefPanel
          cards={cards}
          activeMarket="us"
          reviewedTickers={new Set(["NVDA", "0700.HK"])}
        />,
      );

      const panel = screen.getByTestId("commute-brief-panel");
      const btn = within(panel).getByTestId("commute-unreviewed-filter-btn");
      expect(btn).toHaveTextContent("Unreviewed (4)");

      // Toggle ON -> filters out NVDA & 0700.HK, applies Light & Dark brushed-gold active pill classes, plays tick
      fireEvent.click(btn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(btn).toHaveAttribute("aria-pressed", "true");
      expect(btn).toHaveAttribute("data-active", "true");
      expect(btn.className).toContain("border-[var(--al-gold)]");
      expect(btn.className).toContain("bg-[#fef9eb]");
      expect(btn.className).toContain("text-[#7c5a00]");
      expect(btn.className).toContain("dark:bg-[#241d0c]");
      expect(btn.className).toContain("dark:text-[#f5d57a]");

      expect(
        within(panel).queryByTestId("commute-row-NVDA"),
      ).not.toBeInTheDocument();
      expect(
        within(panel).queryByTestId("commute-row-0700.HK"),
      ).not.toBeInTheDocument();
      expect(within(panel).getByTestId("commute-row-MSFT")).toBeInTheDocument();
      expect(within(panel).getByTestId("commute-row-LLY")).toBeInTheDocument();
      expect(
        within(panel).getByTestId("commute-row-9988.HK"),
      ).toBeInTheDocument();
      expect(
        within(panel).getByTestId("commute-row-1299.HK"),
      ).toBeInTheDocument();

      // Toggle OFF -> plays tick and restores reviewed rows cleanly
      soundSpy.mockClear();
      fireEvent.click(btn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("data-active", "false");
      expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();
      expect(
        within(panel).getByTestId("commute-row-0700.HK"),
      ).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("composes commute-unreviewed-filter-btn cleanly with triage bucket tabs and My Book & Notes and offers clean recovery when a bucket is 100% reviewed", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 12,
      avgCost: 130,
      currency: "USD",
    });
    saveTickerNote("1299.HK", "Track HKEX NBV momentum");

    const cards = buildTrack128BCards();
    render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={new Set(["NVDA", "LLY"])}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const triageGroup = within(panel).getByRole("group", {
      name: /action triage buckets/i,
    });

    // Enable Unreviewed (4)
    fireEvent.click(
      within(panel).getByTestId("commute-unreviewed-filter-btn"),
    );

    // Compose with Action / Review -> hides reviewed NVDA (action) and LLY (watch); shows unreviewed Action rows
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Action \/ Review/i }),
    );
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-row-LLY"),
    ).not.toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-MSFT")).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-0700.HK"),
    ).toBeInTheDocument();

    // Compose with My Book & Notes -> NVDA is owned+reviewed (hidden), 1299.HK is noted+unreviewed (visible)
    fireEvent.click(within(panel).getByTestId("commute-filter-personal"));
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-1299.HK"),
    ).toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-row-MSFT"),
    ).not.toBeInTheDocument();

    // Compose with Watch Levels where the only Watch row (LLY) is reviewed -> calm empty state + Show Reviewed Too recovery
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Watch Levels/i }),
    );
    expect(within(panel).getByTestId("commute-empty-state")).toHaveTextContent(
      "All setups in this bucket have been reviewed today.",
    );
    fireEvent.click(
      within(panel).getByTestId("commute-unreviewed-show-all-btn"),
    );
    expect(within(panel).getByTestId("commute-row-LLY")).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-unreviewed-filter-btn"),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("recalculates Unreviewed (N) across US Only vs US + HKEX scopes and auto-resets cleanly when scope hits 100% reviewed", () => {
    const cards = buildTrack128BCards();
    render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={new Set(["NVDA", "MSFT", "LLY"])}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    // Combined scope: 3 US reviewed, 3 HKEX unreviewed -> Unreviewed (3)
    const btn = within(panel).getByTestId("commute-unreviewed-filter-btn");
    expect(btn).toHaveTextContent("Unreviewed (3)");

    fireEvent.click(btn);
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-0700.HK"),
    ).toBeInTheDocument();

    // Switch to US Only -> all 3 US rows are reviewed (100%) -> Unreviewed button disappears and all 3 US rows render
    fireEvent.click(within(panel).getByTestId("commute-scope-active"));
    expect(
      within(panel).queryByTestId("commute-unreviewed-filter-btn"),
    ).not.toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-MSFT")).toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-LLY")).toBeInTheDocument();
  });

  it("auto-resets commute-unreviewed-filter-btn cleanly when reviewed state clears to 0% or reaches 100% (both prop-driven and live Reset store flow)", () => {
    const cards = buildTrack128BCards();
    const view = render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={new Set(["NVDA"])}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    fireEvent.click(
      within(panel).getByTestId("commute-unreviewed-filter-btn"),
    );
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();

    // Clearing reviewedTickers to 0% auto-resets derived filter & restores all 6 rows cleanly
    view.rerender(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={new Set()}
      />,
    );
    expect(
      within(panel).queryByTestId("commute-unreviewed-filter-btn"),
    ).not.toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();

    // Reaching 100% reviewed while filter active auto-resets & shows all 6 rows cleanly
    view.rerender(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={new Set(["NVDA"])}
      />,
    );
    const btnAgain = within(panel).getByTestId("commute-unreviewed-filter-btn");
    if (btnAgain.getAttribute("aria-pressed") !== "true") {
      fireEvent.click(btnAgain);
    }
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();

    view.rerender(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={
          new Set(["NVDA", "MSFT", "LLY", "0700.HK", "9988.HK", "1299.HK"])
        }
      />,
    );
    expect(
      within(panel).queryByTestId("commute-unreviewed-filter-btn"),
    ).not.toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    view.unmount();

    // Live useCommuteReviewed store flow + Reset button
    const storageKey = getCommuteReviewedStorageKey();
    window.localStorage.setItem(storageKey, JSON.stringify(["NVDA"]));
    window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));

    render(<CommuteBriefPanel cards={cards} activeMarket="us" />);
    const storePanel = screen.getByTestId("commute-brief-panel");
    const storeUnreviewedBtn = within(storePanel).getByTestId(
      "commute-unreviewed-filter-btn",
    );
    expect(storeUnreviewedBtn).toHaveTextContent("Unreviewed (5)");
    fireEvent.click(storeUnreviewedBtn);
    expect(
      within(storePanel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();

    const summary = within(storePanel).getByTestId("commute-reviewed-summary");
    fireEvent.click(within(summary).getByRole("button", { name: "Reset" }));

    expect(
      within(storePanel).queryByTestId("commute-unreviewed-filter-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(storePanel).getByTestId("commute-row-NVDA"),
    ).toBeInTheDocument();

    // After Reset, reviewing a new ticker starts with Unreviewed filter OFF
    act(() => {
      window.localStorage.setItem(storageKey, JSON.stringify(["MSFT"]));
      window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
    });
    expect(
      within(storePanel).getByTestId("commute-unreviewed-filter-btn"),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("toggles US and HKEX rows into pinned-tickers-store via commute-row-pin-{ticker} with brushed-gold active styling, filled Star, aria-pressed, and tick sound", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    try {
      const cards = buildTrack128BCards();
      render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

      const panel = screen.getByTestId("commute-brief-panel");
      const nvdaPinBtn = within(panel).getByTestId("commute-row-pin-NVDA");
      const hkPinBtn = within(panel).getByTestId("commute-row-pin-0700.HK");

      // Initial unpinned state
      expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "false");
      expect(nvdaPinBtn).toHaveAttribute("data-pinned", "false");
      expect(nvdaPinBtn).toHaveAttribute("aria-label", "Pin NVDA");
      expect(nvdaPinBtn).toHaveTextContent("Pin");
      expect(nvdaPinBtn).toHaveClass("print:hidden");
      expect(nvdaPinBtn.className).toContain("bg-white");
      expect(nvdaPinBtn.className).toContain("dark:bg-[#161e2e]");
      const nvdaStarBefore = nvdaPinBtn.querySelector("svg");
      expect(nvdaStarBefore).not.toBeNull();
      expect(nvdaStarBefore?.getAttribute("class") ?? "").not.toContain(
        "fill-current",
      );

      // Pin NVDA (US)
      fireEvent.click(nvdaPinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual(["NVDA"]);
      expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "true");
      expect(nvdaPinBtn).toHaveAttribute("data-pinned", "true");
      expect(nvdaPinBtn).toHaveAttribute("aria-label", "Unpin NVDA");
      expect(nvdaPinBtn).toHaveTextContent("Pinned");
      expect(nvdaPinBtn.className).toContain("border-[var(--al-gold)]");
      expect(nvdaPinBtn.className).toContain("bg-[#fef9eb]");
      expect(nvdaPinBtn.className).toContain("text-[#7c5a00]");
      expect(nvdaPinBtn.className).toContain("dark:bg-[#241d0c]");
      expect(nvdaPinBtn.className).toContain("dark:text-[#f5d57a]");
      expect(
        nvdaPinBtn.querySelector("svg")?.getAttribute("class") ?? "",
      ).toContain("fill-current");

      // Pin 0700.HK (HKEX)
      soundSpy.mockClear();
      fireEvent.click(hkPinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual(["0700.HK", "NVDA"]);
      expect(hkPinBtn).toHaveAttribute("aria-pressed", "true");
      expect(hkPinBtn).toHaveAttribute("data-pinned", "true");
      expect(hkPinBtn).toHaveAttribute("aria-label", "Unpin 0700.HK");
      expect(hkPinBtn).toHaveTextContent("Pinned");
      expect(
        hkPinBtn.querySelector("svg")?.getAttribute("class") ?? "",
      ).toContain("fill-current");

      // Unpin NVDA
      soundSpy.mockClear();
      fireEvent.click(nvdaPinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual(["0700.HK"]);
      expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "false");
      expect(nvdaPinBtn).toHaveAttribute("data-pinned", "false");
      expect(nvdaPinBtn).toHaveAttribute("aria-label", "Pin NVDA");
      expect(nvdaPinBtn).toHaveTextContent("Pin");
      expect(
        nvdaPinBtn.querySelector("svg")?.getAttribute("class") ?? "",
      ).not.toContain("fill-current");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("syncs commute-row-pin-{ticker} live across external togglePinnedTicker and clearPinnedTickers updates including canonical HKEX codes", () => {
    const cards = buildTrack128BCards();
    render(<CommuteBriefPanel cards={cards} activeMarket="us" />);

    const panel = screen.getByTestId("commute-brief-panel");
    const msftPinBtn = within(panel).getByTestId("commute-row-pin-MSFT");
    const hkPinBtn = within(panel).getByTestId("commute-row-pin-0700.HK");

    expect(msftPinBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkPinBtn).toHaveAttribute("aria-pressed", "false");

    // External store updates (including unpadded HKEX shorthand "700") reflect live
    act(() => {
      togglePinnedTicker("MSFT");
      togglePinnedTicker("700");
    });

    expect(msftPinBtn).toHaveAttribute("aria-pressed", "true");
    expect(msftPinBtn).toHaveAttribute("data-pinned", "true");
    expect(msftPinBtn).toHaveTextContent("Pinned");
    expect(hkPinBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkPinBtn).toHaveAttribute("data-pinned", "true");
    expect(hkPinBtn).toHaveTextContent("Pinned");

    // Clicking Unpin on 0700.HK cleanly removes the canonical match ("700") from storage
    fireEvent.click(hkPinBtn);
    expect(readPinnedTickers()).toEqual(["MSFT"]);
    expect(hkPinBtn).toHaveAttribute("aria-pressed", "false");

    // Clearing store reverts MSFT live
    act(() => {
      clearPinnedTickers();
    });
    expect(msftPinBtn).toHaveAttribute("aria-pressed", "false");
    expect(msftPinBtn).toHaveAttribute("data-pinned", "false");
  });

  it("clicks commute-row-pin-{ticker} without triggering nested link navigation or onQuickBrief and preserves zero nested interactive elements", () => {
    const onQuickBrief = vi.fn();
    const cards = buildTrack128BCards();
    render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        onQuickBrief={onQuickBrief}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const pinBtn = within(panel).getByTestId("commute-row-pin-NVDA");

    fireEvent.click(pinBtn);
    expect(readPinnedTickers()).toEqual(["NVDA"]);
    expect(onQuickBrief).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();

    // Ensure button is never inside a link and contains no link
    expect(pinBtn.closest("a")).toBeNull();
    expect(panel.querySelectorAll("a button, button a")).toHaveLength(0);
  });

  it("enforces strict UI craft standards across Unreviewed filter and Pin controls (print:hidden, zero al-glass, zero backdrop-blur, zero duplicate checkmarks, mobile max-w-full safety)", () => {
    const cards = buildTrack128BCards();
    togglePinnedTicker("MSFT");
    render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        reviewedTickers={new Set(["NVDA"])}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const unreviewedBtn = within(panel).getByTestId(
      "commute-unreviewed-filter-btn",
    );
    fireEvent.click(unreviewedBtn);

    const msftPinBtn = within(panel).getByTestId("commute-row-pin-MSFT");

    // Print safety & responsive bounds
    expect(unreviewedBtn).toHaveClass("print:hidden");
    expect(unreviewedBtn).toHaveClass("al-print-hide");
    expect(unreviewedBtn).toHaveClass("max-w-full");
    expect(msftPinBtn).toHaveClass("print:hidden");
    expect(msftPinBtn).toHaveClass("al-print-hide");
    expect(msftPinBtn).toHaveClass("max-w-full");

    // Zero .al-glass, zero backdrop-blur, zero .al-chip-btn on brushed-gold pills
    expect(panel.innerHTML).not.toContain("al-glass");
    expect(panel.innerHTML).not.toContain("backdrop-blur");
    expect(unreviewedBtn.className).not.toContain("al-chip-btn");
    expect(msftPinBtn.className).not.toContain("al-chip-btn");
  });
});
