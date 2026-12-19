"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  Database,
  ExternalLink,
  FileText,
  Landmark,
  Layers,
  Newspaper,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";

import type { RagMetadata, SignalSource } from "@/types/api";
import { Pill, type PillVariant } from "@/components/primitives";
import { cn } from "@/lib/utils";

export interface RichSource extends SignalSource {
  id?: string | null;
  source_type?: string | null;
  section_path?: string | null;
  page_number?: number | null;
  quote?: string | null;
  retrieval_method?: string | null;
  published?: string | null;
  verified?: boolean | null;
}

export type RagMetadataInput = RagMetadata | Record<string, unknown> | null;

export interface CitationDrawerProps {
  open: boolean;
  onClose: () => void;
  sources: RichSource[];
  activeSourceId?: string | null;
  activeLabel?: string | null;
  ragMetadata?: RagMetadataInput;
}

export interface ProvenanceSummaryBarProps {
  sources: RichSource[];
  ragMetadata?: RagMetadataInput;
  onInspect: () => void;
  className?: string;
}

type SourceCategory = "all" | "filings" | "web" | "market" | "memory";

type NormalizedSourceType =
  | "SEC Filing"
  | "Web News"
  | "Market Data"
  | "FRED Macro"
  | "Agent Memory";

type NormalizedRetrievalMethod =
  | "PageIndex"
  | "Hybrid RRF"
  | "Episodic Memory"
  | "Live Snapshot";

const CATEGORY_TABS: Array<{ id: SourceCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "filings", label: "Filings" },
  { id: "web", label: "Web" },
  { id: "market", label: "Market/Macro" },
  { id: "memory", label: "Memory" },
];

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function sourceKey(src: RichSource, idx: number): string {
  if (src.id && src.id.trim()) return src.id.trim();
  if (src.url && src.url.trim()) return `${src.url.trim()}#${idx}`;
  return `src-${idx}`;
}

