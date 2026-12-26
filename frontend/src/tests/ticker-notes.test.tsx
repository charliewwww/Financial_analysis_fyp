/**
 * Unit & integration tests for Cycle 88 Track 88A:
 * Private Per-Ticker Investment Notebook (`ticker-notes-store.ts`),
 * `TickerDeskJumpBar` solid-opaque `My Note` popover + quick snippets + keyboard safety,
 * and `PinnedIdeasRibbon` live 1-line personal thesis snippets.
 */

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

import { CommandPalette } from "@/components/CommandPalette";
import {
  InstantThesisPulseModal,
  clearInstantPulseCatalystCache,
  clearInstantPulseQuoteCache,
} from "@/components/InstantThesisPulseModal";
import { PinnedIdeasRibbon } from "@/components/PinnedIdeasRibbon";
import { TickerDeskJumpBar } from "@/components/TickerDeskJumpBar";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import {
  resetGuidedDemoWorkspace,
  seedGuidedHkUsDemoWorkspace,
} from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearTickerNotes,
  getTickerNote,
  normalizeNoteTicker,
  readTickerNotes,
  removeTickerNote,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
  TICKER_NOTES_CHANGE_EVENT,
  TICKER_NOTES_STORAGE_KEY,
  useTickerNote,
  useTickerNotes,
} from "@/lib/ticker-notes-store";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
  useRouter: () => ({ push: vi.fn() }),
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
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchRuns: vi.fn(),
  fetchRun: vi.fn(),
  fetchMe: vi.fn(),
  fetchMarkets: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
}));

const originalInnerWidth = window.innerWidth;
const originalInnerHeight = window.innerHeight;

function TickerNotesHookProbe({ ticker }: { ticker: string }) {
  const allNotes = useTickerNotes();
  const singleNote = useTickerNote(ticker);
  return (
    <div data-testid="notes-probe">
      <span data-testid="probe-count">{Object.keys(allNotes).length}</span>
      <span data-testid="probe-single">{singleNote?.note ?? ""}</span>
    </div>
  );
}

function MarketObserver() {
  const { market } = useMarket();
  return <span data-testid="active-market">{market}</span>;
}

function makePulseCard(
  ticker: string,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  return {
    id: 700,
    ticker,
    run_id: `run-${ticker}`,
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: `${ticker} thesis remains constructive.`,
    key_catalyst: "Data center demand inflection.",
    key_risk: "Margin pressure below support.",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    price_snapshot: [{ ticker, currency: ticker.endsWith(".HK") ? "HKD" : "USD", price: 150, change_1d_pct: 1.5 }],
    technical_snapshot: [
      {
        ticker,
        sma_20: 142,
        sma_50: 135,
        support_level: 132,
        resistance_level: 175,
        rsi_14: 58,
      },
    ],
    sector_context: null,
    created_at: "2026-12-23T09:00:00Z",
    status: "active",
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  clearTickerNotes();
  clearPinnedTickers();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
});

afterEach(() => {
  cleanup();
  clearTickerNotes();
  clearPinnedTickers();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  window.localStorage.clear();
  document.body.style.overflow = "";
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: originalInnerWidth,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: originalInnerHeight,
  });
  vi.restoreAllMocks();
});

// ── 1. ticker-notes-store CRUD, Normalization, Truncation & Corrupt Recovery ──

