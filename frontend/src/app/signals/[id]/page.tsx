"use client";

import Link from "next/link";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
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
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  Gauge,
  Newspaper,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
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
import type { HorizonMap, Prediction, Signal, SignalCard } from "@/types/api";
import { HorizonBadges, HorizonCard, hasHorizonCall } from "@/components/HorizonCalls";
import {
  ConvictionPips,
  PriceLevelRuler,
  SignalCompassGauge,
} from "@/components/IntuitionSignals";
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

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "amber",
};

const SIGNAL_ACCENT_COLOR: Record<Signal, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-amber-bold)",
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

type SnapshotRow = Record<string, unknown>;
type SignalCardWithSnapshotAliases = SignalCard & {
  prices_snapshot?: SnapshotRow[];
  technicals_snapshot?: SnapshotRow[];
};

interface ExtractedPriceLevels {
  currency: "USD" | "HKD";
  spotPrice: number | null;
  sma20: number | null;
  sma50: number | null;
  supportPrice: number | null;
  resistancePrice: number | null;
  invalidationPrice: number | null;
  week52Low: number | null;
  week52High: number | null;
}

const SPOT_PRICE_RE =
  /(?:spot|current)\s+price\s*[:=]?\s*(?:(?:at|of|is|near)\s+)?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])/i;

const SMA20_AFTER_RE =
  /(?:20[-\s]?(?:day\s+|d\s+)?(?:SMA|MA|moving\s+average)|SMA\s*-?20)\s*(?:\(|[:=]\s*|(?:at|of|is|near)\s+)?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])/i;

const SMA20_BEFORE_RE =
  /(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\s+(?:20[-\s]?(?:day\s+|d\s+)?(?:SMA|MA|moving\s+average)|SMA\s*-?20)\b/i;

const SMA50_AFTER_RE =
  /(?:50-?(?:day\s+)?SMA|SMA\s*-?50)\s*(?:\(|[:=]\s*|(?:at|of|is|near)\s+)?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])/i;

const SMA50_BEFORE_RE =
  /(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\s+(?:50-?(?:day\s+)?SMA|SMA\s*-?50)\b/i;

const SINGLE_PRICE_SCAN_RE =
  /(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])/gi;

const INVALIDATION_BELOW_RE =
  /(?:\bbelow|\bunder|\bbreak(?:s|ing)?\s+below|\bdrop(?:s|ping)?\s+below|\bclose(?:s|d)?\s+below|\bloss\s+of|\blos(?:e|es|ing)\s+support\s+(?:at|near))\s+(?:(?!above\b|over\b)[\w-]+\s+){0,3}\(?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\)?/i;

const INVALIDATION_ABOVE_RE =
  /(?:\babove|\bover|\bbreakout\s+above|\breclaim(?:s|ing)?(?:\s+of)?|\bmove(?:s|ing)?\s+above|\bclose(?:s|d)?\s+above|\brall(?:y|ies|ying)\s+above|\bsurge(?:s|ing)?\s+above)\s+(?:(?!below\b|under\b)[\w-]+\s+){0,3}\(?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\)?/i;

