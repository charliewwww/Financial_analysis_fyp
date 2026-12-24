import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DisciplineHeatmapCard,
  buildDisciplineStreakMarkdown,
  computeDisciplineMilestones,
  computeWeeklyDisciplineMomentum,
  computeWeeklyMarketDayGoal,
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

  it("updates heatmap-day-inspector cleanly on hover, focus, and click across completed, partial, and rest tiles", () => {
    recordDailyDisciplineProgress("2026-06-10", 2);
    recordDailyDisciplineProgress("2026-06-14", 3);
    recordDailyDisciplineProgress("2026-06-15", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-06-15" />);

    const inspector = screen.getByTestId("heatmap-day-inspector");
    // Defaults to today HKT (zero layout shift on initial render)
    expect(inspector).toHaveTextContent(
      "2026-06-15 (Today) · 3/3 steps completed · Full Sleep-Well Day",
    );

    const missedCell = screen.getByTestId("heatmap-cell-2026-06-01");
    const partialCell = screen.getByTestId("heatmap-cell-2026-06-10");
    const completedCell = screen.getByTestId("heatmap-cell-2026-06-14");

    // Keyboard accessible button tiles with role="gridcell"
    expect(missedCell.tagName).toBe("BUTTON");
    expect(missedCell).toHaveAttribute("aria-label", "2026-06-01 · 0/3 steps");

    // Hover updates inspector immediately, mouseLeave restores pinned/today date
    fireEvent.mouseEnter(missedCell);
    expect(inspector).toHaveTextContent("2026-06-01 · 0/3 steps · Rest day");

    const grid = screen.getByRole("grid", {
      name: /30-day sleep-well discipline heatmap/i,
    });
    fireEvent.mouseLeave(grid);
    expect(inspector).toHaveTextContent(
      "2026-06-15 (Today) · 3/3 steps completed · Full Sleep-Well Day",
    );

    // Focus updates inspector for keyboard users
    fireEvent.focus(partialCell);
    expect(inspector).toHaveTextContent(
      "2026-06-10 · 2/3 steps logged · Partial check-in",
    );

    // Click pins the selected historical day and plays subtle tick cue
    fireEvent.click(completedCell);
    expect(inspector).toHaveTextContent(
      "2026-06-14 · 3/3 steps completed · Full Sleep-Well Day",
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
      screen.queryByTestId("heatmap-quick-log-today-btn"),
    ).not.toBeInTheDocument();
  });

  it("logs today's Sleep-Well check-in in 1 click via heatmap-quick-log-today-btn, plays complete sound, updates KPIs/milestones live, and hides once completed", () => {
    // 2 completed days ending yesterday -> today is not yet completed, 1 more night to unlock 3-Day Spark
    recordDailyDisciplineProgress("2026-06-13", 3);
    recordDailyDisciplineProgress("2026-06-14", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-06-15" />);

    const card = screen.getByTestId("discipline-heatmap-card");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    const checkInBtn = screen.getByTestId("heatmap-quick-log-today-btn");
    expect(checkInBtn).toHaveTextContent("Mark Today Done");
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
      screen.queryByTestId("heatmap-quick-log-today-btn"),
    ).not.toBeInTheDocument();
  });
});

