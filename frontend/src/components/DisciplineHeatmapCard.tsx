"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  ImageDown,
  Lock,
  Minus,
  Moon,
  RotateCcw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import {
  computeDisciplineStreak,
  getDisciplineHktDateKey,
  recordDailyDisciplineProgress,
  useDisciplineHistory,
  type DisciplineHeatmapCell,
  type DisciplineStreakSummary,
} from "@/lib/discipline-streak-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { downloadDisciplineStreakShareCardPng } from "@/lib/share-card-export";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

export interface DisciplineHeatmapCardProps {
  /** Optional fixed HKT date key (`YYYY-MM-DD`) for deterministic rendering/tests. */
  todayHktKey?: string;
  /** Optional fixed Date override converted to Asia/Hong_Kong (`YYYY-MM-DD`). */
  now?: Date;
}

export interface DisciplineMilestone {
  id: "spark3" | "week7" | "iron14" | "pro30";
  label: string;
  targetDays: number;
  unlocked: boolean;
}

export interface DisciplineMilestonesSummary {
  items: DisciplineMilestone[];
  unlockedCount: number;
  nextMilestone: DisciplineMilestone | null;
  remainingDays: number;
  progressPct: number;
}

const MILESTONE_DEFINITIONS: ReadonlyArray<{
  id: DisciplineMilestone["id"];
  label: string;
  targetDays: number;
}> = [
  { id: "spark3", label: "3-Day Spark", targetDays: 3 },
  { id: "week7", label: "7-Day Sleep-Well Week", targetDays: 7 },
  { id: "iron14", label: "14-Day Iron Discipline", targetDays: 14 },
  { id: "pro30", label: "30-Day Pro Routine", targetDays: 30 },
];

/**
 * Computes unlocked status and next-milestone progress across the 4
 * institutional Sleep-Well discipline milestones.
 */
export function computeDisciplineMilestones(
  summary: DisciplineStreakSummary,
): DisciplineMilestonesSummary {
  const bestStreakDays = Math.max(
    0,
    Number.isFinite(summary.bestStreakDays) ? summary.bestStreakDays : 0,
  );
  const currentStreakDays = Math.max(
    0,
    Number.isFinite(summary.currentStreakDays) ? summary.currentStreakDays : 0,
  );
  const completedLast30Days = Math.max(
    0,
    Number.isFinite(summary.completedLast30Days)
      ? summary.completedLast30Days
      : 0,
  );
  const bestOrCurrent = Math.max(bestStreakDays, currentStreakDays);

  const items: DisciplineMilestone[] = MILESTONE_DEFINITIONS.map((def) => ({
    id: def.id,
    label: def.label,
    targetDays: def.targetDays,
    unlocked:
      def.id === "pro30"
        ? bestOrCurrent >= 30 || completedLast30Days >= 30
        : bestOrCurrent >= def.targetDays,
  }));

  const unlockedCount = items.filter((item) => item.unlocked).length;
  const nextMilestone = items.find((item) => !item.unlocked) ?? null;

  if (!nextMilestone) {
    return {
      items,
      unlockedCount,
      nextMilestone: null,
      remainingDays: 0,
      progressPct: 100,
    };
  }

  const effectiveProgress =
    nextMilestone.id === "pro30"
      ? Math.max(bestOrCurrent, completedLast30Days)
      : bestOrCurrent;
  const remainingDays = Math.max(
    1,
    nextMilestone.targetDays - effectiveProgress,
  );
  const progressPct = Math.min(
    99,
    Math.max(
      0,
      Math.round((effectiveProgress / nextMilestone.targetDays) * 100),
    ),
  );

  return {
    items,
    unlockedCount,
    nextMilestone,
    remainingDays,
    progressPct,
  };
}

export interface WeeklyDisciplineMomentum {
  current7d: number;
  prior7d: number;
  delta: number;
  trend: "up" | "steady" | "down";
  label: string;
}

/**
 * Pure helper comparing completed Sleep-Well days in the last 7 days
 * (`cells.slice(-7)`) vs the prior 7 days (`cells.slice(-14, -7)`).
 */
export function computeWeeklyDisciplineMomentum(
  cells: readonly DisciplineHeatmapCell[],
): WeeklyDisciplineMomentum {
  const current7d = cells.slice(-7).filter((cell) => cell.completed).length;
  const prior7d = cells.slice(-14, -7).filter((cell) => cell.completed).length;
  const delta = current7d - prior7d;
  const trend: WeeklyDisciplineMomentum["trend"] =
    delta > 0 ? "up" : delta < 0 ? "down" : "steady";
  const label =
    delta > 0
      ? `+${delta}d vs prior wk`
      : delta < 0
        ? `${delta}d vs prior wk`
        : "Steady vs prior wk";

  return {
    current7d,
    prior7d,
    delta,
    trend,
    label,
  };
}