const SUPPORT_TEXT_RE =
  /(?:(?:\bsupport\s+(?:at|near|around|level(?:\s+of)?)\s+|\bbreakdown\s+below\s+|\bbreak(?:s|ing)?\s+below\s+|\bclose(?:s|d)?\s+below\s+|\bloss\s+of\s+|\bbelow\s+|\bunder\s+)(?:(?!above\b|over\b)[\w-]+\s+){0,3}\(?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\)?|(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\s+support\b)/gi;

const RESISTANCE_TEXT_RE =
  /(?:(?:\bresistance\s+(?:at|near|around|level(?:\s+of)?)\s+|\bbreakout\s+above\s+|\breclaim(?:s|ing)?(?:\s+of)?\s+|\bclose(?:s|d)?\s+above\s+|\bmove(?:s|ing)?\s+above\s+|\brall(?:y|ies|ying)\s+above\s+|\bsurge(?:s|ing)?\s+above\s+|\babove\s+|\bover\s+)(?:(?!below\b|under\b)[\w-]+\s+){0,3}\(?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\)?|(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\s+resistance\b)/gi;

const SMA_PHRASE_RE =
  /(?:20|50|200)[-\s]?(?:day|d)?\s*(?:SMA|MA|moving\s+average)|SMA\s*-?(?:20|50|200)\b/i;

function parsePositiveNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replaceAll(",", "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function findMatchingSnapshotRow(rows: SnapshotRow[], targetTicker: string): SnapshotRow | null {
  for (const row of rows) {
    const rowTicker = (asText(row.ticker) || asText(row.symbol)).toUpperCase();
    if (rowTicker && rowTicker === targetTicker) {
      return row;
    }
  }
  if (rows.length === 1) {
    const row = rows[0];
    if (!asText(row.ticker) && !asText(row.symbol)) {
      return row;
    }
  }
  return null;
}

function stripInlineCitations(rawText: string | null | undefined): string {
  return asText(rawText)
    .replace(/\[SOURCE:\s*[^\]]+\]/gi, "")
    .replace(/\[\d+\]/g, "")
    .trim();
}

function parseSma20FromText(text: string): number | null {
  if (!text) return null;
  const afterMatch = text.match(SMA20_AFTER_RE);
  if (afterMatch) {
    const n = parsePositiveNumber(afterMatch[1]);
    if (n != null) return n;
  }
  const beforeMatch = text.match(SMA20_BEFORE_RE);
  if (beforeMatch) {
    const n = parsePositiveNumber(beforeMatch[1]);
    if (n != null) return n;
  }
  return null;
}

function parseSma50FromText(text: string): number | null {
  if (!text) return null;
  const afterMatch = text.match(SMA50_AFTER_RE);
  if (afterMatch) {
    const n = parsePositiveNumber(afterMatch[1]);
    if (n != null) return n;
  }
  const beforeMatch = text.match(SMA50_BEFORE_RE);
  if (beforeMatch) {
    const n = parsePositiveNumber(beforeMatch[1]);
    if (n != null) return n;
  }
  return null;
}

function extractSupportFromText(
  rawText: string | null | undefined,
  spotPrice: number,
): number | null {
  const text = stripInlineCitations(rawText);
  if (!text) return null;

  for (const match of text.matchAll(SUPPORT_TEXT_RE)) {
    if (SMA_PHRASE_RE.test(match[0])) continue;
    const candidate = parsePositiveNumber(match[1] ?? match[2]);
    if (
      candidate != null &&
      candidate < spotPrice &&
      Math.abs(candidate - spotPrice) / spotPrice <= 0.35
    ) {
      return candidate;
    }
  }
  return null;
}

function extractResistanceFromText(
  rawText: string | null | undefined,
  spotPrice: number,
): number | null {
  const text = stripInlineCitations(rawText);
  if (!text) return null;

  for (const match of text.matchAll(RESISTANCE_TEXT_RE)) {
    if (SMA_PHRASE_RE.test(match[0])) continue;
    const candidate = parsePositiveNumber(match[1] ?? match[2]);
    if (
      candidate != null &&
      candidate > spotPrice &&
      Math.abs(candidate - spotPrice) / spotPrice <= 0.35
    ) {
      return candidate;
    }
  }
  return null;
}

function extractInvalidationFromText(
  rawText: string | null | undefined,
  signal: Signal,
  spotPrice: number,
): number | null {
  const text = stripInlineCitations(rawText);
  if (!text) return null;

  // Only plot when an explicit single price trigger is named (avoid dual-sided ranges).
  const distinctPrices = new Set<number>();
  for (const match of text.matchAll(SINGLE_PRICE_SCAN_RE)) {
    const n = parsePositiveNumber(match[1]);
    if (n != null) distinctPrices.add(n);
  }
  if (distinctPrices.size !== 1) return null;

  const belowMatch = text.match(INVALIDATION_BELOW_RE);
  const aboveMatch = text.match(INVALIDATION_ABOVE_RE);
  if (belowMatch && aboveMatch) return null;

  const direction: "below" | "above" | null = belowMatch
    ? "below"
    : aboveMatch
      ? "above"
      : null;
  const candidate = parsePositiveNumber(belowMatch?.[1] ?? aboveMatch?.[1]);
  if (!direction || candidate == null) return null;

  // Reject unrelated figures further than ±35% from spot.
  if (Math.abs(candidate - spotPrice) / spotPrice > 0.35) return null;

  // Validate directionally against the card's stance.
  if (signal === "BULLISH") {
    return direction === "below" && candidate < spotPrice ? candidate : null;
  }
  if (signal === "BEARISH") {
    return direction === "above" && candidate > spotPrice ? candidate : null;
  }
  return (direction === "below" && candidate < spotPrice) ||
    (direction === "above" && candidate > spotPrice)
    ? candidate
    : null;
}

/**
 * Pure helper extracting real numeric price levels from a SignalCard's snapshots,
 * numerical claims, and explicit invalidation text without inventing numbers.
 */
function extractPriceLevels(card: SignalCard): ExtractedPriceLevels {
  const targetTicker = card.ticker.trim().toUpperCase();
  const extended = card as SignalCardWithSnapshotAliases;
  const priceRows = card.price_snapshot?.length
    ? card.price_snapshot
    : (extended.prices_snapshot ?? []);
  const technicalRows = card.technical_snapshot?.length
    ? card.technical_snapshot
    : (extended.technicals_snapshot ?? []);

  const priceRow = findMatchingSnapshotRow(priceRows, targetTicker);
  const techRow = findMatchingSnapshotRow(technicalRows, targetTicker);

  const rawCurrency = asText(priceRow?.currency).toUpperCase();
  const currency: "USD" | "HKD" =
    rawCurrency === "HKD" || targetTicker.endsWith(".HK") ? "HKD" : "USD";

  // Prioritize numerical claims explicitly mentioning this card's ticker.
  const orderedClaims = [...(card.numerical_claims ?? [])].sort((a, b) => {
    const aHas = a.claim.toUpperCase().includes(targetTicker) ? 1 : 0;
    const bHas = b.claim.toUpperCase().includes(targetTicker) ? 1 : 0;
    return bHas - aHas;
  });

  // 1. Spot price: price snapshot -> technical snapshot -> numerical claims.
  let spotPrice =
    parsePositiveNumber(priceRow?.price) ??
    parsePositiveNumber(priceRow?.current_price) ??
    parsePositiveNumber(techRow?.current_price) ??
    parsePositiveNumber(techRow?.price);

  if (spotPrice == null) {
    for (const item of orderedClaims) {
      const match = item.claim.match(SPOT_PRICE_RE);
      const parsed = match ? parsePositiveNumber(match[1]) : null;
      if (parsed != null) {
        spotPrice = parsed;
        break;
      }
    }
  }

  // 2. 20-day SMA: technical snapshot -> numerical claims -> risk / horizon / prose text.
  let sma20 =
    parsePositiveNumber(techRow?.sma_20) ??
    parsePositiveNumber(techRow?.sma20);
  if (sma20 == null) {
    const sma20Candidates = [
      ...orderedClaims.map((item) => item.claim),
      card.key_risk,
      card.horizons?.short?.invalidated_if,
      card.horizons?.short?.why,
      card.one_line,
      card.analysis_text,
    ];
    for (const rawText of sma20Candidates) {
      if (!rawText) continue;
      const parsed = parseSma20FromText(rawText);
      if (
        parsed != null &&
        (spotPrice == null || Math.abs(parsed - spotPrice) / spotPrice <= 0.5)
      ) {
        sma20 = parsed;
        break;
      }
    }
  }

  // 3. 50-day SMA: technical snapshot -> numerical claims -> key_risk.
  let sma50 = parsePositiveNumber(techRow?.sma_50);
  if (sma50 == null) {
    for (const item of orderedClaims) {
      const parsed = parseSma50FromText(item.claim);
      if (parsed != null) {
        sma50 = parsed;
        break;
      }
    }
  }
  if (sma50 == null && card.key_risk) {
    sma50 = parseSma50FromText(card.key_risk);
  }

  // 4. Directional invalidation trigger validated against spot (±35%).
  let invalidationPrice: number | null = null;
  if (spotPrice != null) {
    invalidationPrice =
      extractInvalidationFromText(card.key_risk, card.signal, spotPrice) ??
      extractInvalidationFromText(card.horizons?.short?.invalidated_if, card.signal, spotPrice);
  }

  // 5. Support & resistance: technical snapshot first, with regex fallback on
  // key_risk / short-horizon invalidation (capturing bearish upside triggers
  // like "above $1,260" and neutral range boundaries).
  let supportPrice = parsePositiveNumber(techRow?.support_level);
  let resistancePrice = parsePositiveNumber(techRow?.resistance_level);

  if (spotPrice != null) {
    if (supportPrice == null) {
      supportPrice =
        extractSupportFromText(card.key_risk, spotPrice) ??
        extractSupportFromText(card.horizons?.short?.invalidated_if, spotPrice);
    }
    if (resistancePrice == null) {
      resistancePrice =
        extractResistanceFromText(card.key_risk, spotPrice) ??
        extractResistanceFromText(card.horizons?.short?.invalidated_if, spotPrice);
    }
  }

  // 6. Optional 52-week range context from technical/price snapshots.
  const week52Low =
    parsePositiveNumber(techRow?.["52w_low"]) ??
    parsePositiveNumber(techRow?.week_52_low) ??
    parsePositiveNumber(priceRow?.week_52_low) ??
    parsePositiveNumber(priceRow?.["52w_low"]);
  const week52High =
    parsePositiveNumber(techRow?.["52w_high"]) ??
    parsePositiveNumber(techRow?.week_52_high) ??
    parsePositiveNumber(priceRow?.week_52_high) ??
    parsePositiveNumber(priceRow?.["52w_high"]);

  return {
    currency,
    spotPrice,
    sma20,
    sma50,
    supportPrice,
    resistancePrice,
    invalidationPrice,
    week52Low,
    week52High,
  };
}

function parseBreadcrumbSegments(sectionPath: string | null | undefined): string[] {
  if (!sectionPath) return [];
  return sectionPath
    .split(/\s*(?:>|›|\/|→)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function countActiveHorizons(horizons: HorizonMap | null | undefined): number {
  if (!horizons) return 0;
  let count = 0;
  if (horizons.short?.stance) count += 1;
  if (horizons.medium?.stance) count += 1;
  if (horizons.long?.stance) count += 1;
  return count;
}

/** Resolve a citation label to the exact matching RichSource entry for hover previews. */
function findRichSourceForCitation(
  citeLabel: string,
  richSources: RichSource[],
): { source: RichSource | null; verified: boolean } {
  if (!richSources.length) return { source: null, verified: false };
  const resolved = resolveCitationEntry(citeLabel, richSources);
  if (resolved.sourceId) {
    const exact = richSources.find((src) => src.id === resolved.sourceId);
    if (exact) return { source: exact, verified: resolved.verified };
    const idxMatch = resolved.sourceId.match(/^src-(\d+)$/);
    if (idxMatch) {
      const idx = Number(idxMatch[1]);
      if (idx >= 0 && idx < richSources.length) {
        return { source: richSources[idx], verified: resolved.verified };
      }
    }
  }
  if (resolved.url) {
    const byUrl = richSources.find((src) => src.url === resolved.url);
    if (byUrl) return { source: byUrl, verified: resolved.verified };
  }
  return { source: null, verified: resolved.verified };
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

function formatCitationsMarkdown(markdown: string): string {
  const linked = linkifyCitations(markdown, buildInteractiveCitationHref, {
    includeNumeric: true,
  });
  // Trim awkward whitespace between a citation pill link and trailing punctuation,
  // and preserve a single space between directly adjacent pills.
  return linked
    .replace(/(\]\(#cite:[^)]+\))\s+([.,;:!?])/g, "$1$2")
    .replace(/(\]\(#cite:[^)]+\))(\[↗)/g, "$1 $2");
}

function CitationPillWithPreview({
  citeLabel,
  richSources,
  onCitationClick,
  activeLens = "all",
  children,
}: {
  citeLabel: string;
  richSources: RichSource[];
  onCitationClick: (citeLabel: string) => void;
  activeLens?: ProvenanceCategory;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [align, setAlign] = useState<"left" | "right">("left");
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipId = useId();
  const matched = useMemo(
    () => findRichSourceForCitation(citeLabel, richSources),
    [citeLabel, richSources],
  );
  const src = matched.source;
  const sourceCategory = useMemo(
    () => (src ? getSourceCategory(src) : null),
    [src],
  );
  const isLensActive = activeLens !== "all";
  const matchesLens = isLensActive && sourceCategory === activeLens;
  const dimmedByLens = isLensActive && !matchesLens;
  const breadcrumbs = useMemo(() => parseBreadcrumbSegments(src?.section_path), [src?.section_path]);
  const excerpt = (src?.quote || src?.summary || "").trim();

  function openPopover() {
    const el = triggerRef.current;
    if (el && typeof window !== "undefined") {
      const rect = el.getBoundingClientRect();
      const popoverWidth = Math.min(320, window.innerWidth - 40);
      if (
        rect.left + popoverWidth > window.innerWidth - 16 &&
        rect.right - popoverWidth >= 16
      ) {
        setAlign("right");
      } else {
        setAlign("left");
      }
    }
    setOpen(true);
  }

  return (
    <span
      ref={triggerRef}
      className="relative inline-block align-baseline"
      onMouseEnter={openPopover}
      onMouseLeave={() => setOpen(false)}
      onFocus={openPopover}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        onClick={() => onCitationClick(citeLabel)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        data-lens-state={matchesLens ? "match" : dimmedByLens ? "dimmed" : "idle"}
        data-source-category={sourceCategory ?? "unknown"}
        className={`al-cite-pill mx-0 max-w-full font-sans tracking-normal transition-all duration-150 ${
          matchesLens
            ? "ring-2 ring-[var(--al-gold)]/70 shadow-sm -translate-y-[0.5px]"
            : dimmedByLens
              ? "opacity-40 hover:opacity-100 focus-visible:opacity-100"
              : ""
        }`}
        aria-describedby={open ? tooltipId : undefined}
        title={src ? undefined : `Inspect verified source: ${citeLabel}`}
      >
        {children}
      </button>

      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          className={`al-glass not-prose pointer-events-none absolute bottom-full z-50 mb-2 block w-72 max-w-[min(20rem,calc(100vw-2.5rem))] rounded-xl border p-3 text-left font-sans font-normal tracking-normal backdrop-blur-md sm:w-80 ${
            align === "right" ? "right-0" : "left-0"
          }`}
          style={{
            borderColor: "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
            background: "var(--al-surface-elevated)",
            boxShadow: "var(--al-shadow-hover)",
          }}
        >
          <span className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: matched.verified ? "var(--al-green-fg)" : "var(--al-gold)" }}
            >
              <ShieldCheck className="size-3 shrink-0" aria-hidden />
              <span>{src ? (matched.verified ? "Verified source" : "Matched source") : "Citation"}</span>
            </span>
            {src?.page_number != null ? (
              <span className="tabular-nums shrink-0 rounded border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[var(--al-gold)]">
                p. {src.page_number}
              </span>
            ) : null}
          </span>

          <span className="mt-1.5 block font-heading text-xs font-extrabold leading-snug text-[var(--al-on-surface)]">
            {src?.title || src?.domain || citeLabel}
          </span>

          {breadcrumbs.length > 0 ? (
            <span
              className="mt-1 flex flex-wrap items-center gap-1 text-[11px] font-medium leading-tight"
              style={{ color: "var(--al-gold)" }}
            >
              <BookOpen className="size-3 shrink-0" aria-hidden />
              {breadcrumbs.map((seg, i) => (
                <Fragment key={`${seg}-${i}`}>
                  {i > 0 ? (
                    <ChevronRight className="size-2.5 shrink-0 opacity-70" aria-hidden />
                  ) : null}
                  <span>{seg}</span>
                </Fragment>
              ))}
            </span>
          ) : null}

          {excerpt ? (
            <span
              className="mt-1.5 line-clamp-2 block text-[11px] leading-relaxed"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              &ldquo;{excerpt}&rdquo;
            </span>
          ) : !src ? (
            <span
              className="mt-1.5 block text-[11px] leading-relaxed"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Click to open the Evidence Drawer and inspect source provenance.
            </span>
          ) : null}

          <span
            className="mt-2 flex items-center justify-between gap-2 border-t pt-1.5 text-[10px]"
            style={{
              borderColor: "color-mix(in srgb, var(--al-outline) 75%, transparent)",
              color: "var(--al-on-surface-muted)",
            }}
          >
            <span className="truncate font-mono">
              {src?.domain || src?.source_type || citeLabel}
            </span>
            <span className="shrink-0 font-semibold" style={{ color: "var(--al-gold)" }}>
              Click to inspect →
            </span>
          </span>
        </span>
      ) : null}
    </span>
  );
}

function MarkdownBlock({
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
              return (
                <CitationPillWithPreview
                  citeLabel={citeLabel}
                  richSources={richSources}
                  onCitationClick={onCitationClick}
                  activeLens={activeLens}
                >
                  {linkChildren}
                </CitationPillWithPreview>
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
    <article
      className="min-w-0 max-w-full overflow-hidden rounded-xl border p-4"
      style={{ borderColor: "var(--al-outline)" }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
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
        <div className="mt-3 break-words text-sm font-semibold">Expected move: {prediction.ai_predicted_change}</div>
      ) : null}
      {prediction.ai_reasoning ? (
        <p className="mt-3 break-words text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          {prediction.ai_reasoning}
        </p>
      ) : null}
      {prediction.ai_risk ? (
        <div className="mt-3 flex min-w-0 gap-2 text-xs text-amber-600 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{prediction.ai_risk}</span>
        </div>
      ) : null}
    </article>
  );
}

function supplyChainDirectionStyle(direction: string): {
  bg: string;
  fg: string;
  border: string;
} {
  if (direction === "▲") {
    return {
      bg: "var(--al-green-bg)",
      fg: "var(--al-green-fg)",
      border: "color-mix(in srgb, var(--al-bullish) 32%, transparent)",
    };
  }
  if (direction === "▼") {
    return {
      bg: "var(--al-red-bg)",
      fg: "var(--al-red-fg)",
      border: "color-mix(in srgb, var(--al-bearish) 32%, transparent)",
    };
  }
  return {
    bg: "var(--al-amber-bg)",
    fg: "var(--al-amber-fg)",
    border: "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
  };
}

function EvidenceCallouts({
  card,
  richSources,
  onCitationClick,
  activeLens,
}: {
  card: SignalCard;
  richSources: RichSource[];
  onCitationClick: (label: string) => void;
  activeLens: ProvenanceCategory;
}) {
  const hasCatalyst = Boolean(asText(card.key_catalyst));
  const hasRisk = Boolean(asText(card.key_risk));
  const hasRipple = Boolean(card.supply_chain_impact?.length);

  if (!hasCatalyst && !hasRisk && !hasRipple) return null;

  return (
    <section
      id="catalyst-risk"
      className="grid min-w-0 max-w-full scroll-mt-20 gap-4 lg:grid-cols-3"
    >
      {hasCatalyst ? (
        <article className="al-glass relative min-w-0 max-w-full overflow-x-clip">
          <div className="overflow-hidden rounded-t-[calc(var(--al-radius-card)-1px)]">
            <div
              className="h-[2px] w-full"
              style={{ backgroundColor: "var(--al-bullish)" }}
              aria-hidden
            />
            <div
              className="flex items-center gap-2 border-b px-5 py-3"
              style={{
                backgroundColor: "color-mix(in srgb, var(--al-green-bg) 52%, transparent)",
                borderColor: "color-mix(in srgb, var(--al-bullish) 18%, var(--al-outline))",
              }}
            >
              <span
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: "var(--al-green-bg)",
                  color: "var(--al-green-fg)",
                }}
              >
                <TrendingUp className="size-3.5" aria-hidden />
              </span>
              <div className="al-eyebrow" style={{ color: "var(--al-green-fg)" }}>
                Primary catalyst
              </div>
            </div>
          </div>
          <div className="min-w-0 p-5 text-sm leading-7">
            <MarkdownBlock
              richSources={richSources}
              onCitationClick={onCitationClick}
              activeLens={activeLens}
            >
              {formatCitationsMarkdown(card.key_catalyst ?? "")}
            </MarkdownBlock>
          </div>
        </article>
      ) : null}

      {hasRisk ? (
        <article className="al-glass relative min-w-0 max-w-full overflow-x-clip">
          <div className="overflow-hidden rounded-t-[calc(var(--al-radius-card)-1px)]">
            <div
              className="h-[2px] w-full"
              style={{ backgroundColor: "var(--al-bearish)" }}
              aria-hidden
            />
            <div
              className="flex items-center gap-2 border-b px-5 py-3"
              style={{
                backgroundColor: "color-mix(in srgb, var(--al-red-bg) 52%, transparent)",
                borderColor: "color-mix(in srgb, var(--al-bearish) 18%, var(--al-outline))",
              }}
            >
              <span
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: "var(--al-red-bg)",
                  color: "var(--al-red-fg)",
                }}
              >
                <ShieldAlert className="size-3.5" aria-hidden />
              </span>
              <div className="al-eyebrow" style={{ color: "var(--al-red-fg)" }}>
                Invalidation risk
              </div>
            </div>
          </div>
          <div className="min-w-0 p-5 text-sm leading-7">
            <MarkdownBlock
              richSources={richSources}
              onCitationClick={onCitationClick}
              activeLens={activeLens}
            >
              {formatCitationsMarkdown(card.key_risk ?? "")}
            </MarkdownBlock>
          </div>
        </article>
      ) : null}

      {hasRipple ? (
        <article className="al-glass relative min-w-0 max-w-full overflow-hidden">
          <div
            className="h-[2px] w-full"
            style={{ backgroundColor: "var(--al-gold)" }}
            aria-hidden
          />
          <div
            className="flex items-center justify-between gap-2 border-b px-5 py-3"
            style={{
              backgroundColor: "color-mix(in srgb, var(--al-gold-container) 45%, transparent)",
              borderColor: "color-mix(in srgb, var(--al-gold) 20%, var(--al-outline))",
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: "var(--al-gold-container)",
                  color: "var(--al-gold)",
                }}
              >
                <Workflow className="size-3.5" aria-hidden />
              </span>
              <div className="al-eyebrow" style={{ color: "var(--al-gold)" }}>
                Supply-chain ripple
              </div>
            </div>
            <span className="font-mono text-[10px] font-semibold text-[var(--al-on-surface-muted)]">
              {card.supply_chain_impact?.length} linked
            </span>
          </div>
          <div className="space-y-2.5 p-5">
            {card.supply_chain_impact!.slice(0, 5).map((item) => {
              const badgeStyle = supplyChainDirectionStyle(item.direction);
              return (
                <Link
                  key={`${item.ticker}-${item.direction}`}
                  href={`/tickers?ticker=${encodeURIComponent(item.ticker)}`}
                  className="al-row-interactive group flex items-start gap-2.5 rounded-xl border p-2.5 text-sm leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  style={{ borderColor: "var(--al-outline)" }}
                >
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-bold leading-5"
                    style={{
                      backgroundColor: badgeStyle.bg,
                      color: badgeStyle.fg,
                      borderColor: badgeStyle.border,
                    }}
                  >
                    <span>{item.direction}</span>
                    <span>{item.ticker}</span>
                  </span>
                  <span
                    className="min-w-0 flex-1 break-words text-xs leading-5"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {item.reason}
                  </span>
                  <ArrowUpRight
                    className="mt-0.5 size-3.5 shrink-0 opacity-45 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                </Link>
              );
            })}
          </div>
        </article>
      ) : null}
    </section>
  );
}

function ClaimLedger({ card }: { card: SignalCard }) {
  const [claimFilter, setClaimFilter] = useState<"all" | "verified" | "flagged">("all");
  const claims = card.numerical_claims ?? [];
  if (!claims.length) return null;

  const verifiedCount = claims.filter((c) => c.verified).length;
  const flaggedCount = claims.length - verifiedCount;
  const passRatePct = Math.round((verifiedCount / claims.length) * 100);
  const showFilters = verifiedCount > 0 && flaggedCount > 0;
  const effectiveFilter = showFilters ? claimFilter : "all";
  const barColor = passRatePct >= 70 ? "var(--al-bullish)" : "var(--al-amber-bold)";

  const visibleClaims = claims.filter((claim) => {
    if (effectiveFilter === "verified") return claim.verified;
    if (effectiveFilter === "flagged") return !claim.verified;
    return true;
  });

  return (
    <section
      id="numerical-claims"
      className="al-glass min-w-0 max-w-full scroll-mt-20 space-y-4 overflow-x-clip p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Validation ledger</div>
          <h2 className="text-lg">Numerical claims</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill variant={passRatePct >= 70 ? "green" : "amber"}>
            {verifiedCount}/{claims.length} verified ({passRatePct}%)
          </Pill>
        </div>
      </div>

      {/* Visual Verification Pass-Rate Bar */}
      <div
        className="space-y-1.5 rounded-xl border p-3"
        style={{
          borderColor: "var(--al-outline)",
          backgroundColor: "var(--al-surface-elevated)",
        }}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--al-on-surface)]">
            Verification pass rate
          </span>
          <span className="tabular-nums font-mono font-bold" style={{ color: barColor }}>
            {verifiedCount}/{claims.length} · {passRatePct}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Numerical claim verification pass rate"
          aria-valuemin={0}
          aria-valuemax={claims.length}
          aria-valuenow={verifiedCount}
          className="h-2 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
        >
          <div
            className="al-bar-fill-smooth h-full rounded-full"
            style={{ width: `${passRatePct}%`, backgroundColor: barColor }}
          />
        </div>
      </div>

      {/* Quick Filter Chips when both verified and flagged claims exist */}
      {showFilters ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter numerical claims">
          <button
            type="button"
            className="al-chip-btn"
            data-active={effectiveFilter === "all" ? "true" : "false"}
            onClick={() => setClaimFilter("all")}
          >
            All ({claims.length})
          </button>
          <button
            type="button"
            className="al-chip-btn"
            data-active={effectiveFilter === "verified" ? "true" : "false"}
            onClick={() => setClaimFilter("verified")}
          >
            <CheckCircle2 className="size-3.5" aria-hidden />
            Verified ({verifiedCount})
          </button>
          <button
            type="button"
            className="al-chip-btn"
            data-active={effectiveFilter === "flagged" ? "true" : "false"}
            onClick={() => setClaimFilter("flagged")}
          >
            <AlertTriangle className="size-3.5" aria-hidden />
            Flagged ({flaggedCount})
          </button>
        </div>
      ) : null}

      <div className="space-y-3">
        {visibleClaims.map((claim, index) => (
          <div
            key={`${claim.claim}-${index}`}
            className="grid min-w-0 gap-2 rounded-xl border p-3 sm:grid-cols-[24px_1fr_auto] sm:items-start"
            style={{
              borderColor: claim.verified
                ? "color-mix(in srgb, var(--al-bullish) 22%, var(--al-outline))"
                : "color-mix(in srgb, var(--al-amber-bold) 28%, var(--al-outline))",
            }}
          >
            {claim.verified ? (
              <CheckCircle2 className="mt-0.5 size-4 text-emerald-500" aria-hidden />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 text-amber-500" aria-hidden />
            )}
            <div className="min-w-0 break-words text-sm leading-6">
              <div>{claim.claim}</div>
              {claim.source ? (
                <div className="break-words text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                  {claim.source}
                </div>
              ) : null}
            </div>
            <Pill variant={claim.verified ? "green" : "amber"} className="self-start">
              {claim.verified ? "verified" : "flagged"}
            </Pill>
          </div>
        ))}
      </div>
    </section>
  );
}

