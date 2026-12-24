/**
 * Unit tests for Cycle 13C:
 * - SignalsPage (/signals): Keyboard-first analyst triage (J / K / I / Escape),
 *   warm-gold focus rail (data-keyboard-focused="true") in Cards & Compact views,
 *   clamping, scrollIntoView({ block: "nearest" }), desktop-only hint badge, and
 *   strict guards for editable inputs, modifier keys, and open [role="dialog"] modals.
 * - KeyboardShortcuts (?): Documents Signals Triage (J, K, I) in its own section.
 * - CommandPalette (⌘K): Persisted Recent Inspections under marketpulse-recent-cmdk
 *   (deduplicated by href, newest first, max 4, shown on empty query with "Clear",
 *   resilient to storage errors) + complete sub-hub reachability (Reports Archive,
 *   Token Spend, Model Settings, Sectors, Track Record).
 */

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
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  removeTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import SignalsPage from "@/app/signals/page";
import { AppNav } from "@/components/AppNav";
import { HubSubNav } from "@/components/HubSubNav";
import {
  KeyboardShortcuts,
  triggerKeyboardShortcutsModal,
} from "@/components/KeyboardShortcuts";
import {
  KeyboardShortcutsModal,
  buildKeyboardShortcutsMarkdown,
} from "@/components/KeyboardShortcutsModal";
import {
  CommandPalette,
  RECENT_CMDK_STORAGE_KEY,
} from "@/components/CommandPalette";
import { ListBoard, clearListCatalystCache } from "@/components/ListBoard";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import type { AgentSummary, SignalCard } from "@/types/api";

const mockPush = vi.fn();
const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();
const mockFetchMarketQuotes = vi.fn();
const mockFetchWatchlist = vi.fn();
const mockFetchPerformance = vi.fn();
const mockFetchMarketCatalysts = vi.fn();
const mockFetchMarketRegime = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/signals",
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/lib/api", () => ({
  addToWatchlist: vi.fn(),
  cancelBatch: vi.fn(),
  createBatch: vi.fn(),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
  fetchBatch: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchMarketCatalysts: (...args: unknown[]) => mockFetchMarketCatalysts(...args),
  fetchMarketQuotes: (...args: unknown[]) => mockFetchMarketQuotes(...args),
  fetchMarketRegime: (...args: unknown[]) => mockFetchMarketRegime(...args),
  fetchMarkets: vi.fn(),
  fetchPerformance: (...args: unknown[]) => mockFetchPerformance(...args),
  fetchRun: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchWatchlist: (...args: unknown[]) => mockFetchWatchlist(...args),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
  previewBatch: vi.fn(),
  removeFromWatchlist: vi.fn(),
  retryBatch: vi.fn(),
  triggerBoardRun: vi.fn(),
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
    name: "Risk Analyst",
    description: "Downside stress tests",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard>): SignalCard {
  return {
    id: 201,
    ticker: "NVDA",
    run_id: "run-201",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Blackwell rack deliveries accelerate hyperscaler AI demand.",
    key_catalyst: "CoWoS wafer capacity expansion through Q4.",
    key_risk: "Export license tightening below $180.",
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: "2026-06-12T12:00:00Z",
    status: "published",
    ...overrides,
  };
}

const CARD_0 = makeCard({
  id: 201,
  ticker: "NVDA",
  signal: "BULLISH",
  conviction: 5,
  one_line: "Blackwell rack deliveries accelerate hyperscaler AI demand.",
  created_at: "2026-06-12T12:00:00Z",
});

const CARD_1 = makeCard({
  id: 202,
  ticker: "MSFT",
  agent_id: 2,
  signal: "NEUTRAL",
  conviction: 3,
  one_line: "Azure AI workloads offset near-term capex depreciation drag.",
  created_at: "2026-06-12T11:00:00Z",
});

const CARD_2 = makeCard({
  id: 203,
  ticker: "LLY",
  agent_id: 1,
  signal: "BEARISH",
  conviction: 3,
  one_line: "Valuation premium faces pricing pressure across incretin peers.",
  created_at: "2026-06-12T10:00:00Z",
});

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

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearListCatalystCache();
  mockPush.mockReset();
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchSignals.mockResolvedValue({
    items: [CARD_0, CARD_1, CARD_2],
    total: 3,
    page: 1,
    page_size: 12,
  });
  mockFetchWatchlist.mockResolvedValue([]);
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766500000,
    count: 0,
    rows: [],
  });
  mockFetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-23T00:00:00Z",
    items: [],
  });
  mockFetchMarketRegime.mockResolvedValue(null);
  mockFetchPerformance.mockResolvedValue({
    counts: { scored: 0, correct: 0, pending: 0 },
    hit_rate: null,
    directional_hit_rate: null,
    latest: {},
  });
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearListCatalystCache();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. SignalsPage Keyboard-First Triage (J / K / I / Escape) ────────────────

describe("SignalsPage keyboard-first analyst triage", () => {
  it("navigates cards with J/K, opens Quick-Inspect on I, clears on Escape, and renders the desktop hint badge", async () => {
    const scrollIntoViewMock = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      value: scrollIntoViewMock,
      configurable: true,
      writable: true,
    });

    const { container } = renderWithProviders(<SignalsPage />);

    // Wait for signal cards to load
    await screen.findByRole("button", { name: "Quick inspect NVDA signal #201" });

    // Subtle desktop-only hint badge (hidden on mobile to preserve 0px overflow)
    const hint = screen.getByTestId("signals-keyboard-hint");
    expect(hint).toHaveTextContent("J/K move · I inspect");
    expect(hint.className).toContain("hidden");
    expect(hint.className).toContain("lg:inline-flex");

    const getFocusedNodes = () =>
      Array.from(container.querySelectorAll('[data-keyboard-focused="true"]'));

    expect(getFocusedNodes()).toHaveLength(0);

    // Press `j` -> focuses card 0 (NVDA #201) and scrolls into view
    fireEvent.keyDown(document, { key: "j" });
    let focused = getFocusedNodes();
    expect(focused).toHaveLength(1);
    expect(focused[0]).toHaveTextContent("NVDA");
    expect(focused[0].className).toContain("ring-2");
    expect(focused[0].className).toContain("shadow-[var(--al-shadow-hover)]");
    expect(scrollIntoViewMock).toHaveBeenCalledWith({ block: "nearest" });

    // Press `j` again -> moves to card 1 (MSFT #202)
    fireEvent.keyDown(document, { key: "j" });
    focused = getFocusedNodes();
    expect(focused).toHaveLength(1);
    expect(focused[0]).toHaveTextContent("MSFT");

    // Press `j` twice -> moves to card 2 (LLY #203) and clamps at last card
    fireEvent.keyDown(document, { key: "j" });
    fireEvent.keyDown(document, { key: "j" });
    focused = getFocusedNodes();
    expect(focused).toHaveLength(1);
    expect(focused[0]).toHaveTextContent("LLY");

    // Press `k` twice -> moves back to card 1 then card 0 (NVDA #201), clamps at 0
    fireEvent.keyDown(document, { key: "k" });
    expect(getFocusedNodes()[0]).toHaveTextContent("MSFT");
    fireEvent.keyDown(document, { key: "k" });
    expect(getFocusedNodes()[0]).toHaveTextContent("NVDA");
    fireEvent.keyDown(document, { key: "k" });
    expect(getFocusedNodes()[0]).toHaveTextContent("NVDA");

    // Press `i` -> opens Quick-Inspect Drawer on focused card 0 (NVDA #201)
    fireEvent.keyDown(document, { key: "i" });
    const drawer = await screen.findByRole("dialog", { name: /signal quick inspect/i });
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("quick-inspect-position")).toHaveTextContent("1 / 3");

    // Escape closes the Quick-Inspect Drawer while keeping card 0 focused
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
    expect(getFocusedNodes()).toHaveLength(1);
    expect(getFocusedNodes()[0]).toHaveTextContent("NVDA");

    // Second Escape (with drawer closed) clears keyboard focus cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    expect(getFocusedNodes()).toHaveLength(0);

    // Pressing `I` when nothing is focused focuses card 0 and opens Quick-Inspect on card 0
    fireEvent.keyDown(document, { key: "I" });
    const reopenedDrawer = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    expect(within(reopenedDrawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(getFocusedNodes()[0]).toHaveTextContent("NVDA");
  });

  it("never hijacks J/K/I when typing in the ticker filter input, holding modifiers, or when another dialog is open, and highlights Compact rows", async () => {
    const { container } = renderWithProviders(<SignalsPage />);
    await screen.findByRole("button", { name: "Quick inspect NVDA signal #201" });

    const tickerInput = screen.getByLabelText(/filter signals by ticker/i);
    tickerInput.focus();

    // Typing j, k, i inside ticker filter input must NOT focus cards or open drawer
    fireEvent.keyDown(tickerInput, { key: "j" });
    fireEvent.keyDown(tickerInput, { key: "k" });
    fireEvent.keyDown(tickerInput, { key: "i" });
    expect(container.querySelectorAll('[data-keyboard-focused="true"]')).toHaveLength(0);
    expect(
      screen.queryByRole("dialog", { name: /signal quick inspect/i }),
    ).not.toBeInTheDocument();

    tickerInput.blur();

    // Modifier combos (Ctrl+J, Meta+I, Alt+K) must NOT trigger triage
    fireEvent.keyDown(document, { key: "j", ctrlKey: true });
    fireEvent.keyDown(document, { key: "k", altKey: true });
    fireEvent.keyDown(document, { key: "i", metaKey: true });
    expect(container.querySelectorAll('[data-keyboard-focused="true"]')).toHaveLength(0);
    expect(
      screen.queryByRole("dialog", { name: /signal quick inspect/i }),
    ).not.toBeInTheDocument();

    // Another active [role="dialog"] modal blocks triage keys
    const modal = document.createElement("div");
    modal.setAttribute("role", "dialog");
    document.body.appendChild(modal);
    try {
      fireEvent.keyDown(document, { key: "j" });
      fireEvent.keyDown(document, { key: "i" });
      expect(container.querySelectorAll('[data-keyboard-focused="true"]')).toHaveLength(0);
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    } finally {
      document.body.removeChild(modal);
    }

    // Compact view also applies warm-gold focus rail + data-keyboard-focused="true" on row
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    await screen.findByRole("button", { name: "Quick inspect NVDA signal #201" });
    fireEvent.keyDown(document, { key: "j" });
    const focusedRow = container.querySelector('a[data-keyboard-focused="true"]');
    expect(focusedRow).toBeTruthy();
    expect(focusedRow).toHaveAttribute("href", "/signals/201");
    expect(focusedRow?.className).toContain("ring-2");
  });
});

