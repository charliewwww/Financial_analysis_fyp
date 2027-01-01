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
  DisciplineHeatmapCard,
  HEATMAP_WINDOW_PRESETS,
  sliceDisciplineHeatmapWindow,
  type DisciplineHeatmapWindowDays,
} from "@/components/DisciplineHeatmapCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  computeDisciplineStreak,
  getDisciplineHistory,
  recordDailyDisciplineProgress,
  type DailyDisciplineRecord,
  type DisciplineHeatmapCell,
} from "@/lib/discipline-streak-store";
import * as tearSheet from "@/lib/tear-sheet";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const TODAY_HKT = "2026-12-23";

function makeRecord(
  stepsDone: number,
  completed?: boolean,
): DailyDisciplineRecord {
  const clamped = Math.max(0, Math.min(3, Math.floor(stepsDone)));
  return {
    stepsDone: clamped,
    completed: completed ?? clamped >= 3,
    updatedAt: "2026-12-23T12:00:00.000Z",
  };
}

function buildCells(
  completedOffsets: readonly number[],
  partialOffsets: Readonly<Record<number, 1 | 2>> = {},
  todayKey = TODAY_HKT,
): DisciplineHeatmapCell[] {
  const [y, m, d] = todayKey.split("-").map(Number);
  const todayMs = Date.UTC(y, m - 1, d);
  const history: Record<string, DailyDisciplineRecord> = {};

  for (const offset of completedOffsets) {
    const dt = new Date(todayMs + offset * 86_400_000);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    history[key] = makeRecord(3);
  }
  for (const [offsetStr, steps] of Object.entries(partialOffsets)) {
    const offset = Number(offsetStr);
    const dt = new Date(todayMs + offset * 86_400_000);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    history[key] = makeRecord(steps, false);
  }

  return computeDisciplineStreak(history, todayKey).cells;
}

beforeEach(() => {
  window.localStorage.clear();
  clearDisciplineHistory();
});

afterEach(() => {
  cleanup();
  clearDisciplineHistory();
  vi.restoreAllMocks();
});

// ── 1. Pure Window Slicer Unit Tests (7 tests) ───────────────────────────────

