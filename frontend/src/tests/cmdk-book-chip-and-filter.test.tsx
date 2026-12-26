/**
 * Unit + integration tests for Cycle 184 Track 184A:
 * CommandPalette (⌘K) Conditional `In Book (N)` Quick-Filter Chip &
 * Bilingual `YOUR PORTFOLIO BOOK` Section (`cmdk-chip-book`, `cmdk-group-book`,
 * `cmdk-book-clear-btn`, and exported `isBookFilterQuery`).
 */

import { readFileSync } from "node:fs";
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

import * as deskAudio from "@/lib/desk-audio";
import { resetGuidedDemoWorkspace } from "@/lib/demo-workspace-seed";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  getPortfolioState,
  PORTFOLIO_HOLDINGS_CHANGE_EVENT,
  PORTFOLIO_STORAGE_KEY,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  CommandPalette,
  isBookFilterQuery,
  RECENT_CMDK_STORAGE_KEY,
} from "@/components/CommandPalette";

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

function MarketObserver() {
  const { market } = useMarket();
  return <span data-testid="active-market">{market}</span>;
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <MarketObserver />
        {ui}
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler AI rack demand remains resilient.",
    key_catalyst: "CoWoS capacity ramp",
    key_risk: "Export license tightening",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-24T09:00:00Z",
    status: "active",
    ...overrides,
  };
}

function openCommandPalette() {
  fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
  const dialog = screen.getByRole("dialog", { name: /command palette/i });
  const input = within(dialog).getByLabelText(/search commands and tickers/i);
  return { dialog, input };
}

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  resetGuidedDemoWorkspace();
  clearPortfolioState();
  clearPinnedTickers();
  clearAllLevelAlerts();
  clearTickerNotes();
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 40,
  });
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  resetGuidedDemoWorkspace();
  clearPortfolioState();
  clearPinnedTickers();
  clearAllLevelAlerts();
  clearTickerNotes();
  window.localStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure Helper: isBookFilterQuery ────────────────────────────────────────

describe("isBookFilterQuery", () => {
  it("matches English portfolio-book queries case-insensitively with trimming and space normalization", () => {
    for (const term of [
      "book",
      "BOOK",
      "  Book  ",
      "in book",
      "In Book",
      "  IN   BOOK ",
      "my book",
      "MY BOOK",
      "held",
      "HELD",
      "holdings",
      "Holdings",
      "  holdings  ",
    ]) {
      expect(isBookFilterQuery(term), `expected true for "${term}"`).toBe(true);
    }
  });

  it("matches Traditional and Simplified Chinese portfolio-book queries cleanly", () => {
    for (const term of ["持倉", "持股", "持仓", "  持倉  ", " 持股 ", "  持仓"]) {
      expect(isBookFilterQuery(term), `expected true for "${term}"`).toBe(true);
    }
  });

  it("rejects empty strings, tickers, partial words, and unrelated bookmark/note/pinned queries", () => {
    for (const term of [
      "",
      "   ",
      "nvda",
      "0700.HK",
      "bookmark",
      "bookmarks",
      "notebook",
      "books",
      "booking",
      "inbook",
      "mybook",
      "portfolio",
      "pinned",
      "書籤",
      "alert",
      "note",
    ]) {
      expect(isBookFilterQuery(term), `expected false for "${term}"`).toBe(false);
    }
  });
});

// ── 2. Conditional Visibility & Empty-Portfolio Guards ───────────────────────

