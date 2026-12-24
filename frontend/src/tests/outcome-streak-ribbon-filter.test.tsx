/**
 * Track 172A (Cycle 172 — 157th Vitest Suite):
 * Unit & component tests for `OutcomeStreakRibbon` interactive outcome status
 * filter (`All` / `Hits` / `Misses` / `Pending`) and pure `filterOutcomeStreakCalls` helper.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  filterOutcomeStreakCalls,
  OutcomeStreakRibbon,
  type OutcomeStreakFilter,
} from "@/components/PerformanceCharts";
import type { PerformanceCall } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";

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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests for filterOutcomeStreakCalls (6 tests) ────────────────

describe("filterOutcomeStreakCalls", () => {
  it("returns a shallow non-mutating copy of all calls when filter is 'all'", () => {
    const result = filterOutcomeStreakCalls(MIXED_CALLS, "all");
    expect(result).toEqual(MIXED_CALLS);
    expect(result).not.toBe(MIXED_CALLS);
    expect(result.map((c) => c.ticker)).toEqual([
      "AAPL",
      "NVDA",
      "MSFT",
      "0700.HK",
    ]);
  });

  it("filters strictly to HIT calls (correct === true) when filter is 'hit'", () => {
    const withUnscored: PerformanceCall[] = [
      ...MIXED_CALLS,
      makeCall({
        id: 6,
        ticker: "META",
        correct: null,
        change_pct: 1.4,
      }),
    ];

    const hits = filterOutcomeStreakCalls(withUnscored, "hit");
    expect(hits.map((c) => c.ticker)).toEqual(["NVDA", "MSFT"]);
    expect(hits.every((c) => c.correct === true)).toBe(true);
  });

  it("filters strictly to MISS calls (correct === false) when filter is 'miss'", () => {
    const misses = filterOutcomeStreakCalls(MIXED_CALLS, "miss");
    expect(misses.map((c) => c.ticker)).toEqual(["0700.HK"]);
    expect(misses.every((c) => c.correct === false)).toBe(true);
  });

  it("filters to pending/unscored calls (correct == null) when filter is 'pending'", () => {
    const withUnscored: PerformanceCall[] = [
      ...MIXED_CALLS,
      makeCall({
        id: 6,
        ticker: "LLY",
        direction: "HOLD",
        change_pct: 0.7,
        correct: null,
        signal_card_id: 96,
      }),
    ];

    const pending = filterOutcomeStreakCalls(withUnscored, "pending");
    expect(pending.map((c) => c.ticker)).toEqual(["AAPL", "LLY"]);
    expect(pending.every((c) => c.correct == null)).toBe(true);
  });

  it("handles empty input arrays safely across all four filter modes", () => {
    const empty: readonly PerformanceCall[] = [];
    const modes: OutcomeStreakFilter[] = ["all", "hit", "miss", "pending"];

    for (const mode of modes) {
      const out = filterOutcomeStreakCalls(empty, mode);
      expect(out).toEqual([]);
      expect(out).not.toBe(empty);
    }
  });

  it("preserves caller input immutability across repeated filter transitions", () => {
    const frozen = Object.freeze([...MIXED_CALLS]);
    const snapshot = frozen.map((c) => c.id);

    expect(filterOutcomeStreakCalls(frozen, "hit")).toHaveLength(2);
    expect(filterOutcomeStreakCalls(frozen, "miss")).toHaveLength(1);
    expect(filterOutcomeStreakCalls(frozen, "pending")).toHaveLength(1);
    expect(filterOutcomeStreakCalls(frozen, "all")).toHaveLength(4);
    expect(frozen.map((c) => c.id)).toEqual(snapshot);
  });
});

// ── 2. Conditional Filter Bar Visibility & Styling (5 tests) ─────────────────

describe("OutcomeStreakRibbon conditional filter bar & styling", () => {
  it("hides the outcome filter bar when calls is empty (0 calls) or contains only 1 call", () => {
    const { rerender } = render(<OutcomeStreakRibbon calls={[]} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByTestId("streak-outcome-filter")).not.toBeInTheDocument();

    rerender(<OutcomeStreakRibbon calls={[MIXED_CALLS[1]]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByTestId("streak-outcome-filter")).not.toBeInTheDocument();
  });

  it("hides the outcome filter bar when all visible calls share a single outcome status", () => {
    const allHits = [
      makeCall({ id: 1, ticker: "NVDA", correct: true }),
      makeCall({ id: 2, ticker: "MSFT", correct: true }),
      makeCall({ id: 3, ticker: "LLY", correct: true }),
    ];
    const allMisses = [
      makeCall({ id: 4, ticker: "META", correct: false, change_pct: -2.5 }),
      makeCall({ id: 5, ticker: "TSLA", correct: false, change_pct: -4.1 }),
    ];
    const allPending = [
      makeCall({ id: 6, ticker: "AAPL", correct: null, change_pct: null }),
      makeCall({ id: 7, ticker: "AMZN", correct: null, change_pct: null }),
    ];

    const { rerender } = render(<OutcomeStreakRibbon calls={allHits} />);
    expect(screen.queryByTestId("streak-outcome-filter")).not.toBeInTheDocument();
    expect(screen.getByTestId("streak-hover-readout")).toHaveTextContent(
      "Latest 3 calls (newest first) · Hover to inspect",
    );

    rerender(<OutcomeStreakRibbon calls={allMisses} />);
    expect(screen.queryByTestId("streak-outcome-filter")).not.toBeInTheDocument();

    rerender(<OutcomeStreakRibbon calls={allPending} />);
    expect(screen.queryByTestId("streak-outcome-filter")).not.toBeInTheDocument();
  });

  it("hides the outcome filter bar when additional outcome statuses only exist beyond maxItems", () => {
    const calls = [
      makeCall({ id: 1, ticker: "NVDA", correct: true }),
      makeCall({ id: 2, ticker: "MSFT", correct: true }),
      makeCall({ id: 3, ticker: "AMD", correct: false, change_pct: -3.2 }),
      makeCall({ id: 4, ticker: "AAPL", correct: null, change_pct: null }),
    ];

    render(<OutcomeStreakRibbon calls={calls} maxItems={2} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByTestId("streak-outcome-filter")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 2 of 4")).toBeInTheDocument();
  });

  it("renders the filter bar with role='group', accurate counts, aria-pressed, and brushed-gold Light/Dark active styling", () => {
    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    const group = screen.getByTestId("streak-outcome-filter");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute("aria-label", "Filter recent call outcomes");
    expect(group.className).toContain("min-w-0");
    expect(group.className).toContain("max-w-full");
    expect(group.className).toContain("flex-wrap");

    const allBtn = within(group).getByTestId("streak-filter-all");
    const hitBtn = within(group).getByTestId("streak-filter-hit");
    const missBtn = within(group).getByTestId("streak-filter-miss");
    const pendingBtn = within(group).getByTestId("streak-filter-pending");

    expect(allBtn).toHaveTextContent("All (4)");
    expect(hitBtn).toHaveTextContent("Hits (2)");
    expect(missBtn).toHaveTextContent("Misses (1)");
    expect(pendingBtn).toHaveTextContent("Pending (1)");

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(hitBtn).toHaveAttribute("aria-pressed", "false");
    expect(missBtn).toHaveAttribute("aria-pressed", "false");
    expect(pendingBtn).toHaveAttribute("aria-pressed", "false");

    // Exact brushed-gold Light + Dark active pill styling
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");

    // Solid-editorial inactive pill styling + disabled utilities
    expect(hitBtn.className).toContain("border-[var(--al-outline)]");
    expect(hitBtn.className).toContain("bg-slate-50");
    expect(hitBtn.className).toContain("text-[var(--al-on-surface-muted)]");
    expect(hitBtn.className).toContain("dark:bg-[#0f172a]");
    expect(hitBtn.className).toContain("disabled:cursor-not-allowed");
    expect(hitBtn.className).toContain("disabled:opacity-45");
  });

  it("disables zero-count outcome pills cleanly and prevents clicks or sound playback on them", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const hitsAndMissesOnly: PerformanceCall[] = [
      makeCall({ id: 1, ticker: "NVDA", correct: true }),
      makeCall({ id: 2, ticker: "MSFT", correct: true }),
      makeCall({ id: 3, ticker: "AMD", correct: false, change_pct: -2.0 }),
    ];

    render(<OutcomeStreakRibbon calls={hitsAndMissesOnly} />);

    const pendingBtn = screen.getByTestId("streak-filter-pending");
    expect(pendingBtn).toHaveTextContent("Pending (0)");
    expect(pendingBtn).toBeDisabled();
    expect(pendingBtn).toHaveAttribute("aria-pressed", "false");
    expect(pendingBtn.className).toContain("disabled:cursor-not-allowed");
    expect(pendingBtn.className).toContain("disabled:opacity-45");

    fireEvent.click(pendingBtn);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("streak-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });
});

// ── 3. Interactive Filtering, Audio, Readout, Hover & Auto-Fallback (5 tests) ─

describe("OutcomeStreakRibbon interactive filtering behavior", () => {
  it("filters rendered role='listitem' tiles across Hits, Misses, Pending, and All while calling playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    // Initial All view: 4 tiles
    expect(screen.getAllByRole("listitem")).toHaveLength(4);

    // Filter -> Hits
    const hitBtn = screen.getByTestId("streak-filter-hit");
    fireEvent.click(hitBtn);
    expect(hitBtn).toHaveAttribute("aria-pressed", "true");
    expect(hitBtn.className).toContain("bg-[#fef9eb]");
    expect(hitBtn.className).toContain("dark:bg-[#241d0c]");
    expect(screen.getByTestId("streak-filter-all")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    const hitItems = screen.getAllByRole("listitem");
    expect(hitItems).toHaveLength(2);
    expect(hitItems.map((el) => el.textContent)).toEqual(["NVDA", "MSFT"]);
    expect(
      hitItems.every(
        (el) => el.querySelector("[data-outcome]")?.getAttribute("data-outcome") === "hit",
      ),
    ).toBe(true);

    // Filter -> Misses
    const missBtn = screen.getByTestId("streak-filter-miss");
    fireEvent.click(missBtn);
    expect(missBtn).toHaveAttribute("aria-pressed", "true");
    const missItems = screen.getAllByRole("listitem");
    expect(missItems).toHaveLength(1);
    expect(missItems[0]).toHaveTextContent("0700.HK");
    expect(
      missItems[0].querySelector("[data-outcome]")?.getAttribute("data-outcome"),
    ).toBe("miss");

    // Filter -> Pending
    const pendingBtn = screen.getByTestId("streak-filter-pending");
    fireEvent.click(pendingBtn);
    expect(pendingBtn).toHaveAttribute("aria-pressed", "true");
    const pendingItems = screen.getAllByRole("listitem");
    expect(pendingItems).toHaveLength(1);
    expect(pendingItems[0]).toHaveTextContent("AAPL");
    expect(
      pendingItems[0]
        .querySelector("[data-outcome]")
        ?.getAttribute("data-outcome"),
    ).toBe("pending");

    // Filter -> All
    const allBtn = screen.getByTestId("streak-filter-all");
    fireEvent.click(allBtn);
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);

    expect(soundSpy).toHaveBeenCalledTimes(4);
    expect(soundSpy).toHaveBeenNthCalledWith(1, "tick");
    expect(soundSpy).toHaveBeenNthCalledWith(2, "tick");
    expect(soundSpy).toHaveBeenNthCalledWith(3, "tick");
    expect(soundSpy).toHaveBeenNthCalledWith(4, "tick");
  });

  it("updates streak-hover-readout caption when filtered and restores exact default text on All", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    const readout = screen.getByTestId("streak-hover-readout");
    expect(readout).toHaveTextContent(
      "Latest 4 calls (newest first) · Hover to inspect",
    );

    fireEvent.click(screen.getByTestId("streak-filter-hit"));
    expect(readout).toHaveTextContent(
      "Showing 2 hit calls of 4 · Hover to inspect",
    );

    fireEvent.click(screen.getByTestId("streak-filter-miss"));
    expect(readout).toHaveTextContent(
      "Showing 1 miss call of 4 · Hover to inspect",
    );

    fireEvent.click(screen.getByTestId("streak-filter-pending"));
    expect(readout).toHaveTextContent(
      "Showing 1 pending call of 4 · Hover to inspect",
    );

    fireEvent.click(screen.getByTestId("streak-filter-all"));
    expect(readout).toHaveTextContent(
      "Latest 4 calls (newest first) · Hover to inspect",
    );
  });

  it("preserves /signals/[id] links, non-link spans, current-streak-badge, streak-tally, and streak-filter-badge while filtering", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <OutcomeStreakRibbon calls={MIXED_CALLS} activeFilterLabel="Core Desk" />,
    );

    // Filter to Hits -> /signals/[id] links remain clickable and summary badges are unchanged
    fireEvent.click(screen.getByTestId("streak-filter-hit"));
    expect(
      screen.getByRole("link", { name: "NVDA · BULLISH · +4.3% · HIT" }),
    ).toHaveAttribute("href", "/signals/99");
    expect(
      screen.getByRole("link", { name: "MSFT · BUY · +2.1% · HIT" }),
    ).toHaveAttribute("href", "/signals/98");
    expect(screen.getByTestId("current-streak-badge")).toHaveTextContent(
      "2 Hit streak",
    );
    expect(screen.getByTestId("streak-filter-badge")).toHaveTextContent(
      "Core Desk",
    );
    expect(screen.getByTestId("streak-tally")).toHaveTextContent("2 Hit");
    expect(screen.getByTestId("streak-tally")).toHaveTextContent("1 Miss");
    expect(screen.getByTestId("streak-tally")).toHaveTextContent("1 Pending");

    // Filter to Misses -> null signal_card_id tile renders as focusable span
    fireEvent.click(screen.getByTestId("streak-filter-miss"));
    const hkTile = screen.getByTitle("0700.HK · BEARISH · +1.8% · MISS");
    expect(hkTile.tagName.toLowerCase()).toBe("span");
    expect(hkTile).toHaveAttribute("tabIndex", "0");
    expect(screen.getByTestId("current-streak-badge")).toHaveTextContent(
      "2 Hit streak",
    );
    expect(screen.getByTestId("streak-tally")).toHaveTextContent("2 Hit");
    expect(screen.getByTestId("streak-tally")).toHaveTextContent("1 Miss");

    // Filter to Pending -> pending link preserved
    fireEvent.click(screen.getByTestId("streak-filter-pending"));
    expect(
      screen.getByRole("link", { name: "AAPL · BUY · PENDING" }),
    ).toHaveAttribute("href", "/signals/100");
  });

  it("updates streak-hover-readout on hover and keyboard focus of filtered tiles, and clears hover state on filter change", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    fireEvent.click(screen.getByTestId("streak-filter-hit"));
    const nvdaLink = screen.getByRole("link", {
      name: "NVDA · BULLISH · +4.3% · HIT",
    });
    const readout = screen.getByTestId("streak-hover-readout");

    // Mouse hover + leave
    fireEvent.mouseEnter(nvdaLink);
    expect(readout).toHaveTextContent(
      "NVDA · BULLISH · +4.3% · HIT · Dec 11, 2026",
    );
    fireEvent.mouseLeave(nvdaLink);
    expect(readout).toHaveTextContent(
      "Showing 2 hit calls of 4 · Hover to inspect",
    );

    // Keyboard focus on filtered tile, then switch filter directly without blur
    fireEvent.focus(nvdaLink);
    expect(readout).toHaveTextContent(
      "NVDA · BULLISH · +4.3% · HIT · Dec 11, 2026",
    );
    fireEvent.click(screen.getByTestId("streak-filter-miss"));
    expect(readout).toHaveTextContent(
      "Showing 1 miss call of 4 · Hover to inspect",
    );

    // Keyboard focus on non-link Miss span updates readout cleanly
    const hkTile = screen.getByTitle("0700.HK · BEARISH · +1.8% · MISS");
    fireEvent.focus(hkTile);
    expect(readout).toHaveTextContent(
      "0700.HK · BEARISH · +1.8% · MISS · Dec 9, 2026",
    );
    fireEvent.blur(hkTile);
    expect(readout).toHaveTextContent(
      "Showing 1 miss call of 4 · Hover to inspect",
    );
  });

  it("auto-falls back cleanly to 'all' via derivation when calls prop updates and drops the selected status", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(<OutcomeStreakRibbon calls={MIXED_CALLS} />);

    // Select Misses (1)
    fireEvent.click(screen.getByTestId("streak-filter-miss"));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByTestId("streak-filter-miss")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Parent prop changes to Hits + Pending only (0 Misses, 2 distinct statuses)
    const withoutMisses: PerformanceCall[] = [
      makeCall({ id: 20, ticker: "NVDA", correct: true, change_pct: 5.0 }),
      makeCall({ id: 21, ticker: "AAPL", correct: null, change_pct: null }),
    ];
    rerender(<OutcomeStreakRibbon calls={withoutMisses} />);

    // Automatically falls back to "all" with both tiles visible and Misses disabled
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByTestId("streak-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("streak-filter-all").className).toContain(
      "bg-[#fef9eb]",
    );
    expect(screen.getByTestId("streak-filter-miss")).toBeDisabled();
    expect(screen.getByTestId("streak-filter-miss")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("streak-hover-readout")).toHaveTextContent(
      "Latest 2 calls (newest first) · Hover to inspect",
    );

    // Parent prop changes to single-status list -> filter bar hides cleanly and shows all items
    const onlyHits: PerformanceCall[] = [
      makeCall({ id: 30, ticker: "NVDA", correct: true }),
      makeCall({ id: 31, ticker: "MSFT", correct: true }),
    ];
    rerender(<OutcomeStreakRibbon calls={onlyHits} />);
    expect(screen.queryByTestId("streak-outcome-filter")).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByTestId("streak-hover-readout")).toHaveTextContent(
      "Latest 2 calls (newest first) · Hover to inspect",
    );
  });
});

// ── 4. Editorial DOM & Static Source Guards (2 tests) ────────────────────────

describe("OutcomeStreakRibbon editorial DOM & static source guards", () => {
  it("enforces mobile-safe flex-wrap layout, zero duplicate checkmarks, and zero .al-glass / backdrop-blur in DOM", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <OutcomeStreakRibbon calls={MIXED_CALLS} activeFilterLabel="US Book" />,
    );
    fireEvent.click(screen.getByTestId("streak-filter-hit"));

    const ribbon = screen.getByTestId("outcome-streak-ribbon");
    expect(ribbon.className).toContain("min-w-0");
    expect(ribbon.className).toContain("max-w-full");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.textContent).not.toContain("✓");
  });

  it("confirms zero .al-glass, zero backdrop-blur, and zero useEffect inside OutcomeStreakRibbon in PerformanceCharts.tsx", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/PerformanceCharts.tsx"),
      "utf8",
    );

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    const ribbonStart = source.indexOf("export function OutcomeStreakRibbon(");
    expect(ribbonStart).toBeGreaterThan(-1);
    const ribbonSource = source.slice(ribbonStart);
    expect(ribbonSource).not.toMatch(/\buseEffect\s*\(/);
  });
});