describe("ticker-notes-store", () => {
  it("normalizes US and HKEX ticker symbols consistently (uppercase, trim, bare numeric HK padding)", () => {
    expect(normalizeNoteTicker("  nvda  ")).toBe("NVDA");
    expect(normalizeNoteTicker("brk.b")).toBe("BRK.B");
    expect(normalizeNoteTicker("700")).toBe("0700.HK");
    expect(normalizeNoteTicker("0700.hk")).toBe("0700.HK");
    expect(normalizeNoteTicker("00700")).toBe("0700.HK");
    expect(normalizeNoteTicker("9988")).toBe("9988.HK");
    expect(normalizeNoteTicker("9988.HK")).toBe("9988.HK");
    expect(normalizeNoteTicker("   ")).toBe("");
    expect(normalizeNoteTicker("0000")).toBe("");
  });

  it("supports save, read, get, truncation to 200 chars, empty-save deletion, remove, and clear", () => {
    const fixedNow = new Date("2026-12-23T12:00:00.000Z");
    const changeEvents: Event[] = [];
    const listener = (e: Event) => changeEvents.push(e);
    window.addEventListener(TICKER_NOTES_CHANGE_EVENT, listener);

    try {
      expect(readTickerNotes()).toEqual({});
      expect(getTickerNote("NVDA")).toBeNull();

      // Save with trim + newline flattening + normalization
      const savedHk = saveTickerNote(
        "700",
        "  Core compounder hold\nWait for HKEX pullback  ",
        fixedNow,
      );
      expect(savedHk).toEqual({
        ticker: "0700.HK",
        note: "Core compounder hold Wait for HKEX pullback",
        updatedAt: "2026-12-23T12:00:00.000Z",
      });
      expect(getTickerNote("0700.hk")).toEqual(savedHk);

      // Truncate overly long notes to TICKER_NOTE_MAX_LENGTH (200)
      const longText = "A".repeat(260);
      const savedLong = saveTickerNote("nvda", longText, fixedNow);
      expect(savedLong).not.toBeNull();
      expect(savedLong?.ticker).toBe("NVDA");
      expect(savedLong?.note).toHaveLength(TICKER_NOTE_MAX_LENGTH);
      expect(Object.keys(readTickerNotes()).sort()).toEqual(["0700.HK", "NVDA"]);

      // Saving empty/whitespace deletes the note cleanly and returns null
      const deleted = saveTickerNote("NVDA", "    ", fixedNow);
      expect(deleted).toBeNull();
      expect(getTickerNote("NVDA")).toBeNull();
      expect(Object.keys(readTickerNotes())).toEqual(["0700.HK"]);

      // Remove remaining note -> removes localStorage key completely
      removeTickerNote("0700.HK");
      expect(readTickerNotes()).toEqual({});
      expect(window.localStorage.getItem(TICKER_NOTES_STORAGE_KEY)).toBeNull();

      // Clear wipes multiple saved notes
      saveTickerNote("LLY", "Watch GLP-1 supply", fixedNow);
      saveTickerNote("MSFT", "Hold through earnings", fixedNow);
      expect(Object.keys(readTickerNotes())).toHaveLength(2);
      clearTickerNotes();
      expect(readTickerNotes()).toEqual({});
      expect(window.localStorage.getItem(TICKER_NOTES_STORAGE_KEY)).toBeNull();
      expect(changeEvents.length).toBeGreaterThanOrEqual(5);
    } finally {
      window.removeEventListener(TICKER_NOTES_CHANGE_EVENT, listener);
    }
  });

  it("recovers gracefully from corrupt JSON or wrong shapes in localStorage without throwing", () => {
    window.localStorage.setItem(TICKER_NOTES_STORAGE_KEY, "{broken json!!");
    expect(readTickerNotes()).toEqual({});
    expect(getTickerNote("NVDA")).toBeNull();

    window.localStorage.setItem(TICKER_NOTES_STORAGE_KEY, JSON.stringify(["not", "a", "map"]));
    expect(readTickerNotes()).toEqual({});

    window.localStorage.setItem(
      TICKER_NOTES_STORAGE_KEY,
      JSON.stringify({
        NVDA: { ticker: "nvda", note: "  Valid thesis  ", updatedAt: "2026-12-23T00:00:00Z" },
        EMPTY: { ticker: "EMPTY", note: "   ", updatedAt: "" },
        BAD: "not-an-object",
      }),
    );
    expect(readTickerNotes()).toEqual({
      NVDA: {
        ticker: "NVDA",
        note: "Valid thesis",
        updatedAt: "2026-12-23T00:00:00Z",
      },
    });
  });

  it("synchronizes useTickerNotes and useTickerNote live via useSyncExternalStore without infinite re-render warnings", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(<TickerNotesHookProbe ticker="0700.HK" />);
    expect(screen.getByTestId("probe-count")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-single")).toHaveTextContent("");

    act(() => {
      saveTickerNote("700", "Wait for pullback below HK$360");
    });
    expect(screen.getByTestId("probe-count")).toHaveTextContent("1");
    expect(screen.getByTestId("probe-single")).toHaveTextContent(
      "Wait for pullback below HK$360",
    );

    // Simulate cross-tab StorageEvent
    act(() => {
      window.localStorage.setItem(
        TICKER_NOTES_STORAGE_KEY,
        JSON.stringify({
          "0700.HK": {
            ticker: "0700.HK",
            note: "Updated in second tab",
            updatedAt: "2026-12-23T15:00:00.000Z",
          },
          LLY: {
            ticker: "LLY",
            note: "Core compounder hold",
            updatedAt: "2026-12-23T15:00:00.000Z",
          },
        }),
      );
      window.dispatchEvent(
        new StorageEvent("storage", { key: TICKER_NOTES_STORAGE_KEY }),
      );
    });
    expect(screen.getByTestId("probe-count")).toHaveTextContent("2");
    expect(screen.getByTestId("probe-single")).toHaveTextContent(
      "Updated in second tab",
    );

    act(() => {
      clearTickerNotes();
    });
    expect(screen.getByTestId("probe-count")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-single")).toHaveTextContent("");
    expect(errorSpy).not.toHaveBeenCalled();
  });
});

// ── 2. TickerDeskJumpBar Personal Note Button & Solid-Opaque Popover ─────────

describe("TickerDeskJumpBar personal note popover", () => {
  it("opens a 100% solid opaque popover (zero al-glass/backdrop-blur), supports quick snippets, live counter, Save Note + complete sound, saved indicator, and Clear", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<TickerDeskJumpBar ticker="NVDA" onOpenBuyCheck={vi.fn()} />);

    const noteBtn = screen.getByTestId("jump-bar-note-btn");
    expect(noteBtn).toHaveTextContent("My Note");
    expect(noteBtn).toHaveAttribute("aria-expanded", "false");
    expect(noteBtn).toHaveAttribute("aria-haspopup", "dialog");
    expect(noteBtn.className).toContain("print:hidden");
    expect(screen.queryByTestId("jump-bar-note-saved-dot")).not.toBeInTheDocument();

    // Click to open popover
    fireEvent.click(noteBtn);
    expect(noteBtn).toHaveAttribute("aria-expanded", "true");
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const popover = screen.getByTestId("ticker-note-popover");
    expect(popover).toHaveAttribute("role", "dialog");
    expect(popover).toHaveAttribute("aria-label", "Personal thesis note for NVDA");
    expect(popover).toHaveTextContent("Private Note · NVDA");
    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    expect(popover.className).toContain("max-w-[calc(100vw-24px)]");
    expect(popover.style.isolation).toBe("isolate");
    expect(popover.className).not.toContain("al-glass");
    expect(popover.innerHTML).not.toContain("al-glass");
    expect(popover.innerHTML).not.toContain("backdrop-blur");

    // Clear button hidden when no note exists yet
    expect(screen.queryByTestId("ticker-note-clear-btn")).not.toBeInTheDocument();

    // Live character counter starts at 0/200
    const counter = screen.getByTestId("ticker-note-counter");
    expect(counter).toHaveTextContent("0/200");

    // Quick-insert snippets fill & append cleanly with tick sound
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("ticker-note-snippet-0"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    const textarea = screen.getByTestId(
      "ticker-note-textarea",
    ) as HTMLTextAreaElement;
    expect(textarea.value).toBe("Wait for pullback");
    expect(counter).toHaveTextContent("17/200");

    fireEvent.click(screen.getByTestId("ticker-note-snippet-1"));
    expect(textarea.value).toBe("Wait for pullback · Watch next earnings");

    // Clicking duplicate snippet does not double-append
    fireEvent.click(screen.getByTestId("ticker-note-snippet-0"));
    expect(textarea.value).toBe("Wait for pullback · Watch next earnings");

    // Save Note stores entry, plays complete sound, closes popover, updates button
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("ticker-note-save-btn"));
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();
    expect(noteBtn).toHaveAttribute("aria-expanded", "false");
    expect(noteBtn).toHaveTextContent("Note ✓");
    expect(noteBtn).toHaveAttribute(
      "title",
      "Wait for pullback · Watch next earnings",
    );
    expect(screen.getByTestId("jump-bar-note-saved-dot")).toBeInTheDocument();
    expect(getTickerNote("NVDA")?.note).toBe(
      "Wait for pullback · Watch next earnings",
    );

    // Reopen -> pre-populated with saved note + Clear button visible
    fireEvent.click(noteBtn);
    const reopenedTextarea = screen.getByTestId(
      "ticker-note-textarea",
    ) as HTMLTextAreaElement;
    expect(reopenedTextarea.value).toBe(
      "Wait for pullback · Watch next earnings",
    );
    const clearBtn = screen.getByTestId("ticker-note-clear-btn");
    expect(clearBtn).toBeInTheDocument();

    // Clear deletes saved note, plays tick, closes popover, reverts button
    soundSpy.mockClear();
    fireEvent.click(clearBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();
    expect(getTickerNote("NVDA")).toBeNull();
    expect(noteBtn).toHaveTextContent("My Note");
    expect(screen.queryByTestId("jump-bar-note-saved-dot")).not.toBeInTheDocument();
  });

  it("supports Cmd/Ctrl+Enter to save, Escape to close, outside click to close, and mobile 390x844 centered clamping with 0px overflow", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Simulate mobile 390x844 viewport
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 390,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: 844,
    });

    render(<TickerDeskJumpBar ticker="0700.HK" onOpenBuyCheck={vi.fn()} />);

    const noteBtn = screen.getByTestId("jump-bar-note-btn");
    vi.spyOn(noteBtn, "getBoundingClientRect").mockReturnValue({
      top: 120,
      bottom: 148,
      left: 260,
      right: 340,
      width: 80,
      height: 28,
      x: 260,
      y: 120,
      toJSON: () => ({}),
    });

    // Open on mobile 390x844 -> centered strictly inside [12, 390 - width - 12]
    fireEvent.click(noteBtn);
    const popover = screen.getByTestId("ticker-note-popover");
    const leftPx = Number.parseFloat(popover.style.left);
    expect(Number.isFinite(leftPx)).toBe(true);
    expect(leftPx).toBeGreaterThanOrEqual(12);
    expect(leftPx + 352).toBeLessThanOrEqual(390 - 12);

    // Type note and press Ctrl+Enter -> saves and closes
    const textarea = screen.getByTestId("ticker-note-textarea");
    fireEvent.change(textarea, {
      target: { value: "Respect HK$334 stop discipline." },
    });
    soundSpy.mockClear();
    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();
    expect(getTickerNote("0700.HK")?.note).toBe(
      "Respect HK$334 stop discipline.",
    );

    // Reopen and close via Escape
    fireEvent.click(noteBtn);
    expect(screen.getByTestId("ticker-note-popover")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();

    // Reopen and close via outside click
    fireEvent.click(noteBtn);
    expect(screen.getByTestId("ticker-note-popover")).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();
  });

  it("prevents global B / P single-key shortcuts in TickerBoard from hijacking typing while the note popover textarea is focused", async () => {
    const api = await import("@/lib/api");
    const sampleCard: SignalCard = {
      id: 901,
      ticker: "NVDA",
      run_id: "run-901",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Blackwell rack demand remains resilient.",
      key_catalyst: "Data center backlog extending through FY27.",
      key_risk: "Break below $130 invalidates trend.",
      confidence: 0.86,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "9/10",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      price_snapshot: [{ ticker: "NVDA", currency: "USD", price: 150, change_1d_pct: 2.1 }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: 140,
          sma_50: 132,
          support_level: 130,
          resistance_level: 178,
          rsi_14: 60,
        },
      ],
      sector_context: null,
      created_at: "2026-06-12T10:00:00Z",
      status: "active",
    };

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "pm@fund.io",
      username: "PM",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-06-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [sampleCard],
      total: 1,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(sampleCard);
    vi.mocked(api.fetchRuns).mockResolvedValue({ items: [], total: 0, page: 1, page_size: 8 });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      sectors: [],
    });
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({ as_of: "2026-06-12T10:00:00Z", items: [] });
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: 1749722400,
      count: 0,
      rows: [],
    });

    const { TickerBoard, clearTickerHeroCatalystCache, clearTickerHeroQuoteCache } =
      await import("@/components/TickerBoard");
    clearTickerHeroCatalystCache();
    clearTickerHeroQuoteCache();

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <TickerBoard initialTicker="NVDA" />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const jumpBar = await screen.findByTestId("ticker-desk-jump-bar");
    const plannerEl = document.getElementById("trade-discipline-planner");
    const plannerScrollSpy = vi.fn();
    if (plannerEl) plannerEl.scrollIntoView = plannerScrollSpy;

    // Open private note popover from jump bar
    fireEvent.click(within(jumpBar).getByTestId("jump-bar-note-btn"));
    const textarea = screen.getByTestId("ticker-note-textarea");
    textarea.focus();

    // Typing B / P inside the note popover textarea must NEVER open Buy Check or scroll Trade Plan
    fireEvent.keyDown(textarea, { key: "b" });
    fireEvent.keyDown(textarea, { key: "B", shiftKey: true });
    fireEvent.keyDown(textarea, { key: "p" });
    fireEvent.keyDown(textarea, { key: "P", shiftKey: true });

    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
    expect(plannerScrollSpy).not.toHaveBeenCalled();
  });
});

