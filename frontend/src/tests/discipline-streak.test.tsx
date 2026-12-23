import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DisciplineHeatmapCard,
  computeDisciplineMilestones,
} from "@/components/DisciplineHeatmapCard";
import * as deskAudio from "@/lib/desk-audio";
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
  vi.useRealTimers();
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

  it("renders magnetic KPI tiles with AnimatedNumber totals, weekly/monthly consistency pill, and zero al-glass or backdrop-blur", () => {
    // 1 historical day outside 30d window + 2 days in last 7d -> 3 total Sleep-Well days, 2/7 weekly, 2/30 = 7% 30d
    recordDailyDisciplineProgress("2026-04-01", 3);
    recordDailyDisciplineProgress("2026-06-14", 3);
    recordDailyDisciplineProgress("2026-06-15", 3);

    render(<DisciplineHeatmapCard todayHktKey="2026-06-15" />);

    const card = screen.getByTestId("discipline-heatmap-card");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    // Weekly & Monthly Consistency Momentum Pill
    const consistencyPill = screen.getByTestId("discipline-consistency-pill");
    expect(consistencyPill).toHaveTextContent("Last 7d: 2/7 · 30d: 7%");

    // All 4 KPI stat tiles use .al-magnetic-card + AnimatedNumber tabular values
    const kpiIds = [
      "discipline-kpi-current-streak",
      "discipline-kpi-best-streak",
      "discipline-kpi-total-days",
      "discipline-kpi-consistency",
    ] as const;
    for (const id of kpiIds) {
      const tile = screen.getByTestId(id);
      expect(tile.className).toContain("al-magnetic-card");
      expect(tile.className).toContain("min-w-0");
    }

    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("2d");
    expect(screen.getByTestId("heatmap-best-streak")).toHaveTextContent("2d");
    expect(screen.getByTestId("heatmap-total-days")).toHaveTextContent("3 days");
    expect(screen.getByTestId("heatmap-consistency-pct")).toHaveTextContent("7%");
  });

  it("updates discipline-selected-day-pill cleanly on hover, focus, and click across completed, partial, and missed tiles", () => {
    recordDailyDisciplineProgress("2026-06-10", 2);
    recordDailyDisciplineProgress("2026-06-14", 3);
    recordDailyDisciplineProgress("2026-06-15", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-06-15" />);

    const selectedPill = screen.getByTestId("discipline-selected-day-pill");
    // Defaults to today HKT (zero layout shift on initial render)
    expect(selectedPill).toHaveTextContent(
      "2026-06-15 · ✓ Sleep-Well Routine Completed",
    );

    const missedCell = screen.getByTestId("heatmap-cell-2026-06-01");
    const partialCell = screen.getByTestId("heatmap-cell-2026-06-10");
    const completedCell = screen.getByTestId("heatmap-cell-2026-06-14");

    // Keyboard accessible button tiles with role="gridcell"
    expect(missedCell.tagName).toBe("BUTTON");
    expect(missedCell).toHaveAttribute("aria-label", "2026-06-01 · 0/3 steps");

    // Hover updates pill immediately, mouseLeave restores pinned/today date
    fireEvent.mouseEnter(missedCell);
    expect(selectedPill).toHaveTextContent("2026-06-01 · No check-in logged");

    const grid = screen.getByRole("grid", {
      name: /30-day sleep-well discipline heatmap/i,
    });
    fireEvent.mouseLeave(grid);
    expect(selectedPill).toHaveTextContent(
      "2026-06-15 · ✓ Sleep-Well Routine Completed",
    );

    // Focus updates pill for keyboard users
    fireEvent.focus(partialCell);
    expect(selectedPill).toHaveTextContent("2026-06-10 · 2/3 steps logged");

    // Click pins the selected historical day and plays subtle tick cue
    fireEvent.click(completedCell);
    expect(selectedPill).toHaveTextContent(
      "2026-06-14 · ✓ Sleep-Well Routine Completed",
    );
    expect(completedCell).toHaveAttribute("aria-selected", "true");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("renders Share Streak button (print:hidden), downloads PNG card, plays desk tick sound, and flips to emerald ✓ Saved PNG for 2s", async () => {
    vi.useFakeTimers();

    recordDailyDisciplineProgress("2026-06-14", 3);
    recordDailyDisciplineProgress("2026-06-15", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-streak-card");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const { unmount } = render(
        <DisciplineHeatmapCard todayHktKey="2026-06-15" />,
      );

      const shareBtn = screen.getByTestId("discipline-share-streak-btn");
      expect(shareBtn).toHaveTextContent("Share Streak");
      expect(shareBtn.className).toContain("print:hidden");

      await act(async () => {
        fireEvent.click(shareBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(downloads).toEqual([
        "marketpulse-discipline-streak-2026-06-15.svg",
      ]);
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      expect(shareBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      // Holds emerald confirmation for 2s, then reverts cleanly
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(shareBtn).toHaveTextContent("Share Streak");
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-streak-card");

      // Unmount mid-timer leaves zero errors
      await act(async () => {
        fireEvent.click(shareBtn);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("computes discipline milestones accurately across 0d, 5d, 14d, and 30d histories", () => {
    function buildConsecutiveHistory(days: number, todayKey = "2026-06-15") {
      const history: Record<string, DailyDisciplineRecord> = {};
      const [y, m, d] = todayKey.split("-").map(Number);
      const todayMs = Date.UTC(y, m - 1, d);
      for (let i = 0; i < days; i += 1) {
        const dt = new Date(todayMs - i * 86_400_000);
        const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
        history[key] = makeRecord(3);
      }
      return history;
    }

    // 0d history -> 0 unlocked, 3 nights to 3-Day Spark, 0%
    const m0 = computeDisciplineMilestones(
      computeDisciplineStreak({}, "2026-06-15"),
    );
    expect(m0.unlockedCount).toBe(0);
    expect(m0.items.map((i) => [i.id, i.unlocked])).toEqual([
      ["spark3", false],
      ["week7", false],
      ["iron14", false],
      ["pro30", false],
    ]);
    expect(m0.nextMilestone?.id).toBe("spark3");
    expect(m0.nextMilestone?.label).toBe("3-Day Spark");
    expect(m0.remainingDays).toBe(3);
    expect(m0.progressPct).toBe(0);

    // 5d history -> spark3 unlocked, 2 nights to 7-Day Sleep-Well Week, 71%
    const m5 = computeDisciplineMilestones(
      computeDisciplineStreak(buildConsecutiveHistory(5), "2026-06-15"),
    );
    expect(m5.unlockedCount).toBe(1);
    expect(m5.items.map((i) => [i.id, i.unlocked])).toEqual([
      ["spark3", true],
      ["week7", false],
      ["iron14", false],
      ["pro30", false],
    ]);
    expect(m5.nextMilestone?.id).toBe("week7");
    expect(m5.nextMilestone?.label).toBe("7-Day Sleep-Well Week");
    expect(m5.remainingDays).toBe(2);
    expect(m5.progressPct).toBe(71);

    // 14d history -> spark3, week7, iron14 unlocked; 16 nights to 30-Day Pro Routine, 47%
    const m14 = computeDisciplineMilestones(
      computeDisciplineStreak(buildConsecutiveHistory(14), "2026-06-15"),
    );
    expect(m14.unlockedCount).toBe(3);
    expect(m14.items.map((i) => [i.id, i.unlocked])).toEqual([
      ["spark3", true],
      ["week7", true],
      ["iron14", true],
      ["pro30", false],
    ]);
    expect(m14.nextMilestone?.id).toBe("pro30");
    expect(m14.nextMilestone?.label).toBe("30-Day Pro Routine");
    expect(m14.remainingDays).toBe(16);
    expect(m14.progressPct).toBe(47);

    // 30d history -> all 4 unlocked, nextMilestone null, remainingDays 0, 100%
    const m30 = computeDisciplineMilestones(
      computeDisciplineStreak(buildConsecutiveHistory(30), "2026-06-15"),
    );
    expect(m30.unlockedCount).toBe(4);
    expect(m30.items.every((i) => i.unlocked)).toBe(true);
    expect(m30.nextMilestone).toBeNull();
    expect(m30.remainingDays).toBe(0);
    expect(m30.progressPct).toBe(100);
  });

  it("renders discipline-milestones-strip with 4 responsive badges, next-milestone progress copy, and zero al-glass", () => {
    // 5-day streak ending today -> 3-Day Spark unlocked, 2 more nights to unlock 7-Day Sleep-Well Week
    const days = [
      "2026-06-11",
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
      "2026-06-15",
    ];
    for (const day of days) {
      recordDailyDisciplineProgress(day, 3);
    }

    render(<DisciplineHeatmapCard todayHktKey="2026-06-15" />);

    const strip = screen.getByTestId("discipline-milestones-strip");
    expect(strip.className).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("backdrop-blur");
    expect(strip.querySelector(".grid-cols-2.sm\\:grid-cols-4")).not.toBeNull();

    expect(strip).toHaveTextContent("1/4 unlocked");
    expect(screen.getByTestId("discipline-next-milestone")).toHaveTextContent(
      "2 more nights to unlock 7-Day Sleep-Well Week",
    );

    expect(screen.getByTestId("discipline-milestone-spark3")).toHaveAttribute(
      "data-unlocked",
      "true",
    );
    expect(screen.getByTestId("discipline-milestone-spark3")).toHaveTextContent(
      "3-Day Spark",
    );
    expect(screen.getByTestId("discipline-milestone-week7")).toHaveAttribute(
      "data-unlocked",
      "false",
    );
    expect(screen.getByTestId("discipline-milestone-iron14")).toHaveAttribute(
      "data-unlocked",
      "false",
    );
    expect(screen.getByTestId("discipline-milestone-pro30")).toHaveAttribute(
      "data-unlocked",
      "false",
    );
  });

  it("displays All 4 Institutional Discipline Milestones Unlocked when all 30 rolling days are completed", () => {
    const todayMs = Date.UTC(2026, 5, 15);
    for (let i = 0; i < 30; i += 1) {
      const dt = new Date(todayMs - i * 86_400_000);
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
      recordDailyDisciplineProgress(key, 3);
    }

    render(<DisciplineHeatmapCard todayHktKey="2026-06-15" />);

    const strip = screen.getByTestId("discipline-milestones-strip");
    expect(strip).toHaveTextContent("4/4 unlocked");
    expect(screen.getByTestId("discipline-next-milestone")).toHaveTextContent(
      "All 4 Institutional Discipline Milestones Unlocked",
    );
    for (const id of ["spark3", "week7", "iron14", "pro30"] as const) {
      expect(screen.getByTestId(`discipline-milestone-${id}`)).toHaveAttribute(
        "data-unlocked",
        "true",
      );
    }
    expect(
      screen.queryByTestId("discipline-quick-checkin-btn"),
    ).not.toBeInTheDocument();
  });

  it("logs today's Sleep-Well check-in in 1 click via discipline-quick-checkin-btn, plays complete sound, updates KPIs/milestones live, and hides once completed", () => {
    // 2 completed days ending yesterday -> today is not yet completed, 1 more night to unlock 3-Day Spark
    recordDailyDisciplineProgress("2026-06-13", 3);
    recordDailyDisciplineProgress("2026-06-14", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-06-15" />);

    const card = screen.getByTestId("discipline-heatmap-card");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    const checkInBtn = screen.getByTestId("discipline-quick-checkin-btn");
    expect(checkInBtn).toHaveTextContent("Log Today's Check-In");
    expect(checkInBtn.className).toContain("print:hidden");
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("2d");
    expect(screen.getByTestId("discipline-next-milestone")).toHaveTextContent(
      "1 more night to unlock 3-Day Spark",
    );
    expect(screen.getByTestId("heatmap-cell-2026-06-15")).toHaveAttribute(
      "data-level",
      "0",
    );

    fireEvent.click(checkInBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(getDisciplineHistory()["2026-06-15"]).toMatchObject({
      stepsDone: 3,
      completed: true,
    });
    expect(screen.getByTestId("heatmap-cell-2026-06-15")).toHaveAttribute(
      "data-level",
      "3",
    );
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("3d");
    expect(screen.getByTestId("discipline-milestone-spark3")).toHaveAttribute(
      "data-unlocked",
      "true",
    );
    expect(screen.getByTestId("discipline-next-milestone")).toHaveTextContent(
      "4 more nights to unlock 7-Day Sleep-Well Week",
    );
    expect(
      screen.queryByTestId("discipline-quick-checkin-btn"),
    ).not.toBeInTheDocument();
  });
});
