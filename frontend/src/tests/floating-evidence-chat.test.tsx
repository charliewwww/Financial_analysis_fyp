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
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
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

describe("selectFloatingChatComparePeer (Track 142A pure helper)", () => {
  it("selects the first distinct personal peer honoring Book -> Pin -> Note order while skipping the active ticker", async () => {
    const { selectFloatingChatComparePeer } = await import(
      "@/components/FloatingEvidenceChat"
    );

    expect(
      selectFloatingChatComparePeer("NVDA", [
        { ticker: "NVDA" },
        { ticker: "0700.HK" },
        { ticker: "AAPL" },
      ]),
    ).toBe("0700.HK");

    expect(
      selectFloatingChatComparePeer("  nvda ", [
        { ticker: "nvda" },
        { ticker: "  msft  " },
        { ticker: "LLY" },
      ]),
    ).toBe("MSFT");

    expect(
      selectFloatingChatComparePeer("AAPL", [
        { ticker: "0700.HK" },
        { ticker: "NVDA" },
      ]),
    ).toBe("0700.HK");
  });

  it("treats canonical HKEX variants (700.HK === 0700.HK === 700) as self and skips them to select the next distinct peer", async () => {
    const { selectFloatingChatComparePeer } = await import(
      "@/components/FloatingEvidenceChat"
    );

    expect(
      selectFloatingChatComparePeer("0700.HK", [
        { ticker: "700.HK" },
        { ticker: "700" },
        { ticker: "9988.HK" },
      ]),
    ).toBe("9988.HK");

    expect(
      selectFloatingChatComparePeer("700.HK", [{ ticker: "0700.HK" }]),
    ).toBeNull();

    expect(
      selectFloatingChatComparePeer("0700.HK", [{ ticker: "700.HK" }]),
    ).toBeNull();
  });

  it("returns null when quickTickers is empty, contains only self, or activeTicker is blank", async () => {
    const { selectFloatingChatComparePeer } = await import(
      "@/components/FloatingEvidenceChat"
    );

    expect(selectFloatingChatComparePeer("NVDA", [])).toBeNull();
    expect(
      selectFloatingChatComparePeer("NVDA", [
        { ticker: "NVDA" },
        { ticker: "nvda" },
      ]),
    ).toBeNull();
    expect(
      selectFloatingChatComparePeer("   ", [{ ticker: "NVDA" }]),
    ).toBeNull();
    expect(
      selectFloatingChatComparePeer("NVDA", [{ ticker: "   " }]),
    ).toBeNull();
  });
});