describe("CommandPalette In Book chip & empty-portfolio behavior", () => {
  it("hides cmdk-chip-book when 0 holdings exist even when alerts or pins show cmdk-quick-chips", () => {
    renderWithProviders(<CommandPalette />);
    const { dialog } = openCommandPalette();

    expect(within(dialog).queryByTestId("cmdk-chip-book")).not.toBeInTheDocument();
    expect(within(dialog).queryByTestId("cmdk-quick-chips")).not.toBeInTheDocument();

    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:stop",
        ticker: "NVDA",
        kind: "stop",
        label: "Hard Stop",
        price: 175,
        direction: "below",
        currencyPrefix: "$",
      });
      togglePinnedTicker("0700.HK");
    });

    const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");
    expect(within(chipsBar).getByTestId("cmdk-chip-alerts")).toBeInTheDocument();
    expect(within(chipsBar).getByTestId("cmdk-chip-pinned")).toBeInTheDocument();
    expect(within(chipsBar).queryByTestId("cmdk-chip-book")).not.toBeInTheDocument();
  });

  it("keeps cmdk-group-book hidden with 0 holdings, suppresses bogus Analyze BOOK/HELD rows, and preserves /portfolio workflow on holdings/持倉", () => {
    renderWithProviders(<CommandPalette />);
    const { dialog, input } = openCommandPalette();

    for (const term of [
      "book",
      "BOOK",
      "in book",
      "my book",
      "held",
      "HELD",
      "holdings",
      "持倉",
      "持股",
      "持仓",
    ]) {
      fireEvent.change(input, { target: { value: term } });
      expect(within(dialog).queryByTestId("cmdk-group-book")).not.toBeInTheDocument();
      expect(within(dialog).queryByText(/Analyze BOOK/i)).not.toBeInTheDocument();
      expect(within(dialog).queryByText(/Analyze HELD/i)).not.toBeInTheDocument();
    }

    fireEvent.change(input, { target: { value: "holdings" } });
    expect(within(dialog).getAllByRole("option")[0]).toHaveAttribute(
      "href",
      "/portfolio",
    );

    fireEvent.change(input, { target: { value: "持倉" } });
    expect(within(dialog).getAllByRole("option")[0]).toHaveAttribute(
      "href",
      "/portfolio",
    );
  });

  it("reveals cmdk-chip-book reactively with live count when holdings are added and removes it when cleared", () => {
    renderWithProviders(<CommandPalette />);
    const { dialog } = openCommandPalette();

    expect(within(dialog).getByTestId("cmdk-chip-demo")).toBeInTheDocument();
    expect(within(dialog).queryByTestId("cmdk-chip-book")).not.toBeInTheDocument();

    act(() => {
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 355,
        currency: "HKD",
      });
    });

    expect(within(dialog).queryByTestId("cmdk-chip-demo")).not.toBeInTheDocument();
    const bookChip = within(dialog).getByTestId("cmdk-chip-book");
    expect(bookChip).toHaveTextContent("In Book (1)");
    expect(bookChip).toHaveAttribute("aria-pressed", "false");
    expect(bookChip).toHaveAttribute("data-active", "false");
    expect(bookChip.querySelector("svg")).not.toBeNull();

    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 136.5,
        currency: "USD",
      });
    });
    expect(bookChip).toHaveTextContent("In Book (2)");

    act(() => {
      clearPortfolioState();
    });
    expect(within(dialog).queryByTestId("cmdk-chip-book")).not.toBeInTheDocument();
    expect(within(dialog).getByTestId("cmdk-chip-demo")).toBeInTheDocument();
  });
});

// ── 3. Chip Toggle, Active Brushed-Gold Styling & Results Group ──────────────

