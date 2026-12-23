import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DisciplineHeatmapCard } from "@/components/DisciplineHeatmapCard";
import {
  DISCIPLINE_STREAK_EVENT,
  DISCIPLINE_STREAK_STORAGE_KEY,
  clearDisciplineHistory,
  computeDisciplineStreak,
  getDisciplineHistory,
  recordDailyDisciplineProgress,
  seedSampleDisciplineHistory,
  type DailyDisciplineRecord,
} from "@/lib/discipline-streak-store";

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

function makeRecord(stepsDone: number, completed?: boolean): DailyDisciplineRecord {
  const clamped = Math.max(0, Math.min(3, Math.floor(stepsDone)));
  return {
    stepsDone: clamped,
    completed: completed ?? clamped >= 3,
    updatedAt: "2026-06-15T12:00:00.000Z",
  };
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

describe("discipline-streak-store pure helpers & persistence", () => {
  it("computes consecutive streaks ending today, rolling 30-day cells oldest-to-newest, and consistencyPct", () => {
    const history: Record<string, DailyDisciplineRecord> = {
      "2026-06-12": makeRecord(3),
      "2026-06-13": makeRecord(3),
      "2026-06-14": makeRecord(3),
      "2026-06-15": makeRecord(3),
      "2026-06-10": makeRecord(2),
      "2026-06-08": makeRecord(1),
    };

    const summary = computeDisciplineStreak(history, "2026-06-15");

    expect(summary.todayKey).toBe("2026-06-15");
    expect(summary.cells).toHaveLength(30);
    expect(summary.cells[0]?.dateKey).toBe("2026-05-17");
    expect(summary.cells[29]?.dateKey).toBe("2026-06-15");
    expect(summary.cells[29]?.isToday).toBe(true);
    expect(summary.cells.filter((c) => c.isToday)).toHaveLength(1);

    expect(summary.todayCompleted).toBe(true);
    expect(summary.currentStreakDays).toBe(4);
    expect(summary.bestStreakDays).toBe(4);
    expect(summary.completedLast30Days).toBe(4);
    expect(summary.consistencyPct).toBe(Math.round((4 / 30) * 100));

    const cellByKey = new Map(summary.cells.map((c) => [c.dateKey, c]));
    expect(cellByKey.get("2026-06-15")?.level).toBe(3);
    expect(cellByKey.get("2026-06-10")?.level).toBe(2);
    expect(cellByKey.get("2026-06-08")?.level).toBe(1);
    expect(cellByKey.get("2026-06-11")?.level).toBe(0);
  });

  it("preserves yesterday's completed streak before morning completion (08:00 AM grace)", () => {
    const history: Record<string, DailyDisciplineRecord> = {
      "2026-06-12": makeRecord(3),
      "2026-06-13": makeRecord(3),
      "2026-06-14": makeRecord(3),
      // Today 2026-06-15 only has 1/3 steps done so far
      "2026-06-15": makeRecord(1),
    };

    const summary = computeDisciplineStreak(history, "2026-06-15");

    expect(summary.todayCompleted).toBe(false);
    expect(summary.currentStreakDays).toBe(3);
    expect(summary.bestStreakDays).toBe(3);
    expect(summary.completedLast30Days).toBe(3);
    expect(summary.cells[29]).toMatchObject({
      dateKey: "2026-06-15",
      stepsDone: 1,
      completed: false,
      level: 1,
      isToday: true,
    });
  });

  it("breaks current streak on a skipped day while retaining historical bestStreakDays", () => {
    const history: Record<string, DailyDisciplineRecord> = {
      // Historical 5-day streak earlier in the month
      "2026-05-25": makeRecord(3),
      "2026-05-26": makeRecord(3),
      "2026-05-27": makeRecord(3),
      "2026-05-28": makeRecord(3),
      "2026-05-29": makeRecord(3),
      // Skipped 2026-06-14 (yesterday) -> breaks current streak
      "2026-06-12": makeRecord(3),
      "2026-06-13": makeRecord(3),
    };

    const brokenSummary = computeDisciplineStreak(history, "2026-06-15");
    expect(brokenSummary.todayCompleted).toBe(false);
    expect(brokenSummary.currentStreakDays).toBe(0);
    expect(brokenSummary.bestStreakDays).toBe(5);
    expect(brokenSummary.completedLast30Days).toBe(7);

    // Completing today starts a fresh 1d current streak while preserving 5d best streak
    const restartedSummary = computeDisciplineStreak(
      { ...history, "2026-06-15": makeRecord(3) },
      "2026-06-15",
    );
    expect(restartedSummary.todayCompleted).toBe(true);
    expect(restartedSummary.currentStreakDays).toBe(1);
    expect(restartedSummary.bestStreakDays).toBe(5);
  });

  it("persists progress in localStorage, clamps steps to 0..3, dispatches sync events, and supports sample seeding & clearing", () => {
    const onChange = vi.fn();
    window.addEventListener(DISCIPLINE_STREAK_EVENT, onChange);

    try {
      recordDailyDisciplineProgress("2026-06-14", 7);
      recordDailyDisciplineProgress("2026-06-15", -3);

      const history = getDisciplineHistory();
      expect(history["2026-06-14"]).toMatchObject({
        stepsDone: 3,
        completed: true,
      });
      expect(history["2026-06-15"]).toMatchObject({
        stepsDone: 0,
        completed: false,
      });

      const raw = JSON.parse(
        window.localStorage.getItem(DISCIPLINE_STREAK_STORAGE_KEY) ?? "{}",
      ) as Record<string, DailyDisciplineRecord>;
      expect(raw["2026-06-14"]?.completed).toBe(true);
      expect(raw["2026-06-15"]?.stepsDone).toBe(0);
      expect(onChange).toHaveBeenCalledTimes(2);

      // Seed helper writes deterministic 30-day sample history
      const seeded = seedSampleDisciplineHistory("2026-06-15");
      const seededSummary = computeDisciplineStreak(seeded, "2026-06-15");
      expect(seededSummary.currentStreakDays).toBe(4);
      expect(seededSummary.bestStreakDays).toBe(6);

      // Clear removes persisted key completely
      clearDisciplineHistory();
      expect(
        window.localStorage.getItem(DISCIPLINE_STREAK_STORAGE_KEY),
      ).toBeNull();
      expect(getDisciplineHistory()).toEqual({});
    } finally {
      window.removeEventListener(DISCIPLINE_STREAK_EVENT, onChange);
    }
  });
});

describe("DisciplineHeatmapCard UI", () => {
  it("renders 30 cells with exact data-level tiers, tooltips, today highlight, streak KPIs, and zero al-glass", () => {
    // Seed 9-day earlier best streak (May 20..28) + 3-day current streak (Jun 13..15) = 12/30 = 40%
    const bestRun = [
      "2026-05-20",
      "2026-05-21",
      "2026-05-22",
      "2026-05-23",
      "2026-05-24",
      "2026-05-25",
      "2026-05-26",
      "2026-05-27",
      "2026-05-28",
    ];
    for (const key of bestRun) {
      recordDailyDisciplineProgress(key, 3);
    }
    recordDailyDisciplineProgress("2026-06-05", 1);
    recordDailyDisciplineProgress("2026-06-10", 2);
    recordDailyDisciplineProgress("2026-06-13", 3);
    recordDailyDisciplineProgress("2026-06-14", 3);
    recordDailyDisciplineProgress("2026-06-15", 3);

    render(<DisciplineHeatmapCard todayHktKey="2026-06-15" />);

    const card = screen.getByTestId("discipline-heatmap-card");
    expect(card).toHaveAttribute("id", "discipline-heatmap");
    expect(card.className).toContain("al-print-block");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).not.toContain("al-glass");
    expect(card.querySelector(".al-glass")).toBeNull();

    // Header copy & 3 KPIs
    expect(card).toHaveTextContent("Sleep-Well Discipline Ritual");
    expect(card).toHaveTextContent("30-Day Execution Consistency");
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent(
      "3d",
    );
    expect(screen.getByTestId("heatmap-best-streak")).toHaveTextContent("9d");
    expect(screen.getByTestId("heatmap-consistency-pct")).toHaveTextContent(
      "40%",
    );

    // Exactly 30 heatmap cells rendered in grid
    const grid = screen.getByRole("grid", {
      name: /30-day sleep-well discipline heatmap/i,
    });
    expect(grid.className).toContain("grid-cols-10");
    expect(grid.className).toContain("sm:grid-cols-15");

    const cells = screen.getAllByRole("gridcell");
    expect(cells).toHaveLength(30);

    // Check level 0, 1, 2, 3 cells + tooltips + today's ring highlight
    const level0Cell = screen.getByTestId("heatmap-cell-2026-06-01");
    expect(level0Cell).toHaveAttribute("data-level", "0");
    expect(level0Cell).toHaveAttribute("title", "2026-06-01 · 0/3 steps");

    const level1Cell = screen.getByTestId("heatmap-cell-2026-06-05");
    expect(level1Cell).toHaveAttribute("data-level", "1");
    expect(level1Cell).toHaveAttribute("title", "2026-06-05 · 1/3 steps");

    const level2Cell = screen.getByTestId("heatmap-cell-2026-06-10");
    expect(level2Cell).toHaveAttribute("data-level", "2");
    expect(level2Cell).toHaveAttribute("title", "2026-06-10 · 2/3 steps");

    const todayCell = screen.getByTestId("heatmap-cell-2026-06-15");
    expect(todayCell).toHaveAttribute("data-level", "3");
    expect(todayCell).toHaveAttribute(
      "title",
      "2026-06-15 · 3/3 steps · Sleep-Well Complete",
    );
    expect(todayCell.className).toContain("ring-2");
    expect(todayCell.className).toContain("ring-[var(--al-on-surface)]/40");

    // Live reactive update when today's progress is reset to 0/3
    act(() => {
      recordDailyDisciplineProgress("2026-06-15", 0);
    });
    expect(screen.getByTestId("heatmap-cell-2026-06-15")).toHaveAttribute(
      "data-level",
      "0",
    );
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent(
      "2d",
    );
    expect(screen.getByTestId("heatmap-best-streak")).toHaveTextContent("9d");
  });
});