function SnapshotTable({ title, rows, keys }: { title: string; rows: Array<Record<string, unknown>>; keys: string[] }) {
  if (!rows.length) return null;

  return (
    <section className="al-glass min-w-0 max-w-full space-y-4 overflow-x-clip p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Market snapshot</div>
          <h2 className="text-lg">{title}</h2>
        </div>
        <Pill variant="gray">{rows.length} rows</Pill>
      </div>
      <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.slice(0, 6).map((row, index) => {
          const ticker = asText(row.ticker) || asText(row.symbol) || `Item ${index + 1}`;
          return (
            <article
              key={`${title}-${ticker}-${index}`}
              className="min-w-0 max-w-full overflow-hidden rounded-xl border p-4"
              style={{ borderColor: "var(--al-outline)" }}
            >
              <div className="font-mono text-sm font-bold">{ticker}</div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                {keys
                  .filter((key) => key !== "ticker" && row[key] != null && row[key] !== "")
                  .slice(0, 6)
                  .map((key) => (
                    <div key={key} className="min-w-0">
                      <div className="al-eyebrow">{key.replaceAll("_", " ")}</div>
                      <div className="mt-1 break-words tabular-nums">{String(row[key])}</div>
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

function SourcePackGrid({
  card,
  richSources,
  activeLens,
  onClearLens,
  onInspectSource,
  onCitationClick,
}: {
  card: SignalCard;
  richSources: RichSource[];
  activeLens: ProvenanceCategory;
  onClearLens: () => void;
  onInspectSource: (src: RichSource) => void;
  onCitationClick: (label: string) => void;
}) {
  if (!richSources.length && !card.news_summary) return null;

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
    <section
      id="source-pack"
      className="al-glass min-w-0 max-w-full scroll-mt-20 space-y-4 overflow-x-clip p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Verified Source Pack</div>
          <h2 className="text-lg">Filings, news &amp; retrieved evidence</h2>
        </div>
        <Pill variant="gold">
          {activeLens === "all"
            ? `${richSources.length} grounded sources`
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

      {card.news_summary ? (
        <MarkdownBlock
          richSources={richSources}
          onCitationClick={onCitationClick}
          activeLens={activeLens}
        >
          {formatCitationsMarkdown(card.news_summary)}
        </MarkdownBlock>
      ) : null}

      <div className="grid min-w-0 gap-3 md:grid-cols-2">
        {visibleSources.map(({ source, originalIndex, category }) => {
          const snippet = (source.quote || source.summary || "").trim();
          const hasHttpUrl = Boolean(source.url && /^https?:\/\//i.test(source.url));
          return (
            <article
              key={`${source.id ?? source.url}-${originalIndex}`}
              className="al-card-interactive flex min-w-0 max-w-full flex-col justify-between overflow-hidden rounded-xl border p-4"
              style={{
                borderColor:
                  activeLens !== "all"
                    ? "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))"
                    : "var(--al-outline)",
                background: "var(--al-surface-card)",
              }}
              onClick={() => onInspectSource(source)}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="tabular-nums inline-flex size-5 items-center justify-center rounded border border-border font-mono text-[10px] font-bold">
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
                      className="shrink-0 rounded-md p-1 hover:bg-muted/60"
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
                  <p className="mt-1 flex min-w-0 items-center gap-1 text-xs font-medium" style={{ color: "var(--al-gold)" }}>
                    <BookOpen className="size-3 shrink-0" aria-hidden />
                    <span className="truncate">{source.section_path}</span>
                  </p>
                ) : null}

                {snippet ? (
                  <p className="mt-2 line-clamp-3 break-words text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                    {snippet}
                  </p>
                ) : null}
              </div>

              <div className="mt-3 flex min-w-0 items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
                <span className="truncate font-mono">{source.domain || source.source_type || "evidence"}</span>
                <span className="shrink-0 font-semibold" style={{ color: "var(--al-gold)" }}>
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

interface QuickJumpItem {
  id: string;
  label: string;
  count?: number;
}

export default function SignalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const cardId = Number(id);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>("overview");
  const [activeLens, setActiveLens] = useState<ProvenanceCategory>("all");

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

  const priceLevels = useMemo(
    () => (card ? extractPriceLevels(card) : null),
    [card],
  );
  const hasPriceLevels = Boolean(
    priceLevels &&
      priceLevels.spotPrice != null &&
      (priceLevels.sma20 != null ||
        priceLevels.sma50 != null ||
        priceLevels.invalidationPrice != null ||
        priceLevels.supportPrice != null ||
        priceLevels.resistancePrice != null ||
        (priceLevels.week52Low != null &&
          priceLevels.week52High != null &&
          priceLevels.week52High > priceLevels.week52Low)),
  );

  const sections = useMemo(
    () =>
      parsed.sections.length
        ? parsed.sections
        : parsed.analysis
          ? [{ heading: "Analysis", content: parsed.analysis }]
          : [],
    [parsed.analysis, parsed.sections],
  );

  const quickJumpItems = useMemo<QuickJumpItem[]>(() => {
    if (!card) return [];
    const items: QuickJumpItem[] = [{ id: "overview", label: "Overview" }];

    const horizonCount = countActiveHorizons(card.horizons);
    if (horizonCount > 0) {
      items.push({ id: "horizons", label: "Horizons", count: horizonCount });
    }

    const hasCatalystRisk = Boolean(
      asText(card.key_catalyst) ||
        asText(card.key_risk) ||
        (card.supply_chain_impact?.length ?? 0) > 0,
    );
    if (hasCatalystRisk) {
      items.push({ id: "catalyst-risk", label: "Catalyst & Risk" });
    }

    if (sections.length > 0) {
      items.push({
        id: "full-memo",
        label: "Full Memo",
        count: sections.length > 1 ? sections.length : undefined,
      });
    }

    const claimsCount = card.numerical_claims?.length ?? 0;
    if (claimsCount > 0) {
      items.push({ id: "numerical-claims", label: "Claims", count: claimsCount });
    }

    if (richSources.length > 0 || Boolean(card.news_summary)) {
      items.push({
        id: "source-pack",
        label: richSources.length > 0 ? "Sources" : "Source Pack",
        count: richSources.length > 0 ? richSources.length : undefined,
      });
    }

    return items;
  }, [card, richSources.length, sections.length]);

  useEffect(() => {
    if (!quickJumpItems.length || typeof IntersectionObserver === "undefined") return;
    const targets = quickJumpItems
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);
    if (!targets.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: "-15% 0px -65% 0px", threshold: 0.01 },
    );

    for (const el of targets) observer.observe(el);
    return () => observer.disconnect();
  }, [quickJumpItems]);

  if (isLoading) {
    return (
      <div className="min-w-0 max-w-full space-y-4 overflow-x-clip">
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
  const confidencePct = score == null ? null : Math.round(score * 10);
  const validation = friendlyValidationStatus(card.validation_score);
  const sourceCount = richSources.length;
  const publisherCount = new Set((card.sources ?? []).map(sourceIdentity).filter(Boolean)).size;
  const technicalRows = card.technical_snapshot ?? [];
  const priceRows = card.price_snapshot ?? [];
  const tokenUsage = computeTokenUsage(card);
  const showHorizons = hasHorizonCall(card.horizons);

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

  function handleQuickJump(sectionId: string) {
    setActiveSection(sectionId);
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div className="min-w-0 max-w-full space-y-6 overflow-x-clip">
      <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />

      {/* Executive Signal Hero */}
      <header className="al-glass relative min-w-0 max-w-full overflow-hidden">
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: SIGNAL_ACCENT_COLOR[card.signal] ?? "var(--al-gold)" }}
          aria-hidden
        />

        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/tickers"
              className="inline-flex items-center gap-2 text-sm font-medium hover:underline"
              style={{ color: "var(--al-gold)" }}
            >
              <ArrowLeft className="size-4" aria-hidden /> Back to Decision Desk
            </Link>
            <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
              <span className="font-mono font-semibold">Card #{card.id}</span>
              <span aria-hidden>·</span>
              <span>{fmtDate(card.created_at)}</span>
              <span aria-hidden>·</span>
              <span className="font-semibold text-[var(--al-on-surface)]">{ageLabel(card.created_at)}</span>
            </div>
          </div>

          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1 space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="al-eyebrow">Analyst evidence</span>
                {card.signal_type ? (
                  <Pill variant="gold" className="normal-case">
                    {SIGNAL_TYPE_LABELS[card.signal_type] ?? card.signal_type}
                  </Pill>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-mono text-3xl font-extrabold tracking-tight md:text-4xl">
                  {card.ticker}
                </h1>
                <div className="flex flex-wrap items-center gap-2">
                  <Pill variant={SIGNAL_VARIANT[card.signal]}>
                    <SignalIcon signal={card.signal} />
                    {card.signal.toLowerCase()}
                  </Pill>
                  {validation ? <Pill variant={validation.variant}>{validation.label}</Pill> : null}
                  {card.status ? <Pill variant="gray">{card.status}</Pill> : null}
                </div>
              </div>

              {/* Instant Conviction + Horizon Intuition Strip */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-0.5">
                <div className="flex items-center gap-2.5">
                  <span className="al-eyebrow">Conviction</span>
                  <ConvictionPips
                    conviction={card.conviction}
                    stated={card.conviction_stated}
                    signal={card.signal}
                    size="md"
                  />
                </div>

                {showHorizons ? (
                  <div className="flex items-center gap-2 border-l border-[var(--al-outline)] pl-4">
                    <span className="al-eyebrow">Horizons</span>
                    <HorizonBadges horizons={card.horizons} />
                  </div>
                ) : null}

                {confidencePct != null ? (
                  <div className="flex items-center gap-1.5 border-l border-[var(--al-outline)] pl-4 text-xs">
                    <span className="al-eyebrow">Evidence</span>
                    <span className="tabular-nums font-mono font-bold text-[var(--al-on-surface)]">
                      {confidencePct}%
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Semicircular Directional Compass Gauge */}
            <div className="max-w-full shrink-0 self-start lg:self-center">
              <SignalCompassGauge
                signal={card.signal}
                conviction={card.conviction_stated === false ? null : card.conviction}
                confidencePct={confidencePct}
              />
            </div>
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
        ragMetadata={card.rag_metadata}
        className="min-w-0 max-w-full"
        onInspect={() => {
          setActiveSourceId(null);
          setActiveLabel(null);
          setDrawerOpen(true);
        }}
      />

      {/* Interactive Evidence Provenance Lens */}
      <EvidenceLensBar
        counts={lensCounts}
        activeLens={effectiveLens}
        onChange={setActiveLens}
      />

      {/* Sticky Section Quick-Jump Navigation Pill Bar */}
      {quickJumpItems.length > 1 ? (
        <nav
          aria-label="Signal detail sections"
          className="al-no-scrollbar al-scroll-fade-x sticky top-3 z-20 flex max-w-full items-center gap-2 overflow-x-auto rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)]/92 px-3 pr-8 py-2 shadow-sm backdrop-blur-md sm:pr-3"
        >
          <span className="al-eyebrow hidden shrink-0 pr-1 sm:inline">Jump to</span>
          {quickJumpItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleQuickJump(item.id);
                }}
                data-active={isActive ? "true" : "false"}
                className="al-chip-btn shrink-0 no-underline"
              >
                <span>{item.label}</span>
                {item.count != null ? (
                  <span className="tabular-nums opacity-85">({item.count})</span>
                ) : null}
              </a>
            );
          })}
        </nav>
      ) : null}

      {hasPriceLevels && priceLevels ? (
        <PriceLevelRuler
          ticker={card.ticker}
          currency={priceLevels.currency}
          spotPrice={priceLevels.spotPrice}
          sma20={priceLevels.sma20}
          sma50={priceLevels.sma50}
          invalidationPrice={priceLevels.invalidationPrice}
          supportPrice={priceLevels.supportPrice}
          resistancePrice={priceLevels.resistancePrice}
          week52Low={priceLevels.week52Low}
          week52High={priceLevels.week52High}
          signal={card.signal}
        />
      ) : null}

      <section
        id="overview"
        className="grid min-w-0 max-w-full scroll-mt-20 gap-5 lg:grid-cols-[0.82fr_1.18fr]"
      >
        <div className="al-glass flex min-w-0 max-w-full flex-col items-center justify-center gap-3 p-5">
          <RingSVG score={score ?? 0} max={10} size={148} />
          <div className="text-center text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Evidence score on the analyst card scale.
          </div>
        </div>
        <div className="grid min-w-0 max-w-full gap-3 sm:grid-cols-2 xl:grid-cols-3">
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

      {showHorizons ? (
        <div id="horizons" className="min-w-0 max-w-full scroll-mt-20 overflow-x-clip">
          <HorizonCard horizons={card.horizons} title="Call by horizon" />
        </div>
      ) : null}

      <EvidenceCallouts
        card={card}
        richSources={richSources}
        onCitationClick={handleCitationClick}
        activeLens={effectiveLens}
      />

      {predictions && predictions.length > 0 ? (
        <section className="al-glass min-w-0 max-w-full space-y-4 overflow-x-clip p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="al-eyebrow">Signal predictions</div>
              <h2 className="text-xl">5-trading-day calls</h2>
            </div>
            <Pill variant="gold">{predictions.length} calls</Pill>
          </div>
          <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {predictions.map((prediction) => <PredictionCard key={prediction.id} prediction={prediction} />)}
          </div>
        </section>
      ) : null}

      {card.sufficiency_reasoning || card.data_sufficiency ? (
        <section className="al-glass min-w-0 max-w-full space-y-3 overflow-x-clip p-5">
          <div className="flex items-center gap-2">
            <Gauge className="size-4" aria-hidden style={{ color: "var(--al-gold)" }} />
            <h2 className="text-lg">Data Quality</h2>
          </div>
          {card.data_sufficiency ? <Pill variant="gray">{card.data_sufficiency}</Pill> : null}
          {card.sufficiency_reasoning ? (
            <p className="break-words text-sm leading-7" style={{ color: "var(--al-on-surface-muted)" }}>{card.sufficiency_reasoning}</p>
          ) : null}
        </section>
      ) : null}

      {sections.length ? (
        <section id="full-memo" className="min-w-0 max-w-full scroll-mt-20 space-y-4">
          {effectiveLens !== "all" ? (
            <div
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs"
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
              <article
                key={section.heading}
                className="al-glass min-w-0 max-w-full overflow-x-clip p-5"
              >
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
      ) : (
        <section className="al-glass min-w-0 max-w-full space-y-3 overflow-x-clip p-5">
          <div className="flex items-center gap-2">
            <FileText className="size-4" aria-hidden style={{ color: "var(--al-gold)" }} />
            <h2 className="text-lg">Analysis</h2>
          </div>
          <p className="text-sm leading-7" style={{ color: "var(--al-on-surface-muted)" }}>
            This older card only contains the compact signal fields. Run the analyst board again to attach the full evidence archive.
          </p>
        </section>
      )}

      <ClaimLedger card={card} />
      <SnapshotTable title="Price action" rows={priceRows} keys={["ticker", "price", "change_1d_pct", "change_1w_pct", "volume", "market_cap"]} />
      <SnapshotTable title="Technical setup" rows={technicalRows} keys={["ticker", "price", "rsi", "macd_signal", "trend", "change_1w_pct", "sma_20", "sma_50"]} />

      <SourcePackGrid
        card={card}
        richSources={richSources}
        activeLens={effectiveLens}
        onClearLens={() => setActiveLens("all")}
        onInspectSource={handleInspectSource}
        onCitationClick={handleCitationClick}
      />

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