describe("sliceDisciplineHeatmapWindow pure helper", () => {
  it("defaults to 30d window, exposes [7, 14, 30] presets, and computes full 30-day completion metrics", () => {
    expect(HEATMAP_WINDOW_PRESETS).toEqual([7, 14, 30]);

    // 12 completed days spread across the 30-day rolling window -> 40%
    const cells = buildCells([
      -28, -27, -25, -20, -18, -15, -12, -10, -6, -3, -1, 0,
    ]);

    const sliced = sliceDisciplineHeatmapWindow(cells);

    expect(sliced.windowDays).toBe(30);
    expect(sliced.cells).toHaveLength(30);
    expect(sliced.cells[0]?.dateKey).toBe("2026-11-24");
    expect(sliced.cells[29]?.dateKey).toBe("2026-12-23");
    expect(sliced.completedCount).toBe(12);
    expect(sliced.totalCount).toBe(30);
    expect(sliced.consistencyPct).toBe(40);
  });

  it("slices trailing 14d window cleanly and excludes completions older than 14 days", () => {
    // 4 completed days outside 14d (-25..-22) + 9 completed inside 14d (-13..0) -> 9/14 = 64%
    const cells = buildCells([
      -25, -24, -23, -22, -13, -12, -10, -8, -6, -5, -3, -1, 0,
    ]);

    const sliced = sliceDisciplineHeatmapWindow(cells, 14);

    expect(sliced.windowDays).toBe(14);
    expect(sliced.cells).toHaveLength(14);
    expect(sliced.cells[0]?.dateKey).toBe("2026-12-10");
    expect(sliced.cells[13]?.dateKey).toBe("2026-12-23");
    expect(sliced.completedCount).toBe(9);
    expect(sliced.totalCount).toBe(14);
    expect(sliced.consistencyPct).toBe(64);
  });

  it("slices trailing 7d window cleanly and ignores partial non-completed days", () => {
    // Completed: -20, -10 (outside 7d) and -6, -2, 0 (inside 7d); partial: -4 (2/3), -1 (1/3)
    const cells = buildCells([-20, -10, -6, -2, 0], { [-4]: 2, [-1]: 1 });

    const sliced = sliceDisciplineHeatmapWindow(cells, 7);

    expect(sliced.windowDays).toBe(7);
    expect(sliced.cells).toHaveLength(7);
    expect(sliced.cells[0]?.dateKey).toBe("2026-12-17");
    expect(sliced.cells[6]?.dateKey).toBe("2026-12-23");
    expect(sliced.completedCount).toBe(3);
    expect(sliced.totalCount).toBe(7);
    expect(sliced.consistencyPct).toBe(43);
  });

  it("rounds consistencyPct accurately across boundary ratios for 7d, 14d, and 30d", () => {
    expect(sliceDisciplineHeatmapWindow(buildCells([]), 7).consistencyPct).toBe(
      0,
    );
    expect(
      sliceDisciplineHeatmapWindow(buildCells([0]), 7).consistencyPct,
    ).toBe(14); // 1/7 = 14.28 -> 14
    expect(
      sliceDisciplineHeatmapWindow(buildCells([-6, -4, -2, 0]), 7)
        .consistencyPct,
    ).toBe(57); // 4/7 = 57.14 -> 57
    expect(
      sliceDisciplineHeatmapWindow(buildCells([-6, -5, -4, -2, 0]), 7)
        .consistencyPct,
    ).toBe(71); // 5/7 = 71.42 -> 71
    expect(
      sliceDisciplineHeatmapWindow(
        buildCells([-6, -5, -4, -3, -2, -1, 0]),
        7,
      ).consistencyPct,
    ).toBe(100);
    expect(
      sliceDisciplineHeatmapWindow(buildCells([0]), 14).consistencyPct,
    ).toBe(7); // 1/14 = 7.14 -> 7
    expect(
      sliceDisciplineHeatmapWindow(buildCells([0]), 30).consistencyPct,
    ).toBe(3); // 1/30 = 3.33 -> 3
  });

  it("handles empty arrays and arrays shorter than the requested window without NaN", () => {
    for (const preset of HEATMAP_WINDOW_PRESETS) {
      expect(sliceDisciplineHeatmapWindow([], preset)).toEqual({
        windowDays: preset,
        cells: [],
        completedCount: 0,
        totalCount: 0,
        consistencyPct: 0,
      });
    }

    const shortCells = buildCells([-3, -1, 0]).slice(-4);
    expect(shortCells).toHaveLength(4);

    const short7 = sliceDisciplineHeatmapWindow(shortCells, 7);
    expect(short7.windowDays).toBe(7);
    expect(short7.cells).toHaveLength(4);
    expect(short7.completedCount).toBe(3);
    expect(short7.totalCount).toBe(4);
    expect(short7.consistencyPct).toBe(75);

    const short14 = sliceDisciplineHeatmapWindow(shortCells, 14);
    expect(short14.totalCount).toBe(4);
    expect(short14.consistencyPct).toBe(75);
  });

  it("falls back cleanly to 30d when given invalid runtime windowDays values", () => {
    const cells = buildCells([-25, -10, -2, 0]);
    const invalidInputs = [
      0,
      -7,
      10,
      21,
      90,
      Number.NaN,
      null,
      "7",
    ] as unknown as DisciplineHeatmapWindowDays[];

    for (const invalid of invalidInputs) {
      const sliced = sliceDisciplineHeatmapWindow(cells, invalid);
      expect(sliced.windowDays).toBe(30);
      expect(sliced.cells).toHaveLength(30);
      expect(sliced.completedCount).toBe(4);
      expect(sliced.totalCount).toBe(30);
      expect(sliced.consistencyPct).toBe(13);
    }
  });

  it("is pure and non-mutating on deeply frozen input arrays and returns a fresh slice copy", () => {
    const rawCells = buildCells([-12, -5, -1, 0]);
    const frozenCells = Object.freeze(
      rawCells.map((cell) => Object.freeze({ ...cell })),
    );
    const snapshotBefore = frozenCells.map((c) => c.dateKey);

    const slice7 = sliceDisciplineHeatmapWindow(frozenCells, 7);
    const slice30 = sliceDisciplineHeatmapWindow(frozenCells, 30);

    expect(slice7.cells).not.toBe(frozenCells);
    expect(slice30.cells).not.toBe(frozenCells);
    expect(frozenCells.map((c) => c.dateKey)).toEqual(snapshotBefore);

    // Mutating returned slice array does not affect original frozen input
    slice7.cells.pop();
    expect(frozenCells).toHaveLength(30);
  });
});

