/**
 * Track 188A (Cycle 188 — 202nd Vitest Suite):
 * Unit & component tests for Simulated Call Ledger Ticker Search (with HKEX
 * numeric shorthand), `Show all N` / `Show top 12` expansion toggle, and
 * privacy-safe `Copy Ledger` Markdown export in `PerformanceEquitySimulator`.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildSimulatedLedgerMarkdown,
  filterAndSortSimulatedLedgerRows,
  PerformanceEquitySimulator,
  type SimulatedCallLedgerRow,
  type SimulatedLedgerMarkdownInput,
} from "@/components/PerformanceEquitySimulator";
import type { PerformanceCall } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

function makeCall(overrides: Partial<PerformanceCall> = {}): PerformanceCall {
  return {
    id: 1,
    source: "analyst",
    ticker: "NVDA",
    agent_name: "Supply Chain Analyst",
    direction: "BULLISH",
    conviction: 4,
    change_pct: 5.0,
    excess_return_pct: 3.0,
    correct: true,
    created_at: "2026-12-05",
    signal_card_id: 501,
    market: "us",
    ...overrides,
  };
}

function makeLedgerRow(
  overrides: Partial<SimulatedCallLedgerRow> = {},
): SimulatedCallLedgerRow {
  return {
    id: 1,
    ticker: "NVDA",
    date: "2026-12-01",
    direction: "BULLISH",
    directionalReturnPct: 5.0,
    pnlContribution: 100,
    feeAmount: 0,
    equityAfter: 10_100,
    isWin: true,
    ...overrides,
  };
}

function getRowTickers(): string[] {
  const ledger = screen.getByTestId("perf-sim-ledger");
  return within(ledger)
    .getAllByTestId("perf-sim-ledger-row")
    .map(
      (row) => row.querySelector("span.font-bold")?.textContent?.trim() ?? "",
    );
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests: Ticker Search & HKEX Shorthand (5 tests) ────────────

describe("filterAndSortSimulatedLedgerRows — Ticker Search & HKEX Shorthand", () => {
  const mixedRows: SimulatedCallLedgerRow[] = [
    makeLedgerRow({
      id: 101,
      ticker: "NVDA",
      date: "2026-12-01",
      directionalReturnPct: 12.0,
      pnlContribution: 240,
      equityAfter: 10_240,
      isWin: true,
    }),
    makeLedgerRow({
      id: 102,
      ticker: "0700.HK",
      date: "2026-12-03",
      directionalReturnPct: 8.5,
      pnlContribution: 174,
      equityAfter: 10_414,
      isWin: true,
    }),
    makeLedgerRow({
      id: 103,
      ticker: "0005.HK",
      date: "2026-12-05",
      directionalReturnPct: -3.2,
      pnlContribution: -66.65,
      equityAfter: 10_347.35,
      isWin: false,
    }),
    makeLedgerRow({
      id: 104,
      ticker: "0388.HK",
      date: "2026-12-07",
      direction: "BEARISH",
      directionalReturnPct: 6.4,
      pnlContribution: 132.45,
      equityAfter: 10_479.8,
      isWin: true,
    }),
    makeLedgerRow({
      id: 105,
      ticker: "BRK.B",
      date: "2026-12-09",
      directionalReturnPct: -5.5,
      pnlContribution: -115.28,
      equityAfter: 10_364.52,
      isWin: false,
    }),
    makeLedgerRow({
      id: 106,
      ticker: "0007.HK",
      date: "2026-12-11",
      directionalReturnPct: -2.0,
      pnlContribution: -41.46,
      equityAfter: 10_323.06,
      isWin: false,
    }),
  ];

  it("preserves 100% backwards-compatible default behavior when query is omitted, empty, or whitespace-only", () => {
    const baseline = filterAndSortSimulatedLedgerRows(mixedRows);
    const emptyQuery = filterAndSortSimulatedLedgerRows(mixedRows, {
      query: "",
    });
    const blankQuery = filterAndSortSimulatedLedgerRows(mixedRows, {
      query: "   \t  ",
    });

    expect(baseline).toEqual([...mixedRows].reverse());
    expect(emptyQuery).toEqual(baseline);
    expect(blankQuery).toEqual(baseline);
  });

  it("matches US and dotted tickers case-insensitively with trimming and partial substring search", () => {
    expect(
      filterAndSortSimulatedLedgerRows(mixedRows, { query: "  nvda " }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["NVDA"]);

    expect(
      filterAndSortSimulatedLedgerRows(mixedRows, { query: "nv" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["NVDA"]);

    expect(
      filterAndSortSimulatedLedgerRows(mixedRows, { query: "brk.b" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["BRK.B"]);

    expect(
      filterAndSortSimulatedLedgerRows(mixedRows, { query: ".hk" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0007.HK", "0388.HK", "0005.HK", "0700.HK"]);
  });

  it("matches HKEX numeric shorthand cleanly without false matches like '007' matching '0700.HK'", () => {
    // "700", "0700", "00700", and "700.hk" all match 0700.HK
    for (const q of ["700", "0700", "00700", "700.hk", " 0700.HK "]) {
      expect(
        filterAndSortSimulatedLedgerRows(mixedRows, { query: q }).map(
          (r) => r.ticker,
        ),
        `query "${q}" should match 0700.HK`,
      ).toEqual(["0700.HK"]);
    }

    // "5" and "388" match 0005.HK and 0388.HK respectively
    expect(
      filterAndSortSimulatedLedgerRows(mixedRows, { query: "5" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0005.HK"]);
    expect(
      filterAndSortSimulatedLedgerRows(mixedRows, { query: "388" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0388.HK"]);

    // Critical anti-false-match guard: "007" must match 0007.HK ONLY, NEVER 0700.HK
    const onlySeven = filterAndSortSimulatedLedgerRows(mixedRows, {
      query: "007",
    });
    expect(onlySeven.map((r) => r.ticker)).toEqual(["0007.HK"]);
    expect(onlySeven.some((r) => r.ticker === "0700.HK")).toBe(false);

    // Without 0007.HK in rows, "007" must return [] rather than matching 0700.HK
    const without0007 = mixedRows.filter((r) => r.ticker !== "0007.HK");
    expect(
      filterAndSortSimulatedLedgerRows(without0007, { query: "007" }),
    ).toEqual([]);
  });

  it("composes ticker query seamlessly with outcome filter and 3-lens sort and returns [] on zero matches", () => {
    // Wins matching ".hk" sorted by Best %
    const hkWinsBest = filterAndSortSimulatedLedgerRows(mixedRows, {
      outcome: "wins",
      sortBy: "best",
      query: ".hk",
    });
    expect(hkWinsBest.map((r) => r.ticker)).toEqual(["0700.HK", "0388.HK"]);

    // Losses matching ".hk" sorted by Worst %
    const hkLossesWorst = filterAndSortSimulatedLedgerRows(mixedRows, {
      outcome: "losses",
      sortBy: "worst",
      query: ".hk",
    });
    expect(hkLossesWorst.map((r) => r.ticker)).toEqual(["0005.HK", "0007.HK"]);

    // Contradictory filter (winning ticker under Losses) -> []
    expect(
      filterAndSortSimulatedLedgerRows(mixedRows, {
        outcome: "losses",
        query: "700",
      }),
    ).toEqual([]);
  });

  it("never mutates deeply frozen input rows or arrays when query is provided", () => {
    const frozenRows = Object.freeze(
      mixedRows.map((row) => Object.freeze({ ...row })),
    );
    const snapshot = frozenRows.map((row) => ({ ...row }));

    const result = filterAndSortSimulatedLedgerRows(frozenRows, {
      outcome: "wins",
      sortBy: "best",
      query: "700",
    });
    expect(result).not.toBe(frozenRows);
    expect(result.map((r) => r.ticker)).toEqual(["0700.HK"]);
    expect(frozenRows).toEqual(snapshot);
  });
});

// ── 2. Pure Unit Tests: buildSimulatedLedgerMarkdown (4 tests) ──────────────

describe("buildSimulatedLedgerMarkdown — Export Formatting & Hide $ Privacy", () => {
  const sampleUsRows: SimulatedCallLedgerRow[] = [
    makeLedgerRow({
      id: 201,
      ticker: "LLY",
      date: "2026-12-14T15:30:00Z",
      direction: "BUY",
      directionalReturnPct: 6.0,
      pnlContribution: 124.2,
      feeAmount: 0,
      equityAfter: 10_384,
      isWin: true,
    }),
    makeLedgerRow({
      id: 202,
      ticker: "MSFT",
      date: "2026-12-05",
      direction: "BULLISH",
      directionalReturnPct: -5.0,
      pnlContribution: -102,
      feeAmount: 0,
      equityAfter: 10_098,
      isWin: false,
    }),
  ];

  it("formats US Markdown ledger with header, metadata bullets, table columns, and transparent footnote", () => {
    const input: SimulatedLedgerMarkdownInput = {
      rows: sampleUsRows,
      market: "us",
      subset: "all",
      positionSlicePct: 20,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
      outcome: "all",
      sortBy: "newest",
      query: "  ",
      hideMoney: false,
    };

    const md = buildSimulatedLedgerMarkdown(input);

    expect(md).toContain("# MarketPulse Simulated Call Ledger");
    expect(md).toContain("- **Market:** US (`SPY` benchmark)");
    expect(md).toContain("- **Subset:** All Directional");
    expect(md).toContain(
      "- **Filter / Sort:** All Outcomes · Newest first (2 calls)",
    );
    expect(md).toContain("- **Position Slice:** 20% per call");
    expect(md).toContain(
      "- **Fee Mode:** Excluded (Gross paper · Futu / Moomoo)",
    );
    expect(md).toContain(
      "| Date | Ticker | Signal | Return % | Net P&L | Running Equity |",
    );
    expect(md).toContain("| 2026-12-14 | LLY | BUY | +6.0% | +$124 | $10,384 |");
    expect(md).toContain(
      "| 2026-12-05 | MSFT | BULLISH | -5.0% | -$102 | $10,098 |",
    );
    expect(md).toContain(
      "Illustrative fixed-slice paper simulation on audited historical calls",
    );
  });

  it("formats HKEX Markdown ledger with HK$, ^HSI, included fees, search scope, and singular call count", () => {
    const hkRow = makeLedgerRow({
      id: 301,
      ticker: "0700.HK",
      date: "2026-12-08",
      direction: "BULLISH",
      directionalReturnPct: 8.4,
      pnlContribution: 1620,
      feeAmount: 60,
      equityAfter: 101_620,
      isWin: true,
    });

    const md = buildSimulatedLedgerMarkdown({
      rows: [hkRow],
      market: "hk",
      subset: "high_conviction",
      positionSlicePct: 33,
      includeFees: true,
      brokerLabel: "IBKR",
      outcome: "wins",
      sortBy: "best",
      query: "700",
      hideMoney: false,
    });

    expect(md).toContain("- **Market:** HKEX (`^HSI` benchmark)");
    expect(md).toContain("- **Subset:** High Conviction ≥4");
    expect(md).toContain(
      "- **Filter / Sort:** Wins Only · Best % first · Search: `700` (1 call)",
    );
    expect(md).toContain("- **Position Slice:** 33% per call");
    expect(md).toContain("- **Fee Mode:** Included (IBKR · Net of Est. Fees)");
    expect(md).toContain(
      "| 2026-12-08 | 0700.HK | BULLISH | +8.4% | +HK$1,620 | HK$101,620 |",
    );
  });

  it("enforces strict hideMoney privacy masking ([Hidden] with ZERO $ or HK$) in both US and HKEX exports", () => {
    const usMasked = buildSimulatedLedgerMarkdown({
      rows: sampleUsRows,
      market: "us",
      subset: "bullish",
      positionSlicePct: 20,
      includeFees: true,
      brokerLabel: "Futu / Moomoo",
      outcome: "all",
      sortBy: "best",
      query: "LLY",
      hideMoney: true,
    });

    expect(usMasked).toContain(
      "| 2026-12-14 | LLY | BUY | +6.0% | [Hidden] | [Hidden] |",
    );
    expect(usMasked).toContain(
      "| 2026-12-05 | MSFT | BULLISH | -5.0% | [Hidden] | [Hidden] |",
    );
    expect(usMasked).not.toContain("$");
    expect(usMasked).not.toContain("10,384");
    expect(usMasked).not.toContain("10,098");

    const hkMasked = buildSimulatedLedgerMarkdown({
      rows: [
        makeLedgerRow({
          id: 302,
          ticker: "9988.HK",
          date: "2026-12-10",
          direction: "BEARISH",
          directionalReturnPct: 7.2,
          pnlContribution: 1440,
          equityAfter: 101_440,
          isWin: true,
        }),
      ],
      market: "hk",
      subset: "all",
      positionSlicePct: 10,
      includeFees: true,
      brokerLabel: "HSBC",
      outcome: "wins",
      sortBy: "worst",
      query: "9988",
      hideMoney: true,
    });

    expect(hkMasked).toContain(
      "| 2026-12-10 | 9988.HK | BEARISH | +7.2% | [Hidden] | [Hidden] |",
    );
    expect(hkMasked).not.toContain("HK$");
    expect(hkMasked).not.toContain("$");
    expect(hkMasked).not.toContain("101,440");
  });

  it("handles empty rows and sanitizes pipe/newline characters in Markdown cells cleanly", () => {
    const emptyMd = buildSimulatedLedgerMarkdown({
      rows: [],
      market: "us",
      subset: "all",
      positionSlicePct: 20,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
      hideMoney: true,
    });
    expect(emptyMd).toContain("| — | No matching calls | — | — | — | — |");
    expect(emptyMd).not.toContain("$");

    const dirtyRow = makeLedgerRow({
      ticker: "NVDA|TEST\nLINE",
      direction: "BULLISH|BUY",
      date: "",
      directionalReturnPct: 4.5,
      pnlContribution: 90,
      equityAfter: 10_090,
    });
    const cleanMd = buildSimulatedLedgerMarkdown({
      rows: [dirtyRow],
      market: "us",
      subset: "all",
      positionSlicePct: 20,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
    });
    expect(cleanMd).toContain(
      "| — | NVDA TEST LINE | BULLISH BUY | +4.5% | +$90 | $10,090 |",
    );
  });
});

// ── 3. Component Tests: Search, Empty State & Show All Toggle (6 tests) ─────

describe("PerformanceEquitySimulator — Ledger Ticker Search, Empty State & Expand Toggle", () => {
  const mixedUsCalls: PerformanceCall[] = [
    makeCall({
      id: 401,
      ticker: "NVDA",
      direction: "BULLISH",
      conviction: 5,
      change_pct: 12.0,
      excess_return_pct: 9.0,
      correct: true,
      created_at: "2026-12-01",
      market: "us",
    }),
    makeCall({
      id: 402,
      ticker: "META",
      direction: "BULLISH",
      conviction: 3,
      change_pct: -4.0,
      excess_return_pct: -5.0,
      correct: false,
      created_at: "2026-12-03",
      market: "us",
    }),
    makeCall({
      id: 403,
      ticker: "TSLA",
      direction: "BEARISH",
      conviction: 4,
      change_pct: -8.0,
      excess_return_pct: -6.0,
      correct: true,
      created_at: "2026-12-05",
      market: "us",
    }),
    makeCall({
      id: 404,
      ticker: "AMD",
      direction: "BULLISH",
      conviction: 2,
      change_pct: -7.5,
      excess_return_pct: -8.5,
      correct: false,
      created_at: "2026-12-08",
      market: "us",
    }),
  ];

  const hkCalls: PerformanceCall[] = [
    makeCall({
      id: 501,
      ticker: "0700.HK",
      direction: "BULLISH",
      conviction: 5,
      change_pct: 9.0,
      excess_return_pct: 6.0,
      correct: true,
      created_at: "2026-12-01",
      market: "hk",
    }),
    makeCall({
      id: 502,
      ticker: "9988.HK",
      direction: "BULLISH",
      conviction: 4,
      change_pct: -4.5,
      excess_return_pct: -5.5,
      correct: false,
      created_at: "2026-12-04",
      market: "hk",
    }),
    makeCall({
      id: 503,
      ticker: "0005.HK",
      direction: "BEARISH",
      conviction: 4,
      change_pct: -6.0,
      excess_return_pct: -4.0,
      correct: true,
      created_at: "2026-12-08",
      market: "hk",
    }),
  ];

  function makeSixteenCalls(): PerformanceCall[] {
    return Array.from({ length: 16 }, (_, i) => {
      const n = i + 1;
      const isWin = n <= 13;
      return makeCall({
        id: 600 + n,
        ticker: `TK${String(n).padStart(2, "0")}`,
        direction: "BULLISH",
        conviction: 4,
        change_pct: isWin ? n : -((n - 13) * 4 - 2),
        excess_return_pct: isWin ? 1.5 : -2.0,
        correct: isWin,
        created_at: `2026-12-${String(n).padStart(2, "0")}`,
        market: "us",
      });
    });
  }

  it("renders ticker search ONLY when ledgerRows.length >= 3 and auto-disengages active query when subset shrinks below 3", () => {
    // 2 calls -> controls render, search input stays hidden
    const twoCalls = mixedUsCalls.slice(0, 2);
    const { rerender } = render(
      <PerformanceEquitySimulator calls={twoCalls} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    expect(screen.getByTestId("perf-sim-ledger-controls")).toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-sim-ledger-search-input"),
    ).not.toBeInTheDocument();

    // 4 calls -> search input renders
    rerender(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    const searchInput = screen.getByTestId("perf-sim-ledger-search-input");
    expect(searchInput).toBeInTheDocument();

    // Search for AMD (conv 2 -> NOT in high_conviction)
    fireEvent.change(searchInput, { target: { value: "AMD" } });
    expect(getRowTickers()).toEqual(["AMD"]);

    // Switch to High Conv >= 4 (only 2 calls: NVDA and TSLA -> < 3 rows)
    // Search hides AND auto-disengages cleanly so NVDA & TSLA show immediately (no empty trap)
    fireEvent.click(screen.getByTestId("perf-sim-subset-high_conviction"));
    expect(
      screen.queryByTestId("perf-sim-ledger-search-input"),
    ).not.toBeInTheDocument();
    expect(getRowTickers()).toEqual(["TSLA", "NVDA"]);
  });

  it("filters rows live on HKEX shorthand ('700' -> 0700.HK, '007' -> 0 matches) and clears via Clear button or Escape key with tick sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PerformanceEquitySimulator calls={hkCalls} market="hk" />);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    soundSpy.mockClear();

    const searchInput = screen.getByTestId("perf-sim-ledger-search-input");
    expect(
      screen.queryByTestId("perf-sim-ledger-search-clear"),
    ).not.toBeInTheDocument();

    // HKEX shorthand "700" -> 0700.HK
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(getRowTickers()).toEqual(["0700.HK"]);
    const clearBtn = screen.getByTestId("perf-sim-ledger-search-clear");
    expect(clearBtn).toBeInTheDocument();

    // Click Clear button -> resets to all 3 rows and plays tick
    fireEvent.click(clearBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(searchInput).toHaveValue("");
    expect(getRowTickers()).toEqual(["0005.HK", "9988.HK", "0700.HK"]);
    expect(
      screen.queryByTestId("perf-sim-ledger-search-clear"),
    ).not.toBeInTheDocument();

    // "007" must NOT match 0700.HK
    fireEvent.change(searchInput, { target: { value: "007" } });
    expect(screen.getByTestId("perf-sim-ledger-empty")).toBeInTheDocument();

    // Escape key clears search and plays tick
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(searchInput).toHaveValue("");
    expect(getRowTickers()).toEqual(["0005.HK", "9988.HK", "0700.HK"]);
  });

  it("shows graceful empty state on 0 matches, hides Copy Ledger button, and restores all rows via 1-click Reset Ledger Filters", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    // Combine Losses + search "NVDA" (NVDA is a Win -> 0 matches)
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-losses"));
    fireEvent.change(screen.getByTestId("perf-sim-ledger-search-input"), {
      target: { value: "NVDA" },
    });
    soundSpy.mockClear();

    const empty = screen.getByTestId("perf-sim-ledger-empty");
    expect(empty).toBeInTheDocument();
    expect(empty).toHaveTextContent("NVDA");
    expect(empty).toHaveTextContent("Losses");
    expect(
      screen.queryByTestId("perf-sim-ledger-copy-btn"),
    ).not.toBeInTheDocument();

    // Click Reset Ledger Filters -> clears query & resets outcome to "all" + tick
    const resetBtn = screen.getByTestId("perf-sim-ledger-reset-btn");
    expect(resetBtn).toHaveTextContent("Reset Ledger Filters");
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(screen.getByTestId("perf-sim-ledger-search-input")).toHaveValue("");
    expect(screen.getByTestId("perf-sim-ledger-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.queryByTestId("perf-sim-ledger-empty"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("perf-sim-ledger-copy-btn")).toBeInTheDocument();
    expect(getRowTickers()).toEqual(["AMD", "TSLA", "META", "NVDA"]);
  });

  it("renders Show all N / Show top 12 toggle only when > 12 rows, updates cap note cleanly, and plays tick", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // <= 12 rows -> expand button hidden
    const { rerender } = render(
      <PerformanceEquitySimulator calls={mixedUsCalls} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    expect(
      screen.queryByTestId("perf-sim-ledger-expand-btn"),
    ).not.toBeInTheDocument();

    // 16 rows -> collapsed to 12 by default with Show all 16 calls button
    rerender(
      <PerformanceEquitySimulator calls={makeSixteenCalls()} market="us" />,
    );
    soundSpy.mockClear();

    const expandBtn = screen.getByTestId("perf-sim-ledger-expand-btn");
    expect(expandBtn).toHaveTextContent("Show all 16 calls");
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    expect(expandBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(screen.getByTestId("perf-sim-ledger-cap-note")).toHaveTextContent(
      "Showing latest 12 of 16",
    );
    expect(getRowTickers()).toHaveLength(12);

    // Click Show all 16 calls -> renders all 16 rows + updates cap note + fires tick
    fireEvent.click(expandBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(expandBtn).toHaveTextContent("Show top 12");
    expect(expandBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("perf-sim-ledger-cap-note")).toHaveTextContent(
      "Showing all 16 calls",
    );
    expect(getRowTickers()).toHaveLength(16);
    expect(getRowTickers()[15]).toBe("TK01");

    // Collapse back to Show top 12
    fireEvent.click(expandBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(expandBtn).toHaveTextContent("Show all 16 calls");
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByTestId("perf-sim-ledger-cap-note")).toHaveTextContent(
      "Showing latest 12 of 16",
    );
    expect(getRowTickers()).toHaveLength(12);
  });

  it("hides expand toggle when search/outcome filter narrows >12 rows to <=12 and preserves Hide $ across all expanded rows", () => {
    render(
      <PerformanceEquitySimulator calls={makeSixteenCalls()} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-privacy-btn"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    // Expand all 16 rows with Hide $ active -> zero $ leaked across all 16 rows
    fireEvent.click(screen.getByTestId("perf-sim-ledger-expand-btn"));
    expect(getRowTickers()).toHaveLength(16);
    const ledger = screen.getByTestId("perf-sim-ledger");
    expect(ledger.textContent).not.toContain("$");
    expect(ledger.innerHTML).not.toContain("$");
    expect(within(ledger).getAllByTestId("perf-sim-ledger-pnl")).toHaveLength(
      16,
    );

    // Search "TK0" -> 9 rows (<= 12) -> expand toggle & cap note hide cleanly
    fireEvent.change(screen.getByTestId("perf-sim-ledger-search-input"), {
      target: { value: "TK0" },
    });
    expect(getRowTickers()).toHaveLength(9);
    expect(
      screen.queryByTestId("perf-sim-ledger-expand-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-sim-ledger-cap-note"),
    ).not.toBeInTheDocument();
  });

  it("enforces mobile 390x844 stacking classes on ledger controls and search input wrapper plus print:hidden on interactive controls", () => {
    render(
      <PerformanceEquitySimulator calls={makeSixteenCalls()} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    const controls = screen.getByTestId("perf-sim-ledger-controls");
    expect(controls).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "flex-col",
      "sm:flex-row",
      "sm:flex-wrap",
      "min-w-0",
      "max-w-full",
    );

    const searchInput = screen.getByTestId("perf-sim-ledger-search-input");
    const searchWrapper = searchInput.parentElement;
    expect(searchWrapper).not.toBeNull();
    expect(searchWrapper).toHaveClass(
      "relative",
      "w-full",
      "min-w-0",
      "max-w-full",
      "sm:w-44",
    );
    expect(searchInput).toHaveClass("w-full", "min-w-0");

    expect(screen.getByTestId("perf-sim-ledger-expand-btn")).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );
    expect(screen.getByTestId("perf-sim-ledger-copy-btn")).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );
  });
});

// ── 4. Component Tests: Copy Ledger & Architecture Guards (5 tests) ─────────

describe("PerformanceEquitySimulator — Privacy-Safe Copy Ledger & Architecture Guards", () => {
  const mixedUsCalls: PerformanceCall[] = [
    makeCall({
      id: 701,
      ticker: "NVDA",
      direction: "BULLISH",
      conviction: 5,
      change_pct: 10.0,
      excess_return_pct: 7.0,
      correct: true,
      created_at: "2026-12-01",
      market: "us",
    }),
    makeCall({
      id: 702,
      ticker: "MSFT",
      direction: "BULLISH",
      conviction: 3,
      change_pct: -5.0,
      excess_return_pct: -4.0,
      correct: false,
      created_at: "2026-12-04",
      market: "us",
    }),
    makeCall({
      id: 703,
      ticker: "TSLA",
      direction: "BEARISH",
      conviction: 4,
      change_pct: -8.0,
      excess_return_pct: -6.0,
      correct: true,
      created_at: "2026-12-08",
      market: "us",
    }),
  ];

  it("copies ledger Markdown via perf-sim-ledger-copy-btn, plays complete sound, shows 2s solid emerald Copied Ledger with single SVG Check and zero literal checkmark", async () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    soundSpy.mockClear();

    const copyBtn = screen.getByTestId("perf-sim-ledger-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Ledger");
    expect(copyBtn).toHaveClass("al-print-hide", "print:hidden");

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = copySpy.mock.calls[0][0];
    expect(md).toContain("# MarketPulse Simulated Call Ledger");
    expect(md).toContain(
      "| Date | Ticker | Signal | Return % | Net P&L | Running Equity |",
    );
    expect(md).toContain("| 2026-12-08 | TSLA | BEARISH | +8.0% |");
    expect(md).toContain("| 2026-12-04 | MSFT | BULLISH | -5.0% |");
    expect(md).toContain("| 2026-12-01 | NVDA | BULLISH | +10.0% |");

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("complete");

    // Solid emerald confirmation with single <Check /> SVG and ZERO literal "✓"
    expect(copyBtn).toHaveTextContent("Copied Ledger");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn).toHaveClass(
      "border-emerald-600",
      "bg-emerald-600",
      "text-white",
      "dark:border-emerald-500",
      "dark:bg-emerald-500",
      "dark:text-slate-950",
    );

    // Persists before 2000ms and reverts cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(copyBtn).toHaveTextContent("Copied Ledger");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(copyBtn).toHaveTextContent("Copy Ledger");
  });

  it("copies all active filtered & sorted rows (including >12 rows while preview is collapsed) with accurate metadata", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const fifteenCalls: PerformanceCall[] = Array.from(
      { length: 15 },
      (_, i) => {
        const n = i + 1;
        return makeCall({
          id: 800 + n,
          ticker: `SYM${String(n).padStart(2, "0")}`,
          direction: "BULLISH",
          conviction: 4,
          change_pct: n <= 13 ? n : -4,
          correct: n <= 13,
          created_at: `2026-12-${String(n).padStart(2, "0")}`,
          market: "us",
        });
      },
    );

    render(<PerformanceEquitySimulator calls={fifteenCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    // Filter to Wins (13 rows) + Sort Best % (preview collapsed to 12)
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-wins"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-best"));
    expect(getRowTickers()).toHaveLength(12);

    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-ledger-copy-btn"));
    });

    const md = copySpy.mock.calls[0][0];
    expect(md).toContain(
      "- **Filter / Sort:** Wins Only · Best % first (13 calls)",
    );
    expect(md).toContain("Included (Futu / Moomoo · Net of Est. Fees)");
    // Includes both top row SYM13 and 13th row SYM01, excludes losses SYM14/SYM15
    expect(md).toContain("| 2026-12-13 | SYM13 |");
    expect(md).toContain("| 2026-12-01 | SYM01 |");
    expect(md).not.toContain("SYM14");
    expect(md).not.toContain("SYM15");
  });

  it("enforces strict Hide $ privacy on live Copy Ledger clicks in both US and HKEX markets", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const hkCalls: PerformanceCall[] = [
      makeCall({
        id: 851,
        ticker: "0700.HK",
        direction: "BULLISH",
        change_pct: 8.0,
        correct: true,
        created_at: "2026-12-01",
        market: "hk",
      }),
      makeCall({
        id: 852,
        ticker: "9988.HK",
        direction: "BEARISH",
        change_pct: -4.0,
        correct: true,
        created_at: "2026-12-05",
        market: "hk",
      }),
      makeCall({
        id: 853,
        ticker: "0388.HK",
        direction: "BULLISH",
        change_pct: -3.0,
        correct: false,
        created_at: "2026-12-09",
        market: "hk",
      }),
    ];

    const { rerender } = render(
      <PerformanceEquitySimulator calls={mixedUsCalls} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    fireEvent.click(screen.getByTestId("perf-sim-privacy-btn"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    // US masked copy
    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-ledger-copy-btn"));
    });
    const usCopied = copySpy.mock.calls[0][0];
    expect(usCopied).toContain("[Hidden]");
    expect(usCopied).not.toContain("$");
    expect(usCopied).toContain("NVDA");
    expect(usCopied).toContain("+10.0%");

    // HKEX masked copy with shorthand search "700"
    rerender(<PerformanceEquitySimulator calls={hkCalls} market="hk" />);
    fireEvent.change(screen.getByTestId("perf-sim-ledger-search-input"), {
      target: { value: "700" },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("perf-sim-ledger-copy-btn"));
    });
    const hkCopied = copySpy.mock.calls[1][0];
    expect(hkCopied).toContain("HKEX");
    expect(hkCopied).toContain("Search: `700`");
    expect(hkCopied).toContain("| 2026-12-01 | 0700.HK | BULLISH | +8.0% | [Hidden] | [Hidden] |");
    expect(hkCopied).not.toContain("HK$");
    expect(hkCopied).not.toContain("$");

    // Ledger DOM itself leaks zero $ or HK$
    const ledger = screen.getByTestId("perf-sim-ledger");
    expect(ledger.textContent).not.toContain("$");
    expect(ledger.innerHTML).not.toContain("$");
  });

  it("fails gracefully when clipboard returns false or rejects, and cleans up the 2s timer safely on unmount", async () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard unavailable"))
      .mockResolvedValueOnce(true);

    const { unmount } = render(
      <PerformanceEquitySimulator calls={mixedUsCalls} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    soundSpy.mockClear();

    const copyBtn = screen.getByTestId("perf-sim-ledger-copy-btn");

    // 1. Resolves false -> stays "Copy Ledger", no complete sound
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn).toHaveTextContent("Copy Ledger");
    expect(soundSpy).not.toHaveBeenCalled();

    // 2. Rejects -> stays "Copy Ledger", no complete sound, no crash
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn).toHaveTextContent("Copy Ledger");
    expect(soundSpy).not.toHaveBeenCalled();

    // 3. Resolves true -> flips to Copied Ledger, then unmounting cancels timer cleanly
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(3);
    expect(copyBtn).toHaveTextContent("Copied Ledger");
    expect(soundSpy).toHaveBeenLastCalledWith("complete");

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(3000);
      });
    }).not.toThrow();
  });

  it("enforces zero forbidden glass/blur tokens, zero setState in useEffect, brushed-gold active tokens, and zero duplicate checkmarks", () => {
    const simSource = fs.readFileSync(
      path.resolve(__dirname, "../components/PerformanceEquitySimulator.tsx"),
      "utf8",
    );

    expect(simSource).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(simSource).not.toContain(FORBIDDEN_BLUR_TOKEN);

    const useEffectBlocks =
      simSource.match(/useEffect\s*\([\s\S]*?\n  \}\s*,/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    const { container } = render(
      <PerformanceEquitySimulator calls={mixedUsCalls} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    fireEvent.change(screen.getByTestId("perf-sim-ledger-search-input"), {
      target: { value: "NO_MATCH_TICKER" },
    });

    const resetBtn = screen.getByTestId("perf-sim-ledger-reset-btn");
    expect(resetBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    expect(container.innerHTML).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(container.innerHTML).not.toContain(FORBIDDEN_BLUR_TOKEN);
    expect(container.textContent).not.toContain("✓");
  });
});