// ── 3. PinnedIdeasRibbon Personal Thesis Note Integration ────────────────────

describe("PinnedIdeasRibbon personal note snippets", () => {
  it("shows live calm 1-line pinned-idea-note-${ticker} snippets only for pinned tickers with notes, syncs live with TickerDeskJumpBar, and preserves zero al-glass / zero nested anchors", () => {
    togglePinnedTicker("9988.HK");
    togglePinnedTicker("LLY");
    saveTickerNote("LLY", "Wait for pullback near 20d SMA before starter buy.");

    render(
      <>
        <PinnedIdeasRibbon />
        <TickerDeskJumpBar ticker="9988.HK" />
      </>,
    );

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(ribbon.className).not.toContain("al-glass");
    expect(ribbon.innerHTML).not.toContain("al-glass");
    expect(ribbon.innerHTML).not.toContain("backdrop-blur");
    expect(ribbon.querySelectorAll("a a")).toHaveLength(0);
    expect(ribbon.querySelectorAll("a button")).toHaveLength(0);
    expect(ribbon.querySelectorAll("button a")).toHaveLength(0);

    // LLY shows its 1-line note snippet with title tooltip and line-clamp-1
    const llyNote = within(ribbon).getByTestId("pinned-idea-note-LLY");
    expect(llyNote).toHaveTextContent(
      "Wait for pullback near 20d SMA before starter buy.",
    );
    expect(llyNote).toHaveAttribute(
      "title",
      "Wait for pullback near 20d SMA before starter buy.",
    );
    expect(llyNote.innerHTML).toContain("line-clamp-1");

    // 9988.HK has no note yet -> no note snippet rendered
    expect(
      within(ribbon).queryByTestId("pinned-idea-note-9988.HK"),
    ).not.toBeInTheDocument();

    // Save a note for 9988.HK via TickerDeskJumpBar -> PinnedIdeasRibbon updates instantaneously
    fireEvent.click(screen.getByTestId("jump-bar-note-btn"));
    fireEvent.click(screen.getByTestId("ticker-note-snippet-2"));
    fireEvent.click(screen.getByTestId("ticker-note-save-btn"));

    const hkNote = within(ribbon).getByTestId("pinned-idea-note-9988.HK");
    expect(hkNote).toHaveTextContent("Core compounder hold");
    expect(hkNote).toHaveAttribute("title", "Core compounder hold");

    // Clear 9988.HK note -> snippet disappears live
    fireEvent.click(screen.getByTestId("jump-bar-note-btn"));
    fireEvent.click(screen.getByTestId("ticker-note-clear-btn"));
    expect(
      within(ribbon).queryByTestId("pinned-idea-note-9988.HK"),
    ).not.toBeInTheDocument();
  });

  it("closes the open note popover cleanly when switching tickers on TickerDeskJumpBar without leaking draft state", () => {
    saveTickerNote("0700.HK", "Tencent core compounder note");

    const { rerender } = render(<TickerDeskJumpBar ticker="NVDA" />);
    fireEvent.click(screen.getByTestId("jump-bar-note-btn"));
    fireEvent.change(screen.getByTestId("ticker-note-textarea"), {
      target: { value: "Unsaved NVDA draft" },
    });
    expect(screen.getByTestId("ticker-note-popover")).toBeInTheDocument();

    // Switch ticker prop -> popover closes automatically, button shows 0700.HK saved state
    rerender(<TickerDeskJumpBar ticker="0700.HK" />);
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();
    const noteBtn = screen.getByTestId("jump-bar-note-btn");
    expect(noteBtn).toHaveTextContent("Note ✓");
    expect(noteBtn).toHaveAttribute("title", "Tencent core compounder note");

    // Reopening for 0700.HK loads 0700.HK's saved note, never the unsaved NVDA draft
    fireEvent.click(noteBtn);
    expect(
      (screen.getByTestId("ticker-note-textarea") as HTMLTextAreaElement).value,
    ).toBe("Tencent core compounder note");
  });

  it("showcases live seeded private notes on LLY and 9988.HK inside PinnedIdeasRibbon in Guided Demo mode and clears cleanly on Reset Demo", () => {
    seedGuidedHkUsDemoWorkspace(new Date("2026-12-23T09:00:00Z"));

    render(<PinnedIdeasRibbon />);

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(within(ribbon).getByTestId("pinned-idea-note-LLY")).toHaveTextContent(
      /pullback/i,
    );
    expect(
      within(ribbon).getByTestId("pinned-idea-note-9988.HK"),
    ).toHaveTextContent(/earnings/i);

    act(() => {
      resetGuidedDemoWorkspace();
    });

    expect(
      screen.queryByTestId("home-pinned-ideas-ribbon"),
    ).not.toBeInTheDocument();
  });
});