describe("CommandPalette In Book chip interaction & YOUR PORTFOLIO BOOK group", () => {
  it("clicking cmdk-chip-book sets query to 'book', focuses input, plays tick, activates chip, and renders YOUR PORTFOLIO BOOK", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    renderWithProviders(<CommandPalette />);
    const { dialog, input } = openCommandPalette();

    const bookChip = within(dialog).getByTestId("cmdk-chip-book");
    expect(bookChip).toHaveTextContent("In Book (2)");
    expect(bookChip).toHaveAttribute("aria-pressed", "false");
    expect(bookChip).toHaveAttribute("data-active", "false");

    soundSpy.mockClear();
    fireEvent.click(bookChip);

    expect(input).toHaveValue("book");
    expect(document.activeElement).toBe(input);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(bookChip).toHaveAttribute("aria-pressed", "true");
    expect(bookChip).toHaveAttribute("data-active", "true");

    const bookGroup = within(dialog).getByTestId("cmdk-group-book");
    expect(bookGroup).toHaveTextContent("YOUR PORTFOLIO BOOK");
    const rows = within(bookGroup).getAllByRole("option");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
    expect(rows[0]).toHaveTextContent("0700.HK");
    expect(rows[1]).toHaveTextContent("NVDA");
  });

  it("clicking cmdk-chip-book a second time resets query to empty, plays tick, keeps input focused, and restores default sections", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    renderWithProviders(<CommandPalette />);
    const { dialog, input } = openCommandPalette();
    const bookChip = within(dialog).getByTestId("cmdk-chip-book");

    fireEvent.click(bookChip);
    expect(bookChip).toHaveAttribute("aria-pressed", "true");
    expect(within(dialog).getByTestId("cmdk-group-book")).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("group", { name: "Workspaces" }),
    ).not.toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(bookChip);

    expect(input).toHaveValue("");
    expect(document.activeElement).toBe(input);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(bookChip).toHaveAttribute("aria-pressed", "false");
    expect(bookChip).toHaveAttribute("data-active", "false");
    expect(within(dialog).queryByTestId("cmdk-group-book")).not.toBeInTheDocument();
    expect(
      within(dialog).getByRole("group", { name: "Workspaces" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByTestId("cmdk-portfolio-group")).toBeInTheDocument();
  });

  it("applies high-contrast solid Light & Dark brushed-gold active and neutral inactive classes without chip-btn, glass, or blur", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 140,
      currency: "USD",
    });

    renderWithProviders(<CommandPalette />);
    const { dialog } = openCommandPalette();
    const bookChip = within(dialog).getByTestId("cmdk-chip-book");

    // Inactive solid Light/Dark classes
    expect(bookChip).toHaveClass(
      "min-w-0",
      "max-w-full",
      "border-slate-200",
      "bg-white",
      "text-slate-700",
      "dark:border-slate-700",
      "dark:bg-[#161e2e]",
      "dark:text-slate-200",
    );
    expect(bookChip.className).not.toContain("al-chip-btn");
    expect(bookChip.className).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(bookChip.className).not.toContain(FORBIDDEN_BLUR_TOKEN);
    expect(bookChip).not.toHaveClass("bg-[#fef9eb]", "border-[var(--al-gold)]");

    // Active brushed-gold solid Light/Dark classes
    fireEvent.click(bookChip);
    expect(bookChip).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(bookChip.className).not.toContain("al-chip-btn");
    expect(bookChip.className).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(bookChip.className).not.toContain(FORBIDDEN_BLUR_TOKEN);
  });

  it("renders every holding in YOUR PORTFOLIO BOOK (beyond idle 4-row cap) with canonical tickers, share labels, avg cost, and HKEX/US badges", () => {
    window.localStorage.setItem(
      PORTFOLIO_STORAGE_KEY,
      JSON.stringify({
        holdings: [
          { id: "h1", ticker: "700.hk", shares: 200, avgCost: 352, currency: "HKD", addedAt: "2026-12-01T00:00:00Z" },
          { id: "h2", ticker: "nvda", shares: 15, avgCost: 136.5, currency: "USD", addedAt: "2026-12-02T00:00:00Z" },
          { id: "h3", ticker: "MSFT", shares: 10, avgCost: 438, currency: "USD", addedAt: "2026-12-03T00:00:00Z" },
          { id: "h4", ticker: "1299.HK", shares: 1000, avgCost: 68.5, currency: "HKD", addedAt: "2026-12-04T00:00:00Z" },
          { id: "h5", ticker: "AAPL", shares: 25, avgCost: 220, currency: "USD", addedAt: "2026-12-05T00:00:00Z" },
          { id: "h6", ticker: "AVGO", shares: 8, avgCost: 175, currency: "USD", addedAt: "2026-12-06T00:00:00Z" },
        ],
        idleCashUsd: 5000,
        idleCashHkd: 40000,
      }),
    );
    window.dispatchEvent(new Event(PORTFOLIO_HOLDINGS_CHANGE_EVENT));

    renderWithProviders(<CommandPalette />);
    const { dialog } = openCommandPalette();

    const bookChip = within(dialog).getByTestId("cmdk-chip-book");
    expect(bookChip).toHaveTextContent("In Book (6)");
    fireEvent.click(bookChip);

    const bookGroup = within(dialog).getByTestId("cmdk-group-book");
    const rows = within(bookGroup).getAllByRole("option");
    expect(rows).toHaveLength(6);

    expect(rows[0]).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(rows[0]).toHaveTextContent("0700.HK");
    expect(rows[0]).toHaveTextContent("200 sh");
    expect(rows[0]).toHaveTextContent("HKEX");

    expect(rows[1]).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(rows[1]).toHaveTextContent("NVDA");
    expect(rows[1]).toHaveTextContent("15 sh");
    expect(rows[1]).toHaveTextContent("US");

    expect(rows[3]).toHaveAttribute("href", "/tickers?ticker=1299.HK");
    expect(rows[3]).toHaveTextContent("1,000 sh");
    expect(rows[3]).toHaveTextContent("HKEX");

    expect(rows[4]).toHaveAttribute("href", "/tickers?ticker=AAPL");
    expect(rows[4]).toHaveTextContent("25 sh");

    expect(rows[5]).toHaveAttribute("href", "/tickers?ticker=AVGO");
    expect(rows[5]).toHaveTextContent("8 sh");
    expect(rows[5]).toHaveTextContent("US");
  });

  it("hydrates live signal consensus badges inside YOUR PORTFOLIO BOOK rows", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 701, ticker: "0700.HK", signal: "BULLISH", conviction: 4, confidence: 0.87 }),
        makeSignalCard({ id: 702, ticker: "NVDA", signal: "BEARISH", conviction: 3, confidence: 0.79 }),
        makeSignalCard({ id: 703, ticker: "MSFT", signal: "NEUTRAL", conviction: 3, confidence: 0.74 }),
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });

    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350, currency: "HKD" });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 12, avgCost: 140, currency: "USD" });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 8, avgCost: 430, currency: "USD" });

    renderWithProviders(<CommandPalette />);
    const { dialog } = openCommandPalette();

    fireEvent.click(within(dialog).getByTestId("cmdk-chip-book"));
    const bookGroup = within(dialog).getByTestId("cmdk-group-book");

    await waitFor(() => {
      expect(
        within(bookGroup).getByTestId("cmd-ticker-signal-0700.HK"),
      ).toHaveTextContent(/BULLISH/i);
      expect(
        within(bookGroup).getByTestId("cmd-ticker-signal-NVDA"),
      ).toHaveTextContent(/BEARISH/i);
      expect(
        within(bookGroup).getByTestId("cmd-ticker-signal-MSFT"),
      ).toHaveTextContent(/NEUTRAL/i);
    });
  });

  it("activates cmdk-chip-book & YOUR PORTFOLIO BOOK for all 8 English & Traditional/Simplified Chinese queries with zero duplicate hrefs or false positives", () => {
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" });

    renderWithProviders(<CommandPalette />);
    const { dialog, input } = openCommandPalette();

    for (const term of [
      "book",
      "BOOK",
      "in book",
      "In Book",
      "my book",
      "held",
      "holdings",
      "持倉",
      "持股",
      "持仓",
    ]) {
      fireEvent.change(input, { target: { value: term } });

      const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");
      const bookChip = within(chipsBar).getByTestId("cmdk-chip-book");
      expect(bookChip).toHaveAttribute("aria-pressed", "true");
      expect(bookChip).toHaveAttribute("data-active", "true");

      const bookGroup = within(dialog).getByTestId("cmdk-group-book");
      expect(bookGroup).toHaveTextContent("YOUR PORTFOLIO BOOK");
      const bookRows = within(bookGroup).getAllByRole("option");
      expect(bookRows).toHaveLength(2);
      expect(bookRows[0]).toHaveAttribute("aria-selected", "true");
      expect(bookRows[0]).toHaveTextContent("0700.HK");
      expect(bookRows[1]).toHaveTextContent("NVDA");

      // Zero META ("facebook") or Open Watchlist ("bookmarks") false positives
      expect(within(dialog).queryByText(/Open Watchlist/i)).not.toBeInTheDocument();
      expect(within(dialog).queryByText("META")).not.toBeInTheDocument();
      expect(within(dialog).queryByText(/Analyze BOOK/i)).not.toBeInTheDocument();
      expect(within(dialog).queryByText(/Analyze HELD/i)).not.toBeInTheDocument();

      // Zero duplicate hrefs across all options
      const allHrefs = within(dialog)
        .getAllByRole("option")
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(new Set(allHrefs).size).toBe(allHrefs.length);
    }
  });

  it("cmdk-book-clear-btn resets query to empty, calls playDeskSound('tick'), focuses input, and preserves portfolio holdings", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" });

    renderWithProviders(<CommandPalette />);
    const { dialog, input } = openCommandPalette();

    fireEvent.change(input, { target: { value: "持倉" } });
    const bookGroup = within(dialog).getByTestId("cmdk-group-book");
    const clearBtn = within(bookGroup).getByTestId("cmdk-book-clear-btn");
    expect(clearBtn).toHaveTextContent("Clear");

    soundSpy.mockClear();
    fireEvent.click(clearBtn);

    expect(input).toHaveValue("");
    expect(document.activeElement).toBe(input);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(within(dialog).queryByTestId("cmdk-group-book")).not.toBeInTheDocument();

    const bookChip = within(dialog).getByTestId("cmdk-chip-book");
    expect(bookChip).toHaveAttribute("aria-pressed", "false");
    expect(bookChip).toHaveAttribute("data-active", "false");
    expect(bookChip).toHaveTextContent("In Book (2)");

    // Holdings remain completely untouched in portfolio-store
    expect(getPortfolioState().holdings).toHaveLength(2);
  });
});

