/**
 * Track 173A — 160th Vitest Suite: `AccuracyStats` 3-Lens Signal-Type Sort
 * (`Default` / `Accuracy %` / `Volume`), Deterministic Tie-Break Sorting,
 * Backward-Compatible Markdown Sync & Solid Museum-Editorial Craft Guards.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AccuracyStatsDisplay,
  buildAccuracyStatsMarkdown,
  sortAccuracyBySignalType,
  type AccuracySignalTypeEntry,
  type AccuracySignalTypeSortMode,
} from "@/components/AccuracyStats";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type { AccuracyStats } from "@/types/api";

function makeStats(overrides: Partial<AccuracyStats> = {}): AccuracyStats {
  return {
    total: 42,
    checked: 34,
    unchecked: 8,
    direction_correct: 25,
    direction_incorrect: 9,
    direction_accuracy_pct: 73.5,
    avg_absolute_error_pct: 1.92,
    by_signal_type: {
      catalyst: { total: 4, correct: 0, accuracy_pct: null },
      macro: { total: 14, correct: 9, accuracy_pct: 64.3 },
      technical: { total: 6, correct: 5, accuracy_pct: 83.3 },
      earnings: { total: 10, correct: 8, accuracy_pct: 80.0 },
      sentiment: { total: 8, correct: 6, accuracy_pct: 80.0 },
    },
    ...overrides,
  };
}

function getRenderedSignalTypeOrder(): string[] {
  const card = screen.getByTestId("accuracy-stats-by-type-card");
  const rows = within(card).getAllByRole("row").slice(1);
  return rows.map((row) => row.querySelector("td")?.textContent?.trim() ?? "");
}

function extractSignalTypeMarkdownRows(markdown: string): string[] {
  const marker = "| Signal Type | Total | Correct | Accuracy |\n| --- | --- | --- | --- |\n";
  const idx = markdown.indexOf(marker);
  if (idx === -1) return [];
  return markdown
    .slice(idx + marker.length)
    .split("\n")
    .filter((line) => line.startsWith("| "));
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. Pure sortAccuracyBySignalType Helper (6 tests) ────────────────────────

describe("sortAccuracyBySignalType", () => {
  it("preserves exact original input order in default mode and returns a fresh array copy", () => {
    const entries: AccuracySignalTypeEntry[] = [
      ["catalyst", { total: 2, correct: 0, accuracy_pct: null }],
      ["macro", { total: 18, correct: 9, accuracy_pct: 50.0 }],
      ["earnings", { total: 6, correct: 5, accuracy_pct: 83.3 }],
    ];

    const result = sortAccuracyBySignalType(entries, "default");

    expect(result).not.toBe(entries);
    expect(result.map(([type]) => type)).toEqual([
      "catalyst",
      "macro",
      "earnings",
    ]);
  });

  it("sorts descending by accuracy_pct in accuracy mode with null and non-finite values strictly last", () => {
    const entries: AccuracySignalTypeEntry[] = [
      ["pending_null", { total: 9, correct: 0, accuracy_pct: null }],
      ["zero_pct", { total: 4, correct: 0, accuracy_pct: 0 }],
      ["nan_pct", { total: 7, correct: 0, accuracy_pct: Number.NaN }],
      ["mid_pct", { total: 5, correct: 3, accuracy_pct: 60.0 }],
      ["inf_pct", { total: 12, correct: 0, accuracy_pct: Number.POSITIVE_INFINITY }],
      ["top_pct", { total: 3, correct: 3, accuracy_pct: 100.0 }],
      ["neg_inf_pct", { total: 1, correct: 0, accuracy_pct: Number.NEGATIVE_INFINITY }],
    ];

    const result = sortAccuracyBySignalType(entries, "accuracy");

    expect(result.map(([type]) => type)).toEqual([
      "top_pct",
      "mid_pct",
      "zero_pct",
      "inf_pct",
      "pending_null",
      "nan_pct",
      "neg_inf_pct",
    ]);
  });

  it("tie-breaks equal accuracy_pct by total descending, then original input index", () => {
    const entries: AccuracySignalTypeEntry[] = [
      ["alpha", { total: 4, correct: 3, accuracy_pct: 75.0 }],
      ["beta", { total: 12, correct: 9, accuracy_pct: 75.0 }],
      ["gamma", { total: 12, correct: 9, accuracy_pct: 75.0 }],
      ["delta", { total: 3, correct: 0, accuracy_pct: null }],
      ["epsilon", { total: 8, correct: 0, accuracy_pct: null }],
      ["zeta", { total: 8, correct: 0, accuracy_pct: null }],
    ];

    const result = sortAccuracyBySignalType(entries, "accuracy");

    expect(result.map(([type]) => type)).toEqual([
      "beta",
      "gamma",
      "alpha",
      "epsilon",
      "zeta",
      "delta",
    ]);
  });

  it("sorts descending by total in volume mode, tie-breaking by accuracy_pct descending (null/non-finite last), then original index", () => {
    const entries: AccuracySignalTypeEntry[] = [
      ["tie_null", { total: 10, correct: 0, accuracy_pct: null }],
      ["tie_low", { total: 10, correct: 4, accuracy_pct: 40.0 }],
      ["tie_high_first", { total: 10, correct: 8, accuracy_pct: 80.0 }],
      ["tie_high_second", { total: 10, correct: 8, accuracy_pct: 80.0 }],
      ["tie_zero", { total: 10, correct: 0, accuracy_pct: 0 }],
      ["tie_nan", { total: 10, correct: 0, accuracy_pct: Number.NaN }],
      ["largest", { total: 22, correct: 11, accuracy_pct: 50.0 }],
      ["smallest", { total: 2, correct: 2, accuracy_pct: 100.0 }],
    ];

    const result = sortAccuracyBySignalType(entries, "total");

    expect(result.map(([type]) => type)).toEqual([
      "largest",
      "tie_high_first",
      "tie_high_second",
      "tie_low",
      "tie_zero",
      "tie_null",
      "tie_nan",
      "smallest",
    ]);
  });

  it("handles empty and single-entry arrays cleanly across all 3 sort modes", () => {
    const modes: AccuracySignalTypeSortMode[] = ["default", "accuracy", "total"];
    const single: AccuracySignalTypeEntry[] = [
      ["earnings", { total: 8, correct: 6, accuracy_pct: 75.0 }],
    ];

    for (const mode of modes) {
      const emptyResult = sortAccuracyBySignalType([], mode);
      expect(emptyResult).toEqual([]);

      const singleResult = sortAccuracyBySignalType(single, mode);
      expect(singleResult).toEqual(single);
      expect(singleResult).not.toBe(single);
    }
  });

  it("never mutates the input entries array in accuracy or total sort modes", () => {
    const entries: readonly AccuracySignalTypeEntry[] = Object.freeze([
      ["catalyst", { total: 2, correct: 0, accuracy_pct: null }],
      ["macro", { total: 14, correct: 7, accuracy_pct: 50.0 }],
      ["earnings", { total: 6, correct: 5, accuracy_pct: 83.3 }],
    ]);

    const byAccuracy = sortAccuracyBySignalType(entries, "accuracy");
    const byTotal = sortAccuracyBySignalType(entries, "total");

    expect(entries.map(([type]) => type)).toEqual([
      "catalyst",
      "macro",
      "earnings",
    ]);
    expect(byAccuracy.map(([type]) => type)).toEqual([
      "earnings",
      "macro",
      "catalyst",
    ]);
    expect(byTotal.map(([type]) => type)).toEqual([
      "macro",
      "earnings",
      "catalyst",
    ]);
  });
});

// ── 2. Backward-Compatible buildAccuracyStatsMarkdown Helper (4 tests) ───────

describe("buildAccuracyStatsMarkdown with sortBy option", () => {
  it("produces byte-for-byte identical Markdown for 1-arg call, empty options, and explicit default sort", () => {
    const stats = makeStats();
    const oneArg = buildAccuracyStatsMarkdown(stats);
    const emptyOpts = buildAccuracyStatsMarkdown(stats, {});
    const explicitDefault = buildAccuracyStatsMarkdown(stats, {
      sortBy: "default",
    });

    expect(emptyOpts).toBe(oneArg);
    expect(explicitDefault).toBe(oneArg);
    expect(extractSignalTypeMarkdownRows(oneArg)).toEqual([
      "| catalyst | 4 | 0 | — |",
      "| macro | 14 | 9 | 64.3% |",
      "| technical | 6 | 5 | 83.3% |",
      "| earnings | 10 | 8 | 80.0% |",
      "| sentiment | 8 | 6 | 80.0% |",
    ]);
  });

  it("sorts the Accuracy by Signal Type Markdown rows by accuracy descending with total tie-breaks and null last", () => {
    const md = buildAccuracyStatsMarkdown(makeStats(), { sortBy: "accuracy" });

    expect(md).toContain("## Accuracy by Signal Type");
    expect(extractSignalTypeMarkdownRows(md)).toEqual([
      "| technical | 6 | 5 | 83.3% |",
      "| earnings | 10 | 8 | 80.0% |",
      "| sentiment | 8 | 6 | 80.0% |",
      "| macro | 14 | 9 | 64.3% |",
      "| catalyst | 4 | 0 | — |",
    ]);
  });

  it("sorts the Accuracy by Signal Type Markdown rows by volume descending with accuracy tie-breaks", () => {
    const md = buildAccuracyStatsMarkdown(
      makeStats({
        by_signal_type: {
          catalyst: { total: 10, correct: 0, accuracy_pct: null },
          macro: { total: 14, correct: 9, accuracy_pct: 64.3 },
          earnings: { total: 10, correct: 8, accuracy_pct: 80.0 },
          technical: { total: 6, correct: 5, accuracy_pct: 83.3 },
        },
      }),
      { sortBy: "total" },
    );

    expect(extractSignalTypeMarkdownRows(md)).toEqual([
      "| macro | 14 | 9 | 64.3% |",
      "| earnings | 10 | 8 | 80.0% |",
      "| catalyst | 10 | 0 | — |",
      "| technical | 6 | 5 | 83.3% |",
    ]);
  });

  it("omits the Accuracy by Signal Type table cleanly when by_signal_type is empty across all sort modes", () => {
    const emptyStats = makeStats({ by_signal_type: {} });
    const base = buildAccuracyStatsMarkdown(emptyStats);

    for (const sortBy of ["default", "accuracy", "total"] as const) {
      const md = buildAccuracyStatsMarkdown(emptyStats, { sortBy });
      expect(md).toBe(base);
      expect(md).not.toContain("## Accuracy by Signal Type");
    }
  });
});

// ── 3. Sort Pill Group Conditional Rendering & Styling (3 tests) ─────────────

describe("AccuracyStatsDisplay sort pill bar rendering and styling", () => {
  it("hides the sort bar when by_signal_type has 0 or 1 entries", () => {
    const { rerender } = render(
      <AccuracyStatsDisplay stats={makeStats({ by_signal_type: {} })} />,
    );
    expect(
      screen.queryByTestId("accuracy-stats-by-type-card"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-type-sort-bar"),
    ).not.toBeInTheDocument();

    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({
          by_signal_type: {
            earnings: { total: 10, correct: 8, accuracy_pct: 80.0 },
          },
        })}
      />,
    );
    expect(
      screen.getByTestId("accuracy-stats-by-type-card"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-type-sort-bar"),
    ).not.toBeInTheDocument();
  });

  it("renders the 3-pill role=group sort bar inside accuracy-stats-by-type-card when >= 2 entries exist with print:hidden and mobile-safe classes", () => {
    render(<AccuracyStatsDisplay stats={makeStats()} />);

    const byTypeCard = screen.getByTestId("accuracy-stats-by-type-card");
    const sortBar = within(byTypeCard).getByTestId("accuracy-type-sort-bar");

    expect(sortBar).toHaveAttribute("role", "group");
    expect(sortBar).toHaveAttribute("aria-label", "Sort signal types");
    expect(sortBar.className).toContain("print:hidden");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).toContain("flex-wrap");

    const defaultBtn = within(sortBar).getByTestId("accuracy-type-sort-default");
    const accuracyBtn = within(sortBar).getByTestId(
      "accuracy-type-sort-accuracy",
    );
    const totalBtn = within(sortBar).getByTestId("accuracy-type-sort-total");

    expect(defaultBtn).toHaveTextContent("Default");
    expect(accuracyBtn).toHaveTextContent("Accuracy %");
    expect(totalBtn).toHaveTextContent("Volume");

    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(accuracyBtn).toHaveAttribute("aria-pressed", "false");
    expect(totalBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("applies exact brushed-gold Light/Dark active styling and solid editorial inactive styling across pill transitions", () => {
    render(<AccuracyStatsDisplay stats={makeStats()} />);

    const defaultBtn = screen.getByTestId("accuracy-type-sort-default");
    const accuracyBtn = screen.getByTestId("accuracy-type-sort-accuracy");
    const totalBtn = screen.getByTestId("accuracy-type-sort-total");

    const activeTokens = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ];
    const inactiveTokens = [
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "text-slate-600",
      "hover:border-[var(--al-gold)]/60",
      "hover:text-slate-900",
      "dark:bg-[#0f172a]",
      "dark:text-slate-300",
      "dark:hover:text-white",
    ];

    for (const token of activeTokens) {
      expect(defaultBtn.className).toContain(token);
    }
    for (const token of inactiveTokens) {
      expect(accuracyBtn.className).toContain(token);
      expect(totalBtn.className).toContain(token);
    }

    fireEvent.click(accuracyBtn);
    for (const token of activeTokens) {
      expect(accuracyBtn.className).toContain(token);
    }
    for (const token of inactiveTokens) {
      expect(defaultBtn.className).toContain(token);
      expect(totalBtn.className).toContain(token);
    }

    fireEvent.click(totalBtn);
    for (const token of activeTokens) {
      expect(totalBtn.className).toContain(token);
    }
    for (const token of inactiveTokens) {
      expect(defaultBtn.className).toContain(token);
      expect(accuracyBtn.className).toContain(token);
    }
  });
});

// ── 4. Live Sorting, Audio, Clipboard Sync & Craft Guards (5 tests) ──────────

describe("AccuracyStatsDisplay live sorting, audio feedback, clipboard sync, and craft guards", () => {
  it("reorders rendered table rows live when clicking Accuracy %, Volume, and Default pills", () => {
    render(<AccuracyStatsDisplay stats={makeStats()} />);

    const defaultBtn = screen.getByTestId("accuracy-type-sort-default");
    const accuracyBtn = screen.getByTestId("accuracy-type-sort-accuracy");
    const totalBtn = screen.getByTestId("accuracy-type-sort-total");

    // Default preserves original key order
    expect(getRenderedSignalTypeOrder()).toEqual([
      "catalyst",
      "macro",
      "technical",
      "earnings",
      "sentiment",
    ]);

    // Sort by Accuracy %: technical (83.3) -> earnings (80.0, 10) -> sentiment (80.0, 8) -> macro (64.3) -> catalyst (null)
    fireEvent.click(accuracyBtn);
    expect(accuracyBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).toHaveAttribute("aria-pressed", "false");
    expect(totalBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedSignalTypeOrder()).toEqual([
      "technical",
      "earnings",
      "sentiment",
      "macro",
      "catalyst",
    ]);

    // Sort by Volume: macro (14) -> earnings (10) -> sentiment (8) -> technical (6) -> catalyst (4)
    fireEvent.click(totalBtn);
    expect(totalBtn).toHaveAttribute("aria-pressed", "true");
    expect(accuracyBtn).toHaveAttribute("aria-pressed", "false");
    expect(defaultBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedSignalTypeOrder()).toEqual([
      "macro",
      "earnings",
      "sentiment",
      "technical",
      "catalyst",
    ]);

    // Return to Default restores exact original order
    fireEvent.click(defaultBtn);
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(accuracyBtn).toHaveAttribute("aria-pressed", "false");
    expect(totalBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedSignalTypeOrder()).toEqual([
      "catalyst",
      "macro",
      "technical",
      "earnings",
      "sentiment",
    ]);
  });

  it("plays desk audio tick on each sort pill click", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<AccuracyStatsDisplay stats={makeStats()} />);

    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    fireEvent.click(screen.getByTestId("accuracy-type-sort-total"));
    fireEvent.click(screen.getByTestId("accuracy-type-sort-default"));

    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(soundSpy).toHaveBeenNthCalledWith(1, "tick");
    expect(soundSpy).toHaveBeenNthCalledWith(2, "tick");
    expect(soundSpy).toHaveBeenNthCalledWith(3, "tick");
  });

  it("syncs Copy Stats Markdown payload to the active live sort order across accuracy, volume, and default", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const stats = makeStats();
    render(<AccuracyStatsDisplay stats={stats} />);
    const copyBtn = screen.getByTestId("accuracy-stats-copy-btn");

    // 1. Accuracy % sort
    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenNthCalledWith(
      1,
      buildAccuracyStatsMarkdown(stats, { sortBy: "accuracy" }),
    );

    // 2. Volume sort
    fireEvent.click(screen.getByTestId("accuracy-type-sort-total"));
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenNthCalledWith(
      2,
      buildAccuracyStatsMarkdown(stats, { sortBy: "total" }),
    );

    // 3. Default sort matches 1-arg backward-compatible Markdown byte-for-byte
    fireEvent.click(screen.getByTestId("accuracy-type-sort-default"));
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenNthCalledWith(3, buildAccuracyStatsMarkdown(stats));
  });

  it("synchronously clears Copied feedback state and cancels the pending reset timer when switching sort pills", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<AccuracyStatsDisplay stats={makeStats()} />);
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    const copyBtn = screen.getByTestId("accuracy-stats-copy-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");

    clearTimeoutSpy.mockClear();
    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));

    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.textContent?.trim()).toBe("Copy Stats");
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);

    // Advancing past the original 2000ms timeout keeps clean reset state without error
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();
    expect(copyBtn).toHaveAttribute("data-copied", "false");
  });

  it("enforces static source and DOM guards: zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, and zero setState inside useEffect", () => {
    const { container } = render(<AccuracyStatsDisplay stats={makeStats()} />);
    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    fireEvent.click(screen.getByTestId("accuracy-type-sort-total"));

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.textContent).not.toContain("✓");

    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AccuracyStats.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toContain("✓");

    const useEffectBlocks =
      source.match(/useEffect\s*\([\s\S]*?,\s*\[[^\]]*\]\s*,?\s*\)/g) ?? [];
    expect(useEffectBlocks.length).toBeGreaterThan(0);
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset(?:CopiedStats|TypeSort)\s*\(/);
    }
  });
});
