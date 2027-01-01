/**
 * Cycle 192 — Track 192C (215th Vitest Suite):
 * Unit & component tests for `OutcomeStreakRibbon` Conditional Ticker Search
 * (including HKEX numeric shorthand & mobile 390x844 stacking), graceful
 * empty search state with 1-click Reset Filters, and 1-click `Copy Streak`
 * Markdown export in `PerformanceCharts.tsx`.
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
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildOutcomeStreakMarkdown,
  filterOutcomeStreakByQuery,
  filterOutcomeStreakCalls,
  OutcomeStreakRibbon,
  type OutcomeStreakMarkdownInput,
} from "@/components/PerformanceCharts";
import type { PerformanceCall } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

function makeCall(overrides: Partial<PerformanceCall> = {}): PerformanceCall {
  return {
    id: 1,
    source: "house",
    ticker: "NVDA",
    agent_name: null,
    direction: "BULLISH",
    conviction: 4,
    change_pct: 4.3,
    excess_return_pct: 2.1,
    correct: true,
    created_at: "2026-12-11",
    signal_card_id: 42,
    market: "us",
    ...overrides,
  };
}

const MIXED_CALLS: PerformanceCall[] = [
  makeCall({
    id: 10,
    ticker: "AAPL",
    direction: "BUY",
    change_pct: null,
    correct: null,
    signal_card_id: 100,
    created_at: "2026-12-12",
  }),
  makeCall({
    id: 9,
    ticker: "NVDA",
    direction: "BULLISH",
    change_pct: 4.3,
    correct: true,
    signal_card_id: 99,
    created_at: "2026-12-11",
  }),
  makeCall({
    id: 8,
    ticker: "MSFT",
    direction: "BUY",
    change_pct: 2.1,
    correct: true,
    signal_card_id: 98,
    created_at: "2026-12-10",
  }),
  makeCall({
    id: 7,
    ticker: "0700.HK",
    direction: "BEARISH",
    change_pct: 1.8,
    correct: false,
    signal_card_id: null,
    created_at: "2026-12-09",
    market: "hk",
  }),
];

const EXTENDED_CALLS: PerformanceCall[] = [
  ...MIXED_CALLS,
  makeCall({
    id: 6,
    ticker: "0005.HK",
    direction: "BULLISH",
    change_pct: 3.6,
    correct: true,
    signal_card_id: 96,
    created_at: "2026-12-08",
    market: "hk",
  }),
  makeCall({
    id: 5,
    ticker: "0388.HK",
    direction: "BEARISH",
    change_pct: -2.9,
    correct: true,
    signal_card_id: 95,
    created_at: "2026-12-07",
    market: "hk",
  }),
  makeCall({
    id: 4,
    ticker: "0007.HK",
    direction: "BULLISH",
    change_pct: -1.4,
    correct: false,
    signal_card_id: 94,
    created_at: "2026-12-06",
    market: "hk",
  }),
  makeCall({
    id: 3,
    ticker: "BRK.B",
    direction: "BUY",
    change_pct: 1.2,
    correct: true,
    signal_card_id: 93,
    created_at: "2026-12-05",
    market: "us",
  }),
];

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests: filterOutcomeStreakByQuery (5 tests) ─────────────────

describe("filterOutcomeStreakByQuery — ticker substring & HKEX shorthand", () => {
  it("returns a fresh shallow non-mutating copy when query is empty or whitespace-only", () => {
    const frozen = Object.freeze([...MIXED_CALLS]);
    const emptyRes = filterOutcomeStreakByQuery(frozen, "");
    const blankRes = filterOutcomeStreakByQuery(frozen, "   \t\n  ");

    expect(emptyRes).toEqual(MIXED_CALLS);
    expect(emptyRes).not.toBe(frozen);
    expect(blankRes).toEqual(MIXED_CALLS);
    expect(blankRes).not.toBe(frozen);
  });

  it("matches trimmed case-insensitive US and dotted substrings and skips blank tickers safely", () => {
    const withBlank = [
      ...EXTENDED_CALLS,
      makeCall({ id: 99, ticker: "" }),
      makeCall({ id: 98, ticker: undefined as unknown as string }),
    ];

    expect(
      filterOutcomeStreakByQuery(withBlank, "  nvda ").map((c) => c.ticker),
    ).toEqual(["NVDA"]);
    expect(
      filterOutcomeStreakByQuery(withBlank, "nv").map((c) => c.ticker),
    ).toEqual(["NVDA"]);
    expect(
      filterOutcomeStreakByQuery(withBlank, "brk.b").map((c) => c.ticker),
    ).toEqual(["BRK.B"]);
    expect(
      filterOutcomeStreakByQuery(withBlank, ".hk").map((c) => c.ticker),
    ).toEqual(["0700.HK", "0005.HK", "0388.HK", "0007.HK"]);
  });

  it("matches canonical HKEX numeric shorthand (1–4 significant digits, .hk, HKEX:) including unpadded call tickers", () => {
    for (const q of [
      "700",
      "0700",
      "00700",
      "700.hk",
      "0700.HK",
      "HKEX:700",
      "hkex: 0700",
      "HKEX:00700.hk",
    ]) {
      expect(
        filterOutcomeStreakByQuery(EXTENDED_CALLS, q).map((c) => c.ticker),
        `query "${q}" should resolve cleanly to 0700.HK`,
      ).toEqual(["0700.HK"]);
    }

    expect(
      filterOutcomeStreakByQuery(EXTENDED_CALLS, "5").map((c) => c.ticker),
    ).toEqual(["0005.HK"]);
    expect(
      filterOutcomeStreakByQuery(EXTENDED_CALLS, "HKEX:388").map(
        (c) => c.ticker,
      ),
    ).toEqual(["0388.HK"]);

    // Unpadded HKEX call ticker ("700.HK") also matches canonical "0700" and "HKEX:700"
    const unpadded = [makeCall({ id: 40, ticker: "700.HK", market: "hk" })];
    expect(filterOutcomeStreakByQuery(unpadded, "0700")).toHaveLength(1);
    expect(filterOutcomeStreakByQuery(unpadded, "HKEX:700")).toHaveLength(1);
  });

  it("never false-matches '007' or '007.HK' to '0700.HK' and rejects out-of-range numeric queries", () => {
    // With 0007.HK present, "007" and "007.HK" match 0007.HK ONLY, never 0700.HK
    for (const q of ["007", "007.HK", "007.hk", "HKEX:007"]) {
      const matched = filterOutcomeStreakByQuery(EXTENDED_CALLS, q);
      expect(matched.map((c) => c.ticker)).toEqual(["0007.HK"]);
      expect(matched.some((c) => c.ticker === "0700.HK")).toBe(false);
    }

    // Without 0007.HK in calls, "007" and "007.HK" return [] instead of matching 0700.HK
    const without0007 = EXTENDED_CALLS.filter((c) => c.ticker !== "0007.HK");
    expect(filterOutcomeStreakByQuery(without0007, "007")).toEqual([]);
    expect(filterOutcomeStreakByQuery(without0007, "007.HK")).toEqual([]);

    // Zero-only or >4 significant digits do not falsely normalize
    expect(filterOutcomeStreakByQuery(EXTENDED_CALLS, "0000")).toEqual([]);
    expect(filterOutcomeStreakByQuery(EXTENDED_CALLS, "12345")).toEqual([]);
  });

  it("composes cleanly with filterOutcomeStreakCalls without mutating frozen inputs", () => {
    const frozen = Object.freeze(
      EXTENDED_CALLS.map((c) => Object.freeze({ ...c })),
    );
    const snapshot = frozen.map((c) => ({ ...c }));

    const hkHits = filterOutcomeStreakByQuery(
      filterOutcomeStreakCalls(frozen, "hit"),
      ".hk",
    );
    expect(hkHits.map((c) => c.ticker)).toEqual(["0005.HK", "0388.HK"]);

    const hkMissTencent = filterOutcomeStreakByQuery(
      filterOutcomeStreakCalls(frozen, "miss"),
      "700",
    );
    expect(hkMissTencent.map((c) => c.ticker)).toEqual(["0700.HK"]);

    // Contradictory combination -> []
    expect(
      filterOutcomeStreakByQuery(
        filterOutcomeStreakCalls(frozen, "hit"),
        "700",
      ),
    ).toEqual([]);

    expect(frozen).toEqual(snapshot);
  });
});

// ── 2. Pure Unit Tests: buildOutcomeStreakMarkdown (5 tests) ─────────────────

describe("buildOutcomeStreakMarkdown — receipt formatting & sanitization", () => {
  it("returns an empty string when calls array is empty", () => {
    expect(
      buildOutcomeStreakMarkdown({
        calls: [],
        streakText: "No scored streak yet",
      }),
    ).toBe("");
  });

  it("emits heading, metadata bullets, and clean 4-column table with signed moves and dash fallbacks", () => {
    const calls: PerformanceCall[] = [
      makeCall({
        id: 1,
        ticker: "NVDA",
        direction: "bullish",
        change_pct: 4.3,
        correct: true,
      }),
      makeCall({
        id: 2,
        ticker: "META",
        direction: "BEARISH",
        change_pct: -2.5,
        correct: false,
      }),
      makeCall({
        id: 3,
        ticker: "AAPL",
        direction: null,
        change_pct: null,
        correct: null,
      }),
      makeCall({
        id: 4,
        ticker: "MSFT",
        direction: "BUY",
        change_pct: 0,
        correct: true,
      }),
    ];

    const md = buildOutcomeStreakMarkdown({
      calls,
      streakText: "2 Hit streak",
    });

    expect(md).toContain("# MarketPulse Outcome Streak Receipt");
    expect(md).toContain("- **Current Streak:** 2 Hit streak");
    expect(md).toContain("- **Scope / Filter:** All Outcomes (4 calls)");
    expect(md).toContain("- **Tally:** 2 Hit · 1 Miss · 1 Pending");
    expect(md).toContain("| Ticker | Direction | 5d Move | Outcome |");
    expect(md).toContain("| --- | --- | --- | --- |");
    expect(md).toContain("| NVDA | BULLISH | +4.3% | HIT |");
    expect(md).toContain("| META | BEARISH | -2.5% | MISS |");
    expect(md).toContain("| AAPL | — | — | PENDING |");
    expect(md).toContain("| MSFT | BUY | 0.0% | HIT |");
  });

  it("includes activeFilterLabel, outcomeFilter, query, and singular/plural call counts accurately", () => {
    const singleInput: OutcomeStreakMarkdownInput = {
      calls: [MIXED_CALLS[3]],
      streakText: "1 Miss streak",
      activeFilterLabel: "HKEX Desk",
      outcomeFilter: "miss",
      query: "700",
    };

    const md = buildOutcomeStreakMarkdown(singleInput);
    expect(md).toContain("- **Current Streak:** 1 Miss streak");
    expect(md).toContain(
      "- **Scope / Filter:** HKEX Desk · Misses Only · Search: `700` (1 call)",
    );
    expect(md).toContain("- **Tally:** 0 Hit · 1 Miss · 0 Pending");
    expect(md).toContain("| 0700.HK | BEARISH | +1.8% | MISS |");
  });

  it("escapes pipes and collapses newlines in cells/metadata cleanly and emits zero dollar amounts", () => {
    const dirtyCalls: PerformanceCall[] = [
      makeCall({
        id: 50,
        ticker: "NVDA|A\nB",
        direction: "BULLISH|BUY\r\nFAST",
        change_pct: 5.2,
        correct: true,
      }),
    ];

    const md = buildOutcomeStreakMarkdown({
      calls: dirtyCalls,
      streakText: "1 Hit\nstreak",
      activeFilterLabel: "Core\nDesk",
      outcomeFilter: "hit",
      query: "NV`DA\n",
    });

    expect(md).toContain("- **Current Streak:** 1 Hit streak");
    expect(md).toContain(
      "- **Scope / Filter:** Core Desk · Hits Only · Search: `NVDA` (1 call)",
    );
    expect(md).toContain("| NVDA\\|A B | BULLISH\\|BUY FAST | +5.2% | HIT |");
    expect(md).not.toMatch(/HK\$|\$/);

    // Every table row stays on a single line
    const tableLines = md
      .split("\n")
      .filter((line) => line.startsWith("|"));
    expect(tableLines).toHaveLength(3);
  });

  it("classifies unscored calls (correct: null with finite move) cleanly and never mutates frozen input", () => {
    const unscored = Object.freeze([
      Object.freeze(
        makeCall({
          id: 77,
          ticker: "LLY",
          direction: "HOLD",
          change_pct: 0.7,
          correct: null,
        }),
      ),
    ]);

    const md = buildOutcomeStreakMarkdown({
      calls: unscored,
      streakText: "",
      outcomeFilter: "pending",
    });

    expect(md).toContain("- **Current Streak:** No scored streak yet");
    expect(md).toContain("- **Scope / Filter:** Pending Only (1 call)");
    expect(md).toContain("- **Tally:** 0 Hit · 0 Miss · 1 Pending");
    expect(md).toContain("| LLY | HOLD | +0.7% | UNSCORED |");
    expect(unscored[0].ticker).toBe("LLY");
  });
});

// ── 3. Component Tests: Conditional Search, Stacking & Empty State (5 tests) ─

describe("OutcomeStreakRibbon — conditional ticker search, mobile stacking & empty state", () => {
  it("renders search ONLY when visible.length >= 4 (even for single-status lists) and auto-disengages query when visible shrinks below 4", () => {
    // 3 calls -> search hidden
    const { rerender } = render(
      <OutcomeStreakRibbon calls={MIXED_CALLS.slice(0, 3)} />,
    );
    expect(
      screen.queryByTestId("streak-ticker-search-input"),
    ).not.toBeInTheDocument();

    // 4 calls capped to maxItems=3 -> visible.length === 3 -> search hidden
    rerender(<OutcomeStreakRibbon calls={MIXED_CALLS} maxItems={3} />);
    expect(
      screen.queryByTestId("streak-ticker-search-input"),
    ).not.toBeInTheDocument();

    // 4 single-status calls -> search renders without showing outcome filter group
    const fourHits = [
      makeCall({ id: 1, ticker: "NVDA", correct: true }),
      makeCall({ id: 2, ticker: "MSFT", correct: true }),
      makeCall({ id: 3, ticker: "LLY", correct: true }),
      makeCall({ id: 4, ticker: "AAPL", correct: true }),
    ];
    rerender(<OutcomeStreakRibbon calls={fourHits} />);
    expect(screen.getByTestId("streak-controls-bar")).toBeInTheDocument();
    expect(
      screen.queryByTestId("streak-outcome-filter"),
    ).not.toBeInTheDocument();
    const searchInput = screen.getByTestId("streak-ticker-search-input");
    expect(searchInput).toBeInTheDocument();

    // Type a query that matches only AAPL, then shrink calls prop to 2 non-AAPL calls
    fireEvent.change(searchInput, { target: { value: "AAPL" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);

    rerender(<OutcomeStreakRibbon calls={fourHits.slice(0, 2)} />);
    expect(
      screen.queryByTestId("streak-ticker-search-input"),
    ).not.toBeInTheDocument();
    // Query auto-disengages via derivation -> both NVDA & MSFT show immediately (no empty trap)
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items.map((el) => el.textContent)).toEqual(["NVDA", "MSFT"]);
  });

  it("filters tiles live on US tickers and HKEX shorthands without false-matching '007' to '0700.HK', preserving links & hover readout", () => {
    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    const searchInput = screen.getByTestId("streak-ticker-search-input");
    const readout = screen.getByTestId("streak-hover-readout");

    // HKEX shorthand "HKEX:700" -> 0700.HK
    fireEvent.change(searchInput, { target: { value: "HKEX:700" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("0700.HK");
    expect(readout).toHaveTextContent(
      'Showing 1 match for "HKEX:700" of 4 · Hover to inspect',
    );

    // "00700" -> 0700.HK
    fireEvent.change(searchInput, { target: { value: "00700" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("0700.HK");

    // "007" & "007.HK" must NOT match 0700.HK -> graceful empty state
    fireEvent.change(searchInput, { target: { value: "007" } });
    expect(screen.getByTestId("streak-search-empty")).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "007.HK" } });
    expect(screen.getByTestId("streak-search-empty")).toBeInTheDocument();

    // US substring "nv" -> NVDA link intact & hover updates readout
    fireEvent.change(searchInput, { target: { value: "nv" } });
    const nvdaLink = screen.getByRole("link", {
      name: "NVDA · BULLISH · +4.3% · HIT",
    });
    expect(nvdaLink).toHaveAttribute("href", "/signals/99");
    fireEvent.mouseEnter(nvdaLink);
    expect(readout).toHaveTextContent(
      "NVDA · BULLISH · +4.3% · HIT · Dec 11, 2026",
    );
  });

  it("shows Clear button only when non-empty and clears search on Clear click or Escape key with playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    const searchInput = screen.getByTestId("streak-ticker-search-input");
    expect(
      screen.queryByTestId("streak-ticker-search-clear"),
    ).not.toBeInTheDocument();

    // Escape when already empty does not emit sound
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(soundSpy).not.toHaveBeenCalled();

    // Typing reveals Clear button
    fireEvent.change(searchInput, { target: { value: "700" } });
    const clearBtn = screen.getByTestId("streak-ticker-search-clear");
    expect(clearBtn).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);

    // Clicking Clear resets query, restores all 4 tiles, plays tick
    fireEvent.click(clearBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(searchInput).toHaveValue("");
    expect(
      screen.queryByTestId("streak-ticker-search-clear"),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);

    // Pressing Escape when non-empty clears query and plays tick
    fireEvent.change(searchInput, { target: { value: "MSFT" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(searchInput).toHaveValue("");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });

  it("composes outcome filter + search, shows graceful empty state hiding Copy Streak, and restores all tiles on Reset Filters", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    // Select Hits (NVDA, MSFT) then search "700" (0700.HK is a Miss) -> 0 matches
    fireEvent.click(screen.getByTestId("streak-filter-hit"));
    fireEvent.change(screen.getByTestId("streak-ticker-search-input"), {
      target: { value: "700" },
    });
    soundSpy.mockClear();

    const emptyState = screen.getByTestId("streak-search-empty");
    expect(emptyState).toBeInTheDocument();
    expect(emptyState).toHaveAttribute("role", "status");
    expect(emptyState).toHaveTextContent("700");
    expect(emptyState).toHaveTextContent("Hits");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByTestId("streak-copy-btn")).not.toBeInTheDocument();

    // 1-click Reset Filters clears searchQuery + resets statusFilter to "all" + plays tick
    const resetBtn = screen.getByTestId("streak-search-reset-btn");
    expect(resetBtn).toHaveTextContent("Reset Filters");
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(screen.getByTestId("streak-ticker-search-input")).toHaveValue("");
    expect(screen.getByTestId("streak-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.queryByTestId("streak-search-empty"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("streak-copy-btn")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });

  it("enforces mobile 390x844 vertical stacking classes on streak-controls-bar and full-width search wrapper plus print:hidden", () => {
    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    const controlsBar = screen.getByTestId("streak-controls-bar");
    expect(controlsBar).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "flex-col",
      "gap-2",
      "sm:flex-row",
      "sm:flex-wrap",
      "sm:items-center",
      "sm:justify-between",
      "min-w-0",
      "max-w-full",
    );

    const searchInput = screen.getByTestId("streak-ticker-search-input");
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

    // Both filter group and search wrapper are children of streak-controls-bar
    expect(
      within(controlsBar).getByTestId("streak-outcome-filter"),
    ).toBeInTheDocument();
    expect(
      within(controlsBar).getByTestId("streak-ticker-search-input"),
    ).toBeInTheDocument();
  });
});

// ── 4. Component Tests: Copy Streak Export & Guardrails (5 tests) ────────────

describe("OutcomeStreakRibbon — 1-click Copy Streak Markdown & editorial guardrails", () => {
  it("renders Copy Streak print:hidden, copies Markdown, plays complete, flips to solid emerald single-SVG Copied Streak, and resets at 2000ms", async () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    const copyBtn = screen.getByTestId("streak-copy-btn");
    expect(copyBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Streak");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      buildOutcomeStreakMarkdown({
        calls: MIXED_CALLS,
        streakText: "2 Hit streak",
        activeFilterLabel: undefined,
        outcomeFilter: "all",
        query: "",
      }),
    );
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("complete");

    // Solid emerald confirmation with single <Check /> SVG and ZERO literal checkmark
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied Streak");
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

    // Persists just before 2000ms, then reverts cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied Streak");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Streak");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
  });

  it("exports the exact active filtered + searched slice via Copy Streak with activeFilterLabel and zero dollar amounts", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <OutcomeStreakRibbon
        calls={EXTENDED_CALLS}
        activeFilterLabel="HKEX + US Core"
      />,
    );

    // Narrow to Hits + ".hk" (0005.HK & 0388.HK)
    fireEvent.click(screen.getByTestId("streak-filter-hit"));
    fireEvent.change(screen.getByTestId("streak-ticker-search-input"), {
      target: { value: ".hk" },
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("streak-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("# MarketPulse Outcome Streak Receipt");
    expect(md).toContain(
      "- **Scope / Filter:** HKEX + US Core · Hits Only · Search: `.hk` (2 calls)",
    );
    expect(md).toContain("- **Tally:** 2 Hit · 0 Miss · 0 Pending");
    expect(md).toContain("| 0005.HK | BULLISH | +3.6% | HIT |");
    expect(md).toContain("| 0388.HK | BEARISH | -2.9% | HIT |");
    expect(md).not.toContain("NVDA");
    expect(md).not.toContain("0700.HK");
    expect(md).not.toMatch(/HK\$|\$/);
  });

  it("handles clipboard returning false or rejecting gracefully without throwing, flipping state, or playing sound", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard permission denied"));

    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);
    const copyBtn = screen.getByTestId("streak-copy-btn");

    // 1. Resolves false
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Streak");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(soundSpy).not.toHaveBeenCalled();

    // 2. Rejects with Error
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(copyBtn).toHaveTextContent("Copy Streak");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("cleans up the pending 2000ms reset timer on unmount and ignores late async clipboard resolution after unmount", async () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    // Case 1: unmount while 2000ms timer is armed -> clearTimeout invoked
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValueOnce(true);
    const { unmount } = render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    await act(async () => {
      fireEvent.click(screen.getByTestId("streak-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("streak-copy-btn")).toHaveTextContent(
      "Copied Streak",
    );

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();

    // Case 2: unmount while clipboard Promise is still pending -> late resolve is no-op
    let resolveDeferred: ((value: boolean) => void) | null = null;
    vi.spyOn(tearSheet, "copyTextToClipboard").mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          resolveDeferred = resolve;
        }),
    );
    soundSpy.mockClear();

    const second = render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);
    fireEvent.click(screen.getByTestId("streak-copy-btn"));
    second.unmount();

    await act(async () => {
      resolveDeferred?.(true);
      await Promise.resolve();
    });
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("enforces strict zero forbidden glass/blur tokens, zero setState in useEffect, brushed-gold Reset Filters styling, and zero literal checkmarks", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/PerformanceCharts.tsx"),
      "utf8",
    );

    expect(source).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(source).not.toContain(FORBIDDEN_BLUR_TOKEN);

    const effectMatches =
      source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectMatches) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    const { container } = render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);
    fireEvent.change(screen.getByTestId("streak-ticker-search-input"), {
      target: { value: "NO_MATCH_TICKER" },
    });

    const resetBtn = screen.getByTestId("streak-search-reset-btn");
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