// ── 4. Navigation, Market Context Sync, Keyboard & Deduplication ─────────────

describe("CommandPalette YOUR PORTFOLIO BOOK navigation, keyboard & deduplication", () => {
  it("clicking a YOUR PORTFOLIO BOOK row switches market context (us ↔ hk), plays tick, records Recent, and closes palette", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" });

    renderWithProviders(<CommandPalette />);

    // 1. Click HKEX holding -> market us -> hk
    let { dialog } = openCommandPalette();
    fireEvent.click(within(dialog).getByTestId("cmdk-chip-book"));
    const hkRow = within(within(dialog).getByTestId("cmdk-group-book")).getByTestId(
      "cmdk-book-row-0700.HK",
    );
    expect(hkRow).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    soundSpy.mockClear();
    expect(screen.getByTestId("active-market")).toHaveTextContent("us");
    fireEvent.click(hkRow);

    expect(screen.getByTestId("active-market")).toHaveTextContent("hk");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();

    const recentRaw = JSON.parse(
      window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY) ?? "[]",
    ) as Array<{ label: string; href: string; badge?: string; targetMarket?: string }>;
    expect(recentRaw[0]).toMatchObject({
      label: "0700.HK",
      href: "/tickers?ticker=0700.HK",
      badge: "HKEX",
      targetMarket: "hk",
    });

    // 2. Reopen and click US holding -> market hk -> us
    ({ dialog } = openCommandPalette());
    fireEvent.click(within(dialog).getByTestId("cmdk-chip-book"));
    const usRow = within(within(dialog).getByTestId("cmdk-group-book")).getByTestId(
      "cmdk-book-row-NVDA",
    );
    expect(usRow).toHaveAttribute("href", "/tickers?ticker=NVDA");

    soundSpy.mockClear();
    fireEvent.click(usRow);
    expect(screen.getByTestId("active-market")).toHaveTextContent("us");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
  });

  it("supports seamless ArrowDown, ArrowUp, wrap-around, and Enter keyboard navigation across YOUR PORTFOLIO BOOK items", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 438, currency: "USD" });

    renderWithProviders(<CommandPalette />);
    const { dialog, input } = openCommandPalette();

    fireEvent.click(within(dialog).getByTestId("cmdk-chip-book"));
    const bookGroup = within(dialog).getByTestId("cmdk-group-book");
    const rows = within(bookGroup).getAllByRole("option");
    expect(rows).toHaveLength(3);

    // Initial selection on row 0 (NVDA)
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
    expect(rows[1]).toHaveAttribute("aria-selected", "false");
    expect(rows[2]).toHaveAttribute("aria-selected", "false");

    // ArrowDown: 0 -> 1 -> 2 -> wrap to 0
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(rows[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(rows[2]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(rows[0]).toHaveAttribute("aria-selected", "true");

    // ArrowUp: 0 -> wrap to 2 -> 1 (0700.HK)
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(rows[2]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(rows[1]).toHaveAttribute("aria-selected", "true");

    // Enter selects 0700.HK -> switches market us -> hk, plays tick, closes palette
    soundSpy.mockClear();
    expect(screen.getByTestId("active-market")).toHaveTextContent("us");
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByTestId("active-market")).toHaveTextContent("hk");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
  });

  it("produces zero duplicate rows when holdings overlap with Pinned Ideas, Notes containing 'book', or uncanonicalized HK symbols", () => {
    window.localStorage.setItem(
      PORTFOLIO_STORAGE_KEY,
      JSON.stringify({
        holdings: [
          { id: "h1", ticker: "700.hk", shares: 200, avgCost: 352, currency: "HKD", addedAt: "2026-12-01T00:00:00Z" },
          { id: "h2", ticker: "0700.HK", shares: 100, avgCost: 360, currency: "HKD", addedAt: "2026-12-02T00:00:00Z" },
          { id: "h3", ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD", addedAt: "2026-12-03T00:00:00Z" },
        ],
        idleCashUsd: 0,
        idleCashHkd: 0,
      }),
    );
    window.dispatchEvent(new Event(PORTFOLIO_HOLDINGS_CHANGE_EVENT));

    togglePinnedTicker("0700.HK");
    togglePinnedTicker("NVDA");
    saveTickerNote("NVDA", "Held in my core book for AI rack cycle");
    saveTickerNote("TSLA", "Review book value and margins");

    renderWithProviders(<CommandPalette />);
    const { dialog } = openCommandPalette();

    const bookChip = within(dialog).getByTestId("cmdk-chip-book");
    expect(bookChip).toHaveTextContent("In Book (2)");

    fireEvent.click(bookChip);
    const allOptions = within(dialog).getAllByRole("option");
    expect(allOptions).toHaveLength(2);

    const hrefs = allOptions.map((opt) => opt.getAttribute("href"));
    expect(hrefs).toEqual(["/tickers?ticker=0700.HK", "/tickers?ticker=NVDA"]);
    expect(new Set(hrefs).size).toBe(2);
    expect(within(dialog).queryByTestId("cmdk-notes-group")).not.toBeInTheDocument();
    expect(within(dialog).queryByTestId("cmdk-pinned-group")).not.toBeInTheDocument();
  });

  it("supports 1-click mutual switching between In Book and Pinned quick-filter chips while keeping cmdk-quick-chips mounted", () => {
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" });
    togglePinnedTicker("LLY");

    renderWithProviders(<CommandPalette />);
    const { dialog, input } = openCommandPalette();

    const bookChip = within(dialog).getByTestId("cmdk-chip-book");
    const pinnedChip = within(dialog).getByTestId("cmdk-chip-pinned");

    // 1. Activate In Book
    fireEvent.click(bookChip);
    expect(input).toHaveValue("book");
    expect(bookChip).toHaveAttribute("aria-pressed", "true");
    expect(bookChip).toHaveAttribute("data-active", "true");
    expect(pinnedChip).toHaveAttribute("aria-pressed", "false");
    expect(within(dialog).getByTestId("cmdk-group-book")).toBeInTheDocument();
    expect(within(dialog).queryByTestId("cmdk-pinned-group")).not.toBeInTheDocument();

    // 2. Switch directly to Pinned
    fireEvent.click(pinnedChip);
    expect(input).toHaveValue("pinned");
    expect(pinnedChip).toHaveAttribute("aria-pressed", "true");
    expect(bookChip).toHaveAttribute("aria-pressed", "false");
    expect(bookChip).toHaveAttribute("data-active", "false");
    expect(within(dialog).getByTestId("cmdk-pinned-group")).toBeInTheDocument();
    expect(within(dialog).queryByTestId("cmdk-group-book")).not.toBeInTheDocument();

    // 3. Switch directly back to In Book
    fireEvent.click(bookChip);
    expect(input).toHaveValue("book");
    expect(bookChip).toHaveAttribute("aria-pressed", "true");
    expect(bookChip).toHaveAttribute("data-active", "true");
    expect(pinnedChip).toHaveAttribute("aria-pressed", "false");
    expect(within(dialog).getByTestId("cmdk-group-book")).toBeInTheDocument();
  });

  it("keeps cmdk-quick-chips visible on empty, book, and pinned queries and hides it on unrelated search queries", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" });
    togglePinnedTicker("LLY");

    renderWithProviders(<CommandPalette />);
    const { dialog, input } = openCommandPalette();

    // Empty query -> visible
    expect(within(dialog).getByTestId("cmdk-quick-chips")).toBeInTheDocument();

    // Book queries -> visible
    fireEvent.change(input, { target: { value: "in book" } });
    expect(within(dialog).getByTestId("cmdk-quick-chips")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "持股" } });
    expect(within(dialog).getByTestId("cmdk-quick-chips")).toBeInTheDocument();

    // Pinned query -> visible
    fireEvent.change(input, { target: { value: "pinned" } });
    expect(within(dialog).getByTestId("cmdk-quick-chips")).toBeInTheDocument();

    // Arbitrary search query -> hidden
    fireEvent.change(input, { target: { value: "NVDA" } });
    expect(within(dialog).queryByTestId("cmdk-quick-chips")).not.toBeInTheDocument();

    // Back to empty -> visible again
    fireEvent.change(input, { target: { value: "" } });
    expect(within(dialog).getByTestId("cmdk-quick-chips")).toBeInTheDocument();
  });

  it("updates YOUR PORTFOLIO BOOK and In Book (N) reactively while the filter is open and clears cleanly if holdings drop to 0", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" });

    renderWithProviders(<CommandPalette />);
    const { dialog } = openCommandPalette();

    fireEvent.click(within(dialog).getByTestId("cmdk-chip-book"));
    expect(within(dialog).getByTestId("cmdk-chip-book")).toHaveTextContent("In Book (1)");
    expect(within(within(dialog).getByTestId("cmdk-group-book")).getAllByRole("option")).toHaveLength(1);

    // Add a second holding while filter is active
    act(() => {
      upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" });
    });
    expect(within(dialog).getByTestId("cmdk-chip-book")).toHaveTextContent("In Book (2)");
    expect(within(within(dialog).getByTestId("cmdk-group-book")).getAllByRole("option")).toHaveLength(2);
    expect(within(dialog).getByTestId("cmdk-book-row-0700.HK")).toBeInTheDocument();

    // Clear all holdings while filter is active -> chip & group vanish cleanly
    act(() => {
      clearPortfolioState();
    });
    expect(within(dialog).queryByTestId("cmdk-chip-book")).not.toBeInTheDocument();
    expect(within(dialog).queryByTestId("cmdk-group-book")).not.toBeInTheDocument();
  });

  it("enforces permanent zero-glass, zero-blur, zero-duplicate-checkmark, and mobile-safe layout guards across DOM and CommandPalette.tsx source", () => {
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" });

    renderWithProviders(<CommandPalette />);
    const { dialog } = openCommandPalette();
    fireEvent.click(within(dialog).getByTestId("cmdk-chip-book"));

    const backdrop = screen.getByTestId("cmdk-backdrop");
    const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");
    const bookChip = within(chipsBar).getByTestId("cmdk-chip-book");
    const bookGroup = within(dialog).getByTestId("cmdk-group-book");
    const clearBtn = within(bookGroup).getByTestId("cmdk-book-clear-btn");

    expect(chipsBar).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    expect(bookChip).toHaveClass("min-w-0", "max-w-full");
    expect(clearBtn).toBeInTheDocument();

    const allNodes = [backdrop, ...Array.from(backdrop.querySelectorAll("*"))];
    for (const node of allNodes) {
      const cls = node.getAttribute("class") ?? "";
      expect(cls).not.toContain(FORBIDDEN_GLASS_TOKEN);
      expect(cls).not.toContain(FORBIDDEN_BLUR_TOKEN);
    }

    for (const btn of within(backdrop).getAllByRole("button")) {
      expect(btn.textContent ?? "").not.toContain("✓");
    }

    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/CommandPalette.tsx",
    );
    const source = readFileSync(sourcePath, "utf8");
    expect(source).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(source).not.toContain(FORBIDDEN_BLUR_TOKEN);
  });
});
