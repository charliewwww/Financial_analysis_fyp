/**
 * Track 163A (Cycle 163 — 132nd Vitest Suite):
 * Unit & component tests for `PerformanceEquitySimulator` Simulated Call Ledger
 * Outcome Filter (`All` / `Wins` / `Losses`) & 3-Lens Sort (`Newest` / `Best %` / `Worst %`).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  filterAndSortSimulatedLedgerRows,
  PerformanceEquitySimulator,
  type SimulatedCallLedgerRow,
  type SimulatedLedgerOutcomeFilter,
  type SimulatedLedgerSortMode,
} from "@/components/PerformanceEquitySimulator";
import type { PerformanceCall } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";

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

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests (7 tests) ─────────────────────────────────────────────

describe("filterAndSortSimulatedLedgerRows", () => {
  const chronologicalRows: SimulatedCallLedgerRow[] = [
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
      ticker: "META",
      date: "2026-12-03",
      directionalReturnPct: -4.0,
      pnlContribution: -81.92,
      equityAfter: 10_158.08,
      isWin: false,
    }),
    makeLedgerRow({
      id: 103,
      ticker: "TSLA",
      date: "2026-12-05",
      direction: "BEARISH",
      directionalReturnPct: 8.5,
      pnlContribution: 172.69,
      equityAfter: 10_330.77,
      isWin: true,
    }),
    makeLedgerRow({
      id: 104,
      ticker: "AMD",
      date: "2026-12-08",
      directionalReturnPct: -9.5,
      pnlContribution: -196.28,
      equityAfter: 10_134.49,
      isWin: false,
    }),
    makeLedgerRow({
      id: 105,
      ticker: "LLY",
      date: "2026-12-12",
      directionalReturnPct: 3.5,
      pnlContribution: 70.94,
      equityAfter: 10_205.43,
      isWin: true,
    }),
  ];

  it("defaults to reverse-chronological 'newest' order matching [...ledgerRows].reverse()", () => {
    const defaultResult = filterAndSortSimulatedLedgerRows(chronologicalRows);
    const explicitResult = filterAndSortSimulatedLedgerRows(chronologicalRows, {
      outcome: "all",
      sortBy: "newest",
    });

    const expectedOrder = ["LLY", "AMD", "TSLA", "META", "NVDA"];
    expect(defaultResult.map((r) => r.ticker)).toEqual(expectedOrder);
    expect(explicitResult.map((r) => r.ticker)).toEqual(expectedOrder);
    expect(defaultResult).toEqual([...chronologicalRows].reverse());
  });

  it("sorts by descending directionalReturnPct when sortBy is 'best'", () => {
    const result = filterAndSortSimulatedLedgerRows(chronologicalRows, {
      sortBy: "best",
    });

    expect(result.map((r) => r.ticker)).toEqual([
      "NVDA",
      "TSLA",
      "LLY",
      "META",
      "AMD",
    ]);
    expect(result.map((r) => r.directionalReturnPct)).toEqual([
      12.0, 8.5, 3.5, -4.0, -9.5,
    ]);
  });

  it("sorts by ascending directionalReturnPct when sortBy is 'worst'", () => {
    const result = filterAndSortSimulatedLedgerRows(chronologicalRows, {
      sortBy: "worst",
    });

    expect(result.map((r) => r.ticker)).toEqual([
      "AMD",
      "META",
      "LLY",
      "TSLA",
      "NVDA",
    ]);
    expect(result.map((r) => r.directionalReturnPct)).toEqual([
      -9.5, -4.0, 3.5, 8.5, 12.0,
    ]);
  });

  it("filters strictly by 'wins' (isWin === true) and 'losses' (isWin === false) across all sort lenses", () => {
    const winsNewest = filterAndSortSimulatedLedgerRows(chronologicalRows, {
      outcome: "wins",
      sortBy: "newest",
    });
    expect(winsNewest.every((r) => r.isWin === true)).toBe(true);
    expect(winsNewest.map((r) => r.ticker)).toEqual(["LLY", "TSLA", "NVDA"]);

    const winsBest = filterAndSortSimulatedLedgerRows(chronologicalRows, {
      outcome: "wins",
      sortBy: "best",
    });
    expect(winsBest.map((r) => r.ticker)).toEqual(["NVDA", "TSLA", "LLY"]);

    const lossesNewest = filterAndSortSimulatedLedgerRows(chronologicalRows, {
      outcome: "losses",
      sortBy: "newest",
    });
    expect(lossesNewest.every((r) => r.isWin === false)).toBe(true);
    expect(lossesNewest.map((r) => r.ticker)).toEqual(["AMD", "META"]);

    const lossesWorst = filterAndSortSimulatedLedgerRows(chronologicalRows, {
      outcome: "losses",
      sortBy: "worst",
    });
    expect(lossesWorst.map((r) => r.ticker)).toEqual(["AMD", "META"]);

    const lossesBest = filterAndSortSimulatedLedgerRows(chronologicalRows, {
      outcome: "losses",
      sortBy: "best",
    });
    expect(lossesBest.map((r) => r.ticker)).toEqual(["META", "AMD"]);
  });

  it("applies deterministic tie-breakers (pnlContribution, then descending date, then descending ticker)", () => {
    const tiedBestRows: SimulatedCallLedgerRow[] = [
      makeLedgerRow({
        id: 1,
        ticker: "AAPL",
        date: "2026-12-05",
        directionalReturnPct: 6.0,
        pnlContribution: 120,
        isWin: true,
      }),
      makeLedgerRow({
        id: 2,
        ticker: "NVDA",
        date: "2026-12-05",
        directionalReturnPct: 6.0,
        pnlContribution: 120,
        isWin: true,
      }),
      makeLedgerRow({
        id: 3,
        ticker: "MSFT",
        date: "2026-12-10",
        directionalReturnPct: 6.0,
        pnlContribution: 120,
        isWin: true,
      }),
      makeLedgerRow({
        id: 4,
        ticker: "GOOG",
        date: "2026-12-01",
        directionalReturnPct: 6.0,
        pnlContribution: 155,
        isWin: true,
      }),
    ];

    // Best: highest pnl first (GOOG 155), then equal pnl 120 broken by desc date (MSFT Dec-10), then desc ticker (NVDA > AAPL on Dec-05)
    const bestOrder = filterAndSortSimulatedLedgerRows(tiedBestRows, {
      sortBy: "best",
    });
    expect(bestOrder.map((r) => r.ticker)).toEqual([
      "GOOG",
      "MSFT",
      "NVDA",
      "AAPL",
    ]);

    const tiedWorstRows: SimulatedCallLedgerRow[] = [
      makeLedgerRow({
        id: 11,
        ticker: "AAPL",
        date: "2026-12-04",
        directionalReturnPct: -5.0,
        pnlContribution: -100,
        isWin: false,
      }),
      makeLedgerRow({
        id: 12,
        ticker: "TSLA",
        date: "2026-12-04",
        directionalReturnPct: -5.0,
        pnlContribution: -100,
        isWin: false,
      }),
      makeLedgerRow({
        id: 13,
        ticker: "META",
        date: "2026-12-09",
        directionalReturnPct: -5.0,
        pnlContribution: -100,
        isWin: false,
      }),
      makeLedgerRow({
        id: 14,
        ticker: "AMD",
        date: "2026-12-01",
        directionalReturnPct: -5.0,
        pnlContribution: -140,
        isWin: false,
      }),
    ];

    // Worst: most negative pnl first (AMD -140), then equal pnl -100 broken by desc date (META Dec-09), then desc ticker (TSLA > AAPL on Dec-04)
    const worstOrder = filterAndSortSimulatedLedgerRows(tiedWorstRows, {
      sortBy: "worst",
    });
    expect(worstOrder.map((r) => r.ticker)).toEqual([
      "AMD",
      "META",
      "TSLA",
      "AAPL",
    ]);
  });

  it("handles empty, single-row, all-wins, and all-losses edge cases cleanly", () => {
    expect(filterAndSortSimulatedLedgerRows([])).toEqual([]);
    expect(
      filterAndSortSimulatedLedgerRows([], {
        outcome: "wins",
        sortBy: "best",
      }),
    ).toEqual([]);

    const single = [makeLedgerRow({ id: 7, ticker: "0700.HK", isWin: true })];
    const singleOut = filterAndSortSimulatedLedgerRows(single, {
      outcome: "all",
      sortBy: "worst",
    });
    expect(singleOut).toEqual(single);
    expect(singleOut).not.toBe(single);

    const allWins = [
      makeLedgerRow({ id: 1, ticker: "NVDA", directionalReturnPct: 4, isWin: true }),
      makeLedgerRow({ id: 2, ticker: "LLY", directionalReturnPct: 9, isWin: true }),
    ];
    expect(
      filterAndSortSimulatedLedgerRows(allWins, { outcome: "losses" }),
    ).toEqual([]);
    expect(
      filterAndSortSimulatedLedgerRows(allWins, {
        outcome: "wins",
        sortBy: "best",
      }).map((r) => r.ticker),
    ).toEqual(["LLY", "NVDA"]);

    const allLosses = [
      makeLedgerRow({ id: 3, ticker: "AMD", directionalReturnPct: -3, isWin: false }),
      makeLedgerRow({ id: 4, ticker: "NIO", directionalReturnPct: -8, isWin: false }),
    ];
    expect(
      filterAndSortSimulatedLedgerRows(allLosses, { outcome: "wins" }),
    ).toEqual([]);
    expect(
      filterAndSortSimulatedLedgerRows(allLosses, {
        outcome: "losses",
        sortBy: "worst",
      }).map((r) => r.ticker),
    ).toEqual(["NIO", "AMD"]);
  });

  it("never mutates deeply frozen input rows or arrays across every outcome and sort combination", () => {
    const frozenInput = Object.freeze(
      chronologicalRows.map((row) => Object.freeze({ ...row })),
    );
    const snapshot = frozenInput.map((row) => ({ ...row }));

    const outcomes: SimulatedLedgerOutcomeFilter[] = ["all", "wins", "losses"];
    const sorts: SimulatedLedgerSortMode[] = ["newest", "best", "worst"];

    for (const outcome of outcomes) {
      for (const sortBy of sorts) {
        const result = filterAndSortSimulatedLedgerRows(frozenInput, {
          outcome,
          sortBy,
        });
        expect(result).not.toBe(frozenInput);
        expect(frozenInput).toEqual(snapshot);
      }
    }
  });
});

// ── 2. Component Integration Tests (11 tests) ────────────────────────────────

describe("PerformanceEquitySimulator — Simulated Call Ledger Filter & Sort Controls", () => {
  const mixedUsCalls: PerformanceCall[] = [
    // #1 2026-12-01 BULLISH conv 5: +12.0% WIN
    makeCall({
      id: 201,
      ticker: "NVDA",
      direction: "BULLISH",
      conviction: 5,
      change_pct: 12.0,
      excess_return_pct: 9.0,
      correct: true,
      created_at: "2026-12-01",
      market: "us",
    }),
    // #2 2026-12-03 BULLISH conv 3: -4.0% LOSS
    makeCall({
      id: 202,
      ticker: "META",
      direction: "BULLISH",
      conviction: 3,
      change_pct: -4.0,
      excess_return_pct: -5.0,
      correct: false,
      created_at: "2026-12-03",
      market: "us",
    }),
    // #3 2026-12-05 BEARISH conv 4: stock -8.0% -> +8.0% WIN
    makeCall({
      id: 203,
      ticker: "TSLA",
      direction: "BEARISH",
      conviction: 4,
      change_pct: -8.0,
      excess_return_pct: -6.0,
      correct: true,
      created_at: "2026-12-05",
      market: "us",
    }),
    // #4 2026-12-08 BULLISH conv 4: +4.0% WIN
    makeCall({
      id: 204,
      ticker: "LLY",
      direction: "BULLISH",
      conviction: 4,
      change_pct: 4.0,
      excess_return_pct: 2.5,
      correct: true,
      created_at: "2026-12-08",
      market: "us",
    }),
    // #5 2026-12-10 BULLISH conv 2: -7.5% LOSS
    makeCall({
      id: 205,
      ticker: "AMD",
      direction: "BULLISH",
      conviction: 2,
      change_pct: -7.5,
      excess_return_pct: -8.5,
      correct: false,
      created_at: "2026-12-10",
      market: "us",
    }),
  ];

  function getRowTickers(): string[] {
    const ledger = screen.getByTestId("perf-sim-ledger");
    return within(ledger)
      .getAllByTestId("perf-sim-ledger-row")
      .map((row) => row.querySelector("span.font-bold")?.textContent?.trim() ?? "");
  }

  it("hides perf-sim-ledger-controls when ledger is collapsed or when active subset has fewer than 2 rows", () => {
    const singleHighConvCalls: PerformanceCall[] = [
      makeCall({
        id: 301,
        ticker: "NVDA",
        direction: "BULLISH",
        conviction: 5,
        change_pct: 10.0,
        correct: true,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 302,
        ticker: "META",
        direction: "BULLISH",
        conviction: 2,
        change_pct: -3.0,
        correct: false,
        created_at: "2026-12-04",
      }),
      makeCall({
        id: 303,
        ticker: "AMD",
        direction: "BULLISH",
        conviction: 3,
        change_pct: 4.0,
        correct: true,
        created_at: "2026-12-08",
      }),
    ];

    render(<PerformanceEquitySimulator calls={singleHighConvCalls} market="us" />);

    // Collapsed by default -> controls hidden
    expect(screen.queryByTestId("perf-sim-ledger")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-sim-ledger-controls"),
    ).not.toBeInTheDocument();

    // Expand ledger (3 rows) -> controls visible
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    expect(screen.getByTestId("perf-sim-ledger-controls")).toBeInTheDocument();

    // Switch to High Conv >= 4 (only 1 call matches) -> 1 row shown, controls hidden
    fireEvent.click(screen.getByTestId("perf-sim-subset-high_conviction"));
    expect(screen.getByTestId("perf-sim-ledger")).toBeInTheDocument();
    expect(getRowTickers()).toEqual(["NVDA"]);
    expect(
      screen.queryByTestId("perf-sim-ledger-controls"),
    ).not.toBeInTheDocument();
  });

  it("renders perf-sim-ledger-outcome-group only when both wins and losses exist, hiding it for all-wins and all-losses", () => {
    const allWinsCalls: PerformanceCall[] = [
      makeCall({
        id: 311,
        ticker: "NVDA",
        change_pct: 9.0,
        correct: true,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 312,
        ticker: "LLY",
        change_pct: 3.0,
        correct: true,
        created_at: "2026-12-06",
      }),
    ];
    const allLossesCalls: PerformanceCall[] = [
      makeCall({
        id: 313,
        ticker: "AMD",
        change_pct: -6.0,
        correct: false,
        created_at: "2026-12-01",
      }),
      makeCall({
        id: 314,
        ticker: "META",
        change_pct: -2.0,
        correct: false,
        created_at: "2026-12-06",
      }),
    ];

    const { rerender } = render(
      <PerformanceEquitySimulator calls={allWinsCalls} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    expect(screen.getByTestId("perf-sim-ledger-controls")).toBeInTheDocument();
    expect(screen.getByTestId("perf-sim-ledger-sort-group")).toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-sim-ledger-outcome-group"),
    ).not.toBeInTheDocument();

    // All losses -> sort group still shown, outcome group hidden
    rerender(<PerformanceEquitySimulator calls={allLossesCalls} market="us" />);
    expect(screen.getByTestId("perf-sim-ledger-sort-group")).toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-sim-ledger-outcome-group"),
    ).not.toBeInTheDocument();

    // Mixed wins/losses -> outcome group shown with accurate counts
    rerender(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    const outcomeGroup = screen.getByTestId("perf-sim-ledger-outcome-group");
    expect(outcomeGroup).toBeInTheDocument();
    expect(outcomeGroup).toHaveAttribute("role", "group");
    expect(outcomeGroup).toHaveAttribute(
      "aria-label",
      "Filter simulated calls by outcome",
    );
    expect(screen.getByTestId("perf-sim-ledger-filter-all")).toHaveTextContent(
      "All (5)",
    );
    expect(screen.getByTestId("perf-sim-ledger-filter-wins")).toHaveTextContent(
      "Wins (3)",
    );
    expect(
      screen.getByTestId("perf-sim-ledger-filter-losses"),
    ).toHaveTextContent("Losses (2)");
  });

  it("auto-disengages active outcome filter cleanly (zero setState-in-effect) when switching subset to an all-wins slice", () => {
    render(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    // Filter to Losses (2): AMD and META
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-losses"));
    expect(getRowTickers()).toEqual(["AMD", "META"]);

    // Switch subset to High Conv >= 4 (NVDA +12%, TSLA +8%, LLY +4% -> ALL WINS)
    fireEvent.click(screen.getByTestId("perf-sim-subset-high_conviction"));

    // Outcome group hides and all 3 winning rows appear immediately without empty trap
    expect(
      screen.queryByTestId("perf-sim-ledger-outcome-group"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("perf-sim-ledger-sort-group")).toBeInTheDocument();
    expect(getRowTickers()).toEqual(["LLY", "TSLA", "NVDA"]);

    // Verify zero setState calls inside useEffect in PerformanceEquitySimulator.tsx
    const simSource = fs.readFileSync(
      path.resolve(__dirname, "../components/PerformanceEquitySimulator.tsx"),
      "utf8",
    );
    const useEffectBlocks =
      simSource.match(/useEffect\s*\([\s\S]*?\n  \}\s*,/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });

  it("filters DOM rows cleanly on Wins (W) and Losses (L) clicks with brushed-gold active styling and playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    soundSpy.mockClear();

    const allBtn = screen.getByTestId("perf-sim-ledger-filter-all");
    const winsBtn = screen.getByTestId("perf-sim-ledger-filter-wins");
    const lossesBtn = screen.getByTestId("perf-sim-ledger-filter-losses");

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(winsBtn).toHaveAttribute("aria-pressed", "false");
    expect(lossesBtn).toHaveAttribute("aria-pressed", "false");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");
    expect(winsBtn.className).toContain("border-[var(--al-outline)]");
    expect(winsBtn.className).toContain("bg-[var(--al-surface-card)]");

    // Click Wins (3)
    fireEvent.click(winsBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(winsBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(winsBtn.className).toContain("bg-[#fef9eb]");
    expect(winsBtn.className).toContain("dark:bg-[#241d0c]");
    expect(getRowTickers()).toEqual(["LLY", "TSLA", "NVDA"]);

    // Click Losses (2)
    fireEvent.click(lossesBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(lossesBtn).toHaveAttribute("aria-pressed", "true");
    expect(winsBtn).toHaveAttribute("aria-pressed", "false");
    expect(lossesBtn.className).toContain("bg-[#fef9eb]");
    expect(lossesBtn.className).toContain("dark:text-[#f5d57a]");
    expect(getRowTickers()).toEqual(["AMD", "META"]);

    // Click All (5)
    fireEvent.click(allBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(getRowTickers()).toEqual(["AMD", "LLY", "TSLA", "META", "NVDA"]);
  });

  it("reorders rows and updates header caption when switching between Newest, Best %, and Worst %", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    soundSpy.mockClear();

    const newestBtn = screen.getByTestId("perf-sim-ledger-sort-newest");
    const bestBtn = screen.getByTestId("perf-sim-ledger-sort-best");
    const worstBtn = screen.getByTestId("perf-sim-ledger-sort-worst");
    const caption = screen.getByTestId("perf-sim-ledger-sort-caption");

    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(caption).toHaveTextContent("Newest first");
    expect(getRowTickers()).toEqual(["AMD", "LLY", "TSLA", "META", "NVDA"]);

    // Click Best %
    fireEvent.click(bestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(bestBtn).toHaveAttribute("aria-pressed", "true");
    expect(newestBtn).toHaveAttribute("aria-pressed", "false");
    expect(bestBtn.className).toContain("border-[var(--al-gold)]");
    expect(bestBtn.className).toContain("bg-[#fef9eb]");
    expect(bestBtn.className).toContain("dark:bg-[#241d0c]");
    expect(caption).toHaveTextContent("Best % first");
    expect(getRowTickers()).toEqual(["NVDA", "TSLA", "LLY", "META", "AMD"]);

    // Click Worst %
    fireEvent.click(worstBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(worstBtn).toHaveAttribute("aria-pressed", "true");
    expect(bestBtn).toHaveAttribute("aria-pressed", "false");
    expect(caption).toHaveTextContent("Worst % first");
    expect(getRowTickers()).toEqual(["AMD", "META", "LLY", "TSLA", "NVDA"]);

    // Click Newest
    fireEvent.click(newestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(caption).toHaveTextContent("Newest first");
    expect(getRowTickers()).toEqual(["AMD", "LLY", "TSLA", "META", "NVDA"]);
  });

  it("suppresses playDeskSound('tick') when clicking an already-active outcome filter or sort pill", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));
    soundSpy.mockClear();

    // Clicking already-active defaults fires 0 sounds
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-all"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-newest"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Wins fires 1 tick; clicking Wins again fires 0 additional ticks
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-wins"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-wins"));
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching to Best % fires 1 tick; clicking Best % again fires 0 additional ticks
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-best"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-best"));
    expect(soundSpy).toHaveBeenCalledTimes(2);

    // Switching to Worst % fires 1 tick; clicking Worst % again fires 0 additional ticks
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-worst"));
    expect(soundSpy).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-worst"));
    expect(soundSpy).toHaveBeenCalledTimes(3);
  });

  it("updates perf-sim-ledger-cap-note between 'Showing latest 12 of N' and 'Showing top 12 of M' and hides it when filtered rows <= 12", () => {
    // 16 mixed calls: 13 wins (TK01..TK13, +1%..+13%) + 3 losses (TK14..TK16, -2%, -6%, -10%)
    const sixteenCalls: PerformanceCall[] = Array.from({ length: 16 }, (_, i) => {
      const n = i + 1;
      const isWin = n <= 13;
      const changePct = isWin ? n : -((n - 13) * 4 - 2);
      return makeCall({
        id: 400 + n,
        ticker: `TK${String(n).padStart(2, "0")}`,
        direction: "BULLISH",
        conviction: 4,
        change_pct: changePct,
        excess_return_pct: isWin ? 1.5 : -2.0,
        correct: isWin,
        created_at: `2026-12-${String(n).padStart(2, "0")}`,
        market: "us",
      });
    });

    render(<PerformanceEquitySimulator calls={sixteenCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    // All (16) + Newest -> Showing latest 12 of 16
    expect(screen.getByTestId("perf-sim-ledger-cap-note")).toHaveTextContent(
      "Showing latest 12 of 16",
    );
    expect(getRowTickers()).toHaveLength(12);
    expect(getRowTickers()[0]).toBe("TK16");

    // All (16) + Best % -> Showing top 12 of 16, highest return (+13% TK13) first
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-best"));
    expect(screen.getByTestId("perf-sim-ledger-cap-note")).toHaveTextContent(
      "Showing top 12 of 16",
    );
    expect(getRowTickers()[0]).toBe("TK13");

    // All (16) + Worst % -> Showing top 12 of 16, worst return (-10% TK16) first
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-worst"));
    expect(screen.getByTestId("perf-sim-ledger-cap-note")).toHaveTextContent(
      "Showing top 12 of 16",
    );
    expect(getRowTickers()[0]).toBe("TK16");

    // Wins (13) + Worst % -> Showing top 12 of 13
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-wins"));
    expect(screen.getByTestId("perf-sim-ledger-cap-note")).toHaveTextContent(
      "Showing top 12 of 13",
    );
    expect(getRowTickers()[0]).toBe("TK01");

    // Wins (13) + Newest -> Showing latest 12 of 13
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-newest"));
    expect(screen.getByTestId("perf-sim-ledger-cap-note")).toHaveTextContent(
      "Showing latest 12 of 13",
    );
    expect(getRowTickers()[0]).toBe("TK13");

    // Losses (3) -> <= 12 so cap note disappears and all 3 losses render
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-losses"));
    expect(
      screen.queryByTestId("perf-sim-ledger-cap-note"),
    ).not.toBeInTheDocument();
    expect(getRowTickers()).toEqual(["TK16", "TK15", "TK14"]);
  });

  it("composes Losses + Worst % and Wins + Best % simultaneously alongside Est. Fees toggle", () => {
    render(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    // Compose Losses + Worst %: AMD (-7.5%) before META (-4.0%)
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-losses"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-worst"));

    expect(screen.getByTestId("perf-sim-ledger-sort-caption")).toHaveTextContent(
      "Worst % first · 20% slice · Net of Futu / Moomoo fees",
    );
    expect(getRowTickers()).toEqual(["AMD", "META"]);

    const ledger = screen.getByTestId("perf-sim-ledger");
    const lossReturns = within(ledger)
      .getAllByTestId("perf-sim-ledger-return")
      .map((el) => el.textContent);
    expect(lossReturns).toEqual(["-7.5%", "-4.0%"]);

    // Compose Wins + Best %: NVDA (+12.0%), TSLA (+8.0%), LLY (+4.0%)
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-wins"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-best"));
    expect(getRowTickers()).toEqual(["NVDA", "TSLA", "LLY"]);

    const winReturns = within(ledger)
      .getAllByTestId("perf-sim-ledger-return")
      .map((el) => el.textContent);
    expect(winReturns).toEqual(["+12.0%", "+8.0%", "+4.0%"]);
  });

  it("preserves 100% Hide $ privacy mask with zero $ or HK$ leaks across filtering and sorting in US and HKEX markets", () => {
    const hkMixedCalls: PerformanceCall[] = [
      makeCall({
        id: 501,
        ticker: "0700.HK",
        direction: "BULLISH",
        change_pct: 9.5,
        correct: true,
        created_at: "2026-12-01",
        market: "hk",
      }),
      makeCall({
        id: 502,
        ticker: "9988.HK",
        direction: "BULLISH",
        change_pct: -5.2,
        correct: false,
        created_at: "2026-12-04",
        market: "hk",
      }),
      makeCall({
        id: 503,
        ticker: "3690.HK",
        direction: "BEARISH",
        change_pct: -6.4,
        correct: true,
        created_at: "2026-12-08",
        market: "hk",
      }),
    ];

    const { rerender } = render(
      <PerformanceEquitySimulator calls={mixedUsCalls} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-fee-toggle"));
    fireEvent.click(screen.getByTestId("perf-sim-privacy-btn"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    const assertZeroMoneyLeak = () => {
      const ledger = screen.getByTestId("perf-sim-ledger");
      expect(ledger.textContent).not.toContain("$");
      expect(ledger.textContent).not.toContain("HK$");
      expect(ledger.innerHTML).not.toContain("$");
      expect(ledger.innerHTML).not.toContain("HK$");

      const pnls = within(ledger).getAllByTestId("perf-sim-ledger-pnl");
      const equities = within(ledger).getAllByTestId("perf-sim-ledger-equity");
      const returns = within(ledger).getAllByTestId("perf-sim-ledger-return");
      for (const el of pnls) {
        expect(el).toHaveTextContent("••••");
      }
      for (const el of equities) {
        expect(el).toHaveTextContent("Eq ••••");
      }
      for (const el of returns) {
        expect(el.textContent).toMatch(/[+-]\d+\.\d%/);
      }
    };

    // Cycle every filter & sort state in US mode
    assertZeroMoneyLeak();
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-wins"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-best"));
    assertZeroMoneyLeak();
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-losses"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-worst"));
    assertZeroMoneyLeak();
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-all"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-newest"));
    assertZeroMoneyLeak();

    // Switch to HKEX market with Hide $ still active
    rerender(<PerformanceEquitySimulator calls={hkMixedCalls} market="hk" />);
    assertZeroMoneyLeak();
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-wins"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-best"));
    expect(getRowTickers()).toEqual(["0700.HK", "3690.HK"]);
    assertZeroMoneyLeak();
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-losses"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-worst"));
    expect(getRowTickers()).toEqual(["9988.HK"]);
    assertZeroMoneyLeak();
  });

  it("applies print:hidden, al-print-hide, solid editorial surface, and mobile-safe min-w-0 max-w-full flex-wrap classes to ledger controls", () => {
    render(<PerformanceEquitySimulator calls={mixedUsCalls} market="us" />);
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    const controls = screen.getByTestId("perf-sim-ledger-controls");
    expect(controls).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
    );

    const outcomeGroup = screen.getByTestId("perf-sim-ledger-outcome-group");
    const sortGroup = screen.getByTestId("perf-sim-ledger-sort-group");

    expect(outcomeGroup).toHaveAttribute("role", "group");
    expect(outcomeGroup).toHaveAttribute(
      "aria-label",
      "Filter simulated calls by outcome",
    );
    expect(outcomeGroup).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort simulated calls");
    expect(sortGroup).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero .al-chip-btn on all ledger filter/sort pills, and zero literal checkmarks", () => {
    const { container } = render(
      <PerformanceEquitySimulator calls={mixedUsCalls} market="us" />,
    );
    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    const controls = screen.getByTestId("perf-sim-ledger-controls");
    const buttons = within(controls).getAllByRole("button");
    expect(buttons).toHaveLength(6);

    for (const btn of buttons) {
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
      expect(btn).toHaveAttribute("aria-pressed");
    }

    // Activate Wins + Best % and re-verify zero forbidden classes on active & inactive pills
    fireEvent.click(screen.getByTestId("perf-sim-ledger-filter-wins"));
    fireEvent.click(screen.getByTestId("perf-sim-ledger-sort-best"));
    for (const btn of within(controls).getAllByRole("button")) {
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
    }

    const ledger = screen.getByTestId("perf-sim-ledger");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(ledger.textContent).not.toContain("✓");

    const simSource = fs.readFileSync(
      path.resolve(__dirname, "../components/PerformanceEquitySimulator.tsx"),
      "utf8",
    );
    expect(simSource).not.toMatch(/\bal-glass\b/);
    expect(simSource).not.toMatch(/\bbackdrop-blur\b/);
  });
});
