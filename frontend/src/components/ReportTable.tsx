"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";
import type { ReportSummary } from "@/types/api";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type ReportTableSortMode = "newest" | "confidence" | "news";

export interface ReportTableProps {
  reports: ReportSummary[];
}

const SORT_OPTIONS: ReadonlyArray<{ id: ReportTableSortMode; label: string }> = [
  { id: "newest", label: "Newest" },
  { id: "confidence", label: "Confidence" },
  { id: "news", label: "News" },
];

/**
 * Normalizes a report confidence score on the `0..1`, `0..10`, or `0..100`
 * scale cleanly to an integer percentage `0..100`.
 * Returns `null` when the score is null, undefined, NaN, or non-finite.
 */
export function normalizeReportConfidencePct(
  score: number | null | undefined,
): number | null {
  if (typeof score !== "number" || !Number.isFinite(score)) return null;
  if (score <= 0) return 0;
  const pct =
    score <= 1 ? score * 100 : score <= 10 ? score * 10 : score;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

function normalizeConfidenceTenScale(
  score: number | null | undefined,
): number | null {
  if (typeof score !== "number" || !Number.isFinite(score)) return null;
  if (score <= 0) return 0;
  const scaled = score <= 1 ? score * 10 : score <= 10 ? score : score / 10;
  return Math.max(0, Math.min(10, scaled));
}

function formatReportConfidence(score: number | null | undefined): string | null {
  const ten = normalizeConfidenceTenScale(score);
  if (ten === null) return null;
  return `${ten.toFixed(1)}/10`;
}

function formatReportDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

function compareNewest(a: ReportSummary, b: ReportSummary): number {
  const timeA = parseTimestampMs(a.created_at);
  const timeB = parseTimestampMs(b.created_at);
  if (timeA !== timeB) return timeB - timeA;
  return b.id - a.id;
}

/**
 * Non-mutating deterministic sort for sector report summaries.
 * - `"newest"`: `created_at` descending, then `id` descending
 * - `"confidence"`: normalized confidence descending (`null` last), then newest
 * - `"news"`: `news_used` descending, then newest
 */
export function sortReportSummaries(
  reports: readonly ReportSummary[],
  sortBy: ReportTableSortMode,
): ReportSummary[] {
  const copy = [...reports];
  copy.sort((a, b) => {
    if (sortBy === "confidence") {
      const confA = normalizeReportConfidencePct(a.confidence_score);
      const confB = normalizeReportConfidencePct(b.confidence_score);
      if (confA === null && confB !== null) return 1;
      if (confA !== null && confB === null) return -1;
      if (confA !== null && confB !== null && confA !== confB) {
        return confB - confA;
      }
      return compareNewest(a, b);
    }

    if (sortBy === "news") {
      const newsA = Number.isFinite(a.news_used)
        ? a.news_used
        : Number.NEGATIVE_INFINITY;
      const newsB = Number.isFinite(b.news_used)
        ? b.news_used
        : Number.NEGATIVE_INFINITY;
      if (newsA !== newsB) return newsB - newsA;
      return compareNewest(a, b);
    }

    return compareNewest(a, b);
  });
  return copy;
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

/**
 * Generates an institutional Markdown summary table for sector reports.
 * Returns `""` when `reports` is empty.
 */
export function buildReportTableMarkdown(
  reports: readonly ReportSummary[],
): string {
  if (reports.length === 0) return "";

  const lines: string[] = [
    "# MarketPulse Sector Reports Summary",
    "",
    "| Sector | Date | Confidence | Validation | News Used |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const report of reports) {
    const sector = escapeMarkdownCell(
      report.sector_name || report.sector_id || "—",
    );
    const date = escapeMarkdownCell(formatReportDate(report.created_at));
    const confidence = formatReportConfidence(report.confidence_score) ?? "—";
    const validation = report.validation_status?.trim()
      ? escapeMarkdownCell(report.validation_status)
      : "—";
    const newsUsed = Number.isFinite(report.news_used)
      ? String(report.news_used)
      : "—";

    lines.push(
      `| ${sector} | ${date} | ${confidence} | ${validation} | ${newsUsed} |`,
    );
  }

  return lines.join("\n");
}

type ValidationTone = "emerald" | "rose" | "slate";

function getValidationTone(status: string | null | undefined): ValidationTone {
  const norm = (status ?? "").trim().toLowerCase();
  if (!norm) return "slate";
  if (
    norm === "passed" ||
    norm === "verified" ||
    norm === "pass" ||
    /^pass(ed)?\b/.test(norm) ||
    /^verified\b/.test(norm)
  ) {
    return "emerald";
  }
  if (norm === "failed" || norm === "fail" || /^fail(ed)?\b/.test(norm)) {
    return "rose";
  }
  return "slate";
}

function validationPillClass(tone: ValidationTone): string {
  if (tone === "emerald") {
    return "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d281f] dark:text-emerald-300";
  }
  if (tone === "rose") {
    return "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1218] dark:text-rose-300";
  }
  return "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300";
}

type ConfidenceTone = "emerald" | "gold" | "rose";

function getConfidenceTone(pct: number): ConfidenceTone {
  if (pct >= 75) return "emerald";
  if (pct >= 50) return "gold";
  return "rose";
}

function confidenceFillClass(tone: ConfidenceTone): string {
  if (tone === "emerald") return "bg-emerald-600 dark:bg-emerald-500";
  if (tone === "gold") return "bg-[var(--al-gold)]";
  return "bg-rose-600 dark:bg-rose-500";
}

export function ReportTable({ reports }: ReportTableProps) {
  const [sortBy, setSortBy] = useState<ReportTableSortMode>("newest");
  const [copiedTable, setCopiedTable] = useState(false);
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

  const sortedReports = useMemo(
    () => sortReportSummaries(reports, sortBy),
    [reports, sortBy],
  );

  if (reports.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No reports found.
      </p>
    );
  }

  function handleSelectSort(mode: ReportTableSortMode) {
    setSortBy(mode);
    playDeskSound("tick");
  }

  async function handleCopyTable() {
    const markdown = buildReportTableMarkdown(sortedReports);
    if (!markdown) return;
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedTable(true);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = setTimeout(() => {
      copyResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedTable(false);
      }
    }, 2000);
  }

  return (
    <div data-testid="report-table" className="min-w-0 max-w-full space-y-3">
      {/* Editorial controls toolbar */}
      <div
        data-testid="report-table-toolbar"
        className="print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
      >
        <div
          className="flex min-w-0 flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Sort reports"
        >
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Sort
          </span>
          {SORT_OPTIONS.map((option) => {
            const active = sortBy === option.id;
            return (
              <button
                key={option.id}
                type="button"
                data-testid={`report-table-sort-${option.id}`}
                aria-pressed={active}
                onClick={() => handleSelectSort(option.id)}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  active
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)]/60 hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {sortedReports.length}{" "}
            {sortedReports.length === 1 ? "report" : "reports"}
          </span>
          <button
            type="button"
            data-testid="report-table-copy-btn"
            onClick={() => void handleCopyTable()}
            aria-label={
              copiedTable
                ? "Copied reports table"
                : "Copy reports table as Markdown"
            }
            title="Copy Table (.md)"
            className={cn(
              "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
              copiedTable
                ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                : "border-[var(--al-outline)] bg-white text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-200 dark:hover:text-white",
            )}
          >
            {copiedTable ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden />
                <span>Copy Table</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile: stacked solid opaque cards so the 5 columns never overflow a phone. */}
      <ul
        data-testid="report-table-mobile"
        className="space-y-3 md:hidden"
      >
        {sortedReports.map((r) => {
          const confidencePct = normalizeReportConfidencePct(
            r.confidence_score,
          );
          const confidenceLabel = formatReportConfidence(r.confidence_score);
          const confidenceTone =
            confidencePct !== null ? getConfidenceTone(confidencePct) : null;
          const validationTone = getValidationTone(r.validation_status);

          return (
            <li
              key={r.id}
              data-testid={`report-card-${r.id}`}
              className="min-w-0 max-w-full"
            >
              <Link
                href={`/reports/${r.id}`}
                className="block min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white p-4 transition-colors hover:border-[var(--al-gold)]/70 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#161e2e] dark:hover:bg-[#1d273b]"
              >
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <span className="min-w-0 break-words font-semibold text-foreground">
                    {r.sector_name}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                    {formatReportDate(r.created_at)}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Confidence</dt>
                    <dd className="mt-1">
                      {confidencePct !== null &&
                      confidenceLabel !== null &&
                      confidenceTone !== null ? (
                        <div className="flex flex-col gap-1">
                          <span className="font-medium tabular-nums">
                            {confidenceLabel}
                          </span>
                          <span
                            data-testid={`report-confidence-bar-mobile-${r.id}`}
                            data-confidence-pct={confidencePct}
                            data-tone={confidenceTone}
                            aria-hidden="true"
                            className="block h-[3px] w-full max-w-[64px] overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
                          >
                            <span
                              className={cn(
                                "block h-full rounded-full transition-all",
                                confidenceFillClass(confidenceTone),
                              )}
                              style={{ width: `${confidencePct}%` }}
                            />
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Validation</dt>
                    <dd className="mt-1">
                      {r.validation_status ? (
                        <span
                          data-testid={`report-validation-mobile-${r.id}`}
                          data-validation-tone={validationTone}
                          className={cn(
                            "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold capitalize",
                            validationPillClass(validationTone),
                          )}
                        >
                          {r.validation_status}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </dd>
                  </div>
                  <div className="min-w-0 text-right">
                    <dt className="text-xs text-muted-foreground">News used</dt>
                    <dd className="mt-1 font-mono tabular-nums">{r.news_used}</dd>
                  </div>
                </dl>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Desktop: solid opaque institutional table. */}
      <div
        data-testid="report-table-desktop"
        className="hidden overflow-hidden rounded-xl border border-[var(--al-outline)] bg-white md:block dark:bg-[#161e2e]"
      >
        <Table className="bg-white dark:bg-[#161e2e]">
          <TableHeader className="bg-slate-50 dark:bg-[#0f172a]">
            <TableRow className="border-[var(--al-outline)] hover:bg-transparent">
              <TableHead className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Sector
              </TableHead>
              <TableHead className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Date
              </TableHead>
              <TableHead className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Confidence
              </TableHead>
              <TableHead className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Validation
              </TableHead>
              <TableHead className="text-right text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                News used
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedReports.map((r) => {
              const confidencePct = normalizeReportConfidencePct(
                r.confidence_score,
              );
              const confidenceLabel = formatReportConfidence(
                r.confidence_score,
              );
              const confidenceTone =
                confidencePct !== null
                  ? getConfidenceTone(confidencePct)
                  : null;
              const validationTone = getValidationTone(r.validation_status);

              return (
                <TableRow
                  key={r.id}
                  data-testid={`report-row-${r.id}`}
                  className="border-[var(--al-outline)] bg-white transition-colors hover:bg-slate-50 dark:bg-[#161e2e] dark:hover:bg-[#1d273b]"
                >
                  <TableCell>
                    <Link
                      href={`/reports/${r.id}`}
                      className="font-semibold text-foreground transition-colors hover:text-[var(--al-gold)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                    >
                      {r.sector_name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm tabular-nums text-muted-foreground">
                    {formatReportDate(r.created_at)}
                  </TableCell>
                  <TableCell>
                    {confidencePct !== null &&
                    confidenceLabel !== null &&
                    confidenceTone !== null ? (
                      <div className="inline-flex items-center gap-2">
                        <span className="text-sm font-medium tabular-nums">
                          {confidenceLabel}
                        </span>
                        <span
                          data-testid={`report-confidence-bar-${r.id}`}
                          data-confidence-pct={confidencePct}
                          data-tone={confidenceTone}
                          role="progressbar"
                          aria-label={`${r.sector_name} confidence`}
                          aria-valuenow={confidencePct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="inline-block h-[3px] w-14 shrink-0 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
                        >
                          <span
                            className={cn(
                              "block h-full rounded-full transition-all",
                              confidenceFillClass(confidenceTone),
                            )}
                            style={{ width: `${confidencePct}%` }}
                          />
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {r.validation_status ? (
                      <span
                        data-testid={`report-validation-${r.id}`}
                        data-validation-tone={validationTone}
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold capitalize",
                          validationPillClass(validationTone),
                        )}
                      >
                        {r.validation_status}
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm tabular-nums">
                    {r.news_used}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
