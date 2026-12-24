/**
 * Cycle 164 Track 164C (137th Vitest suite — 18 focused tests):
 * - Pure unit tests (7) for `filterWatchlistRowsToInBook`
 * - Component tests (11) for interactive 1-click `In Book` scope toggle on
 *   `WatchlistRiskGuard` (`[data-testid="risk-guard-in-book-pill"]`),
 *   scoped summary/heat/health/brief/note wiring, HKEX bidirectional matching,
 *   zero-effect auto-disengage, 100%-held disabled state, and UI craft guardrails.
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  WatchlistRiskGuard,
  clearGuardRegimeCache,
  filterWatchlistRowsToInBook,
  type WatchlistHeldPositionInput,
  type WatchlistRiskRow,
} from "@/components/WatchlistRiskGuard";
import * as deskAudio from "@/lib/desk-audio";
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

vi.mock("@/lib/api", () => ({
  fetchMarketRegime: vi.fn().mockRejectedValue(new Error("offline")),
}));

const US_ROWS: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
  { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 86 },
  { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 84 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 88 },
  { ticker: "JPM", sector: "Financials", signal: null, evidencePct: 78 },
];

const THREE_STOCK_ROWS: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
  { ticker: "JPM", sector: "Financials", signal: "NEUTRAL", evidencePct: 80 },
];

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearTickerNotes();
  clearGuardRegimeCache();
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearTickerNotes();
  clearGuardRegimeCache();
  vi.restoreAllMocks();
});

// ── Pure unit tests: filterWatchlistRowsToInBook (7 tests) ──────────────────

describe("filterWatchlistRowsToInBook (pure helper)", () => {
  it("matches exact US & HKEX tickers case-insensitively and trims surrounding whitespace", () => {
    const rows: WatchlistRiskRow[] = [
      { ticker: "nvda", sector: "Semis", signal: "BULLISH", evidencePct: 90 },
      { ticker: "  MSFT ", sector: "Cloud", signal: "NEUTRAL", evidencePct: 80 },
      { ticker: "LLY", sector: "Health", signal: "BEARISH", evidencePct: 85 },
      { ticker: "1299.HK", sector: "HK Financials", signal: "BULLISH", evidencePct: 82 },
    ];
    const holdings: WatchlistHeldPositionInput[] = [
      { ticker: " NVDA ", shares: 15 },
      { ticker: "1299.hk", shares: 1000 },
    ];

    const matched = filterWatchlistRowsToInBook(rows, holdings);
    expect(matched.map((r) => r.ticker)).toEqual(["nvda", "1299.HK"]);
  });

  it("normalizes HKEX tickers bidirectionally (700.HK <-> 0700.HK and 5.HK <-> 0005.HK)", () => {
    const unpaddedRows: WatchlistRiskRow[] = [
      { ticker: "700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 88 },
      { ticker: "9988.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 82 },
      { ticker: "5.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 78 },
    ];
    const paddedHoldings: WatchlistHeldPositionInput[] = [
      { ticker: "0700.HK", shares: 200 },
      { ticker: "0005.HK", shares: 400 },
    ];
    expect(
      filterWatchlistRowsToInBook(unpaddedRows, paddedHoldings).map((r) => r.ticker),
    ).toEqual(["700.HK", "5.HK"]);

    const paddedRows: WatchlistRiskRow[] = [
      { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 88 },
      { ticker: "1299.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 76 },
      { ticker: "0005.HK", sector: "HK Financials", signal: "BULLISH", evidencePct: 80 },
    ];
    const unpaddedHoldings: WatchlistHeldPositionInput[] = [
      { ticker: "700.hk", shares: 100 },
      { ticker: "00005.HK", shares: 400 },
    ];
    expect(
      filterWatchlistRowsToInBook(paddedRows, unpaddedHoldings).map((r) => r.ticker),
    ).toEqual(["0700.HK", "0005.HK"]);
  });

  it("ignores holdings with shares <= 0, NaN, or non-finite values while keeping positive fractional shares", () => {
    const holdings: WatchlistHeldPositionInput[] = [
      { ticker: "NVDA", shares: 0 },
      { ticker: "AMD", shares: -10 },
      { ticker: "AVGO", shares: Number.NaN },
      { ticker: "LLY", shares: Number.POSITIVE_INFINITY },
      { ticker: "JPM", shares: 0.25 },
    ];

    const matched = filterWatchlistRowsToInBook(US_ROWS, holdings);
    expect(matched.map((r) => r.ticker)).toEqual(["JPM"]);
  });

  it("strictly preserves original watchlist row order regardless of holdings order", () => {
    const holdingsInReverse: WatchlistHeldPositionInput[] = [
      { ticker: "JPM", shares: 12 },
      { ticker: "LLY", shares: 4 },
      { ticker: "NVDA", shares: 15 },
    ];

    const matched = filterWatchlistRowsToInBook(US_ROWS, holdingsInReverse);
    expect(matched.map((r) => r.ticker)).toEqual(["NVDA", "LLY", "JPM"]);
  });

  it("handles empty rows, empty holdings, and blank tickers gracefully", () => {
    expect(filterWatchlistRowsToInBook([], [{ ticker: "NVDA", shares: 10 }])).toEqual([]);
    expect(filterWatchlistRowsToInBook(US_ROWS, [])).toEqual([]);
    expect(filterWatchlistRowsToInBook([], [])).toEqual([]);

    const blankRows: WatchlistRiskRow[] = [
      { ticker: "   ", sector: "Tech", signal: "BULLISH", evidencePct: 80 },
      { ticker: "NVDA", sector: "Semis", signal: "BULLISH", evidencePct: 90 },
    ];
    expect(
      filterWatchlistRowsToInBook(blankRows, [
        { ticker: "   ", shares: 50 },
        { ticker: "", shares: 10 },
      ]),
    ).toEqual([]);
  });

  it("returns an empty array when there is zero ticker overlap", () => {
    const holdings: WatchlistHeldPositionInput[] = [
      { ticker: "0700.HK", shares: 200 },
      { ticker: "AAPL", shares: 25 },
    ];
    expect(filterWatchlistRowsToInBook(US_ROWS, holdings)).toEqual([]);
  });

  it("never mutates deeply frozen inputs and always returns a fresh array instance", () => {
    const frozenRows = Object.freeze(
      THREE_STOCK_ROWS.map((row) => Object.freeze({ ...row })),
    );
    const frozenHoldings = Object.freeze(
      THREE_STOCK_ROWS.map((row) =>
        Object.freeze({ ticker: row.ticker, shares: 10 }),
      ),
    );

    const result = filterWatchlistRowsToInBook(frozenRows, frozenHoldings);
    expect(result).toHaveLength(3);
    expect(result).not.toBe(frozenRows);
    expect(result.map((r) => r.ticker)).toEqual(["NVDA", "LLY", "JPM"]);
  });
});

// ── Component tests: Interactive 1-Click In Book Scope Toggle (11 tests) ────

describe("WatchlistRiskGuard — Interactive 1-Click In Book Scope Toggle", () => {
  it("preserves exact default inactive button text, tooltip, Briefcase SVG, and all 5 brushed-gold classes", () => {
    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={US_ROWS} scopeLabel="US Universe" />);

    const pill = screen.getByTestId("risk-guard-in-book-pill");
    expect(pill.tagName).toBe("BUTTON");
    expect(pill).toHaveAttribute("type", "button");
    expect(pill).not.toBeDisabled();
    expect(pill).toHaveAttribute("aria-pressed", "false");
    expect(pill).toHaveAttribute("data-active", "false");
    expect(pill).toHaveAttribute("data-scoped", "all");
    expect(pill).toHaveTextContent("In Book 2/5");
    expect(pill).toHaveAttribute(
      "title",
      "Already held in Personal Portfolio: NVDA, LLY",
    );
    expect(pill.querySelector("svg")).not.toBeNull();
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
    expect(pill.className).toContain("text-[#7c5a00]");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:text-[#f5d57a]");
    expect(pill.className).toContain("cursor-pointer");
    expect(pill.className).not.toContain("ring-1");
    expect(
      screen.queryByTestId("risk-guard-in-book-clear"),
    ).not.toBeInTheDocument();
  });

  it("scopes summary, Top Sector Weight, Directional Crowding, Overnight Heat Budget, Health score, and header scope caption on click + fires tick sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "JPM",
      shares: 12,
      avgCost: 230,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={US_ROWS} scopeLabel="US Universe" />);

    // Baseline (full 5-name US Universe)
    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 5 names (US Universe)",
    );
    expect(screen.getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Concentrated · 60% AI & Semiconductors",
    );
    expect(screen.getByTestId("risk-tile-sector")).toHaveTextContent(
      "60%in AI & Semiconductors",
    );
    expect(screen.getByTestId("risk-tile-crowding")).toHaveTextContent(
      "75% Bullish·25% Bearish",
    );
    expect(screen.getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "4 × 1% = 4% total risk",
    );
    expect(screen.getByTestId("risk-guard-score-pill")).toHaveTextContent(
      "Health 70/100 · Grade B",
    );

    // 1-click toggle into In-Book scope (LLY + JPM)
    const pill = screen.getByTestId("risk-guard-in-book-pill");
    fireEvent.click(pill);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(pill).toHaveAttribute("aria-pressed", "true");
    expect(pill).toHaveAttribute("data-active", "true");
    expect(pill).toHaveAttribute("data-scoped", "in-book");
    expect(pill).toHaveTextContent("In Book 2/5");
    expect(pill.className).toContain("ring-1");
    expect(pill.className).toContain("ring-[var(--al-gold)]/70");
    expect(
      within(pill).getByTestId("risk-guard-in-book-clear"),
    ).toHaveTextContent("×");

    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 2 names (US Universe · In Book)",
    );
    expect(screen.getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Balanced Spread · 2 sectors",
    );
    expect(screen.getByTestId("risk-tile-sector")).toHaveTextContent(
      "50%in Financials",
    );
    expect(screen.getByTestId("risk-tile-crowding")).toHaveTextContent(
      "0% Bullish·100% Bearish",
    );
    expect(screen.getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "1 × 1% = 1% total risk",
    );
    expect(screen.getByTestId("risk-guard-score-pill")).toHaveTextContent(
      "Health 100/100 · Grade A",
    );
  });

  it("restores full watchlist diagnostics cleanly when clicked a second time and fires tick sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "JPM",
      shares: 12,
      avgCost: 230,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={US_ROWS} scopeLabel="US Universe" />);

    const pill = screen.getByTestId("risk-guard-in-book-pill");
    fireEvent.click(pill);
    expect(pill).toHaveAttribute("data-scoped", "in-book");

    soundSpy.mockClear();
    fireEvent.click(pill);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pill).toHaveAttribute("aria-pressed", "false");
    expect(pill).toHaveAttribute("data-active", "false");
    expect(pill).toHaveAttribute("data-scoped", "all");
    expect(pill).toHaveAttribute(
      "title",
      "Already held in Personal Portfolio: LLY, JPM",
    );
    expect(
      screen.queryByTestId("risk-guard-in-book-clear"),
    ).not.toBeInTheDocument();

    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 5 names (US Universe)",
    );
    expect(screen.getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Concentrated · 60% AI & Semiconductors",
    );
    expect(screen.getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "4 × 1% = 4% total risk",
    );
    expect(screen.getByTestId("risk-guard-score-pill")).toHaveTextContent(
      "Health 70/100 · Grade B",
    );
  });

  it("uses 'In Book Only' caption when scopeLabel is omitted and keeps single-stock (1/N) In-Book scope mounted", () => {
    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 5,
      avgCost: 750,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={US_ROWS} />);

    expect(
      screen.queryByTestId("risk-guard-scope-caption"),
    ).not.toBeInTheDocument();

    const pill = screen.getByTestId("risk-guard-in-book-pill");
    expect(pill).toHaveTextContent("In Book 1/5");

    fireEvent.click(pill);

    expect(screen.getByTestId("watchlist-risk-guard")).toBeInTheDocument();
    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 1 name (In Book Only)",
    );
    expect(screen.getByTestId("risk-tile-sector")).toHaveTextContent(
      "100%in Healthcare",
    );
    expect(screen.getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "1 × 1% = 1% total risk",
    );

    // Toggle back removes caption again
    fireEvent.click(pill);
    expect(
      screen.queryByTestId("risk-guard-scope-caption"),
    ).not.toBeInTheDocument();
  });

  it("scopes cleanly with bidirectional HKEX matching (700.HK <-> 0700.HK and 5.HK <-> 0005.HK)", () => {
    // Direction 1: unpadded watchlist rows vs padded holdings
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "0005.HK",
      shares: 400,
      avgCost: 66,
      currency: "HKD",
    });

    const hkUnpaddedRows: WatchlistRiskRow[] = [
      { ticker: "700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
      { ticker: "9988.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 84 },
      { ticker: "1299.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 78 },
      { ticker: "5.HK", sector: "HK Financials", signal: "BEARISH", evidencePct: 82 },
    ];

    const { unmount } = render(
      <WatchlistRiskGuard rows={hkUnpaddedRows} scopeLabel="HKEX" />,
    );

    const pillDir1 = screen.getByTestId("risk-guard-in-book-pill");
    expect(pillDir1).toHaveTextContent("In Book 2/4");
    fireEvent.click(pillDir1);

    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 2 names (HKEX · In Book)",
    );
    expect(screen.getByTestId("risk-tile-crowding")).toHaveTextContent(
      "50% Bullish·50% Bearish",
    );
    expect(screen.getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "2 × 1% = 2% total risk",
    );

    // Direction 2: padded watchlist rows vs unpadded holding
    unmount();
    clearPortfolioState();
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 100,
      avgCost: 360,
      currency: "HKD",
    });

    const hkPaddedRows: WatchlistRiskRow[] = [
      { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
      { ticker: "9988.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 82 },
      { ticker: "1299.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 76 },
    ];

    render(<WatchlistRiskGuard rows={hkPaddedRows} scopeLabel="HKEX" />);
    const pillDir2 = screen.getByTestId("risk-guard-in-book-pill");
    expect(pillDir2).toHaveTextContent("In Book 1/3");
    fireEvent.click(pillDir2);

    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 1 name (HKEX · In Book)",
    );
    expect(screen.getByTestId("risk-tile-sector")).toHaveTextContent(
      "100%in HK Tech",
    );
    expect(screen.getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "1 × 1% = 1% total risk",
    );
  });

  it("auto-disengages cleanly with zero console errors when Personal Portfolio clears while In-Book scope is active", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "JPM",
      shares: 12,
      avgCost: 230,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={US_ROWS} scopeLabel="US Universe" />);

    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 2 names (US Universe · In Book)",
    );

    act(() => {
      clearPortfolioState();
    });

    expect(
      screen.queryByTestId("risk-guard-in-book-pill"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 5 names (US Universe)",
    );
    expect(screen.getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "4 × 1% = 4% total risk",
    );
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("auto-disengages cleanly when remaining watchlist tickers are added to portfolio (reaches 100% held)", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={THREE_STOCK_ROWS} scopeLabel="Core 3" />);

    const pill = screen.getByTestId("risk-guard-in-book-pill");
    fireEvent.click(pill);
    expect(pill).toHaveAttribute("aria-pressed", "true");
    expect(pill).toHaveAttribute("data-scoped", "in-book");
    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 2 names (Core 3 · In Book)",
    );

    // Add the 3rd & final ticker -> 3/3 held -> auto-disengages without useEffect setState
    act(() => {
      upsertPortfolioHolding({
        ticker: "JPM",
        shares: 10,
        avgCost: 230,
        currency: "USD",
      });
    });

    expect(pill).toBeDisabled();
    expect(pill).toHaveTextContent("In Book 3/3");
    expect(pill).toHaveAttribute("aria-pressed", "false");
    expect(pill).toHaveAttribute("data-active", "false");
    expect(pill).toHaveAttribute("data-scoped", "all");
    expect(pill.className).toContain("cursor-default");
    expect(
      screen.queryByTestId("risk-guard-in-book-clear"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 3 names (Core 3)",
    );
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("renders a disabled non-no-op cursor-default pill when 100% of watchlist rows are already held (N/N)", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    for (const row of THREE_STOCK_ROWS) {
      upsertPortfolioHolding({
        ticker: row.ticker,
        shares: 10,
        avgCost: 100,
        currency: "USD",
      });
    }

    render(<WatchlistRiskGuard rows={THREE_STOCK_ROWS} scopeLabel="Core 3" />);

    const pill = screen.getByTestId("risk-guard-in-book-pill");
    expect(pill).toBeDisabled();
    expect(pill).toHaveTextContent("In Book 3/3");
    expect(pill).toHaveAttribute("aria-pressed", "false");
    expect(pill).toHaveAttribute("data-active", "false");
    expect(pill).toHaveAttribute("data-scoped", "all");
    expect(pill).toHaveAttribute(
      "title",
      "Already held in Personal Portfolio: NVDA, LLY, JPM",
    );
    expect(pill.className).toContain("cursor-default");
    expect(pill.className).not.toContain("cursor-pointer");

    fireEvent.click(pill);

    expect(soundSpy).not.toHaveBeenCalled();
    expect(pill).toHaveAttribute("aria-pressed", "false");
    expect(pill).toHaveAttribute("data-scoped", "all");
    expect(
      screen.queryByTestId("risk-guard-in-book-clear"),
    ).not.toBeInTheDocument();
  });

  it("wires scoped In-Book metrics and scope label into Copy Risk Brief Markdown and reverts when untoggled", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "JPM",
      shares: 12,
      avgCost: 230,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={US_ROWS} scopeLabel="US Universe" />);

    // Activate In-Book scope
    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));

    const copyBtn = screen.getByTestId("risk-guard-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const scopedBrief = copySpy.mock.calls[0]?.[0] ?? "";
    expect(scopedBrief).toContain(
      "# Watchlist Portfolio Guard Brief (US Universe · In Book)",
    );
    expect(scopedBrief).toContain(
      "- **Health Score:** 100/100 · Grade A (Well Balanced)",
    );
    expect(scopedBrief).toContain("Top Sector: Financials 50% (1/2)");
    expect(scopedBrief).toContain(
      "- **Portfolio Overlap:** 2/2 already held (LLY, JPM)",
    );
    expect(scopedBrief).toContain(
      "- **Overnight Heat Budget:** 1 × 1% = 1% vs 5% Sleep-Well ceiling",
    );

    // Untoggle back to full watchlist
    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(2);
    const fullBrief = copySpy.mock.calls[1]?.[0] ?? "";
    expect(fullBrief).toContain(
      "# Watchlist Portfolio Guard Brief (US Universe)",
    );
    expect(fullBrief).not.toContain("· In Book");
    expect(fullBrief).toContain(
      "- **Portfolio Overlap:** 2/5 already held (LLY, JPM)",
    );
    expect(fullBrief).toContain(
      "- **Overnight Heat Budget:** 4 × 1% = 4% vs 5% Sleep-Well ceiling",
    );
  });

  it("wires scoped In-Book metrics, scope label, and primary held ticker into Save Note while remaining 100% privacy-safe", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "JPM",
      shares: 12,
      avgCost: 230,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={US_ROWS} scopeLabel="US Universe" />);

    const saveBtn = screen.getByTestId("risk-guard-save-note-btn");
    // Unscoped primary compare ticker is NVDA (unheld)
    expect(saveBtn).toHaveAttribute("data-target-ticker", "NVDA");

    // Toggle In-Book scope -> primary held ticker becomes LLY (88% evidence > JPM 78%)
    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    expect(saveBtn).toHaveAttribute("data-target-ticker", "LLY");

    fireEvent.click(saveBtn);

    const savedNote = getTickerNote("LLY");
    expect(savedNote).not.toBeNull();
    expect(savedNote!.ticker).toBe("LLY");
    expect(savedNote!.note).toContain("Guard Health 100/100 (A)");
    expect(savedNote!.note).toContain("US Universe · In Book");
    expect(savedNote!.note).toContain("Top sector Financials 50%");
    expect(savedNote!.note).toContain("Heat 1.0%/5%");
    expect(savedNote!.note).toContain("Avg Evid 83%");
    expect(savedNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(savedNote!.note).not.toContain("$");
    expect(savedNote!.note).not.toMatch(/HK\$/i);
    expect(getTickerNote("NVDA")).toBeNull();
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero nested a/button, and mobile-safe min-w-0 max-w-full layout in both inactive and active states", () => {
    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "JPM",
      shares: 12,
      avgCost: 230,
      currency: "USD",
    });

    const { container } = render(
      <WatchlistRiskGuard rows={US_ROWS} scopeLabel="US Universe" />,
    );

    const assertCraftGuardrails = () => {
      expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
      expect(container.innerHTML).not.toMatch(/\bal-glass\b/);
      expect(container.innerHTML).not.toMatch(/\bbackdrop-blur\b/);
      expect(
        container.querySelectorAll("a a, a button, button a, button button"),
      ).toHaveLength(0);

      const guard = screen.getByTestId("watchlist-risk-guard");
      expect(guard).toHaveClass("min-w-0", "max-w-full");

      const pill = screen.getByTestId("risk-guard-in-book-pill");
      expect(pill).toHaveClass("shrink-0", "whitespace-nowrap", "max-w-full");
      expect(pill.parentElement).toHaveClass(
        "min-w-0",
        "max-w-full",
        "flex-wrap",
      );
    };

    assertCraftGuardrails();
    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    assertCraftGuardrails();
  });
});