describe("Cycle 107B: Interactive Day-Cell Inspector & Copy Streak Brief (.md)", () => {
  it("defaults heatmap-day-inspector cleanly to Today with solid opaque readout classes and zero Jump to Today button until an older date is inspected", () => {
    recordDailyDisciplineProgress("2026-12-23", 3);

    const { rerender } = render(
      <DisciplineHeatmapCard todayHktKey="2026-12-23" />,
    );

    const inspector = screen.getByTestId("heatmap-day-inspector");
    expect(inspector).toHaveTextContent(
      "2026-12-23 (Today) · 3/3 steps completed · Full Sleep-Well Day",
    );
    expect(inspector.className).toContain("bg-slate-50");
    expect(inspector.className).toContain("dark:bg-[#1e293b]");
    expect(inspector.className).toContain("border");
    expect(inspector.className).toContain("rounded-lg");
    expect(inspector.className).toContain("font-mono");
    expect(inspector.className).toContain("text-[11px]");
    expect(inspector.className).toContain("tabular-nums");
    expect(inspector.className).not.toContain("al-glass");
    expect(inspector.className).not.toContain("backdrop-blur");

    expect(screen.getByTestId("heatmap-cell-2026-12-23")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      screen.queryByTestId("heatmap-jump-today-btn"),
    ).not.toBeInTheDocument();

    // Uncompleted rest day Today renders clean 0/3 rest-day copy
    act(() => {
      recordDailyDisciplineProgress("2026-12-23", 0);
    });
    rerender(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-23 (Today) · 0/3 steps · Rest day",
    );
  });

  it("selects an earlier day cell with brushed-gold ring, plays tick, updates inspector, and resets cleanly via Jump to Today", () => {
    recordDailyDisciplineProgress("2026-12-18", 2);
    recordDailyDisciplineProgress("2026-12-23", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

    const restCell = screen.getByTestId("heatmap-cell-2026-12-10");
    const partialCell = screen.getByTestId("heatmap-cell-2026-12-18");
    const todayCell = screen.getByTestId("heatmap-cell-2026-12-23");

    // Clicking an earlier rest day pins it with brushed-gold ring + tick sound
    fireEvent.click(restCell);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(restCell).toHaveAttribute("data-level", "0");
    expect(restCell).toHaveAttribute("aria-selected", "true");
    expect(restCell).toHaveAttribute("data-selected", "true");
    expect(restCell.className).toContain("ring-2");
    expect(restCell.className).toContain("ring-[var(--al-gold)]");

    const inspector = screen.getByTestId("heatmap-day-inspector");
    expect(inspector).toHaveTextContent("2026-12-10 · 0/3 steps · Rest day");

    const jumpBtn = screen.getByTestId("heatmap-jump-today-btn");
    expect(jumpBtn).toHaveTextContent("Jump to Today");
    expect(jumpBtn.className).toContain("print:hidden");

    // Selecting another earlier partial day moves the brushed-gold selection cleanly
    fireEvent.click(partialCell);
    expect(partialCell).toHaveAttribute("data-level", "2");
    expect(partialCell).toHaveAttribute("aria-selected", "true");
    expect(partialCell.className).toContain("ring-2");
    expect(partialCell.className).toContain("ring-[var(--al-gold)]");
    expect(restCell).toHaveAttribute("aria-selected", "false");
    expect(inspector).toHaveTextContent(
      "2026-12-18 · 2/3 steps logged · Partial check-in",
    );

    // Clicking Jump to Today resets selection back to Today and plays tick
    soundSpy.mockClear();
    fireEvent.click(jumpBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(inspector).toHaveTextContent(
      "2026-12-23 (Today) · 3/3 steps completed · Full Sleep-Well Day",
    );
    expect(todayCell).toHaveAttribute("aria-selected", "true");
    expect(partialCell).toHaveAttribute("aria-selected", "false");
    expect(
      screen.queryByTestId("heatmap-jump-today-btn"),
    ).not.toBeInTheDocument();
  });

  it("buildDisciplineStreakMarkdown produces a complete Notion/Obsidian-ready packet with streaks, 30d active days, milestones (3d/7d/14d/30d), and next milestone progress", () => {
    const history: Record<string, DailyDisciplineRecord> = {
      // 9-day earlier best run
      "2026-11-26": makeRecord(3),
      "2026-11-27": makeRecord(3),
      "2026-11-28": makeRecord(3),
      "2026-11-29": makeRecord(3),
      "2026-11-30": makeRecord(3),
      "2026-12-01": makeRecord(3),
      "2026-12-02": makeRecord(3),
      "2026-12-03": makeRecord(3),
      "2026-12-04": makeRecord(3),
      // 3-day current streak ending on 2026-12-23 -> 12/30 = 40%
      "2026-12-21": makeRecord(3),
      "2026-12-22": makeRecord(3),
      "2026-12-23": makeRecord(3),
    };

    const summary = computeDisciplineStreak(history, "2026-12-23");
    const markdown = buildDisciplineStreakMarkdown(summary);

    expect(markdown).toContain(
      "# MarketPulse Sleep-Well Discipline Streak (2026-12-23)",
    );
    expect(markdown).toContain("- **Current Streak:** 3d (Today complete)");
    expect(markdown).toContain("- **Best Streak:** 9d");
    expect(markdown).toContain("- **30-Day Active Days:** 12/30 (40% consistency)");
    expect(markdown).toContain("- [x] **3d** — 3-Day Spark (Unlocked)");
    expect(markdown).toContain(
      "- [x] **7d** — 7-Day Sleep-Well Week (Unlocked)",
    );
    expect(markdown).toContain(
      "- [ ] **14d** — 14-Day Iron Discipline (Locked)",
    );
    expect(markdown).toContain("- [ ] **30d** — 30-Day Pro Routine (Locked)");
    expect(markdown).toContain(
      "- **Next Milestone:** 14-Day Iron Discipline (14d) — 5 more nights to unlock (64% complete)",
    );

    // Full 30/30 history unlocks all 4 milestones and reports 100% complete
    const fullHistory: Record<string, DailyDisciplineRecord> = {};
    const todayMs = Date.UTC(2026, 11, 23);
    for (let i = 0; i < 30; i += 1) {
      const dt = new Date(todayMs - i * 86_400_000);
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
      fullHistory[key] = makeRecord(3);
    }
    const fullMd = buildDisciplineStreakMarkdown(
      computeDisciplineStreak(fullHistory, "2026-12-23"),
      { isoDate: "2026-12-23" },
    );
    expect(fullMd).toContain("- **30-Day Active Days:** 30/30 (100% consistency)");
    expect(fullMd).toContain("- [x] **30d** — 30-Day Pro Routine (Unlocked)");
    expect(fullMd).toContain(
      "All 4 Institutional Discipline Milestones Unlocked (100% complete)",
    );
  });

  it("heatmap-copy-brief-btn copies Markdown brief, plays tick, flips to single-check emerald Copied Brief without literal checkmark for 2s, and reverts cleanly", async () => {
    recordDailyDisciplineProgress("2026-12-21", 3);
    recordDailyDisciplineProgress("2026-12-22", 3);
    recordDailyDisciplineProgress("2026-12-23", 3);

    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    vi.useFakeTimers();
    try {
      render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

      const copyBtn = screen.getByTestId("heatmap-copy-brief-btn");
      expect(copyBtn).toHaveTextContent("Copy Streak Brief");
      expect(copyBtn.className).toContain("print:hidden");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedMarkdown = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copiedMarkdown).toContain(
        "# MarketPulse Sleep-Well Discipline Streak (2026-12-23)",
      );
      expect(copiedMarkdown).toContain("- **Current Streak:** 3d (Today complete)");
      expect(copiedMarkdown).toContain("- **30-Day Active Days:** 3/30");
      expect(copiedMarkdown).toContain("- [x] **3d** — 3-Day Spark (Unlocked)");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Single-check emerald confirmation: Lucide <Check /> icon + "Copied Brief", ZERO literal "✓"
      expect(copyBtn).toHaveTextContent("Copied Brief");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn.className).toContain("bg-emerald-50");
      expect(copyBtn.className).toContain("text-emerald-700");
      expect(copyBtn.className).toContain("dark:bg-[#0f2922]");
      expect(copyBtn.className).toContain("dark:text-emerald-300");

      // Holds through 1900ms, reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("Copied Brief");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Streak Brief");
    } finally {
      vi.useRealTimers();
    }
  });

  it("cleans up heatmap-copy-brief-btn timeout via clearTimeout on unmount and avoids false confirmation on clipboard failure", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { unmount } = render(
        <DisciplineHeatmapCard todayHktKey="2026-12-23" />,
      );
      const copyBtn = screen.getByTestId("heatmap-copy-brief-btn");

      // 1. Clipboard failure skips confirmation state, sound, and timeout
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).not.toHaveBeenCalled();
      expect(copyBtn).toHaveTextContent("Copy Streak Brief");
      expect(vi.getTimerCount()).toBe(0);

      // 2. Clipboard success schedules 2s timeout; unmounting clears it cleanly
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveTextContent("Copied Brief");
      expect(vi.getTimerCount()).toBe(1);

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);

      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces zero .al-glass, zero backdrop-blur, and mobile overflow containment across inspector, Copy Streak Brief, and Jump to Today states", async () => {
    recordDailyDisciplineProgress("2026-12-23", 3);
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

    // Trigger both active states simultaneously (older day inspected + Copied Brief emerald)
    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-01"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("heatmap-copy-brief-btn"));
      await Promise.resolve();
    });

    const card = screen.getByTestId("discipline-heatmap-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).toContain("overflow-hidden");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    const inspector = screen.getByTestId("heatmap-day-inspector");
    expect(inspector.className).toContain("min-w-0");
    expect(inspector.className).toContain("max-w-full");
    expect(inspector.className).toContain("flex-wrap");

    expect(screen.getByTestId("heatmap-jump-today-btn")).toBeInTheDocument();
    expect(screen.getByTestId("heatmap-copy-brief-btn")).toHaveTextContent(
      "Copied Brief",
    );
  });
});

