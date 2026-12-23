"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, Flame, Moon, ShieldCheck } from "lucide-react";

import {
  computeDisciplineStreak,
  getDisciplineHktDateKey,
  useDisciplineHistory,
  type DisciplineHeatmapCell,
} from "@/lib/discipline-streak-store";
import { cn } from "@/lib/utils";

export interface DisciplineHeatmapCardProps {
  /** Optional fixed HKT date key (`YYYY-MM-DD`) for deterministic rendering/tests. */
  todayHktKey?: string;
  /** Optional fixed Date override converted to Asia/Hong_Kong (`YYYY-MM-DD`). */
  now?: Date;
}

const CELL_LEVEL_CLASS: Readonly<Record<0 | 1 | 2 | 3, string>> = {
  0: "bg-[var(--al-surface-card)] border border-[var(--al-outline)]/70",
  1: "bg-[var(--al-gold)]/20 border border-[var(--al-gold)]/30",
  2: "bg-[var(--al-gold)]/55 border border-[var(--al-gold)]/60",
  3: "bg-[var(--al-gold)] border border-[var(--al-gold)]",
};

function formatCellTooltip(cell: DisciplineHeatmapCell): string {
  return `${cell.dateKey} · ${cell.stepsDone}/3 steps${
    cell.completed ? " · Sleep-Well Complete" : ""
  }`;
}

export function DisciplineHeatmapCard({
  todayHktKey,
  now,
}: DisciplineHeatmapCardProps = {}) {
  const history = useDisciplineHistory();

  const resolvedTodayKey = useMemo(() => {
    if (todayHktKey) return todayHktKey;
    return getDisciplineHktDateKey(now);
  }, [todayHktKey, now]);

  const summary = useMemo(
    () => computeDisciplineStreak(history, resolvedTodayKey),
    [history, resolvedTodayKey],
  );

  const firstCell = summary.cells[0];
  const lastCell = summary.cells[summary.cells.length - 1];

  return (
    <section
      id="discipline-heatmap"
      data-testid="discipline-heatmap-card"
      aria-label="30-Day Execution Consistency heatmap"
      className="al-print-block scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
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

      <div className="min-w-0 max-w-full space-y-4 p-5 sm:p-6">
        {/* Header & 3 Crisp Tabular-Nums Mini-Stats */}
        <div className="flex min-w-0 max-w-full flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="al-eyebrow">Sleep-Well Discipline Ritual</span>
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

          <div className="grid min-w-0 shrink-0 grid-cols-3 gap-2">
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3 py-2">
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
                <span>{summary.currentStreakDays}d</span>
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3 py-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                Best Streak
              </div>
              <div
                data-testid="heatmap-best-streak"
                className="mt-0.5 font-heading text-lg font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
              >
                {summary.bestStreakDays}d
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3 py-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                30-Day Rate
              </div>
              <div
                data-testid="heatmap-consistency-pct"
                className="mt-0.5 font-heading text-lg font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
              >
                {summary.consistencyPct}%
              </div>
            </div>
          </div>
        </div>

        {/* Rolling 30-Day Brushed-Gold Heatmap Grid */}
        <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)]/80 bg-[var(--al-surface-elevated)]/75 p-3.5">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
            <span>
              {firstCell?.shortLabel ?? "30d ago"} →{" "}
              {lastCell?.shortLabel ?? "Today"} (HKT)
            </span>
            <span className="font-mono text-[11px] font-semibold text-[var(--al-on-surface)]">
              {summary.completedLast30Days} / 30 complete
            </span>
          </div>

          <div
            role="grid"
            aria-label="30-day Sleep-Well discipline heatmap"
            className="grid min-w-0 max-w-full grid-cols-10 gap-1.5 sm:grid-cols-15"
          >
            {summary.cells.map((cell) => {
              const tooltip = formatCellTooltip(cell);
              return (
                <div
                  key={cell.dateKey}
                  role="gridcell"
                  data-testid={`heatmap-cell-${cell.dateKey}`}
                  data-level={cell.level}
                  data-today={cell.isToday ? "true" : undefined}
                  title={tooltip}
                  aria-label={tooltip}
                  className={cn(
                    "aspect-square min-h-[20px] w-full rounded-md transition-colors",
                    CELL_LEVEL_CLASS[cell.level],
                    cell.isToday && "ring-2 ring-[var(--al-on-surface)]/40",
                  )}
                />
              );
            })}
          </div>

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
                  {lvl === 0 ? <span>0</span> : lvl === 3 ? <span>3/3</span> : null}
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
      </div>
    </section>
  );
}
