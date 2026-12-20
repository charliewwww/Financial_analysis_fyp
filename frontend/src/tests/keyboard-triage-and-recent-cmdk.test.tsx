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
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider, useMarket } from "@/lib/market-context";
import SignalsPage from "@/app/signals/page";
import { AppNav } from "@/components/AppNav";
import {
  KeyboardShortcuts,
  triggerKeyboardShortcutsModal,
} from "@/components/KeyboardShortcuts";
import {
  CommandPalette,
  RECENT_CMDK_STORAGE_KEY,
} from "@/components/CommandPalette";
import type { AgentSummary, SignalCard } from "@/types/api";

const mockPush = vi.fn();
const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/signals",
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
  fetchMarketQuotes: vi.fn(),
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
  mockPush.mockReset();
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchSignals.mockResolvedValue({
    items: [CARD_0, CARD_1, CARD_2],
    total: 3,
    page: 1,
    page_size: 12,
  });
});

afterEach(() => {
  cleanup();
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

    // Workspace & 60s Blitz commands include J, K, I, R, ←, →
    const commandsList = within(dialog).getByRole("list", {
      name: /available keyboard shortcuts/i,
    });
    expect(within(commandsList).getAllByRole("listitem")).toHaveLength(7);
    expect(within(commandsList).getByText("J")).toBeInTheDocument();
    expect(within(commandsList).getByText("K")).toBeInTheDocument();
    expect(within(commandsList).getByText("I")).toBeInTheDocument();
    expect(within(commandsList).getByText("R")).toBeInTheDocument();
    expect(within(commandsList).getByText("←")).toBeInTheDocument();
    expect(within(commandsList).getByText("→")).toBeInTheDocument();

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