// ── 2. Unified Solid-Opaque KeyboardShortcuts (? & Footer Trigger) ──────────

describe("KeyboardShortcuts unified solid-opaque documentation", () => {
  it("lists J, K, I triage, R Blitz review, ←/→ drawer stepping, and G chords on a solid-opaque modal via ? and footer trigger without stacking", async () => {
    render(
      <div>
        <AppNav />
        <button
          type="button"
          onClick={triggerKeyboardShortcutsModal}
          aria-label="Show keyboard shortcuts"
        >
          ? Shortcuts
        </button>
        <KeyboardShortcuts />
      </div>,
    );

    const footerBtn = screen.getByRole("button", { name: /show keyboard shortcuts/i });

    // Open via ? hotkey -> exactly ONE solid-opaque modal dialog (zero al-glass / backdrop-blur)
    fireEvent.keyDown(document, { key: "?" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);

    const dialog = screen.getByRole("dialog", { name: /keyboard shortcuts/i });
    expect(dialog.className).toContain("bg-white");
    expect(dialog.className).toContain("dark:bg-[#161e2e]");
    expect(dialog.className).not.toContain("al-glass");
    expect(dialog.className).not.toContain("backdrop-blur");
    expect(dialog.style.isolation).toBe("isolate");

    // Workspace & 60s Blitz commands include J, K, I, R, U, P, B, ←, →
    const commandsList = within(dialog).getByRole("list", {
      name: /available keyboard shortcuts/i,
    });
    expect(within(commandsList).getAllByRole("listitem")).toHaveLength(10);
    expect(within(commandsList).getByText("P")).toBeInTheDocument();
    expect(within(commandsList).getByText("B")).toBeInTheDocument();
    expect(within(commandsList).getByText("J")).toBeInTheDocument();
    expect(within(commandsList).getByText("K")).toBeInTheDocument();
    expect(within(commandsList).getByText("I")).toBeInTheDocument();
    expect(within(commandsList).getByText("R")).toBeInTheDocument();
    expect(within(commandsList).getByText("U")).toBeInTheDocument();
    expect(within(commandsList).getByText("←")).toBeInTheDocument();
    expect(within(commandsList).getByText("→")).toBeInTheDocument();
    expect(within(commandsList).getByText(/YOUR ARMED ALERTS/i)).toBeInTheDocument();

    // Quick Navigation Chords section lists G then H / D / L / R / P / A / S
    const chordsRegion = within(dialog).getByRole("region", {
      name: /workspace navigation chords/i,
    });
    for (const key of ["H", "D", "L", "R", "P", "A", "S"]) {
      expect(within(chordsRegion).getByText(key)).toBeInTheDocument();
    }

    // Clicking footer ? Shortcuts while open toggles it closed (never stacks a second modal)
    fireEvent.click(footerBtn);
    expect(screen.queryAllByRole("dialog")).toHaveLength(0);

    // Clicking footer ? Shortcuts re-opens the exact same single solid-opaque modal
    footerBtn.focus();
    fireEvent.click(footerBtn);
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByTestId("keyboard-shortcuts-modal")).toBeInTheDocument();

    // Escape dismisses cleanly and restores focus to footer trigger
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryAllByRole("dialog")).toHaveLength(0);
    await waitFor(() => {
      expect(document.activeElement).toBe(footerBtn);
    });

    // G then D navigation chord still routes cleanly via router.push
    fireEvent.keyDown(document, { key: "g" });
    const chordPill = screen.getByRole("status");
    expect(chordPill.className).toContain("bg-white");
    expect(chordPill.className).toContain("dark:bg-[#161e2e]");
    expect(chordPill.className).not.toContain("al-glass");
    fireEvent.keyDown(document, { key: "d" });
    expect(mockPush).toHaveBeenCalledWith("/tickers");
  });

  it("supports live shortcut filtering (with layered Escape), U hotkey, YOUR ARMED ALERTS, and Copy Cheat-Sheet inside the live UnifiedKeyboardShortcutsHost", async () => {
    const clipboardSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: clipboardSpy },
      configurable: true,
    });

    render(<KeyboardShortcuts />);
    fireEvent.keyDown(document, { key: "?" });

    const dialog = screen.getByTestId("keyboard-shortcuts-modal");
    const filterInput = within(dialog).getByTestId("shortcuts-filter-input");
    fireEvent.change(filterInput, { target: { value: "unreviewed" } });

    expect(within(dialog).getByText(/Jump to Next Unreviewed Stock/i)).toBeInTheDocument();
    expect(within(dialog).queryByText(/Move Down \/ Up/i)).not.toBeInTheDocument();

    // Layered Escape clears filter first without closing modal
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByTestId("keyboard-shortcuts-modal")).toBeInTheDocument();
    expect(filterInput).toHaveValue("");

    // Copy Cheat-Sheet copies Markdown including U + G chords with single-check "Copied"
    const copyBtn = within(dialog).getByTestId("shortcuts-copy-btn");
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copyBtn.textContent).toBe("Copied");
    });
    expect(copyBtn.textContent).not.toContain("✓");
    expect(clipboardSpy).toHaveBeenCalledTimes(1);
    const copiedMd = String(clipboardSpy.mock.calls[0]?.[0] ?? "");
    expect(copiedMd).toContain("Jump to Next Unreviewed Stock");
    expect(copiedMd).toContain("Quick Navigation Chords");

    // Second Escape closes modal
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();
  });
});

// ── 3. CommandPalette Recent History & Sub-Hub Reachability ──────────────────

describe("CommandPalette persisted Recent history & sub-hub reachability", () => {
  it("persists clicked tickers & pair compares to marketpulse-recent-cmdk (deduped, max 4), shows Recent on empty query, and clears on Clear", async () => {
    renderWithProviders(<CommandPalette />);

    const openTrigger = screen.getByRole("button", { name: /open command palette/i });

    // Initially empty -> no Recent group shown
    fireEvent.click(openTrigger);
    let dialog = screen.getByRole("dialog", { name: /command palette/i });
    expect(within(dialog).queryByRole("group", { name: "Recent" })).not.toBeInTheDocument();

    // Wait for initial signal snapshots fetch to settle cleanly
    await waitFor(() => {
      expect(mockFetchSignals).toHaveBeenCalled();
    });

    // 1. Select ticker NVDA -> saved to localStorage
    const quickTickersGroup = within(dialog).getByRole("group", {
      name: /quick tickers/i,
    });
    const nvdaOption = within(quickTickersGroup).getByRole("option", { name: /NVDA/i });
    fireEvent.click(nvdaOption);

    let stored = JSON.parse(
      window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY) ?? "[]",
    ) as Array<Record<string, unknown>>;
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      label: "NVDA",
      subtitle: "NVIDIA",
      href: "/tickers?ticker=NVDA",
      badge: "US",
      targetMarket: "us",
    });

    // 2. Reopen and select pair compare "NVDA vs 0700.HK"
    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    let input = within(dialog).getByLabelText(/search commands and tickers/i);
    fireEvent.change(input, { target: { value: "NVDA vs 0700.HK" } });
    fireEvent.click(
      within(dialog).getByRole("option", {
        name: /Compare NVDA vs 0700\.HK on Decision Desk →/i,
      }),
    );

    stored = JSON.parse(
      window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY) ?? "[]",
    ) as Array<Record<string, unknown>>;
    expect(stored).toHaveLength(2);
    expect(stored[0]).toMatchObject({
      label: "NVDA vs 0700.HK",
      href: "/tickers?ticker=NVDA&compare=0700.HK",
      badge: "Compare",
      targetMarket: "us",
    });
    expect(stored[1]).toMatchObject({ label: "NVDA" });

    // 3. Add custom ticker AVGO + 2 more tickers (MSFT, 0700.HK) to verify cap at 4
    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    input = within(dialog).getByLabelText(/search commands and tickers/i);
    fireEvent.change(input, { target: { value: "AVGO" } });
    fireEvent.click(
      within(dialog).getByRole("option", { name: /Analyze AVGO on Decision Desk →/i }),
    );

    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    input = within(dialog).getByLabelText(/search commands and tickers/i);
    fireEvent.change(input, { target: { value: "MSFT" } });
    fireEvent.click(
      within(dialog).getAllByRole("option").find((el) => el.getAttribute("href") === "/tickers?ticker=MSFT")!,
    );

    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    input = within(dialog).getByLabelText(/search commands and tickers/i);
    fireEvent.change(input, { target: { value: "0700.HK" } });
    fireEvent.click(
      within(dialog).getAllByRole("option").find((el) => el.getAttribute("href") === "/tickers?ticker=0700.HK")!,
    );

    stored = JSON.parse(
      window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY) ?? "[]",
    ) as Array<Record<string, unknown>>;
    expect(stored).toHaveLength(4);
    expect(stored.map((e) => e.label)).toEqual([
      "0700.HK",
      "MSFT",
      "AVGO",
      "NVDA vs 0700.HK",
    ]);

    // Deduplication: selecting "NVDA vs 0700.HK" again moves it to the top with length still 4
    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    const recentGroup = within(dialog).getByRole("group", { name: "Recent" });
    // Recent group is rendered first at the top of the listbox
    const allGroups = within(dialog).getAllByRole("group");
    expect(allGroups[0]).toBe(recentGroup);

    const recentOptions = within(recentGroup).getAllByRole("option");
    expect(recentOptions).toHaveLength(4);
    expect(recentOptions[0]).toHaveTextContent("0700.HK");
    expect(recentOptions[3]).toHaveTextContent("NVDA vs 0700.HK");

    fireEvent.click(recentOptions[3]);
    stored = JSON.parse(
      window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY) ?? "[]",
    ) as Array<Record<string, unknown>>;
    expect(stored).toHaveLength(4);
    expect(stored[0].label).toBe("NVDA vs 0700.HK");

    // Reopen with empty query -> Recent hides when typing, restores on empty, clears on "Clear"
    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    input = within(dialog).getByLabelText(/search commands and tickers/i);
    expect(within(dialog).getByRole("group", { name: "Recent" })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "NVDA" } });
    expect(within(dialog).queryByRole("group", { name: "Recent" })).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "" } });
    const restoredRecent = within(dialog).getByRole("group", { name: "Recent" });
    const clearBtn = within(restoredRecent).getByRole("button", { name: "Clear" });
    fireEvent.click(clearBtn);

    expect(within(dialog).queryByRole("group", { name: "Recent" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY)).toBeNull();
  });

  it("matches and links directly to Reports Archive, Token Spend, and Model Settings without polluting Recent", () => {
    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Reports Archive -> /reports
    fireEvent.change(input, { target: { value: "Reports Archive" } });
    const reportsOpt = within(dialog).getByRole("option", { name: /Reports Archive/i });
    expect(reportsOpt).toHaveAttribute("href", "/reports");

    // Token Spend -> /spend
    fireEvent.change(input, { target: { value: "Token Spend" } });
    const spendOpt = within(dialog).getByRole("option", { name: /Token Spend/i });
    expect(spendOpt).toHaveAttribute("href", "/spend");

    // Model Settings -> /settings
    fireEvent.change(input, { target: { value: "Model Settings" } });
    const settingsOpt = within(dialog).getByRole("option", { name: /Model Settings/i });
    expect(settingsOpt).toHaveAttribute("href", "/settings");

    // Clicking a workspace/sub-hub item should NOT record into marketpulse-recent-cmdk
    fireEvent.click(settingsOpt);
    expect(window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY)).toBeNull();
  });

  it("handles localStorage errors gracefully when reading or writing recent history", () => {
    renderWithProviders(<CommandPalette />);

    const origGetItem = Storage.prototype.getItem;
    const origSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (
      this: Storage,
      key: string,
    ) {
      if (key === RECENT_CMDK_STORAGE_KEY) {
        throw new Error("Storage blocked");
      }
      return origGetItem.call(this, key);
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === RECENT_CMDK_STORAGE_KEY) {
        throw new Error("Quota exceeded");
      }
      return origSetItem.call(this, key, value);
    });

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    expect(within(dialog).queryByRole("group", { name: "Recent" })).not.toBeInTheDocument();

    // Selecting a ticker still closes the palette cleanly without throwing
    const quickTickersGroup = within(dialog).getByRole("group", {
      name: /quick tickers/i,
    });
    fireEvent.click(within(quickTickersGroup).getByRole("option", { name: /NVDA/i }));
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
  });
});