describe("Cycle 123C: 7-Day Momentum Trend & 1-Click Day-Cell Quick Log/Clear", () => {
  it("computeWeeklyDisciplineMomentum accurately computes up (+2d), steady, and down (-2d) trends across 30-day and short cell windows", () => {
    // Today = 2026-12-23
    // Current 7d window: 2026-12-17..2026-12-23
    // Prior 7d window:   2026-12-10..2026-12-16
    const upHistory: Record<string, DailyDisciplineRecord> = {
      "2026-12-11": makeRecord(3),
      "2026-12-12": makeRecord(3),
      "2026-12-18": makeRecord(3),
      "2026-12-19": makeRecord(3),
      "2026-12-22": makeRecord(3),
      "2026-12-23": makeRecord(3),
    };
    const up = computeWeeklyDisciplineMomentum(
      computeDisciplineStreak(upHistory, "2026-12-23").cells,
    );
    expect(up).toEqual({
      current7d: 4,
      prior7d: 2,
      delta: 2,
      trend: "up",
      label: "+2d vs prior wk",
    });

    const steadyHistory: Record<string, DailyDisciplineRecord> = {
      "2026-12-11": makeRecord(3),
      "2026-12-13": makeRecord(3),
      "2026-12-19": makeRecord(3),
      "2026-12-23": makeRecord(3),
    };
    const steady = computeWeeklyDisciplineMomentum(
      computeDisciplineStreak(steadyHistory, "2026-12-23").cells,
    );
    expect(steady).toEqual({
      current7d: 2,
      prior7d: 2,
      delta: 0,
      trend: "steady",
      label: "Steady vs prior wk",
    });

    const downHistory: Record<string, DailyDisciplineRecord> = {
      "2026-12-10": makeRecord(3),
      "2026-12-11": makeRecord(3),
      "2026-12-12": makeRecord(3),
      "2026-12-14": makeRecord(3),
      "2026-12-21": makeRecord(3),
      "2026-12-23": makeRecord(3),
    };
    const down = computeWeeklyDisciplineMomentum(
      computeDisciplineStreak(downHistory, "2026-12-23").cells,
    );
    expect(down).toEqual({
      current7d: 2,
      prior7d: 4,
      delta: -2,
      trend: "down",
      label: "-2d vs prior wk",
    });

    // Empty cells fallback cleanly to 0/0 steady
    expect(computeWeeklyDisciplineMomentum([])).toEqual({
      current7d: 0,
      prior7d: 0,
      delta: 0,
      trend: "steady",
      label: "Steady vs prior wk",
    });
  });

  it("renders discipline-momentum-badge with solid emerald, neutral, and calm amber styling across up, steady, and down states", () => {
    // 1. Steady (0 vs 0)
    const { rerender } = render(
      <DisciplineHeatmapCard todayHktKey="2026-12-23" />,
    );
    const badge = screen.getByTestId("discipline-momentum-badge");
    expect(badge).toHaveAttribute("data-trend", "steady");
    expect(badge).toHaveTextContent("Steady vs prior wk");
    expect(badge.className).toContain("bg-white");
    expect(badge.className).toContain("dark:bg-[#161e2e]");
    expect(badge.className).not.toContain("al-glass");

    // 2. Up (+2d vs prior wk) -> solid emerald
    act(() => {
      recordDailyDisciplineProgress("2026-12-22", 3);
      recordDailyDisciplineProgress("2026-12-23", 3);
    });
    rerender(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);
    expect(badge).toHaveAttribute("data-trend", "up");
    expect(badge).toHaveTextContent("+2d vs prior wk");
    expect(badge.className).toContain("bg-emerald-50");
    expect(badge.className).toContain("text-emerald-700");
    expect(badge.className).toContain("dark:bg-[#0f2922]");
    expect(badge.className).toContain("dark:text-emerald-300");

    // 3. Down (-2d vs prior wk: 2 in last 7d vs 4 in prior 7d) -> calm solid amber
    act(() => {
      recordDailyDisciplineProgress("2026-12-10", 3);
      recordDailyDisciplineProgress("2026-12-11", 3);
      recordDailyDisciplineProgress("2026-12-12", 3);
      recordDailyDisciplineProgress("2026-12-13", 3);
    });
    rerender(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);
    expect(badge).toHaveAttribute("data-trend", "down");
    expect(badge).toHaveTextContent("-2d vs prior wk");
    expect(badge.className).toContain("bg-amber-50");
    expect(badge.className).toContain("text-amber-800");
    expect(badge.className).toContain("dark:bg-[#2a1f0b]");
    expect(badge.className).toContain("dark:text-amber-300");
  });

  it("updates discipline-momentum-badge dynamically as days are logged and cleared via the inspector toggle", () => {
    // 1 day in prior week (2026-12-14), 1 day in current week (2026-12-22) -> Steady
    recordDailyDisciplineProgress("2026-12-14", 3);
    recordDailyDisciplineProgress("2026-12-22", 3);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

    const badge = screen.getByTestId("discipline-momentum-badge");
    expect(badge).toHaveAttribute("data-trend", "steady");
    expect(badge).toHaveTextContent("Steady vs prior wk");

    // Log today (2026-12-23) via heatmap-toggle-day-btn -> +1d vs prior wk ("up")
    fireEvent.click(screen.getByTestId("heatmap-toggle-day-btn"));
    expect(badge).toHaveAttribute("data-trend", "up");
    expect(badge).toHaveTextContent("+1d vs prior wk");

    // Clear today -> Steady, then clear 2026-12-22 -> -1d vs prior wk ("down")
    fireEvent.click(screen.getByTestId("heatmap-toggle-day-btn"));
    expect(badge).toHaveAttribute("data-trend", "steady");
    expect(badge).toHaveTextContent("Steady vs prior wk");

    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-22"));
    fireEvent.click(screen.getByTestId("heatmap-toggle-day-btn"));
    expect(badge).toHaveAttribute("data-trend", "down");
    expect(badge).toHaveTextContent("-1d vs prior wk");
  });

  it("heatmap-toggle-day-btn logs a pinned past day (Log 3/3) with brushed-gold contrast, plays complete sound, and recalculates streak/milestones live", () => {
    // 2026-12-21 and 2026-12-23 completed; pinning & logging gap day 2026-12-22 joins a 3-day streak & unlocks 3-Day Spark!
    recordDailyDisciplineProgress("2026-12-21", 3);
    recordDailyDisciplineProgress("2026-12-23", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("1d");
    expect(screen.getByTestId("discipline-milestone-spark3")).toHaveAttribute(
      "data-unlocked",
      "false",
    );

    const gapCell = screen.getByTestId("heatmap-cell-2026-12-22");
    expect(gapCell).toHaveAttribute("data-level", "0");
    fireEvent.click(gapCell);
    soundSpy.mockClear();

    const toggleBtn = screen.getByTestId("heatmap-toggle-day-btn");
    expect(toggleBtn).toHaveTextContent("Log 3/3");
    expect(toggleBtn).toHaveAttribute(
      "aria-label",
      "Log 3/3 Sleep-Well check-in for 2026-12-22",
    );
    expect(toggleBtn.className).toContain("al-print-hide");
    expect(toggleBtn.className).toContain("print:hidden");
    expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("bg-[#fef9eb]");
    expect(toggleBtn.className).toContain("text-[#7c5a00]");
    expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
    expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");

    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(getDisciplineHistory()["2026-12-22"]).toMatchObject({
      stepsDone: 3,
      completed: true,
    });
    expect(screen.getByTestId("heatmap-cell-2026-12-22")).toHaveAttribute(
      "data-level",
      "3",
    );
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("3d");
    expect(screen.getByTestId("heatmap-best-streak")).toHaveTextContent("3d");
    expect(screen.getByTestId("discipline-milestone-spark3")).toHaveAttribute(
      "data-unlocked",
      "true",
    );
    expect(screen.getByTestId("discipline-momentum-badge")).toHaveTextContent(
      "+3d vs prior wk",
    );
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-22 · 3/3 steps completed · Full Sleep-Well Day",
    );
    expect(toggleBtn).toHaveTextContent("Clear Day");
  });

  it("heatmap-toggle-day-btn clears a completed pinned past day (Clear Day) with neutral solid styling, plays tick sound, and drops cell to data-level=0", () => {
    recordDailyDisciplineProgress("2026-12-21", 3);
    recordDailyDisciplineProgress("2026-12-22", 3);
    recordDailyDisciplineProgress("2026-12-23", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("3d");
    expect(screen.getByTestId("discipline-milestone-spark3")).toHaveAttribute(
      "data-unlocked",
      "true",
    );

    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-22"));
    soundSpy.mockClear();

    const toggleBtn = screen.getByTestId("heatmap-toggle-day-btn");
    expect(toggleBtn).toHaveTextContent("Clear Day");
    expect(toggleBtn).toHaveAttribute(
      "aria-label",
      "Clear Sleep-Well check-in for 2026-12-22",
    );
    expect(toggleBtn.className).toContain("border-[var(--al-outline)]");
    expect(toggleBtn.className).toContain("bg-white");
    expect(toggleBtn.className).toContain("text-[var(--al-on-surface-muted)]");
    expect(toggleBtn.className).toContain("hover:border-rose-500/45");
    expect(toggleBtn.className).toContain("hover:text-rose-600");
    expect(toggleBtn.className).toContain("dark:bg-[#161e2e]");

    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getDisciplineHistory()["2026-12-22"]).toMatchObject({
      stepsDone: 0,
      completed: false,
    });
    expect(screen.getByTestId("heatmap-cell-2026-12-22")).toHaveAttribute(
      "data-level",
      "0",
    );
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("1d");
    expect(screen.getByTestId("discipline-milestone-spark3")).toHaveAttribute(
      "data-unlocked",
      "false",
    );
    expect(screen.getByTestId("discipline-momentum-badge")).toHaveTextContent(
      "+2d vs prior wk",
    );
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-22 · 0/3 steps · Rest day",
    );
    expect(toggleBtn).toHaveTextContent("Log 3/3");
  });

  it("heatmap-toggle-day-btn toggles Today seamlessly beside Today · HKT and syncs with heatmap-quick-log-today-btn", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

    const inspector = screen.getByTestId("heatmap-day-inspector");
    expect(inspector).toHaveTextContent("Today · HKT");
    expect(
      screen.getByTestId("heatmap-quick-log-today-btn"),
    ).toBeInTheDocument();

    const toggleBtn = screen.getByTestId("heatmap-toggle-day-btn");
    expect(toggleBtn).toHaveTextContent("Log 3/3");
    expect(toggleBtn).toHaveAttribute(
      "aria-label",
      "Log 3/3 Sleep-Well check-in for 2026-12-23",
    );

    // Log Today via inspector button -> hides header quick check-in button
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.getByTestId("heatmap-cell-2026-12-23")).toHaveAttribute(
      "data-level",
      "3",
    );
    expect(
      screen.queryByTestId("heatmap-quick-log-today-btn"),
    ).not.toBeInTheDocument();
    expect(toggleBtn).toHaveTextContent("Clear Day");

    // Clear Today via inspector button -> restores header quick check-in button
    soundSpy.mockClear();
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("heatmap-cell-2026-12-23")).toHaveAttribute(
      "data-level",
      "0",
    );
    expect(
      screen.getByTestId("heatmap-quick-log-today-btn"),
    ).toBeInTheDocument();
    expect(toggleBtn).toHaveTextContent("Log 3/3");
  });

  it("buildDisciplineStreakMarkdown includes 7-Day Momentum across up, steady, and down histories while preserving all existing lines", () => {
    const upHistory: Record<string, DailyDisciplineRecord> = {
      "2026-12-12": makeRecord(3),
      "2026-12-21": makeRecord(3),
      "2026-12-22": makeRecord(3),
      "2026-12-23": makeRecord(3),
    };
    const upMd = buildDisciplineStreakMarkdown(
      computeDisciplineStreak(upHistory, "2026-12-23"),
    );
    expect(upMd).toContain(
      "# MarketPulse Sleep-Well Discipline Streak (2026-12-23)",
    );
    expect(upMd).toContain("- **Current Streak:** 3d (Today complete)");
    expect(upMd).toContain("- **Best Streak:** 3d");
    expect(upMd).toContain("- **30-Day Active Days:** 4/30 (13% consistency)");
    expect(upMd).toContain("- **Last 7 Days:** 3/7");
    expect(upMd).toContain("- **7-Day Momentum:** +2d vs prior wk (3/7 vs 1/7 prior)");
    expect(upMd).toContain(
      "- **Today's Ritual (2026-12-23):** 3/3 steps completed · Full Sleep-Well Day",
    );
    expect(upMd).toContain("## Habit Milestones (1/4 Unlocked)");
    expect(upMd).toContain("## Next Milestone Progress");

    const steadyMd = buildDisciplineStreakMarkdown(
      computeDisciplineStreak({}, "2026-12-23"),
    );
    expect(steadyMd).toContain(
      "- **7-Day Momentum:** Steady vs prior wk (0/7 vs 0/7 prior)",
    );

    const downHistory: Record<string, DailyDisciplineRecord> = {
      "2026-12-10": makeRecord(3),
      "2026-12-11": makeRecord(3),
      "2026-12-12": makeRecord(3),
      "2026-12-23": makeRecord(3),
    };
    const downMd = buildDisciplineStreakMarkdown(
      computeDisciplineStreak(downHistory, "2026-12-23"),
    );
    expect(downMd).toContain(
      "- **7-Day Momentum:** -2d vs prior wk (1/7 vs 3/7 prior)",
    );
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, and print:hidden on Cycle 123C controls", () => {
    recordDailyDisciplineProgress("2026-12-22", 3);
    recordDailyDisciplineProgress("2026-12-23", 3);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

    const card = screen.getByTestId("discipline-heatmap-card");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    const momentumBadge = screen.getByTestId("discipline-momentum-badge");
    expect(momentumBadge.textContent).not.toContain("✓");
    expect(momentumBadge.querySelectorAll("svg")).toHaveLength(1);

    // Check Clear Day state -> zero literal checkmark, single SVG icon, print:hidden
    const toggleBtn = screen.getByTestId("heatmap-toggle-day-btn");
    expect(toggleBtn.className).toContain("al-print-hide");
    expect(toggleBtn.className).toContain("print:hidden");
    expect(toggleBtn.textContent).not.toContain("✓");
    expect(toggleBtn.querySelectorAll("svg")).toHaveLength(1);

    // Switch to uncompleted past day -> Log 3/3 state also has zero literal checkmark & single SVG icon
    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-05"));
    expect(toggleBtn).toHaveTextContent("Log 3/3");
    expect(toggleBtn.textContent).not.toContain("✓");
    expect(toggleBtn.querySelectorAll("svg")).toHaveLength(1);

    // Mobile overflow containment on inspector & header wrappers
    const inspector = screen.getByTestId("heatmap-day-inspector");
    expect(inspector.className).toContain("min-w-0");
    expect(inspector.className).toContain("max-w-full");
    expect(inspector.className).toContain("flex-wrap");
    expect(toggleBtn.parentElement?.className).toContain("flex-wrap");
    expect(toggleBtn.parentElement?.className).toContain("min-w-0");
    expect(toggleBtn.parentElement?.className).toContain("max-w-full");
  });
});

