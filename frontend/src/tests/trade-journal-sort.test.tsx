/**
 * Unit & integration tests for Cycle 157 Track 157B:
 * TradeJournalPanel R-Multiple & Risk Sort Pills (116th Vitest Suite)
 *
 * Covers:
 * - Pure `sortTradeJournalEntries` helper across "newest", "best_r", "worst_r", and "risk_pct",
 *   null/NaN/Infinity R-multiple sink-to-bottom behavior, deterministic tie-breaking, and non-mutation.
 * - `TradeJournalPanel` sort pill strip (`journal-sort-bar`):
 *   visibility gating (< 2 vs >= 2 entries), default `Newest` brushed-gold active styling,
 *   live & closed R-multiple sorting across desktop rows, mobile cards, and `Copy Brief (.md)`,
 *   opt-in `playDeskSound("tick")` (silent on re-clicking already-active pill),
 *   composition with outcome/currency/search filters and `Hide $` privacy mask,
 *   `print:hidden`, mobile-safe wrapping, and ZERO `.al-glass` / ZERO `backdrop-blur`.
 */

import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearTradeJournalFxCache,
  sortTradeJournalEntries,
  TradeJournalPanel,
  type JournalSortMode,
} from "@/components/TradeJournalPanel";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMe: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
  updateMe: vi.fn(),
}));

function makeEntry(
  overrides: Partial<TradeJournalEntry> & { id: string; ticker: string },
): TradeJournalEntry {
  return {
    createdAt: "2026-12-20T08:00:00Z",
    currencyPrefix: overrides.ticker.endsWith(".HK") ? "HK$" : "$",
    direction: "LONG",
    stance: "BULLISH",
    entryPrice: 100,
    stopPrice: 95,
    targetPrice: 115,
    plannedRr: 3,
    shares: 50,
    lots: null,
    lotSize: null,
    notional: 5000,
    riskAmount: 250,
    riskPct: 1,
    note: "Clean technical breakout",
    lesson: null,
    status: "planned",
    ...overrides,
  };
}

function getDesktopRowIds(): string[] {
  const table = screen.getByTestId("journal-desktop-table");
  return Array.from(table.querySelectorAll<HTMLElement>("tr[data-testid^='journal-row-']")).map(
    (row) => (row.getAttribute("data-testid") ?? "").replace("journal-row-", ""),
  );
}