// ── 4. Cycle 91C: Upgraded KeyboardShortcutsModal & ListBoard Private Note Badge ──

describe("Cycle 91C: KeyboardShortcutsModal power-user upgrade & ListBoard note presence", () => {
  it("documents B, P, ⌘+↵ / Ctrl+↵, YOUR NOTES (筆記) / PINNED IDEAS (書籤) / Guided Demo, layered Esc, mobile scroll container, and zero .al-glass", () => {
    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    expect(modal).toBeInTheDocument();
    expect(modal).toHaveClass("max-h-[85vh]", "flex", "flex-col");
    expect(modal.className).toContain("bg-white");
    expect(modal.className).toContain("dark:bg-[#161e2e]");
    expect(modal.className).not.toContain("al-glass");
    expect(modal.className).not.toContain("backdrop-blur");
    expect(modal.querySelector(".al-glass")).toBeNull();

    const body = within(modal).getByTestId("keyboard-shortcuts-body");
    expect(body).toHaveClass("overflow-y-auto");

    // All 13 shortcut cards rendered across Workspace (10) + Decision Desk & Private Notes (3)
    expect(within(modal).getAllByRole("listitem")).toHaveLength(13);

    // Upgraded Command Palette & layered Escape descriptions
    expect(modal).toHaveTextContent("YOUR NOTES (筆記)");
    expect(modal).toHaveTextContent("PINNED IDEAS (書籤)");
    expect(modal).toHaveTextContent("Guided Demo");
    expect(modal).toHaveTextContent(
      /Closes inline note\/alert editors first before closing parent drawer or modal/i,
    );

    // New /tickers Desk & Notes & Modals shortcuts
    const deskNotesSection = within(modal).getByTestId("shortcuts-desk-notes-section");
    expect(within(deskNotesSection).getByText("B")).toBeInTheDocument();
    expect(
      within(deskNotesSection).getByText("Anti-FOMO Buy Reality Check"),
    ).toBeInTheDocument();
    expect(
      within(deskNotesSection).getByText(
        /Open 5-check "Should I Buy Now\?" gate & pullback limit presets on \/tickers/i,
      ),
    ).toBeInTheDocument();

    expect(within(deskNotesSection).getByText("P")).toBeInTheDocument();
    expect(
      within(deskNotesSection).getByText("Jump to Trade Discipline Planner"),
    ).toBeInTheDocument();
    expect(
      within(deskNotesSection).getByText(
        /Smooth-scroll straight to Position Sizing, 3-Tranche Entry & HKEX Fee Reality/i,
      ),
    ).toBeInTheDocument();

    expect(within(deskNotesSection).getByText("⌘+↵")).toBeInTheDocument();
    expect(within(deskNotesSection).getByText("Ctrl+↵")).toBeInTheDocument();
    expect(
      within(deskNotesSection).getByText("Save Private Ticker Note"),
    ).toBeInTheDocument();
    expect(
      within(deskNotesSection).getByText(
        /Save thesis reminder inside Decision Desk Jump Bar or 30s Blitz note editor/i,
      ),
    ).toBeInTheDocument();
    expect(within(deskNotesSection).getAllByText("/tickers Desk")).toHaveLength(2);
    expect(within(deskNotesSection).getByText("Notes & Modals")).toBeInTheDocument();
  });

  it("closes KeyboardShortcutsModal, plays opt-in tick audio, and opens CommandPalette when clicking shortcuts-launch-cmdk", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    renderWithProviders(
      <>
        <CommandPalette />
        <KeyboardShortcutsModal />
      </>,
    );

    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const launchBtn = within(modal).getByTestId("shortcuts-launch-cmdk");
    expect(launchBtn).toHaveTextContent("Open Search (⌘K)");
    expect(launchBtn.className).not.toContain("al-glass");

    fireEvent.click(launchBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();

    const paletteDialog = await screen.findByRole("dialog", {
      name: /command palette/i,
    });
    expect(paletteDialog).toBeInTheDocument();
    expect(paletteDialog.className).not.toContain("al-glass");
  });

  it("renders a solid brushed-gold list-row-note-NVDA micro-badge beside In Book without truncation or nested buttons, and hides cleanly when cleared", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 132.5,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Wait for 20d SMA pullback below $188 before Tranche 2.");

    mockFetchMarketQuotes.mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: 1766500000,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          price: 192.4,
          change_1d_pct: 1.85,
          change_1w_pct: 4.1,
          volume: 42_000_000,
          sectors: ["AI & Semiconductors"],
        },
        {
          ticker: "MSFT",
          price: 438.2,
          change_1d_pct: 0.45,
          change_1w_pct: 1.2,
          volume: 18_500_000,
          sectors: ["Cloud & Software"],
        },
      ],
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const rows = await screen.findAllByTestId("list-quote-row");
    expect(rows).toHaveLength(2);
    expect(container.querySelector(".al-glass")).toBeNull();

    const nvdaRow = rows.find((el) => el.getAttribute("data-ticker") === "NVDA");
    expect(nvdaRow).toBeTruthy();

    const noteBadge = within(nvdaRow!).getByTestId("list-row-note-NVDA");
    expect(noteBadge.tagName).toBe("SPAN");
    expect(noteBadge).toHaveTextContent("Note");
    expect(noteBadge).toHaveAttribute(
      "title",
      "Wait for 20d SMA pullback below $188 before Tranche 2.",
    );
    expect(noteBadge).toHaveAttribute(
      "aria-label",
      "Private note: Wait for 20d SMA pullback below $188 before Tranche 2.",
    );
    expect(noteBadge).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(noteBadge.className).not.toContain("al-glass");
    expect(noteBadge.querySelector("button, a")).toBeNull();

    // Coexists beside In Book · 15 sh inside the same wrapping metadata container without nested buttons inside <a>
    const inBookBadge = within(nvdaRow!).getByTestId("list-row-in-book-NVDA");
    expect(inBookBadge).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(noteBadge.parentElement).toBe(inBookBadge.parentElement);
    expect(noteBadge.parentElement).toHaveClass("flex-wrap");

    const rowLink = nvdaRow!.querySelector("a");
    expect(rowLink).not.toBeNull();
    expect(rowLink!.querySelector("button")).toBeNull();

    // MSFT has no note -> zero clutter
    expect(screen.queryByTestId("list-row-note-MSFT")).not.toBeInTheDocument();

    // Removing the note hides the badge reactively
    act(() => {
      removeTickerNote("NVDA");
    });
    expect(screen.queryByTestId("list-row-note-NVDA")).not.toBeInTheDocument();
  });

  it("normalizes HKEX private note keys (700 -> 0700.HK) on ListBoard and clears cleanly via clearTickerNotes", async () => {
    saveTickerNote("700", "Watch 420 HKD support and buyback pace.");
    window.localStorage.setItem("marketpulse-market", "hk");

    mockFetchMarketQuotes.mockResolvedValue({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      scanned_at: 1766500000,
      count: 1,
      rows: [
        {
          ticker: "0700.HK",
          price: 428.6,
          change_1d_pct: 1.15,
          change_1w_pct: 2.3,
          volume: 14_200_000,
          sectors: ["HK Internet"],
        },
      ],
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const hkNoteBadge = await screen.findByTestId("list-row-note-0700.HK");
    expect(hkNoteBadge).toHaveTextContent("Note");
    expect(hkNoteBadge).toHaveAttribute(
      "title",
      "Watch 420 HKD support and buyback pace.",
    );
    expect(hkNoteBadge).toHaveClass("shrink-0", "whitespace-nowrap");

    act(() => {
      clearTickerNotes();
    });
    expect(screen.queryByTestId("list-row-note-0700.HK")).not.toBeInTheDocument();
  });
});