// ── 4. InstantThesisPulseModal Inline Quick-Note & Keyboard Isolation ───────

describe("InstantThesisPulseModal inline private note editor", () => {
  it("toggles solid-surface inline note editor, saves with audio cue, shows saved-note preview with click-to-edit, supports Enter/Cmd+Enter save, and clears cleanly", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[makePulseCard("NVDA")]}
        onClose={vi.fn()}
      />,
    );

    const drawer = screen.getByTestId("instant-brief-drawer");
    const toggleBtn = within(drawer).getByTestId("pulse-note-toggle");
    expect(toggleBtn).toHaveTextContent("My Note");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(
      within(drawer).queryByTestId("pulse-saved-note-preview"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("pulse-note-editor"),
    ).not.toBeInTheDocument();

    // Open inline editor -> plays tick, renders solid surface with zero al-glass
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");

    const editor = within(drawer).getByTestId("pulse-note-editor");
    expect(editor.className).toContain("bg-white");
    expect(editor.className).toContain("dark:bg-[#161e2e]");
    expect(editor.className).not.toContain("al-glass");
    expect(editor.innerHTML).not.toContain("al-glass");
    expect(
      within(editor).queryByTestId("pulse-note-clear-btn"),
    ).not.toBeInTheDocument();

    const input = within(editor).getByTestId(
      "pulse-note-input",
    ) as HTMLInputElement;
    expect(input).toHaveAttribute("maxLength", String(TICKER_NOTE_MAX_LENGTH));

    fireEvent.change(input, {
      target: { value: "Check CoWoS packaging capacity on earnings call" },
    });

    // Click Save -> persists note, plays complete sound, closes editor, renders saved preview
    soundSpy.mockClear();
    fireEvent.click(within(editor).getByTestId("pulse-note-save-btn"));
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(getTickerNote("NVDA")?.note).toBe(
      "Check CoWoS packaging capacity on earnings call",
    );
    expect(
      within(drawer).queryByTestId("pulse-note-editor"),
    ).not.toBeInTheDocument();
    expect(toggleBtn).toHaveTextContent("Note ✓");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn.style.color).toBe("var(--al-gold)");

    const preview = within(drawer).getByTestId("pulse-saved-note-preview");
    expect(preview).toHaveTextContent(
      "Check CoWoS packaging capacity on earnings call",
    );

    // Clicking saved preview re-opens editor pre-populated, Cmd/Ctrl+Enter saves update
    soundSpy.mockClear();
    fireEvent.click(preview);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    const editInput = within(drawer).getByTestId(
      "pulse-note-input",
    ) as HTMLInputElement;
    expect(editInput.value).toBe(
      "Check CoWoS packaging capacity on earnings call",
    );
    expect(
      within(drawer).getByTestId("pulse-note-clear-btn"),
    ).toBeInTheDocument();

    fireEvent.change(editInput, {
      target: { value: "Hold core position into Blackwell ramp" },
    });
    soundSpy.mockClear();
    fireEvent.keyDown(editInput, { key: "Enter", ctrlKey: true });
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(getTickerNote("NVDA")?.note).toBe(
      "Hold core position into Blackwell ramp",
    );

    // Reopen and press plain Enter to save updated note
    fireEvent.click(within(drawer).getByTestId("pulse-saved-note-preview"));
    const editInput2 = within(drawer).getByTestId("pulse-note-input");
    fireEvent.change(editInput2, {
      target: { value: "Wait for $140 support test" },
    });
    soundSpy.mockClear();
    fireEvent.keyDown(editInput2, { key: "Enter" });
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(getTickerNote("NVDA")?.note).toBe("Wait for $140 support test");

    // Reopen and click Clear -> deletes note with tick sound and hides preview
    fireEvent.click(within(drawer).getByTestId("pulse-note-toggle"));
    soundSpy.mockClear();
    fireEvent.click(within(drawer).getByTestId("pulse-note-clear-btn"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getTickerNote("NVDA")).toBeNull();
    expect(toggleBtn).toHaveTextContent("My Note");
    expect(
      within(drawer).queryByTestId("pulse-saved-note-preview"),
    ).not.toBeInTheDocument();
  });

  it("isolates ArrowLeft, ArrowRight, R, and Escape while typing in pulse-note-input so Blitz hotkeys never fire and Escape closes editor before drawer", () => {
    const onNavigateTicker = vi.fn();
    const onToggleReviewed = vi.fn();
    const onClose = vi.fn();

    render(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[makePulseCard("NVDA"), makePulseCard("0700.HK", { id: 701 })]}
        tickerQueue={["NVDA", "0700.HK", "MSFT"]}
        reviewedTickers={new Set()}
        onNavigateTicker={onNavigateTicker}
        onToggleReviewed={onToggleReviewed}
        onClose={onClose}
      />,
    );

    const drawer = screen.getByTestId("instant-brief-drawer");
    fireEvent.click(within(drawer).getByTestId("pulse-note-toggle"));
    const input = within(drawer).getByTestId("pulse-note-input");
    input.focus();

    // Typing ArrowLeft, ArrowRight, r, R inside pulse-note-input must NEVER step or mark reviewed
    fireEvent.keyDown(input, { key: "ArrowLeft" });
    fireEvent.keyDown(input, { key: "ArrowRight" });
    fireEvent.keyDown(input, { key: "r" });
    fireEvent.keyDown(input, { key: "R" });

    expect(onNavigateTicker).not.toHaveBeenCalled();
    expect(onToggleReviewed).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(within(drawer).getByTestId("pulse-note-editor")).toBeInTheDocument();

    // First Escape inside pulse-note-input closes ONLY the inline editor; drawer stays open
    fireEvent.keyDown(input, { key: "Escape" });
    expect(
      within(drawer).queryByTestId("pulse-note-editor"),
    ).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("instant-brief-drawer")).toBeInTheDocument();

    // Second Escape (now that editor is closed) closes the Blitz drawer cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("auto-resets the inline note editor cleanly when switching tickers without leaking unsaved draft text", () => {
    saveTickerNote("0700.HK", "Respect HK$350 hard stop on WeChat beat");

    const cards = [makePulseCard("NVDA"), makePulseCard("0700.HK", { id: 701 })];
    const { rerender } = render(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={cards}
        tickerQueue={["NVDA", "0700.HK"]}
        onNavigateTicker={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const drawer = screen.getByTestId("instant-brief-drawer");
    fireEvent.click(within(drawer).getByTestId("pulse-note-toggle"));
    fireEvent.change(within(drawer).getByTestId("pulse-note-input"), {
      target: { value: "Unsaved NVDA reminder" },
    });
    expect(within(drawer).getByTestId("pulse-note-editor")).toBeInTheDocument();

    // Switch ticker to 0700.HK -> editor auto-closes, shows 0700.HK saved banner
    rerender(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={cards}
        tickerQueue={["NVDA", "0700.HK"]}
        onNavigateTicker={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(
      within(drawer).queryByTestId("pulse-note-editor"),
    ).not.toBeInTheDocument();
    expect(within(drawer).getByTestId("pulse-note-toggle")).toHaveTextContent(
      "Note ✓",
    );
    expect(
      within(drawer).getByTestId("pulse-saved-note-preview"),
    ).toHaveTextContent("Respect HK$350 hard stop on WeChat beat");

    // Reopening editor on 0700.HK loads 0700.HK's saved note, never NVDA's draft
    fireEvent.click(within(drawer).getByTestId("pulse-note-toggle"));
    expect(
      (within(drawer).getByTestId("pulse-note-input") as HTMLInputElement)
        .value,
    ).toBe("Respect HK$350 hard stop on WeChat beat");
  });
});