export interface WeeklyMarketDayGoal {
  completedThisWeek: number;
  targetDays: number;
  pct: number;
  weekMet: boolean;
  weekDaysElapsed: number;
}

const ISO_DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const UTC_MS_PER_DAY = 86_400_000;

function parseUtcDateKeyMs(dateKey: string): number | null {
  if (!ISO_DATE_KEY_PATTERN.test(dateKey)) return null;
  const [yStr, mStr, dStr] = dateKey.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function formatUtcDateKey(utcMs: number): string {
  const dt = new Date(utcMs);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Pure helper computing the Mon–Fri weekly market-day Sleep-Well goal for the
 * ISO week containing `todayHktKey` (`YYYY-MM-DD`, pure UTC/HKT date-only math
 * with zero local timezone drift).
 */
export function computeWeeklyMarketDayGoal(
  cells: readonly DisciplineHeatmapCell[],
  todayHktKey: string,
): WeeklyMarketDayGoal {
  const todayUtcMs =
    parseUtcDateKeyMs(todayHktKey) ??
    parseUtcDateKeyMs(getDisciplineHktDateKey()) ??
    Date.UTC(2026, 0, 1);

  const utcDay = new Date(todayUtcMs).getUTCDay();
  const isoDayOfWeek = utcDay === 0 ? 7 : utcDay;
  const mondayUtcMs = todayUtcMs - (isoDayOfWeek - 1) * UTC_MS_PER_DAY;

  const completedKeys = new Set<string>();
  for (const cell of cells) {
    if (cell.completed === true) {
      completedKeys.add(cell.dateKey);
    }
  }

  let completedThisWeek = 0;
  for (let offset = 0; offset < 5; offset += 1) {
    const weekdayKey = formatUtcDateKey(mondayUtcMs + offset * UTC_MS_PER_DAY);
    if (completedKeys.has(weekdayKey)) {
      completedThisWeek += 1;
    }
  }

  const targetDays = 5;
  const pct = Math.min(100, Math.round((completedThisWeek / targetDays) * 100));
  const weekMet = completedThisWeek >= targetDays;
  const weekDaysElapsed = Math.min(5, isoDayOfWeek);

  return {
    completedThisWeek,
    targetDays,
    pct,
    weekMet,
    weekDaysElapsed,
  };
}

export const HEATMAP_WINDOW_PRESETS = [7, 14, 30] as const;

export type DisciplineHeatmapWindowDays =
  (typeof HEATMAP_WINDOW_PRESETS)[number];

export interface DisciplineHeatmapWindowSlice {
  windowDays: DisciplineHeatmapWindowDays;
  cells: DisciplineHeatmapCell[];
  completedCount: number;
  totalCount: number;
  consistencyPct: number;
}

/**
 * Pure, non-mutating slicer returning the trailing `7d`, `14d`, or `30d`
 * heatmap window and its scoped completion metrics. Invalid window values
 * fall back cleanly to `30`.
 */
export function sliceDisciplineHeatmapWindow(
  cells: readonly DisciplineHeatmapCell[],
  windowDays: DisciplineHeatmapWindowDays = 30,
): DisciplineHeatmapWindowSlice {
  const validWindow: DisciplineHeatmapWindowDays =
    windowDays === 7 || windowDays === 14 || windowDays === 30
      ? windowDays
      : 30;
  const sliced = cells.slice(-validWindow);
  const completedCount = sliced.filter((cell) => cell.completed).length;
  const totalCount = sliced.length;
  const consistencyPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    windowDays: validWindow,
    cells: sliced,
    completedCount,
    totalCount,
    consistencyPct,
  };
}

const HEATMAP_GRID_COLS_CLASS: Readonly<
  Record<DisciplineHeatmapWindowDays, string>
> = {
  7: "grid-cols-7",
  14: "grid-cols-7 sm:grid-cols-14",
  30: "grid-cols-10 sm:grid-cols-15",
};

const CELL_LEVEL_CLASS: Readonly<Record<0 | 1 | 2 | 3, string>> = {
  0: "bg-[var(--al-surface-elevated)] border border-[var(--al-outline)]",
  1: "bg-[color-mix(in_srgb,var(--al-gold)_22%,var(--al-surface-elevated))] border border-[color-mix(in_srgb,var(--al-gold)_38%,var(--al-outline))]",
  2: "bg-[color-mix(in_srgb,var(--al-gold)_55%,var(--al-surface-elevated))] border border-[color-mix(in_srgb,var(--al-gold)_68%,var(--al-outline))]",
  3: "bg-[var(--al-gold)] border border-[var(--al-gold)]",
};

function formatCellTooltip(cell: DisciplineHeatmapCell): string {
  return `${cell.dateKey} · ${cell.stepsDone}/3 steps${
    cell.completed ? " · Sleep-Well Complete" : ""
  }`;
}

function formatInspectedDayStatus(cell: DisciplineHeatmapCell): string {
  const dateLabel = cell.isToday ? `${cell.dateKey} (Today)` : cell.dateKey;
  if (cell.completed) {
    return `${dateLabel} · 3/3 steps completed · Full Sleep-Well Day`;
  }
  if (cell.stepsDone > 0) {
    return `${dateLabel} · ${cell.stepsDone}/3 steps logged · Partial check-in`;
  }
  return `${dateLabel} · 0/3 steps · Rest day`;
}

export interface DisciplineStreakMarkdownOptions {
  /** Optional ISO calendar date override (`YYYY-MM-DD`) for the brief header. */
  isoDate?: string;
}

/**
 * Pure helper generating a Notion/Obsidian-ready Markdown brief summarizing
 * the user's Sleep-Well Discipline Streak, 30-day active days, habit milestone
 * unlocks (3d / 7d / 14d / 30d), and progress toward the next milestone.
 */
export function buildDisciplineStreakMarkdown(
  summary: DisciplineStreakSummary,
  options?: DisciplineStreakMarkdownOptions,
): string {
  const isoDate =
    options?.isoDate?.trim() || summary.todayKey || getDisciplineHktDateKey();
  const currentStreakDays = Math.max(
    0,
    Number.isFinite(summary.currentStreakDays)
      ? Math.round(summary.currentStreakDays)
      : 0,
  );
  const bestStreakDays = Math.max(
    0,
    Number.isFinite(summary.bestStreakDays)
      ? Math.round(summary.bestStreakDays)
      : 0,
  );
  const completedLast30Days = Math.max(
    0,
    Math.min(
      30,
      Number.isFinite(summary.completedLast30Days)
        ? Math.round(summary.completedLast30Days)
        : 0,
    ),
  );
  const consistencyPct = Math.max(
    0,
    Math.min(
      100,
      Number.isFinite(summary.consistencyPct)
        ? Math.round(summary.consistencyPct)
        : Math.round((completedLast30Days / 30) * 100),
    ),
  );
  const momentum = computeWeeklyDisciplineMomentum(summary.cells);
  const completedLast7Days = momentum.current7d;
  const todayCell =
    summary.cells.find((cell) => cell.isToday) ??
    summary.cells[summary.cells.length - 1];
  const todayStatus = todayCell
    ? todayCell.completed
      ? "3/3 steps completed · Full Sleep-Well Day"
      : todayCell.stepsDone > 0
        ? `${todayCell.stepsDone}/3 steps logged · Partial check-in`
        : "0/3 steps · Rest day"
    : summary.todayCompleted
      ? "3/3 steps completed · Full Sleep-Well Day"
      : "0/3 steps · Rest day";

  const milestones = computeDisciplineMilestones(summary);
  const milestoneLines = milestones.items.map(
    (item) =>
      `- [${item.unlocked ? "x" : " "}] **${item.targetDays}d** — ${item.label} (${item.unlocked ? "Unlocked" : "Locked"})`,
  );

  const nextMilestoneLine = milestones.nextMilestone
    ? `- **Next Milestone:** ${milestones.nextMilestone.label} (${milestones.nextMilestone.targetDays}d) — ${milestones.remainingDays} more ${milestones.remainingDays === 1 ? "night" : "nights"} to unlock (${milestones.progressPct}% complete)`
    : "- **Next Milestone:** All 4 Institutional Discipline Milestones Unlocked (100% complete)";

  const lines: string[] = [
    `# MarketPulse Sleep-Well Discipline Streak (${isoDate})`,
    "",
    `- **Current Streak:** ${currentStreakDays}d (${summary.todayCompleted ? "Today complete" : "Today pending"})`,
    `- **Best Streak:** ${bestStreakDays}d`,
    `- **30-Day Active Days:** ${completedLast30Days}/30 (${consistencyPct}% consistency)`,
    `- **Last 7 Days:** ${completedLast7Days}/7`,
    `- **7-Day Momentum:** ${momentum.label} (${momentum.current7d}/7 vs ${momentum.prior7d}/7 prior)`,
    `- **Today's Ritual (${isoDate}):** ${todayStatus}`,
    "",
    `## Habit Milestones (${milestones.unlockedCount}/4 Unlocked)`,
    "",
    ...milestoneLines,
    "",
    "## Next Milestone Progress",
    "",
    nextMilestoneLine,
    "",
    "_Generated from MarketPulse Sleep-Well Discipline Ritual (HKT). Rewards checking stops, passing noisy setups, and staging GTC orders — never overtrading._",
  ];

  return lines.join("\n");
}

export function DisciplineHeatmapCard({
  todayHktKey,
  now,
}: DisciplineHeatmapCardProps = {}) {
  const history = useDisciplineHistory();
  const magneticCardProps = useMagneticPointerProps<HTMLDivElement>();

  const [windowDays, setWindowDays] =
    useState<DisciplineHeatmapWindowDays>(30);
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);
  const [pinnedDateKey, setPinnedDateKey] = useState<string | null>(null);
  const [savedShareCard, setSavedShareCard] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);

  const mountedRef = useRef(true);
  const savedTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (savedTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
      if (copiedTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

  const resolvedTodayKey = useMemo(() => {
    if (todayHktKey) return todayHktKey;
    return getDisciplineHktDateKey(now);
  }, [todayHktKey, now]);

  const summary = useMemo(
    () => computeDisciplineStreak(history, resolvedTodayKey),
    [history, resolvedTodayKey],
  );

  const milestones = useMemo(
    () => computeDisciplineMilestones(summary),
    [summary],
  );

  const handleQuickCheckIn = useCallback(() => {
    recordDailyDisciplineProgress(resolvedTodayKey, 3);
    playDeskSound("complete");
  }, [resolvedTodayKey]);

  const handleJumpToToday = useCallback(() => {
    setPinnedDateKey(null);
    setHoveredDateKey(null);
    playDeskSound("tick");
  }, []);

  const handleCopyStreakBrief = useCallback(async () => {
    const markdown = buildDisciplineStreakMarkdown(summary, {
      isoDate: summary.todayKey,
    });
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedBrief(true);
    if (copiedTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(copiedTimerRef.current);
    }
    if (typeof window !== "undefined") {
      copiedTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setCopiedBrief(false);
        copiedTimerRef.current = null;
      }, 2000);
    }
  }, [summary]);

  const momentum = useMemo(
    () => computeWeeklyDisciplineMomentum(summary.cells),
    [summary.cells],
  );
  const completedLast7Days = momentum.current7d;

  const weeklyGoal = useMemo(
    () => computeWeeklyMarketDayGoal(summary.cells, summary.todayKey),
    [summary.cells, summary.todayKey],
  );

  const totalSleepWellDays = useMemo(() => {
    let total = 0;
    for (const [dateKey, record] of Object.entries(history)) {
      if (!record || dateKey > resolvedTodayKey) continue;
      if (record.completed === true || record.stepsDone >= 3) {
        total += 1;
      }
    }
    return Math.max(total, summary.completedLast30Days);
  }, [history, resolvedTodayKey, summary.completedLast30Days]);

  const windowSlice = useMemo(
    () => sliceDisciplineHeatmapWindow(summary.cells, windowDays),
    [summary.cells, windowDays],
  );

  const firstVisibleCell = windowSlice.cells[0];
  const lastVisibleCell = windowSlice.cells[windowSlice.cells.length - 1];
  const fallbackTodayCell = useMemo(
    () => windowSlice.cells.find((cell) => cell.isToday) ?? lastVisibleCell,
    [windowSlice.cells, lastVisibleCell],
  );

  const inspectedDateKey =
    hoveredDateKey ?? pinnedDateKey ?? summary.todayKey;

  const inspectedCell = useMemo(
    () =>
      windowSlice.cells.find((cell) => cell.dateKey === inspectedDateKey) ??
      fallbackTodayCell,
    [windowSlice.cells, inspectedDateKey, fallbackTodayCell],
  );

  const handleSelectWindow = useCallback(
    (nextWindow: DisciplineHeatmapWindowDays) => {
      if (nextWindow === windowDays) return;
      setWindowDays(nextWindow);
      setHoveredDateKey(null);
      if (pinnedDateKey) {
        const nextSlice = sliceDisciplineHeatmapWindow(
          summary.cells,
          nextWindow,
        );
        if (!nextSlice.cells.some((cell) => cell.dateKey === pinnedDateKey)) {
          setPinnedDateKey(null);
        }
      }
      playDeskSound("tick");
    },
    [windowDays, pinnedDateKey, summary.cells],
  );

  const handleToggleInspectedDay = useCallback(() => {
    if (!inspectedCell) return;
    if (inspectedCell.completed) {
      recordDailyDisciplineProgress(inspectedCell.dateKey, 0);
      playDeskSound("tick");
    } else {
      recordDailyDisciplineProgress(inspectedCell.dateKey, 3);
      playDeskSound("complete");
    }
  }, [inspectedCell]);

  const handleShareStreak = useCallback(async () => {
    playDeskSound("tick");
    const ok = await downloadDisciplineStreakShareCardPng({
      currentStreakDays: summary.currentStreakDays,
      bestStreakDays: summary.bestStreakDays,
      completedLast30Days: summary.completedLast30Days,
      consistencyPct: summary.consistencyPct,
      completedLast7Days,
      totalCompletedDays: totalSleepWellDays,
      todayCompleted: summary.todayCompleted,
      todayHktKey: summary.todayKey,
      cells: summary.cells,
      now,
    });

    if (!ok || !mountedRef.current) return;
    setSavedShareCard(true);
    if (savedTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(savedTimerRef.current);
    }
    if (typeof window !== "undefined") {
      savedTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setSavedShareCard(false);
        savedTimerRef.current = null;
      }, 2000);
    }
  }, [
    summary.currentStreakDays,
    summary.bestStreakDays,
    summary.completedLast30Days,
    summary.consistencyPct,
    summary.todayCompleted,
    summary.todayKey,
    summary.cells,
    completedLast7Days,
    totalSleepWellDays,
    now,
  ]);

  const formatDays = useCallback((v: number) => `${Math.round(v)}d`, []);
  const formatWhole = useCallback((v: number) => `${Math.round(v)}`, []);
  const formatPct = useCallback((v: number) => `${Math.round(v)}%`, []);

  return (
    <section
      id="discipline-heatmap"
      data-testid="discipline-heatmap-card"
      aria-label="30-Day Execution Consistency heatmap"
      className="al-print-block scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] shadow-[var(--al-shadow-premium)]"
    >
      {/* Brushed-gold institutional accent hairline */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full"
        style={{
          background: summary.todayCompleted
            ? "linear-gradient(90deg, transparent 0%, var(--al-bullish) 35%, var(--al-gold) 65%, transparent 100%)"
            : "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      <div className="min-w-0 max-w-full space-y-4 p-4 sm:p-6">
        {/* Header Row: Eyebrow, Consistency Momentum Pill & Share Streak PNG Action */}
        <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <span className="al-eyebrow">Sleep-Well Discipline Ritual</span>
              <span
                data-testid="discipline-consistency-pill"
                className={cn(
                  "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                  completedLast7Days >= 5 || summary.consistencyPct >= 70
                    ? "border-[var(--al-bullish)]/35 bg-[var(--al-green-bg)] text-[var(--al-green-fg)]"
                    : completedLast7Days > 0 || summary.completedLast30Days > 0
                      ? "border-[var(--al-gold)]/45 bg-[var(--al-surface)] text-[var(--al-on-surface)]"
                      : "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface-muted)]",
                )}
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-1.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      completedLast7Days >= 5 || summary.consistencyPct >= 70
                        ? "var(--al-bullish)"
                        : completedLast7Days > 0
                          ? "var(--al-gold)"
                          : "var(--al-on-surface-muted)",
                  }}
                />
                <span>
                  Last 7d: {completedLast7Days}/7 · 30d:{" "}
                  {summary.consistencyPct}%
                </span>
              </span>
              {summary.todayCompleted ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--al-bullish)]/35 bg-[var(--al-green-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--al-green-fg)]">
                  <Moon className="size-3 shrink-0" aria-hidden="true" />
                  <span>Today Complete</span>
                </span>
              ) : null}
            </div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)] sm:text-lg">
              30-Day Execution Consistency
            </h2>
            <p
              className="text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Rewards checking stops, passing noisy setups, and staging GTC
              orders — never overtrading.
            </p>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:justify-end">
            {!summary.todayCompleted ? (
              <button
                type="button"
                data-testid="heatmap-quick-log-today-btn"
                onClick={handleQuickCheckIn}
                title="Mark today's 3/3 Sleep-Well discipline check-in complete"
                className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
              >
                <CheckCircle2
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Mark Today Done</span>
              </button>
            ) : null}

            <button
              type="button"
              data-testid="heatmap-copy-brief-btn"
              onClick={() => void handleCopyStreakBrief()}
              title="Copy Sleep-Well Discipline Streak brief as Markdown"
              aria-label={
                copiedBrief
                  ? "Copied Discipline Streak brief as Markdown"
                  : "Copy Discipline Streak brief as Markdown"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                copiedBrief
                  ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-[#0f2922] dark:text-emerald-300"
                  : "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60",
              )}
            >
              {copiedBrief ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copied Brief</span>
                </>
              ) : (
                <>
                  <Copy
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Copy Streak Brief</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="discipline-share-streak-btn"
              onClick={() => void handleShareStreak()}
              title="Download 1200×630 institutional Discipline Streak PNG certificate"
              className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap bg-[var(--al-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={
                savedShareCard
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {savedShareCard ? (
                <span>✓ Saved PNG</span>
              ) : (
                <>
                  <ImageDown
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Share Streak</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 4 Magnetic Brushed-Gold KPI Stat Tiles */}
        <div
          data-testid="discipline-kpi-grid"
          className="grid min-w-0 max-w-full grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          <div
            {...magneticCardProps}
            data-testid="discipline-kpi-current-streak"
            className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)] px-3 py-2.5"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
              Current Streak
            </div>
            <div
              data-testid="heatmap-current-streak"
              className="mt-0.5 flex items-center gap-1 font-heading text-lg font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
            >
              {summary.currentStreakDays > 0 ? (
                <Flame
                  className="size-4 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
              ) : null}
              <AnimatedNumber
                value={summary.currentStreakDays}
                format={formatDays}
              />
            </div>
          </div>

          <div
            {...magneticCardProps}
            data-testid="discipline-kpi-best-streak"
            className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)] px-3 py-2.5"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
              Best Streak
            </div>
            <div
              data-testid="heatmap-best-streak"
              className="mt-0.5 font-heading text-lg font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
            >
              <AnimatedNumber
                value={summary.bestStreakDays}
                format={formatDays}
              />
            </div>
          </div>

          <div
            {...magneticCardProps}
            data-testid="discipline-kpi-total-days"
            className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)] px-3 py-2.5"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
              Total Sleep-Well
            </div>
            <div
              data-testid="heatmap-total-days"
              className="mt-0.5 flex items-baseline gap-1 font-heading text-lg font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
            >
              <AnimatedNumber
                value={totalSleepWellDays}
                format={formatWhole}
              />{" "}
              <span className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                {totalSleepWellDays === 1 ? "day" : "days"}
              </span>
            </div>
          </div>

          <div
            {...magneticCardProps}
            data-testid="discipline-kpi-consistency"
            className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)] px-3 py-2.5"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
              30-Day Rate
            </div>
            <div
              data-testid="heatmap-consistency-pct"
              className="mt-0.5 font-heading text-lg font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
            >
              <AnimatedNumber
                value={summary.consistencyPct}
                format={formatPct}
              />
            </div>
          </div>
        </div>

        {/* Compact Weekly Market-Day Goal (Mon–Fri) Progress Strip */}
        <div
          data-testid="heatmap-weekly-goal-bar"
          data-week-met={weeklyGoal.weekMet ? "true" : "false"}
          className="min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)] px-3.5 py-2.5"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 max-w-full items-center gap-1.5 text-xs">
              <Calendar
                className="size-3.5 shrink-0"
                style={{
                  color: weeklyGoal.weekMet
                    ? "var(--al-bullish)"
                    : "var(--al-gold)",
                }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words font-semibold text-[var(--al-on-surface)]">
                This Week (Mon–Fri) ·{" "}
                <span className="font-mono tabular-nums">
                  {weeklyGoal.completedThisWeek} / {weeklyGoal.targetDays}
                </span>{" "}
                market days
              </span>
            </div>

            {weeklyGoal.weekMet ? (
              <span
                data-testid="heatmap-weekly-goal-status"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-50 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-emerald-700 dark:border-emerald-400/40 dark:bg-[#0f2922] dark:text-emerald-300"
              >
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>Goal Met</span>
              </span>
            ) : (
              <span
                data-testid="heatmap-weekly-goal-status"
                className="inline-flex shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-white px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]"
              >
                {weeklyGoal.targetDays - weeklyGoal.completedThisWeek} left
              </span>
            )}
          </div>

          <div
            role="progressbar"
            aria-label="Weekly market-day discipline goal"
            aria-valuemin={0}
            aria-valuemax={weeklyGoal.targetDays}
            aria-valuenow={weeklyGoal.completedThisWeek}
            aria-valuetext={`${weeklyGoal.completedThisWeek} of ${weeklyGoal.targetDays} market days completed this week`}
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
          >
            <div
              data-testid="heatmap-weekly-goal-fill"
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${weeklyGoal.pct}%`,
                backgroundColor: weeklyGoal.weekMet
                  ? "var(--al-bullish)"
                  : "var(--al-gold)",
              }}
            />
          </div>
        </div>

        {/* Rolling 30-Day Brushed-Gold Heatmap Grid */}
        <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)] p-3.5">
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <span data-testid="heatmap-date-range">
                {firstVisibleCell?.shortLabel ??
                  `${windowSlice.windowDays}d ago`}{" "}
                → {lastVisibleCell?.shortLabel ?? "Today"} (HKT)
              </span>
              <div
                data-testid="heatmap-window-group"
                role="group"
                aria-label="Heatmap window zoom"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1"
              >
                {HEATMAP_WINDOW_PRESETS.map((days) => {
                  const isActive = windowDays === days;
                  return (
                    <button
                      key={days}
                      type="button"
                      data-testid={`heatmap-window-${days}`}
                      aria-pressed={isActive}
                      data-active={isActive ? "true" : "false"}
                      onClick={() => handleSelectWindow(days)}
                      className={cn(
                        "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e] dark:hover:border-[var(--al-gold)]/60 dark:hover:text-[var(--al-on-surface)]",
                      )}
                    >
                      {days}d
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <span
                data-testid="discipline-momentum-badge"
                data-trend={momentum.trend}
                title={`Last 7 days: ${momentum.current7d}/7 vs prior 7 days: ${momentum.prior7d}/7`}
                className={cn(
                  "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums",
                  momentum.trend === "up"
                    ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-[#0f2922] dark:text-emerald-300"
                    : momentum.trend === "down"
                      ? "border-amber-500/45 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-[#2a1f0b] dark:text-amber-300"
                      : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]",
                )}
              >
                {momentum.trend === "up" ? (
                  <TrendingUp className="size-3 shrink-0" aria-hidden="true" />
                ) : momentum.trend === "down" ? (
                  <TrendingDown className="size-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Minus className="size-3 shrink-0" aria-hidden="true" />
                )}
                <span>{momentum.label}</span>
              </span>
              <span
                data-testid="heatmap-window-summary"
                className="font-mono text-[11px] font-semibold text-[var(--al-on-surface)]"
              >
                {windowSlice.windowDays === 30
                  ? `${summary.completedLast30Days} / 30 complete`
                  : `${windowSlice.completedCount} / ${windowSlice.totalCount} complete (${windowSlice.consistencyPct}%)`}
              </span>
            </div>
          </div>

          <div
            role="grid"
            aria-label={`${windowSlice.windowDays}-day Sleep-Well discipline heatmap`}
            data-window-days={windowSlice.windowDays}
            onMouseLeave={() => setHoveredDateKey(null)}
            className={cn(
              "grid min-w-0 max-w-full gap-1.5",
              HEATMAP_GRID_COLS_CLASS[windowSlice.windowDays],
            )}
          >
            {windowSlice.cells.map((cell) => {
              const tooltip = formatCellTooltip(cell);
              const isInspected = inspectedCell?.dateKey === cell.dateKey;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  role="gridcell"
                  data-testid={`heatmap-cell-${cell.dateKey}`}
                  data-level={cell.level}
                  data-today={cell.isToday ? "true" : undefined}
                  data-selected={isInspected ? "true" : undefined}
                  aria-selected={isInspected}
                  title={tooltip}
                  aria-label={tooltip}
                  onMouseEnter={() => setHoveredDateKey(cell.dateKey)}
                  onFocus={() =>
                    setPinnedDateKey(cell.isToday ? null : cell.dateKey)
                  }
                  onClick={() => {
                    setHoveredDateKey(null);
                    setPinnedDateKey(cell.isToday ? null : cell.dateKey);
                    playDeskSound("tick");
                  }}
                  className={cn(
                    windowSlice.windowDays === 7
                      ? "h-9 min-h-[20px] sm:h-10"
                      : "aspect-square min-h-[20px]",
                    "w-full cursor-pointer rounded-md p-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    CELL_LEVEL_CLASS[cell.level],
                    cell.isToday && "ring-2 ring-[var(--al-on-surface)]/40",
                    isInspected &&
                      !cell.isToday &&
                      "ring-2 ring-[var(--al-gold)] ring-offset-1 ring-offset-[var(--al-surface)]",
                  )}
                />
              );
            })}
          </div>

          {/* Interactive Day-Cell Inspector Readout (solid opaque, zero layout shift) */}
          {inspectedCell ? (
            <div
              data-testid="heatmap-day-inspector"
              aria-live="polite"
              className="flex min-h-[36px] min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--al-outline)] bg-slate-50 px-3 py-2 font-mono text-[11px] tabular-nums dark:bg-[#1e293b]"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-block size-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: inspectedCell.completed
                      ? "var(--al-gold)"
                      : inspectedCell.stepsDone > 0
                        ? "var(--al-amber-bold)"
                        : "var(--al-on-surface-muted)",
                  }}
                />
                <span
                  className={cn(
                    "min-w-0 break-words font-semibold",
                    inspectedCell.completed
                      ? "text-[var(--al-on-surface)]"
                      : "text-[var(--al-on-surface-muted)]",
                  )}
                >
                  {formatInspectedDayStatus(inspectedCell)}
                </span>
              </div>

              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="heatmap-toggle-day-btn"
                  onClick={handleToggleInspectedDay}
                  aria-label={
                    inspectedCell.completed
                      ? `Clear Sleep-Well check-in for ${inspectedCell.dateKey}`
                      : `Log 3/3 Sleep-Well check-in for ${inspectedCell.dateKey}`
                  }
                  className={cn(
                    "al-print-hide print:hidden inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 font-sans text-[11px] font-semibold transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    inspectedCell.completed
                      ? "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-rose-500/45 hover:text-rose-600 dark:bg-[#161e2e] dark:hover:text-rose-400"
                      : "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fcf2d2] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312812]",
                  )}
                >
                  {inspectedCell.completed ? (
                    <>
                      <X className="size-3 shrink-0" aria-hidden="true" />
                      <span>Clear Day</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Log 3/3</span>
                    </>
                  )}
                </button>
                {!inspectedCell.isToday ? (
                  <button
                    type="button"
                    data-testid="heatmap-jump-today-btn"
                    onClick={handleJumpToToday}
                    className="al-print-hide print:hidden inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-[var(--al-gold)]/55 bg-white px-2 py-0.5 font-sans text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e]"
                  >
                    <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
                    <span>Jump to Today</span>
                  </button>
                ) : (
                  <span className="shrink-0 font-semibold text-[var(--al-on-surface-muted)]">
                    Today · HKT
                  </span>
                )}
              </div>
            </div>
          ) : null}

          {/* Intensity Legend & Action Link */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--al-on-surface-muted)]">
            <div className="flex flex-wrap items-center gap-1.5">
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Steps:</span>
              {([0, 1, 2, 3] as const).map((lvl) => (
                <span
                  key={lvl}
                  className="inline-flex items-center gap-1"
                  title={`${lvl}/3 steps`}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-block size-3 rounded-[3px]",
                      CELL_LEVEL_CLASS[lvl],
                    )}
                  />
                  {lvl === 0 ? (
                    <span>0</span>
                  ) : lvl === 3 ? (
                    <span>3/3</span>
                  ) : null}
                </span>
              ))}
            </div>

            <Link
              href="/"
              className="al-print-hide print:hidden inline-flex items-center gap-1 whitespace-nowrap font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={{ color: "var(--al-gold)" }}
            >
              <span>
                {summary.todayCompleted
                  ? "View Daily Queue"
                  : "Complete Today's Queue"}
              </span>
              <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Habit Retention Engine: Institutional Discipline Milestones */}
        <div
          data-testid="discipline-milestones-strip"
          aria-label="Institutional Discipline Milestones"
          className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)] p-3.5"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Award
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface)]">
                Discipline Milestones
              </span>
              <span className="rounded-full border border-[var(--al-outline)] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]">
                {milestones.unlockedCount}/4 unlocked
              </span>
            </div>

            <div
              data-testid="discipline-next-milestone"
              aria-live="polite"
              className={cn(
                "min-w-0 break-words font-mono text-[11px] font-semibold tabular-nums",
                milestones.nextMilestone === null
                  ? "text-[var(--al-green-fg)]"
                  : "text-[var(--al-on-surface-muted)]",
              )}
            >
              {milestones.nextMilestone ? (
                <span>
                  {milestones.remainingDays} more{" "}
                  {milestones.remainingDays === 1 ? "night" : "nights"} to
                  unlock{" "}
                  <span className="text-[var(--al-on-surface)]">
                    {milestones.nextMilestone.label}
                  </span>
                </span>
              ) : (
                <span>All 4 Institutional Discipline Milestones Unlocked</span>
              )}
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="Progress toward next discipline milestone"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={milestones.progressPct}
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
          >
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${milestones.progressPct}%`,
                background:
                  milestones.nextMilestone === null
                    ? "linear-gradient(90deg, var(--al-bullish) 0%, var(--al-gold) 100%)"
                    : "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
              }}
            />
          </div>

          <div className="grid min-w-0 max-w-full grid-cols-2 gap-2 sm:grid-cols-4">
            {milestones.items.map((item) => (
              <div
                key={item.id}
                data-testid={`discipline-milestone-${item.id}`}
                data-unlocked={item.unlocked ? "true" : "false"}
                className={cn(
                  "flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border px-2.5 py-2 transition-colors",
                  item.unlocked
                    ? "border-[color-mix(in_srgb,var(--al-gold)_55%,var(--al-outline))] bg-[color-mix(in_srgb,var(--al-gold)_12%,var(--al-surface-elevated))] text-[var(--al-on-surface)]"
                    : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]",
                )}
              >
                <div className="flex min-w-0 items-center justify-between gap-1.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider tabular-nums",
                      item.unlocked
                        ? "text-[var(--al-gold)]"
                        : "text-[var(--al-on-surface-muted)]",
                    )}
                  >
                    {item.unlocked ? (
                      <Check
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                    ) : (
                      <Lock
                        className="size-2.5 shrink-0 opacity-70"
                        aria-hidden="true"
                      />
                    )}
                    <span>{item.targetDays}d</span>
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide",
                      item.unlocked
                        ? "bg-[color-mix(in_srgb,var(--al-gold)_18%,var(--al-surface-elevated))] text-[var(--al-gold)]"
                        : "bg-[var(--al-gray-bg)] text-[var(--al-gray-fg)]",
                    )}
                  >
                    {item.unlocked ? "Unlocked" : "Locked"}
                  </span>
                </div>
                <div
                  className={cn(
                    "min-w-0 break-words text-[11.5px] font-semibold leading-tight",
                    item.unlocked
                      ? "text-[var(--al-on-surface)]"
                      : "text-[var(--al-on-surface-muted)]",
                  )}
                >
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