// ── 5. Cycle 92C: Live Unified KeyboardShortcuts Host Cmd+K Bridge ──────────

describe("Cycle 92C: Live unified KeyboardShortcuts host Cmd+K bridge & upgraded copy", () => {
  it("renders shortcuts-launch-cmdk in the live unified KeyboardShortcuts host, closes on click with tick audio, opens CommandPalette, and documents ⌘+↵, YOUR NOTES (筆記), PINNED IDEAS (書籤), Guided Demo, and layered Esc with zero .al-glass", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    const { container } = renderWithProviders(
      <>
        <AppNav />
        <CommandPalette />
        <KeyboardShortcuts />
      </>,
    );

    // Open the live unified host via `?`
    fireEvent.keyDown(document, { key: "?" });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    expect(modal).toBeInTheDocument();
    expect(modal).toHaveClass("max-h-[85vh]", "flex", "flex-col");
    expect(modal.className).toContain("bg-white");
    expect(modal.className).toContain("dark:bg-[#161e2e]");
    expect(modal.className).not.toContain("al-glass");
    expect(modal.className).not.toContain("backdrop-blur");
    expect(modal.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector(".al-glass")).toBeNull();

    const body = within(modal).getByTestId("keyboard-shortcuts-body");
    expect(body).toHaveClass("overflow-y-auto");

    // Upgraded Command Palette, layered Escape, and Save Private Ticker Note entries
    expect(modal).toHaveTextContent("YOUR NOTES (筆記)");
    expect(modal).toHaveTextContent("PINNED IDEAS (書籤)");
    expect(modal).toHaveTextContent("Guided Demo");
    expect(modal).toHaveTextContent(
      /inline note\/alert editors close first before parent drawer or modal/i,
    );
    expect(within(modal).getByText("⌘+↵")).toBeInTheDocument();
    expect(within(modal).getByText("Ctrl+↵")).toBeInTheDocument();
    expect(within(modal).getByText("Save Private Ticker Note")).toBeInTheDocument();

    // Footer Open Search (⌘K) bridge closes shortcuts modal, plays tick, and opens CommandPalette
    const launchBtn = within(modal).getByTestId("shortcuts-launch-cmdk");
    expect(launchBtn).toHaveTextContent("Open Search (⌘K)");
    expect(launchBtn.className).not.toContain("al-glass");

    fireEvent.click(launchBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();

    const paletteDialog = await screen.findByRole("dialog", {
      name: /command palette/i,
    });
    expect(paletteDialog).toBeInTheDocument();
    expect(paletteDialog.className).not.toContain("al-glass");
  });
});

// ── 6. Cycle 107 Track 107C: CommandPalette YOUR ARMED ALERTS Bilingual Search ──

describe("CommandPalette YOUR ARMED ALERTS bilingual search section", () => {
  it("keeps cmdk-alerts-section hidden when 0 alerts exist and on empty query even when alerts are armed, with zero bogus Analyze rows", () => {
    renderWithProviders(<CommandPalette />);

    const openTrigger = screen.getByRole("button", { name: /open command palette/i });
    fireEvent.click(openTrigger);
    let dialog = screen.getByRole("dialog", { name: /command palette/i });
    let input = within(dialog).getByLabelText(/search commands and tickers/i);

    // 0 alerts -> hidden on empty query
    expect(within(dialog).queryByTestId("cmdk-alerts-section")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("YOUR ARMED ALERTS")).not.toBeInTheDocument();

    // 0 alerts -> hidden on all bilingual alert intent queries AND never spawns bogus Analyze rows
    const intentQueries = [
      "alert",
      "alerts",
      "ALERT",
      "stop",
      "stops",
      "STOP",
      "target",
      "pullback",
      "trigger",
      "entry",
      "止損",
      "止损",
      "提醒",
      "價位",
      "价位",
      "目標價",
      "目标价",
      "預警",
      "预警",
    ];
    for (const term of intentQueries) {
      fireEvent.change(input, { target: { value: term } });
      expect(within(dialog).queryByTestId("cmdk-alerts-section")).not.toBeInTheDocument();
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }

    fireEvent.keyDown(document, { key: "Escape" });

    // Arm alerts -> empty query MUST remain 100% clean (no cmdk-alerts-section on "")
    act(() => {
      upsertSingleLevelAlert({
        id: "0700.HK:stop",
        ticker: "0700.HK",
        kind: "stop",
        label: "Hard Stop",
        price: 318.0,
        direction: "below",
        currencyPrefix: "HK$",
      });
      upsertSingleLevelAlert({
        id: "NVDA:target",
        ticker: "NVDA",
        kind: "target",
        label: "1R",
        price: 210.0,
        direction: "above",
        currencyPrefix: "$",
      });
    });

    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    input = within(dialog).getByLabelText(/search commands and tickers/i);
    expect(input).toHaveValue("");
    expect(within(dialog).queryByTestId("cmdk-alerts-section")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("YOUR ARMED ALERTS")).not.toBeInTheDocument();
  });

  it("matches English and Traditional/Simplified Chinese alert queries, caps at 6 rows, formats kind pills + tabular direction/price + labels, and suppresses bogus Analyze rows", () => {
    // Seed 7 alerts across US & HKEX (upsertSingleLevelAlert prepends newest first)
    upsertSingleLevelAlert({
      id: "AMD:stop",
      ticker: "AMD",
      kind: "stop",
      label: "Oldest Stop",
      price: 112.5,
      direction: "below",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "AAPL:entry",
      ticker: "AAPL",
      kind: "entry",
      label: "Support Bid",
      price: 218.0,
      direction: "below",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "MSFT:target",
      ticker: "MSFT",
      kind: "target",
      label: "Base Target",
      price: 495.0,
      direction: "above",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "9988.HK:stop",
      ticker: "9988.HK",
      kind: "stop",
      label: "Range Stop",
      price: 82.0,
      direction: "below",
      currencyPrefix: "HK$",
    });
    upsertSingleLevelAlert({
      id: "LLY:entry",
      ticker: "LLY",
      kind: "entry",
      label: "Pullback",
      price: 740.0,
      direction: "below",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "1R",
      price: 210.0,
      direction: "above",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 318.0,
      direction: "below",
      currencyPrefix: "HK$",
    });

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // General bilingual queries ("alert", "提醒", "預警", "價位") list up to 6 alerts (7th oldest excluded)
    for (const term of ["alert", "alerts", "trigger", "提醒", "預警", "预警", "價位", "价位"]) {
      fireEvent.change(input, { target: { value: term } });
      const section = within(dialog).getByTestId("cmdk-alerts-section");
      expect(section).toHaveTextContent("YOUR ARMED ALERTS");
      const rows = within(section).getAllByRole("option");
      expect(rows).toHaveLength(6);
      expect(within(section).queryByTestId("cmdk-alert-row-AMD:stop")).not.toBeInTheDocument();
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }

    // "止損" and "stop" highlight STOP rows with crimson pill + tabular HK$ price + Hard Stop label
    for (const stopTerm of ["stop", "stops", "止損", "止损"]) {
      fireEvent.change(input, { target: { value: stopTerm } });
      const section = within(dialog).getByTestId("cmdk-alerts-section");
      const hkStopRow = within(section).getByTestId("cmdk-alert-row-0700.HK:stop");
      expect(hkStopRow).toHaveAttribute(
        "href",
        "/tickers?ticker=0700.HK#trade-discipline-planner",
      );
      expect(hkStopRow).toHaveTextContent("0700.HK");
      expect(hkStopRow).toHaveTextContent("STOP");
      expect(hkStopRow).toHaveTextContent("≤ HK$318.00");
      expect(hkStopRow).toHaveTextContent("Hard Stop");

      const priceEl = within(hkStopRow).getByText("≤ HK$318.00");
      expect(priceEl).toHaveClass("font-mono", "tabular-nums");

      const stopPill = within(hkStopRow).getByText("STOP");
      expect(stopPill.style.color).toBe("var(--al-red-fg)");
      expect(stopPill.style.backgroundColor).toBe("var(--al-red-bg)");
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${stopTerm.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }

    // "目標價" and "target" highlight TARGET rows with emerald pill + ≥ $210.00
    for (const targetTerm of ["target", "目標價", "目标价"]) {
      fireEvent.change(input, { target: { value: targetTerm } });
      const section = within(dialog).getByTestId("cmdk-alerts-section");
      const nvdaTargetRow = within(section).getByTestId("cmdk-alert-row-NVDA:target");
      expect(nvdaTargetRow).toHaveAttribute(
        "href",
        "/tickers?ticker=NVDA#trade-discipline-planner",
      );
      expect(nvdaTargetRow).toHaveTextContent("NVDA");
      expect(nvdaTargetRow).toHaveTextContent("TARGET");
      expect(nvdaTargetRow).toHaveTextContent("≥ $210.00");
      expect(nvdaTargetRow).toHaveTextContent("1R");

      const targetPill = within(nvdaTargetRow).getByText("TARGET");
      expect(targetPill.style.color).toBe("var(--al-green-fg)");
      expect(targetPill.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(within(dialog).queryByText(/Analyze TARGET/i)).not.toBeInTheDocument();
    }

    // "pullback" and "entry" show ENTRY rows with brushed-gold pill
    fireEvent.change(input, { target: { value: "entry" } });
    const entrySection = within(dialog).getByTestId("cmdk-alerts-section");
    const llyEntryRow = within(entrySection).getByTestId("cmdk-alert-row-LLY:entry");
    expect(llyEntryRow).toHaveTextContent("LLY");
    expect(llyEntryRow).toHaveTextContent("ENTRY");
    expect(llyEntryRow).toHaveTextContent("≤ $740.00");
    expect(llyEntryRow).toHaveTextContent("Pullback");
    const entryPill = within(llyEntryRow).getByText("ENTRY");
    expect(entryPill.style.color).toBe("var(--al-amber-fg)");
    expect(entryPill.style.backgroundColor).toBe("var(--al-gold-container)");
    expect(within(dialog).queryByText(/Analyze ENTRY/i)).not.toBeInTheDocument();
  });

  it("matches armed alerts by ticker with HK numeric normalization (700 -> 0700.HK, 5 -> 0005.HK), NVDA, and alert labels (Hard Stop, Pullback, 1R)", () => {
    upsertSingleLevelAlert({
      id: "0005.HK:stop",
      ticker: "0005.HK",
      kind: "stop",
      label: "Bank Floor Stop",
      price: 68.5,
      direction: "below",
      currencyPrefix: "HK$",
    });
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 318.0,
      direction: "below",
      currencyPrefix: "HK$",
    });
    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Pullback",
      price: 178.5,
      direction: "below",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "1R",
      price: 210.0,
      direction: "above",
      currencyPrefix: "$",
    });

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // HK numeric normalization: "700", "0700", "00700", "700.hk" all resolve to 0700.HK
    for (const hkQuery of ["700", "0700", "00700", "700.hk"]) {
      fireEvent.change(input, { target: { value: hkQuery } });
      const section = within(dialog).getByTestId("cmdk-alerts-section");
      expect(within(section).getByTestId("cmdk-alert-row-0700.HK:stop")).toBeInTheDocument();
      expect(within(section).queryByTestId("cmdk-alert-row-0005.HK:stop")).not.toBeInTheDocument();
    }

    // Bare single-digit HK code "5" resolves to 0005.HK cleanly
    fireEvent.change(input, { target: { value: "5" } });
    const hsbcSection = within(dialog).getByTestId("cmdk-alerts-section");
    expect(within(hsbcSection).getByTestId("cmdk-alert-row-0005.HK:stop")).toBeInTheDocument();
    expect(within(hsbcSection).queryByTestId("cmdk-alert-row-0700.HK:stop")).not.toBeInTheDocument();

    // US ticker "NVDA" shows both NVDA armed alerts
    fireEvent.change(input, { target: { value: "NVDA" } });
    const nvdaSection = within(dialog).getByTestId("cmdk-alerts-section");
    expect(within(nvdaSection).getByTestId("cmdk-alert-row-NVDA:target")).toBeInTheDocument();
    expect(within(nvdaSection).getByTestId("cmdk-alert-row-NVDA:entry")).toBeInTheDocument();

    // Label queries: "Hard Stop", "Pullback", "1R" match cleanly without bogus Analyze 1R
    fireEvent.change(input, { target: { value: "Hard Stop" } });
    expect(
      within(within(dialog).getByTestId("cmdk-alerts-section")).getByTestId(
        "cmdk-alert-row-0700.HK:stop",
      ),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "1R" } });
    const oneRSection = within(dialog).getByTestId("cmdk-alerts-section");
    expect(within(oneRSection).getByTestId("cmdk-alert-row-NVDA:target")).toBeInTheDocument();
    expect(within(dialog).queryByText(/Analyze 1R/i)).not.toBeInTheDocument();
  });

  it("syncs active market, plays tick sound, closes palette, and navigates to /tickers?ticker=...#trade-discipline-planner on click and keyboard Enter", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "1R",
      price: 210.0,
      direction: "above",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 318.0,
      direction: "below",
      currencyPrefix: "HK$",
    });

    renderWithProviders(<CommandPalette />);
    const openTrigger = screen.getByRole("button", { name: /open command palette/i });

    // 1. Click HKEX alert row on "止損" -> switches market us -> hk, plays tick, closes palette
    fireEvent.click(openTrigger);
    let dialog = screen.getByRole("dialog", { name: /command palette/i });
    let input = within(dialog).getByLabelText(/search commands and tickers/i);

    fireEvent.change(input, { target: { value: "止損" } });
    const hkRow = within(dialog).getByTestId("cmdk-alert-row-0700.HK:stop");
    expect(hkRow).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK#trade-discipline-planner",
    );
    expect(screen.getByTestId("active-market")).toHaveTextContent("us");

    soundSpy.mockClear();
    fireEvent.click(hkRow);
    expect(screen.getByTestId("active-market")).toHaveTextContent("hk");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();

    // 2. Reopen, type "提醒", ArrowDown to 2nd row (NVDA:target), press Enter -> switches market hk -> us, plays tick, closes palette
    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    input = within(dialog).getByLabelText(/search commands and tickers/i);

    fireEvent.change(input, { target: { value: "提醒" } });
    const alertsSection = within(dialog).getByTestId("cmdk-alerts-section");
    const rows = within(alertsSection).getAllByRole("option");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
    expect(rows[1]).toHaveAttribute("data-testid", "cmdk-alert-row-NVDA:target");
    expect(rows[1]).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(rows[1]).toHaveAttribute("aria-selected", "true");

    soundSpy.mockClear();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByTestId("active-market")).toHaveTextContent("us");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();
  });

  it("updates reactively via useLevelAlerts, preserves zero .al-glass, and uses high-contrast solid surfaces", () => {
    const { container } = renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    fireEvent.change(input, { target: { value: "提醒" } });
    expect(within(dialog).queryByTestId("cmdk-alerts-section")).not.toBeInTheDocument();

    // Arm a single alert reactively while Cmd+K is open -> section appears live
    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:target",
        ticker: "NVDA",
        kind: "target",
        label: "Breakout Target",
        price: 215.5,
        direction: "above",
        currencyPrefix: "$",
      });
    });

    const section = within(dialog).getByTestId("cmdk-alerts-section");
    expect(within(section).getByTestId("cmdk-alert-row-NVDA:target")).toHaveTextContent(
      "≥ $215.50",
    );

    // Permanent zero .al-glass guard across dialog, section, and container
    expect(dialog.className).not.toContain("al-glass");
    expect(dialog.querySelector(".al-glass")).toBeNull();
    expect(section.className).not.toContain("al-glass");
    expect(section.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector(".al-glass")).toBeNull();

    // Clearing all alerts hides section reactively
    act(() => {
      clearAllLevelAlerts();
    });
    expect(within(dialog).queryByTestId("cmdk-alerts-section")).not.toBeInTheDocument();
  });

  it("narrows multi-token bilingual queries (0700 止損, NVDA 提醒) without polluting Recent history", () => {
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Pullback Limit",
      price: 345.0,
      direction: "below",
      currencyPrefix: "HK$",
    });
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 318.0,
      direction: "below",
      currencyPrefix: "HK$",
    });
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "1R Target",
      price: 210.0,
      direction: "above",
      currencyPrefix: "$",
    });

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // "0700 止損" narrows specifically to 0700.HK:stop (excludes 0700.HK:entry and NVDA:target)
    fireEvent.change(input, { target: { value: "0700 止損" } });
    const hkStopSection = within(dialog).getByTestId("cmdk-alerts-section");
    expect(within(hkStopSection).getAllByRole("option")).toHaveLength(1);
    expect(
      within(hkStopSection).getByTestId("cmdk-alert-row-0700.HK:stop"),
    ).toBeInTheDocument();

    // "NVDA 提醒" narrows specifically to NVDA alerts
    fireEvent.change(input, { target: { value: "NVDA 提醒" } });
    const nvdaSection = within(dialog).getByTestId("cmdk-alerts-section");
    expect(within(nvdaSection).getAllByRole("option")).toHaveLength(1);
    const nvdaRow = within(nvdaSection).getByTestId("cmdk-alert-row-NVDA:target");
    expect(nvdaRow).toBeInTheDocument();

    // Clicking an armed alert does not pollute Recent history with hash-fragment entries
    fireEvent.click(nvdaRow);
    expect(window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY)).toBeNull();
  });
});

