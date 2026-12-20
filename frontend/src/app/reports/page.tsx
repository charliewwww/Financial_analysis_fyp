"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronRight,
  FileText,
  Gauge,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

import { fetchReports } from "@/lib/api";
import type { ReportSummary } from "@/types/api";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/StateMessage";
import { Pill, type PillVariant } from "@/components/primitives";
import { HubSubNav } from "@/components/HubSubNav";
import { RESEARCH_SUB_NAV } from "@/lib/hub-nav";
import { useMarket, MARKET_LABELS, type MarketId } from "@/lib/market-context";

const PAGE_SIZE = 15;

type ValidationFilter = "all" | "passed" | "warnings" | "failed";

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function validationBucket(
  status: string | null,
): "passed" | "warnings" | "failed" | "other" {
  if (!status) return "other";
  const s = status.toLowerCase();
  if (s.includes("fail")) return "failed";
  if (s.includes("warn")) return "warnings";
  if (s.includes("pass")) return "passed";
  return "other";
}

function validationVariant(status: string | null): PillVariant {
  const bucket = validationBucket(status);
  if (bucket === "passed") return "green";
  if (bucket === "warnings") return "amber";
  if (bucket === "failed") return "red";
  return "gray";
}

function confidenceBarColor(score: number | null): string {
  if (score == null) return "var(--al-on-surface-muted)";
  if (score >= 7) return "var(--al-green-bold)";
  if (score >= 5) return "var(--al-amber-bold)";
  return "var(--al-red-bold)";
}

function ConfidenceMicroBar({ score }: { score: number | null }) {
  const pct =
    score != null ? Math.max(0, Math.min(100, (score / 10) * 100)) : 0;

  return (
    <div className="inline-flex items-center gap-2">
      <div
        className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full"
        style={{ background: "var(--al-bar-track)" }}
        aria-hidden
      >
        <div
          className="al-bar-fill-smooth h-full rounded-full"
          style={{
            width: `${pct}%`,
            background: confidenceBarColor(score),
          }}
        />
      </div>
      <span
        className="tabular-nums text-xs font-semibold"
        style={{
          color:
            score != null
              ? "var(--al-on-surface)"
              : "var(--al-on-surface-muted)",
        }}
      >
        {score != null ? `${score}/10` : "no score"}
      </span>
    </div>
  );
}

function ReportRow({ report }: { report: ReportSummary }) {
  return (
    <Link
      href={`/reports/${report.id}`}
      className="al-row-interactive group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-4 py-3 sm:grid-cols-[minmax(0,1fr)_148px_124px_auto]"
      style={{
        borderColor: "var(--al-outline)",
        background: "var(--al-surface-card)",
      }}
    >
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold group-hover:text-[var(--al-gold)] transition-colors">
          {report.sector_name}
        </div>
        <div
          className="mt-0.5 text-xs"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          {fmtDateTime(report.created_at)}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 sm:hidden">
          <ConfidenceMicroBar score={report.confidence_score} />
          <Pill variant={validationVariant(report.validation_status)}>
            {report.validation_status ?? "unvalidated"}
          </Pill>
          <span
            className="tabular-nums text-xs"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {report.news_used} news
          </span>
        </div>
      </div>

      <div className="hidden sm:flex sm:items-center">
        <ConfidenceMicroBar score={report.confidence_score} />
      </div>

      <div className="hidden sm:flex sm:items-center">
        <Pill variant={validationVariant(report.validation_status)}>
          {report.validation_status ?? "unvalidated"}
        </Pill>
      </div>

      <div
        className="flex items-center justify-end gap-2 text-xs"
        style={{ color: "var(--al-on-surface-muted)" }}
      >
        <span className="hidden tabular-nums sm:inline">
          {report.news_used} news
        </span>
        <Pill variant="gray">{report.status}</Pill>
        <ChevronRight
          className="size-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
          aria-hidden
        />
      </div>
    </Link>
  );
}