function getMobileCardIds(): string[] {
  const cards = screen.getByTestId("journal-mobile-cards");
  return Array.from(
    cards.querySelectorAll<HTMLElement>("article[data-testid^='journal-mobile-card-']"),
  ).map((card) =>
    (card.getAttribute("data-testid") ?? "").replace("journal-mobile-card-", ""),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearTradeJournalFxCache();
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766200000,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearTradeJournalFxCache();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure unit tests: sortTradeJournalEntries ──────────────────────────────

describe("sortTradeJournalEntries (pure helper)", () => {
  it('preserves original newest-first order in "newest" mode and returns a fresh non-mutated copy', () => {
    const entries = Object.freeze([
      makeEntry({ id: "newest-1", ticker: "NVDA", riskPct: 0.5 }),
      makeEntry({ id: "mid-2", ticker: "AAPL", riskPct: 2.2 }),
      makeEntry({ id: "oldest-3", ticker: "MSFT", riskPct: 1.1 }),
    ]);

    const resolver = vi.fn(() => 2.0);
    const result = sortTradeJournalEntries(entries, "newest", resolver);

    expect(result).not.toBe(entries);
    expect(result.map((e) => e.id)).toEqual(["newest-1", "mid-2", "oldest-3"]);
    expect(entries.map((e) => e.id)).toEqual(["newest-1", "mid-2", "oldest-3"]);
    expect(resolver).not.toHaveBeenCalled();
  });

  it('sorts descending by finite R-multiple in "best_r" mode without mutating frozen input', () => {
    const entries = Object.freeze([
      makeEntry({ id: "e-neg", ticker: "TSLA" }),
      makeEntry({ id: "e-zero", ticker: "META" }),
      makeEntry({ id: "e-top", ticker: "NVDA" }),
      makeEntry({ id: "e-deep", ticker: "AMD" }),
      makeEntry({ id: "e-mid", ticker: "AAPL" }),
    ]);
    const rMap: Record<string, number | null> = {
      "e-neg": -1.0,
      "e-zero": 0,
      "e-top": 3.25,
      "e-deep": -1.8,
      "e-mid": 1.5,
    };

    const result = sortTradeJournalEntries(
      entries,
      "best_r",
      (entry) => rMap[entry.id] ?? null,
    );

    expect(result).not.toBe(entries);
    expect(result.map((e) => e.id)).toEqual([
      "e-top",
      "e-mid",
      "e-zero",
      "e-neg",
      "e-deep",
    ]);
    expect(entries.map((e) => e.id)).toEqual([
      "e-neg",
      "e-zero",
      "e-top",
      "e-deep",
      "e-mid",
    ]);
  });

  it('sorts ascending by finite R-multiple in "worst_r" mode (worst -R drawdowns first)', () => {
    const entries = [
      makeEntry({ id: "w-win", ticker: "NVDA" }),
      makeEntry({ id: "w-stop", ticker: "TSLA" }),
      makeEntry({ id: "w-breach", ticker: "AMD" }),
      makeEntry({ id: "w-flat", ticker: "META" }),
      makeEntry({ id: "w-small", ticker: "AAPL" }),
    ];
    const rMap: Record<string, number | null> = {
      "w-win": 3.0,
      "w-stop": -1.0,
      "w-breach": -2.15,
      "w-flat": 0,
      "w-small": 1.2,
    };

    const result = sortTradeJournalEntries(
      entries,
      "worst_r",
      (entry) => rMap[entry.id] ?? null,
    );

    expect(result.map((e) => e.id)).toEqual([
      "w-breach",
      "w-stop",
      "w-flat",
      "w-small",
      "w-win",
    ]);
  });

  it('sorts descending by finite riskPct in "risk_pct" mode and sinks non-finite riskPct to the bottom', () => {
    const entries = [
      makeEntry({ id: "r-low", ticker: "MSFT", riskPct: 0.5 }),
      makeEntry({ id: "r-nan", ticker: "INTC", riskPct: Number.NaN }),
      makeEntry({ id: "r-over", ticker: "TSLA", riskPct: 3.0 }),
      makeEntry({ id: "r-inf", ticker: "ORCL", riskPct: Number.POSITIVE_INFINITY }),
      makeEntry({ id: "r-cap", ticker: "NVDA", riskPct: 1.5 }),
      makeEntry({ id: "r-high", ticker: "AMD", riskPct: 2.25 }),
    ];

    const result = sortTradeJournalEntries(entries, "risk_pct", () => null);

    expect(result.map((e) => e.id)).toEqual([
      "r-over",
      "r-high",
      "r-cap",
      "r-low",
      "r-nan",
      "r-inf",
    ]);
  });

  it('sinks null, NaN, Infinity, and -Infinity R-multiples to the bottom for both "best_r" and "worst_r"', () => {
    const entries = [
      makeEntry({ id: "n-null", ticker: "AAPL" }),
      makeEntry({ id: "n-stop", ticker: "TSLA" }),
      makeEntry({ id: "n-nan", ticker: "META" }),
      makeEntry({ id: "n-win", ticker: "NVDA" }),
      makeEntry({ id: "n-pos-inf", ticker: "AMD" }),
      makeEntry({ id: "n-neg-inf", ticker: "NFLX" }),
    ];
    const rMap: Record<string, number | null> = {
      "n-null": null,
      "n-stop": -1.0,
      "n-nan": Number.NaN,
      "n-win": 2.4,
      "n-pos-inf": Number.POSITIVE_INFINITY,
      "n-neg-inf": Number.NEGATIVE_INFINITY,
    };
    const resolver = (entry: TradeJournalEntry) => rMap[entry.id] ?? null;

    expect(
      sortTradeJournalEntries(entries, "best_r", resolver).map((e) => e.id),
    ).toEqual(["n-win", "n-stop", "n-null", "n-nan", "n-pos-inf", "n-neg-inf"]);

    expect(
      sortTradeJournalEntries(entries, "worst_r", resolver).map((e) => e.id),
    ).toEqual(["n-stop", "n-win", "n-null", "n-nan", "n-pos-inf", "n-neg-inf"]);
  });

  it("preserves original newest-first order on ties across best_r, worst_r, and risk_pct", () => {
    const entries = [
      makeEntry({ id: "tie-first-win", ticker: "NVDA", riskPct: 1.5 }),
      makeEntry({ id: "tie-first-stop", ticker: "TSLA", riskPct: 1.5 }),
      makeEntry({ id: "tie-second-win", ticker: "AAPL", riskPct: 2.0 }),
      makeEntry({ id: "tie-second-stop", ticker: "META", riskPct: 2.0 }),
      makeEntry({ id: "tie-first-null", ticker: "MSFT", riskPct: 1.5 }),
      makeEntry({ id: "tie-second-null", ticker: "GOOG", riskPct: 1.0 }),
    ];
    const rMap: Record<string, number | null> = {
      "tie-first-win": 2.0,
      "tie-first-stop": -1.0,
      "tie-second-win": 2.0,
      "tie-second-stop": -1.0,
      "tie-first-null": null,
      "tie-second-null": null,
    };
    const resolver = (entry: TradeJournalEntry) => rMap[entry.id] ?? null;

    expect(
      sortTradeJournalEntries(entries, "best_r", resolver).map((e) => e.id),
    ).toEqual([
      "tie-first-win",
      "tie-second-win",
      "tie-first-stop",
      "tie-second-stop",
      "tie-first-null",
      "tie-second-null",
    ]);

    expect(
      sortTradeJournalEntries(entries, "worst_r", resolver).map((e) => e.id),
    ).toEqual([
      "tie-first-stop",
      "tie-second-stop",
      "tie-first-win",
      "tie-second-win",
      "tie-first-null",
      "tie-second-null",
    ]);

    expect(
      sortTradeJournalEntries(entries, "risk_pct", resolver).map((e) => e.id),
    ).toEqual([
      "tie-second-win",
      "tie-second-stop",
      "tie-first-win",
      "tie-first-stop",
      "tie-first-null",
      "tie-second-null",
    ]);
  });

  it("handles empty and single-entry arrays across all 4 sort modes without mutating input", () => {
    const empty: readonly TradeJournalEntry[] = [];
    const single: readonly TradeJournalEntry[] = [
      makeEntry({ id: "solo", ticker: "NVDA", riskPct: 1.2 }),
    ];
    const modes: readonly JournalSortMode[] = [
      "newest",
      "best_r",
      "worst_r",
      "risk_pct",
    ];

    for (const mode of modes) {
      const emptyOut = sortTradeJournalEntries(empty, mode, () => 1.5);
      expect(emptyOut).toEqual([]);
      expect(emptyOut).not.toBe(empty);

      const singleOut = sortTradeJournalEntries(single, mode, () => 1.5);
      expect(singleOut.map((e) => e.id)).toEqual(["solo"]);
      expect(singleOut).not.toBe(single);
    }
  });
});

// ── 2. Component tests: TradeJournalPanel sort pill strip ────────────────────

describe("TradeJournalPanel R-Multiple & Risk Sort Pills", () => {
  it("hides journal-sort-bar when fewer than 2 entries exist and reveals it once a 2nd entry is added", () => {
    // 0 entries -> hidden
    render(<TradeJournalPanel />);
    expect(screen.queryByTestId("journal-sort-bar")).not.toBeInTheDocument();

    // 1 entry -> still hidden
    act(() => {
      addTradeJournalEntry(
        makeEntry({
          id: "solo-1",
          ticker: "NVDA",
          status: "hit_target",
          plannedRr: 2.5,
        }),
      );
    });
    expect(screen.queryByTestId("journal-sort-bar")).not.toBeInTheDocument();

    // 2nd entry -> visible!
    act(() => {
      addTradeJournalEntry(
        makeEntry({
          id: "pair-2",
          ticker: "AAPL",
          status: "stopped",
          plannedRr: 2.0,
        }),
      );
    });
    expect(screen.getByTestId("journal-sort-bar")).toBeInTheDocument();
  });

  it('renders Sort label + 4 pills and defaults to "Newest" active with high-contrast Light/Dark brushed-gold tokens', () => {
    addTradeJournalEntry(
      makeEntry({ id: "def-1", ticker: "NVDA", status: "hit_target" }),
    );
    addTradeJournalEntry(
      makeEntry({ id: "def-2", ticker: "AAPL", status: "stopped" }),
    );

    render(<TradeJournalPanel />);

    const sortBar = screen.getByTestId("journal-sort-bar");
    expect(within(sortBar).getByText("Sort")).toBeInTheDocument();

    const newestBtn = within(sortBar).getByTestId("journal-sort-newest");
    const bestRBtn = within(sortBar).getByTestId("journal-sort-best_r");
    const worstRBtn = within(sortBar).getByTestId("journal-sort-worst_r");
    const riskPctBtn = within(sortBar).getByTestId("journal-sort-risk_pct");

    expect(newestBtn).toHaveTextContent("Newest");
    expect(bestRBtn).toHaveTextContent("Best +R");
    expect(worstRBtn).toHaveTextContent("Worst -R");
    expect(riskPctBtn).toHaveTextContent("Risk %");

    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(bestRBtn).toHaveAttribute("aria-pressed", "false");
    expect(worstRBtn).toHaveAttribute("aria-pressed", "false");
    expect(riskPctBtn).toHaveAttribute("aria-pressed", "false");

    // Active pill brushed-gold Light & Dark tokens
    expect(newestBtn.className).toContain("border-[var(--al-gold)]");
    expect(newestBtn.className).toContain("bg-[#fef9eb]");
    expect(newestBtn.className).toContain("text-[#7c5a00]");
    expect(newestBtn.className).toContain("dark:bg-[#241d0c]");
    expect(newestBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive pills solid editorial tokens
    for (const btn of [bestRBtn, worstRBtn, riskPctBtn]) {
      expect(btn.className).toContain("border-[var(--al-outline)]");
      expect(btn.className).toContain("bg-white");
      expect(btn.className).toContain("text-[var(--al-on-surface-muted)]");
      expect(btn.className).toContain("hover:border-[var(--al-gold)]/50");
      expect(btn.className).toContain("dark:bg-[#161e2e]");
    }
  });

  it("reorders desktop rows and mobile cards by Best +R using both closed realized R and live open R, sinking planned entries to bottom", async () => {
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766200000,
      count: 1,
      rows: [
        {
          ticker: "AMD",
          sectors: ["Technology"],
          price: 112.5, // Entry 100, +12.5 * 40 = +500 / 250 risk = +2.0R live
          change_1d_pct: 2.5,
          change_1w_pct: 4.1,
          volume: 42_000_000,
          error: null,
        },
      ],
    });

    // Added oldest -> newest (store prepends newest first)
    addTradeJournalEntry(
      makeEntry({
        id: "best-win-3r",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 3.2,
        riskPct: 1.0,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "best-stop",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "TSLA",
        status: "stopped",
        plannedRr: 2.0,
        riskPct: 1.5,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "best-open-live",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "AMD",
        status: "open",
        entryPrice: 100,
        stopPrice: 93.75,
        targetPrice: 120,
        plannedRr: 3.2,
        shares: 40,
        notional: 4000,
        riskAmount: 250,
        riskPct: 1.25,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "best-planned",
        createdAt: "2026-12-21T08:00:00Z",
        ticker: "AAPL",
        status: "planned",
        plannedRr: 2.5,
        riskPct: 0.8,
      }),
    );

    render(<TradeJournalPanel />);

    // Wait for live open R-multiple hydration on AMD (+2.0R)
    await screen.findByTestId("journal-live-pnl-AMD");

    // Default "Newest" order (prepended order)
    expect(getDesktopRowIds()).toEqual([
      "best-planned",
      "best-open-live",
      "best-stop",
      "best-win-3r",
    ]);

    // Click Best +R -> NVDA (+3.2R), AMD (+2.0R live), TSLA (-1.0R), AAPL (planned -> null at bottom)
    fireEvent.click(screen.getByTestId("journal-sort-best_r"));
    expect(screen.getByTestId("journal-sort-best_r")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopRowIds()).toEqual([
      "best-win-3r",
      "best-open-live",
      "best-stop",
      "best-planned",
    ]);
    expect(getMobileCardIds()).toEqual([
      "best-win-3r",
      "best-open-live",
      "best-stop",
      "best-planned",
    ]);
  });

  it("reorders desktop rows and mobile cards by Worst -R with worst drawdowns first and null-R entries sunk to bottom", async () => {
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766200000,
      count: 1,
      rows: [
        {
          ticker: "META",
          sectors: ["Communication Services"],
          price: 90, // Entry 100, -10 * 50 = -500 / 250 risk = -2.0R live drawdown
          change_1d_pct: -4.2,
          change_1w_pct: -6.5,
          volume: 18_500_000,
          error: null,
        },
      ],
    });

    addTradeJournalEntry(
      makeEntry({
        id: "worst-win",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.8,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "worst-open-dd",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "META",
        status: "open",
        entryPrice: 100,
        stopPrice: 95,
        shares: 50,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1.0,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "worst-stop",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "TSLA",
        status: "stopped",
        plannedRr: 2.0,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "worst-skipped",
        createdAt: "2026-12-21T08:00:00Z",
        ticker: "MSFT",
        status: "skipped",
        plannedRr: 2.0,
      }),
    );

    render(<TradeJournalPanel />);
    await screen.findByTestId("journal-live-pnl-META");

    fireEvent.click(screen.getByTestId("journal-sort-worst_r"));
    expect(screen.getByTestId("journal-sort-worst_r")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Worst -R order: META (-2.0R live), TSLA (-1.0R), NVDA (+2.8R), MSFT (skipped -> null bottom)
    expect(getDesktopRowIds()).toEqual([
      "worst-open-dd",
      "worst-stop",
      "worst-win",
      "worst-skipped",
    ]);
    expect(getMobileCardIds()).toEqual([
      "worst-open-dd",
      "worst-stop",
      "worst-win",
      "worst-skipped",
    ]);
  });

  it("reorders rows by descending Risk % and clicking Newest restores original newest-first order", () => {
    addTradeJournalEntry(
      makeEntry({
        id: "rk-small",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "MSFT",
        riskPct: 0.5,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "rk-oversized",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "TSLA",
        riskPct: 2.75,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "rk-mid",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "NVDA",
        riskPct: 1.25,
      }),
    );

    render(<TradeJournalPanel />);

    // Newest order
    expect(getDesktopRowIds()).toEqual(["rk-mid", "rk-oversized", "rk-small"]);

    // Click Risk % -> descending riskPct (2.75%, 1.25%, 0.5%)
    fireEvent.click(screen.getByTestId("journal-sort-risk_pct"));
    expect(screen.getByTestId("journal-sort-risk_pct")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopRowIds()).toEqual(["rk-oversized", "rk-mid", "rk-small"]);
    expect(getMobileCardIds()).toEqual(["rk-oversized", "rk-mid", "rk-small"]);

    // Click Newest -> exact original newest-first order restored
    fireEvent.click(screen.getByTestId("journal-sort-newest"));
    expect(screen.getByTestId("journal-sort-newest")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopRowIds()).toEqual(["rk-mid", "rk-oversized", "rk-small"]);
  });

  it('fires playDeskSound("tick") when switching to an inactive sort pill and stays silent when re-clicking the active pill', () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    addTradeJournalEntry(
      makeEntry({ id: "snd-1", ticker: "NVDA", status: "hit_target", plannedRr: 2.5 }),
    );
    addTradeJournalEntry(
      makeEntry({ id: "snd-2", ticker: "AAPL", status: "stopped", plannedRr: 2.0 }),
    );

    render(<TradeJournalPanel />);
    soundSpy.mockClear();

    const newestBtn = screen.getByTestId("journal-sort-newest");
    const bestBtn = screen.getByTestId("journal-sort-best_r");
    const worstBtn = screen.getByTestId("journal-sort-worst_r");
    const riskBtn = screen.getByTestId("journal-sort-risk_pct");

    // Re-clicking default active Newest -> completely silent
    fireEvent.click(newestBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Best +R -> fires tick once
    fireEvent.click(bestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Re-clicking active Best +R -> silent
    fireEvent.click(bestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching to Worst -R -> fires tick
    fireEvent.click(worstBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Re-clicking active Worst -R -> silent
    fireEvent.click(worstBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);

    // Switching to Risk % -> fires tick
    fireEvent.click(riskBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
  });

  it("composes cleanly with outcome filters, currency scope, and search queries (and hides when currency scope drops below 2)", () => {
    addTradeJournalEntry(
      makeEntry({
        id: "cmp-usd-win-low",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "AAPL",
        currencyPrefix: "$",
        status: "hit_target",
        plannedRr: 1.5,
        riskPct: 1.0,
        note: "Breakout pullback setup",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "cmp-usd-win-high",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        status: "hit_target",
        plannedRr: 3.4,
        riskPct: 2.1,
        note: "Breakout earnings leader",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "cmp-usd-stop",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "TSLA",
        currencyPrefix: "$",
        status: "stopped",
        plannedRr: 2.0,
        riskPct: 2.6,
        note: "Breakout failed reversal",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "cmp-hkd-win",
        createdAt: "2026-12-21T08:00:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        status: "hit_target",
        plannedRr: 2.2,
        riskPct: 1.2,
        note: "HKEX support bounce",
      }),
    );

    render(<TradeJournalPanel />);

    // Sort by Best +R + Outcome Wins (+R) -> NVDA (+3.4R), 0700.HK (+2.2R), AAPL (+1.5R)
    fireEvent.click(screen.getByTestId("journal-sort-best_r"));
    fireEvent.click(screen.getByTestId("journal-outcome-wins"));
    expect(getDesktopRowIds()).toEqual([
      "cmp-usd-win-high",
      "cmp-hkd-win",
      "cmp-usd-win-low",
    ]);

    // Add search query "breakout" -> filters out 0700.HK while keeping Best +R order
    fireEvent.change(screen.getByTestId("journal-search-input"), {
      target: { value: "breakout" },
    });
    expect(getDesktopRowIds()).toEqual(["cmp-usd-win-high", "cmp-usd-win-low"]);

    // Switch back to All Outcomes + filter currency to USD ($) + sort by Risk %
    fireEvent.click(screen.getByTestId("journal-outcome-all"));
    fireEvent.click(screen.getByTestId("journal-currency-usd"));
    fireEvent.click(screen.getByTestId("journal-sort-risk_pct"));
    expect(getDesktopRowIds()).toEqual([
      "cmp-usd-stop",
      "cmp-usd-win-high",
      "cmp-usd-win-low",
    ]);

    // Switch currency to HKD (only 1 HKD entry) -> sort bar hides cleanly
    fireEvent.change(screen.getByTestId("journal-search-input"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    expect(screen.queryByTestId("journal-sort-bar")).not.toBeInTheDocument();

    // Switch back to All -> sort bar reappears cleanly
    fireEvent.click(screen.getByTestId("journal-currency-all"));
    expect(screen.getByTestId("journal-sort-bar")).toBeInTheDocument();
  });

  it("reflects the active sort order in Copy Brief (.md) export and stays fully compatible with the Hide $ privacy mask", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    addTradeJournalEntry(
      makeEntry({
        id: "exp-top",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 3.5,
        notional: 9000,
        riskAmount: 450,
        riskPct: 1.0,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "exp-stop",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "TSLA",
        status: "stopped",
        plannedRr: 2.0,
        notional: 6000,
        riskAmount: 300,
        riskPct: 2.0,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "exp-mid",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "AAPL",
        status: "hit_target",
        plannedRr: 1.8,
        notional: 5000,
        riskAmount: 250,
        riskPct: 0.9,
      }),
    );

    render(<TradeJournalPanel />);

    // Activate Best +R sort -> NVDA (+3.5R), AAPL (+1.8R), TSLA (-1.0R)
    fireEvent.click(screen.getByTestId("journal-sort-best_r"));
    expect(getDesktopRowIds()).toEqual(["exp-top", "exp-mid", "exp-stop"]);

    // Enable Hide $ privacy mask -> dollar amounts masked while sort order & R-multiples stay intact
    fireEvent.click(screen.getByTestId("journal-privacy-toggle-btn"));
    expect(getDesktopRowIds()).toEqual(["exp-top", "exp-mid", "exp-stop"]);
    expect(screen.getByTestId("journal-notional-exp-top")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("journal-risk-exp-top")).toHaveTextContent(
      "•••• · 1.0%",
    );
    expect(screen.getByTestId("journal-realized-r-exp-top")).toHaveTextContent(
      "+3.5R",
    );

    // Copy Brief (.md) -> exported table rows preserve Best +R order AND privacy masking
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-copy-brief-btn"));
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const markdown = String(writeTextMock.mock.calls[0]?.[0] ?? "");
    const entriesSection = markdown.split("## Trade Entries")[1] ?? "";
    const nvdaPos = entriesSection.indexOf("| NVDA |");
    const aaplPos = entriesSection.indexOf("| AAPL |");
    const tslaPos = entriesSection.indexOf("| TSLA |");

    expect(nvdaPos).toBeGreaterThan(-1);
    expect(aaplPos).toBeGreaterThan(nvdaPos);
    expect(tslaPos).toBeGreaterThan(aaplPos);
    expect(markdown).toContain("Privacy Mask Active");
    expect(markdown).not.toContain("$9,000");
  });

  it("enforces print:hidden, mobile-safe min-w-0/max-w-full/flex-wrap, zero .al-glass, and zero backdrop-blur across all sort states", () => {
    addTradeJournalEntry(
      makeEntry({
        id: "craft-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.5,
        riskPct: 1.0,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "craft-2",
        ticker: "TSLA",
        status: "stopped",
        plannedRr: 2.0,
        riskPct: 2.0,
      }),
    );

    const { container } = render(<TradeJournalPanel />);
    const sortBar = screen.getByTestId("journal-sort-bar");

    expect(sortBar.className).toContain("print:hidden");
    expect(sortBar.className).toContain("flex-wrap");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).not.toContain("al-glass");
    expect(sortBar.className).not.toContain("backdrop-blur");

    const sortModes: readonly JournalSortMode[] = [
      "newest",
      "best_r",
      "worst_r",
      "risk_pct",
    ];

    for (const mode of sortModes) {
      const btn = screen.getByTestId(`journal-sort-${mode}`);
      fireEvent.click(btn);
      expect(btn.className).toContain("print:hidden");
      expect(btn.className).toContain("whitespace-nowrap");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(container.innerHTML).not.toContain("backdrop-blur");
    }
  });
});