// ── 7. Cycle 114 Track 114C: Shortcuts Filter, Markdown Copy, U/Alerts Docs & Solid HubSubNav ──

describe("Cycle 114C: KeyboardShortcutsModal filter, Markdown copy, U/Alerts docs & solid HubSubNav", () => {
  it("documents U (Jump to Next Unreviewed Stock) right after R and mentions YOUR ARMED ALERTS (止損/提醒) in ⌘K", () => {
    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    expect(modal.className).not.toContain("al-glass");
    expect(modal.querySelector(".al-glass")).toBeNull();

    const workspaceList = within(modal).getByRole("list", {
      name: /available keyboard shortcuts/i,
    });
    const workspaceItems = within(workspaceList).getAllByRole("listitem");
    expect(workspaceItems).toHaveLength(10);

    // ⌘K card documents YOUR ARMED ALERTS (止損/提醒)
    expect(workspaceItems[0]).toHaveTextContent("YOUR ARMED ALERTS (止損/提醒)");

    // U appears right after R (index 3 = R, index 4 = U)
    expect(within(workspaceItems[3]).getByText("R")).toBeInTheDocument();
    expect(within(workspaceItems[4]).getByText("U")).toBeInTheDocument();
    expect(workspaceItems[4]).toHaveTextContent("Jump to Next Unreviewed Stock");
    expect(workspaceItems[4]).toHaveTextContent(
      /Skip already-reviewed stocks and jump straight to the next unreviewed ticker inside the 30s Instant Brief drawer/i,
    );
    expect(workspaceItems[4]).toHaveTextContent("30s Blitz · HKT");
  });

  it("filters shortcuts live case-insensitively across keys, title, detail, and scope, and clears via shortcuts-filter-clear", () => {
    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const filterInput = within(modal).getByTestId("shortcuts-filter-input");
    expect(filterInput).toHaveAttribute("aria-label", "Filter keyboard shortcuts");
    expect(filterInput).toHaveAttribute(
      "placeholder",
      "Filter shortcuts by key, action, or route…",
    );
    expect(within(modal).queryByTestId("shortcuts-filter-clear")).not.toBeInTheDocument();

    // Typing "unreviewed" isolates ONLY the U shortcut and hides empty Desk/Notes section
    fireEvent.change(filterInput, { target: { value: "UNREVIEWED" } });
    const filteredItems = within(modal).getAllByRole("listitem");
    expect(filteredItems).toHaveLength(1);
    expect(within(filteredItems[0]).getByText("U")).toBeInTheDocument();
    expect(filteredItems[0]).toHaveTextContent("Jump to Next Unreviewed Stock");
    expect(
      within(modal).queryByTestId("shortcuts-desk-notes-section"),
    ).not.toBeInTheDocument();

    // Filtering by route/scope "/tickers" matches Decision Desk entries
    fireEvent.change(filterInput, { target: { value: "/tickers" } });
    const deskSection = within(modal).getByTestId("shortcuts-desk-notes-section");
    expect(within(deskSection).getByText("B")).toBeInTheDocument();
    expect(within(deskSection).getByText("P")).toBeInTheDocument();

    // Inline clear (×) button resets query and restores all 13 shortcuts
    const clearBtn = within(modal).getByTestId("shortcuts-filter-clear");
    fireEvent.click(clearBtn);
    expect(filterInput).toHaveValue("");
    expect(within(modal).queryByTestId("shortcuts-filter-clear")).not.toBeInTheDocument();
    expect(within(modal).getAllByRole("listitem")).toHaveLength(13);
  });

  it("shows a calm solid empty state with Reset filter, clears non-empty query on first Escape before closing modal, and resets query on close", () => {
    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const filterInput = within(modal).getByTestId("shortcuts-filter-input");

    // Non-matching query displays calm solid empty state + 1-click Reset filter
    fireEvent.change(filterInput, { target: { value: "zzz" } });
    expect(within(modal).queryAllByRole("listitem")).toHaveLength(0);
    const emptyState = within(modal).getByTestId("shortcuts-filter-empty");
    expect(emptyState).toHaveTextContent(/No shortcuts match/i);
    expect(emptyState.className).not.toContain("al-glass");
    expect(emptyState.className).not.toContain("backdrop-blur");

    fireEvent.click(within(emptyState).getByRole("button", { name: /Reset filter/i }));
    expect(filterInput).toHaveValue("");
    expect(within(modal).getAllByRole("listitem")).toHaveLength(13);

    // Layered Escape while typing inside shortcuts-filter-input:
    // 1st Escape clears query without closing modal; 2nd Escape closes modal
    filterInput.focus();
    fireEvent.change(filterInput, { target: { value: "unreviewed" } });
    expect(within(modal).getAllByRole("listitem")).toHaveLength(1);

    fireEvent.keyDown(filterInput, { key: "Escape" });
    expect(screen.getByTestId("keyboard-shortcuts-modal")).toBeInTheDocument();
    expect(filterInput).toHaveValue("");
    expect(within(modal).getAllByRole("listitem")).toHaveLength(13);

    fireEvent.keyDown(filterInput, { key: "Escape" });
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();

    // Closing via X button while filter is non-empty resets filter cleanly for next open
    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    const reopenedInput = screen.getByTestId("shortcuts-filter-input");
    fireEvent.change(reopenedInput, { target: { value: "unreviewed" } });
    fireEvent.click(
      within(screen.getByTestId("keyboard-shortcuts-modal")).getByRole("button", {
        name: "Close keyboard shortcuts",
      }),
    );
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    expect(screen.getByTestId("shortcuts-filter-input")).toHaveValue("");
    expect(
      within(screen.getByTestId("keyboard-shortcuts-modal")).getAllByRole("listitem"),
    ).toHaveLength(13);
  });

  it("buildKeyboardShortcutsMarkdown formats all workspace and Desk/Notes shortcuts into clean Markdown tables", () => {
    const md = buildKeyboardShortcutsMarkdown();

    expect(md).toContain("# MarketPulse Keyboard Shortcuts");
    expect(md).toContain("| Keys | Action | Scope | Details |");
    expect(md).toContain("| --- | --- | --- | --- |");

    // Workspace & 30s Blitz entries including U & YOUR ARMED ALERTS
    expect(md).toContain("`⌘K` / `Ctrl+K`");
    expect(md).toContain("YOUR ARMED ALERTS (止損/提醒)");
    expect(md).toContain("| `U` | Jump to Next Unreviewed Stock | 30s Blitz · HKT |");
    expect(md).toContain("| `R` | Mark Reviewed (HKT Sync) & Advance | 30s Blitz · HKT |");
    expect(md).toContain("`←` / `→`");

    // Decision Desk & Private Notes entries
    expect(md).toContain("| `B` | Anti-FOMO Buy Reality Check | /tickers Desk |");
    expect(md).toContain("| `P` | Jump to Trade Discipline Planner | /tickers Desk |");
    expect(md).toContain("`⌘+↵` / `Ctrl+↵`");
    expect(md).toContain("Save Private Ticker Note");
  });

  it("shortcuts-copy-btn copies Markdown cheat-sheet, plays tick, shows Copied with zero duplicate checkmark, resets after 1800ms, and clears timer on unmount", async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      const copySpy = vi
        .spyOn(tearSheet, "copyTextToClipboard")
        .mockResolvedValue(true);
      const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
      deskAudio.setDeskSoundEnabled(true);

      const { unmount } = render(<KeyboardShortcutsModal />);
      fireEvent.keyDown(window, { key: "?", shiftKey: true });

      const copyBtn = screen.getByTestId("shortcuts-copy-btn");
      expect(copyBtn).toHaveTextContent("Copy Cheat-Sheet");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.className).not.toContain("al-glass");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copySpy).toHaveBeenCalledWith(buildKeyboardShortcutsMarkdown());
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn.textContent).toBe("Copied");
      expect(copyBtn.textContent).not.toContain("✓");

      // Remains "Copied" up to 1799ms, resets cleanly at 1800ms
      act(() => {
        vi.advanceTimersByTime(1799);
      });
      expect(copyBtn.textContent).toBe("Copied");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(copyBtn.textContent).toBe("Copy Cheat-Sheet");

      // Trigger another copy and unmount before 1800ms -> clears pending timeout
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn.textContent).toBe("Copied");

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("HubSubNav renders 100% solid opaque pill bar with zero backdrop-blur and zero .al-glass", () => {
    const { container } = render(
      <HubSubNav
        ariaLabel="Research sections"
        items={[
          { href: "/signals", label: "Signals", badge: 12 },
          { href: "/reports", label: "Reports", badge: 4 },
          { href: "/performance", label: "Track Record" },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Research sections" });
    expect(nav).toHaveClass("max-w-full", "min-w-0");

    const signalsLink = screen.getByRole("link", { name: /Signals/i });
    expect(signalsLink).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /Reports/i })).not.toHaveAttribute(
      "aria-current",
    );

    // Zero backdrop-blur and zero .al-glass anywhere inside HubSubNav
    const allNodes = [nav, ...Array.from(container.querySelectorAll("*"))];
    for (const node of allNodes) {
      const cls = node.getAttribute("class") ?? "";
      expect(cls).not.toContain("backdrop-blur");
      expect(cls).not.toContain("al-glass");
    }
    expect(container.querySelector(".al-glass")).toBeNull();
  });
});