export default function ReportsPage() {
  const { market } = useMarket();
  const [pagination, setPagination] = useState<{
    market: MarketId;
    page: number;
  }>({ market, page: 1 });
  const [validationFilter, setValidationFilter] =
    useState<ValidationFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const page = pagination.market === market ? pagination.page : 1;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["reports", { page, market }],
    queryFn: () => fetchReports({ page, page_size: PAGE_SIZE, market }),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const health = useMemo(() => {
    const items = data?.items ?? [];
    let passed = 0;
    let warnings = 0;
    let failed = 0;
    let scoreSum = 0;
    let scoredCount = 0;

    for (const report of items) {
      const bucket = validationBucket(report.validation_status);
      if (bucket === "passed") passed += 1;
      else if (bucket === "warnings") warnings += 1;
      else if (bucket === "failed") failed += 1;

      if (typeof report.confidence_score === "number") {
        scoreSum += report.confidence_score;
        scoredCount += 1;
      }
    }

    const passedPct =
      items.length > 0 ? Math.round((passed / items.length) * 100) : 0;
    const avgConfidence = scoredCount > 0 ? scoreSum / scoredCount : null;

    return {
      totalOnPage: items.length,
      passed,
      warnings,
      failed,
      passedPct,
      avgConfidence,
      scoredCount,
    };
  }, [data]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    return items.filter((report) => {
      if (
        validationFilter !== "all" &&
        validationBucket(report.validation_status) !== validationFilter
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        report.sector_name,
        report.sector_id.replaceAll("_", " "),
        report.validation_status ?? "",
        report.status ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [data, validationFilter, normalizedQuery]);

  const filterChips: ReadonlyArray<{
    key: ValidationFilter;
    label: string;
    count: number;
  }> = [
    { key: "all", label: "All", count: health.totalOnPage },
    { key: "passed", label: "Passed", count: health.passed },
    { key: "warnings", label: "Warnings", count: health.warnings },
    { key: "failed", label: "Failed", count: health.failed },
  ];

  const defaultTicker = market === "hk" ? "0700.HK" : "NVDA";

  function setPageForMarket(nextPage: number) {
    setPagination({ market, page: nextPage });
  }

  return (
    <div className="min-w-0 space-y-6">
      <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow">Report archive</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Recent Reports</h1>
          <p
            className="mt-2 max-w-3xl text-sm leading-6"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Every full pipeline run is archived here with its confidence score
            and validation status. Open one to read the full analysis,
            predictions, and the raw data it was built on.
          </p>
        </div>
        <Pill variant="gold" className="shrink-0 self-start md:self-auto">
          <FileText className="size-3.5" aria-hidden />{" "}
          {MARKET_LABELS[market].short} · {data?.total ?? "—"} archived
        </Pill>
      </header>

      {isError ? (
        <ErrorState
          title="Failed to load reports"
          detail={String(error)}
          onRetry={() => refetch()}
        />
      ) : null}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : data && data.items.length > 0 ? (
        <div className="space-y-4">
          {/* Compact Archive Health Strip */}
          <section
            aria-label="Archive health"
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <div className="al-glass flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="al-metric-chip-label">Total archived</div>
                <div className="al-metric-chip-value mt-0.5 tabular-nums">
                  {data.total}
                </div>
                <div className="al-metric-chip-sub">
                  {totalPages > 1
                    ? `Showing ${data.items.length} on page ${page}`
                    : `${MARKET_LABELS[market].short} pipeline runs`}
                </div>
              </div>
              <FileText
                className="size-5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
            </div>

            <div className="al-glass flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="al-metric-chip-label">Passed validation</div>
                <div className="al-metric-chip-value mt-0.5 flex items-baseline gap-1.5 tabular-nums">
                  <span>{health.passed}</span>
                  <span
                    className="text-xs font-semibold"
                    style={{ color: "var(--al-green-bold)" }}
                  >
                    {health.passedPct}%
                  </span>
                </div>
                <div className="al-metric-chip-sub">
                  {health.passed} of {health.totalOnPage} on this page
                </div>
              </div>
              <ShieldCheck
                className="size-5 shrink-0"
                style={{ color: "var(--al-green-bold)" }}
                aria-hidden
              />
            </div>

            <div className="al-glass flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="al-metric-chip-label">Avg confidence</div>
                <div className="al-metric-chip-value mt-0.5 tabular-nums">
                  {health.avgConfidence != null
                    ? `${health.avgConfidence.toFixed(1)}/10`
                    : "—"}
                </div>
                <div className="al-metric-chip-sub">
                  {health.scoredCount > 0
                    ? `${health.scoredCount} scored report${health.scoredCount === 1 ? "" : "s"}`
                    : "No scores yet"}
                </div>
              </div>
              <Gauge
                className="size-5 shrink-0"
                style={{ color: confidenceBarColor(health.avgConfidence) }}
                aria-hidden
              />
            </div>
          </section>

          {/* Archive Search & Quick Validation Filter Chips */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full min-w-0 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2"
                style={{ color: "var(--al-on-surface-muted)" }}
                aria-hidden
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search archived memos by sector..."
                aria-label="Search archived memos by sector"
                className="w-full min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] py-2 pl-9 pr-8 text-xs text-[var(--al-on-surface)] outline-none transition-colors placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)]/25 sm:text-sm"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear archive search"
                  className="absolute right-2 top-1/2 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Filter reports by validation status"
            >
              {filterChips.map((chip) => {
                const active = validationFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setValidationFilter(chip.key)}
                    data-active={active ? "true" : undefined}
                    aria-pressed={active}
                    className="al-chip-btn"
                  >
                    <span>{chip.label}</span>
                    <span
                      className="tabular-nums opacity-80"
                      aria-label={`${chip.count} reports`}
                    >
                      {chip.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Report List */}
          {filteredItems.length > 0 ? (
            <section className="space-y-2">
              {filteredItems.map((report) => (
                <ReportRow key={report.id} report={report} />
              ))}
            </section>
          ) : (
            <div className="al-glass flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
              <p
                className="text-sm"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {searchQuery.trim() && validationFilter !== "all" ? (
                  <>
                    No reports match{" "}
                    <strong className="text-foreground">
                      &ldquo;{searchQuery.trim()}&rdquo;
                    </strong>{" "}
                    with the{" "}
                    <strong className="text-foreground">
                      {validationFilter}
                    </strong>{" "}
                    filter on this page.
                  </>
                ) : searchQuery.trim() ? (
                  <>
                    No reports match{" "}
                    <strong className="text-foreground">
                      &ldquo;{searchQuery.trim()}&rdquo;
                    </strong>{" "}
                    on this page.
                  </>
                ) : (
                  <>
                    No reports match the{" "}
                    <strong className="text-foreground">
                      {validationFilter}
                    </strong>{" "}
                    filter on this page.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => {
                  setValidationFilter("all");
                  setSearchQuery("");
                }}
                className="al-chip-btn"
              >
                Show all reports
              </button>
            </div>
          )}
        </div>
      ) : !isError ? (
        <section
          role="status"
          aria-label="Empty report archive"
          className="al-glass al-signal-glow-gold flex flex-col items-center gap-5 px-6 py-10 text-center sm:px-10 sm:py-12"
        >
          <div
            className="flex size-12 items-center justify-center rounded-2xl border"
            style={{
              borderColor:
                "color-mix(in srgb, var(--al-gold) 40%, var(--al-outline))",
              background: "color-mix(in srgb, var(--al-gold) 12%, transparent)",
            }}
          >
            <FileText
              className="size-5"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
          </div>

          <div className="max-w-md space-y-1.5">
            <div className="al-eyebrow">
              {MARKET_LABELS[market].short} Archive Ready
            </div>
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              No reports yet
            </h2>
            <p
              className="text-sm leading-relaxed"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Run an analysis from the Decision Desk; finished pipeline runs are
              archived here automatically with full provenance.
            </p>
          </div>

          <div
            className="grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-3"
            aria-label="What gets archived in each report"
          >
            <div
              className="flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface-card)",
                color: "var(--al-on-surface)",
              }}
            >
              <Gauge
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
              <span>Confidence Score</span>
            </div>
            <div
              className="flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface-card)",
                color: "var(--al-on-surface)",
              }}
            >
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-green-bold)" }}
                aria-hidden
              />
              <span>Validation Status</span>
            </div>
            <div
              className="flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface-card)",
                color: "var(--al-on-surface)",
              }}
            >
              <FileText
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
              <span>Evidence Count</span>
            </div>
          </div>

          <Link
            href={`/tickers?ticker=${encodeURIComponent(defaultTicker)}`}
            className="al-gold-gradient inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          >
            <Sparkles className="size-4 shrink-0" aria-hidden />
            <span>Launch {defaultTicker} Analysis →</span>
          </Link>
        </section>
      ) : null}

      {totalPages > 1 ? (
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            type="button"
            onClick={() => setPageForMarket(Math.max(1, page - 1))}
            disabled={page === 1}
            className="text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="tabular-nums text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPageForMarket(Math.min(totalPages, page + 1))}
            disabled={page === totalPages}
            className="text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      ) : null}
    </div>
  );
}