describe("FloatingEvidenceChat (Track 142A Buy Check, Compare vs Peer & Personal Context Strip)", () => {
  it("renders floating-chat-buy-check-btn with ShieldCheck icon, plays tick, and opens BuyRealityCheckModal pre-filled from activeCard snapshots", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({
      id: 801,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.85,
      price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: 188.0,
          sma_50: 176.5,
          support_level: 182.0,
          resistance_level: 224.0,
        },
      ],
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

    const buyCheckBtn = within(dialog).getByTestId(
      "floating-chat-buy-check-btn",
    );
    expect(buyCheckBtn).toHaveTextContent("Buy Check");
    expect(buyCheckBtn.querySelector("svg")).not.toBeNull();
    expect(buyCheckBtn.className).toContain("border-[var(--al-gold)]");
    expect(buyCheckBtn.className).toContain("bg-[#fef9eb]");
    expect(buyCheckBtn.className).toContain("text-[#7c5a00]");
    expect(buyCheckBtn.className).toContain("dark:bg-[#241d0c]");
    expect(buyCheckBtn.className).toContain("dark:text-[#f5d57a]");
    expect(buyCheckBtn.className).not.toContain("al-chip-btn");

    soundSpy.mockClear();
    fireEvent.click(buyCheckBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const modal = await screen.findByTestId("buy-reality-check-modal");
    expect(modal).toHaveTextContent("NVDA");
    expect(modal).toHaveTextContent("Spot $196.40");
    expect(modal).toHaveTextContent("Stop $182.00 · Target $224.00");
    expect(modal).toHaveTextContent("BULLISH · 85% ev");
  });

  it("opens BuyRealityCheckModal for HKEX 0700.HK with HK$ board-lot data and gracefully handles cards without price_snapshot", async () => {
    const api = await import("@/lib/api");
    const hkCard = makeCard({
      id: 802,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      confidence: 0.82,
      price_snapshot: [{ ticker: "0700.HK", price: 418.0, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          sma_20: 405.0,
          resistance_level: 460.0,
        },
      ],
      key_risk: "Thesis invalidated on a close below HK$392.00.",
    });
    const amdCardNoSnap = makeCard({
      id: 803,
      ticker: "AMD",
      agent_id: 1,
      signal: "NEUTRAL",
      confidence: 0.65,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockImplementation(async (sym) =>
      sym === "AMD" ? amdCardNoSnap : hkCard,
    );
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      const card = params?.ticker === "AMD" ? amdCardNoSnap : hkCard;
      return { items: [card], total: 1, page: 1, page_size: 12 };
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    act(() => {
      openEvidenceChat({ ticker: "0700.HK" });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · 0700.HK · BULLISH 4/5");

    fireEvent.click(
      within(dialog).getByTestId("floating-chat-buy-check-btn"),
    );

    const hkModal = await screen.findByTestId("buy-reality-check-modal");
    expect(hkModal).toHaveTextContent("0700.HK");
    expect(hkModal).toHaveTextContent("HKEX · HKD");
    expect(hkModal).toHaveTextContent("Spot HK$418.00");
    expect(hkModal).toHaveTextContent("1 lot = 100 sh");
    expect(hkModal).toHaveTextContent("Stop HK$392.00 · Target HK$460.00");
    expect(hkModal).toHaveTextContent("BULLISH · 82% ev");

    // Switching via openEvidenceChat auto-closes modal and binds cleanly even without spot snapshot
    act(() => {
      openEvidenceChat({ ticker: "AMD" });
    });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
    await within(dialog).findByText("Latest AMD card");

    fireEvent.click(
      within(dialog).getByTestId("floating-chat-buy-check-btn"),
    );
    const amdModal = await screen.findByTestId("buy-reality-check-modal");
    expect(amdModal).toHaveTextContent("AMD");
    expect(amdModal).toHaveTextContent("No spot");
  });

  it("enforces layered Escape isolation: first Escape closes ONLY BuyRealityCheckModal while keeping chat open, second Escape closes chat", async () => {
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({
      id: 804,
      ticker: "NVDA",
      agent_id: 1,
      price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: 188.0,
          support_level: 182.0,
          resistance_level: 224.0,
        },
      ],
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

    fireEvent.click(
      within(dialog).getByTestId("floating-chat-buy-check-btn"),
    );
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    // First Escape closes ONLY BuyRealityCheckModal; FloatingEvidenceChat remains open
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("floating-chat-dialog")).toBeInTheDocument();

    // Second Escape closes FloatingEvidenceChat cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("floating-chat-dialog"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("floating-chat-launcher")).toBeInTheDocument();
  });

  it("resets buyCheckOpen when FloatingEvidenceChat closes so reopening chat keeps BuyRealityCheckModal closed", async () => {
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({
      id: 805,
      ticker: "NVDA",
      agent_id: 1,
      price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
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

    fireEvent.click(
      within(dialog).getByTestId("floating-chat-buy-check-btn"),
    );
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    // Close the floating chat directly via close button
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Close evidence chat" }),
    );
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();

    // Reopening chat starts cleanly without reopening BuyRealityCheckModal
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    await screen.findByTestId("floating-chat-dialog");
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
  });

  it("renders contextual floating-chat-compare-link with exact /tickers?ticker=...&compare=... URL, plays tick, and closes chat on click", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    togglePinnedTicker("MSFT");

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 806, ticker: "NVDA", agent_id: 1 });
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

    const compareLink = within(dialog).getByTestId("floating-chat-compare-link");
    expect(compareLink).toHaveTextContent("Compare vs 0700.HK");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );
    expect(compareLink.querySelector("svg")).not.toBeNull();

    soundSpy.mockClear();
    fireEvent.click(compareLink);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("floating-chat-launcher")).toBeInTheDocument();
  });

  it("omits floating-chat-compare-link when no distinct peer exists (empty personal stores or only self / HK canonical self)", async () => {
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 807, ticker: "NVDA", agent_id: 1 });
    const hkCard = makeCard({ id: 808, ticker: "0700.HK", agent_id: 1 });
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

    // No personal tickers at all -> hidden
    expect(
      within(dialog).queryByTestId("floating-chat-compare-link"),
    ).not.toBeInTheDocument();

    // Only NVDA in book while viewing NVDA -> still hidden
    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 10,
        avgCost: 130,
        currency: "USD",
      });
    });
    expect(
      within(dialog).queryByTestId("floating-chat-compare-link"),
    ).not.toBeInTheDocument();

    // Switch to 0700.HK with only unpadded 700.HK pinned -> canonical self -> hidden
    act(() => {
      clearPortfolioState();
      togglePinnedTicker("700.HK");
      openEvidenceChat({ ticker: "0700.HK" });
    });
    await within(dialog).findByText("Latest 0700.HK card");
    expect(
      within(dialog).queryByTestId("floating-chat-compare-link"),
    ).not.toBeInTheDocument();
  });

  it("updates floating-chat-compare-link dynamically when switching active ticker via quick-jump pills", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 132,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 809, ticker: "NVDA", agent_id: 1 });
    const hkCard = makeCard({ id: 810, ticker: "0700.HK", agent_id: 1 });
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

    expect(
      within(dialog).getByTestId("floating-chat-compare-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=0700.HK");

    fireEvent.click(within(dialog).getByTestId("chat-quick-ticker-0700.HK"));
    await within(dialog).findByText("Latest 0700.HK card");

    const updatedCompareLink = within(dialog).getByTestId(
      "floating-chat-compare-link",
    );
    expect(updatedCompareLink).toHaveTextContent("Compare vs NVDA");
    expect(updatedCompareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
  });

  it("renders zero-API-call floating-chat-personal-strip with In Book · N sh (zero $ leak) and N Alerts brushed-gold pill", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 132.5,
      currency: "USD",
    });
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 185,
      stopPrice: 175,
      targetPrice: 225,
    });

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 811, ticker: "NVDA", agent_id: 1 });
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

    const strip = within(dialog).getByTestId("floating-chat-personal-strip");
    const inBookPill = within(strip).getByTestId("floating-chat-in-book");
    const alertsPill = within(strip).getByTestId("floating-chat-alerts");

    expect(inBookPill).toHaveTextContent("In Book · 25 sh");
    expect(inBookPill.textContent).not.toContain("$");
    expect(inBookPill.className).toContain("bg-emerald-50");
    expect(inBookPill.className).toContain("dark:bg-[#0f2922]");

    expect(alertsPill).toHaveTextContent("3 Alerts");
    expect(alertsPill.className).toContain("border-[var(--al-gold)]");
    expect(alertsPill.className).toContain("bg-[#fef9eb]");
    expect(alertsPill.className).toContain("text-[#7c5a00]");
    expect(alertsPill.className).toContain("dark:bg-[#241d0c]");
    expect(alertsPill.className).toContain("dark:text-[#f5d57a]");
    expect(alertsPill.className).not.toContain("al-chip-btn");
  });

  it("hides floating-chat-personal-strip when ticker is neither owned nor alerted and shows singular 1 Alert or owned-only states", async () => {
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 812, ticker: "NVDA", agent_id: 1 });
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

    // Neither owned nor alerted -> hidden
    expect(
      within(dialog).queryByTestId("floating-chat-personal-strip"),
    ).not.toBeInTheDocument();

    // Arm a single alert -> strip appears with singular "1 Alert" and no In Book badge
    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Limit Entry",
        price: 185,
        direction: "below",
        currencyPrefix: "$",
      });
    });
    const stripAlertOnly = within(dialog).getByTestId(
      "floating-chat-personal-strip",
    );
    expect(
      within(stripAlertOnly).getByTestId("floating-chat-alerts"),
    ).toHaveTextContent("1 Alert");
    expect(
      within(stripAlertOnly).queryByTestId("floating-chat-in-book"),
    ).not.toBeInTheDocument();

    // Clear alerts and add book holding -> strip shows only In Book badge
    act(() => {
      clearAllLevelAlerts();
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 12,
        avgCost: 140,
        currency: "USD",
      });
    });
    const stripBookOnly = within(dialog).getByTestId(
      "floating-chat-personal-strip",
    );
    expect(
      within(stripBookOnly).getByTestId("floating-chat-in-book"),
    ).toHaveTextContent("In Book · 12 sh");
    expect(
      within(stripBookOnly).queryByTestId("floating-chat-alerts"),
    ).not.toBeInTheDocument();
  });

  it("live-syncs floating-chat-personal-strip on ticker switch including HKEX canonical matching (700.HK alert + 0700.HK book)", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    upsertSingleLevelAlert({
      id: "700.HK:entry",
      ticker: "700.HK",
      kind: "entry",
      label: "Limit Entry",
      price: 390,
      direction: "below",
      currencyPrefix: "HK$",
    });

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 813, ticker: "NVDA", agent_id: 1 });
    const hkCard = makeCard({ id: 814, ticker: "0700.HK", agent_id: 1 });
    const amdCard = makeCard({ id: 815, ticker: "AMD", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockImplementation(async (sym) => {
      if (sym === "0700.HK") return hkCard;
      if (sym === "AMD") return amdCard;
      return nvdaCard;
    });
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      const card =
        params?.ticker === "0700.HK"
          ? hkCard
          : params?.ticker === "AMD"
            ? amdCard
            : nvdaCard;
      return { items: [card], total: 1, page: 1, page_size: 12 };
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    // Starts on NVDA (unowned, unalerted) -> strip hidden
    expect(
      within(dialog).queryByTestId("floating-chat-personal-strip"),
    ).not.toBeInTheDocument();

    // Switch to 0700.HK via quick-jump pill -> strip immediately syncs with zero $/HK$ leak
    fireEvent.click(within(dialog).getByTestId("chat-quick-ticker-0700.HK"));
    await within(dialog).findByText("Latest 0700.HK card");

    const hkStrip = within(dialog).getByTestId("floating-chat-personal-strip");
    const hkInBook = within(hkStrip).getByTestId("floating-chat-in-book");
    const hkAlerts = within(hkStrip).getByTestId("floating-chat-alerts");
    expect(hkInBook).toHaveTextContent("In Book · 200 sh");
    expect(hkInBook.textContent).not.toContain("$");
    expect(hkAlerts).toHaveTextContent("1 Alert");

    // Submit unowned ticker AMD via input form -> personal strip disappears
    const input = within(dialog).getByLabelText("Chat ticker");
    fireEvent.change(input, { target: { value: "AMD" } });
    fireEvent.submit(input.closest("form")!);
    await within(dialog).findByText("Latest AMD card");

    expect(
      within(dialog).queryByTestId("floating-chat-personal-strip"),
    ).not.toBeInTheDocument();
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero .al-chip-btn on brushed-gold pills, zero duplicate checkmarks, and mobile-safe wrapping with Track 142A controls + open BuyRealityCheckModal", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 18,
      avgCost: 135,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 185,
      stopPrice: 175,
      targetPrice: 225,
    });
    togglePinnedTicker("NVDA");

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({
      id: 816,
      ticker: "NVDA",
      agent_id: 1,
      price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: 188.0,
          support_level: 182.0,
          resistance_level: 224.0,
        },
      ],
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

    const personalStrip = within(dialog).getByTestId(
      "floating-chat-personal-strip",
    );
    const headerActions = within(dialog).getByTestId(
      "floating-chat-header-actions",
    );
    const buyCheckBtn = within(headerActions).getByTestId(
      "floating-chat-buy-check-btn",
    );
    const compareLink = within(headerActions).getByTestId(
      "floating-chat-compare-link",
    );
    const alertsPill = within(personalStrip).getByTestId("floating-chat-alerts");
    const inBookPill = within(personalStrip).getByTestId(
      "floating-chat-in-book",
    );

    // Open BuyRealityCheckModal so all Track 142A surfaces are verified simultaneously
    fireEvent.click(buyCheckBtn);
    const modal = await screen.findByTestId("buy-reality-check-modal");

    for (const root of [dialog, modal]) {
      expect(root.querySelector(".al-glass")).toBeNull();
      const nodes = [root, ...Array.from(root.querySelectorAll("*"))];
      for (const el of nodes) {
        const cls =
          typeof el.className === "string"
            ? el.className
            : el.getAttribute("class") ?? "";
        expect(cls).not.toContain("al-glass");
        expect(cls).not.toContain("backdrop-blur");
      }
    }

    // Mobile-safe wrapping + never combine brushed-gold pills with .al-chip-btn + zero ✓ duplication
    expect(personalStrip.className).toContain("min-w-0");
    expect(personalStrip.className).toContain("max-w-full");
    expect(personalStrip.className).toContain("flex-wrap");
    expect(headerActions.className).toContain("min-w-0");
    expect(headerActions.className).toContain("max-w-full");
    expect(headerActions.className).toContain("flex-wrap");

    for (const el of [buyCheckBtn, compareLink, alertsPill, inBookPill]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
      expect(el.className).not.toContain("al-chip-btn");
      expect(el.textContent).not.toContain("✓");
    }
  });
});