// ── 8. Cycle 130 Track 130A: CommandPalette Desk Audio Action & Personal Quick-Filter Chips ──

describe("Cycle 130A: CommandPalette Desk Audio action & Personal Quick-Filter Chips bar", () => {
  it("keeps cmdk-quick-chips hidden on a clean empty workspace (0 alerts & 0 notes) and hides it immediately while typing a query", () => {
    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // 0 alerts & 0 notes -> zero extra chips strip on empty workspace
    expect(within(dialog).queryByTestId("cmdk-quick-chips")).not.toBeInTheDocument();

    // Arm 1 alert -> chips bar appears on empty query
    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:stop",
        ticker: "NVDA",
        kind: "stop",
        label: "Hard Stop",
        price: 175.0,
        direction: "below",
        currencyPrefix: "$",
      });
    });
    expect(within(dialog).getByTestId("cmdk-quick-chips")).toBeInTheDocument();

    // Typing any non-empty query hides the chips strip
    fireEvent.change(input, { target: { value: "NVDA" } });
    expect(within(dialog).queryByTestId("cmdk-quick-chips")).not.toBeInTheDocument();

    // Clearing the query back to empty restores the chips strip cleanly
    fireEvent.change(input, { target: { value: "" } });
    expect(within(dialog).getByTestId("cmdk-quick-chips")).toBeInTheDocument();
  });

  it("shows cmdk-chip-alerts with accurate count when alerts are armed, and clicking populates 'alert', plays tick, refocuses input, and surfaces YOUR ARMED ALERTS live", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 318.0,
      direction: "below",
      currencyPrefix: "HK$",
    });
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "1R Target",
      price: 215.0,
      direction: "above",
      currencyPrefix: "$",
    });

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");
    const alertsChip = within(chipsBar).getByTestId("cmdk-chip-alerts");
    expect(alertsChip).toHaveTextContent("Alerts (2)");
    expect(within(chipsBar).queryByTestId("cmdk-chip-notes")).not.toBeInTheDocument();
    expect(within(chipsBar).getByTestId("cmdk-chip-audio")).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(alertsChip);

    expect(input).toHaveValue("alert");
    expect(document.activeElement).toBe(input);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(within(dialog).queryByTestId("cmdk-quick-chips")).not.toBeInTheDocument();

    const alertsSection = within(dialog).getByTestId("cmdk-alerts-section");
    expect(alertsSection).toHaveTextContent("YOUR ARMED ALERTS");
    const rows = within(alertsSection).getAllByRole("option");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
    expect(within(alertsSection).getByTestId("cmdk-alert-row-0700.HK:stop")).toBeInTheDocument();
    expect(within(alertsSection).getByTestId("cmdk-alert-row-NVDA:target")).toBeInTheDocument();
  });

  it("shows cmdk-chip-notes with accurate count when notes exist, and clicking populates 'note', plays tick, refocuses input, and surfaces YOUR NOTES live", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote("NVDA", "Wait for 20d SMA pullback below $185", new Date("2026-12-22T10:00:00Z"));
    saveTickerNote("0700.HK", "Core compounder hold into buyback", new Date("2026-12-23T10:00:00Z"));

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");
    const notesChip = within(chipsBar).getByTestId("cmdk-chip-notes");
    expect(notesChip).toHaveTextContent("Notes (2)");
    expect(within(chipsBar).queryByTestId("cmdk-chip-alerts")).not.toBeInTheDocument();
    expect(within(chipsBar).getByTestId("cmdk-chip-audio")).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(notesChip);

    expect(input).toHaveValue("note");
    expect(document.activeElement).toBe(input);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(within(dialog).queryByTestId("cmdk-quick-chips")).not.toBeInTheDocument();

    const notesGroup = within(dialog).getByTestId("cmdk-notes-group");
    expect(notesGroup).toHaveTextContent("YOUR NOTES");
    const rows = within(notesGroup).getAllByRole("option");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
    expect(within(notesGroup).getByTestId("cmdk-note-0700.HK")).toBeInTheDocument();
    expect(within(notesGroup).getByTestId("cmdk-note-NVDA")).toBeInTheDocument();
  });

  it("renders both Alerts and Notes chips reactively with live counts and hides the strip once both stores are cleared", () => {
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 175.0,
      direction: "below",
      currencyPrefix: "$",
    });
    saveTickerNote("NVDA", "Watch CoWoS supply");

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });

    expect(within(dialog).getByTestId("cmdk-chip-alerts")).toHaveTextContent("Alerts (1)");
    expect(within(dialog).getByTestId("cmdk-chip-notes")).toHaveTextContent("Notes (1)");

    // Reactive updates while palette stays open
    act(() => {
      upsertSingleLevelAlert({
        id: "0700.HK:target",
        ticker: "0700.HK",
        kind: "target",
        label: "2R Target",
        price: 450.0,
        direction: "above",
        currencyPrefix: "HK$",
      });
      saveTickerNote("0700.HK", "Track Southbound flows");
    });

    expect(within(dialog).getByTestId("cmdk-chip-alerts")).toHaveTextContent("Alerts (2)");
    expect(within(dialog).getByTestId("cmdk-chip-notes")).toHaveTextContent("Notes (2)");

    // Clearing both stores removes cmdk-quick-chips completely
    act(() => {
      clearAllLevelAlerts();
      clearTickerNotes();
    });

    expect(within(dialog).queryByTestId("cmdk-quick-chips")).not.toBeInTheDocument();
  });

  it("toggles desk-audio inline via cmdk-chip-audio without closing the palette, applying brushed-gold active styling and updating aria-pressed", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 175.0,
      direction: "below",
      currencyPrefix: "$",
    });

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });

    const audioChip = within(dialog).getByTestId("cmdk-chip-audio");
    expect(deskAudio.isDeskSoundEnabled()).toBe(false);
    expect(audioChip).toHaveAttribute("aria-pressed", "false");
    expect(audioChip).toHaveTextContent("Audio: Muted");
    expect(audioChip.className).not.toContain("bg-[#fef9eb]");

    // Toggle ON -> stays open, plays tick, applies brushed-gold active styling, syncs action item
    soundSpy.mockClear();
    fireEvent.click(audioChip);

    expect(screen.getByRole("dialog", { name: /command palette/i })).toBeInTheDocument();
    expect(deskAudio.isDeskSoundEnabled()).toBe(true);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(audioChip).toHaveAttribute("aria-pressed", "true");
    expect(audioChip).toHaveTextContent("Audio: On");
    expect(audioChip.className).toContain("border-[var(--al-gold)]");
    expect(audioChip.className).toContain("bg-[#fef9eb]");
    expect(audioChip.className).toContain("text-[#7c5a00]");
    expect(audioChip.className).toContain("dark:bg-[#241d0c]");
    expect(audioChip.className).toContain("dark:text-[#f5d57a]");
    expect(within(dialog).getByTestId("action-toggle-audio")).toHaveTextContent(
      "Mute Desk Audio Cues",
    );

    // Toggle OFF -> stays open, does NOT play tick, reverts aria-pressed & neutral styling
    soundSpy.mockClear();
    fireEvent.click(audioChip);

    expect(screen.getByRole("dialog", { name: /command palette/i })).toBeInTheDocument();
    expect(deskAudio.isDeskSoundEnabled()).toBe(false);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(audioChip).toHaveAttribute("aria-pressed", "false");
    expect(audioChip).toHaveTextContent("Audio: Muted");
    expect(audioChip.className).not.toContain("bg-[#fef9eb]");
    expect(within(dialog).getByTestId("action-toggle-audio")).toHaveTextContent(
      "Enable Desk Audio Cues",
    );
  });

  it("surfaces action-toggle-audio on bilingual queries (sound, audio, mute, unmute, chime, tactile, 音效, 靜音, 聲音) with zero bogus Analyze rows", () => {
    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    const terms = [
      "sound",
      "SOUND",
      "audio",
      "AUDIO",
      "mute",
      "unmute",
      "chime",
      "tactile",
      "音效",
      "靜音",
      "聲音",
    ];

    for (const term of terms) {
      fireEvent.change(input, { target: { value: term } });
      const audioOpt = within(dialog).getByTestId("action-toggle-audio");
      expect(audioOpt).toHaveTextContent("Enable Desk Audio Cues");
      expect(audioOpt).toHaveAttribute("aria-selected", "true");
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }
  });

  it("executes action-toggle-audio via click and Enter to toggle desk audio, play tick only when enabling, and close the palette cleanly", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderWithProviders(<CommandPalette />);
    const openTrigger = screen.getByRole("button", { name: /open command palette/i });

    // 1. Search "音效" and click -> enables desk audio, plays tick, closes palette
    fireEvent.click(openTrigger);
    let dialog = screen.getByRole("dialog", { name: /command palette/i });
    let input = within(dialog).getByLabelText(/search commands and tickers/i);

    fireEvent.change(input, { target: { value: "音效" } });
    const enableOpt = within(dialog).getByTestId("action-toggle-audio");
    expect(enableOpt).toHaveTextContent("Enable Desk Audio Cues");
    expect(enableOpt).toHaveTextContent(
      "Currently muted — turn on subtle tactile cues",
    );
    expect(enableOpt).toHaveTextContent("Muted → On");

    soundSpy.mockClear();
    fireEvent.click(enableOpt);
    expect(deskAudio.isDeskSoundEnabled()).toBe(true);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();

    // 2. Reopen, search "靜音", press Enter -> mutes desk audio without playing tick, closes palette
    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    input = within(dialog).getByLabelText(/search commands and tickers/i);

    fireEvent.change(input, { target: { value: "靜音" } });
    const muteOpt = within(dialog).getByTestId("action-toggle-audio");
    expect(muteOpt).toHaveTextContent("Mute Desk Audio Cues");
    expect(muteOpt).toHaveTextContent("Subtle Web Audio feedback is active");
    expect(muteOpt).toHaveTextContent("On → Mute");
    expect(muteOpt).toHaveAttribute("aria-selected", "true");

    soundSpy.mockClear();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(deskAudio.isDeskSoundEnabled()).toBe(false);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
  });

  it("synchronizes action-toggle-audio reactively when desk audio preference changes outside the palette", () => {
    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });

    expect(within(dialog).getByTestId("action-toggle-audio")).toHaveTextContent(
      "Enable Desk Audio Cues",
    );

    act(() => {
      deskAudio.setDeskSoundEnabled(true);
    });
    expect(within(dialog).getByTestId("action-toggle-audio")).toHaveTextContent(
      "Mute Desk Audio Cues",
    );
    expect(within(dialog).getByTestId("action-toggle-audio")).toHaveTextContent(
      "Subtle Web Audio feedback is active",
    );

    act(() => {
      deskAudio.setDeskSoundEnabled(false);
    });
    expect(within(dialog).getByTestId("action-toggle-audio")).toHaveTextContent(
      "Enable Desk Audio Cues",
    );
  });

  it("enforces solid opaque surfaces (zero .al-glass / zero backdrop-blur), mobile-safe wrapping, and zero duplicate checkmarks on cmdk-quick-chips", () => {
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 318.0,
      direction: "below",
      currencyPrefix: "HK$",
    });
    saveTickerNote("NVDA", "Hold core position into Blackwell ramp");

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");

    expect(chipsBar).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    expect(chipsBar.className).toContain("bg-slate-50");
    expect(chipsBar.className).toContain("dark:bg-[#0f172a]");
    expect(chipsBar.querySelector(".al-glass")).toBeNull();

    const allChipNodes = [chipsBar, ...Array.from(chipsBar.querySelectorAll("*"))];
    for (const node of allChipNodes) {
      const cls = node.getAttribute("class") ?? "";
      expect(cls).not.toContain("al-glass");
      expect(cls).not.toContain("backdrop-blur");
    }

    for (const btn of within(chipsBar).getAllByRole("button")) {
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
      expect(btn.textContent ?? "").not.toContain("✓");
    }
  });
});

