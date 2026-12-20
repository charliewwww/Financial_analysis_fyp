"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  LineChart,
  LinkIcon,
  Newspaper,
  Printer,
  ShieldAlert,
  SlidersHorizontal,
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
import {
  buildReportRichSources,
  buildReportTearSheetMarkdown,
  copyTextToClipboard,
  downloadMarkdownFile,
  reportTearSheetFilename,
} from "@/lib/tear-sheet";
import type { Prediction, Signal } from "@/types/api";
import { HubSubNav } from "@/components/HubSubNav";
import {
  CitationDrawer,
  ProvenanceSummaryBar,
  getSourceCategory,
  type ProvenanceCategory,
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

const LENS_CATEGORIES: Array<{
  id: Exclude<ProvenanceCategory, "all">;
  label: string;
  icon: typeof FileText;
}> = [
  { id: "filings", label: "Filings", icon: FileText },
  { id: "market", label: "Market/Macro", icon: BarChart3 },
  { id: "web", label: "Web", icon: Newspaper },
  { id: "memory", label: "Memory", icon: Brain },
];

const LENS_LABELS: Record<ProvenanceCategory, string> = {
  all: "All",
  filings: "Filings",
  market: "Market/Macro",
  web: "Web",
  memory: "Memory",
};

const PRICE_TECH_KEYS = new Set(["price", "sma_20", "sma_50"]);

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

function fmtMoney(value: number | null | undefined, isHkd = false): string {
  if (value == null || Number.isNaN(value)) return "-";
  return `${isHkd ? "HK$" : "$"}${value.toFixed(2)}`;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function formatCitationsMarkdown(markdown: string): string {
  const linked = linkifyCitations(markdown, buildInteractiveCitationHref, {
    includeNumeric: true,
  });
  return linked
    .replace(/(\]\(#cite:[^)]+\))\s+([.,;:!?])/g, "$1$2")
    .replace(/(\]\(#cite:[^)]+\))(\[↗)/g, "$1 $2");
}

function findRichSourceForCitation(
  citeLabel: string,
  richSources: RichSource[],
): RichSource | null {
  if (!richSources.length) return null;
  const resolved = resolveCitationEntry(citeLabel, richSources);
  if (resolved.sourceId) {
    const exact = richSources.find((src) => src.id === resolved.sourceId);
    if (exact) return exact;
    const idxMatch = resolved.sourceId.match(/^src-(\d+)$/);
    if (idxMatch) {
      const idx = Number(idxMatch[1]);
      if (idx >= 0 && idx < richSources.length) {
        return richSources[idx];
      }
    }
  }
  if (resolved.url) {
    const byUrl = richSources.find((src) => src.url === resolved.url);
    if (byUrl) return byUrl;
  }
  return null;
}

const MarkdownBlock = memo(function MarkdownBlock({
  children,
  richSources,
  onCitationClick,
  activeLens = "all",
  className,
}: {
  children: string;
  richSources: RichSource[];
  onCitationClick: (citeLabel: string) => void;
  activeLens?: ProvenanceCategory;
  className?: string;
}) {
  return (
    <div
      className={
        className
          ? `min-w-0 max-w-full break-words [overflow-wrap:anywhere] ${className}`
          : "prose prose-sm min-w-0 max-w-full break-words [overflow-wrap:anywhere] prose-headings:mt-0 prose-p:leading-7 prose-li:my-1 prose-code:break-words prose-pre:max-w-full prose-pre:overflow-x-auto dark:prose-invert"
      }
    >
      <ReactMarkdown
        components={{
          a: ({ href, children: linkChildren, ...rest }) => {
            const url = typeof href === "string" ? href : "";
            const citeLabel = parseInteractiveCitationHref(url);
            if (citeLabel !== null) {
              const matchedSource = findRichSourceForCitation(citeLabel, richSources);
              const sourceCategory = matchedSource
                ? getSourceCategory(matchedSource)
                : null;
              const isLensActive = activeLens !== "all";
              const matchesLens = isLensActive && sourceCategory === activeLens;
              const dimmedByLens = isLensActive && !matchesLens;

              return (
                <button
                  type="button"
                  onClick={() => onCitationClick(citeLabel)}
                  data-lens-state={
                    matchesLens ? "match" : dimmedByLens ? "dimmed" : "idle"
                  }
                  data-source-category={sourceCategory ?? "unknown"}
                  className={cn(
                    "al-cite-pill mx-0 max-w-full font-sans tracking-normal transition-all duration-150",
                    matchesLens
                      ? "ring-2 ring-[var(--al-gold)]/70 shadow-sm -translate-y-[0.5px]"
                      : dimmedByLens
                        ? "opacity-40 hover:opacity-100 focus-visible:opacity-100"
                        : "",
                  )}
                  title={
                    matchedSource
                      ? `Inspect verified source: ${matchedSource.title || citeLabel}`
                      : `Inspect verified source: ${citeLabel}`
                  }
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
                className="break-words [overflow-wrap:anywhere] font-medium no-underline hover:underline"
                style={{ color: "var(--al-gold)" }}
                {...rest}
              >
                {linkChildren}
              </a>
            );
          },
          code: ({ className: codeClassName, children: codeChildren, ...rest }) => (
            <code
              className={
                codeClassName
                  ? `break-words [overflow-wrap:anywhere] ${codeClassName}`
                  : "break-words [overflow-wrap:anywhere]"
              }
              {...rest}
            >
              {codeChildren}
            </code>
          ),
          pre: ({ children: preChildren, ...rest }) => (
            <pre className="max-w-full overflow-x-auto rounded-lg" {...rest}>
              {preChildren}
            </pre>
          ),
          table: ({ children: tableChildren, ...rest }) => (
            <div className="max-w-full overflow-x-auto">
              <table {...rest}>{tableChildren}</table>
            </div>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
});

function EvidenceLensBar({
  counts,
  activeLens,
  onChange,
}: {
  counts: Record<ProvenanceCategory, number>;
  activeLens: ProvenanceCategory;
  onChange: (lens: ProvenanceCategory) => void;
}) {
  if (counts.all === 0) return null;

  const visibleCategories = LENS_CATEGORIES.filter((cat) => counts[cat.id] > 0);

  return (
    <div
      role="region"
      aria-label="Evidence provenance lens"
      className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2.5 backdrop-blur-md"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 pr-0.5">
          <SlidersHorizontal
            className="size-3.5 shrink-0 text-[var(--al-gold)]"
            aria-hidden
          />
          <span className="al-eyebrow">Evidence Lens</span>
        </span>

        <div
          className="flex min-w-0 flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter evidence by provenance source"
        >
          <button
            type="button"
            onClick={() => onChange("all")}
            data-active={activeLens === "all" ? "true" : "false"}
            aria-pressed={activeLens === "all"}
            className="al-chip-btn shrink-0"
          >
            <span>All</span>
            <span className="tabular-nums opacity-85">({counts.all})</span>
          </button>

          {visibleCategories.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeLens === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onChange(cat.id)}
                data-active={isActive ? "true" : "false"}
                aria-pressed={isActive}
                className="al-chip-btn shrink-0"
              >
                <Icon className="size-3 shrink-0" aria-hidden />
                <span>{cat.label}</span>
                <span className="tabular-nums opacity-85">({counts[cat.id]})</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeLens !== "all" ? (
        <div className="text-xs text-[var(--al-on-surface-muted)]">
          Highlighting{" "}
          <strong className="font-semibold text-[var(--al-on-surface)]">
            {LENS_LABELS[activeLens]}
          </strong>{" "}
          citations
        </div>
      ) : null}
    </div>
  );
}

function PredictionCard({
  prediction,
  isHkReport,
}: {
  prediction: Prediction;
  isHkReport: boolean;
}) {
  const direction = (prediction.ai_direction ?? "NEUTRAL").toUpperCase() as Signal;
  const variant = SIGNAL_VARIANT[direction] ?? "gray";
  const isHkd = isHkReport || prediction.ticker.toUpperCase().endsWith(".HK");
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
      className="al-card-interactive group flex min-w-0 max-w-full flex-col overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-lg font-bold text-[var(--al-on-surface)] transition-colors duration-150 group-hover:text-[var(--al-gold)]">
              {prediction.ticker}
            </span>
            <ArrowUpRight
              className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
              aria-hidden
            />
          </div>
          <div className="mt-1 break-words font-mono text-xs tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
            {fmtMoney(prediction.price_at_report, isHkd)} at report
            {prediction.price_1w_later != null ? ` → ${fmtMoney(prediction.price_1w_later, isHkd)}` : " → awaiting"}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
          <Pill variant={variant}>{direction.toLowerCase()}</Pill>
          <Pill variant={result.variant}>{result.label}</Pill>
        </div>
      </div>

      {prediction.ai_predicted_change ? (
        <div className="mt-3 break-words text-sm font-semibold">Expected move: {prediction.ai_predicted_change}</div>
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
        <p className="mt-3 line-clamp-3 break-words text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          {prediction.ai_reasoning}
        </p>
      ) : null}
      {prediction.ai_risk ? (
        <div className="mt-auto flex min-w-0 gap-2 pt-3 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="line-clamp-2 min-w-0 break-words">{prediction.ai_risk}</span>
        </div>
      ) : null}
    </Link>
  );
}

function ParsedSignalCard({ signal }: { signal: ReturnType<typeof extractSignals>[number] }) {
  return (
    <Link
      href={`/tickers?ticker=${encodeURIComponent(signal.ticker)}`}
      className="al-card-interactive group flex min-w-0 max-w-full flex-col overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-mono text-lg font-bold text-[var(--al-on-surface)] transition-colors duration-150 group-hover:text-[var(--al-gold)]">
            {signal.ticker}
          </span>
          <ArrowUpRight
            className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
            aria-hidden
          />
        </div>
        <Pill variant={SIGNAL_VARIANT[signal.direction]}>{signal.direction.toLowerCase()}</Pill>
      </div>
      {signal.move ? <div className="mt-3 break-words text-sm font-semibold">Expected move: {signal.move}</div> : null}
      {signal.reasoning ? (
        <p className="mt-3 break-words text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          {signal.reasoning}
        </p>
      ) : null}
      {signal.risk ? (
        <div className="mt-auto flex min-w-0 gap-2 pt-3 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{signal.risk}</span>
        </div>
      ) : null}
    </Link>
  );
}

function SourcePackSection({
  newsSummary,
  richSources,
  activeLens,
  onClearLens,
  onInspectSource,
  onCitationClick,
}: {
  newsSummary: string | null;
  richSources: RichSource[];
  activeLens: ProvenanceCategory;
  onClearLens: () => void;
  onInspectSource: (src: RichSource) => void;
  onCitationClick: (label: string) => void;
}) {
  if (!newsSummary && !richSources.length) return null;

  const indexedSources = richSources.map((source, originalIndex) => ({
    source,
    originalIndex,
    category: getSourceCategory(source),
  }));
  const matchingSources =
    activeLens === "all"
      ? indexedSources
      : indexedSources.filter((item) => item.category === activeLens);
  const visibleSources =
    activeLens === "all" ? matchingSources.slice(0, 10) : matchingSources;

  return (
    <section id="source-pack" className="al-glass min-w-0 max-w-full space-y-4 overflow-x-clip p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <LinkIcon className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
          <div className="min-w-0">
            <div className="al-eyebrow">Verified Source Pack</div>
            <h2 className="text-lg">News summary &amp; retrieved evidence</h2>
          </div>
        </div>
        <Pill variant="gold" className="normal-case tabular-nums">
          {activeLens === "all"
            ? `${richSources.length} grounded ${richSources.length === 1 ? "source" : "sources"}`
            : `${matchingSources.length}/${richSources.length} ${LENS_LABELS[activeLens].toLowerCase()}`}
        </Pill>
      </div>

      {activeLens !== "all" ? (
        <div
          role="status"
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs"
          style={{
            borderColor: "color-mix(in srgb, var(--al-gold) 40%, var(--al-outline))",
            backgroundColor:
              "color-mix(in srgb, var(--al-gold) 8%, var(--al-surface-elevated))",
          }}
        >
          <div className="flex flex-wrap items-center gap-1.5 text-[var(--al-on-surface)]">
            <span className="tabular-nums font-semibold">
              Showing {matchingSources.length} of {richSources.length} sources
            </span>
            <span aria-hidden className="text-[var(--al-on-surface-muted)]">
              ·
            </span>
            <button
              type="button"
              onClick={onClearLens}
              className="cursor-pointer rounded-sm font-semibold text-[var(--al-amber-fg)] underline decoration-[var(--al-gold)]/60 underline-offset-2 transition-colors hover:decoration-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:text-[var(--al-gold-light)]"
            >
              Clear lens
            </button>
          </div>
          <span className="rounded-full border border-[var(--al-gold)]/35 bg-[var(--al-surface-elevated)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--al-amber-fg)] dark:text-[var(--al-gold-light)]">
            {LENS_LABELS[activeLens]}
          </span>
        </div>
      ) : null}

      {newsSummary ? (
        <MarkdownBlock
          richSources={richSources}
          onCitationClick={onCitationClick}
          activeLens={activeLens}
        >
          {formatCitationsMarkdown(newsSummary)}
        </MarkdownBlock>
      ) : null}

      {visibleSources.length > 0 ? (
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          {visibleSources.map(({ source, originalIndex, category }) => {
            const snippet = (source.quote || source.summary || "").trim();
            const hasHttpUrl = Boolean(source.url && /^https?:\/\//i.test(source.url));
            return (
              <article
                key={`${source.id ?? source.url}-${originalIndex}`}
                className="al-card-interactive flex min-w-0 max-w-full flex-col justify-between overflow-hidden rounded-xl border bg-[var(--al-surface-card)] p-4"
                style={{
                  borderColor:
                    activeLens !== "all"
                      ? "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))"
                      : "var(--al-outline)",
                }}
                onClick={() => onInspectSource(source)}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex size-5 items-center justify-center rounded border border-[var(--al-outline)] font-mono text-[10px] font-bold tabular-nums">
                        {originalIndex + 1}
                      </span>
                      <Pill variant="gray" className="normal-case">
                        {LENS_LABELS[category]}
                      </Pill>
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

                  <h3 className="mt-2.5 break-words text-sm font-semibold leading-6">
                    {source.title || source.domain || `Source ${originalIndex + 1}`}
                  </h3>

                  {source.section_path ? (
                    <p
                      className="mt-1 flex min-w-0 items-center gap-1 text-xs font-medium"
                      style={{ color: "var(--al-gold)" }}
                    >
                      <BookOpen className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">{source.section_path}</span>
                    </p>
                  ) : null}

                  {snippet ? (
                    <p
                      className="mt-2 line-clamp-3 break-words text-xs leading-5"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {snippet}
                    </p>
                  ) : null}
                </div>

                <div
                  className="mt-3 flex min-w-0 items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-2 text-[11px]"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <span className="truncate font-mono">
                    {source.domain || source.source_type || "evidence"}
                  </span>
                  <span className="shrink-0 font-semibold" style={{ color: "var(--al-gold)" }}>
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

function TechnicalSnapshot({
  rows,
  isHkReport,
}: {
  rows: Array<Record<string, unknown>>;
  isHkReport: boolean;
}) {
  if (!rows.length) return null;
  const preferredKeys = ["ticker", "price", "rsi", "macd_signal", "trend", "change_1w_pct", "sma_20", "sma_50"];

  return (
    <section className="al-glass min-w-0 max-w-full space-y-4 overflow-x-clip p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Technical analysis</div>
          <h2 className="text-lg">Snapshot</h2>
        </div>
        <Pill variant="gray" className="normal-case tabular-nums">{rows.length} tickers</Pill>
      </div>
      <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.slice(0, 6).map((row, index) => {
          const ticker = String(row.ticker ?? row.symbol ?? `Ticker ${index + 1}`);
          const isHkd = isHkReport || ticker.toUpperCase().endsWith(".HK");
          return (
            <article
              key={`${ticker}-${index}`}
              className="min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
            >
              <div className="font-mono text-sm font-bold">{ticker}</div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                {preferredKeys
                  .filter((key) => key !== "ticker" && row[key] != null)
                  .slice(0, 6)
                  .map((key) => {
                    const numeric = PRICE_TECH_KEYS.has(key) ? asNumber(row[key]) : null;
                    const displayValue =
                      numeric != null ? fmtMoney(numeric, isHkd) : String(row[key]);
                    return (
                      <div key={key} className="min-w-0">
                        <div className="al-eyebrow">{key.replaceAll("_", " ")}</div>
                        <div className="mt-1 break-words font-mono tabular-nums">{displayValue}</div>
                      </div>
                    );
                  })}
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
  const [activeLens, setActiveLens] = useState<ProvenanceCategory>("all");
  const [copiedBrief, setCopiedBrief] = useState(false);
  const copyBriefTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyBriefTimerRef.current != null) {
        window.clearTimeout(copyBriefTimerRef.current);
      }
    };
  }, []);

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

  const lensCounts = useMemo(() => {
    const counts: Record<ProvenanceCategory, number> = {
      all: richSources.length,
      filings: 0,
      market: 0,
      web: 0,
      memory: 0,
    };
    for (const src of richSources) {
      counts[getSourceCategory(src)] += 1;
    }
    return counts;
  }, [richSources]);

  const effectiveLens: ProvenanceCategory =
    activeLens !== "all" && lensCounts[activeLens] === 0 ? "all" : activeLens;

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

  const handleCitationClick = useCallback(
    (citeLabel: string) => {
      const matched = resolveCitationEntry(citeLabel, richSources);
      setActiveSourceId(matched.sourceId);
      setActiveLabel(citeLabel);
      setDrawerOpen(true);
    },
    [richSources],
  );

  if (isLoading) {
    return (
      <div className="min-w-0 max-w-full space-y-5 overflow-x-clip">
        <div className="al-print-hide print:hidden">
          <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
        </div>
        <Skeleton className="h-10 w-52 rounded-xl" />
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !report) {
    return (
      <div className="min-w-0 max-w-full space-y-5 overflow-x-clip">
        <div className="al-print-hide print:hidden">
          <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
        </div>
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
  const isHkReport =
    report.sector_id.toLowerCase().startsWith("hk_") ||
    report.sector_id.toLowerCase().startsWith("hk-");
  const timingSeconds =
    typeof report.timing_snapshot?.total_seconds === "number"
      ? report.timing_snapshot.total_seconds
      : null;
  const sections = parsed.sections.length
    ? parsed.sections
    : [{ heading: "Analysis", content: report.analysis ?? "" }];

  function handleInspectSource(src: RichSource) {
    setActiveSourceId(src.id ?? null);
    setActiveLabel(src.title || src.domain || null);
    setDrawerOpen(true);
  }

  async function handleCopyReportBrief() {
    if (!report) return;
    const markdown = buildReportTearSheetMarkdown(report, richSources);
    const copied = await copyTextToClipboard(markdown);
    if (copied) {
      setCopiedBrief(true);
      if (copyBriefTimerRef.current != null) {
        window.clearTimeout(copyBriefTimerRef.current);
      }
      copyBriefTimerRef.current = window.setTimeout(() => {
        setCopiedBrief(false);
        copyBriefTimerRef.current = null;
      }, 2000);
    }
  }

  function handleDownloadReportBrief() {
    if (!report) return;
    const markdown = buildReportTearSheetMarkdown(report, richSources);
    downloadMarkdownFile(reportTearSheetFilename(report), markdown);
  }

  function handlePrintReportBrief() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  return (
    <div className="min-w-0 max-w-full space-y-6 overflow-x-clip">
      <div className="al-print-hide print:hidden">
        <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
      </div>

      <header className="min-w-0 max-w-full space-y-4">
        {/* Top bar: Back link + Institutional Tear-Sheet Export Cluster */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <Link
            href="/reports"
            className={cn(
              "al-print-hide print:hidden inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-1.5 text-xs font-semibold",
              "transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:bg-[var(--al-hover)] active:scale-[0.985]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            )}
            style={{ color: "var(--al-gold)" }}
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Back to reports
          </Link>

          <div
            role="group"
            aria-label="Export report tear sheet"
            className="al-print-hide flex flex-wrap items-center gap-1.5 print:hidden"
          >
            <button
              type="button"
              onClick={handleCopyReportBrief}
              title="Copy sector synthesis report Markdown brief"
              className={
                copiedBrief
                  ? "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-bullish)]/50"
                  : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              }
              style={
                copiedBrief
                  ? {
                      borderColor: "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : undefined
              }
            >
              {copiedBrief ? (
                <Check className="size-3.5 shrink-0" aria-hidden />
              ) : (
                <Copy className="size-3.5 shrink-0" aria-hidden />
              )}
              <span>{copiedBrief ? "Copied brief" : "Copy Report Brief"}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadReportBrief}
              title={`Download ${reportTearSheetFilename(report)}`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <Download className="size-3.5 shrink-0" aria-hidden />
              <span>Download .md</span>
            </button>

            <button
              type="button"
              onClick={handlePrintReportBrief}
              title="Print or save as PDF"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <Printer className="size-3.5 shrink-0" aria-hidden />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <div className="al-eyebrow">Analysis report</div>
            <h1 className="mt-1 break-words text-3xl md:text-4xl">{report.sector_name}</h1>
            <p className="mt-2 break-words text-sm tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
              Report #{report.id} · {fmtDate(report.created_at)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {validation ? <Pill variant={validation.variant}>{validation.label}</Pill> : null}
            {report.status ? <Pill variant="gray">{report.status}</Pill> : null}
          </div>
        </div>
      </header>

      {parsed.thesis ? (
        <section className="al-thesis-banner min-w-0 max-w-full overflow-x-clip rounded-r-[var(--al-radius-card)]">
          <div className="al-thesis-banner-label">Thesis</div>
          <div className="al-thesis-banner-text min-w-0 break-words">
            <MarkdownBlock
              richSources={richSources}
              onCitationClick={handleCitationClick}
              activeLens={effectiveLens}
              className="[&_p]:m-0"
            >
              {formatCitationsMarkdown(parsed.thesis)}
            </MarkdownBlock>
          </div>
        </section>
      ) : null}

      {/* Provenance & RAG Summary Strip */}
      <ProvenanceSummaryBar
        sources={richSources}
        ragMetadata={reportRagMetadata}
        className="min-w-0 max-w-full"
        onInspect={() => {
          setActiveSourceId(null);
          setActiveLabel(null);
          setDrawerOpen(true);
        }}
      />

      {/* Interactive Evidence Provenance Lens */}
      <div className="al-print-hide print:hidden">
        <EvidenceLensBar
          counts={lensCounts}
          activeLens={effectiveLens}
          onChange={setActiveLens}
        />
      </div>

      <section className="grid min-w-0 max-w-full gap-5 lg:grid-cols-[0.82fr_1.18fr]">
        <div className="al-glass flex min-w-0 max-w-full flex-col items-center justify-center gap-3 p-5">
          <RingSVG score={score ?? 0} max={10} size={148} />
          <div className="text-center text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Evidence confidence on the report&apos;s native 0–10 scale.
          </div>
        </div>
        <div className="grid min-w-0 max-w-full gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <MetricChip label="Evidence" value={score == null ? "-" : `${formatScore(score)}/10`} />
          <MetricChip label="Validation" value={validation?.label ?? report.validation_status ?? "pending"} />
          <MetricChip label="Articles" value={report.news_used ?? report.news_snapshot.length} />
          <MetricChip label="Prices" value={report.prices_snapshot.length} />
          <MetricChip label="Filings" value={report.filings_snapshot.length} />
          <MetricChip label="Pipeline" value={timingSeconds == null ? "-" : `${Math.round(timingSeconds)}s`} />
        </div>
      </section>

      {report.predictions.length || parsed.parsedSignals.length ? (
        <section className="al-glass min-w-0 max-w-full space-y-4 overflow-x-clip p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="al-eyebrow">Signal predictions</div>
              <h2 className="text-xl">One-week directional calls</h2>
            </div>
            <Pill variant="gold" className="normal-case tabular-nums">
              {report.predictions.length || parsed.parsedSignals.length} calls
            </Pill>
          </div>
          <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {report.predictions.length
              ? report.predictions.map((prediction) => (
                  <PredictionCard
                    key={prediction.id}
                    prediction={prediction}
                    isHkReport={isHkReport}
                  />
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
        activeLens={effectiveLens}
        onClearLens={() => setActiveLens("all")}
        onInspectSource={handleInspectSource}
        onCitationClick={handleCitationClick}
      />

      <TechnicalSnapshot rows={report.technicals_snapshot} isHkReport={isHkReport} />

      <section className="min-w-0 max-w-full space-y-4">
        {effectiveLens !== "all" ? (
          <div
            className="al-print-hide flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs print:hidden"
            style={{
              borderColor: "color-mix(in srgb, var(--al-gold) 38%, var(--al-outline))",
              backgroundColor:
                "color-mix(in srgb, var(--al-gold) 7%, var(--al-surface-card))",
            }}
          >
            <span className="text-[var(--al-on-surface)]">
              Evidence Lens:{" "}
              <strong className="font-semibold">{LENS_LABELS[effectiveLens]}</strong>{" "}
              <span className="text-[var(--al-on-surface-muted)]">
                — matching inline citations highlighted ({lensCounts[effectiveLens]} of{" "}
                {richSources.length} sources)
              </span>
            </span>
            <button
              type="button"
              onClick={() => setActiveLens("all")}
              className="cursor-pointer rounded-sm font-semibold text-[var(--al-amber-fg)] underline decoration-[var(--al-gold)]/60 underline-offset-2 transition-colors hover:decoration-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:text-[var(--al-gold-light)]"
            >
              Show all
            </button>
          </div>
        ) : null}
        {sections.map((section) => {
          const Icon = SECTION_ICONS[section.heading.toUpperCase()] ?? FileText;
          return (
            <article key={section.heading} className="al-glass min-w-0 max-w-full overflow-x-clip p-5">
              <div className="mb-4 flex items-center gap-2">
                <Icon className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
                <h2 className="min-w-0 break-words text-lg">{section.heading}</h2>
              </div>
              <MarkdownBlock
                richSources={richSources}
                onCitationClick={handleCitationClick}
                activeLens={effectiveLens}
              >
                {formatCitationsMarkdown(section.content)}
              </MarkdownBlock>
            </article>
          );
        })}
      </section>

      {report.validation ? (
        <section className="al-glass min-w-0 max-w-full space-y-3 overflow-x-clip p-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
            <h2 className="text-lg">Validation Notes</h2>
          </div>
          <p className="break-words text-sm leading-7" style={{ color: "var(--al-on-surface-muted)" }}>
            {report.validation}
          </p>
        </section>
      ) : null}

      <div className="al-print-hide flex flex-wrap justify-end gap-2 print:hidden">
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
