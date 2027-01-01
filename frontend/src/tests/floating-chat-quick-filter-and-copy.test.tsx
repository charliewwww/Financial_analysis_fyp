/**
 * Dedicated Vitest suite for FloatingEvidenceChat (Cycle 169 Track 169C — 151st Suite):
 * - Pure deterministic helper `buildFloatingChatContextMarkdown`
 * - Conditional Quick-Jump Source Filter (`floating-chat-quick-filter`: All / Book / Pins / Notes)
 * - 1-Click `Copy Context` Markdown brief button (`floating-chat-copy-context-btn`)
 * - Zero `.al-glass`, zero `backdrop-blur`, zero duplicate checkmarks, Escape isolation & timer hygiene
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

import { openEvidenceChat } from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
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
import {
  clearTickerNotes,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

let mockedPathname = "/tickers";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
}));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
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
    id: 101,
    ticker: "NVDA",
    run_id: "run-101",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS checks confirm sustained hyperscaler demand.",
    key_catalyst: "Blackwell rack shipments accelerating",
    key_risk: "Export licensing tightening",
    confidence: 0.85,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-06-10T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  document.documentElement.classList.remove("dark");
  window.history.replaceState({}, "", "/tickers");
  mockedPathname = "/tickers";
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure Deterministic Helper: buildFloatingChatContextMarkdown (5 tests) ──

describe("buildFloatingChatContextMarkdown", () => {
  it("builds a complete institutional Markdown brief with active desk, personal book/alerts/pin/note, and Decision Desk + Memo links", async () => {
    const { buildFloatingChatContextMarkdown } = await import(
      "@/components/FloatingEvidenceChat"
    );

    const md = buildFloatingChatContextMarkdown({
      ticker: "NVDA",
      deskName: "Supply Chain",
      signal: "BULLISH",
      conviction: "4/5",
      cardId: 101,
      ownedShares: 1250,
      alertsCount: 3,
      pinned: true,
      note: "Hold core position while CoWoS utilization exceeds 90%.",
    });

    expect(md).toBe(
      [
        "# MarketPulse Evidence Context · NVDA",
        "",
        "- **Active Desk:** Supply Chain · BULLISH 4/5 · Signal #101",
        "- **Portfolio:** In Book · 1,250 sh",
        "- **Armed Alerts:** 3 active",
        "- **Watchlist Pin:** Pinned",
        "- **Private Note:** Hold core position while CoWoS utilization exceeds 90%.",
        "- **Decision Desk:** /tickers?ticker=NVDA · Memo: /signals/101",
      ].join("\n"),
    );

    for (const line of md.split("\n")) {
      expect(line).toBe(line.trimEnd());
    }
    expect(md).not.toContain("$");
  });

  it("falls back to Latest evidence card and omits all optional bullets when given minimal fields", async () => {
    const { buildFloatingChatContextMarkdown } = await import(
      "@/components/FloatingEvidenceChat"
    );

    const md = buildFloatingChatContextMarkdown({ ticker: "AAPL" });

    expect(md).toBe(
      [
        "# MarketPulse Evidence Context · AAPL",
        "",
        "- **Active Desk:** Latest evidence card",
        "- **Decision Desk:** /tickers?ticker=AAPL",
      ].join("\n"),
    );
    expect(md).not.toContain("**Portfolio:**");
    expect(md).not.toContain("**Armed Alerts:**");
    expect(md).not.toContain("**Watchlist Pin:**");
    expect(md).not.toContain("**Private Note:**");
    expect(md).not.toContain("· Memo:");
  });

  it("sanitizes multi-line and irregular whitespace in private notes into a single clean line and omits blank notes", async () => {
    const { buildFloatingChatContextMarkdown } = await import(
      "@/components/FloatingEvidenceChat"
    );

    const mdWithMultiline = buildFloatingChatContextMarkdown({
      ticker: "MSFT",
      note: "  Azure AI capex\r\n   tracks above plan;\t\nwatch Q3   margin floor.  ",
    });

    expect(mdWithMultiline).toContain(
      "- **Private Note:** Azure AI capex tracks above plan; watch Q3 margin floor.",
    );
    const noteLine = mdWithMultiline
      .split("\n")
      .find((l) => l.startsWith("- **Private Note:**"));
    expect(noteLine).toBe(
      "- **Private Note:** Azure AI capex tracks above plan; watch Q3 margin floor.",
    );

    const mdBlankNote = buildFloatingChatContextMarkdown({
      ticker: "MSFT",
      note: " \r\n\t   \n ",
    });
    expect(mdBlankNote).not.toContain("**Private Note:**");
  });

  it("normalizes HKEX tickers, safely URI-encodes Decision Desk links, and returns empty string for blank ticker", async () => {
    const { buildFloatingChatContextMarkdown } = await import(
      "@/components/FloatingEvidenceChat"
    );

    const hkMd = buildFloatingChatContextMarkdown({
      ticker: "  0700.hk ",
      deskName: "Risk",
      signal: "NEUTRAL",
      conviction: "3/5",
      cardId: 206,
      ownedShares: 200,
      alertsCount: 1,
      pinned: true,
      note: "Watch HK$375 support retest.",
    });

    expect(hkMd).toContain("# MarketPulse Evidence Context · 0700.HK");
    expect(hkMd).toContain("- **Active Desk:** Risk · NEUTRAL 3/5 · Signal #206");
    expect(hkMd).toContain("- **Portfolio:** In Book · 200 sh");
    expect(hkMd).toContain("- **Armed Alerts:** 1 active");
    expect(hkMd).toContain(
      "- **Decision Desk:** /tickers?ticker=0700.HK · Memo: /signals/206",
    );

    const slashTickerMd = buildFloatingChatContextMarkdown({
      ticker: "brk/b",
    });
    expect(slashTickerMd).toContain("# MarketPulse Evidence Context · BRK/B");
    expect(slashTickerMd).toContain(
      "- **Decision Desk:** /tickers?ticker=BRK%2FB",
    );

    expect(buildFloatingChatContextMarkdown({ ticker: "   " })).toBe("");
  });

  it("omits zero, negative, non-finite, and empty optional fields while combining partial Active Desk metadata cleanly", async () => {
    const { buildFloatingChatContextMarkdown } = await import(
      "@/components/FloatingEvidenceChat"
    );

    const md = buildFloatingChatContextMarkdown({
      ticker: "TSM",
      deskName: "   ",
      signal: "BEARISH",
      conviction: null,
      cardId: 0,
      ownedShares: 0,
      alertsCount: -2,
      pinned: false,
      note: "",
    });

    expect(md).toBe(
      [
        "# MarketPulse Evidence Context · TSM",
        "",
        "- **Active Desk:** BEARISH",
        "- **Decision Desk:** /tickers?ticker=TSM",
      ].join("\n"),
    );

    const nanMd = buildFloatingChatContextMarkdown({
      ticker: "LLY",
      deskName: "Value",
      signal: null,
      conviction: null,
      cardId: 404,
      ownedShares: Number.NaN,
      alertsCount: Number.POSITIVE_INFINITY,
      pinned: undefined,
      note: null,
    });

    expect(nanMd).toBe(
      [
        "# MarketPulse Evidence Context · LLY",
        "",
        "- **Active Desk:** Value · Signal #404",
        "- **Decision Desk:** /tickers?ticker=LLY · Memo: /signals/404",
      ].join("\n"),
    );
  });
});

// ── 2. Conditional Quick-Jump Source Filter (6 tests) ─────────────────────────

describe("FloatingEvidenceChat conditional quick-jump source filter", () => {
  async function mockBasicApi() {
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    const hkCard = makeCard({
      id: 205,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockImplementation(async (sym) =>
      sym === "0700.HK" ? hkCard : nvdaCard,
    );
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      const card = params?.ticker === "0700.HK" ? hkCard : nvdaCard;
      return { items: [card], total: 1, page: 1, page_size: 12 };
    });
    return api;
  }

  it("hides floating-chat-quick-filter when only a single source exists (book-only, pin-only, and note-only)", async () => {
    await mockBasicApi();
    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );

    // 1. Book-only
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130, currency: "USD" });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 5, avgCost: 420, currency: "USD" });
    const bookView = renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const bookDialog = await screen.findByTestId("floating-chat-dialog");
    expect(within(bookDialog).getByTestId("chat-portfolio-pills")).toBeInTheDocument();
    expect(
      within(bookDialog).queryByTestId("floating-chat-quick-filter"),
    ).not.toBeInTheDocument();
    bookView.unmount();

    // 2. Pin-only
    clearPortfolioState();
    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");
    const pinView = renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const pinDialog = await screen.findByTestId("floating-chat-dialog");
    expect(within(pinDialog).getByTestId("chat-portfolio-pills")).toBeInTheDocument();
    expect(
      within(pinDialog).queryByTestId("floating-chat-quick-filter"),
    ).not.toBeInTheDocument();
    pinView.unmount();

    // 3. Note-only
    clearPinnedTickers();
    saveTickerNote("0700.HK", "Tencent buyback cadence supports dips.");
    saveTickerNote("AMD", "MI350 rack ramp tracking.");
    const noteView = renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const noteDialog = await screen.findByTestId("floating-chat-dialog");
    expect(within(noteDialog).getByTestId("chat-portfolio-pills")).toBeInTheDocument();
    expect(
      within(noteDialog).queryByTestId("floating-chat-quick-filter"),
    ).not.toBeInTheDocument();
    noteView.unmount();
  });

  it("renders floating-chat-quick-filter when 2 sources exist (Book + Pin) with accurate counts, aria-pressed, and brushed-gold active styling", async () => {
    await mockBasicApi();
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130, currency: "USD" });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 8, avgCost: 410, currency: "USD" });
    togglePinnedTicker("LLY");

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    const filterGroup = within(dialog).getByTestId("floating-chat-quick-filter");
    expect(filterGroup).toHaveAttribute("role", "group");
    expect(filterGroup).toHaveAttribute(
      "aria-label",
      "Filter quick-jump tickers by source",
    );

    const allBtn = within(filterGroup).getByTestId("floating-chat-quick-filter-all");
    const bookBtn = within(filterGroup).getByTestId("floating-chat-quick-filter-book");
    const pinBtn = within(filterGroup).getByTestId("floating-chat-quick-filter-pin");
    expect(
      within(filterGroup).queryByTestId("floating-chat-quick-filter-note"),
    ).not.toBeInTheDocument();

    expect(allBtn).toHaveTextContent("All (3)");
    expect(bookBtn).toHaveTextContent("Book (2)");
    expect(pinBtn).toHaveTextContent("Pins (1)");

    // Active brushed-gold classes on All, inactive solid classes on Book & Pins
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");
    expect(allBtn.className).not.toContain("al-chip-btn");

    expect(bookBtn).toHaveAttribute("aria-pressed", "false");
    expect(bookBtn.className).toContain("border-[var(--al-outline)]");
    expect(bookBtn.className).toContain("bg-[var(--al-surface)]");
    expect(bookBtn.className).toContain("text-[var(--al-on-surface-muted)]");

    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");
    expect(pinBtn.className).toContain("text-[#7c5a00]");
    expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("filters Book, Pins, Notes, and All ticker chips cleanly across all 3 sources and fires playDeskSound('tick')", async () => {
    await mockBasicApi();
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130, currency: "USD" });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 8, avgCost: 410, currency: "USD" });
    togglePinnedTicker("LLY");
    saveTickerNote("0700.HK", "Tencent buyback cadence.", new Date("2026-06-10T13:00:00Z"));
    saveTickerNote("9988.HK", "Cloud AI acceleration.", new Date("2026-06-10T12:00:00Z"));

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    const strip = within(dialog).getByTestId("chat-portfolio-pills");
    const filterGroup = within(dialog).getByTestId("floating-chat-quick-filter");

    // Exact pill order & counts
    const filterButtons = within(filterGroup).getAllByRole("button");
    expect(filterButtons.map((b) => b.getAttribute("data-testid"))).toEqual([
      "floating-chat-quick-filter-all",
      "floating-chat-quick-filter-book",
      "floating-chat-quick-filter-pin",
      "floating-chat-quick-filter-note",
    ]);
    expect(filterButtons.map((b) => b.textContent)).toEqual([
      "All (5)",
      "Book (2)",
      "Pins (1)",
      "Notes (2)",
    ]);

    // Filter -> Book
    soundSpy.mockClear();
    fireEvent.click(within(filterGroup).getByTestId("floating-chat-quick-filter-book"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      within(strip)
        .getAllByRole("button")
        .map((b) => b.getAttribute("data-testid")),
    ).toEqual(["chat-quick-ticker-NVDA", "chat-quick-ticker-MSFT"]);

    // Filter -> Pins
    soundSpy.mockClear();
    fireEvent.click(within(filterGroup).getByTestId("floating-chat-quick-filter-pin"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      within(strip)
        .getAllByRole("button")
        .map((b) => b.getAttribute("data-testid")),
    ).toEqual(["chat-quick-ticker-LLY"]);

    // Filter -> Notes
    soundSpy.mockClear();
    fireEvent.click(within(filterGroup).getByTestId("floating-chat-quick-filter-note"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      within(strip)
        .getAllByRole("button")
        .map((b) => b.getAttribute("data-testid")),
    ).toEqual([
      "floating-chat-quick-note-0700.HK",
      "floating-chat-quick-note-9988.HK",
    ]);

    // Filter -> All
    soundSpy.mockClear();
    fireEvent.click(within(filterGroup).getByTestId("floating-chat-quick-filter-all"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(within(strip).getAllByRole("button")).toHaveLength(5);
  });

  it("keeps Compare vs Peer link intact from full quickTickers even when the active filter excludes the peer", async () => {
    await mockBasicApi();
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 135, currency: "USD" });
    togglePinnedTicker("0700.HK");
    saveTickerNote("AMD", "MI350 ramp.", new Date("2026-06-10T11:00:00Z"));

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    // Active ticker is NVDA -> first distinct personal peer is 0700.HK (pin)
    const compareBefore = within(dialog).getByTestId("floating-chat-compare-link");
    expect(compareBefore).toHaveTextContent("Compare vs 0700.HK");
    expect(compareBefore).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );

    // Filter to Book-only (only NVDA visible in quick-jump pills) -> Compare vs 0700.HK remains intact!
    fireEvent.click(
      within(dialog).getByTestId("floating-chat-quick-filter-book"),
    );
    expect(
      within(within(dialog).getByTestId("chat-portfolio-pills")).getAllByRole(
        "button",
      ),
    ).toHaveLength(1);
    const compareAfterBookFilter = within(dialog).getByTestId(
      "floating-chat-compare-link",
    );
    expect(compareAfterBookFilter).toHaveTextContent("Compare vs 0700.HK");
    expect(compareAfterBookFilter).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );

    // Filter to Notes-only (only AMD visible) -> Compare vs 0700.HK still intact!
    fireEvent.click(
      within(dialog).getByTestId("floating-chat-quick-filter-note"),
    );
    expect(
      within(dialog).getByTestId("floating-chat-compare-link"),
    ).toHaveTextContent("Compare vs 0700.HK");
  });

  it("gracefully falls back to All when the active filtered source disappears (unpinning last pin in 3-source and 2-source states)", async () => {
    await mockBasicApi();
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130, currency: "USD" });
    togglePinnedTicker("LLY");
    saveTickerNote("AMD", "Watch MI350 guidance.");

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    const strip = within(dialog).getByTestId("chat-portfolio-pills");

    // 1. 3 sources -> filter to Pins -> unpin last pin -> falls back to All showing Book + Note (2 sources remain)
    fireEvent.click(
      within(dialog).getByTestId("floating-chat-quick-filter-pin"),
    );
    expect(
      within(strip)
        .getAllByRole("button")
        .map((b) => b.getAttribute("data-testid")),
    ).toEqual(["chat-quick-ticker-LLY"]);

    act(() => {
      togglePinnedTicker("LLY");
    });

    const filterAfterUnpin = within(dialog).getByTestId(
      "floating-chat-quick-filter",
    );
    expect(
      within(filterAfterUnpin).queryByTestId("floating-chat-quick-filter-pin"),
    ).not.toBeInTheDocument();
    expect(
      within(filterAfterUnpin).getByTestId("floating-chat-quick-filter-all"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filterAfterUnpin).getByTestId("floating-chat-quick-filter-all"),
    ).toHaveTextContent("All (2)");
    expect(
      within(strip)
        .getAllByRole("button")
        .map((b) => b.getAttribute("data-testid")),
    ).toEqual(["chat-quick-ticker-NVDA", "floating-chat-quick-note-AMD"]);

    // 2. 2 sources (Book + Note) -> filter to Notes -> clear notes -> filter bar hides & Book chip renders (never empty!)
    fireEvent.click(
      within(dialog).getByTestId("floating-chat-quick-filter-note"),
    );
    expect(
      within(strip)
        .getAllByRole("button")
        .map((b) => b.getAttribute("data-testid")),
    ).toEqual(["floating-chat-quick-note-AMD"]);

    act(() => {
      clearTickerNotes();
    });

    expect(
      within(dialog).queryByTestId("floating-chat-quick-filter"),
    ).not.toBeInTheDocument();
    expect(
      within(strip)
        .getAllByRole("button")
        .map((b) => b.getAttribute("data-testid")),
    ).toEqual(["chat-quick-ticker-NVDA"]);
  });

  it("switches active ticker cleanly from a filtered Notes chip (0700.HK) and enforces mobile-safe flex-wrap classes on filter pills", async () => {
    const api = await mockBasicApi();
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130, currency: "USD" });
    saveTickerNote("0700.HK", "Tencent buyback supports HK$375 floor.");

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    const filterGroup = within(dialog).getByTestId("floating-chat-quick-filter");
    expect(filterGroup.className).toContain("min-w-0");
    expect(filterGroup.className).toContain("max-w-full");
    expect(filterGroup.className).toContain("flex-wrap");
    for (const pill of within(filterGroup).getAllByRole("button")) {
      expect(pill.className).toContain("min-w-0");
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("whitespace-nowrap");
      expect(pill.className).not.toContain("al-chip-btn");
    }

    fireEvent.click(
      within(filterGroup).getByTestId("floating-chat-quick-filter-note"),
    );
    fireEvent.click(
      within(dialog).getByTestId("floating-chat-quick-note-0700.HK"),
    );

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("0700.HK");
    });
    expect(
      await within(dialog).findByText("Latest 0700.HK card"),
    ).toBeInTheDocument();
    expect(within(dialog).getByTestId("chat-active-note")).toHaveTextContent(
      "My note: Tencent buyback supports HK$375 floor.",
    );
  });
});

// ── 3. 1-Click Copy Context Button (6 tests) ──────────────────────────────────

describe("FloatingEvidenceChat 1-Click Copy Context button", () => {
  it("renders idle Copy Context button inside floating-chat-header-actions, copies full Markdown brief with specialist + personal context, and plays tick", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 132.5, currency: "USD" });
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 185,
      stopPrice: 175,
      targetPrice: 225,
    });
    togglePinnedTicker("NVDA");
    saveTickerNote("NVDA", "Hold while CoWoS ramp holds.\nRe-check Q3 margin.");

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({
      id: 901,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · NVDA · BULLISH 4/5");

    const headerActions = within(dialog).getByTestId(
      "floating-chat-header-actions",
    );
    const copyBtn = within(headerActions).getByTestId(
      "floating-chat-copy-context-btn",
    );
    expect(copyBtn).toHaveTextContent("Copy Context");
    expect(copyBtn.querySelector("svg")).not.toBeNull();
    expect(copyBtn.className).toContain("min-w-0");
    expect(copyBtn.className).toContain("max-w-full");
    expect(copyBtn.className).toContain("shrink-0");
    expect(copyBtn.className).toContain("whitespace-nowrap");
    expect(copyBtn.className).toContain("bg-[var(--al-surface-elevated)]");

    soundSpy.mockClear();
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMd = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(copiedMd).toBe(
      [
        "# MarketPulse Evidence Context · NVDA",
        "",
        "- **Active Desk:** Supply Chain · BULLISH 4/5 · Signal #901",
        "- **Portfolio:** In Book · 25 sh",
        "- **Armed Alerts:** 3 active",
        "- **Watchlist Pin:** Pinned",
        "- **Private Note:** Hold while CoWoS ramp holds. Re-check Q3 margin.",
        "- **Decision Desk:** /tickers?ticker=NVDA · Memo: /signals/901",
      ].join("\n"),
    );
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("updates copied Markdown when switching specialist desk and formats HKEX minimal context cleanly", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const api = await import("@/lib/api");
    const hkSupply = makeCard({
      id: 902,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-06-10T10:00:00Z",
    });
    const hkRisk = makeCard({
      id: 903,
      ticker: "0700.HK",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 3,
      created_at: "2026-06-10T10:05:00Z",
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 4, name: "Risk Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(hkSupply);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hkSupply, hkRisk],
      total: 2,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    act(() => {
      openEvidenceChat({ ticker: "0700.HK" });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    const riskPill = await within(dialog).findByRole("button", {
      name: /Risk 3\/5/i,
    });
    fireEvent.click(riskPill);
    expect(
      within(dialog).getByText("Risk · 0700.HK · BEARISH 3/5"),
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        within(dialog).getByTestId("floating-chat-copy-context-btn"),
      );
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMd = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(copiedMd).toBe(
      [
        "# MarketPulse Evidence Context · 0700.HK",
        "",
        "- **Active Desk:** Risk · BEARISH 3/5 · Signal #903",
        "- **Decision Desk:** /tickers?ticker=0700.HK · Memo: /signals/903",
      ].join("\n"),
    );
  });

  it("toggles to emerald Check + Copied with zero duplicate ✓ and resets cleanly after 1800ms", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 904, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · NVDA · BULLISH 4/5");

    const copyBtn = within(dialog).getByTestId("floating-chat-copy-context-btn");

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn.className).toContain("bg-emerald-50");
      expect(copyBtn.className).toContain("text-emerald-700");
      expect(copyBtn.className).toContain("dark:bg-[#0f2922]");
      expect(copyBtn.className).toContain("dark:text-emerald-200");

      // Still Copied just before 1800ms
      act(() => {
        vi.advanceTimersByTime(1750);
      });
      expect(copyBtn).toHaveTextContent("Copied");

      // Resets cleanly at 1800ms
      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(copyBtn).toHaveTextContent("Copy Context");
      expect(copyBtn.className).not.toContain("bg-emerald-50");
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears Copied state on ticker switch and panel close while preserving Escape isolation when BuyRealityCheckModal is open", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130, currency: "USD" });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350, currency: "HKD" });

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({
      id: 905,
      ticker: "NVDA",
      agent_id: 1,
      price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
    });
    const hkCard = makeCard({
      id: 906,
      ticker: "0700.HK",
      agent_id: 1,
      price_snapshot: [{ ticker: "0700.HK", price: 410.0, currency: "HKD" }],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockImplementation(async (sym) =>
      sym === "0700.HK" ? hkCard : nvdaCard,
    );
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      const card = params?.ticker === "0700.HK" ? hkCard : nvdaCard;
      return { items: [card], total: 1, page: 1, page_size: 12 };
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · NVDA · BULLISH 4/5");

    const copyBtn = within(dialog).getByTestId("floating-chat-copy-context-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    // Switching ticker via quick-jump pill immediately clears Copied state
    fireEvent.click(within(dialog).getByTestId("chat-quick-ticker-0700.HK"));
    expect(copyBtn).toHaveTextContent("Copy Context");
    await within(dialog).findByText("Latest 0700.HK card");

    // Copy again, then open BuyRealityCheckModal -> first Escape closes ONLY modal, second closes chat
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    fireEvent.click(within(dialog).getByTestId("floating-chat-buy-check-btn"));
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("floating-chat-dialog")).toBeInTheDocument();

    // Second Escape closes chat & clears copied feedback cleanly so reopen starts idle
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("floating-chat-dialog"),
      ).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const reopenedDialog = await screen.findByTestId("floating-chat-dialog");
    expect(
      within(reopenedDialog).getByTestId("floating-chat-copy-context-btn"),
    ).toHaveTextContent("Copy Context");
  });

  it("cleans up pending 1800ms timer on unmount with zero React warnings and ignores late clipboard resolution after unmount", async () => {
    let resolveCopy!: (value: boolean) => void;
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(true)
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            resolveCopy = resolve;
          }),
      );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 907, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );

    // 1. Unmount mid-timer clears the exact scheduled 1800ms timer
    const view1 = renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog1 = await screen.findByTestId("floating-chat-dialog");
    await within(dialog1).findByText("Supply Chain · NVDA · BULLISH 4/5");

    const setTimeoutSpy = vi.spyOn(window, "setTimeout");
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    setTimeoutSpy.mockClear();
    clearTimeoutSpy.mockClear();

    await act(async () => {
      fireEvent.click(
        within(dialog1).getByTestId("floating-chat-copy-context-btn"),
      );
    });
    expect(
      within(dialog1).getByTestId("floating-chat-copy-context-btn"),
    ).toHaveTextContent("Copied");

    const copyTimerIndex = setTimeoutSpy.mock.calls.findIndex(
      (call) => call[1] === 1800,
    );
    expect(copyTimerIndex).toBeGreaterThanOrEqual(0);
    const timerId = setTimeoutSpy.mock.results[copyTimerIndex]?.value;
    expect(timerId).toBeDefined();

    view1.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledWith(timerId);
    setTimeoutSpy.mockRestore();
    clearTimeoutSpy.mockRestore();

    // 2. Unmount before async clipboard promise resolves -> no tick sound, no console error
    const view2 = renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog2 = await screen.findByTestId("floating-chat-dialog");
    await within(dialog2).findByText("Supply Chain · NVDA · BULLISH 4/5");

    soundSpy.mockClear();
    fireEvent.click(
      within(dialog2).getByTestId("floating-chat-copy-context-btn"),
    );
    expect(copySpy).toHaveBeenCalledTimes(2);
    view2.unmount();

    await act(async () => {
      resolveCopy(true);
    });
    expect(soundSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("handles clipboard failure cleanly without playing tick or switching to Copied", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(false);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 908, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · NVDA · BULLISH 4/5");

    const copyBtn = within(dialog).getByTestId("floating-chat-copy-context-btn");
    soundSpy.mockClear();
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveTextContent("Copy Context");
    expect(copyBtn.className).not.toContain("bg-emerald-50");
  });
});

// ── 4. Static & DOM Architecture Guard (1 test) ───────────────────────────────

describe("FloatingEvidenceChat static zero-glass & zero-backdrop-blur guard", () => {
  it("enforces zero .al-glass, zero backdrop-blur, and zero duplicate literal checkmarks across FloatingEvidenceChat.tsx source and live DOM", async () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/FloatingEvidenceChat.tsx",
    );
    const rawSource = fs.readFileSync(sourcePath, "utf8");
    const codeOnly = stripTsxComments(rawSource);

    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(
      /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i,
    );
    expect(codeOnly).not.toContain("✓");

    // Verify rendered dialog with filter + Copy Context active also has zero .al-glass / backdrop-blur / ✓
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130, currency: "USD" });
    togglePinnedTicker("0700.HK");
    saveTickerNote("AMD", "MI350 checks.");

    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 909, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · NVDA · BULLISH 4/5");

    await act(async () => {
      fireEvent.click(
        within(dialog).getByTestId("floating-chat-copy-context-btn"),
      );
    });

    expect(dialog.querySelector(".al-glass")).toBeNull();
    const nodes = [dialog, ...Array.from(dialog.querySelectorAll("*"))];
    for (const el of nodes) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toMatch(/\bal-glass\b/);
      expect(cls).not.toMatch(
        /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i,
      );
    }
    expect(
      within(dialog).getByTestId("floating-chat-copy-context-btn").textContent,
    ).not.toContain("✓");
    expect(
      within(dialog).getByTestId("floating-chat-quick-filter").textContent,
    ).not.toContain("✓");
  });
});
