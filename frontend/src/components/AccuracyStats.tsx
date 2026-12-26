"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";
import type { AccuracyStats } from "@/types/api";

export type AccuracyCalibrationGrade = "A" | "B" | "C" | "D" | "Pending";
export type AccuracyCalibrationTone =
  | "strong"
  | "good"
  | "mixed"
  | "weak"
  | "pending";

export interface AccuracyCalibrationResult {
  grade: AccuracyCalibrationGrade;
  label: string;
  tone: AccuracyCalibrationTone;
}

export type AccuracySignalTypeSortMode = "default" | "accuracy" | "total";

export type AccuracySignalTypeEntry = [
  string,
  NonNullable<AccuracyStats["by_signal_type"]>[string],
];

const SIGNAL_TYPE_SORT_OPTIONS: ReadonlyArray<{
  value: AccuracySignalTypeSortMode;
  label: string;
}> = [
  { value: "default", label: "Default" },
  { value: "accuracy", label: "Accuracy %" },
  { value: "total", label: "Volume" },
];

interface AccuracyStatsDisplayProps {
  stats: AccuracyStats;
}

type SignalBarTone = "emerald" | "gold" | "rose" | "neutral";

function formatWholeCount(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Math.round(value).toLocaleString("en-US");
}

function formatOneDecimalPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

function formatTwoDecimalPct(value: number): string {
  return `${value.toFixed(2)}%`;
}

