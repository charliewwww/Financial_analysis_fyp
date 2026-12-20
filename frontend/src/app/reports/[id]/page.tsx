"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Gauge,
  LineChart,
  LinkIcon,
  ShieldAlert,
  Workflow,
} from "lucide-react";

import { fetchReport } from "@/lib/api";
import { extractSignals, extractThesis, splitNamedSections } from "@/lib/parse-analysis";
import { confidenceToTen, formatScore } from "@/lib/format";
import {
  buildInteractiveCitationHref,
  linkifyCitations,
  parseInteractiveCitationHref,
  resolveCitationEntry,
} from "@/lib/citations";
import { RESEARCH_SUB_NAV } from "@/lib/hub-nav";
import type { Prediction, ReportDetail, Signal } from "@/types/api";
import { HubSubNav } from "@/components/HubSubNav";
import {
  CitationDrawer,
  ProvenanceSummaryBar,
  type RichSource,
} from "@/components/CitationDrawer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  MetricChip,
  Pill,
  RingSVG,
  friendlyValidationStatus,
  type PillVariant,
} from "@/components/primitives";
import { cn } from "@/lib/utils";

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

const SECTION_ICONS: Record<string, typeof FileText> = {
  EVIDENCE: CheckCircle2,
  "KEY DEVELOPMENTS": FileText,
  "DEEP CONTEXT": Gauge,
  MACRO: BarChart3,
  "MACROECONOMIC CONTEXT": BarChart3,
  "SUPPLY CHAIN": Workflow,
  "SUPPLY CHAIN ANALYSIS": Workflow,
  "COMPANY SPOTLIGHT": LineChart,
  "RISK FACTORS": ShieldAlert,
  "RISK ASSESSMENT": ShieldAlert,
};

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtMoney(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "-";
  return `$${value.toFixed(2)}`;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/** Merge filings_snapshot and news_snapshot into RichSource items for the CitationDrawer. */
function buildReportRichSources(report: ReportDetail): RichSource[] {
  const out: RichSource[] = [];
  const seen = new Set<string>();

  for (const [idx, filing] of (report.filings_snapshot ?? []).entries()) {
    const url = asText(filing.url) || asText(filing.link) || asText(filing.filing_url);
    const ticker = asText(filing.ticker) || asText(filing.symbol);
    const form = asText(filing.form_type) || asText(filing.form);
    const fallbackTitle = [ticker, form].filter(Boolean).join(" ") || `Filing ${idx + 1}`;
    const title = asText(filing.title) || fallbackTitle;
    const key = `filing|${url}|${title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const excerpt =
      asText(filing.quote) ||
      asText(filing.summary) ||
      asText(filing.excerpt) ||
      asText(filing.text);

    out.push({
      id: asText(filing.id) || `filing-${idx + 1}`,
      url,
      title,
      domain: asText(filing.domain) || asText(filing.source) || "sec.gov",
      summary: excerpt,
      quote: excerpt || null,
      source_type: asText(filing.source_type) || "sec_filing",
      section_path: asText(filing.section_path) || asText(filing.section) || null,
      page_number: asNumber(filing.page_number),
      retrieval_method: asText(filing.retrieval_method) || "page_index",
      published:
        asText(filing.published) || asText(filing.filing_date) || asText(filing.date) || null,
      verified: filing.verified !== false,
    });
  }

  for (const [idx, article] of (report.news_snapshot ?? []).entries()) {
    const url = asText(article.url) || asText(article.link);
    const title =
      asText(article.title) ||
      asText(article.headline) ||
      asText(article.source) ||
      `Article ${idx + 1}`;
    const key = `news|${url}|${title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const excerpt =
      asText(article.quote) ||
      asText(article.condensed_summary) ||
      asText(article.summary) ||
      asText(article.raw_summary);

    out.push({
      id: asText(article.id) || `news-${idx + 1}`,
      url,
      title,
      domain: asText(article.domain) || asText(article.source) || asText(article.publisher),
      summary: excerpt,
      quote: excerpt || null,
      source_type: asText(article.source_type) || "web_news",
      section_path: asText(article.section_path) || null,
      page_number: asNumber(article.page_number),
      retrieval_method: asText(article.retrieval_method) || "hybrid_rrf",
      published:
        asText(article.published) || asText(article.published_at) || asText(article.date) || null,
      verified: article.verified !== false,
    });
  }

  return out;
}

function MarkdownBlock({
  children,
  onCitationClick,
}: {
  children: string;
  onCitationClick: (citeLabel: string) => void;
}) {
  return (
    <div className="prose prose-sm max-w-none prose-headings:mt-0 prose-p:leading-7 prose-li:my-1 dark:prose-invert">
      <ReactMarkdown
        components={{
          a: ({ href, children: linkChildren, ...rest }) => {
            const url = typeof href === "string" ? href : "";
            const citeLabel = parseInteractiveCitationHref(url);
            if (citeLabel !== null) {
              return (
                <button
                  type="button"
                  onClick={() => onCitationClick(citeLabel)}
                  className="al-cite-pill"
                  title={`Inspect verified source: ${citeLabel}`}
                >
                  {linkChildren}
                </button>
              );
            }
            const external = /^https?:\/\//i.test(url);
            return (
              <a
                href={url || "#source-pack"}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="font-medium no-underline hover:underline"
                style={{ color: "var(--al-gold)" }}
                {...rest}
              >
                {linkChildren}
              </a>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

function PredictionCard({ prediction }: { prediction: Prediction }) {
  const direction = (prediction.ai_direction ?? "NEUTRAL").toUpperCase() as Signal;
  const variant = SIGNAL_VARIANT[direction] ?? "gray";
  const result =
    prediction.prediction_correct == null
      ? { label: "pending", variant: "gray" as PillVariant }
      : prediction.prediction_correct
        ? { label: "correct", variant: "green" as PillVariant }
        : { label: "missed", variant: "red" as PillVariant };
  const actualChange = prediction.actual_change_1w;
  const targetHref =
    prediction.signal_card_id != null
      ? `/signals/${prediction.signal_card_id}`
      : `/tickers?ticker=${encodeURIComponent(prediction.ticker)}`;

  return (
    <Link
      href={targetHref}
      className="al-card-interactive group flex flex-col rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-lg font-bold text-[var(--al-on-surface)] transition-colors duration-150 group-hover:text-[var(--al-gold)]">
              {prediction.ticker}
            </span>
            <ArrowUpRight
              className="size-3.5 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
              aria-hidden
            />
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
            {fmtMoney(prediction.price_at_report)} at report
            {prediction.price_1w_later != null ? ` → ${fmtMoney(prediction.price_1w_later)}` : " → awaiting"}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-1.5">
          <Pill variant={variant}>{direction.toLowerCase()}</Pill>
          <Pill variant={result.variant}>{result.label}</Pill>
        </div>
      </div>

      {prediction.ai_predicted_change ? (
        <div className="mt-3 text-sm font-semibold">Expected move: {prediction.ai_predicted_change}</div>
      ) : null}

      {actualChange != null ? (
        <div className="mt-3 flex items-center gap-3 text-xs">
          <div className="bar-track flex-1">
            <div
              className={actualChange >= 0 ? "bar-fill bar-bullish" : "bar-fill bar-bearish"}
              style={{ width: `${Math.min(100, Math.max(8, Math.abs(actualChange) * 8))}%` }}
            />
          </div>
          <span
            className="font-mono font-semibold tabular-nums"
            style={{ color: actualChange >= 0 ? "var(--al-bullish)" : "var(--al-bearish)" }}
          >
            {actualChange >= 0 ? "+" : ""}
            {actualChange.toFixed(1)}%
          </span>
        </div>
      ) : null}

      {prediction.ai_reasoning ? (
        <p className="mt-3 line-clamp-3 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          {prediction.ai_reasoning}
        </p>
      ) : null}
      {prediction.ai_risk ? (
        <div className="mt-auto flex gap-2 pt-3 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="line-clamp-2">{prediction.ai_risk}</span>
        </div>
      ) : null}
    </Link>
  );
}

function ParsedSignalCard({ signal }: { signal: ReturnType<typeof extractSignals>[number] }) {
  return (
    <Link
      href={`/tickers?ticker=${encodeURIComponent(signal.ticker)}`}
      className="al-card-interactive group flex flex-col rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-lg font-bold text-[var(--al-on-surface)] transition-colors duration-150 group-hover:text-[var(--al-gold)]">
            {signal.ticker}
          </span>
          <ArrowUpRight
            className="size-3.5 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
            aria-hidden
          />
        </div>
        <Pill variant={SIGNAL_VARIANT[signal.direction]}>{signal.direction.toLowerCase()}</Pill>
      </div>
      {signal.move ? <div className="mt-3 text-sm font-semibold">Expected move: {signal.move}</div> : null}
      {signal.reasoning ? (
        <p className="mt-3 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          {signal.reasoning}
        </p>
      ) : null}
      {signal.risk ? (
        <div className="mt-auto flex gap-2 pt-3 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{signal.risk}</span>
        </div>
      ) : null}
    </Link>
  );
}

function SourcePackSection({
  newsSummary,
  richSources,
  onInspectSource,
  onCitationClick,
}: {
  newsSummary: string | null;
  richSources: RichSource[];
  onInspectSource: (src: RichSource) => void;
  onCitationClick: (label: string) => void;
}) {
  if (!newsSummary && !richSources.length) return null;

  return (
    <section id="source-pack" className="al-glass space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <LinkIcon className="size-4" aria-hidden style={{ color: "var(--al-gold)" }} />
          <div>
            <div className="al-eyebrow">Verified Source Pack</div>
            <h2 className="text-lg">News summary &amp; retrieved evidence</h2>
          </div>
        </div>
        <Pill variant="gold" className="normal-case tabular-nums">
          {richSources.length} grounded {richSources.length === 1 ? "source" : "sources"}
        </Pill>
      </div>

      {newsSummary ? (
        <MarkdownBlock onCitationClick={onCitationClick}>
          {linkifyCitations(newsSummary, buildInteractiveCitationHref, { includeNumeric: true })}
        </MarkdownBlock>
      ) : null}

      {richSources.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {richSources.slice(0, 10).map((source, index) => {
            const snippet = (source.quote || source.summary || "").trim();
            const hasHttpUrl = Boolean(source.url && /^https?:\/\//i.test(source.url));
            return (
              <article
                key={`${source.id ?? source.url}-${index}`}
                className="al-card-interactive flex flex-col justify-between rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
                onClick={() => onInspectSource(source)}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex size-5 items-center justify-center rounded border border-[var(--al-outline)] font-mono text-[10px] font-bold">
                        {index + 1}
                      </span>
                      {source.retrieval_method ? (
                        <Pill variant="gold">{source.retrieval_method.replaceAll("_", " ")}</Pill>
                      ) : null}
                      {source.page_number != null ? (
                        <span className="rounded border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)]/60 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--al-gold)]">
                          p. {source.page_number}
                        </span>
                      ) : null}
                    </div>
                    {hasHttpUrl ? (
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0 rounded-md p-1 transition-colors hover:bg-[var(--al-hover)]"
                        style={{ color: "var(--al-gold)" }}
                        aria-label={`Open ${source.title}`}
                      >
                        <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    ) : null}
                  </div>

                  <h3 className="mt-2.5 text-sm font-semibold leading-6">
                    {source.title || source.domain || `Source ${index + 1}`}
                  </h3>

                  {source.section_path ? (
                    <p
                      className="mt-1 flex items-center gap-1 text-xs font-medium"
                      style={{ color: "var(--al-gold)" }}
                    >
                      <BookOpen className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">{source.section_path}</span>
                    </p>
                  ) : null}

                  {snippet ? (
                    <p
                      className="mt-2 line-clamp-3 text-xs leading-5"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {snippet}
                    </p>
                  ) : null}
                </div>

                <div
                  className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-2 text-[11px]"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <span className="truncate font-mono">
                    {source.domain || source.source_type || "evidence"}
                  </span>
                  <span className="font-semibold" style={{ color: "var(--al-gold)" }}>
                    Inspect →
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function TechnicalSnapshot({ rows }: { rows: Array<Record<string, unknown>> }) {
  if (!rows.length) return null;
  const preferredKeys = ["ticker", "price", "rsi", "macd_signal", "trend", "change_1w_pct", "sma_20", "sma_50"];

  return (
    <section className="al-glass space-y-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Technical analysis</div>
          <h2 className="text-lg">Snapshot</h2>
        </div>
        <Pill variant="gray" className="normal-case tabular-nums">{rows.length} tickers</Pill>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.slice(0, 6).map((row, index) => {
          const ticker = String(row.ticker ?? row.symbol ?? `Ticker ${index + 1}`);
          return (
            <article
              key={`${ticker}-${index}`}
              className="rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
            >
              <div className="font-mono text-sm font-bold">{ticker}</div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                {preferredKeys
                  .filter((key) => key !== "ticker" && row[key] != null)
                  .slice(0, 6)
                  .map((key) => (
                    <div key={key}>
                      <div className="al-eyebrow">{key.replaceAll("_", " ")}</div>
                      <div className="mt-1 font-mono tabular-nums">{String(row[key])}</div>
                    </div>
                  ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default function ReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const reportId = Number(id);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);

  const { data: report, isLoading, isError } = useQuery({
    queryKey: ["report", reportId],
    queryFn: () => fetchReport(reportId),
    enabled: !Number.isNaN(reportId),
  });

  const parsed = useMemo(() => {
    const analysis = report?.analysis ?? "";
    return {
      thesis: extractThesis(analysis),
      parsedSignals: extractSignals(analysis),
      sections: splitNamedSections(analysis),
    };
  }, [report?.analysis]);

  const richSources = useMemo(
    () => (report ? buildReportRichSources(report) : []),
    [report],
  );

  const reportRagMetadata = useMemo(
    () => ({
      total_results: richSources.length,
      filing_hits: report?.filings_snapshot?.length ?? 0,
      page_index_hits: report?.filings_snapshot?.length ?? 0,
      news_hits: report?.news_snapshot?.length ?? 0,
      hybrid_hits: report?.news_snapshot?.length ?? 0,
    }),
    [richSources.length, report?.filings_snapshot?.length, report?.news_snapshot?.length],
  );

  if (isLoading) {
    return (
      <div className="space-y-5">
        <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
        <Skeleton className="h-10 w-52 rounded-xl" />
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !report) {
    return (
      <div className="space-y-5">
        <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
        <div className="al-glass flex flex-col items-start gap-3 p-6">
          <p className="text-sm font-semibold text-destructive">Report not found.</p>
          <Link href="/reports">
            <Button variant="outline" className="rounded-full px-4 active:scale-[0.985]">
              <ArrowLeft data-icon="inline-start" className="size-4" aria-hidden />
              Back to reports
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const score = confidenceToTen(report.confidence_score);
  const validation = friendlyValidationStatus(report.validation_status);
  const timingSeconds =
    typeof report.timing_snapshot?.total_seconds === "number"
      ? report.timing_snapshot.total_seconds
      : null;
  const sections = parsed.sections.length
    ? parsed.sections
    : [{ heading: "Analysis", content: report.analysis ?? "" }];

  function handleCitationClick(citeLabel: string) {
    const matched = resolveCitationEntry(citeLabel, richSources);
    setActiveSourceId(matched.sourceId);
    setActiveLabel(citeLabel);
    setDrawerOpen(true);
  }

  function handleInspectSource(src: RichSource) {
    setActiveSourceId(src.id ?? null);
    setActiveLabel(src.title || src.domain || null);
    setDrawerOpen(true);
  }

  return (
    <div className="space-y-6">
      <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />

      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-3">
          <Link
            href="/reports"
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-1.5 text-xs font-semibold",
              "transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:bg-[var(--al-hover)] active:scale-[0.985]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            )}
            style={{ color: "var(--al-gold)" }}
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Back to reports
          </Link>
          <div>
            <div className="al-eyebrow">Analysis report</div>
            <h1 className="mt-1 text-3xl md:text-4xl">{report.sector_name}</h1>
            <p className="mt-2 text-sm tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
              Report #{report.id} · {fmtDate(report.created_at)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {validation ? <Pill variant={validation.variant}>{validation.label}</Pill> : null}
          {report.status ? <Pill variant="gray">{report.status}</Pill> : null}
        </div>
      </header>

      {parsed.thesis ? (
        <section className="al-thesis-banner rounded-r-[var(--al-radius-card)]">
          <div className="al-thesis-banner-label">Thesis</div>
          <div className="al-thesis-banner-text">{parsed.thesis}</div>
        </section>
      ) : null}

      {/* Provenance & RAG Summary Strip */}
      <ProvenanceSummaryBar
        sources={richSources}
        ragMetadata={reportRagMetadata}
        onInspect={() => {
          setActiveSourceId(null);
          setActiveLabel(null);
          setDrawerOpen(true);
        }}
      />

      <section className="grid gap-5 lg:grid-cols-[0.82fr_1.18fr]">
        <div className="al-glass flex flex-col items-center justify-center gap-3 p-5">
          <RingSVG score={score ?? 0} max={10} size={148} />
          <div className="text-center text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Evidence confidence on the report&apos;s native 0–10 scale.
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <MetricChip label="Evidence" value={score == null ? "-" : `${formatScore(score)}/10`} />
          <MetricChip label="Validation" value={validation?.label ?? report.validation_status ?? "pending"} />
          <MetricChip label="Articles" value={report.news_used ?? report.news_snapshot.length} />
          <MetricChip label="Prices" value={report.prices_snapshot.length} />
          <MetricChip label="Filings" value={report.filings_snapshot.length} />
          <MetricChip label="Pipeline" value={timingSeconds == null ? "-" : `${Math.round(timingSeconds)}s`} />
        </div>
      </section>

      {report.predictions.length || parsed.parsedSignals.length ? (
        <section className="al-glass space-y-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="al-eyebrow">Signal predictions</div>
              <h2 className="text-xl">One-week directional calls</h2>
            </div>
            <Pill variant="gold" className="normal-case tabular-nums">
              {report.predictions.length || parsed.parsedSignals.length} calls
            </Pill>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {report.predictions.length
              ? report.predictions.map((prediction) => (
                  <PredictionCard key={prediction.id} prediction={prediction} />
                ))
              : parsed.parsedSignals.map((signal) => (
                  <ParsedSignalCard key={signal.ticker} signal={signal} />
                ))}
          </div>
        </section>
      ) : null}

      <SourcePackSection
        newsSummary={report.news_summary}
        richSources={richSources}
        onInspectSource={handleInspectSource}
        onCitationClick={handleCitationClick}
      />

      <TechnicalSnapshot rows={report.technicals_snapshot} />

      <section className="space-y-4">
        {sections.map((section) => {
          const Icon = SECTION_ICONS[section.heading.toUpperCase()] ?? FileText;
          return (
            <article key={section.heading} className="al-glass p-5">
              <div className="mb-4 flex items-center gap-2">
                <Icon className="size-4" aria-hidden style={{ color: "var(--al-gold)" }} />
                <h2 className="text-lg">{section.heading}</h2>
              </div>
              <MarkdownBlock onCitationClick={handleCitationClick}>
                {linkifyCitations(section.content, buildInteractiveCitationHref, {
                  includeNumeric: true,
                })}
              </MarkdownBlock>
            </article>
          );
        })}
      </section>

      {report.validation ? (
        <section className="al-glass space-y-3 p-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-4" aria-hidden style={{ color: "var(--al-gold)" }} />
            <h2 className="text-lg">Validation Notes</h2>
          </div>
          <p className="text-sm leading-7" style={{ color: "var(--al-on-surface-muted)" }}>
            {report.validation}
          </p>
        </section>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Link href="/reports">
          <Button variant="outline" size="lg" className="rounded-full px-4 active:scale-[0.985]">
            <ArrowLeft data-icon="inline-start" className="size-4" aria-hidden />
            Reports Archive
          </Button>
        </Link>
        <Link href="/signals">
          <Button
            size="lg"
            className="al-gold-gradient rounded-full border-0 px-4 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)] active:scale-[0.985]"
          >
            Signals Feed
            <ArrowUpRight data-icon="inline-end" className="size-4" aria-hidden />
          </Button>
        </Link>
      </div>

      <CitationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sources={richSources}
        activeSourceId={activeSourceId}
        activeLabel={activeLabel}
        ragMetadata={reportRagMetadata}
      />
    </div>
  );
}
