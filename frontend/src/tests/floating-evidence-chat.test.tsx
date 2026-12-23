/**
 * Dedicated Vitest suite for FloatingEvidenceChat (Cycle 116 Track 116C):
 * - Launcher & cross-page openEvidenceChat({ ticker, cardId }) lifecycle
 * - Personal Quick-Jump Bar surfacing Book, Pin, AND Noted tickers
 *   (`floating-chat-quick-note-${ticker}`), deduplicated up to 6 including HKEX `0700.HK`
 * - Drawer header 1-click Pin / Pinned toggle (`floating-chat-pin-btn`) synced with
 *   pinned-tickers-store, brushed-gold active styling, and `playDeskSound("tick")`
 * - Drawer header `Open Desk →` escalation link (`floating-chat-open-desk-link`)
 * - Zero `.al-glass` tokens, zero duplicate checkmarks, and 390x844 mobile-safe wrapping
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

import { openEvidenceChat } from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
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

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  document.documentElement.classList.remove("dark");
  window.history.replaceState({}, "", "/tickers");
  mockedPathname = "/tickers";
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("FloatingEvidenceChat (Cycle 116C quick-noted tickers, header Pin & Open Desk)", () => {
  it("opens via launcher button, renders active ticker header actions, and closes cleanly on Escape", async () => {
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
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

    // Starts closed behind compact FAB launcher
    const launcher = screen.getByTestId("floating-chat-launcher");
    expect(launcher).toBeInTheDocument();
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();

    // Clicking launcher opens the evidence chat dialog and loads NVDA
    fireEvent.click(launcher);
    const dialog = await screen.findByTestId("floating-chat-dialog");
    expect(dialog).toHaveAttribute("role", "dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });
    expect(within(dialog).getByText("Latest NVDA card")).toBeInTheDocument();
    expect(within(dialog).getByTestId("floating-chat-pin-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      within(dialog).getByTestId("floating-chat-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");

    // Pressing Escape dismisses the drawer cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("floating-chat-launcher")).toBeInTheDocument();
  });

  it("opens via openEvidenceChat({ ticker, cardId }) custom event and syncs header desk link & specialist", async () => {
    const api = await import("@/lib/api");
    const hkSupply = makeCard({
      id: 205,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-06-10T10:00:00Z",
    });
    const hkRisk = makeCard({
      id: 206,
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

    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();

    act(() => {
      openEvidenceChat({ ticker: "  0700.hk ", cardId: 206 });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("0700.HK");
    });

    expect(within(dialog).getByLabelText("Chat ticker")).toHaveValue("0700.HK");
    expect(
      await within(dialog).findByText("Risk · 0700.HK · BEARISH 3/5"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByTestId("floating-chat-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("surfaces Book, Pin, and Noted (floating-chat-quick-note-*) tickers deduplicated up to 6 including 0700.HK and switches active ticker on click", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    // 2 Book holdings: NVDA, MSFT
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 132,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 8,
      avgCost: 410,
      currency: "USD",
    });
    // 1 unique Pin (LLY) + 1 duplicate of Book (NVDA)
    togglePinnedTicker("NVDA");
    togglePinnedTicker("LLY");
    // 5 Notes: duplicate MSFT + 4 unique (newest first: 0700.HK, 9988.HK, AAPL, TSM -> TSM capped beyond 6)
    saveTickerNote("MSFT", "Duplicate of book holding.", new Date("2026-06-10T10:00:00Z"));
    saveTickerNote("TSM", "Overflow beyond 6 cap.", new Date("2026-06-10T09:00:00Z"));
    saveTickerNote("AAPL", "Services margin anchor.", new Date("2026-06-10T11:00:00Z"));
    saveTickerNote("9988.HK", "Alibaba cloud re-acceleration.", new Date("2026-06-10T12:00:00Z"));
    saveTickerNote(
      "0700.HK",
      "Tencent buyback cadence supports HK$375 floor.",
      new Date("2026-06-10T13:00:00Z"),
    );

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 301, ticker: "NVDA", agent_id: 1 });
    const hkCard = makeCard({ id: 302, ticker: "0700.HK", agent_id: 1 });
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

    const strip = within(dialog).getByTestId("chat-portfolio-pills");
    expect(strip).toHaveTextContent("Your Book & Pins · Notes");

    const buttons = within(strip).getAllByRole("button");
    expect(buttons).toHaveLength(6);
    expect(buttons.map((b) => b.getAttribute("data-testid"))).toEqual([
      "chat-quick-ticker-NVDA",
      "chat-quick-ticker-MSFT",
      "chat-quick-ticker-LLY",
      "floating-chat-quick-note-0700.HK",
      "floating-chat-quick-note-9988.HK",
      "floating-chat-quick-note-AAPL",
    ]);
    expect(buttons.map((b) => b.getAttribute("data-source"))).toEqual([
      "book",
      "book",
      "pin",
      "note",
      "note",
      "note",
    ]);
    // TSM capped out at MAX_QUICK_TICKERS = 6
    expect(
      within(strip).queryByTestId("floating-chat-quick-note-TSM"),
    ).not.toBeInTheDocument();

    // Noted 0700.HK pill renders NotebookPen icon + symbol and switches active ticker on click
    const hkNotePill = within(strip).getByTestId(
      "floating-chat-quick-note-0700.HK",
    );
    expect(hkNotePill).toHaveTextContent("0700.HK");
    expect(hkNotePill.querySelector("svg")).not.toBeNull();
    expect(hkNotePill).toHaveAttribute("aria-pressed", "false");

    soundSpy.mockClear();
    fireEvent.click(hkNotePill);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("0700.HK");
    });
    expect(
      await within(dialog).findByText("Latest 0700.HK card"),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Chat ticker")).toHaveValue("0700.HK");
    expect(hkNotePill).toHaveAttribute("aria-pressed", "true");
    expect(within(dialog).getByTestId("chat-active-note")).toHaveTextContent(
      "My note: Tencent buyback cadence supports HK$375 floor.",
    );
    expect(
      within(dialog).getByTestId("floating-chat-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("shows Noted quick-jump pills even when book and pins are empty and deduplicates HKEX short codes on live pin", async () => {
    saveTickerNote("700", "Wait for HK$375 retest.", new Date("2026-06-10T12:00:00Z"));
    saveTickerNote("AMD", "MI350 rack ramp.", new Date("2026-06-10T11:00:00Z"));

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 401, ticker: "NVDA", agent_id: 1 });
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

    const strip = within(dialog).getByTestId("chat-portfolio-pills");
    expect(
      within(strip).getByTestId("floating-chat-quick-note-0700.HK"),
    ).toBeInTheDocument();
    expect(
      within(strip).getByTestId("floating-chat-quick-note-AMD"),
    ).toBeInTheDocument();

    // Pinning unpadded 700.HK promotes it to Pin without creating a duplicate Noted pill
    act(() => {
      togglePinnedTicker("700.HK");
    });

    const buttonsAfterPin = within(strip).getAllByRole("button");
    expect(buttonsAfterPin).toHaveLength(2);
    expect(buttonsAfterPin.map((b) => b.getAttribute("data-testid"))).toEqual([
      "chat-quick-ticker-700.HK",
      "floating-chat-quick-note-AMD",
    ]);
    expect(
      within(strip).queryByTestId("floating-chat-quick-note-0700.HK"),
    ).not.toBeInTheDocument();
  });

  it("toggles pinned-tickers-store via floating-chat-pin-btn with aria-pressed, brushed-gold active styling, and tick audio", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const api = await import("@/lib/api");
    const hkCard = makeCard({ id: 501, ticker: "0700.HK", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(hkCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hkCard],
      total: 1,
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
    const pinBtn = within(dialog).getByTestId("floating-chat-pin-btn");

    // Unpinned initial state
    expect(isTickerPinned("0700.HK")).toBe(false);
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn.className).not.toContain("bg-[#fef9eb]");

    // Click to Pin active ticker
    soundSpy.mockClear();
    fireEvent.click(pinBtn);

    expect(isTickerPinned("0700.HK")).toBe(true);
    expect(readPinnedTickers()).toEqual(["0700.HK"]);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn.textContent).not.toContain("✓");
    expect(pinBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");
    expect(pinBtn.className).toContain("text-[#7c5a00]");
    expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Clicking again cleanly unpins active ticker
    soundSpy.mockClear();
    fireEvent.click(pinBtn);

    expect(isTickerPinned("0700.HK")).toBe(false);
    expect(readPinnedTickers()).toEqual([]);
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("renders Open Desk → link targeting /tickers?ticker=... (including /signals/[id] routes) and closes drawer on click", async () => {
    mockedPathname = "/signals/601";
    const api = await import("@/lib/api");
    const routeCard = makeCard({ id: 601, ticker: "0700.HK", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchSignalCard).mockResolvedValue(routeCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [routeCard],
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

    const openDeskLink = await within(dialog).findByTestId(
      "floating-chat-open-desk-link",
    );
    expect(openDeskLink).toHaveTextContent("Open Desk →");
    expect(openDeskLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(openDeskLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(openDeskLink.className).toContain("hover:bg-[#fef9eb]");
    expect(openDeskLink.className).toContain("hover:text-[#7c5a00]");
    expect(openDeskLink.className).toContain("dark:hover:bg-[#241d0c]");
    expect(openDeskLink.className).toContain("dark:hover:text-[#f5d57a]");

    // Clicking Open Desk → closes the floating drawer cleanly
    fireEvent.click(openDeskLink);
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("floating-chat-launcher")).toBeInTheDocument();
  });

  it("enforces zero .al-glass tokens, zero duplicate checkmarks, and 390x844 mobile-safe wrapping across header and quick-jump strip", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 12,
      avgCost: 130,
      currency: "USD",
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("9988.HK", "Cloud AI momentum & buyback support.");
    saveTickerNote("0700.HK", "Core HKEX anchor.");

    const api = await import("@/lib/api");
    const hkCard = makeCard({ id: 701, ticker: "0700.HK", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(hkCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hkCard],
      total: 1,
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

    // Zero .al-glass or backdrop-blur anywhere in the dialog subtree
    expect(dialog.querySelector(".al-glass")).toBeNull();
    const allElements = [dialog, ...Array.from(dialog.querySelectorAll("*"))];
    for (const el of allElements) {
      const cls =
        typeof el.className === "string"
          ? el.className
          : el.getAttribute("class") ?? "";
      expect(cls).not.toContain("al-glass");
      expect(cls).not.toContain("backdrop-blur");
    }

    // Mobile 390x844 overflow guards on dialog, header actions, and quick-jump strip
    expect(dialog.className).toContain("left-3");
    expect(dialog.className).toContain("right-3");
    expect(dialog.className).toContain("w-auto");
    expect(dialog.className).toContain("min-w-0");

    const headerActions = within(dialog).getByTestId(
      "floating-chat-header-actions",
    );
    expect(headerActions.className).toContain("flex-wrap");
    expect(headerActions.className).toContain("min-w-0");
    expect(headerActions.className).toContain("max-w-full");

    const pinBtn = within(headerActions).getByTestId("floating-chat-pin-btn");
    const deskLink = within(headerActions).getByTestId(
      "floating-chat-open-desk-link",
    );
    expect(pinBtn.className).toContain("min-w-0");
    expect(pinBtn.className).toContain("max-w-full");
    expect(deskLink.className).toContain("min-w-0");
    expect(deskLink.className).toContain("max-w-full");
    expect(pinBtn.textContent).not.toContain("✓");
    expect(deskLink.textContent).not.toContain("✓");

    const quickGroup = within(
      within(dialog).getByTestId("chat-portfolio-pills"),
    ).getByRole("group");
    expect(quickGroup.className).toContain("flex-wrap");
    expect(quickGroup.className).toContain("min-w-0");
    for (const btn of within(quickGroup).getAllByRole("button")) {
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
      expect(btn.textContent).not.toContain("✓");
    }
  });
});