// ── 5. CommandPalette YOUR NOTES Full-Text & Bilingual Search ────────────────

describe("CommandPalette YOUR NOTES search group", () => {
  it("matches private notes by full-text content, ticker symbol, and bilingual note triggers sorted by updatedAt desc, switches market on HKEX click, and suppresses bogus Analyze rows", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Seed 7 notes with distinct timestamps so newest-6 ordering is deterministic
    saveTickerNote("AMD", "Oldest MI350 note", new Date("2026-12-17T10:00:00Z"));
    saveTickerNote("AAPL", "Services growth check", new Date("2026-12-18T10:00:00Z"));
    saveTickerNote("MSFT", "Azure capex discipline", new Date("2026-12-19T10:00:00Z"));
    saveTickerNote("LLY", "GLP-1 supply ramp watch", new Date("2026-12-20T10:00:00Z"));
    saveTickerNote("9988.HK", "Cloud acceleration watch", new Date("2026-12-21T10:00:00Z"));
    saveTickerNote("NVDA", "Check CoWoS packaging capacity on earnings", new Date("2026-12-22T10:00:00Z"));
    saveTickerNote("0700.HK", "Core HKEX compounder hold below HK$380", new Date("2026-12-23T10:00:00Z"));

    render(
      <MarketProvider>
        <MarketObserver />
        <CommandPalette />
      </MarketProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // 1. Empty query stays clean — YOUR NOTES group is hidden when query is empty
    expect(within(dialog).queryByTestId("cmdk-notes-group")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("YOUR NOTES")).not.toBeInTheDocument();

    // 2. Full-text note search: "CoWoS" matches NVDA note with excerpt & US badge
    fireEvent.change(input, { target: { value: "CoWoS" } });
    const cowosGroup = within(dialog).getByTestId("cmdk-notes-group");
    expect(cowosGroup).toHaveTextContent("YOUR NOTES");
    const nvdaNoteRow = within(cowosGroup).getByTestId("cmdk-note-NVDA");
    expect(nvdaNoteRow).toHaveTextContent("NVDA · Private Note");
    expect(nvdaNoteRow).toHaveTextContent("Check CoWoS packaging capacity on earnings");
    expect(nvdaNoteRow).toHaveTextContent("US");
    expect(nvdaNoteRow).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(within(cowosGroup).getAllByRole("option")).toHaveLength(1);

    // 3. Bilingual note triggers list up to 6 notes sorted by updatedAt desc with zero bogus Analyze rows
    for (const term of ["note", "notes", "memo", "notebook", "筆記", "備忘"]) {
      fireEvent.change(input, { target: { value: term } });
      const notesGroup = within(dialog).getByTestId("cmdk-notes-group");
      expect(notesGroup).toHaveTextContent("YOUR NOTES");
      const noteOpts = within(notesGroup).getAllByRole("option");
      expect(noteOpts).toHaveLength(6);
      // Newest note (0700.HK) first, NVDA second, oldest (AMD) excluded by 6-item cap
      expect(noteOpts[0]).toHaveAttribute("data-testid", "cmdk-note-0700.HK");
      expect(noteOpts[0]).toHaveTextContent("0700.HK · Private Note");
      expect(noteOpts[0]).toHaveTextContent("HKEX");
      expect(noteOpts[1]).toHaveAttribute("data-testid", "cmdk-note-NVDA");
      expect(within(notesGroup).queryByTestId("cmdk-note-AMD")).not.toBeInTheDocument();
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }

    // 4. Clicking 0700.HK note switches active market to HKEX, plays tick, and closes palette
    fireEvent.change(input, { target: { value: "筆記" } });
    soundSpy.mockClear();
    expect(screen.getByTestId("active-market")).toHaveTextContent("us");
    fireEvent.click(within(dialog).getByTestId("cmdk-note-0700.HK"));
    expect(screen.getByTestId("active-market")).toHaveTextContent("hk");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();
  });

  it("keeps YOUR NOTES 100% hidden when 0 private notes exist and never spawns bogus Analyze rows on bilingual note triggers", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    render(
      <MarketProvider>
        <CommandPalette />
      </MarketProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    expect(within(dialog).queryByTestId("cmdk-notes-group")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("YOUR NOTES")).not.toBeInTheDocument();

    for (const term of ["note", "NOTE", "notes", "memo", "notebook", "筆記", "備忘"]) {
      fireEvent.change(input, { target: { value: term } });
      expect(within(dialog).queryByTestId("cmdk-notes-group")).not.toBeInTheDocument();
      expect(within(dialog).queryByText("YOUR NOTES")).not.toBeInTheDocument();
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }
  });
});