function isValidHttpUrl(url: string | undefined | null): boolean {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

function classifySourceType(src: RichSource): NormalizedSourceType {
  const raw = `${src.source_type ?? ""} ${src.domain ?? ""} ${src.title ?? ""} ${src.url ?? ""}`.toLowerCase();
  if (
    raw.includes("sec") ||
    raw.includes("filing") ||
    raw.includes("10-k") ||
    raw.includes("10-q") ||
    raw.includes("8-k") ||
    raw.includes("20-f") ||
    raw.includes("edgar") ||
    raw.includes("hkexnews")
  ) {
    return "SEC Filing";
  }
  if (raw.includes("fred") || raw.includes("macro") || raw.includes("federal reserve") || raw.includes("stlouisfed")) {
    return "FRED Macro";
  }
  if (
    raw.includes("memory") ||
    raw.includes("episodic") ||
    raw.includes("prior analysis") ||
    raw.includes("agent_memory")
  ) {
    return "Agent Memory";
  }
  if (
    raw.includes("market") ||
    raw.includes("snapshot") ||
    raw.includes("price") ||
    raw.includes("technical") ||
    raw.includes("yfinance") ||
    raw.includes("polygon")
  ) {
    return "Market Data";
  }
  return "Web News";
}

function categoryForSourceType(type: NormalizedSourceType): Exclude<SourceCategory, "all"> {
  switch (type) {
    case "SEC Filing":
      return "filings";
    case "Market Data":
    case "FRED Macro":
      return "market";
    case "Agent Memory":
      return "memory";
    case "Web News":
    default:
      return "web";
  }
}

function sourceTypeMeta(type: NormalizedSourceType): {
  variant: PillVariant;
  icon: LucideIcon;
} {
  switch (type) {
    case "SEC Filing":
      return { variant: "gold", icon: FileText };
    case "Market Data":
      return { variant: "green", icon: BarChart3 };
    case "FRED Macro":
      return { variant: "amber", icon: Landmark };
    case "Agent Memory":
      return { variant: "gold", icon: Brain };
    case "Web News":
    default:
      return { variant: "gray", icon: Newspaper };
  }
}

function normalizeRetrievalMethod(src: RichSource, sourceType: NormalizedSourceType): NormalizedRetrievalMethod {
  const raw = (src.retrieval_method ?? "").toLowerCase();
  if (raw.includes("pageindex") || raw.includes("page_index") || raw.includes("tree")) {
    return "PageIndex";
  }
  if (raw.includes("memory") || raw.includes("episodic")) {
    return "Episodic Memory";
  }
  if (raw.includes("snapshot") || raw.includes("live") || raw.includes("quote") || raw.includes("price")) {
    return "Live Snapshot";
  }
  if (raw.includes("hybrid") || raw.includes("rrf") || raw.includes("bm25") || raw.includes("vector")) {
    return "Hybrid RRF";
  }
  if (src.section_path || src.page_number != null || sourceType === "SEC Filing") {
    return "PageIndex";
  }
  if (sourceType === "Agent Memory") {
    return "Episodic Memory";
  }
  if (sourceType === "Market Data" || sourceType === "FRED Macro") {
    return "Live Snapshot";
  }
  return "Hybrid RRF";
}

function readNumericMeta(meta: RagMetadataInput | undefined, keys: string[]): number | null {
  if (!meta || typeof meta !== "object") return null;
  const record = meta as Record<string, unknown>;
  for (const key of keys) {
    const val = record[key];
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (typeof val === "string" && val.trim() !== "") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

interface ProvenanceMetrics {
  verifiedCount: number;
  hybridRrfCount: number;
  pageIndexCount: number;
  episodicMemoryCount: number;
}

function computeProvenanceMetrics(
  sources: RichSource[],
  ragMetadata?: RagMetadataInput,
): ProvenanceMetrics {
  const verifiedCount = sources.filter((s) => s.verified !== false).length;

  let derivedPageIndex = 0;
  let derivedHybrid = 0;
  let derivedMemory = 0;

  for (const src of sources) {
    const sType = classifySourceType(src);
    const method = normalizeRetrievalMethod(src, sType);
    if (method === "PageIndex" || Boolean(src.section_path) || src.page_number != null) {
      derivedPageIndex += 1;
    }
    if (method === "Hybrid RRF") {
      derivedHybrid += 1;
    }
    if (method === "Episodic Memory" || sType === "Agent Memory") {
      derivedMemory += 1;
    }
  }

  const hybridRrfCount =
    readNumericMeta(ragMetadata, [
      "hybrid_rrf_hits",
      "hybrid_hits",
      "rrf_hits",
      "vector_hits",
      "total_results",
      "news_hits",
    ]) ?? derivedHybrid;

  const pageIndexCount =
    readNumericMeta(ragMetadata, [
      "pageindex_hits",
      "page_index_hits",
      "pageindex_sections",
      "filing_hits",
    ]) ?? derivedPageIndex;

  const episodicMemoryCount =
    readNumericMeta(ragMetadata, [
      "episodic_memory_hits",
      "memory_hits",
      "analysis_hits",
    ]) ?? derivedMemory;

  return {
    verifiedCount,
    hybridRrfCount,
    pageIndexCount,
    episodicMemoryCount,
  };
}

function parseSectionBreadcrumb(sectionPath: string | null | undefined): string[] {
  if (!sectionPath) return [];
  return sectionPath
    .split(/\s*(?:>|›|\/|→)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function matchInitialSourceKey(
  sources: RichSource[],
  activeSourceId?: string | null,
  activeLabel?: string | null,
): string | null {
  if (sources.length === 0) return null;

  if (activeSourceId) {
    const trimmed = activeSourceId.trim();
    const byId = sources.findIndex(
      (s, i) => s.id === trimmed || sourceKey(s, i) === trimmed || s.url === trimmed,
    );
    if (byId >= 0) return sourceKey(sources[byId], byId);

    // Support 1-based citation index strings like "1" or "[1]".
    const numMatch = trimmed.match(/^\[?(\d+)\]?$/);
    if (numMatch) {
      const idx = Number(numMatch[1]) - 1;
      if (idx >= 0 && idx < sources.length) {
        return sourceKey(sources[idx], idx);
      }
    }
  }

  if (activeLabel) {
    const labelClean = activeLabel.trim();
    const numMatch = labelClean.match(/^\[?(\d+)\]?$/);
    if (numMatch) {
      const idx = Number(numMatch[1]) - 1;
      if (idx >= 0 && idx < sources.length) {
        return sourceKey(sources[idx], idx);
      }
    }
    const lower = labelClean.replace(/^\[(?:SOURCE:\s*)?/i, "").replace(/\]$/, "").toLowerCase();
    if (lower) {
      const byLabel = sources.findIndex(
        (s) =>
          s.title.toLowerCase().includes(lower) ||
          s.domain.toLowerCase().includes(lower) ||
          (s.section_path ?? "").toLowerCase().includes(lower),
      );
      if (byLabel >= 0) return sourceKey(sources[byLabel], byLabel);
    }
  }

  return sourceKey(sources[0], 0);
}

export function ProvenanceSummaryBar({
  sources,
  ragMetadata,
  onInspect,
  className,
}: ProvenanceSummaryBarProps) {
  const metrics = React.useMemo(
    () => computeProvenanceMetrics(sources, ragMetadata),
    [sources, ragMetadata],
  );

  const stats = [
    {
      label: "Verified Citations",
      value: metrics.verifiedCount,
      icon: ShieldCheck,
      accent: "var(--al-green-bold)",
    },
    {
      label: "PageIndex Sections",
      value: metrics.pageIndexCount,
      icon: BookOpen,
      accent: "var(--al-gold)",
    },
    {
      label: "Hybrid RAG Hits",
      value: metrics.hybridRrfCount,
      icon: Layers,
      accent: "var(--al-sector-ai)",
    },
    {
      label: "Memory Context",
      value: metrics.episodicMemoryCount,
      icon: Brain,
      accent: "var(--al-sector-space)",
    },
  ];

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5",
        "border-[var(--al-outline)] bg-[var(--al-surface-card)] backdrop-blur-md",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="flex items-center gap-2">
              <span
                className="flex size-7 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]"
                style={{ color: stat.accent }}
              >
                <Icon className="size-3.5" aria-hidden />
              </span>
              <div className="leading-tight">
                <div className="tabular-nums font-heading text-sm font-extrabold text-[var(--al-on-surface)]">
                  {stat.value}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  {stat.label}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onInspect}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold",
          "cursor-pointer transition-all duration-150 active:scale-[0.985]",
          "border-[var(--al-gold)]/40 bg-[var(--al-gold-container)]/60 text-[var(--al-gold)]",
          "hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
        )}
      >
        <Database className="size-3.5" aria-hidden />
        <span>Inspect Evidence</span>
        <ChevronRight className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

export function CitationDrawer({
  open,
  onClose,
  sources,
  activeSourceId,
  activeLabel,
  ragMetadata,
}: CitationDrawerProps) {
  const isClient = useIsClient();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [category, setCategory] = React.useState<SourceCategory>("all");

  // Track user click override scoped to the current prop trigger so external
  // citation clicks always take precedence cleanly without setState-in-effect.
  const propScope = `${activeSourceId ?? ""}::${activeLabel ?? ""}`;
  const [userSelection, setUserSelection] = React.useState<{
    scope: string;
    key: string;
  } | null>(null);

  const initialKey = React.useMemo(
    () => matchInitialSourceKey(sources, activeSourceId, activeLabel),
    [sources, activeSourceId, activeLabel],
  );

  const selectedKey =
    userSelection && userSelection.scope === propScope ? userSelection.key : initialKey;

  const metrics = React.useMemo(
    () => computeProvenanceMetrics(sources, ragMetadata),
    [sources, ragMetadata],
  );

  // Close on Escape and lock body scroll while open.
  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  const enrichedSources = React.useMemo(
    () =>
      sources.map((src, idx) => {
        const key = sourceKey(src, idx);
        const sourceType = classifySourceType(src);
        const retrievalMethod = normalizeRetrievalMethod(src, sourceType);
        const cat = categoryForSourceType(sourceType);
        return {
          src,
          idx,
          key,
          sourceType,
          retrievalMethod,
          category: cat,
        };
      }),
    [sources],
  );

  const categoryCounts = React.useMemo(() => {
    const counts: Record<SourceCategory, number> = {
      all: enrichedSources.length,
      filings: 0,
      web: 0,
      market: 0,
      memory: 0,
    };
    for (const item of enrichedSources) {
      counts[item.category] += 1;
    }
    return counts;
  }, [enrichedSources]);

  const activeEntry = React.useMemo(() => {
    if (enrichedSources.length === 0) return null;
    if (selectedKey) {
      const found = enrichedSources.find((e) => e.key === selectedKey);
      if (found) return found;
    }
    return enrichedSources[0];
  }, [enrichedSources, selectedKey]);

  const filteredSources = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedSources.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      const haystack = [
        item.src.title,
        item.src.domain,
        item.src.quote ?? "",
        item.src.summary ?? "",
        item.src.section_path ?? "",
        item.sourceType,
        item.retrievalMethod,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [enrichedSources, category, searchQuery]);

  if (!open || !isClient) return null;

  const activeTypeMeta = activeEntry ? sourceTypeMeta(activeEntry.sourceType) : null;
  const ActiveTypeIcon = activeTypeMeta?.icon ?? FileText;
  const activeBreadcrumbs = activeEntry
    ? parseSectionBreadcrumb(activeEntry.src.section_path)
    : [];
  const activeQuote = activeEntry
    ? (activeEntry.src.quote ?? activeEntry.src.summary ?? "").trim()
    : "";

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-sm dark:bg-black/65"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Evidence & Source Provenance"
        className={cn(
          "flex h-full w-full max-w-lg flex-col border-l",
          "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
          "shadow-[var(--al-shadow-premium)]",
        )}
      >
        {/* Header */}
        <div className="border-b border-[var(--al-outline)] px-5 pb-4 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="al-eyebrow">Grounded Audit Trail</span>
                <Pill variant="green" className="normal-case">
                  <ShieldCheck className="size-3" aria-hidden />
                  <span className="tabular-nums">{metrics.verifiedCount}</span> Verified
                </Pill>
              </div>
              <h2 className="mt-1 font-heading text-lg font-extrabold tracking-tight text-[var(--al-on-surface)]">
                Evidence &amp; Source Provenance
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close provenance drawer"
              className={cn(
                "inline-flex size-8 shrink-0 items-center justify-center rounded-xl border",
                "cursor-pointer border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                "transition-all duration-150 hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
                "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              )}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          {/* RAG architecture strip */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                <Layers className="size-3 text-[var(--al-sector-ai)]" aria-hidden />
                <span className="truncate">Hybrid RRF</span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-1">
                <span className="tabular-nums font-heading text-sm font-extrabold text-[var(--al-on-surface)]">
                  {metrics.hybridRrfCount}
                </span>
                <span className="truncate text-[10px] text-[var(--al-on-surface-muted)]">
                  BM25+Vec
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                <BookOpen className="size-3 text-[var(--al-gold)]" aria-hidden />
                <span className="truncate">PageIndex</span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-1">
                <span className="tabular-nums font-heading text-sm font-extrabold text-[var(--al-on-surface)]">
                  {metrics.pageIndexCount}
                </span>
                <span className="truncate text-[10px] text-[var(--al-on-surface-muted)]">
                  Sections
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                <Brain className="size-3 text-[var(--al-sector-space)]" aria-hidden />
                <span className="truncate">Memory</span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-1">
                <span className="tabular-nums font-heading text-sm font-extrabold text-[var(--al-on-surface)]">
                  {metrics.episodicMemoryCount}
                </span>
                <span className="truncate text-[10px] text-[var(--al-on-surface-muted)]">
                  Episodic
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Active Highlighted Source Card */}
          {activeEntry && (
            <section
              aria-label="Inspected source"
              className="rounded-2xl border p-4 shadow-sm"
              style={{
                borderColor: "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                background:
                  "linear-gradient(150deg, color-mix(in srgb, var(--al-gold) 7%, var(--al-surface-card)) 0%, var(--al-surface-card) 100%)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeLabel && (
                    <Pill variant="gold" className="font-mono normal-case">
                      {activeLabel}
                    </Pill>
                  )}
                  <Pill variant={activeTypeMeta?.variant ?? "gray"} className="normal-case">
                    <ActiveTypeIcon className="size-3" aria-hidden />
                    {activeEntry.sourceType}
                  </Pill>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                    <Sparkles className="size-3 text-[var(--al-gold)]" aria-hidden />
                    {activeEntry.retrievalMethod}
                  </span>
                </div>

                {activeEntry.src.verified !== false && (
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold"
                    style={{ color: "var(--al-green-bold)" }}
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    Grounded
                  </span>
                )}
              </div>

              <h3 className="mt-3 font-heading text-base font-extrabold leading-snug text-[var(--al-on-surface)]">
                {activeEntry.src.title || activeEntry.src.domain || "Untitled source"}
              </h3>

              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--al-on-surface-muted)]">
                {activeEntry.src.domain && (
                  <span className="font-mono text-[11px] font-semibold text-[var(--al-on-surface)]">
                    {activeEntry.src.domain}
                  </span>
                )}
                {activeEntry.src.published && (
                  <>
                    <span aria-hidden>·</span>
                    <span>{activeEntry.src.published}</span>
                  </>
                )}
              </div>

              {/* Hierarchical section breadcrumb + page badge */}
              {(activeBreadcrumbs.length > 0 || activeEntry.src.page_number != null) && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3 py-2 text-xs">
                  <div className="flex min-w-0 flex-wrap items-center gap-1 text-[var(--al-on-surface)]">
                    {activeBreadcrumbs.length > 0 ? (
                      activeBreadcrumbs.map((seg, i) => (
                        <React.Fragment key={`${seg}-${i}`}>
                          {i > 0 && (
                            <ChevronRight
                              className="size-3 shrink-0 text-[var(--al-on-surface-muted)]"
                              aria-hidden
                            />
                          )}
                          <span
                            className={cn(
                              i === activeBreadcrumbs.length - 1
                                ? "font-semibold text-[var(--al-on-surface)]"
                                : "text-[var(--al-on-surface-muted)]",
                            )}
                          >
                            {seg}
                          </span>
                        </React.Fragment>
                      ))
                    ) : (
                      <span className="text-[var(--al-on-surface-muted)]">Document excerpt</span>
                    )}
                  </div>

                  {activeEntry.src.page_number != null && (
                    <span className="tabular-nums shrink-0 rounded-md border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--al-gold)]">
                      p. {activeEntry.src.page_number}
                    </span>
                  )}
                </div>
              )}

              {/* Verbatim quote block */}
              {activeQuote && (
                <blockquote
                  className="mt-3 rounded-r-xl border-l-[3px] bg-[var(--al-surface-elevated)]/80 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--al-on-surface)]"
                  style={{ borderLeftColor: "var(--al-gold)" }}
                >
                  &ldquo;{activeQuote}&rdquo;
                </blockquote>
              )}

              {/* External link button */}
              {isValidHttpUrl(activeEntry.src.url) && (
                <div className="mt-3.5 flex items-center justify-end">
                  <a
                    href={activeEntry.src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold",
                      "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                      "border-[var(--al-gold)]/45 bg-[var(--al-surface-elevated)] text-[var(--al-gold)]",
                      "hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]/70",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    )}
                  >
                    <span>Open original source</span>
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                </div>
              )}
            </section>
          )}

          {/* Filter & Search controls */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="al-eyebrow">
                All Sources ({filteredSources.length}/{sources.length})
              </span>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                aria-hidden
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter sources by title, domain, section, or quote…"
                aria-label="Filter sources"
                className={cn(
                  "w-full rounded-xl border py-2 pl-9 pr-8 text-xs",
                  "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)]",
                  "placeholder:text-[var(--al-on-surface-muted)] transition-colors duration-150",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30",
                )}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear source filter"
                  className={cn(
                    "absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1",
                    "cursor-pointer text-[var(--al-on-surface-muted)] transition-all duration-150",
                    "hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)]",
                    "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  )}
                >
                  <X className="size-3" aria-hidden />
                </button>
              )}
            </div>

            {/* Category filter pills */}
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by source type">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                const count = categoryCounts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(tab.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                      "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                      active
                        ? "border-[var(--al-gold)]/55 bg-[var(--al-gold-container)] text-[var(--al-gold)] shadow-xs"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span className="tabular-nums opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Source list */}
          {filteredSources.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[var(--al-on-surface)]">
                No matching sources
              </p>
              <p className="mt-1 text-xs text-[var(--al-on-surface-muted)]">
                {sources.length === 0
                  ? "No citations were attached to this analysis card."
                  : "Adjust your search or category filter to view all provenance records."}
              </p>
              {(searchQuery || category !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCategory("all");
                  }}
                  className={cn(
                    "mt-3 inline-flex items-center rounded-lg border px-3 py-1.5 text-xs font-semibold",
                    "cursor-pointer border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
                    "transition-all duration-150 hover:border-[var(--al-gold)]/45 active:scale-[0.985]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  )}
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredSources.map((entry) => {
                const isSelected = activeEntry?.key === entry.key;
                const meta = sourceTypeMeta(entry.sourceType);
                const TypeIcon = meta.icon;
                const snippet = (entry.src.quote ?? entry.src.summary ?? "").trim();

                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => setUserSelection({ scope: propScope, key: entry.key })}
                    aria-pressed={isSelected}
                    className={cn(
                      "group block w-full rounded-xl border p-3 text-left",
                      "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                      isSelected
                        ? "border-[var(--al-gold)]/55 bg-[var(--al-gold-container)]/30 shadow-xs"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-card)] hover:border-[var(--al-gold)]/45 hover:bg-[var(--al-hover)]",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="tabular-nums inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] font-mono text-[10px] font-bold text-[var(--al-on-surface-muted)]">
                          {entry.idx + 1}
                        </span>
                        <Pill variant={meta.variant} className="normal-case">
                          <TypeIcon className="size-3" aria-hidden />
                          {entry.sourceType}
                        </Pill>
                        <span className="truncate text-[10px] font-semibold text-[var(--al-on-surface-muted)]">
                          {entry.retrievalMethod}
                        </span>
                      </div>

                      {entry.src.page_number != null && (
                        <span className="tabular-nums shrink-0 font-mono text-[10px] font-bold text-[var(--al-gold)]">
                          p. {entry.src.page_number}
                        </span>
                      )}
                    </div>

                    <p className="mt-2 line-clamp-2 text-xs font-semibold leading-snug text-[var(--al-on-surface)] group-hover:text-[var(--al-gold)] transition-colors duration-150">
                      {entry.src.title || entry.src.domain || "Untitled source"}
                    </p>

                    {entry.src.section_path && (
                      <p className="mt-1 truncate text-[11px] text-[var(--al-on-surface-muted)]">
                        {entry.src.section_path}
                      </p>
                    )}

                    {snippet && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--al-on-surface-muted)]">
                        {snippet}
                      </p>
                    )}

                    <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-[var(--al-on-surface-muted)]">
                      <span className="truncate font-mono">{entry.src.domain}</span>
                      {entry.src.published && <span className="shrink-0">{entry.src.published}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
