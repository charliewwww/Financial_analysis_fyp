/**
 * Cycle 196 — Track 196A (224th Vitest Suite, 20 focused tests):
 * Radical Conciseness & Default Smart Pagination (`DEFAULT_VISIBLE_SIGNALS = 6`)
 * for `/signals` (`frontend/src/app/signals/page.tsx`).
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider } from "@/lib/market-context";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import * as SignalsPageModule from "@/app/signals/page";
import SignalsPage from "@/app/signals/page";
import type { AgentSummary, Signal, SignalCard } from "@/types/api";

const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();
const mockFetchSignalCard = vi.fn();
const mockFetchPerformance = vi.fn();
const mockFetchWatchlist = vi.fn();
const mockFetchMarketCatalysts = vi.fn();
const mockFetchMarketQuotes = vi.fn();
const mockFetchMarketRegime = vi.fn();
const mockFetchMarketFx = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/signals",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchPerformance: (...args: unknown[]) => mockFetchPerformance(...args),
  fetchWatchlist: (...args: unknown[]) => mockFetchWatchlist(...args),
  fetchMarketCatalysts: (...args: unknown[]) => mockFetchMarketCatalysts(...args),
  fetchMarketQuotes: (...args: unknown[]) => mockFetchMarketQuotes(...args),
  fetchMarketRegime: (...args: unknown[]) => mockFetchMarketRegime(...args),
  fetchMarketFx: (...args: unknown[]) => mockFetchMarketFx(...args),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
}));

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Value Analyst",
    description: "Fundamental valuation checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Momentum Analyst",
    description: "Trend momentum checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside stress checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

const TWELVE_TICKERS = [
  "NVDA",
  "MSFT",
  "AAPL",
  "AVGO",
  "META",
  "AMZN",
  "GOOGL",
  "AMD",
  "TSM",
  "LLY",
  "JPM",
  "ORCL",
] as const;

const TWELVE_SIGNALS: readonly Signal[] = [
  "BULLISH",
  "BULLISH",
  "BULLISH",
  "BULLISH",
  "BULLISH",
  "BULLISH",
  "BULLISH",
  "BULLISH",
  "NEUTRAL",
  "NEUTRAL",
  "BEARISH",
  "BEARISH",
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1001,
    ticker: "NVDA",
    run_id: "run-1001",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler rack deliveries accelerate datacenter growth.",
    key_catalyst: "CoWoS wafer capacity expands into Q4.",
    key_risk: "Close below $180 invalidates near-term breakout.",
    confidence: 0.86,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "Packaging ramp" },
    ],
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/nvda-10q",
        title: "Form 10-Q",
        domain: "sec.gov",
        verified: true,
        page_number: 14,
        retrieval_method: "page_index",
      },
    ],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-20T12:00:00Z",
    status: "published",
    ...overrides,
  };
}

function buildTwelveCardFixture(startId = 1001): SignalCard[] {
  return TWELVE_TICKERS.map((sym, idx) => {
    const filingBacked = idx < 5;
    return makeCard({
      id: startId + idx,
      ticker: sym,
      run_id: `run-${startId + idx}`,
      agent_id: (idx % 4) + 1,
      signal: TWELVE_SIGNALS[idx],
      conviction: idx % 2 === 0 ? 5 : 4,
      confidence: 0.8 + (idx % 5) * 0.03,
      one_line: `${sym} thesis improves on verified demand and margin discipline.`,
      key_catalyst: `${sym} quarterly orders beat consensus outlook.`,
      key_risk: `${sym} pullback below key moving average.`,
      supply_chain_impact: [{ ticker: "TSM", direction: "▲", reason: "Demand" }],
      sources: filingBacked
        ? [
            {
              id: `src-${startId + idx}`,
              url: `https://www.sec.gov/${sym.toLowerCase()}-10q`,
              title: `${sym} Form 10-Q`,
              domain: "sec.gov",
              verified: true,
              page_number: 12 + idx,
              retrieval_method: "page_index",
            },
          ]
        : [
            {
              id: `src-${startId + idx}`,
              url: `https://www.reuters.com/${sym.toLowerCase()}`,
              title: `${sym} Update`,
              domain: "reuters.com",
              verified: true,
              retrieval_method: "hybrid_rrf",
            },
          ],
      rag_metadata: {
        total_results: 1,
        page_index_hits: filingBacked ? 1 : 0,
        hybrid_hits: filingBacked ? 0 : 1,
        memory_hits: 0,
      },
      created_at: `2026-12-20T12:${String(59 - idx).padStart(2, "0")}:00Z`,
    });
  });
}

function countVisibleWords(root: HTMLElement): number {
  const clone = root.cloneNode(true) as HTMLElement;
  // Exclude screen-hidden nodes (e.g. print-only masthead `hidden print:block`, `sr-only`, `aria-hidden`).
  for (const el of Array.from(clone.querySelectorAll("*"))) {
    const cls = el.getAttribute("class") ?? "";
    const tokens = cls.split(/\s+/);
    if (
      tokens.includes("hidden") ||
      tokens.includes("sr-only") ||
      el.getAttribute("aria-hidden") === "true"
    ) {
      el.remove();
    }
  }
  const text = (clone.textContent ?? "").trim();
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

function renderSignalsPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <SignalsPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();

  const twelveCards = buildTwelveCardFixture();
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchSignalCard.mockResolvedValue(null);
  mockFetchPerformance.mockResolvedValue(null);
  mockFetchWatchlist.mockResolvedValue([]);
  mockFetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-20T12:00:00Z",
    items: [],
  });
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766232000,
    count: 0,
    rows: [],
  });
  mockFetchMarketRegime.mockResolvedValue(null);
  mockFetchMarketFx.mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-20T12:00:00Z",
    source: "yfinance",
    cached: true,
  });
  mockFetchSignals.mockResolvedValue({
    items: twelveCards,
    total: twelveCards.length,
    page: 1,
    page_size: 12,
  });
});

afterEach(() => {
  cleanup();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Concise Header & Copy Diet (3 tests) ──────────────────────────────────

describe("SignalsPage concise header & copy diet (Cycle 196A)", () => {
  // 1
  it("renders concise 6-word subtitle without verbose multi-sentence prose or redundant eyebrow/gold pill while keeping core controls intact", async () => {
    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    expect(
      screen.getByRole("heading", { level: 1, name: "Signal Evidence Library" }),
    ).toBeInTheDocument();

    const subtitle = screen.getByTestId("signals-header-subtitle");
    const subtitleText = subtitle.textContent?.trim() ?? "";
    expect(subtitleText).toBe("Published analyst verdicts with cited sources.");
    const subtitleWordCount = subtitleText.split(/\s+/).filter(Boolean).length;
    expect(subtitleWordCount).toBeGreaterThanOrEqual(4);
    expect(subtitleWordCount).toBeLessThanOrEqual(7);

    // Verbose old header copy & redundant decorative badges are removed
    expect(
      screen.queryByText(/Every published signal card keeps/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/^Evidence library$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^auditable cards$/i)).not.toBeInTheDocument();

    // Core navigation & triage controls remain intact
    expect(screen.getByTestId("hub-sub-nav")).toBeInTheDocument();
    expect(screen.getByTestId("signals-market-scope")).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: /filter signals by direction/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Filter signals by ticker")).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: /signal view mode/i }),
    ).toBeInTheDocument();
  });

  // 2
  it("tightens Live Signal Pulse chips and summary caption without redundant page 1/1 or All signals clutter", async () => {
    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const pulseRegion = screen.getByRole("region", {
      name: /live signal pulse summary/i,
    });
    expect(pulseRegion).toHaveTextContent("Live Signal Pulse");
    expect(pulseRegion).toHaveTextContent("Avg Evidence");
    expect(pulseRegion).toHaveTextContent("Filings");
    expect(pulseRegion).not.toHaveTextContent("Verified Filings");
    expect(pulseRegion).not.toHaveTextContent("PageIndex");

    const caption = screen.getByTestId("signals-summary-caption");
    expect(caption).toHaveTextContent("US · 12 cards");
    expect(caption).not.toHaveTextContent("All signals");
    expect(caption).not.toHaveTextContent("page 1/1");
    expect(caption).not.toHaveTextContent("updated");
  });

  // 3
  it("cuts visible word count on a 12-card fixture by >50% vs 1,116-word baseline (strictly < 580 words on initial mount)", async () => {
    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // Default initial render slices to 6 cards
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);

    const initialVisibleWords = countVisibleWords(container);
    // Baseline BEFORE audit: 1,116 visible words -> target >50% reduction & strictly < 580 words
    expect(initialVisibleWords).toBeLessThan(580);
    expect(initialVisibleWords).toBeLessThan(Math.floor(1116 * 0.5));

    // Expanding to all 12 cards confirms slicing drove the major word reduction
    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(12);
    const expandedVisibleWords = countVisibleWords(container);
    expect(expandedVisibleWords).toBeGreaterThan(initialVisibleWords * 1.5);
  });
});

// ── 2. Smart Default Card Slicing & Brushed-Gold Toggle Bar (7 tests) ────────

describe("SignalsPage smart default slicing (DEFAULT_VISIBLE_SIGNALS = 6)", () => {
  // 4
  it("slices 12 loaded cards to top 6 by default and renders solid brushed-gold signals-pagination-slice-bar", async () => {
    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const slots = container.querySelectorAll('[data-testid^="signal-card-slot-"]');
    expect(slots).toHaveLength(6);
    expect(screen.getByTestId("signal-card-slot-1001")).toBeInTheDocument();
    expect(screen.getByTestId("signal-card-slot-1006")).toBeInTheDocument();
    expect(screen.queryByTestId("signal-card-slot-1007")).not.toBeInTheDocument();
    expect(screen.queryByTestId("signal-card-slot-1012")).not.toBeInTheDocument();

    const sliceBar = screen.getByTestId("signals-pagination-slice-bar");
    expect(sliceBar).toHaveClass("al-print-hide", "print:hidden");
    expect(sliceBar).toHaveTextContent("Showing 6 of 12");

    const toggleBtn = screen.getByTestId("signals-toggle-all-cards");
    expect(toggleBtn.tagName).toBe("BUTTON");
    expect(toggleBtn).toHaveAttribute("type", "button");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveAttribute("data-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show all 12 cards");
    expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("bg-[#fef9eb]");
    expect(toggleBtn.className).toContain("text-[#7c5a00]");
    expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
    expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");
  });

  // 5
  it("toggles between Show all 12 cards and Show top 6 with playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const sliceBar = screen.getByTestId("signals-pagination-slice-bar");
    const toggleBtn = screen.getByTestId("signals-toggle-all-cards");

    soundSpy.mockClear();
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(toggleBtn).toHaveAttribute("data-expanded", "true");
    expect(toggleBtn).toHaveTextContent("Show top 6");
    expect(sliceBar).toHaveTextContent("Showing 12 of 12");
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(12);
    expect(screen.getByTestId("signal-card-slot-1012")).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveAttribute("data-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show all 12 cards");
    expect(sliceBar).toHaveTextContent("Showing 6 of 12");
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);
    expect(screen.queryByTestId("signal-card-slot-1007")).not.toBeInTheDocument();
  });

  // 6
  it("hides signals-pagination-slice-bar cleanly when 6 or fewer cards are loaded or during loading", async () => {
    const sixCards = buildTwelveCardFixture().slice(0, 6);
    mockFetchSignals.mockResolvedValue({
      items: sixCards,
      total: 6,
      page: 1,
      page_size: 12,
    });

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);
    expect(
      screen.queryByTestId("signals-pagination-slice-bar"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("signals-toggle-all-cards"),
    ).not.toBeInTheDocument();

    // Also hidden while loading
    cleanup();
    mockFetchSignals.mockReturnValue(new Promise(() => {}));
    renderSignalsPage();
    expect(
      screen.queryByTestId("signals-pagination-slice-bar"),
    ).not.toBeInTheDocument();
  });

  // 7
  it("activates smart slicing at boundary length 7 (Showing 6 of 7 -> Show all 7 cards -> Show top 6)", async () => {
    const sevenCards = buildTwelveCardFixture().slice(0, 7);
    mockFetchSignals.mockResolvedValue({
      items: sevenCards,
      total: 7,
      page: 1,
      page_size: 12,
    });

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);
    const bar = screen.getByTestId("signals-pagination-slice-bar");
    const toggle = screen.getByTestId("signals-toggle-all-cards");
    expect(bar).toHaveTextContent("Showing 6 of 7");
    expect(toggle).toHaveTextContent("Show all 7 cards");

    fireEvent.click(toggle);
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(7);
    expect(bar).toHaveTextContent("Showing 7 of 7");
    expect(toggle).toHaveTextContent("Show top 6");
  });

  // 8
  it("slices Compact View rows to 6 by default and preserves expanded state when toggling Cards <-> Compact", async () => {
    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // Switch to Compact view while collapsed -> 6 rows
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    await screen.findAllByTestId("signal-row-desk-badge");
    expect(
      container.querySelectorAll('[data-testid^="signal-row-"][class*="al-row-interactive"]'),
    ).toHaveLength(6);
    expect(screen.getByTestId("signals-pagination-slice-bar")).toHaveTextContent(
      "Showing 6 of 12",
    );

    // Expand in Compact view -> 12 rows
    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    expect(
      container.querySelectorAll('[data-testid^="signal-row-"][class*="al-row-interactive"]'),
    ).toHaveLength(12);
    expect(screen.getByTestId("signals-toggle-all-cards")).toHaveTextContent(
      "Show top 6",
    );

    // Switching back to Cards preserves the expanded 12-card view without resetting
    fireEvent.click(screen.getByRole("button", { name: /cards/i }));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(12);
    expect(screen.getByTestId("signals-toggle-all-cards")).toHaveTextContent(
      "Show top 6",
    );
  });

  // 9
  it("automatically resets expanded state back to top 6 on Sort, Direction, Scope, and Search changes via derived filter signature", async () => {
    const fullTwelve = buildTwelveCardFixture();
    const eightBullish = fullTwelve.filter((c) => c.signal === "BULLISH");
    const tenAllMarketCards = buildTwelveCardFixture(2001).slice(0, 10);
    const searchEight = fullTwelve.slice(0, 8);

    mockFetchSignals.mockImplementation(
      (params?: { market?: string; signal?: string; ticker?: string; page?: number }) => {
        if (params?.ticker) {
          return Promise.resolve({
            items: searchEight,
            total: searchEight.length,
            page: params.page ?? 1,
            page_size: 12,
          });
        }
        if (params?.market === undefined) {
          return Promise.resolve({
            items: tenAllMarketCards,
            total: tenAllMarketCards.length,
            page: params?.page ?? 1,
            page_size: 12,
          });
        }
        if (params?.signal === "BULLISH") {
          return Promise.resolve({
            items: eightBullish,
            total: eightBullish.length,
            page: params.page ?? 1,
            page_size: 12,
          });
        }
        return Promise.resolve({
          items: fullTwelve,
          total: fullTwelve.length,
          page: params?.page ?? 1,
          page_size: 12,
        });
      },
    );

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // 1) Expand -> change Sort (Highest Conviction) -> resets to 6
    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(12);

    fireEvent.click(screen.getByRole("button", { name: /highest conviction/i }));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);
    expect(screen.getByTestId("signals-pagination-slice-bar")).toHaveTextContent(
      "Showing 6 of 12",
    );

    // 2) Re-expand -> change Direction (Bullish, 8 items) -> resets to 6
    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(12);

    const directionGroup = screen.getByRole("group", {
      name: /filter signals by direction/i,
    });
    fireEvent.click(within(directionGroup).getByRole("button", { name: /bullish/i }));
    await waitFor(() => {
      expect(screen.getByTestId("signals-pagination-slice-bar")).toHaveTextContent(
        "Showing 6 of 8",
      );
    });
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);

    // 3) Re-expand -> change Scope (All, 10 items) -> resets to 6
    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(8);

    fireEvent.click(screen.getByTestId("signals-scope-all"));
    await waitFor(() => {
      expect(screen.getByTestId("signals-pagination-slice-bar")).toHaveTextContent(
        "Showing 6 of 10",
      );
    });
    expect(screen.getByTestId("signal-card-slot-2001")).toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);

    // 4) Re-expand -> type ticker search -> resets to 6
    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(10);

    fireEvent.change(screen.getByLabelText("Filter signals by ticker"), {
      target: { value: "A" },
    });
    await waitFor(() => {
      expect(screen.getByTestId("signals-pagination-slice-bar")).toHaveTextContent(
        "Showing 6 of 8",
      );
    });
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);
  });

  // 10
  it("automatically resets expanded state back to top 6 on server page change (Next -> / <- Previous) and Latest per ticker toggle", async () => {
    const page1Cards = buildTwelveCardFixture(1001);
    const page2Cards = buildTwelveCardFixture(2001);

    mockFetchSignals.mockImplementation((params?: { page?: number }) => {
      const p = params?.page ?? 1;
      return Promise.resolve({
        items: p === 2 ? page2Cards : page1Cards,
        total: 24,
        page: p,
        page_size: 12,
      });
    });

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // Expand page 1 to 12 cards
    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(12);

    // Move to page 2 -> resets cleanly to top 6 of page 2
    fireEvent.click(screen.getByRole("button", { name: /next →/i }));
    await waitFor(() => {
      expect(screen.getByTestId("signal-card-slot-2001")).toBeInTheDocument();
    });
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);
    expect(screen.getByTestId("signals-pagination-slice-bar")).toHaveTextContent(
      "Showing 6 of 12",
    );

    // Expand page 2 -> toggle Latest per ticker -> resets cleanly to top 6
    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(12);

    fireEvent.click(screen.getByTestId("signals-dedupe-toggle"));
    expect(
      container.querySelectorAll('[data-testid^="signal-card-slot-"]'),
    ).toHaveLength(6);
    expect(screen.getByTestId("signals-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
});

// ── 3. Un-Truncated Analytics, Exports & Blitz Queue (4 tests) ───────────────

describe("SignalsPage un-truncated stats, exports, and Blitz queue when sliced to 6", () => {
  // 11
  it("keeps Live Signal Pulse stats computed over all 12 displayedItems even while sliced to 6", async () => {
    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const pulseRegion = screen.getByRole("region", {
      name: /live signal pulse summary/i,
    });

    // Fixture has 8 Bullish, 2 Neutral, 2 Bearish, 5 PageIndex filings across all 12 cards
    expect(pulseRegion).toHaveTextContent("12 loaded");
    expect(pulseRegion).toHaveTextContent("8 Bullish");
    expect(pulseRegion).toHaveTextContent("2 Neutral");
    expect(pulseRegion).toHaveTextContent("2 Bearish");
    expect(pulseRegion).toHaveTextContent("Filings");
    expect(pulseRegion).toHaveTextContent("5");

    const beforeText = pulseRegion.textContent;
    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    expect(pulseRegion.textContent).toBe(beforeText);
  });

  // 12
  it("exports all 12 displayedItems via Copy Signals Ledger even when collapsed to 6 visible cards", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // Collapsed to 6 cards
    expect(screen.queryByTestId("signal-card-slot-1012")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("signals-copy-ledger-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const md = String(writeText.mock.calls[0]?.[0] ?? "");
    expect(md).toMatch(/^# MarketPulse Signals Ledger \(US · 12 cards · \d{4}-\d{2}-\d{2}\)/);
    for (const ticker of TWELVE_TICKERS) {
      expect(md).toContain(`| ${ticker} |`);
    }
  });

  // 13
  it("exports all 12 displayedItems via Copy Digest even when collapsed to 6 visible cards", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    expect(screen.queryByTestId("signal-card-slot-1012")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("signals-copy-digest-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const md = String(writeText.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("12 cards · 8 Bullish / 2 Neutral / 2 Bearish");
    for (const ticker of TWELVE_TICKERS) {
      expect(md).toContain(`| ${ticker} |`);
    }
  });

  // 14
  it("counts and queues all 12 unique tickers in Blitz Filtered (12) even while collapsed to 6 visible cards", async () => {
    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const blitzBtn = screen.getByTestId("signals-blitz-filtered-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Filtered (12)");

    await act(async () => {
      fireEvent.click(blitzBtn);
      await Promise.resolve();
    });

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 12");
    const dots = within(
      within(drawer).getByTestId("instant-brief-dots"),
    ).getAllByRole("button");
    expect(dots).toHaveLength(12);
    expect(dots.map((btn) => btn.getAttribute("data-ticker"))).toEqual([
      ...TWELVE_TICKERS,
    ]);
  });
});

// ── 4. Keyboard Triage (J / K / I) on visibleItems (3 tests) ─────────────────

describe("SignalsPage J/K/I keyboard navigation bounded strictly to visibleItems", () => {
  // 15
  it("clamps J/K focus strictly to the 6 rendered cards when collapsed and opens Quick-Inspect at 6 / 6", async () => {
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      value: vi.fn(),
      configurable: true,
      writable: true,
    });

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // Press J 9 times -> must clamp at index 5 (6th rendered card: AMZN #1006), never unrendered GOOGL #1007
    for (let step = 0; step < 9; step += 1) {
      fireEvent.keyDown(document, { key: "j" });
    }

    const focusedNodes = container.querySelectorAll('[data-keyboard-focused="true"]');
    expect(focusedNodes).toHaveLength(1);
    expect(focusedNodes[0]).toBe(screen.getByTestId("signal-card-slot-1006"));
    expect(focusedNodes[0]).toHaveTextContent("AMZN");

    // Press I -> Quick-Inspect opens on AMZN (#1006) at 6 / 6
    fireEvent.keyDown(document, { key: "i" });
    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    expect(within(dialog).getByRole("heading", { name: "AMZN" })).toBeInTheDocument();
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "6 / 6",
    );
  });

  // 16
  it("unlocks J/K/I across all 12 cards when expanded and clamps focus safely back to card #6 upon collapsing", async () => {
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      value: vi.fn(),
      configurable: true,
      writable: true,
    });

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));

    // Press J 12 times -> reaches index 11 (ORCL #1012)
    for (let step = 0; step < 12; step += 1) {
      fireEvent.keyDown(document, { key: "j" });
    }
    expect(
      container.querySelector('[data-keyboard-focused="true"]'),
    ).toBe(screen.getByTestId("signal-card-slot-1012"));

    // Press I -> Quick-Inspect shows 12 / 12 (ORCL)
    fireEvent.keyDown(document, { key: "i" });
    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    expect(within(dialog).getByRole("heading", { name: "ORCL" })).toBeInTheDocument();
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "12 / 12",
    );

    // Close drawer, then collapse back to top 6 -> focus clamps cleanly to rendered card #6 (AMZN #1006)
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));
    const focusedAfterCollapse = container.querySelectorAll(
      '[data-keyboard-focused="true"]',
    );
    expect(focusedAfterCollapse).toHaveLength(1);
    expect(focusedAfterCollapse[0]).toBe(screen.getByTestId("signal-card-slot-1006"));
  });

  // 17
  it("bounds Compact View J/K/I keyboard triage and ArrowRight wrapping strictly within visible rows", async () => {
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      value: vi.fn(),
      configurable: true,
      writable: true,
    });

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    await screen.findAllByTestId("signal-row-desk-badge");

    for (let step = 0; step < 8; step += 1) {
      fireEvent.keyDown(document, { key: "j" });
    }
    const focusedRow = container.querySelector('a[data-keyboard-focused="true"]');
    expect(focusedRow).toBe(screen.getByTestId("signal-row-link-1006"));

    fireEvent.keyDown(document, { key: "i" });
    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "6 / 6",
    );

    // ArrowRight wraps cleanly 6 / 6 -> 1 / 6 (NVDA #1001)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "1 / 6",
    );
    expect(within(dialog).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
  });
});

// ── 5. Architecture, Hygiene, Mobile & Print Guardrails (3 tests) ────────────

describe("SignalsPage architecture, zero-glass hygiene, mobile & print guardrails", () => {
  // 18
  it("enforces strict Next.js 16 default-only export and derived filter-signature reset with zero useEffect setState", () => {
    expect(Object.keys(SignalsPageModule)).toEqual(["default"]);
    expect(typeof SignalsPageModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/page.tsx"),
      "utf8",
    );
    const exportLines = source
      .split(/\r?\n/)
      .filter((line) => /^\s*export\b/.test(line));
    expect(exportLines).toEqual(["export default function SignalsPage() {"]);

    expect(source).toContain("const DEFAULT_VISIBLE_SIGNALS = 6;");
    expect(source).toContain("expandedForFilter === filterSignature");

    // Verify setExpandedForFilter is never invoked inside any useEffect block
    const effectMatches = source.match(/useEffect\s*\([\s\S]*?\n\s*\},\s*\[[^\]]*\]\);/g) ?? [];
    for (const effectBlock of effectMatches) {
      expect(effectBlock).not.toContain("setExpandedForFilter");
    }
  });

  // 19
  it("enforces zero legacy glass tokens, zero blur utilities, zero duplicate checkmarks, zero nested interactives, and zero local home paths", async () => {
    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");
    const forbiddenHomePath = ["C:", "Users", ""].join("\\");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(new RegExp(`\\b${forbiddenGlassToken}\\b`));
    expect(source).not.toMatch(new RegExp(`\\b${forbiddenBlurToken}\\b`));
    expect(source).not.toContain(forbiddenHomePath);

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    expect(container.querySelector(`.${forbiddenGlassToken}`)).toBeNull();
    expect(container.innerHTML).not.toContain(forbiddenGlassToken);
    expect(container.innerHTML).not.toContain(forbiddenBlurToken);
    expect(container.querySelectorAll("a a")).toHaveLength(0);
    expect(container.querySelectorAll("a button, button a")).toHaveLength(0);

    const toggleBtn = screen.getByTestId("signals-toggle-all-cards");
    expect(toggleBtn.closest("a")).toBeNull();
    expect(toggleBtn.textContent).not.toContain("✓");
    expect(toggleBtn.textContent).not.toContain("✔");

    // Verify zero nested buttons inside <a> in Compact View as well
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    await screen.findAllByTestId("signal-row-desk-badge");
    expect(container.querySelectorAll("a button, button a")).toHaveLength(0);
    expect(container.querySelectorAll("a a")).toHaveLength(0);
  });

  // 20
  it("keeps mobile 390x844 overflow-safe classes (min-w-0 max-w-full flex-wrap) and print:hidden on the slice bar", async () => {
    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const rootDiv = container.firstElementChild as HTMLElement;
    expect(rootDiv).toHaveClass("min-w-0", "max-w-full");

    const header = container.querySelector("header") as HTMLElement;
    expect(header).toHaveClass("min-w-0", "max-w-full");

    const sliceBar = screen.getByTestId("signals-pagination-slice-bar");
    expect(sliceBar).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    const toggleBtn = screen.getByTestId("signals-toggle-all-cards");
    expect(toggleBtn).toHaveClass(
      "min-w-0",
      "max-w-full",
      "shrink-0",
      "whitespace-nowrap",
    );
  });

  // 21
  it("sanitizes 'Ticker:** NVDA' stubs inside /signals inline Quick-Inspect drawer and Compact rows", async () => {
    const stubCard = {
      ...buildTwelveCardFixture(4100)[0],
      id: 4101,
      ticker: "NVDA",
      one_line: "Ticker:** NVDA",
      key_catalyst: "Blackwell rack shipments accelerate data-center gross margins.",
      analysis_text: [
        "# Weekly Analysis Report: NVIDIA Corporation (NVDA)",
        "**Date:** October 26, 2026",
        "**Ticker:** NVDA",
        "**Exchange:** NASDAQ",
        "",
        "## 1. Executive Summary & Thesis",
        "NVIDIA operates as a data-center scale AI infrastructure leader with durable CUDA lock-in.",
      ].join("\n"),
    };
    mockFetchSignals.mockResolvedValueOnce({
      items: [stubCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    renderSignalsPage();
    const inspectBtn = await screen.findByRole("button", {
      name: /quick inspect nvda signal #4101/i,
    });
    expect(inspectBtn.closest("a")).toBeNull();
    fireEvent.click(inspectBtn);

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    expect(dialog).toHaveTextContent(
      "NVIDIA operates as a data-center scale AI infrastructure leader with durable CUDA lock-in.",
    );
    expect(dialog.textContent ?? "").not.toMatch(/Ticker:\*\*/i);
  });
});