// ── 9. Cycle 138 Track 138A: KeyboardShortcutsModal Zero-Blur, Blitz P/B & Scope Filter ──

describe("Cycle 138A: KeyboardShortcutsModal zero-blur backdrop, Blitz P/B docs & scope filter pills", () => {
  it("documents Cycle 130 30s Blitz P (Pin) and B (Buy Check) accelerators inside the rendered modal", () => {
    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const workspaceList = within(modal).getByRole("list", {
      name: /available keyboard shortcuts/i,
    });
    const workspaceItems = within(workspaceList).getAllByRole("listitem");
    expect(workspaceItems).toHaveLength(10);

    // P Pin card (right after U)
    const pinCard = workspaceItems[5];
    expect(within(pinCard).getByText("P")).toBeInTheDocument();
    expect(pinCard).toHaveTextContent("Pin / Unpin Stock Inside 30s Blitz");
    expect(pinCard).toHaveTextContent(
      "Toggle ★ Pin on the active ticker inside the 30s Instant Brief drawer without leaving your queue",
    );
    expect(pinCard).toHaveTextContent("30s Drawer");

    // B Buy Check card (accented brushed-gold keycap)
    const buyCheckCard = workspaceItems[6];
    const buyKeyCap = within(buyCheckCard).getByText("B");
    expect(buyKeyCap.tagName).toBe("KBD");
    expect(buyKeyCap.className).toContain("border-[var(--al-gold)]/45");
    expect(buyCheckCard).toHaveTextContent(
      "Open Anti-FOMO Buy Check Inside 30s Blitz",
    );
    expect(buyCheckCard).toHaveTextContent(
      "Launch the 5-check Buy Reality Check modal directly for the active stock inside the 30s Instant Brief drawer",
    );
    expect(buyCheckCard).toHaveTextContent("30s Drawer");
  });

  it("includes Cycle 130 P (Pin) and B (Buy Check) Blitz drawer shortcuts automatically in buildKeyboardShortcutsMarkdown()", () => {
    const md = buildKeyboardShortcutsMarkdown();
    const [workspaceSection, deskSection] = md.split(
      "## Decision Desk & Private Notes",
    );

    expect(workspaceSection).toContain(
      "| `P` | Pin / Unpin Stock Inside 30s Blitz | 30s Drawer | Toggle ★ Pin on the active ticker inside the 30s Instant Brief drawer without leaving your queue |",
    );
    expect(workspaceSection).toContain(
      "| `B` | Open Anti-FOMO Buy Check Inside 30s Blitz | 30s Drawer | Launch the 5-check Buy Reality Check modal directly for the active stock inside the 30s Instant Brief drawer |",
    );

    // Existing /tickers Desk B & P rows remain intact in the Desk & Notes table
    expect(deskSection).toContain(
      "| `B` | Anti-FOMO Buy Reality Check | /tickers Desk |",
    );
    expect(deskSection).toContain(
      "| `P` | Jump to Trade Discipline Planner | /tickers Desk |",
    );
  });

  it("renders shortcuts-scope-filter right below the search input with solid brushed-gold active pill and aria-pressed semantics", () => {
    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const searchInput = within(modal).getByTestId("shortcuts-filter-input");
    const scopeGroup = within(modal).getByTestId("shortcuts-scope-filter");

    expect(scopeGroup).toHaveAttribute("role", "group");
    expect(scopeGroup).toHaveAttribute("aria-label", "Filter shortcuts by scope");
    expect(scopeGroup).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    // Scope filter group follows the search input in DOM order
    expect(
      Boolean(
        searchInput.compareDocumentPosition(scopeGroup) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    const allBtn = within(scopeGroup).getByTestId("shortcuts-scope-all");
    const globalBtn = within(scopeGroup).getByTestId("shortcuts-scope-global");
    const blitzBtn = within(scopeGroup).getByTestId("shortcuts-scope-blitz");
    const deskBtn = within(scopeGroup).getByTestId("shortcuts-scope-desk");

    expect(allBtn).toHaveTextContent("All");
    expect(globalBtn).toHaveTextContent("Global & List");
    expect(blitzBtn).toHaveTextContent("30s Blitz");
    expect(deskBtn).toHaveTextContent("Desk & Notes");

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");

    for (const inactiveBtn of [globalBtn, blitzBtn, deskBtn]) {
      expect(inactiveBtn).toHaveAttribute("aria-pressed", "false");
      expect(inactiveBtn.className).toContain("border-[var(--al-outline)]");
      expect(inactiveBtn.className).toContain("bg-slate-50");
      expect(inactiveBtn.className).toContain("text-slate-700");
      expect(inactiveBtn.className).toContain("dark:bg-[#1e293b]");
      expect(inactiveBtn.className).toContain("dark:text-slate-200");
    }
  });

  it("filters cleanly across Global & List and 30s Blitz with brushed-gold active state and fires playDeskSound('tick') on change only", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const allBtn = within(modal).getByTestId("shortcuts-scope-all");
    const globalBtn = within(modal).getByTestId("shortcuts-scope-global");
    const blitzBtn = within(modal).getByTestId("shortcuts-scope-blitz");

    // 1. Switch to Global & List -> 5 shortcuts (⌘K, J/K, I, ?, Esc), Desk/Notes hidden
    soundSpy.mockClear();
    fireEvent.click(globalBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(globalBtn).toHaveAttribute("aria-pressed", "true");
    expect(globalBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      within(modal).queryByTestId("shortcuts-desk-notes-section"),
    ).not.toBeInTheDocument();

    const globalItems = within(modal).getAllByRole("listitem");
    expect(globalItems).toHaveLength(5);
    expect(modal).toHaveTextContent("Move Down / Up");
    expect(modal).toHaveTextContent("Keyboard Shortcuts Cheat-Sheet");
    expect(modal).not.toHaveTextContent("Pin / Unpin Stock Inside 30s Blitz");

    // Clicking already-active pill does not spuriously replay tick audio
    soundSpy.mockClear();
    fireEvent.click(globalBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // 2. Switch to 30s Blitz -> 5 shortcuts (R, U, P, B, ←/→), Desk/Notes hidden
    fireEvent.click(blitzBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(blitzBtn).toHaveAttribute("aria-pressed", "true");
    expect(blitzBtn.className).toContain("border-[var(--al-gold)]");
    expect(globalBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      within(modal).queryByTestId("shortcuts-desk-notes-section"),
    ).not.toBeInTheDocument();

    const blitzItems = within(modal).getAllByRole("listitem");
    expect(blitzItems).toHaveLength(5);
    expect(modal).toHaveTextContent("Mark Reviewed (HKT Sync) & Advance");
    expect(modal).toHaveTextContent("Jump to Next Unreviewed Stock");
    expect(modal).toHaveTextContent("Pin / Unpin Stock Inside 30s Blitz");
    expect(modal).toHaveTextContent("Open Anti-FOMO Buy Check Inside 30s Blitz");
    expect(modal).toHaveTextContent("Step Previous / Next Covered Stock");
    expect(modal).not.toHaveTextContent("Move Down / Up");
  });

  it("filters cleanly to Desk & Notes and restores all 13 shortcuts when switching back to All", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const allBtn = within(modal).getByTestId("shortcuts-scope-all");
    const deskBtn = within(modal).getByTestId("shortcuts-scope-desk");

    soundSpy.mockClear();
    fireEvent.click(deskBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(deskBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");

    // Workspace list hidden; Desk & Notes section renders all 3 cards cleanly without top border
    expect(
      within(modal).queryByRole("list", {
        name: /available keyboard shortcuts/i,
      }),
    ).not.toBeInTheDocument();
    const deskSection = within(modal).getByTestId("shortcuts-desk-notes-section");
    expect(deskSection.className).not.toContain("border-t");
    expect(within(deskSection).getAllByRole("listitem")).toHaveLength(3);
    expect(deskSection).toHaveTextContent("Anti-FOMO Buy Reality Check");
    expect(deskSection).toHaveTextContent("Jump to Trade Discipline Planner");
    expect(deskSection).toHaveTextContent("Save Private Ticker Note");

    // Switching back to All restores all 13 shortcuts + tick audio
    soundSpy.mockClear();
    fireEvent.click(allBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(within(modal).getAllByRole("listitem")).toHaveLength(13);
  });

  it("composes scope filter pills cleanly with the live search input across overlapping shortcuts", () => {
    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const searchInput = within(modal).getByTestId("shortcuts-filter-input");

    // Blitz + "buy" -> isolates ONLY the 30s Drawer Buy Check shortcut
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-blitz"));
    fireEvent.change(searchInput, { target: { value: "buy" } });

    let items = within(modal).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Open Anti-FOMO Buy Check Inside 30s Blitz");
    expect(
      within(modal).queryByTestId("shortcuts-desk-notes-section"),
    ).not.toBeInTheDocument();

    // Desk & Notes + "buy" -> isolates ONLY the /tickers Desk Buy Check shortcut
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-desk"));
    items = within(modal).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Anti-FOMO Buy Reality Check");
    expect(items[0]).toHaveTextContent("/tickers Desk");

    // All + "buy" -> shows both Buy Check shortcuts together
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-all"));
    expect(within(modal).getAllByRole("listitem")).toHaveLength(2);
  });

  it("clears BOTH search query and scope filter when clicking empty-state Reset filter", () => {
    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const searchInput = within(modal).getByTestId("shortcuts-filter-input");

    // Scope Blitz + query "/tickers" -> 0 matches -> empty state
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-blitz"));
    fireEvent.change(searchInput, { target: { value: "/tickers" } });

    expect(within(modal).queryAllByRole("listitem")).toHaveLength(0);
    const emptyState = within(modal).getByTestId("shortcuts-filter-empty");
    expect(emptyState).toHaveTextContent(
      /No shortcuts match [“"]\/tickers[”"] in 30s Blitz\./i,
    );

    // Clicking empty-state reset clears BOTH query and scope back to All and focuses input
    fireEvent.click(within(emptyState).getByTestId("shortcuts-filter-reset"));

    expect(searchInput).toHaveValue("");
    expect(document.activeElement).toBe(searchInput);
    expect(within(modal).getByTestId("shortcuts-scope-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(modal).getByTestId("shortcuts-scope-blitz")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(within(modal).getAllByRole("listitem")).toHaveLength(13);
  });

  it("resets scopeFilter cleanly back to All when closing via backdrop, close button, or Escape and reopening", () => {
    render(<KeyboardShortcutsModal />);

    // 1. Close via backdrop click
    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    fireEvent.click(screen.getByTestId("shortcuts-scope-blitz"));
    expect(screen.getByTestId("shortcuts-scope-blitz")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByTestId("keyboard-shortcuts-backdrop"));
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    expect(screen.getByTestId("shortcuts-scope-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      within(screen.getByTestId("keyboard-shortcuts-modal")).getAllByRole(
        "listitem",
      ),
    ).toHaveLength(13);

    // 2. Close via header close button
    fireEvent.click(screen.getByTestId("shortcuts-scope-desk"));
    fireEvent.click(
      within(screen.getByTestId("keyboard-shortcuts-modal")).getByRole("button", {
        name: "Close keyboard shortcuts",
      }),
    );
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    expect(screen.getByTestId("shortcuts-scope-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // 3. Close via Escape when only a scope pill is active
    fireEvent.click(screen.getByTestId("shortcuts-scope-global"));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    expect(screen.getByTestId("shortcuts-scope-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      within(screen.getByTestId("keyboard-shortcuts-modal")).getAllByRole(
        "listitem",
      ),
    ).toHaveLength(13);
  });

  it("enforces zero .al-glass, zero backdrop-blur, clean bg-black/45 dark:bg-black/65 scrim, and zero duplicate checkmarks across backdrop and modal", () => {
    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const backdrop = screen.getByTestId("keyboard-shortcuts-backdrop");
    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const portalRoot = modal.parentElement;

    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");
    expect(backdrop.className).not.toContain("backdrop-blur");
    expect(backdrop.className).not.toContain("al-glass");

    expect(portalRoot).not.toBeNull();
    expect(portalRoot!.querySelector(".al-glass")).toBeNull();

    const allNodes = [
      portalRoot!,
      ...Array.from(portalRoot!.querySelectorAll("*")),
    ];
    for (const node of allNodes) {
      const cls = node.getAttribute("class") ?? "";
      expect(cls).not.toContain("backdrop-blur");
      expect(cls).not.toContain("al-glass");
    }

    for (const btn of within(modal).getAllByRole("button")) {
      expect(btn.textContent ?? "").not.toContain("✓");
    }
  });
});
