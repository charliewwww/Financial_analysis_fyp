"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Landmark,
  Layers,
  MessageSquareText,
  Newspaper,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";

import type { RagMetadata, SignalSource } from "@/types/api";
import { Pill, type PillVariant } from "@/components/primitives";
import { openEvidenceChat, type OpenEvidenceChatDetail } from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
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
  ticker?: string | null;
}

export interface ProvenanceSummaryBarProps {
  sources: RichSource[];
  ragMetadata?: RagMetadataInput;
  onInspect: () => void;
  className?: string;
}

export type ProvenanceCategory = "all" | "filings" | "web" | "market" | "memory";

export type CitationSortMode = "default" | "pageindex" | "newest";

export interface SortableCitationEntry {
  idx: number;
  src: RichSource;
  retrievalMethod?: string;
}

const SORT_OPTIONS: Array<{ id: CitationSortMode; label: string }> = [
  { id: "default", label: "Order" },
  { id: "pageindex", label: "PageIndex First" },
  { id: "newest", label: "Newest" },
];

function isPageIndexSortableEntry(entry: SortableCitationEntry): boolean {
  const methodRaw = (entry.retrievalMethod ?? entry.src.retrieval_method ?? "")
    .trim()
    .toLowerCase();
  const isPageIndexMethod =
    entry.retrievalMethod === "PageIndex" ||
    methodRaw === "pageindex" ||
    methodRaw === "page_index";
  const hasSection =
    typeof entry.src.section_path === "string" &&
    entry.src.section_path.trim().length > 0;
  const hasPage =
    typeof entry.src.page_number === "number" &&
    Number.isFinite(entry.src.page_number);
  return isPageIndexMethod || hasSection || hasPage;
}

function getFinitePageNumber(entry: SortableCitationEntry): number {
  return typeof entry.src.page_number === "number" &&
    Number.isFinite(entry.src.page_number)
    ? entry.src.page_number
    : Number.POSITIVE_INFINITY;
}

function parsePublishedTimestamp(published: string | null | undefined): number | null {
  if (typeof published !== "string") return null;
  const trimmed = published.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Pure, non-mutating citation source sort helper supporting 3 desk lenses:
 * - "default": preserves original order (`[...entries]`, i.e., `idx` ascending)
 * - "pageindex": PageIndex / filing-excerpt sources first, sorted by numeric
 *   `page_number` ascending (missing pages after numbered pages), tie-broken by `idx` ascending
 * - "newest": valid finite `Date.parse(src.published)` timestamps descending,
 *   unparseable/missing dates ranked after dated sources, tie-broken by `idx` ascending
 */
export function sortCitationEntries<T extends SortableCitationEntry>(
  entries: readonly T[],
  sortBy: CitationSortMode = "default",
): T[] {
  const copy = [...entries];
  if (sortBy === "default" || copy.length <= 1) {
    return copy;
  }

  if (sortBy === "pageindex") {
    return copy.sort((a, b) => {
      const rankA = isPageIndexSortableEntry(a) ? 0 : 1;
      const rankB = isPageIndexSortableEntry(b) ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
      if (rankA === 0) {
        const pageA = getFinitePageNumber(a);
        const pageB = getFinitePageNumber(b);
        if (pageA !== pageB) return pageA - pageB;
      }
      return a.idx - b.idx;
    });
  }

  return copy.sort((a, b) => {
    const tsA = parsePublishedTimestamp(a.src.published);
    const tsB = parsePublishedTimestamp(b.src.published);
    if (tsA !== null && tsB !== null) {
      if (tsA !== tsB) return tsB - tsA;
      return a.idx - b.idx;
    }
    if (tsA !== null) return -1;
    if (tsB !== null) return 1;
    return a.idx - b.idx;
  });
}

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

const CATEGORY_TABS: Array<{ id: ProvenanceCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "filings", label: "Filings" },
  { id: "web", label: "Web" },
  { id: "market", label: "Market/Macro" },
  { id: "memory", label: "Memory" },
];

const SEC_WORD_RE = /(?:^|[\s_/.-])sec(?:$|[\s_/.-])/;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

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

const UNSAFE_URI_SCHEME_RE = /^(?:javascript|data|vbscript|file|blob):/i;

function hasWhitespaceOrControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return /\s/.test(value);
}

/**
 * Pure URL safety guard for external citation links and exported Markdown.
 * Trims strings and verifies `new URL(trimmed)` has protocol `http:` or `https:`
 * with a valid alphanumeric hostname and zero embedded whitespace/control chars,
 * rejecting `javascript:`, `data:`, `vbscript:`, `file:`, relative/malformed
 * paths, and blank inputs.
 */
