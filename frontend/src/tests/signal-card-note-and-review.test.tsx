/**
 * Cycle 184 — Track 184B (192nd Vitest Suite, 20 focused tests):
 * SignalCard (`/signals`) per-card 1-click `Save Note` & `Mark Reviewed` / `Reviewed`
 * HKT daily triage parity + exported pure `buildSignalCardNoteText` helper.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SignalsPage from "@/app/signals/page";
import {
  SignalCardItem,
  buildSignalCardNoteText,
} from "@/components/SignalCard";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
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
import * as tearSheet from "@/lib/tear-sheet";
import {
  TICKER_NOTE_MAX_LENGTH,
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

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
    description: "Supply chain & foundry checks",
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
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1841,
    ticker: "NVDA",
    run_id: "run-1841",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line:
      "**Blackwell** rack deliveries accelerate hyperscaler datacenter revenue [SOURCE: SEC NVDA 10-Q p.14].",
    key_catalyst:
      "Hyperscaler capex revisions rose **18% YoY** alongside booked CoWoS wafers [SOURCE: Reuters].",
    key_risk:
      "Daily close below **$180.00** invalidates breakout structure [SOURCE: Technicals].",
    confidence: 0.86,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS wafer capacity expansion" },
    ],
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/nvda-10q",
        title: "NVIDIA Q1 Form 10-Q",
        domain: "sec.gov",
        verified: true,
      },
    ],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-24T10:00:00Z",
    status: "published",
    ...overrides,
  };
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

function seedReviewed(tickers: string[]): void {
  window.localStorage.setItem(
    getCommuteReviewedStorageKey(),
    JSON.stringify(tickers),
  );
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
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

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteReviewed();
  clearTickerNotes();
  clearPinnedTickers();
  clearPortfolioState();

  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchSignalCard.mockResolvedValue(null);
  mockFetchPerformance.mockResolvedValue(null);
  mockFetchWatchlist.mockResolvedValue([]);
  mockFetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-24T10:00:00Z",
    items: [],
  });
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766570400,
    count: 0,
    rows: [],
  });
  mockFetchMarketRegime.mockResolvedValue(null);
  mockFetchMarketFx.mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-24T10:00:00Z",
    source: "yfinance",
    cached: true,
  });
  mockFetchSignals.mockResolvedValue({
    items: [
      makeCard({ id: 9101, ticker: "NVDA", agent_id: 1 }),
      makeCard({
        id: 9102,
        ticker: "MSFT",
        agent_id: 2,
        signal: "NEUTRAL",
        conviction: 3,
        confidence: 0.78,
        one_line: "Azure AI growth offsets elevated datacenter capex.",
      }),
    ],
    total: 2,
    page: 1,
    page_size: 12,
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearCommuteReviewed();
  clearTickerNotes();
  clearPinnedTickers();
  clearPortfolioState();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Exported Pure Helper: buildSignalCardNoteText (5 tests) ────────────────

describe("buildSignalCardNoteText", () => {
  // 1
  it("formats a compact private thesis snippet with desk label, signal, conviction, evidence, and cleaned thesis, defaulting desk to Signal when omitted", () => {
    const card = makeCard();

    expect(buildSignalCardNoteText(card, "Supply Chain")).toBe(
      "[Supply Chain] BULLISH · 4/5 · 86%: Blackwell rack deliveries accelerate hyperscaler datacenter revenue.",
    );
    expect(buildSignalCardNoteText(card)).toBe(
      "[Signal] BULLISH · 4/5 · 86%: Blackwell rack deliveries accelerate hyperscaler datacenter revenue.",
    );
  });

  // 2
  it("strips [SOURCE: ...] tags, truncated trailing source markers, and inline bold/italic/underline markdown cleanly", () => {
    const dirtyCard = makeCard({
      ticker: "0700.HK",
      signal: "BEARISH",
      conviction: 3,
      confidence: 0.79,
      one_line:
        "* **WeChat Ads** face __macro drag__ *near term* [SOURCE: HKEX Filing p.8] [SOURCE: Truncated",
    });

    const note = buildSignalCardNoteText(dirtyCard, " **Risk** [SOURCE: Desk] ");

    expect(note).toBe(
      "[Risk] BEARISH · 3/5 · 79%: WeChat Ads face macro drag near term",
    );
    expect(note).not.toContain("[SOURCE:");
    expect(note).not.toContain("**");
    expect(note).not.toContain("__");
    expect(note).not.toContain("*");
  });

  // 3
  it("falls back cleanly from empty/source-only one_line to key_catalyst, then key_risk, then prefix-only, and omits unstated metrics without NaN", () => {
    const fromCatalyst = buildSignalCardNoteText(
      makeCard({
        signal: "BULLISH",
        conviction: 5,
        conviction_stated: false,
        confidence: 0.82,
        one_line: "[SOURCE: Reuters]",
        key_catalyst: "Mini-shop GMV expanded 25% YoY [SOURCE: HKEX].",
      }),
      "Value",
    );
    expect(fromCatalyst).toBe(
      "[Value] BULLISH · 82%: Mini-shop GMV expanded 25% YoY.",
    );
    expect(fromCatalyst).not.toContain("/5");

    const fromRisk = buildSignalCardNoteText(
      makeCard({
        signal: "BEARISH",
        conviction: null,
        conviction_stated: false,
        confidence: null,
        one_line: null,
        key_catalyst: "   ",
        key_risk: "Close below **$180** breaks support [SOURCE: Chart].",
      }),
    );
    expect(fromRisk).toBe("[Signal] BEARISH: Close below $180 breaks support.");

    const prefixOnly = buildSignalCardNoteText(
      makeCard({
        signal: "NEUTRAL",
        conviction: null,
        conviction_stated: false,
        confidence: null,
        one_line: null,
        key_catalyst: null,
        key_risk: null,
      }),
    );
    expect(prefixOnly).toBe("[Signal] NEUTRAL");
    expect(prefixOnly).not.toContain("NaN");
  });

  // 4
  it("normalizes confidence across 0-1, 0-10, and 0-100 scales and never mutates frozen SignalCard inputs", () => {
    const frozenCard = Object.freeze(
      makeCard({
        confidence: 8.5,
        one_line: "Foundry utilization remains near 98%.",
      }),
    );

    expect(buildSignalCardNoteText(frozenCard, "Supply Chain")).toBe(
      "[Supply Chain] BULLISH · 4/5 · 85%: Foundry utilization remains near 98%.",
    );

    const hundredScale = buildSignalCardNoteText(
      makeCard({
        confidence: 94,
        conviction_stated: false,
        one_line: "Order book booked through year-end.",
      }),
    );
    expect(hundredScale).toBe(
      "[Signal] BULLISH · 94%: Order book booked through year-end.",
    );
  });

  // 5
  it("strictly caps long multi-line theses to TICKER_NOTE_MAX_LENGTH with trailing ellipsis and zero newlines", () => {
    const longThesis =
      "Line one\r\nLine two " +
      "hyperscaler datacenter inference capacity expands across sovereign clusters ".repeat(
        6,
      );
    const note = buildSignalCardNoteText(
      makeCard({ one_line: longThesis }),
      "Supply Chain",
    );

    expect(note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(note.endsWith("…")).toBe(true);
    expect(note).not.toMatch(/[\r\n]/);
    expect(note.startsWith("[Supply Chain] BULLISH · 4/5 · 86%:")).toBe(true);
  });
});

// ── 2. 1-Click Save Note (6 tests) ────────────────────────────────────────────

describe("SignalCardItem 1-click Save Note button", () => {
  // 6
  it("renders signal-card-note-${card.id} outside <a> right beside signal-card-copy-${card.id} with print:hidden, mobile-safe classes, and single NotebookPen SVG", () => {
    render(<SignalCardItem card={makeCard({ id: 2101, ticker: "NVDA" })} />);

    const copyBtn = screen.getByTestId("signal-card-copy-2101");
    const noteBtn = screen.getByTestId("signal-card-note-2101");

    expect(noteBtn.tagName).toBe("BUTTON");
    expect(noteBtn).toHaveAttribute("type", "button");
    expect(noteBtn.closest("a")).toBeNull();
    expect(copyBtn.nextElementSibling).toBe(noteBtn);
    expect(noteBtn).toHaveAttribute("data-saved", "false");
    expect(noteBtn).toHaveAttribute(
      "aria-label",
      "Save NVDA signal #2101 to private notebook",
    );
    expect(noteBtn.textContent?.trim()).toBe("Save Note");
    expect(noteBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(noteBtn.className).toContain("al-print-hide");
    expect(noteBtn.className).toContain("print:hidden");
    expect(noteBtn.className).toContain("min-w-0");
    expect(noteBtn.className).toContain("max-w-full");
  });

  // 7
  it("persists sanitized note to ticker-notes-store, plays complete sound, and flips to solid emerald Saved with single SVG and zero duplicate checkmark", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const card = makeCard({ id: 2102, ticker: "NVDA" });

    render(<SignalCardItem card={card} deskLabel="Supply Chain" />);

    const noteBtn = screen.getByTestId("signal-card-note-2102");
    fireEvent.click(noteBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    const stored = getTickerNote("NVDA");
    expect(stored).not.toBeNull();
    expect(stored?.ticker).toBe("NVDA");
    expect(stored?.note).toBe(buildSignalCardNoteText(card, "Supply Chain"));
    expect(stored?.note).not.toContain("[SOURCE:");
    expect(stored?.note).not.toContain("**");

    expect(noteBtn).toHaveAttribute("data-saved", "true");
    expect(noteBtn).toHaveAttribute(
      "aria-label",
      "Saved NVDA signal #2102 to private notebook",
    );
    expect(noteBtn.textContent?.trim()).toBe("Saved");
    expect(noteBtn.textContent).not.toContain("✓");
    expect(noteBtn.textContent).not.toContain("✔");
    expect(noteBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(noteBtn.className).toContain("border-emerald-600");
    expect(noteBtn.className).toContain("bg-emerald-600");
    expect(noteBtn.className).toContain("text-white");
    expect(noteBtn.className).toContain("dark:border-emerald-500");
    expect(noteBtn.className).toContain("dark:bg-emerald-500");
    expect(noteBtn.className).toContain("dark:text-slate-950");
  });

  // 8
  it("canonicalizes HKEX and lowercase tickers cleanly when saving notes (700.hk -> 0700.HK, ' nvda ' -> NVDA)", () => {
    const hkCard = makeCard({
      id: 2103,
      ticker: " 700.hk ",
      one_line: "WeChat Video Accounts AI ad monetization accelerates.",
    });

    const { rerender } = render(
      <SignalCardItem card={hkCard} deskLabel="Value" />,
    );
    fireEvent.click(screen.getByTestId("signal-card-note-2103"));

    const hkNote = getTickerNote("0700.HK");
    expect(hkNote).not.toBeNull();
    expect(hkNote?.ticker).toBe("0700.HK");
    expect(hkNote?.note).toBe(buildSignalCardNoteText(hkCard, "Value"));

    const usCard = makeCard({
      id: 2104,
      ticker: "  nvda  ",
      one_line: "Rack shipments beat consensus.",
    });
    rerender(<SignalCardItem card={usCard} />);
    fireEvent.click(screen.getByTestId("signal-card-note-2104"));

    const usNote = getTickerNote("NVDA");
    expect(usNote?.ticker).toBe("NVDA");
    expect(usNote?.note).toBe(buildSignalCardNoteText(usCard));
  });

  // 9
  it("holds emerald Saved confirmation for 2000ms before reverting cleanly and clears timer on unmount", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { unmount } = render(
      <SignalCardItem card={makeCard({ id: 2105, ticker: "NVDA" })} />,
    );

    const noteBtn = screen.getByTestId("signal-card-note-2105");
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    fireEvent.click(noteBtn);
    expect(noteBtn).toHaveAttribute("data-saved", "true");
    expect(noteBtn.textContent?.trim()).toBe("Saved");

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(noteBtn).toHaveAttribute("data-saved", "true");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(noteBtn).toHaveAttribute("data-saved", "false");
    expect(noteBtn.textContent?.trim()).toBe("Save Note");

    // Re-trigger and unmount while timer is active -> clears timeout cleanly
    fireEvent.click(noteBtn);
    expect(noteBtn).toHaveAttribute("data-saved", "true");
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  // 10
  it("scopes Saved state strictly to the clicked card and resets cleanly if card.id changes via rerender", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const cardA = makeCard({ id: 2106, ticker: "NVDA" });
    const cardB = makeCard({ id: 2107, ticker: "MSFT" });

    const { rerender } = render(
      <div>
        <SignalCardItem card={cardA} />
        <SignalCardItem card={cardB} />
      </div>,
    );

    const noteBtnA = screen.getByTestId("signal-card-note-2106");
    const noteBtnB = screen.getByTestId("signal-card-note-2107");

    fireEvent.click(noteBtnA);
    expect(noteBtnA).toHaveAttribute("data-saved", "true");
    expect(noteBtnA.textContent?.trim()).toBe("Saved");
    expect(noteBtnB).toHaveAttribute("data-saved", "false");
    expect(noteBtnB.textContent?.trim()).toBe("Save Note");

    // Swapping card.id on the first instance resets its Saved indicator automatically
    rerender(
      <div>
        <SignalCardItem card={makeCard({ id: 2108, ticker: "AAPL" })} />
        <SignalCardItem card={cardB} />
      </div>,
    );
    const swappedBtn = screen.getByTestId("signal-card-note-2108");
    expect(swappedBtn).toHaveAttribute("data-saved", "false");
    expect(swappedBtn.textContent?.trim()).toBe("Save Note");
  });

  // 11
  it("disables signal-card-note-${card.id} on blank ticker without writing to storage or playing audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<SignalCardItem card={makeCard({ id: 2109, ticker: "   " })} />);

    const noteBtn = screen.getByTestId("signal-card-note-2109");
    expect(noteBtn).toBeDisabled();
    expect(noteBtn).toHaveAttribute("data-saved", "false");

    fireEvent.click(noteBtn);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
  });
});

// ── 3. 1-Click Mark Reviewed / Reviewed HKT Triage Parity (6 tests) ──────────

describe("SignalCardItem 1-click Review / Reviewed toggle", () => {
  // 12
  it("renders signal-card-review-${card.id} outside <a> in unreviewed state with CheckCircle2 icon, exact labels, print:hidden, and mobile-safe classes", () => {
    render(<SignalCardItem card={makeCard({ id: 3101, ticker: "NVDA" })} />);

    const reviewBtn = screen.getByTestId("signal-card-review-3101");
    expect(reviewBtn.tagName).toBe("BUTTON");
    expect(reviewBtn).toHaveAttribute("type", "button");
    expect(reviewBtn.closest("a")).toBeNull();
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewBtn).toHaveAttribute("aria-label", "Mark NVDA reviewed today");
    expect(reviewBtn).toHaveAttribute(
      "title",
      "Mark NVDA reviewed today (syncs across Home & Watchlist)",
    );
    expect(reviewBtn.textContent?.trim()).toBe("Review");
    expect(reviewBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(reviewBtn.className).toContain("al-print-hide");
    expect(reviewBtn.className).toContain("print:hidden");
    expect(reviewBtn.className).toContain("min-w-0");
    expect(reviewBtn.className).toContain("max-w-full");
    expect(
      screen.queryByTestId("signal-card-reviewed-badge"),
    ).not.toBeInTheDocument();
  });

  // 13
  it("clicking Review persists canonical ticker to commute-review-store, plays complete sound, flips to solid emerald Reviewed (zero duplicate checkmark), and shows header reviewed badge", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<SignalCardItem card={makeCard({ id: 3102, ticker: "nvda" })} />);

    const reviewBtn = screen.getByTestId("signal-card-review-3102");
    fireEvent.click(reviewBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "true");
    expect(reviewBtn).toHaveAttribute(
      "aria-label",
      "Unmark nvda reviewed today",
    );
    expect(reviewBtn.textContent?.trim()).toBe("Reviewed");
    expect(reviewBtn.textContent).not.toContain("✓");
    expect(reviewBtn.textContent).not.toContain("✔");
    expect(reviewBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(reviewBtn.className).toContain("border-emerald-600");
    expect(reviewBtn.className).toContain("bg-emerald-600");
    expect(reviewBtn.className).toContain("text-white");
    expect(reviewBtn.className).toContain("dark:border-emerald-500");
    expect(reviewBtn.className).toContain("dark:bg-emerald-500");
    expect(reviewBtn.className).toContain("dark:text-slate-950");

    const headerBadge = screen.getByTestId("signal-card-reviewed-badge");
    expect(headerBadge).toHaveAttribute("aria-label", "Reviewed today");
    expect(headerBadge).toHaveTextContent("✓");
  });

  // 14
  it("clicking Reviewed unmarks the ticker cleanly, plays tick sound, reverts to Review, and removes header reviewed badge", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<SignalCardItem card={makeCard({ id: 3103, ticker: "MSFT" })} />);

    const reviewBtn = screen.getByTestId("signal-card-review-3103");
    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["MSFT"]);

    soundSpy.mockClear();
    fireEvent.click(reviewBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewBtn).toHaveAttribute("aria-label", "Mark MSFT reviewed today");
    expect(reviewBtn.textContent?.trim()).toBe("Review");
    expect(reviewBtn.className).not.toContain("bg-emerald-600");
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
    expect(
      screen.queryByTestId("signal-card-reviewed-badge"),
    ).not.toBeInTheDocument();
  });

  // 15
  it("preserves backward-compatible reviewedToday prop when store is empty (effectiveReviewed = reviewedToday || store)", () => {
    render(
      <SignalCardItem
        card={makeCard({ id: 3104, ticker: "NVDA" })}
        reviewedToday
      />,
    );

    const reviewBtn = screen.getByTestId("signal-card-review-3104");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "true");
    expect(reviewBtn.textContent?.trim()).toBe("Reviewed");
    expect(reviewBtn.textContent).not.toContain("✓");
    expect(screen.getByTestId("signal-card-reviewed-badge")).toHaveTextContent(
      "✓",
    );
  });

  // 16
  it("canonicalizes HKEX tickers bidirectionally (700.HK -> 0700.HK) and clears all Tencent alias keys while preserving unrelated reviewed tickers", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // 1) Marking unpadded 700.HK persists canonical 0700.HK
    const { rerender } = render(
      <SignalCardItem card={makeCard({ id: 3105, ticker: "700.HK" })} />,
    );
    const unpaddedBtn = screen.getByTestId("signal-card-review-3105");
    fireEvent.click(unpaddedBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
    expect(unpaddedBtn).toHaveAttribute("aria-pressed", "true");

    // 2) Pre-seeded mixed aliases ["700.HK", "00700.HK", "MSFT"] are recognized on 0700.HK and cleared cleanly together
    act(() => {
      seedReviewed(["700.HK", "00700.HK", "MSFT"]);
    });
    rerender(<SignalCardItem card={makeCard({ id: 3106, ticker: "0700.HK" })} />);
    const paddedBtn = screen.getByTestId("signal-card-review-3106");
    expect(paddedBtn).toHaveAttribute("aria-pressed", "true");
    expect(paddedBtn).toHaveAttribute("data-reviewed", "true");
    expect(paddedBtn.textContent?.trim()).toBe("Reviewed");

    soundSpy.mockClear();
    fireEvent.click(paddedBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(paddedBtn).toHaveAttribute("aria-pressed", "false");
    expect(readStoredReviewed()).toEqual(["MSFT"]);
  });

  // 17
  it("live-syncs Reviewed state across sibling cards, external custom events, and cross-tab StorageEvents, and disables cleanly on blank tickers", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <div>
        <SignalCardItem card={makeCard({ id: 3107, ticker: "0700.HK" })} />
        <SignalCardItem card={makeCard({ id: 3108, ticker: "700.HK" })} />
        <SignalCardItem card={makeCard({ id: 3109, ticker: "   " })} />
      </div>,
    );

    const btnA = screen.getByTestId("signal-card-review-3107");
    const btnB = screen.getByTestId("signal-card-review-3108");
    const blankBtn = screen.getByTestId("signal-card-review-3109");

    // Clicking card A syncs sibling HKEX alias card B immediately
    fireEvent.click(btnA);
    expect(btnA).toHaveAttribute("aria-pressed", "true");
    expect(btnB).toHaveAttribute("aria-pressed", "true");

    // Cross-tab StorageEvent clear resets both cards reactively
    act(() => {
      window.localStorage.removeItem(getCommuteReviewedStorageKey());
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: getCommuteReviewedStorageKey(),
          newValue: null,
        }),
      );
    });
    expect(btnA).toHaveAttribute("aria-pressed", "false");
    expect(btnB).toHaveAttribute("aria-pressed", "false");

    // Blank ticker button is disabled and performs no storage writes or audio playback
    soundSpy.mockClear();
    expect(blankBtn).toBeDisabled();
    fireEvent.click(blankBtn);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(readStoredReviewed()).toEqual([]);
  });
});

// ── 4. Live /signals Integration, Coexistence & Hygiene Guards (3 tests) ─────

describe("SignalCardItem /signals live integration, coexistence & craft guards", () => {
  // 18
  it("syncs live with SignalsPage Unreviewed counter and Noted filter pill when using card-level Review and Save Note buttons", async () => {
    renderSignalsPage();

    const unreviewedPill = await screen.findByTestId("signals-filter-unreviewed");
    expect(unreviewedPill).toHaveTextContent("Unreviewed (2)");
    expect(
      screen.queryByTestId("signals-filter-noted"),
    ).not.toBeInTheDocument();

    // 1-click Save Note on NVDA card (#9101) activates SignalsPage Noted (1) pill live
    fireEvent.click(screen.getByTestId("signal-card-note-9101"));
    expect(screen.getByTestId("signal-card-note-9101")).toHaveAttribute(
      "data-saved",
      "true",
    );
    expect(screen.getByTestId("signals-filter-noted")).toHaveTextContent(
      "Noted (1)",
    );

    // 1-click Review on NVDA card (#9101) decrements SignalsPage Unreviewed (2) -> Unreviewed (1)
    fireEvent.click(screen.getByTestId("signal-card-review-9101"));
    expect(screen.getByTestId("signal-card-review-9101")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (1)",
    );

    // Unmarking restores Unreviewed (2)
    fireEvent.click(screen.getByTestId("signal-card-review-9101"));
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (2)",
    );
  });

  // 19
  it("coexists cleanly with Pin, Copy Brief, Ask Desk, 30s, In Book, and single card <Link> semantics without cross-store leakage", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 140,
      currency: "USD",
    });
    togglePinnedTicker("NVDA");
    const onQuickBrief = vi.fn();

    render(
      <SignalCardItem
        card={makeCard({ id: 4101, ticker: "NVDA" })}
        deskLabel="Supply Chain"
        onQuickBrief={onQuickBrief}
      />,
    );

    fireEvent.click(screen.getByTestId("signal-card-note-4101"));
    fireEvent.click(screen.getByTestId("signal-card-review-4101"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("signal-card-copy-4101"));
    });

    expect(screen.getByTestId("signal-card-pin-4101")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(readPinnedTickers()).toEqual(["NVDA"]);
    expect(screen.getByTestId("signal-card-copy-4101")).toHaveAttribute(
      "data-copied",
      "true",
    );
    expect(screen.getByTestId("signal-card-note-4101")).toHaveAttribute(
      "data-saved",
      "true",
    );
    expect(screen.getByTestId("signal-card-review-4101")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("signal-card-in-book-4101")).toHaveTextContent(
      "In Book",
    );

    // Strictly one <Link> on the card
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/signals/4101");

    // 30s brief still fires cleanly
    fireEvent.click(screen.getByTestId("signal-card-30s-btn"));
    expect(onQuickBrief).toHaveBeenCalledWith("NVDA");
  });

  // 20
  it("enforces static and DOM surface hygiene, zero nested interactive controls inside <a>, zero duplicate checkmarks, and mobile-safe wrapping", () => {
    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");
    const forbiddenHomePath = ["C:", "Users", ""].join("\\");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/SignalCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(new RegExp(`\\b${forbiddenGlassToken}\\b`));
    expect(source).not.toMatch(new RegExp(forbiddenBlurToken));
    expect(source).not.toContain(forbiddenHomePath);

    const { container } = render(
      <SignalCardItem
        card={makeCard({ id: 4102, ticker: "0700.HK" })}
        deskLabel="Value"
      />,
    );

    const noteBtn = screen.getByTestId("signal-card-note-4102");
    const reviewBtn = screen.getByTestId("signal-card-review-4102");
    const pinBtn = screen.getByTestId("signal-card-pin-4102");
    const copyBtn = screen.getByTestId("signal-card-copy-4102");
    const askBtn = screen.getByTestId("signal-card-ask-4102");

    fireEvent.click(noteBtn);
    fireEvent.click(reviewBtn);

    expect(container.querySelector(`.${forbiddenGlassToken}`)).toBeNull();
    expect(container.innerHTML).not.toContain(forbiddenGlassToken);
    expect(container.innerHTML).not.toContain(forbiddenBlurToken);

    const actionRow = noteBtn.parentElement as HTMLElement;
    expect(actionRow.className).toContain("min-w-0");
    expect(actionRow.className).toContain("max-w-full");
    expect(actionRow.className).toContain("flex-wrap");

    for (const control of [pinBtn, copyBtn, noteBtn, reviewBtn, askBtn]) {
      expect(control.closest("a")).toBeNull();
      expect(control.parentElement).toBe(actionRow);
    }

    for (const activeBtn of [noteBtn, reviewBtn]) {
      expect(activeBtn.textContent).not.toContain("✓");
      expect(activeBtn.textContent).not.toContain("✔");
      expect(activeBtn.querySelectorAll("svg")).toHaveLength(1);
    }
  });
});