// ── 2. DisciplineHeatmapCard Interactive Zoom Component Tests (11 tests) ─────

describe("DisciplineHeatmapCard 7d / 14d / 30d interactive window zoom", () => {
  it("defaults to 30d brushed-gold active state with 30 cells, grid-cols-10 sm:grid-cols-15, and exact X / 30 complete readout", () => {
    // 5 completed days in 30d window
    for (const key of [
      "2026-11-28",
      "2026-12-03",
      "2026-12-12",
      "2026-12-22",
      "2026-12-23",
    ]) {
      recordDailyDisciplineProgress(key, 3);
    }

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    const group = screen.getByTestId("heatmap-window-group");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute("aria-label", "Heatmap window zoom");

    const btn7 = screen.getByTestId("heatmap-window-7");
    const btn14 = screen.getByTestId("heatmap-window-14");
    const btn30 = screen.getByTestId("heatmap-window-30");

    expect(btn7).toHaveTextContent("7d");
    expect(btn14).toHaveTextContent("14d");
    expect(btn30).toHaveTextContent("30d");

    expect(btn30).toHaveAttribute("aria-pressed", "true");
    expect(btn30).toHaveAttribute("data-active", "true");
    expect(btn30.className).toContain("border-[var(--al-gold)]");
    expect(btn30.className).toContain("bg-[#fef9eb]");
    expect(btn30.className).toContain("text-[#7c5a00]");
    expect(btn30.className).toContain("dark:bg-[#241d0c]");
    expect(btn30.className).toContain("dark:text-[#f5d57a]");

    for (const inactive of [btn7, btn14]) {
      expect(inactive).toHaveAttribute("aria-pressed", "false");
      expect(inactive).toHaveAttribute("data-active", "false");
      expect(inactive.className).toContain("border-[var(--al-outline)]");
      expect(inactive.className).toContain("bg-white");
      expect(inactive.className).toContain("dark:bg-[#161e2e]");
    }

    const grid = screen.getByRole("grid", {
      name: /30-day sleep-well discipline heatmap/i,
    });
    expect(grid.className).toContain("grid-cols-10");
    expect(grid.className).toContain("sm:grid-cols-15");
    expect(screen.getAllByRole("gridcell")).toHaveLength(30);

    expect(screen.getByTestId("heatmap-date-range")).toHaveTextContent(
      "Nov 24 → Dec 23 (HKT)",
    );
    expect(screen.getByTestId("heatmap-window-summary")).toHaveTextContent(
      /^5 \/ 30 complete$/,
    );
  });

  it("zooms 30d → 7d to render 7 cells with grid-cols-7, updates date span & X / 7 complete (Y%), and fires tick", () => {
    // 2 older completions outside 7d + 4 completions inside 7d (Dec 17..23) -> 4 / 7 complete (57%)
    for (const key of [
      "2026-11-30",
      "2026-12-05",
      "2026-12-17",
      "2026-12-20",
      "2026-12-22",
      "2026-12-23",
    ]) {
      recordDailyDisciplineProgress(key, 3);
    }

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    const btn7 = screen.getByTestId("heatmap-window-7");
    const btn30 = screen.getByTestId("heatmap-window-30");

    fireEvent.click(btn7);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(btn7).toHaveAttribute("aria-pressed", "true");
    expect(btn7).toHaveAttribute("data-active", "true");
    expect(btn7.className).toContain("border-[var(--al-gold)]");
    expect(btn7.className).toContain("bg-[#fef9eb]");
    expect(btn30).toHaveAttribute("aria-pressed", "false");
    expect(btn30).toHaveAttribute("data-active", "false");

    const grid = screen.getByRole("grid", {
      name: /7-day sleep-well discipline heatmap/i,
    });
    expect(grid.className).toContain("grid-cols-7");
    expect(grid.className).not.toContain("grid-cols-10");
    expect(grid.className).not.toContain("sm:grid-cols-14");
    expect(grid.className).not.toContain("sm:grid-cols-15");

    const cells = screen.getAllByRole("gridcell");
    expect(cells).toHaveLength(7);
    expect(screen.getByTestId("heatmap-cell-2026-12-17")).toBeInTheDocument();
    expect(screen.getByTestId("heatmap-cell-2026-12-23")).toBeInTheDocument();
    expect(
      screen.queryByTestId("heatmap-cell-2026-12-16"),
    ).not.toBeInTheDocument();

    expect(screen.getByTestId("heatmap-date-range")).toHaveTextContent(
      "Dec 17 → Dec 23 (HKT)",
    );
    expect(screen.getByTestId("heatmap-window-summary")).toHaveTextContent(
      "4 / 7 complete (57%)",
    );
  });

  it("zooms 7d → 14d to render 14 cells with grid-cols-7 sm:grid-cols-14, updates date span & X / 14 complete (Y%), and fires tick", () => {
    // 1 outside 14d + 9 inside 14d (Dec 10..23) -> 9 / 14 complete (64%)
    for (const key of [
      "2026-12-01",
      "2026-12-10",
      "2026-12-11",
      "2026-12-13",
      "2026-12-15",
      "2026-12-17",
      "2026-12-18",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
    ]) {
      recordDailyDisciplineProgress(key, 3);
    }

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    fireEvent.click(screen.getByTestId("heatmap-window-7"));
    soundSpy.mockClear();

    const btn14 = screen.getByTestId("heatmap-window-14");
    fireEvent.click(btn14);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(btn14).toHaveAttribute("aria-pressed", "true");
    expect(btn14).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("heatmap-window-7")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    const grid = screen.getByRole("grid", {
      name: /14-day sleep-well discipline heatmap/i,
    });
    expect(grid.className).toContain("grid-cols-7");
    expect(grid.className).toContain("sm:grid-cols-14");
    expect(grid.className).not.toContain("sm:grid-cols-15");

    expect(screen.getAllByRole("gridcell")).toHaveLength(14);
    expect(screen.getByTestId("heatmap-cell-2026-12-10")).toBeInTheDocument();
    expect(screen.getByTestId("heatmap-cell-2026-12-23")).toBeInTheDocument();
    expect(
      screen.queryByTestId("heatmap-cell-2026-12-09"),
    ).not.toBeInTheDocument();

    expect(screen.getByTestId("heatmap-date-range")).toHaveTextContent(
      "Dec 10 → Dec 23 (HKT)",
    );
    expect(screen.getByTestId("heatmap-window-summary")).toHaveTextContent(
      "9 / 14 complete (64%)",
    );
  });

  it("zooms back to 30d cleanly, restoring 30 cells, grid-cols-10 sm:grid-cols-15, and exact X / 30 complete without percentage suffix", () => {
    recordDailyDisciplineProgress("2026-12-01", 3);
    recordDailyDisciplineProgress("2026-12-22", 3);
    recordDailyDisciplineProgress("2026-12-23", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    fireEvent.click(screen.getByTestId("heatmap-window-7"));
    expect(screen.getByTestId("heatmap-window-summary")).toHaveTextContent(
      "2 / 7 complete (29%)",
    );

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("heatmap-window-30"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getAllByRole("gridcell")).toHaveLength(30);
    expect(screen.getByTestId("heatmap-date-range")).toHaveTextContent(
      "Nov 24 → Dec 23 (HKT)",
    );
    expect(screen.getByTestId("heatmap-window-summary")).toHaveTextContent(
      /^3 \/ 30 complete$/,
    );
    const grid = screen.getByRole("grid", {
      name: /30-day sleep-well discipline heatmap/i,
    });
    expect(grid.className).toContain("grid-cols-10");
    expect(grid.className).toContain("sm:grid-cols-15");
  });

  it("suppresses playDeskSound('tick') when clicking an already-active window preset", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    // Default active is 30d -> clicking 30d does NOT fire tick
    fireEvent.click(screen.getByTestId("heatmap-window-30"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to 7d fires once; clicking 7d again suppresses tick
    fireEvent.click(screen.getByTestId("heatmap-window-7"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("heatmap-window-7"));
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching to 14d fires once; clicking 14d again suppresses tick
    fireEvent.click(screen.getByTestId("heatmap-window-14"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByTestId("heatmap-window-14"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("falls back inspector cleanly to Today when pinning a day 20d ago and zooming to 7d without React effect warnings", () => {
    recordDailyDisciplineProgress("2026-12-03", 2); // 20d ago
    recordDailyDisciplineProgress("2026-12-23", 3); // Today

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    // Pin 20d-ago cell (2026-12-03)
    const olderCell = screen.getByTestId("heatmap-cell-2026-12-03");
    fireEvent.click(olderCell);
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-03 · 2/3 steps logged · Partial check-in",
    );
    expect(screen.getByTestId("heatmap-jump-today-btn")).toBeInTheDocument();

    // Zoom to 7d -> 2026-12-03 leaves visible window -> inspector falls back cleanly to Today
    fireEvent.click(screen.getByTestId("heatmap-window-7"));

    expect(
      screen.queryByTestId("heatmap-cell-2026-12-03"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-23 (Today) · 3/3 steps completed · Full Sleep-Well Day",
    );
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "Today · HKT",
    );
    expect(
      screen.queryByTestId("heatmap-jump-today-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("heatmap-cell-2026-12-23")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // Returning to 30d stays cleanly on Today without resurrecting the stale 20d-ago pin
    fireEvent.click(screen.getByTestId("heatmap-window-30"));
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-23 (Today) · 3/3 steps completed · Full Sleep-Well Day",
    );

    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("preserves a pinned in-window day when zooming from 30d into 7d and supports Jump to Today inside 7d", () => {
    recordDailyDisciplineProgress("2026-12-21", 3); // 2d ago (inside 7d)
    recordDailyDisciplineProgress("2026-12-23", 3);

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-21"));
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-21 · 3/3 steps completed · Full Sleep-Well Day",
    );

    // Zoom to 7d -> 2026-12-21 is still visible, so pin stays intact
    fireEvent.click(screen.getByTestId("heatmap-window-7"));
    const cell21 = screen.getByTestId("heatmap-cell-2026-12-21");
    expect(cell21).toHaveAttribute("aria-selected", "true");
    expect(cell21.className).toContain("ring-[var(--al-gold)]");
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-21 · 3/3 steps completed · Full Sleep-Well Day",
    );

    // Jump to Today resets cleanly inside 7d view
    fireEvent.click(screen.getByTestId("heatmap-jump-today-btn"));
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-23 (Today) · 3/3 steps completed · Full Sleep-Well Day",
    );
    expect(
      screen.queryByTestId("heatmap-jump-today-btn"),
    ).not.toBeInTheDocument();
  });

  it("toggles visible cells (Log 3/3 and Clear Day) seamlessly inside 7d view after falling back from an older pinned day", () => {
    recordDailyDisciplineProgress("2026-12-03", 3); // 20d ago
    recordDailyDisciplineProgress("2026-12-23", 3); // Today

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    // Pin 20d-ago cell, then zoom to 7d (falls back to Today)
    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-03"));
    fireEvent.click(screen.getByTestId("heatmap-window-7"));
    expect(screen.getByTestId("heatmap-window-summary")).toHaveTextContent(
      "1 / 7 complete (14%)",
    );

    // Select visible uncompleted cell 2026-12-21 inside 7d and Log 3/3
    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-21"));
    soundSpy.mockClear();

    const toggleBtn = screen.getByTestId("heatmap-toggle-day-btn");
    expect(toggleBtn).toHaveTextContent("Log 3/3");
    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(getDisciplineHistory()["2026-12-21"]).toMatchObject({
      stepsDone: 3,
      completed: true,
    });
    expect(screen.getByTestId("heatmap-cell-2026-12-21")).toHaveAttribute(
      "data-level",
      "3",
    );
    expect(screen.getByTestId("heatmap-window-summary")).toHaveTextContent(
      "2 / 7 complete (29%)",
    );
    expect(toggleBtn).toHaveTextContent("Clear Day");

    // Clear Day on 2026-12-21 inside 7d view
    soundSpy.mockClear();
    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getDisciplineHistory()["2026-12-21"]).toMatchObject({
      stepsDone: 0,
      completed: false,
    });
    expect(screen.getByTestId("heatmap-cell-2026-12-21")).toHaveAttribute(
      "data-level",
      "0",
    );
    expect(screen.getByTestId("heatmap-window-summary")).toHaveTextContent(
      "1 / 7 complete (14%)",
    );
    expect(toggleBtn).toHaveTextContent("Log 3/3");
  });

  it("keeps KPI cards, milestones, weekly Mon–Fri goal, momentum badge, and Copy Streak Brief canonical on full 30d summary while zoomed to 7d/14d", async () => {
    // 5-day historical best run (Nov 25..29) + 3-day current streak (Dec 21..23) -> 8/30 = 27%, 3/7 in last 7d
    for (const key of [
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
    ]) {
      recordDailyDisciplineProgress(key, 3);
    }

    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    // Zoom to 7d
    fireEvent.click(screen.getByTestId("heatmap-window-7"));

    // Heatmap readout shows zoomed 7d (3 / 7 complete (43%)), while canonical 30d KPIs stay untouched
    expect(screen.getByTestId("heatmap-window-summary")).toHaveTextContent(
      "3 / 7 complete (43%)",
    );
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent(
      "3d",
    );
    expect(screen.getByTestId("heatmap-best-streak")).toHaveTextContent("5d");
    expect(screen.getByTestId("heatmap-total-days")).toHaveTextContent(
      "8 days",
    );
    expect(screen.getByTestId("heatmap-consistency-pct")).toHaveTextContent(
      "27%",
    );
    expect(screen.getByTestId("discipline-consistency-pill")).toHaveTextContent(
      "Last 7d: 3/7 · 30d: 27%",
    );
    expect(screen.getByTestId("heatmap-weekly-goal-bar")).toHaveTextContent(
      "This Week (Mon–Fri) · 3 / 5 market days",
    );
    expect(screen.getByTestId("discipline-momentum-badge")).toHaveTextContent(
      "+3d vs prior wk",
    );
    expect(screen.getByTestId("discipline-milestones-strip")).toHaveTextContent(
      "1/4 unlocked",
    );

    // Copy Streak Brief still emits canonical 30d summary while zoomed to 7d
    await act(async () => {
      fireEvent.click(screen.getByTestId("heatmap-copy-brief-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copiedMd).toContain("- **Best Streak:** 5d");
    expect(copiedMd).toContain("- **30-Day Active Days:** 8/30 (27% consistency)");
  });

  it("enforces print:hidden, al-print-hide, and mobile-safe wrapping on the heatmap window zoom strip", () => {
    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    const group = screen.getByTestId("heatmap-window-group");
    expect(group.className).toContain("al-print-hide");
    expect(group.className).toContain("print:hidden");
    expect(group.className).toContain("min-w-0");
    expect(group.className).toContain("max-w-full");
    expect(group.className).toContain("flex-wrap");

    for (const preset of HEATMAP_WINDOW_PRESETS) {
      const pill = within(group).getByTestId(`heatmap-window-${preset}`);
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("focus-visible:ring-2");
    }

    const headerRow = group.parentElement?.parentElement;
    expect(headerRow?.className).toContain("min-w-0");
    expect(headerRow?.className).toContain("max-w-full");
    expect(headerRow?.className).toContain("flex-wrap");
  });

  it("enforces zero .al-glass, zero backdrop-blur across the card and strictly zero .al-chip-btn on all window zoom pills across 30d/14d/7d states", () => {
    recordDailyDisciplineProgress("2026-12-22", 3);
    recordDailyDisciplineProgress("2026-12-23", 3);

    render(<DisciplineHeatmapCard todayHktKey={TODAY_HKT} />);

    const card = screen.getByTestId("discipline-heatmap-card");
    const group = screen.getByTestId("heatmap-window-group");

    for (const preset of [30, 14, 7] as const) {
      fireEvent.click(screen.getByTestId(`heatmap-window-${preset}`));

      expect(card.querySelector(".al-glass")).toBeNull();
      expect(card.innerHTML).not.toContain("al-glass");
      expect(card.innerHTML).not.toContain("backdrop-blur");

      expect(group.className).not.toContain("al-chip-btn");
      expect(group.querySelector(".al-chip-btn")).toBeNull();

      for (const days of HEATMAP_WINDOW_PRESETS) {
        const pill = screen.getByTestId(`heatmap-window-${days}`);
        expect(pill.className).not.toContain("al-chip-btn");
        expect(pill.className).not.toContain("al-glass");
        expect(pill.className).not.toContain("backdrop-blur");

        if (days === preset) {
          expect(pill.className).toContain("border-[var(--al-gold)]");
          expect(pill.className).toContain("bg-[#fef9eb]");
          expect(pill.className).toContain("text-[#7c5a00]");
          expect(pill.className).toContain("dark:bg-[#241d0c]");
          expect(pill.className).toContain("dark:text-[#f5d57a]");
        } else {
          expect(pill.className).toContain("border-[var(--al-outline)]");
          expect(pill.className).toContain("bg-white");
          expect(pill.className).toContain("dark:bg-[#161e2e]");
        }
      }
    }
  });
});