describe("Cycle 141C: Weekly Market-Day Goal (Mon–Fri) & 1-Click Mark Today Done", () => {
  it("computeWeeklyMarketDayGoal scores Monday cleanly (excluding prior week/weekend) and handles cross-year ISO week boundaries", () => {
    // 2026-12-21 is Monday; prior week Mon–Sun (Dec 14..20) completed should NOT bleed into the new week
    const priorWeekHistory: Record<string, DailyDisciplineRecord> = {
      "2026-12-14": makeRecord(3),
      "2026-12-15": makeRecord(3),
      "2026-12-16": makeRecord(3),
      "2026-12-17": makeRecord(3),
      "2026-12-18": makeRecord(3),
      "2026-12-19": makeRecord(3),
      "2026-12-20": makeRecord(3),
    };
    const mondayUnlogged = computeWeeklyMarketDayGoal(
      computeDisciplineStreak(priorWeekHistory, "2026-12-21").cells,
      "2026-12-21",
    );
    expect(mondayUnlogged).toEqual({
      completedThisWeek: 0,
      targetDays: 5,
      pct: 0,
      weekMet: false,
      weekDaysElapsed: 1,
    });

    const mondayLogged = computeWeeklyMarketDayGoal(
      computeDisciplineStreak(
        { ...priorWeekHistory, "2026-12-21": makeRecord(3) },
        "2026-12-21",
      ).cells,
      "2026-12-21",
    );
    expect(mondayLogged).toEqual({
      completedThisWeek: 1,
      targetDays: 5,
      pct: 20,
      weekMet: false,
      weekDaysElapsed: 1,
    });

    // Cross-year ISO week: Thursday 2026-01-01 belongs to Mon 2025-12-29 .. Fri 2026-01-02
    const crossYearHistory: Record<string, DailyDisciplineRecord> = {
      "2025-12-28": makeRecord(3), // Prior Sunday — excluded
      "2025-12-29": makeRecord(3), // Mon
      "2025-12-30": makeRecord(3), // Tue
      "2025-12-31": makeRecord(3), // Wed
      "2026-01-01": makeRecord(3), // Thu
    };
    expect(
      computeWeeklyMarketDayGoal(
        computeDisciplineStreak(crossYearHistory, "2026-01-01").cells,
        "2026-01-01",
      ),
    ).toEqual({
      completedThisWeek: 4,
      targetDays: 5,
      pct: 80,
      weekMet: false,
      weekDaysElapsed: 4,
    });
  });

  it("computeWeeklyMarketDayGoal scores mid-week Wednesday (partial vs full Mon–Wed) and ignores incomplete 2/3 days", () => {
    // 2026-12-23 is Wednesday (Mon=21, Tue=22, Wed=23)
    const partialMidWeek: Record<string, DailyDisciplineRecord> = {
      "2026-12-21": makeRecord(3),
      "2026-12-22": makeRecord(2), // Partial — not completed
      "2026-12-23": makeRecord(3),
    };
    expect(
      computeWeeklyMarketDayGoal(
        computeDisciplineStreak(partialMidWeek, "2026-12-23").cells,
        "2026-12-23",
      ),
    ).toEqual({
      completedThisWeek: 2,
      targetDays: 5,
      pct: 40,
      weekMet: false,
      weekDaysElapsed: 3,
    });

    const fullMonWed: Record<string, DailyDisciplineRecord> = {
      "2026-12-21": makeRecord(3),
      "2026-12-22": makeRecord(3),
      "2026-12-23": makeRecord(3),
    };
    expect(
      computeWeeklyMarketDayGoal(
        computeDisciplineStreak(fullMonWed, "2026-12-23").cells,
        "2026-12-23",
      ),
    ).toEqual({
      completedThisWeek: 3,
      targetDays: 5,
      pct: 60,
      weekMet: false,
      weekDaysElapsed: 3,
    });
  });

  it("computeWeeklyMarketDayGoal reaches weekMet=true and 100% on Friday 5/5 completion", () => {
    // 2026-12-25 is Friday (Mon=21..Fri=25)
    const fullWeekHistory: Record<string, DailyDisciplineRecord> = {
      "2026-12-21": makeRecord(3),
      "2026-12-22": makeRecord(3),
      "2026-12-23": makeRecord(3),
      "2026-12-24": makeRecord(3),
      "2026-12-25": makeRecord(3),
    };
    expect(
      computeWeeklyMarketDayGoal(
        computeDisciplineStreak(fullWeekHistory, "2026-12-25").cells,
        "2026-12-25",
      ),
    ).toEqual({
      completedThisWeek: 5,
      targetDays: 5,
      pct: 100,
      weekMet: true,
      weekDaysElapsed: 5,
    });
  });

  it("computeWeeklyMarketDayGoal scores Saturday and Sunday against that week's Mon–Fri without counting Sat/Sun, and handles empty cells", () => {
    // Mon–Thu completed (4/5), Friday skipped, Saturday & Sunday completed -> still 4/5 (weekMet: false)
    const weekendHistory: Record<string, DailyDisciplineRecord> = {
      "2026-12-21": makeRecord(3), // Mon
      "2026-12-22": makeRecord(3), // Tue
      "2026-12-23": makeRecord(3), // Wed
      "2026-12-24": makeRecord(3), // Thu
      // Fri 2026-12-25 skipped
      "2026-12-26": makeRecord(3), // Sat — must NOT count toward 5-weekday goal
      "2026-12-27": makeRecord(3), // Sun — must NOT count toward 5-weekday goal
    };

    expect(
      computeWeeklyMarketDayGoal(
        computeDisciplineStreak(weekendHistory, "2026-12-26").cells,
        "2026-12-26",
      ),
    ).toEqual({
      completedThisWeek: 4,
      targetDays: 5,
      pct: 80,
      weekMet: false,
      weekDaysElapsed: 5,
    });

    expect(
      computeWeeklyMarketDayGoal(
        computeDisciplineStreak(weekendHistory, "2026-12-27").cells,
        "2026-12-27",
      ),
    ).toEqual({
      completedThisWeek: 4,
      targetDays: 5,
      pct: 80,
      weekMet: false,
      weekDaysElapsed: 5,
    });

    // When Mon–Fri are all complete, Sunday still scores 5/5 weekMet: true
    expect(
      computeWeeklyMarketDayGoal(
        computeDisciplineStreak(
          { ...weekendHistory, "2026-12-25": makeRecord(3) },
          "2026-12-27",
        ).cells,
        "2026-12-27",
      ),
    ).toEqual({
      completedThisWeek: 5,
      targetDays: 5,
      pct: 100,
      weekMet: true,
      weekDaysElapsed: 5,
    });

    // Empty cells fallback cleanly
    expect(computeWeeklyMarketDayGoal([], "2026-12-23")).toEqual({
      completedThisWeek: 0,
      targetDays: 5,
      pct: 0,
      weekMet: false,
      weekDaysElapsed: 3,
    });
    expect(computeWeeklyMarketDayGoal([], "2026-12-27")).toEqual({
      completedThisWeek: 0,
      targetDays: 5,
      pct: 0,
      weekMet: false,
      weekDaysElapsed: 5,
    });
  });

  it("renders heatmap-weekly-goal-bar with live progressbar ARIA attributes, brushed-gold fill, and remaining count when below 5/5", () => {
    // Wed 2026-12-23 with Mon & Tue completed -> 2 / 5 market days (3 left, 40%)
    recordDailyDisciplineProgress("2026-12-21", 3);
    recordDailyDisciplineProgress("2026-12-22", 3);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

    const bar = screen.getByTestId("heatmap-weekly-goal-bar");
    expect(bar).toHaveAttribute("data-week-met", "false");
    expect(bar).toHaveTextContent("This Week (Mon–Fri) · 2 / 5 market days");

    const status = screen.getByTestId("heatmap-weekly-goal-status");
    expect(status).toHaveTextContent("3 left");
    expect(status).not.toHaveTextContent("Goal Met");

    const progressbar = within(bar).getByRole("progressbar");
    expect(progressbar).toHaveAttribute("aria-valuemin", "0");
    expect(progressbar).toHaveAttribute("aria-valuenow", "2");
    expect(progressbar).toHaveAttribute("aria-valuemax", "5");

    const fill = screen.getByTestId("heatmap-weekly-goal-fill");
    expect(fill.style.width).toBe("40%");
    expect(fill.style.backgroundColor).toBe("var(--al-gold)");
  });

  it("renders solid emerald Goal Met badge and emerald 100% progress bar on heatmap-weekly-goal-bar at 5/5", () => {
    for (const day of [
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
    ]) {
      recordDailyDisciplineProgress(day, 3);
    }

    render(<DisciplineHeatmapCard todayHktKey="2026-12-25" />);

    const bar = screen.getByTestId("heatmap-weekly-goal-bar");
    expect(bar).toHaveAttribute("data-week-met", "true");
    expect(bar).toHaveTextContent("This Week (Mon–Fri) · 5 / 5 market days");

    const status = screen.getByTestId("heatmap-weekly-goal-status");
    expect(status).toHaveTextContent("Goal Met");
    expect(status.textContent).not.toContain("✓");
    expect(status.querySelectorAll("svg")).toHaveLength(1);
    expect(status.className).toContain("bg-emerald-50");
    expect(status.className).toContain("text-emerald-700");
    expect(status.className).toContain("dark:bg-[#0f2922]");
    expect(status.className).toContain("dark:text-emerald-300");

    const progressbar = within(bar).getByRole("progressbar");
    expect(progressbar).toHaveAttribute("aria-valuenow", "5");
    expect(progressbar).toHaveAttribute("aria-valuemax", "5");

    const fill = screen.getByTestId("heatmap-weekly-goal-fill");
    expect(fill.style.width).toBe("100%");
    expect(fill.style.backgroundColor).toBe("var(--al-bullish)");
  });

  it("advances heatmap-weekly-goal-bar live when clicking heatmap-quick-log-today-btn and when backfilling a missed weekday cell", () => {
    // Fri 2026-12-25: Mon, Wed, Thu done (3/5); Tue (22) and Fri (25) still open
    recordDailyDisciplineProgress("2026-12-21", 3);
    recordDailyDisciplineProgress("2026-12-23", 3);
    recordDailyDisciplineProgress("2026-12-24", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-25" />);

    const bar = screen.getByTestId("heatmap-weekly-goal-bar");
    const progressbar = within(bar).getByRole("progressbar");
    expect(bar).toHaveTextContent("This Week (Mon–Fri) · 3 / 5 market days");
    expect(screen.getByTestId("heatmap-weekly-goal-status")).toHaveTextContent(
      "2 left",
    );
    expect(progressbar).toHaveAttribute("aria-valuenow", "3");

    // 1. Click Mark Today Done -> logs Friday 2026-12-25 -> jumps live to 4 / 5 (1 left)
    fireEvent.click(screen.getByTestId("heatmap-quick-log-today-btn"));
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(bar).toHaveTextContent("This Week (Mon–Fri) · 4 / 5 market days");
    expect(screen.getByTestId("heatmap-weekly-goal-status")).toHaveTextContent(
      "1 left",
    );
    expect(progressbar).toHaveAttribute("aria-valuenow", "4");
    expect(screen.getByTestId("heatmap-weekly-goal-fill").style.width).toBe(
      "80%",
    );
    expect(
      screen.queryByTestId("heatmap-quick-log-today-btn"),
    ).not.toBeInTheDocument();

    // 2. Backfill missed Tuesday 2026-12-22 via cell inspector -> reaches 5 / 5 Goal Met live!
    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-22"));
    fireEvent.click(screen.getByTestId("heatmap-toggle-day-btn"));

    expect(bar).toHaveAttribute("data-week-met", "true");
    expect(bar).toHaveTextContent("This Week (Mon–Fri) · 5 / 5 market days");
    expect(screen.getByTestId("heatmap-weekly-goal-status")).toHaveTextContent(
      "Goal Met",
    );
    expect(progressbar).toHaveAttribute("aria-valuenow", "5");
    expect(screen.getByTestId("heatmap-weekly-goal-fill").style.width).toBe(
      "100%",
    );
    expect(
      screen.getByTestId("heatmap-weekly-goal-fill").style.backgroundColor,
    ).toBe("var(--al-bullish)");
  });

  it("heatmap-quick-log-today-btn renders brushed-gold CTA when !todayCompleted, logs 3/3 + plays complete, hides when logged, and reappears if today is cleared via backfill", () => {
    recordDailyDisciplineProgress("2026-12-21", 3);
    recordDailyDisciplineProgress("2026-12-22", 3);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<DisciplineHeatmapCard todayHktKey="2026-12-23" />);

    const quickBtn = screen.getByTestId("heatmap-quick-log-today-btn");
    expect(quickBtn).toHaveTextContent("Mark Today Done");
    expect(quickBtn.textContent).not.toContain("✓");
    expect(quickBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(quickBtn.className).toContain("al-print-hide");
    expect(quickBtn.className).toContain("print:hidden");
    expect(quickBtn.className).toContain("border-[var(--al-gold)]");
    expect(quickBtn.className).toContain("bg-[#fef9eb]");
    expect(quickBtn.className).toContain("text-[#7c5a00]");
    expect(quickBtn.className).toContain("dark:bg-[#241d0c]");
    expect(quickBtn.className).toContain("dark:text-[#f5d57a]");

    // Click Mark Today Done -> records today 3/3, plays complete, increments streak & weekly goal, hides CTA
    fireEvent.click(quickBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(getDisciplineHistory()["2026-12-23"]).toMatchObject({
      stepsDone: 3,
      completed: true,
    });
    expect(screen.getByTestId("heatmap-cell-2026-12-23")).toHaveAttribute(
      "data-level",
      "3",
    );
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("3d");
    expect(screen.getByTestId("heatmap-weekly-goal-bar")).toHaveTextContent(
      "This Week (Mon–Fri) · 3 / 5 market days",
    );
    expect(
      screen.queryByTestId("heatmap-quick-log-today-btn"),
    ).not.toBeInTheDocument();

    // Clear Today via inspector backfill toggle -> CTA cleanly reappears & weekly goal decrements
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("heatmap-toggle-day-btn"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("heatmap-cell-2026-12-23")).toHaveAttribute(
      "data-level",
      "0",
    );
    expect(screen.getByTestId("heatmap-weekly-goal-bar")).toHaveTextContent(
      "This Week (Mon–Fri) · 2 / 5 market days",
    );
    const restoredBtn = screen.getByTestId("heatmap-quick-log-today-btn");
    expect(restoredBtn).toBeInTheDocument();
    expect(restoredBtn).toHaveTextContent("Mark Today Done");
  });

  it("enforces zero .al-glass, zero backdrop-blur, print:hidden, zero duplicate checkmarks, and mobile-safe wrapping across Cycle 141C surfaces", () => {
    // 1. Uncompleted Today (< 5/5) state
    const { rerender } = render(
      <DisciplineHeatmapCard todayHktKey="2026-12-23" />,
    );

    const card = screen.getByTestId("discipline-heatmap-card");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    const goalBar = screen.getByTestId("heatmap-weekly-goal-bar");
    expect(goalBar.className).toContain("min-w-0");
    expect(goalBar.className).toContain("max-w-full");
    expect(goalBar.firstElementChild?.className).toContain("flex-wrap");
    expect(goalBar.firstElementChild?.className).toContain("min-w-0");
    expect(goalBar.firstElementChild?.className).toContain("max-w-full");

    const quickBtn = screen.getByTestId("heatmap-quick-log-today-btn");
    expect(quickBtn.className).toContain("al-print-hide");
    expect(quickBtn.className).toContain("print:hidden");
    expect(quickBtn.className).toContain("max-w-full");
    expect(quickBtn.className).toContain("shrink-0");
    expect(quickBtn.parentElement?.className).toContain("flex-wrap");
    expect(quickBtn.textContent).not.toContain("✓");

    // 2. Completed 5/5 Goal Met state -> still zero .al-glass, zero backdrop-blur, zero literal checkmark
    act(() => {
      for (const day of [
        "2026-12-21",
        "2026-12-22",
        "2026-12-23",
        "2026-12-24",
        "2026-12-25",
      ]) {
        recordDailyDisciplineProgress(day, 3);
      }
    });
    rerender(<DisciplineHeatmapCard todayHktKey="2026-12-25" />);

    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");
    const status = screen.getByTestId("heatmap-weekly-goal-status");
    expect(status).toHaveTextContent("Goal Met");
    expect(status.textContent).not.toContain("✓");
    expect(status.querySelectorAll("svg")).toHaveLength(1);
  });
});