export function isSafeHttpCitationUrl(
  raw: string | null | undefined,
): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (hasWhitespaceOrControlChar(trimmed)) return false;
  if (!/^https?:\/\/[^/\s]/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return /[a-z0-9]/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

function sanitizeCitationDomain(domain: string | null | undefined): string {
  const trimmed = (domain ?? "").trim();
  if (!trimmed || UNSAFE_URI_SCHEME_RE.test(trimmed)) return "";
  return trimmed;
}

function classifySourceType(src: RichSource): NormalizedSourceType {
  const sourceTypeRaw = (src.source_type ?? "").toLowerCase();
  const domainRaw = (src.domain ?? "").toLowerCase();
  const urlRaw = (src.url ?? "").toLowerCase();
  const titleRaw = (src.title ?? "").toLowerCase();
  const raw = `${sourceTypeRaw} ${domainRaw} ${titleRaw} ${urlRaw}`;

  const hasHkexFiling =
    raw.includes("hkexnews") ||
    sourceTypeRaw.includes("hkex") ||
    domainRaw.includes("hkex") ||
    raw.includes("hkex filing") ||
    raw.includes("hkex_filing");

  if (
    SEC_WORD_RE.test(raw) ||
    hasHkexFiling ||
    raw.includes("filing") ||
    raw.includes("10-k") ||
    raw.includes("10-q") ||
    raw.includes("8-k") ||
    raw.includes("20-f") ||
    raw.includes("6-k") ||
    raw.includes("edgar")
  ) {
    return "SEC Filing";
  }
  if (
    raw.includes("fred") ||
    raw.includes("macro") ||
    raw.includes("federal reserve") ||
    raw.includes("stlouisfed")
  ) {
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

  const isExplicitNews =
    sourceTypeRaw === "web_news" ||
    sourceTypeRaw === "news" ||
    sourceTypeRaw === "article";
  const isYahooNewsUrl = urlRaw.includes("finance.yahoo.com/news");
  const isYahooMarket =
    !isYahooNewsUrl &&
    (sourceTypeRaw.includes("yahoo") ||
      sourceTypeRaw.includes("yfinance") ||
      domainRaw.includes("finance.yahoo") ||
      urlRaw.includes("finance.yahoo.com/quote") ||
      raw.includes("yfinance") ||
      (!isExplicitNews && raw.includes("yahoo")));

  if (
    isYahooMarket ||
    sourceTypeRaw.includes("market") ||
    sourceTypeRaw.includes("snapshot") ||
    sourceTypeRaw.includes("price") ||
    sourceTypeRaw.includes("technical") ||
    domainRaw.includes("polygon") ||
    raw.includes("polygon.io") ||
    (!isExplicitNews &&
      (raw.includes("market") ||
        raw.includes("snapshot") ||
        raw.includes("price") ||
        raw.includes("technical") ||
        raw.includes("polygon")))
  ) {
    return "Market Data";
  }
  return "Web News";
}

function categoryForSourceType(
  type: NormalizedSourceType,
): Exclude<ProvenanceCategory, "all"> {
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

export function getSourceCategory(
  src: RichSource,
): Exclude<ProvenanceCategory, "all"> {
  return categoryForSourceType(classifySourceType(src));
}

function sourceTypeMeta(type: NormalizedSourceType): {
  variant: PillVariant;
  icon: LucideIcon;
  badgeClassName: string;
} {
  switch (type) {
    case "SEC Filing":
      return {
        variant: "gold",
        icon: FileText,
        badgeClassName:
          "normal-case border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
      };
    case "Market Data":
      return {
        variant: "green",
        icon: BarChart3,
        badgeClassName:
          "normal-case border border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-[#0d241b] dark:text-emerald-300",
      };
    case "FRED Macro":
      return {
        variant: "amber",
        icon: Landmark,
        badgeClassName:
          "normal-case border border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-[#241d0c] dark:text-amber-200",
      };
    case "Agent Memory":
      return {
        variant: "gold",
        icon: Brain,
        badgeClassName:
          "normal-case border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
      };
    case "Web News":
    default:
      return {
        variant: "gray",
        icon: Newspaper,
        badgeClassName:
          "normal-case border border-[var(--al-outline)] bg-slate-100 text-slate-700 dark:bg-[#1e293b] dark:text-slate-200",
      };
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

export interface CitationsBundleOptions {
  filterLabel?: string;
  verifiedOnly?: boolean;
}

/**
 * Build a clean institutional Markdown bibliography / provenance ledger from a list
 * of RichSource items and optional RAG retrieval metadata.
 * Pure & deterministic: returns "" when sources is empty.
 */
export function buildCitationsBundleMarkdown(
  sources: RichSource[],
  ragMetadata?: RagMetadataInput,
  options?: CitationsBundleOptions,
): string {
  if (sources.length === 0) return "";

  const filterParts: string[] = [];
  const trimmedFilterLabel = options?.filterLabel?.trim() ?? "";
  if (trimmedFilterLabel && trimmedFilterLabel.toLowerCase() !== "all") {
    filterParts.push(trimmedFilterLabel);
  }
  if (options?.verifiedOnly) {
    filterParts.push("Verified Only");
  }
  const headingSuffix =
    filterParts.length > 0 ? ` (${filterParts.join(" · ")})` : "";

  const metrics = computeProvenanceMetrics(sources, ragMetadata);
  const lines: string[] = [
    `# Grounded Citation Provenance Ledger${headingSuffix}`,
    "",
    `**Verification:** ${metrics.verifiedCount}/${sources.length} verified · **PageIndex:** ${metrics.pageIndexCount} · **Hybrid RRF:** ${metrics.hybridRrfCount} · **Episodic Memory:** ${metrics.episodicMemoryCount}`,
    "",
  ];

  sources.forEach((src, idx) => {
    const sourceType = classifySourceType(src);
    const retrievalMethod = normalizeRetrievalMethod(src, sourceType);
    const verificationBadge = src.verified === false ? "Unverified" : "Grounded";
    const domain = sanitizeCitationDomain(src.domain);
    const published = (src.published ?? "").trim();
    const title = (src.title ?? "").trim() || domain || "Untitled source";
    const breadcrumbs = parseSectionBreadcrumb(src.section_path);
    const hasPage =
      typeof src.page_number === "number" && Number.isFinite(src.page_number);
    const quote = (src.quote ?? src.summary ?? "")
      .replace(/\r?\n+/g, " ")
      .trim();
    const validUrl = isSafeHttpCitationUrl(src.url) ? src.url.trim() : "";

    const metaSegments = [`[${sourceType}]`, retrievalMethod, verificationBadge];
    const originSegments = [domain, published].filter(Boolean);
    if (originSegments.length > 0) {
      metaSegments.push(originSegments.join(" · "));
    }

    lines.push(`${idx + 1}. **${title}** — ${metaSegments.join(" · ")}`);

    if (breadcrumbs.length > 0 || hasPage) {
      const locationParts: string[] = [];
      if (breadcrumbs.length > 0) {
        locationParts.push(breadcrumbs.join(" > "));
      }
      if (hasPage) {
        locationParts.push(`p. ${src.page_number}`);
      }
      lines.push(`   - **Section:** ${locationParts.join(" · ")}`);
    }

    if (quote) {
      lines.push(`   > "${quote}"`);
    }

    if (validUrl) {
      lines.push(`   - **URL:** ${validUrl}`);
    }

    if (idx < sources.length - 1) {
      lines.push("");
    }
  });

  return lines.join("\n");
}

function hasPageIndexReference(src: RichSource): boolean {
  const hasPage =
    typeof src.page_number === "number" && Number.isFinite(src.page_number);
  const hasSection =
    typeof src.section_path === "string" && src.section_path.trim().length > 0;
  return hasPage || hasSection;
}

function cleanSingleLine(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(/\s+/g, " ").trim();
}

const MAX_ASK_CHAT_QUOTE_CHARS = 180;

/**
 * Returns `true` strictly when the source carries a non-empty verbatim quote or
 * summary excerpt, matching the drawer's exact displayed quote/snippet semantics.
 */
export function hasSourceQuote(src: RichSource): boolean {
  const raw = src.quote ?? src.summary ?? "";
  return typeof raw === "string" && raw.trim().length > 0;
}

function truncateExcerpt(text: string, maxChars: number): string {
  const clean = cleanSingleLine(text);
  if (clean.length <= maxChars) return clean;
  const rawSlice = clean.slice(0, maxChars - 1);
  const lastSpace = rawSlice.lastIndexOf(" ");
  const trimmed =
    lastSpace >= Math.floor(maxChars * 0.6)
      ? rawSlice.slice(0, lastSpace).trimEnd()
      : rawSlice.trimEnd();
  return `${trimmed}…`;
}

/**
 * Formats a crisp, single-line, strictly privacy-safe FloatingEvidenceChat prompt
 * citing the active source's title, optional ticker, section/page provenance,
 * domain/date, and a <=180-char verbatim excerpt when available.
 */
export function buildCitationAskChatPrompt(
  src: RichSource,
  ticker?: string | null,
): string {
  const normalizedTicker = cleanSingleLine(ticker).toUpperCase();
  const domain = cleanSingleLine(src.domain);
  const published = cleanSingleLine(src.published);
  const title = cleanSingleLine(src.title) || domain || "Untitled source";
  const breadcrumbs = parseSectionBreadcrumb(src.section_path)
    .map((seg) => cleanSingleLine(seg))
    .filter(Boolean);
  const hasPage =
    typeof src.page_number === "number" && Number.isFinite(src.page_number);

  const metaParts: string[] = [];
  if (breadcrumbs.length > 0) {
    metaParts.push(breadcrumbs.join(" > "));
  }
  if (hasPage) {
    metaParts.push(`p. ${src.page_number}`);
  }
  if (domain && domain !== title) {
    metaParts.push(domain);
  }
  if (published) {
    metaParts.push(published);
  }
  const metaSuffix = metaParts.length > 0 ? ` (${metaParts.join(" · ")})` : "";

  const subjectPrefix = normalizedTicker ? `${normalizedTicker} ` : "";
  const thesisTarget = normalizedTicker ? `${normalizedTicker} thesis` : "thesis";

  const excerptPart = hasSourceQuote(src)
    ? ` — excerpt: "${truncateExcerpt(src.quote ?? src.summary ?? "", MAX_ASK_CHAT_QUOTE_CHARS)}" —`
    : "";

  return cleanSingleLine(
    `Verify this ${subjectPrefix}source: ${title}${metaSuffix}${excerptPart} and explain how this source supports or challenges the ${thesisTarget}.`,
  );
}

/**
 * Format a crisp single-citation Markdown excerpt suitable for 1-click pasting
 * into institutional memos, Slack, or notes.
 */
export function buildSingleCitationQuoteMarkdown(
  source: RichSource,
  index: number,
): string {
  const displayIndex =
    Number.isFinite(index) && index >= 0 ? Math.floor(index) + 1 : 1;
  const domain = cleanSingleLine(sanitizeCitationDomain(source.domain));
  const title = cleanSingleLine(source.title) || domain || "Untitled source";
  const breadcrumbs = parseSectionBreadcrumb(source.section_path);
  const hasPage =
    typeof source.page_number === "number" && Number.isFinite(source.page_number);
  const quote = cleanSingleLine(source.quote ?? source.summary);
  const validUrl = isSafeHttpCitationUrl(source.url) ? source.url.trim() : "";

  const locationParts: string[] = [];
  if (breadcrumbs.length > 0) {
    locationParts.push(breadcrumbs.join(" > "));
  }
  if (hasPage) {
    locationParts.push(`p. ${source.page_number}`);
  }

  const headerSuffix =
    locationParts.length > 0 ? ` — ${locationParts.join(" · ")}` : "";
  const lines: string[] = [`[${displayIndex}] **${title}**${headerSuffix}`];

  if (quote) {
    lines.push(`> "${quote}"`);
  }

  const originParts = [domain, validUrl].filter(Boolean);
  if (originParts.length > 0) {
    lines.push(`Source: ${originParts.join(" · ")}`);
  }

  return lines.join("\n");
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
      data-testid="provenance-summary-bar"
      className={cn(
        "flex min-w-0 max-w-full flex-wrap items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5",
        "border-[var(--al-outline)] bg-white dark:bg-[#161e2e]",
        className,
      )}
    >
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-5 gap-y-2">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="flex min-w-0 items-center gap-2">
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#0f172a]"
                style={{ color: stat.accent }}
              >
                <Icon className="size-3.5" aria-hidden />
              </span>
              <div className="min-w-0 leading-tight">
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
        data-testid="provenance-inspect-btn"
        onClick={onInspect}
        className={cn(
          "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold",
          "cursor-pointer transition-all duration-150 active:scale-[0.985]",
          "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
          "hover:bg-[#fdf2cc] dark:hover:bg-[#2e2410]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
        )}
      >
        <Database className="size-3.5 shrink-0" aria-hidden />
        <span>Inspect Evidence</span>
        <ChevronRight className="size-3.5 shrink-0" aria-hidden />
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
  ticker,
}: CitationDrawerProps) {
  const isClient = useIsClient();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [category, setCategory] = React.useState<ProvenanceCategory>("all");
  const [verifiedOnly, setVerifiedOnly] = React.useState(false);
  const [pageIndexOnly, setPageIndexOnly] = React.useState(false);
  const [hasQuoteOnly, setHasQuoteOnly] = React.useState(false);
  const [sortBy, setSortBy] = React.useState<CitationSortMode>("default");
  const [copiedQuoteKey, setCopiedQuoteKey] = React.useState<string | null>(null);
  const [copiedCardKey, setCopiedCardKey] = React.useState<string | null>(null);
  const [copiedAll, setCopiedAll] = React.useState(false);
  const copyTimerRef = React.useRef<number | null>(null);
  const copyCardTimerRef = React.useRef<number | null>(null);
  const copyAllTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (copyCardTimerRef.current != null) {
        window.clearTimeout(copyCardTimerRef.current);
      }
      if (copyAllTimerRef.current != null) {
        window.clearTimeout(copyAllTimerRef.current);
      }
    };
  }, []);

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
        const hasPageIndex = hasPageIndexReference(src);
        return {
          src,
          idx,
          key,
          sourceType,
          retrievalMethod,
          category: cat,
          hasPageIndex,
        };
      }),
    [sources],
  );

  const pageIndexCount = React.useMemo(
    () => enrichedSources.filter((item) => item.hasPageIndex).length,
    [enrichedSources],
  );

  const effectivePageIndexOnly = pageIndexOnly && pageIndexCount > 0;

  const quotedCount = React.useMemo(
    () => enrichedSources.filter((e) => hasSourceQuote(e.src)).length,
    [enrichedSources],
  );

  const hasMixedQuotedSources =
    quotedCount > 0 && quotedCount < enrichedSources.length;

  const effectiveHasQuoteOnly = hasMixedQuotedSources && hasQuoteOnly;

  const categoryCounts = React.useMemo(() => {
    const counts: Record<ProvenanceCategory, number> = {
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
      if (verifiedOnly && item.src.verified === false) return false;
      if (effectivePageIndexOnly && !item.hasPageIndex) return false;
      if (effectiveHasQuoteOnly && !hasSourceQuote(item.src)) return false;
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
  }, [
    enrichedSources,
    category,
    verifiedOnly,
    effectivePageIndexOnly,
    effectiveHasQuoteOnly,
    searchQuery,
  ]);

  const isFilterActive =
    category !== "all" ||
    searchQuery.trim().length > 0 ||
    verifiedOnly ||
    effectivePageIndexOnly ||
    effectiveHasQuoteOnly;

  const sortedAllSources = React.useMemo(
    () => sortCitationEntries(enrichedSources, sortBy),
    [enrichedSources, sortBy],
  );

  const sortedSources = React.useMemo(
    () => sortCitationEntries(filteredSources, sortBy),
    [filteredSources, sortBy],
  );

  const stepList = React.useMemo(() => {
    if (
      isFilterActive &&
      activeEntry &&
      sortedSources.length > 1 &&
      sortedSources.some((item) => item.key === activeEntry.key)
    ) {
      return sortedSources;
    }
    return sortedAllSources;
  }, [isFilterActive, activeEntry, sortedSources, sortedAllSources]);

  const stepIdx = React.useMemo(() => {
    if (!activeEntry || stepList.length === 0) return 0;
    const idx = stepList.findIndex((item) => item.key === activeEntry.key);
    return idx >= 0 ? idx : 0;
  }, [activeEntry, stepList]);

  const stepSource = React.useCallback(
    (delta: -1 | 1) => {
      if (stepList.length <= 1) return;
      const nextIdx = (stepIdx + delta + stepList.length) % stepList.length;
      const nextEntry = stepList[nextIdx];
      if (nextEntry) {
        setUserSelection({ scope: propScope, key: nextEntry.key });
      }
    },
    [stepList, stepIdx, propScope],
  );

  // Keyboard ArrowLeft / ArrowRight navigation while drawer is open (skip editable inputs).
  React.useEffect(() => {
    if (!open || stepList.length <= 1) return;

    function onArrowKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepSource(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepSource(1);
      }
    }

    document.addEventListener("keydown", onArrowKeyDown);
    return () => {
      document.removeEventListener("keydown", onArrowKeyDown);
    };
  }, [open, stepList.length, stepSource]);

  if (!open || !isClient) return null;

  const activeTypeMeta = activeEntry ? sourceTypeMeta(activeEntry.sourceType) : null;
  const ActiveTypeIcon = activeTypeMeta?.icon ?? FileText;
  const activeBreadcrumbs = activeEntry
    ? parseSectionBreadcrumb(activeEntry.src.section_path)
    : [];
  const activeQuote = activeEntry
    ? (activeEntry.src.quote ?? activeEntry.src.summary ?? "").trim()
    : "";
  const activeEntryKey = activeEntry?.key ?? null;
  const showActiveLabel = Boolean(activeLabel && activeEntry && activeEntry.key === initialKey);
  const isQuoteCopied = Boolean(activeEntryKey && copiedQuoteKey === activeEntryKey);

  async function handleCopyQuote() {
    if (!activeQuote || !activeEntryKey) return;
    let copiedOk = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activeQuote);
        copiedOk = true;
      }
    } catch {
      copiedOk = false;
    }
    if (!copiedOk && typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = activeQuote;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        copiedOk =
          typeof document.execCommand === "function"
            ? document.execCommand("copy")
            : false;
        document.body.removeChild(textarea);
      } catch {
        copiedOk = false;
      }
    }
    if (copiedOk) {
      setCopiedQuoteKey(activeEntryKey);
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedQuoteKey((current) =>
          current === activeEntryKey ? null : current,
        );
        copyTimerRef.current = null;
      }, 1800);
    }
  }

  async function handleCopyCardQuote(
    entry: (typeof enrichedSources)[number],
    e: React.MouseEvent<HTMLButtonElement>,
  ) {
    e.stopPropagation();
    const markdown = buildSingleCitationQuoteMarkdown(entry.src, entry.idx);
    if (!markdown) return;

    const copiedOk = await copyTextToClipboard(markdown);
    if (copiedOk) {
      playDeskSound("complete");
      setCopiedCardKey(entry.key);
      if (copyCardTimerRef.current != null) {
        window.clearTimeout(copyCardTimerRef.current);
      }
      copyCardTimerRef.current = window.setTimeout(() => {
        setCopiedCardKey((current) =>
          current === entry.key ? null : current,
        );
        copyCardTimerRef.current = null;
      }, 2000);
    }
  }

  async function handleCopyAllCitations() {
    if (sortedSources.length === 0) return;
    const activeCategoryLabel =
      category !== "all"
        ? CATEGORY_TABS.find((t) => t.id === category)?.label
        : undefined;
    const trimmedSearch = searchQuery.trim();
    const filterLabelParts = [
      activeCategoryLabel,
      effectivePageIndexOnly ? "PageIndex" : undefined,
      effectiveHasQuoteOnly ? "With Quote" : undefined,
      trimmedSearch ? `Search: "${trimmedSearch}"` : undefined,
    ].filter((part): part is string => Boolean(part));
    const filterLabel =
      filterLabelParts.length > 0 ? filterLabelParts.join(" · ") : undefined;

    const markdown = buildCitationsBundleMarkdown(
      sortedSources.map((entry) => entry.src),
      isFilterActive ? undefined : ragMetadata,
      {
        filterLabel,
        verifiedOnly,
      },
    );
    if (!markdown) return;

    const copiedOk = await copyTextToClipboard(markdown);
    if (copiedOk) {
      playDeskSound("tick");
      setCopiedAll(true);
      if (copyAllTimerRef.current != null) {
        window.clearTimeout(copyAllTimerRef.current);
      }
      copyAllTimerRef.current = window.setTimeout(() => {
        setCopiedAll(false);
        copyAllTimerRef.current = null;
      }, 1800);
    }
  }

  function readTickerFromLocation(): string {
    if (typeof window === "undefined") return "";
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get("ticker") ?? "").trim().toUpperCase();
    } catch {
      return "";
    }
  }

  function handleAskChatOnSource() {
    if (!activeEntry) return;
    const normalizedTicker =
      (ticker ?? "").trim().toUpperCase() || readTickerFromLocation();
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: normalizedTicker,
      prompt: buildCitationAskChatPrompt(activeEntry.src, normalizedTicker),
    };
    openEvidenceChat(detail);
    playDeskSound("tick");
    onClose();
  }

  return createPortal(
    <div
      data-testid="citation-drawer-backdrop"
      className="al-print-hide print:hidden fixed inset-0 z-50 flex justify-end bg-black/45 dark:bg-black/65"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Evidence & Source Provenance"
        className={cn(
          "flex h-full w-full min-w-0 max-w-lg flex-col overflow-x-hidden border-l",
          "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] dark:bg-[#161e2e]",
          "shadow-[var(--al-shadow-premium)]",
        )}
      >
        {/* Header */}
        <div className="min-w-0 max-w-full border-b border-[var(--al-outline)] px-5 pb-4 pt-4">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="al-eyebrow">Grounded Audit Trail</span>
                <Pill
                  variant="green"
                  data-testid="citation-verified-header-pill"
                  className="normal-case border border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-[#0d241b] dark:text-emerald-300"
                >
                  <ShieldCheck className="size-3" aria-hidden />
                  <span className="tabular-nums">{metrics.verifiedCount}</span> Verified
                </Pill>
              </div>
              <h2 className="mt-1 font-heading text-lg font-extrabold tracking-tight text-[var(--al-on-surface)]">
                Evidence &amp; Source Provenance
              </h2>
              <p
                data-testid="citation-drawer-subtitle"
                className="mt-0.5 text-xs text-[var(--al-on-surface-muted)]"
              >
                Inspect filings, quotes, and retrieval trails.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close provenance drawer"
              className={cn(
                "inline-flex size-8 shrink-0 items-center justify-center rounded-xl border",
                "cursor-pointer border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]",
                "transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              )}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          {/* RAG architecture strip */}
          <div className="mt-3 grid min-w-0 max-w-full grid-cols-3 gap-2">
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-2.5 py-2 dark:bg-[#0f172a]">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                <Layers className="size-3 shrink-0 text-[var(--al-sector-ai)]" aria-hidden />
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

            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-2.5 py-2 dark:bg-[#0f172a]">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                <BookOpen className="size-3 shrink-0 text-[var(--al-gold)]" aria-hidden />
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

            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-2.5 py-2 dark:bg-[#0f172a]">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                <Brain className="size-3 shrink-0 text-[var(--al-sector-space)]" aria-hidden />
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
        <div className="min-w-0 max-w-full flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Active Highlighted Source Card */}
          {activeEntry && (
            <section
              aria-label="Inspected source"
              data-testid="citation-inspected-card"
              className="min-w-0 max-w-full rounded-2xl border border-[var(--al-gold)] bg-[#fef9eb] p-4 shadow-sm dark:bg-[#241d0c]"
            >
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {showActiveLabel && (
                    <Pill
                      variant="gold"
                      className="font-mono normal-case border border-[var(--al-gold)] bg-white text-[#7c5a00] dark:bg-[#161e2e] dark:text-[#f5d57a]"
                    >
                      {activeLabel}
                    </Pill>
                  )}
                  <Pill
                    variant={activeTypeMeta?.variant ?? "gray"}
                    className={activeTypeMeta?.badgeClassName ?? "normal-case"}
                  >
                    <ActiveTypeIcon className="size-3" aria-hidden />
                    {activeEntry.sourceType}
                  </Pill>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]">
                    <Sparkles className="size-3 text-[var(--al-gold)]" aria-hidden />
                    {activeEntry.retrievalMethod}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeEntry.src.verified !== false ? (
                    <span
                      data-testid="citation-inspected-status"
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-600 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-500 dark:bg-[#0d241b] dark:text-emerald-300"
                    >
                      <CheckCircle2 className="size-3 shrink-0" aria-hidden />
                      Grounded
                    </span>
                  ) : (
                    <span
                      data-testid="citation-inspected-status"
                      className="inline-flex items-center gap-1 rounded-full border border-rose-600 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-500 dark:bg-[#2a1219] dark:text-rose-300"
                    >
                      Unverified
                    </span>
                  )}

                  {enrichedSources.length > 1 && (
                    <div
                      className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--al-outline)] bg-white p-0.5 dark:bg-[#161e2e]"
                      role="group"
                      aria-label="Step through sources"
                    >
                      <button
                        type="button"
                        onClick={() => stepSource(-1)}
                        aria-label="Previous source"
                        title="Previous source (←)"
                        className={cn(
                          "inline-flex size-6 items-center justify-center rounded-md",
                          "cursor-pointer text-[var(--al-on-surface-muted)] transition-all duration-150",
                          "hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:hover:bg-[#1e293b]",
                          "active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        )}
                      >
                        <ChevronLeft className="size-3.5" aria-hidden />
                      </button>
                      <span
                        className="tabular-nums px-1.5 font-mono text-[11px] font-semibold text-[var(--al-on-surface)]"
                        aria-label={`Source ${stepIdx + 1} of ${stepList.length}`}
                      >
                        {stepIdx + 1} / {stepList.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => stepSource(1)}
                        aria-label="Next source"
                        title="Next source (→)"
                        className={cn(
                          "inline-flex size-6 items-center justify-center rounded-md",
                          "cursor-pointer text-[var(--al-on-surface-muted)] transition-all duration-150",
                          "hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:hover:bg-[#1e293b]",
                          "active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        )}
                      >
                        <ChevronRight className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <h3 className="mt-3 break-words font-heading text-base font-extrabold leading-snug text-[var(--al-on-surface)]">
                {activeEntry.src.title || activeEntry.src.domain || "Untitled source"}
              </h3>

              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--al-on-surface-muted)]">
                {activeEntry.src.domain && (
                  <span className="break-all font-mono text-[11px] font-semibold text-[var(--al-on-surface)]">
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
                <div className="mt-3 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-white px-3 py-2 text-xs dark:bg-[#161e2e]">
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
                              "break-words",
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
                    <span className="tabular-nums shrink-0 rounded-md border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]">
                      p. {activeEntry.src.page_number}
                    </span>
                  )}
                </div>
              )}

              {/* Verbatim quote block */}
              {activeQuote && (
                <div
                  className="mt-3 min-w-0 max-w-full rounded-r-xl border border-[var(--al-outline)] border-l-[3px] bg-white px-3.5 py-2.5 dark:bg-[#161e2e]"
                  style={{ borderLeftColor: "var(--al-gold)" }}
                >
                  <blockquote className="break-words text-xs leading-relaxed text-[var(--al-on-surface)]">
                    &ldquo;{activeQuote}&rdquo;
                  </blockquote>
                  <div className="mt-2 flex items-center justify-end">
                    <button
                      type="button"
                      data-testid="citation-inspected-copy-quote-btn"
                      onClick={handleCopyQuote}
                      aria-label={isQuoteCopied ? "Quote copied" : "Copy quote"}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold",
                        "cursor-pointer transition-all duration-150 active:scale-[0.98]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        isQuoteCopied
                          ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-[#0d241b] dark:text-emerald-300"
                          : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                      )}
                    >
                      {isQuoteCopied ? (
                        <>
                          <Check className="size-3" aria-hidden />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" aria-hidden />
                          <span>Copy quote</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Action footer: Ask Chat on Source + optional external link */}
              <div className="mt-3.5 flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  data-testid="citation-ask-chat-btn"
                  onClick={handleAskChatOnSource}
                  className={cn(
                    "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold",
                    "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                    "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                    "hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00]",
                    "dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  )}
                >
                  <MessageSquareText className="size-3.5 shrink-0 text-[var(--al-gold)]" aria-hidden="true" />
                  <span>Ask Chat on Source</span>
                </button>

                {isSafeHttpCitationUrl(activeEntry.src.url) && (
                  <a
                    href={activeEntry.src.url.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold",
                      "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                      "border-[var(--al-gold)] bg-white text-[#7c5a00] dark:bg-[#161e2e] dark:text-[#f5d57a]",
                      "hover:border-[var(--al-gold)] hover:bg-[#fef9eb] dark:hover:bg-[#241d0c]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    )}
                  >
                    <span>Open original source</span>
                    <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                  </a>
                )}
              </div>
            </section>
          )}

          {/* Filter & Search controls */}
          <div className="min-w-0 max-w-full space-y-2.5">
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
              <span className="al-eyebrow">
                All Sources ({filteredSources.length}/{sources.length})
              </span>

              <button
                type="button"
                data-testid="citation-copy-all-btn"
                onClick={handleCopyAllCitations}
                disabled={filteredSources.length === 0}
                aria-label={
                  copiedAll
                    ? "Copied all citations"
                    : `Copy all ${filteredSources.length} visible citations as Markdown`
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold",
                  "transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  filteredSources.length === 0
                    ? "cursor-not-allowed border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] opacity-50 dark:bg-[#0f172a]"
                    : copiedAll
                      ? "cursor-pointer border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-[#0d241b] dark:text-emerald-300 active:scale-[0.98]"
                      : "cursor-pointer border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#0f172a] active:scale-[0.98]",
                )}
              >
                {copiedAll ? (
                  <>
                    <Check className="size-3" aria-hidden />
                    <span>Copied all</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" aria-hidden />
                    <span>Copy All (.md)</span>
                  </>
                )}
              </button>
            </div>

            <div className="relative min-w-0 max-w-full">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                aria-hidden
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title, domain, section, or quote…"
                aria-label="Filter sources"
                className={cn(
                  "w-full rounded-xl border py-2 pl-9 pr-8 text-xs",
                  "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                  "placeholder:text-[var(--al-on-surface-muted)] transition-colors duration-150",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]",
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
                    "hover:bg-slate-200 hover:text-[var(--al-on-surface)] dark:hover:bg-[#1e293b]",
                    "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  )}
                >
                  <X className="size-3" aria-hidden />
                </button>
              )}
            </div>

            {/* Category filter pills + Verified only & PageIndex toggles */}
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              <div className="flex min-w-0 max-w-full flex-wrap gap-1.5" role="tablist" aria-label="Filter by source type">
                {CATEGORY_TABS.map((tab) => {
                  const active = category === tab.id;
                  const count = categoryCounts[tab.id];
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-active={active ? "true" : "false"}
                      onClick={() => setCategory(tab.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                        "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        active
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                      )}
                    >
                      <span>{tab.label}</span>
                      <span className="tabular-nums opacity-75">{count}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="citation-verified-only-btn"
                aria-pressed={verifiedOnly}
                data-active={verifiedOnly ? "true" : "false"}
                onClick={() => {
                  setVerifiedOnly((prev) => !prev);
                  playDeskSound("tick");
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                  "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  verifiedOnly
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                )}
              >
                <ShieldCheck className="size-3 shrink-0" aria-hidden />
                <span>Verified only</span>
                <span className="tabular-nums opacity-75">{metrics.verifiedCount}</span>
              </button>

              {pageIndexCount > 0 && (
                <button
                  type="button"
                  data-testid="citation-filter-pageindex"
                  aria-pressed={effectivePageIndexOnly}
                  data-active={effectivePageIndexOnly ? "true" : "false"}
                  onClick={() => {
                    setPageIndexOnly(!effectivePageIndexOnly);
                    playDeskSound("tick");
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                    "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    effectivePageIndexOnly
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                  )}
                >
                  <BookOpen className="size-3 shrink-0" aria-hidden="true" />
                  <span>PageIndex ({pageIndexCount})</span>
                </button>
              )}

              {hasMixedQuotedSources && (
                <button
                  type="button"
                  data-testid="citation-has-quote-btn"
                  aria-pressed={effectiveHasQuoteOnly}
                  data-active={effectiveHasQuoteOnly ? "true" : "false"}
                  onClick={() => {
                    setHasQuoteOnly(!effectiveHasQuoteOnly);
                    playDeskSound("tick");
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                    "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    effectiveHasQuoteOnly
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                  )}
                >
                  <Quote className="size-3 shrink-0" aria-hidden="true" />
                  <span>With Quote ({quotedCount})</span>
                </button>
              )}
            </div>

            {(filteredSources.length >= 2 || sortBy !== "default") && (
              <div
                data-testid="citation-sort-group"
                role="group"
                aria-label="Sort sources"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  Sort:
                </span>
                {SORT_OPTIONS.map((option) => {
                  const active = sortBy === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      data-testid={`citation-sort-${option.id}`}
                      aria-pressed={active}
                      data-active={active ? "true" : "false"}
                      onClick={() => {
                        if (sortBy === option.id) return;
                        setSortBy(option.id);
                        playDeskSound("tick");
                      }}
                      className={cn(
                        "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                        "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        active
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Source list */}
          {sortedSources.length === 0 ? (
            <div
              data-testid="citation-empty-state"
              className="min-w-0 max-w-full rounded-2xl border border-dashed border-[var(--al-outline)] bg-slate-50 px-4 py-8 text-center dark:bg-[#0f172a]"
            >
              <p className="text-sm font-semibold text-[var(--al-on-surface)]">
                No matching sources
              </p>
              <p
                data-testid="citation-empty-helper"
                className="mt-1 text-xs text-[var(--al-on-surface-muted)]"
              >
                {sources.length === 0
                  ? "No citations attached to this analysis."
                  : "Adjust search or active filters to show sources."}
              </p>
              {(searchQuery ||
                category !== "all" ||
                verifiedOnly ||
                effectivePageIndexOnly ||
                effectiveHasQuoteOnly ||
                sortBy !== "default") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCategory("all");
                    setVerifiedOnly(false);
                    setPageIndexOnly(false);
                    setHasQuoteOnly(false);
                    setSortBy("default");
                  }}
                  className={cn(
                    "mt-3 inline-flex items-center rounded-lg border px-3 py-1.5 text-xs font-semibold",
                    "cursor-pointer border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                    "transition-all duration-150 hover:border-[var(--al-gold)] active:scale-[0.985]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  )}
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <div className="min-w-0 max-w-full space-y-2">
              {sortedSources.map((entry) => {
                const isSelected = activeEntry?.key === entry.key;
                const isCardCopied = copiedCardKey === entry.key;
                const meta = sourceTypeMeta(entry.sourceType);
                const TypeIcon = meta.icon;
                const snippet = (entry.src.quote ?? entry.src.summary ?? "").trim();

                return (
                  <div
                    key={entry.key}
                    data-testid="citation-source-row"
                    data-source-idx={entry.idx}
                    className={cn(
                      "group min-w-0 max-w-full rounded-xl border p-3 transition-all duration-150",
                      isSelected
                        ? "border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]"
                        : "border-[var(--al-outline)] bg-slate-50 hover:border-[var(--al-gold)] hover:bg-white dark:bg-[#0f172a] dark:hover:bg-[#1e293b]",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setUserSelection({ scope: propScope, key: entry.key })}
                      aria-pressed={isSelected}
                      className={cn(
                        "block w-full min-w-0 cursor-pointer rounded-lg text-left",
                        "transition-transform duration-150 active:scale-[0.99]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      )}
                    >
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="tabular-nums inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-[var(--al-outline)] bg-white font-mono text-[10px] font-bold text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]">
                            {entry.idx + 1}
                          </span>
                          <Pill variant={meta.variant} className={meta.badgeClassName}>
                            <TypeIcon className="size-3" aria-hidden />
                            {entry.sourceType}
                          </Pill>
                          <span className="truncate text-[10px] font-semibold text-[var(--al-on-surface-muted)]">
                            {entry.retrievalMethod}
                          </span>
                        </div>

                        {entry.src.page_number != null && (
                          <span className="tabular-nums shrink-0 font-mono text-[10px] font-bold text-[#7c5a00] dark:text-[#f5d57a]">
                            p. {entry.src.page_number}
                          </span>
                        )}
                      </div>

                      <p className="mt-2 line-clamp-2 break-words text-xs font-semibold leading-snug text-[var(--al-on-surface)] transition-colors duration-150 group-hover:text-[var(--al-gold)]">
                        {entry.src.title || entry.src.domain || "Untitled source"}
                      </p>

                      {entry.src.section_path && (
                        <p className="mt-1 truncate text-[11px] text-[var(--al-on-surface-muted)]">
                          {entry.src.section_path}
                        </p>
                      )}

                      {snippet && (
                        <p className="mt-1.5 line-clamp-2 break-words text-[11px] leading-relaxed text-[var(--al-on-surface-muted)]">
                          {snippet}
                        </p>
                      )}
                    </button>

                    <div className="mt-2 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-2 text-[10px] text-[var(--al-on-surface-muted)]">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        {entry.src.domain && (
                          <span className="truncate font-mono">{entry.src.domain}</span>
                        )}
                        {entry.src.published && (
                          <span className="shrink-0">{entry.src.published}</span>
                        )}
                      </div>

                      <button
                        type="button"
                        data-testid={`citation-copy-quote-${entry.idx}`}
                        data-copied={isCardCopied ? "true" : "false"}
                        onClick={(e) => void handleCopyCardQuote(entry, e)}
                        aria-label={
                          isCardCopied
                            ? `Copied quote for source ${entry.idx + 1}`
                            : `Copy quote for source ${entry.idx + 1}`
                        }
                        className={cn(
                          "al-print-hide print:hidden inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-semibold",
                          "cursor-pointer transition-all duration-150 active:scale-[0.98]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                          isCardCopied
                            ? "border-emerald-600 bg-[var(--al-green-bg)] text-[var(--al-green-fg)] dark:border-emerald-500 dark:bg-[#0d241b] dark:text-emerald-300"
                            : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                        )}
                      >
                        {isCardCopied ? (
                          <>
                            <Check className="size-3 shrink-0" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3 shrink-0" aria-hidden="true" />
                            <span>Copy Quote</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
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
