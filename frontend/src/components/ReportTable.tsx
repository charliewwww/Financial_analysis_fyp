"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, Search, X } from "lucide-react";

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

export type ReportValidationFilter =
  | "all"
  | "verified"
  | "warnings"
  | "flagged";

export interface FilterReportSummariesOptions {
  validation?: ReportValidationFilter;
  query?: string;
}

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

type ValidationTone = "emerald" | "amber" | "rose" | "slate";

function getValidationTone(status: string | null | undefined): ValidationTone {
  const norm = (status ?? "").trim().toLowerCase();
  if (!norm) return "slate";
  if (
    norm.includes("warning") ||
    norm.includes("warn") ||
    /needs[\s_-]+review/.test(norm) ||
    norm.includes("caution")
  ) {
    return "amber";
  }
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

/**
 * Formats the verified/passed report ratio across a report summary list using
 * the exact same emerald validation classification as the status badges.
 * Returns `""` when `reports` is empty.
 */
export function formatReportVerifiedRate(
  reports: readonly ReportSummary[],
): string {
  if (reports.length === 0) return "";
  let verified = 0;
  for (const report of reports) {
    if (getValidationTone(report.validation_status) === "emerald") {
      verified += 1;
    }
  }
  const pct = Math.round((verified / reports.length) * 100);
  return `${verified}/${reports.length} verified (${pct}%)`;
}

/**
 * Non-mutating deterministic filter for sector report summaries.
 * - `validation`:
 *   - `"verified"` matches `getValidationTone(validation_status) === "emerald"`
 *   - `"warnings"` matches `getValidationTone(validation_status) === "amber"`
 *   - `"flagged"` matches `getValidationTone(validation_status) === "rose"`
 *   - `"all"` (default) matches every report
 * - `query`: case-insensitive substring match against `sector_name`, `sector_id`,
 *   and `validation_status`; all whitespace-separated tokens must match.
 */
export function filterReportSummaries(
  reports: readonly ReportSummary[],
  options?: FilterReportSummariesOptions,
): ReportSummary[] {
  const validation: ReportValidationFilter = options?.validation ?? "all";
  const tokens = (options?.query ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);

  if (validation === "all" && tokens.length === 0) {
    return [...reports];
  }

  return reports.filter((report) => {
    if (validation !== "all") {
      const tone = getValidationTone(report.validation_status);
      if (validation === "verified" && tone !== "emerald") return false;
      if (validation === "warnings" && tone !== "amber") return false;
      if (validation === "flagged" && tone !== "rose") return false;
    }

    if (tokens.length > 0) {
      const haystack = [
        report.sector_name ?? "",
        report.sector_id ?? "",
        report.validation_status ?? "",
      ]
        .join(" ")
        .toLowerCase();
      for (const token of tokens) {
        if (!haystack.includes(token)) return false;
      }
    }

    return true;
  });
}

function validationPillClass(tone: ValidationTone): string {
  if (tone === "emerald") {
    return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300";
  }
  if (tone === "amber") {
    return "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-[#2a1f0b] dark:text-amber-300";
  }
  if (tone === "rose") {
    return "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300";
  }
  return "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300";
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
  const [validationFilter, setValidationFilter] =
    useState<ReportValidationFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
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

  const { verifiedCount, warningsCount, flaggedCount } = useMemo(() => {
    let verified = 0;
    let warnings = 0;
    let flagged = 0;
    for (const report of reports) {
      const tone = getValidationTone(report.validation_status);
      if (tone === "emerald") verified += 1;
      else if (tone === "amber") warnings += 1;
      else if (tone === "rose") flagged += 1;
    }
    return {
      verifiedCount: verified,
      warningsCount: warnings,
      flaggedCount: flagged,
    };
  }, [reports]);

  const verifiedRateLabel = useMemo(
    () => formatReportVerifiedRate(reports),
    [reports],
  );

  const showSearch = reports.length > 1;
  const showValidationFilter =
    reports.length > 1 &&
    ((verifiedCount > 0 && verifiedCount < reports.length) ||
      warningsCount > 0 ||
      flaggedCount > 0);

  const effectiveValidationFilter: ReportValidationFilter =
    !showValidationFilter
      ? "all"
      : validationFilter === "verified" && verifiedCount === 0
        ? "all"
        : validationFilter === "warnings" && warningsCount === 0
          ? "all"
          : validationFilter === "flagged" && flaggedCount === 0
            ? "all"
            : validationFilter;

  const effectiveSearchQuery = showSearch ? searchQuery : "";

  const filteredReports = useMemo(
    () =>
      filterReportSummaries(reports, {
        validation: effectiveValidationFilter,
        query: effectiveSearchQuery,
      }),
    [reports, effectiveValidationFilter, effectiveSearchQuery],
  );

  const visibleReports = useMemo(
    () => sortReportSummaries(filteredReports, sortBy),
    [filteredReports, sortBy],
  );

  const isFiltered =
    effectiveValidationFilter !== "all" ||
    effectiveSearchQuery.trim().length > 0;

  if (reports.length === 0) {
    return (
      <p
        data-testid="report-table-empty"
        className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white px-6 py-10 text-center text-sm text-muted-foreground dark:bg-[#161e2e]"
      >
        No reports found.
      </p>
    );
  }

  function clearCopiedFeedback() {
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }
    setCopiedTable(false);
  }

  function handleSelectSort(mode: ReportTableSortMode) {
    setSortBy(mode);
    clearCopiedFeedback();
    playDeskSound("tick");
  }

  function handleSelectValidation(next: ReportValidationFilter) {
    setValidationFilter(next);
    clearCopiedFeedback();
    playDeskSound("tick");
  }

  function handleSearchChange(next: string) {
    setSearchQuery(next);
    clearCopiedFeedback();
  }

  function handleClearSearch() {
    setSearchQuery("");
    clearCopiedFeedback();
    playDeskSound("tick");
  }

  function handleResetFilters() {
    setValidationFilter("all");
    setSearchQuery("");
    clearCopiedFeedback();
    playDeskSound("tick");
  }

  async function handleCopyTable() {
    const markdown = buildReportTableMarkdown(visibleReports);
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

  const validationOptions: Array<{
    id: ReportValidationFilter;
    label: string;
    testId: string;
  }> = [
    {
      id: "all",
      label: `All (${reports.length})`,
      testId: "report-table-filter-all",
    },
    ...(verifiedCount > 0
      ? [
          {
            id: "verified" as const,
            label: `Verified (${verifiedCount})`,
            testId: "report-table-filter-verified",
          },
        ]
      : []),
    ...(warningsCount > 0
      ? [
          {
            id: "warnings" as const,
            label: `Warnings (${warningsCount})`,
            testId: "report-table-filter-warnings",
          },
        ]
      : []),
    ...(flaggedCount > 0
      ? [
          {
            id: "flagged" as const,
            label: `Flagged (${flaggedCount})`,
            testId: "report-table-filter-flagged",
          },
        ]
      : []),
  ];

  return (
    <div data-testid="report-table" className="min-w-0 max-w-full space-y-3">
      {/* Editorial controls toolbar */}
      <div
        data-testid="report-table-toolbar"
        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
      >
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2">
          <div
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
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
                    "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {showValidationFilter ? (
            <div
              data-testid="report-table-validation-filter"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter reports by validation status"
            >
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Status
              </span>
              {validationOptions.map((option) => {
                const active = effectiveValidationFilter === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={option.testId}
                    aria-pressed={active}
                    onClick={() => handleSelectValidation(option.id)}
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      active
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:ml-auto">
          {showSearch ? (
            <div className="relative flex min-w-0 max-w-full flex-1 items-center sm:w-52 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-2.5 size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="text"
                data-testid="report-table-search-input"
                aria-label="Filter sector reports"
                value={searchQuery}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder="Filter sector or status…"
                className={cn(
                  "h-7 w-full min-w-0 rounded-full border border-[var(--al-outline)] bg-white pl-8 text-xs text-foreground transition-colors dark:bg-[#161e2e]",
                  searchQuery.length > 0 ? "pr-7" : "pr-3",
                  "placeholder:text-muted-foreground",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]",
                )}
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  data-testid="report-table-search-clear"
                  aria-label="Clear sector report filter"
                  onClick={handleClearSearch}
                  className="absolute right-1.5 inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-slate-200 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:hover:bg-slate-700"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}

          {verifiedRateLabel ? (
            <span
              data-testid="report-table-verified-rate-pill"
              className="inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
            >
              {verifiedRateLabel}
            </span>
          ) : null}

          <span
            data-testid="report-table-count"
            className="text-xs font-medium tabular-nums text-muted-foreground"
          >
            {isFiltered
              ? `Showing ${visibleReports.length} of ${reports.length}`
              : `${visibleReports.length} ${visibleReports.length === 1 ? "report" : "reports"}`}
          </span>
          <button
            type="button"
            data-testid="report-table-copy-btn"
            disabled={visibleReports.length === 0}
            onClick={() => void handleCopyTable()}
            aria-label={
              copiedTable
                ? "Copied reports table"
                : "Copy reports table as Markdown"
            }
            title="Copy Table (.md)"
            className={cn(
              "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:cursor-not-allowed disabled:opacity-50",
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

      {visibleReports.length === 0 ? (
        <div
          data-testid="report-table-empty-filter"
          className="flex min-w-0 max-w-full flex-col items-center justify-center gap-3 rounded-xl border border-[var(--al-outline)] bg-white px-6 py-10 text-center dark:bg-[#161e2e]"
        >
          <p className="min-w-0 break-words text-sm font-semibold text-foreground">
            {effectiveSearchQuery.trim()
              ? `No sector reports match "${effectiveSearchQuery.trim()}".`
              : "No sector reports match the active filter."}
          </p>
          <p className="min-w-0 max-w-full break-words text-xs text-muted-foreground">
            Clear search or reset status.
          </p>
          <button
            type="button"
            data-testid="report-table-reset-filter-btn"
            onClick={handleResetFilters}
            className="al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312711]"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          {/* Mobile: stacked solid opaque cards so the 5 columns never overflow a phone. */}
          <ul
            data-testid="report-table-mobile"
            className="min-w-0 max-w-full space-y-3 md:hidden"
          >
            {visibleReports.map((r) => {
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
                <li
                  key={r.id}
                  data-testid={`report-card-${r.id}`}
                  className="min-w-0 max-w-full"
                >
                  <Link
                    href={`/reports/${r.id}`}
                    className="block min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white p-4 transition-colors hover:border-[var(--al-gold)] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:hover:bg-[#1d273b]"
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
                        <dt className="text-xs text-muted-foreground">
                          Confidence
                        </dt>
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
                        <dt className="text-xs text-muted-foreground">
                          Validation
                        </dt>
                        <dd className="mt-1">
                          {r.validation_status ? (
                            <span
                              data-testid={`report-validation-mobile-${r.id}`}
                              data-validation-tone={validationTone}
                              className={cn(
                                "inline-flex max-w-full items-center rounded-full border px-2 py-0.5 text-xs font-semibold capitalize",
                                validationPillClass(validationTone),
                              )}
                            >
                              <span className="min-w-0 truncate">
                                {r.validation_status}
                              </span>
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </dd>
                      </div>
                      <div className="min-w-0 text-right">
                        <dt className="text-xs text-muted-foreground">
                          News used
                        </dt>
                        <dd className="mt-1 font-mono tabular-nums">
                          {r.news_used}
                        </dd>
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
            className="hidden min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-white md:block dark:bg-[#161e2e]"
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
                {visibleReports.map((r) => {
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
                          className="font-semibold text-foreground transition-colors hover:text-[var(--al-gold)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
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
                          <span className="text-sm text-muted-foreground">
                            —
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {r.validation_status ? (
                          <span
                            data-testid={`report-validation-${r.id}`}
                            data-validation-tone={validationTone}
                            className={cn(
                              "inline-flex max-w-full items-center rounded-full border px-2 py-0.5 text-xs font-semibold capitalize",
                              validationPillClass(validationTone),
                            )}
                          >
                            {r.validation_status}
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            —
                          </span>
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
        </>
      )}
    </div>
  );
}
