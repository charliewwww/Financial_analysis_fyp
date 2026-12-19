"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Gauge,
  Newspaper,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Workflow,
} from "lucide-react";

import { fetchSignalCard, fetchSignalPredictions } from "@/lib/api";
import { extractThesis, splitNamedSections } from "@/lib/parse-analysis";
import { confidenceToTen, formatScore } from "@/lib/format";
import {
  buildInteractiveCitationHref,
  linkifyCitations,
  parseInteractiveCitationHref,
  resolveCitationEntry,
} from "@/lib/citations";
import { RESEARCH_SUB_NAV } from "@/lib/hub-nav";
import { sourceIdentity } from "@/lib/trust";
import {
  computeTokenUsage,
  formatCostUsd,
  formatTokens,
  hasTokenUsage,
} from "@/lib/token-cost";
import type { Prediction, Signal, SignalCard } from "@/types/api";
import { HorizonCard } from "@/components/HorizonCalls";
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

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "amber",
};

const SIGNAL_TYPE_LABELS: Record<string, string> = {
  FUNDAMENTAL_SHIFT: "Fundamental shift",
  MEDIA_NARRATIVE: "Media narrative",
  TECHNICAL_ONLY: "Technical only",
};

const SECTION_ICONS: Record<string, typeof FileText> = {
  EVIDENCE: CheckCircle2,
  CATALYST: TrendingUp,
  "KEY CATALYST": TrendingUp,
  "KEY DEVELOPMENTS": Newspaper,
  "RISK FACTORS": ShieldAlert,
  "RISK ASSESSMENT": ShieldAlert,
  "SUPPLY CHAIN": Workflow,
  "SUPPLY CHAIN ANALYSIS": Workflow,
  "TECHNICAL ANALYSIS": BarChart3,
  MACRO: Gauge,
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

function ageLabel(iso: string | null | undefined): string {
  if (!iso) return "-";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "-";
  const hours = Math.max(0, (Date.now() - ts) / 36e5);
  if (hours < 1) return "fresh";
  if (hours < 48) return `${Math.round(hours)}h old`;
  return `${Math.round(hours / 24)}d old`;
}

function fmtMoney(value: unknown): string {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "-";
  return `$${n.toFixed(2)}`;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Merge structured card.sources and raw article_evidence into RichSource items for the drawer. */
function buildRichSources(card: SignalCard): RichSource[] {
  const out: RichSource[] = [];
  const seen = new Set<string>();

  for (const [idx, s] of (card.sources ?? []).entries()) {
    const key = `${s.id ?? ""}|${s.url ?? ""}|${s.title ?? ""}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: s.id ?? `src-${idx + 1}`,
      url: s.url ?? "",
      title: s.title ?? s.domain ?? `Source ${idx + 1}`,
      domain: s.domain ?? "",
      summary: s.summary ?? "",
      source_type: s.source_type ?? null,
      section_path: s.section_path ?? null,
      page_number: s.page_number ?? null,
      quote: s.quote ?? s.summary ?? null,
      retrieval_method: s.retrieval_method ?? null,
      published: s.published ?? null,
      verified: s.verified ?? true,
    });
  }

  for (const [idx, a] of (card.article_evidence ?? []).entries()) {
    const url = asText(a.link) || asText(a.url);
    const title = asText(a.title) || asText(a.source) || `Article ${idx + 1}`;
    const key = `|${url}|${title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `art-${idx + 1}`,
      url,
      title,
      domain: asText(a.source) || asText(a.domain),
      summary: asText(a.condensed_summary) || asText(a.raw_summary),
      quote: asText(a.condensed_summary) || asText(a.raw_summary),
      source_type: "web_news",
      retrieval_method: "hybrid_rrf",
      published: asText(a.published) || null,
      verified: true,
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

function SignalIcon({ signal }: { signal: Signal }) {
  if (signal === "BULLISH") return <TrendingUp className="size-4" aria-hidden />;
  if (signal === "BEARISH") return <TrendingDown className="size-4" aria-hidden />;
  return <Gauge className="size-4" aria-hidden />;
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

  return (
    <article className="rounded-xl border p-4" style={{ borderColor: "var(--al-outline)" }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-mono text-lg font-bold">{prediction.ticker}</div>
          <div className="mt-1 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            {fmtMoney(prediction.price_at_report)} at signal
            {prediction.price_1w_later != null ? ` -> ${fmtMoney(prediction.price_1w_later)}` : " -> awaiting"}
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
      {prediction.ai_reasoning ? (
        <p className="mt-3 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          {prediction.ai_reasoning}
        </p>
      ) : null}
      {prediction.ai_risk ? (
        <div className="mt-3 flex gap-2 text-xs text-amber-600 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{prediction.ai_risk}</span>
        </div>
      ) : null}
    </article>
  );
}

function EvidenceCallouts({
  card,
  onCitationClick,
}: {
  card: SignalCard;
  onCitationClick: (label: string) => void;
}) {
  const items = [
    { label: "Primary catalyst", value: card.key_catalyst, icon: TrendingUp },
    { label: "Invalidation risk", value: card.key_risk, icon: ShieldAlert },
  ].filter((item) => asText(item.value));

  if (!items.length && !(card.supply_chain_impact?.length)) return null;

  return (
    <section className="grid gap-4 lg:grid-cols-3">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <article key={item.label} className="al-glass p-5">
            <div className="flex items-center gap-2">
              <Icon className="size-4" aria-hidden style={{ color: "var(--al-gold)" }} />
              <div className="al-eyebrow">{item.label}</div>
            </div>
            <div className="mt-3 text-sm leading-7">
              <MarkdownBlock onCitationClick={onCitationClick}>
                {linkifyCitations(item.value ?? "", buildInteractiveCitationHref, {
                  includeNumeric: true,
                })}
              </MarkdownBlock>
            </div>
          </article>
        );
      })}

      {card.supply_chain_impact?.length ? (
        <article className="al-glass p-5">
          <div className="flex items-center gap-2">
            <Workflow className="size-4" aria-hidden style={{ color: "var(--al-gold)" }} />
            <div className="al-eyebrow">Supply-chain ripple</div>
          </div>
          <div className="mt-4 space-y-3">
            {card.supply_chain_impact.slice(0, 4).map((item) => (
              <div key={`${item.ticker}-${item.direction}`} className="flex gap-3 text-sm leading-6">
                <span className="font-mono font-bold">{item.direction} {item.ticker}</span>
                <span style={{ color: "var(--al-on-surface-muted)" }}>{item.reason}</span>
              </div>
            ))}
          </div>
        </article>
      ) : null}
    </section>
  );
}

function ClaimLedger({ card }: { card: SignalCard }) {
  const claims = card.numerical_claims ?? [];
  if (!claims.length) return null;

  return (
    <section className="al-glass p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Validation ledger</div>
          <h2 className="text-lg">Numerical claims</h2>
        </div>
        <Pill variant="gray">{claims.length} claims</Pill>
      </div>
      <div className="space-y-3">
        {claims.map((claim, index) => (
          <div key={`${claim.claim}-${index}`} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[24px_1fr]" style={{ borderColor: "var(--al-outline)" }}>
            {claim.verified ? (
              <CheckCircle2 className="mt-0.5 size-4 text-emerald-500" aria-hidden />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 text-amber-500" aria-hidden />
            )}
            <div className="text-sm leading-6">
              <div>{claim.claim}</div>
              {claim.source ? <div className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>{claim.source}</div> : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function SnapshotTable({ title, rows, keys }: { title: string; rows: Array<Record<string, unknown>>; keys: string[] }) {
  if (!rows.length) return null;

  return (
    <section className="al-glass p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Market snapshot</div>
          <h2 className="text-lg">{title}</h2>
        </div>
        <Pill variant="gray">{rows.length} rows</Pill>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.slice(0, 6).map((row, index) => {
          const ticker = asText(row.ticker) || asText(row.symbol) || `Item ${index + 1}`;
          return (
            <article key={`${title}-${ticker}-${index}`} className="rounded-xl border p-4" style={{ borderColor: "var(--al-outline)" }}>
              <div className="font-mono text-sm font-bold">{ticker}</div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                {keys
                  .filter((key) => key !== "ticker" && row[key] != null && row[key] !== "")
                  .slice(0, 6)
                  .map((key) => (
                    <div key={key}>
                      <div className="al-eyebrow">{key.replaceAll("_", " ")}</div>
                      <div className="mt-1 tabular-nums">{String(row[key])}</div>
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

function SourcePackGrid({
  card,
  richSources,
  onInspectSource,
  onCitationClick,
}: {
  card: SignalCard;
  richSources: RichSource[];
  onInspectSource: (src: RichSource) => void;
  onCitationClick: (label: string) => void;
}) {
  if (!richSources.length && !card.news_summary) return null;

  return (
    <section id="source-pack" className="al-glass p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Verified Source Pack</div>
          <h2 className="text-lg">Filings, news &amp; retrieved evidence</h2>
        </div>
        <Pill variant="gold">{richSources.length} grounded sources</Pill>
      </div>

      {card.news_summary ? (
        <MarkdownBlock onCitationClick={onCitationClick}>
          {linkifyCitations(card.news_summary, buildInteractiveCitationHref, {
            includeNumeric: true,
          })}
        </MarkdownBlock>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        {richSources.slice(0, 10).map((source, index) => {
          const snippet = (source.quote || source.summary || "").trim();
          const hasHttpUrl = Boolean(source.url && /^https?:\/\//i.test(source.url));
          return (
            <article
              key={`${source.id ?? source.url}-${index}`}
              className="al-card-interactive flex flex-col justify-between rounded-xl border p-4"
              style={{ borderColor: "var(--al-outline)", background: "var(--al-surface-card)" }}
              onClick={() => onInspectSource(source)}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex size-5 items-center justify-center rounded border border-border font-mono text-[10px] font-bold">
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
                      className="shrink-0 p-1 rounded-md hover:bg-muted/60"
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
                  <p className="mt-1 flex items-center gap-1 text-xs font-medium" style={{ color: "var(--al-gold)" }}>
                    <BookOpen className="size-3 shrink-0" aria-hidden />
                    <span className="truncate">{source.section_path}</span>
                  </p>
                ) : null}

                {snippet ? (
                  <p className="mt-2 line-clamp-3 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                    {snippet}
                  </p>
                ) : null}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
                <span className="truncate font-mono">{source.domain || source.source_type || "evidence"}</span>
                <span className="font-semibold" style={{ color: "var(--al-gold)" }}>
                  Inspect →
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default function SignalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const cardId = Number(id);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);

  const { data: card, isLoading, isError } = useQuery({
    queryKey: ["signal", cardId],
    queryFn: () => fetchSignalCard(cardId),
    enabled: !Number.isNaN(cardId),
  });

  const { data: predictions } = useQuery({
    queryKey: ["signal-predictions", cardId],
    queryFn: () => fetchSignalPredictions(cardId),
    enabled: !Number.isNaN(cardId),
  });

  const parsed = useMemo(() => {
    const analysis = card?.analysis_text?.trim() ?? "";
    return {
      analysis,
      thesis: extractThesis(analysis) || card?.one_line || "",
      sections: splitNamedSections(analysis),
    };
  }, [card?.analysis_text, card?.one_line]);

  const richSources = useMemo(() => (card ? buildRichSources(card) : []), [card]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !card) {
    return <p className="text-sm text-red-500">Signal card not found.</p>;
  }

  const score = confidenceToTen(card.confidence);
  const validation = friendlyValidationStatus(card.validation_score);
  const sections = parsed.sections.length
    ? parsed.sections
    : parsed.analysis
      ? [{ heading: "Analysis", content: parsed.analysis }]
      : [];
  const sourceCount = richSources.length;
  const publisherCount = new Set((card.sources ?? []).map(sourceIdentity).filter(Boolean)).size;
  const technicalRows = card.technical_snapshot ?? [];
  const priceRows = card.price_snapshot ?? [];
  const tokenUsage = computeTokenUsage(card);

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
          <Link href="/tickers" className="inline-flex items-center gap-2 text-sm hover:underline" style={{ color: "var(--al-gold)" }}>
            <ArrowLeft className="size-4" aria-hidden /> Back to Decision Desk
          </Link>
          <div>
            <div className="al-eyebrow">Analyst evidence</div>
            <h1 className="mt-1 font-mono text-3xl md:text-4xl">{card.ticker}</h1>
            <p className="mt-2 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
              Signal card #{card.id} - {fmtDate(card.created_at)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Pill variant={SIGNAL_VARIANT[card.signal]}><SignalIcon signal={card.signal} />{card.signal.toLowerCase()}</Pill>
          {validation ? <Pill variant={validation.variant}>{validation.label}</Pill> : null}
          {card.status ? <Pill variant="gray">{card.status}</Pill> : null}
        </div>
      </header>

      <HorizonCard horizons={card.horizons} title="Call by horizon" />

      {parsed.thesis ? (
        <section className="al-thesis-banner rounded-r-[var(--al-radius-card)]">
          <div className="al-thesis-banner-label">Thesis</div>
          <div className="al-thesis-banner-text">{parsed.thesis}</div>
        </section>
      ) : null}

      {/* Provenance & RAG Summary Strip */}
      <ProvenanceSummaryBar
        sources={richSources}
        ragMetadata={card.rag_metadata}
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
            Evidence score on the analyst card scale.
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <MetricChip label="Signal" value={card.signal.toLowerCase()} hint="The analyst's directional read for this name — e.g. bullish, bearish or neutral." />
          <MetricChip label="Conviction" value={card.conviction_stated === false ? "not stated" : card.conviction == null ? "-" : `${card.conviction}/5`} hint="How strongly the analyst holds this view, from 1 (tentative) to 5 (high)." />
          {card.signal_type ? (
            <MetricChip label="Signal type" value={SIGNAL_TYPE_LABELS[card.signal_type] ?? card.signal_type} hint="Primary driver category: fundamental filing shift, media narrative, or technical setup." />
          ) : null}
          <MetricChip label="Evidence score" value={score == null ? "-" : `${formatScore(score)}/10`} hint="How well claims in this card are backed by sources and programmatic validation." />
          <MetricChip label="Validation" value={validation?.label ?? card.validation_score ?? "pending"} hint="Whether numeric, structural, and citation claims held up against real data." />
          <MetricChip label="Freshness" value={ageLabel(card.created_at)} sub={fmtDate(card.created_at)} hint="How recently this analysis was produced." />
          <MetricChip label="Sources" value={sourceCount} sub={publisherCount ? `${publisherCount} publishers` : undefined} hint="Distinct retrieved filings, web articles, macro indicators, and memory items." />
          {card.rag_metadata && (card.rag_metadata.total_results ?? 0) > 0 ? (
            <MetricChip
              label="RAG Retrieval"
              hint="Documents retrieved via Hybrid BM25+ RRF, PageIndex tree lookup, and Episodic Memory."
              value={`${card.rag_metadata.total_results} docs`}
              sub={[
                card.rag_metadata.page_index_hits ? `${card.rag_metadata.page_index_hits} PageIndex` : null,
                card.rag_metadata.hybrid_hits ? `${card.rag_metadata.hybrid_hits} Hybrid` : null,
                card.rag_metadata.memory_hits ? `${card.rag_metadata.memory_hits} Memory` : null,
              ]
                .filter(Boolean)
                .join(" · ") || undefined}
            />
          ) : null}
          {hasTokenUsage(tokenUsage) ? (
            <>
              <MetricChip
                label="Token usage"
                value={`${formatTokens(tokenUsage.totalTokens)} tokens`}
                sub={`${formatTokens(tokenUsage.promptTokens)} in · ${formatTokens(tokenUsage.completionTokens)} out`}
                hint="Input and output tokens summed across pipeline steps."
              />
              <MetricChip
                label="Est. cost"
                value={formatCostUsd(tokenUsage.estimatedCostUsd)}
                sub={tokenUsage.model ? tokenUsage.model : undefined}
                hint="Estimated run cost from published token rates."
              />
            </>
          ) : null}
        </div>
      </section>

      <EvidenceCallouts card={card} onCitationClick={handleCitationClick} />

      {predictions && predictions.length > 0 ? (
        <section className="al-glass p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="al-eyebrow">Signal predictions</div>
              <h2 className="text-xl">5-trading-day calls</h2>
            </div>
            <Pill variant="gold">{predictions.length} calls</Pill>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {predictions.map((prediction) => <PredictionCard key={prediction.id} prediction={prediction} />)}
          </div>
        </section>
      ) : null}

      {card.sufficiency_reasoning || card.data_sufficiency ? (
        <section className="al-glass p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Gauge className="size-4" aria-hidden style={{ color: "var(--al-gold)" }} />
            <h2 className="text-lg">Data Quality</h2>
          </div>
          {card.data_sufficiency ? <Pill variant="gray">{card.data_sufficiency}</Pill> : null}
          {card.sufficiency_reasoning ? (
            <p className="text-sm leading-7" style={{ color: "var(--al-on-surface-muted)" }}>{card.sufficiency_reasoning}</p>
          ) : null}
        </section>
      ) : null}

      <SourcePackGrid
        card={card}
        richSources={richSources}
        onInspectSource={handleInspectSource}
        onCitationClick={handleCitationClick}
      />
      <ClaimLedger card={card} />
      <SnapshotTable title="Price action" rows={priceRows} keys={["ticker", "price", "change_1d_pct", "change_1w_pct", "volume", "market_cap"]} />
      <SnapshotTable title="Technical setup" rows={technicalRows} keys={["ticker", "price", "rsi", "macd_signal", "trend", "change_1w_pct", "sma_20", "sma_50"]} />

      {sections.length ? (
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
      ) : (
        <section className="al-glass p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="size-4" aria-hidden style={{ color: "var(--al-gold)" }} />
            <h2 className="text-lg">Analysis</h2>
          </div>
          <p className="text-sm leading-7" style={{ color: "var(--al-on-surface-muted)" }}>
            This older card only contains the compact signal fields. Run the analyst board again to attach the full evidence archive.
          </p>
        </section>
      )}

      <div className="flex justify-end">
        <Link href="/tickers">
          <Button variant="outline" className="rounded-full">
            <ArrowLeft data-icon="inline-start" className="size-4" aria-hidden />
            Decision Desk
          </Button>
        </Link>
      </div>

      <CitationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sources={richSources}
        activeSourceId={activeSourceId}
        activeLabel={activeLabel}
        ragMetadata={card.rag_metadata}
      />
    </div>
  );
}