function formatNullablePct(
  value: number | null | undefined,
  decimals: number,
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${value.toFixed(decimals)}%`;
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function compareNullableDesc(
  a: number | null | undefined,
  b: number | null | undefined,
): number {
  const aFinite = isFiniteNumber(a);
  const bFinite = isFiniteNumber(b);
  if (aFinite && bFinite) {
    return b - a;
  }
  if (aFinite !== bFinite) {
    return aFinite ? -1 : 1;
  }
  return 0;
}

/**
 * Deterministically sorts per-signal-type accuracy breakdown entries without
 * mutating the input array.
 * - "default": preserves original input order
 * - "accuracy": descending by accuracy_pct (null/non-finite last), tie-breaking
 *   by total descending, then original index
 * - "total": descending by total, tie-breaking by accuracy_pct descending
 *   (null/non-finite last), then original index
 */
export function sortAccuracyBySignalType(
  entries: readonly AccuracySignalTypeEntry[],
  sortBy: AccuracySignalTypeSortMode,
): AccuracySignalTypeEntry[] {
  if (entries.length === 0 || sortBy === "default") {
    return entries.slice();
  }

  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) => {
      const leftStats = left.entry[1];
      const rightStats = right.entry[1];

      if (sortBy === "accuracy") {
        const accuracyDiff = compareNullableDesc(
          leftStats.accuracy_pct,
          rightStats.accuracy_pct,
        );
        if (accuracyDiff !== 0) return accuracyDiff;

        const totalDiff = compareNullableDesc(
          leftStats.total,
          rightStats.total,
        );
        if (totalDiff !== 0) return totalDiff;

        return left.index - right.index;
      }

      const totalDiff = compareNullableDesc(leftStats.total, rightStats.total);
      if (totalDiff !== 0) return totalDiff;

      const accuracyDiff = compareNullableDesc(
        leftStats.accuracy_pct,
        rightStats.accuracy_pct,
      );
      if (accuracyDiff !== 0) return accuracyDiff;

      return left.index - right.index;
    })
    .map((item) => item.entry);
}

/**
 * Formats a concise resolved-coverage readout (`24/30 scored (80%)` or
 * `0/6 pending`), clamping negative, non-finite, or out-of-range inputs safely.
 */
export function formatAccuracyCoverageLabel(
  checked: number,
  total: number,
): string {
  const safeTotal =
    typeof total === "number" && Number.isFinite(total)
      ? Math.max(0, Math.floor(total))
      : 0;
  if (safeTotal === 0) return "";

  const rawChecked =
    typeof checked === "number" && Number.isFinite(checked)
      ? Math.floor(checked)
      : 0;
  const safeChecked = Math.max(0, Math.min(safeTotal, rawChecked));
  if (safeChecked === 0) {
    return `0/${safeTotal} pending`;
  }

  const pct = Math.round((safeChecked / safeTotal) * 100);
  return `${safeChecked}/${safeTotal} scored (${pct}%)`;
}

/**
 * Classifies institutional prediction calibration grade from directional
 * accuracy percentage and number of checked outcomes.
 */
export function computeAccuracyCalibrationGrade(
  directionAccuracyPct: number | null | undefined,
  checked: number,
): AccuracyCalibrationResult {
  if (
    typeof checked !== "number" ||
    !Number.isFinite(checked) ||
    checked <= 0 ||
    directionAccuracyPct == null ||
    !Number.isFinite(directionAccuracyPct)
  ) {
    return {
      grade: "Pending",
      label: "Awaiting Outcomes",
      tone: "pending",
    };
  }

  if (directionAccuracyPct >= 75) {
    return {
      grade: "A",
      label: "Institutional Edge",
      tone: "strong",
    };
  }
  if (directionAccuracyPct >= 60) {
    return {
      grade: "B",
      label: "Constructive Edge",
      tone: "good",
    };
  }
  if (directionAccuracyPct >= 50) {
    return {
      grade: "C",
      label: "Balanced Calibration",
      tone: "mixed",
    };
  }
  return {
    grade: "D",
    label: "Below Baseline",
    tone: "weak",
  };
}

/**
 * Builds a clean institutional Markdown accuracy summary with calibration grade,
 * overall KPI table, and optional per-signal-type accuracy breakdown table.
 */
export function buildAccuracyStatsMarkdown(
  stats: AccuracyStats,
  options?: { sortBy?: AccuracySignalTypeSortMode },
): string {
  const calibration = computeAccuracyCalibrationGrade(
    stats.direction_accuracy_pct,
    stats.checked,
  );
  const accuracyDisplay = formatNullablePct(stats.direction_accuracy_pct, 1);
  const errorDisplay = formatNullablePct(stats.avg_absolute_error_pct, 2);

  const lines: string[] = [
    "# MarketPulse Prediction Accuracy Summary",
    "",
    `- **Calibration Grade:** Grade ${calibration.grade} · ${calibration.label}`,
    "",
    "| Metric | Value | Detail |",
    "| --- | --- | --- |",
    `| Total Predictions | ${stats.total} | ${stats.checked} checked · ${stats.unchecked} unchecked |`,
    `| Direction Accuracy | ${accuracyDisplay} | ${stats.direction_correct}/${stats.checked} checked (${stats.direction_incorrect} incorrect) |`,
    `| Avg Absolute Error | ${errorDisplay} | Mean 1W magnitude deviation |`,
    `| Unchecked | ${stats.unchecked} | Awaiting price data |`,
  ];

  const sortBy: AccuracySignalTypeSortMode = options?.sortBy ?? "default";
  const byType = sortAccuracyBySignalType(
    Object.entries(stats.by_signal_type ?? {}),
    sortBy,
  );
  if (byType.length > 0) {
    lines.push(
      "",
      "## Accuracy by Signal Type",
      "",
      "| Signal Type | Total | Correct | Accuracy |",
      "| --- | --- | --- | --- |",
    );
    for (const [type, breakdown] of byType) {
      const label = escapeMarkdownCell(type);
      const pct = formatNullablePct(breakdown.accuracy_pct, 1);
      lines.push(
        `| ${label} | ${breakdown.total} | ${breakdown.correct} | ${pct} |`,
      );
    }
  }

  return lines.join("\n");
}

function gradePillClasses(tone: AccuracyCalibrationTone): string {
  switch (tone) {
    case "strong":
      return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300";
    case "good":
      return "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";
    case "mixed":
      return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-300";
    case "weak":
      return "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300";
    case "pending":
    default:
      return "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300";
  }
}

function resolveSignalBarMeta(accuracyPct: number | null | undefined): {
  pct: number;
  tone: SignalBarTone;
  fillClass: string;
} {
  if (typeof accuracyPct !== "number" || !Number.isFinite(accuracyPct)) {
    return {
      pct: 0,
      tone: "neutral",
      fillClass: "bg-slate-300 dark:bg-slate-600",
    };
  }
  const clamped = Number(Math.max(0, Math.min(100, accuracyPct)).toFixed(1));
  if (accuracyPct >= 65) {
    return {
      pct: clamped,
      tone: "emerald",
      fillClass: "bg-emerald-600 dark:bg-emerald-500",
    };
  }
  if (accuracyPct >= 50) {
    return {
      pct: clamped,
      tone: "gold",
      fillClass: "bg-[var(--al-gold)]",
    };
  }
  return {
    pct: clamped,
    tone: "rose",
    fillClass: "bg-rose-600 dark:bg-rose-500",
  };
}

function StatBlock({
  label,
  value,
  sub,
  testId,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  testId: string;
}) {
  const magneticProps = useMagneticPointerProps<HTMLDivElement>();

  return (
    <div
      data-testid={testId}
      {...magneticProps}
      className="al-magnetic-card min-w-0 max-w-full flex flex-col gap-0.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#0f172a]"
    >
      <div className="min-w-0 truncate text-2xl font-bold tabular-nums text-foreground">
        {value}
      </div>
      <span className="min-w-0 break-words text-xs font-medium text-muted-foreground">
        {label}
      </span>
      {sub && (
        <span className="min-w-0 break-words text-xs tabular-nums text-muted-foreground">
          {sub}
        </span>
      )}
    </div>
  );
}

export function AccuracyStatsDisplay({ stats }: AccuracyStatsDisplayProps) {
  const [copiedStats, setCopiedStats] = useState(false);
  const [typeSort, setTypeSort] =
    useState<AccuracySignalTypeSortMode>("default");
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
    };
  }, []);

  const calibration = computeAccuracyCalibrationGrade(
    stats.direction_accuracy_pct,
    stats.checked,
  );
  const coverageLabel = formatAccuracyCoverageLabel(stats.checked, stats.total);
  const isEarlySample =
    Number.isFinite(stats.checked) && stats.checked > 0 && stats.checked < 30;
  const byType = sortAccuracyBySignalType(
    Object.entries(stats.by_signal_type ?? {}),
    typeSort,
  );

  function handleSelectTypeSort(nextSort: AccuracySignalTypeSortMode) {
    setTypeSort(nextSort);
    playDeskSound("tick");
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }
    setCopiedStats(false);
  }

  async function handleCopyStats() {
    const markdown = buildAccuracyStatsMarkdown(stats, { sortBy: typeSort });
    if (!markdown) return;
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedStats(true);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = setTimeout(() => {
      copyResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedStats(false);
      }
    }, 2000);
  }

  return (
    <div
      data-testid="accuracy-stats-display"
      className="min-w-0 max-w-full space-y-6"
    >
      {/* Top-level numbers */}
      <Card
        data-testid="accuracy-stats-overall-card"
        className="min-w-0 max-w-full border border-[var(--al-outline)] bg-white shadow-xs ring-0 ring-transparent dark:bg-[#161e2e]"
      >
        <CardHeader className="min-w-0 max-w-full">
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
              <CardTitle>Overall Accuracy</CardTitle>
              <span
                data-testid="accuracy-stats-grade-pill"
                data-grade={calibration.grade}
                data-tone={calibration.tone}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight",
                  gradePillClasses(calibration.tone),
                )}
              >
                {`Grade ${calibration.grade} · ${calibration.label}`}
              </span>
              {coverageLabel && (
                <span
                  data-testid="accuracy-resolved-coverage-pill"
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
                >
                  {coverageLabel}
                </span>
              )}
              {isEarlySample && (
                <span
                  data-testid="accuracy-stats-early-sample-pill"
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold tracking-tight tabular-nums text-amber-900 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-300"
                >
                  {`Early sample · ${stats.checked} checked`}
                </span>
              )}
              {isFiniteNumber(stats.scored_rate_pct) && (
                <span
                  data-testid="accuracy-scored-rate-pill"
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tracking-tight tabular-nums text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
                >
                  {`${formatOneDecimalPct(stats.scored_rate_pct)} scored`}
                </span>
              )}
              {isFiniteNumber(stats.directional_share_pct) && (
                <span
                  data-testid="accuracy-directional-share-pill"
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tracking-tight tabular-nums text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
                >
                  {`${formatOneDecimalPct(stats.directional_share_pct)} directional`}
                </span>
              )}
            </div>

            <button
              type="button"
              data-testid="accuracy-stats-copy-btn"
              data-copied={copiedStats ? "true" : "false"}
              onClick={() => void handleCopyStats()}
              aria-label={
                copiedStats
                  ? "Copied prediction accuracy summary"
                  : "Copy prediction accuracy summary as Markdown"
              }
              title="Copy Stats (.md)"
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                copiedStats
                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                  : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-white",
              )}
            >
              {copiedStats ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden />
                  <span>Copy Stats</span>
                </>
              )}
            </button>
          </div>
        </CardHeader>
        <CardContent className="min-w-0 max-w-full">
          <div className="grid min-w-0 max-w-full grid-cols-2 gap-3.5 sm:grid-cols-4">
            <StatBlock
              testId="accuracy-kpi-tile-total"
              label="Total predictions"
              value={
                <AnimatedNumber
                  value={stats.total}
                  format={formatWholeCount}
                  testId="accuracy-kpi-total"
                />
              }
            />
            <StatBlock
              testId="accuracy-kpi-tile-direction"
              label="Direction accuracy"
              value={
                stats.direction_accuracy_pct != null &&
                Number.isFinite(stats.direction_accuracy_pct) ? (
                  <AnimatedNumber
                    value={stats.direction_accuracy_pct}
                    format={formatOneDecimalPct}
                    testId="accuracy-kpi-direction"
                  />
                ) : (
                  <span data-testid="accuracy-kpi-direction" className="tabular-nums">
                    —
                  </span>
                )
              }
              sub={`${stats.direction_correct}/${stats.checked} checked`}
            />
            <StatBlock
              testId="accuracy-kpi-tile-error"
              label="Avg absolute error"
              value={
                stats.avg_absolute_error_pct != null &&
                Number.isFinite(stats.avg_absolute_error_pct) ? (
                  <AnimatedNumber
                    value={stats.avg_absolute_error_pct}
                    format={formatTwoDecimalPct}
                    testId="accuracy-kpi-error"
                  />
                ) : (
                  <span data-testid="accuracy-kpi-error" className="tabular-nums">
                    —
                  </span>
                )
              }
            />
            <StatBlock
              testId="accuracy-kpi-tile-unchecked"
              label="Unchecked"
              value={
                <AnimatedNumber
                  value={stats.unchecked}
                  format={formatWholeCount}
                  testId="accuracy-kpi-unchecked"
                />
              }
              sub="awaiting price data"
            />
          </div>
        </CardContent>
      </Card>

      {/* Per signal type */}
      {byType.length > 0 && (
        <Card
          data-testid="accuracy-stats-by-type-card"
          className="min-w-0 max-w-full border border-[var(--al-outline)] bg-white shadow-xs ring-0 ring-transparent dark:bg-[#161e2e]"
        >
          <CardHeader className="min-w-0 max-w-full">
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5">
              <CardTitle>By Signal Type</CardTitle>
              {byType.length > 1 && (
                <div
                  data-testid="accuracy-type-sort-bar"
                  role="group"
                  aria-label="Sort signal types"
                  className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {SIGNAL_TYPE_SORT_OPTIONS.map((option) => {
                    const isActive = typeSort === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        data-testid={`accuracy-type-sort-${option.value}`}
                        aria-pressed={isActive}
                        data-active={isActive ? "true" : "false"}
                        onClick={() => handleSelectTypeSort(option.value)}
                        className={cn(
                          "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                          isActive
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#0f172a] dark:text-slate-300 dark:hover:text-white",
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="min-w-0 max-w-full">
            <div
              data-testid="accuracy-stats-by-type-table-wrap"
              className="min-w-0 max-w-full overflow-x-auto rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e]"
            >
              <Table className="bg-white dark:bg-[#161e2e]">
                <TableHeader className="bg-slate-50 dark:bg-[#0f172a]">
                  <TableRow className="border-[var(--al-outline)] hover:bg-transparent has-aria-expanded:bg-transparent">
                    <TableHead className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-600 dark:text-slate-300">
                      Signal type
                    </TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-[0.06em] text-slate-600 dark:text-slate-300">
                      Total
                    </TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-[0.06em] text-slate-600 dark:text-slate-300">
                      Correct
                    </TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-[0.06em] text-slate-600 dark:text-slate-300">
                      Accuracy
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byType.map(([type, breakdown]) => {
                    const bar = resolveSignalBarMeta(breakdown.accuracy_pct);
                    const hasPct =
                      typeof breakdown.accuracy_pct === "number" &&
                      Number.isFinite(breakdown.accuracy_pct);

                    return (
                      <TableRow
                        key={type}
                        className="border-[var(--al-outline)] bg-white transition-colors hover:bg-slate-50 has-aria-expanded:bg-slate-50 dark:bg-[#161e2e] dark:hover:bg-[#1d273b] dark:has-aria-expanded:bg-[#1d273b]"
                      >
                        <TableCell className="min-w-0 break-words font-medium capitalize text-foreground">
                          {type}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-foreground">
                          {breakdown.total}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-foreground">
                          {breakdown.correct}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          <div className="flex items-center justify-end gap-3">
                            <div
                              data-testid={`accuracy-type-bar-${type}`}
                              data-tone={bar.tone}
                              role="progressbar"
                              aria-label={`${type} accuracy`}
                              aria-valuenow={bar.pct}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              className="h-2 w-20 shrink-0 overflow-hidden rounded-full bg-slate-200 sm:w-24 dark:bg-slate-800"
                            >
                              <div
                                data-testid={`accuracy-type-bar-fill-${type}`}
                                className={cn(
                                  "h-full rounded-full transition-all duration-300",
                                  bar.fillClass,
                                )}
                                style={{ width: `${bar.pct}%` }}
                              />
                            </div>
                            <span className="w-12 shrink-0 text-right tabular-nums text-foreground">
                              {hasPct
                                ? `${(breakdown.accuracy_pct as number).toFixed(1)}%`
                                : "—"}
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
