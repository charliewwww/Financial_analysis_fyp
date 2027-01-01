"use client";

import Link from "next/link";
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import {
  AlertTriangle,
  AlignCenter,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BellRing,
  BookmarkPlus,
  BookOpen,
  Brain,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  LayoutList,
  Maximize2,
  MessageSquareText,
  Newspaper,
  NotebookPen,
  Printer,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  TrendingDown,
  TrendingUp,
  Workflow,
} from "lucide-react";

import * as api from "@/lib/api";
import { openEvidenceChat } from "@/lib/chat-events";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import { extractThesis, splitNamedSections, type NamedSection } from "@/lib/parse-analysis";
import { confidenceToTen, formatScore } from "@/lib/format";
import {
  armTickerPlanAlerts,
  removeLevelAlert,
  useLevelAlerts,
} from "@/lib/level-alerts-store";
import {
  normalizePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
  type PortfolioHolding,
} from "@/lib/portfolio-store";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  useTradeJournal,
} from "@/lib/trade-journal-store";
import {
  buildInteractiveCitationHref,
  isDegenerateThesisStub,
  linkifyCitations,
  parseInteractiveCitationHref,
  resolveCitationEntry,
  sanitizeThesisPreview,
  stripCitationTags,
} from "@/lib/citations";
import { RESEARCH_SUB_NAV } from "@/lib/hub-nav";
import {
  extractPriceLevels,
  hasRenderablePriceLevels,
  type ExtractedPriceLevels,
} from "@/lib/price-levels";
import {
  buildSignalTearSheetMarkdown,
  copyTextToClipboard,
  downloadMarkdownFile,
  tearSheetFilename,
} from "@/lib/tear-sheet";
import { sourceIdentity } from "@/lib/trust";
import {
  computeTokenUsage,
  formatCostUsd,
  formatTokens,
  hasTokenUsage,
} from "@/lib/token-cost";
import type {
  AgentSummary,
  HorizonCall,
  HorizonMap,
  Prediction,
  Signal,
  SignalCard,
  SupplyChainImpact,
} from "@/types/api";
import {
  BuyRealityCheckModal,
  type BuyCheckConsensusSignal,
} from "@/components/BuyRealityCheckModal";
import {
  computePulseTradePlanDraft,
  readPulseTradeSizerPrefs,
} from "@/components/InstantThesisPulseModal";
import { NOISY_SUPPLY_CHAIN_ENTITIES } from "@/components/SignalCard";
import { canonicalizeInspectTicker } from "@/components/SignalQuickInspectDrawer";
import { HorizonBadges, hasHorizonCall, stanceLabel } from "@/components/HorizonCalls";
import {
  ConvictionPips,
  PriceLevelRuler,
  SignalCompassGauge,
} from "@/components/IntuitionSignals";
import { HubSubNav } from "@/components/HubSubNav";
import { ReadingProgressBar } from "@/components/ReadingProgressBar";
import {
  CitationDrawer,
  ProvenanceSummaryBar,
  getSourceCategory,
  isSafeHttpCitationUrl,
  type ProvenanceCategory,
  type RichSource,
} from "@/components/CitationDrawer";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Pill,
  friendlyValidationStatus,
  type PillVariant,
} from "@/components/primitives";
import { cn } from "@/lib/utils";

type SnapshotRow = Record<string, unknown>;

interface RawPipelineStatePayload {
  prices?: SnapshotRow[];
  technicals?: SnapshotRow[];
}

type SignalCardWithRaw = SignalCard & {
  raw_pipeline_state?: RawPipelineStatePayload | null;
  prices_snapshot?: SnapshotRow[];
  technicals_snapshot?: SnapshotRow[];
  raw_analysis?: string | null;
};

const ACTIVE_GOLD_PILL_CLASSES =
  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";

const INACTIVE_PILL_CLASSES =
  "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]";

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

const SIGNAL_ACCENT_COLOR: Record<Signal, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-neutral)",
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

const HORIZON_ORDER = [
  { key: "short" as const, label: "Short", window: "5d", fullWindow: "5 trading days" },
  { key: "medium" as const, label: "Medium", window: "1–3m", fullWindow: "1–3 months" },
  { key: "long" as const, label: "Long", window: "6–12m", fullWindow: "6–12 months" },
];

const STANDALONE_HEADING_RE =
  /^(EVIDENCE|CATALYST|KEY CATALYST|KEY DEVELOPMENTS|RISK FACTORS|RISK ASSESSMENT|SUPPLY CHAIN(?: ANALYSIS)?|TECHNICAL ANALYSIS|MACRO|VALUATION|OUTLOOK|CHAIN OF THOUGHT)\s*:?\s*$/;

const ABBREVIATION_DOT_RE =
  /\b(U\.S|U\.K|E\.U|Inc|Corp|Ltd|Co|vs|e\.g|i\.e|Mr|Mrs|Ms|Dr|Sr|Jr|St|No|p|pp|Jan|Feb|Mar|Apr|Aug|Sept|Oct|Nov|Dec)\./gi;

const LOG_PLAN_CONFIRM_MS = 2500;
const SAVE_NOTE_CONFIRM_MS = 1800;

const MEMO_TOC_ACRONYMS = new Set([
  "AI",
  "US",
  "UK",
  "EU",
  "HK",
  "FX",
  "ESG",
  "GDP",
  "CPI",
  "FED",
  "SEC",
  "HKEX",
  "GPU",
  "CPU",
  "LLM",
  "EV",
  "EPS",
  "Q1",
  "Q2",
  "Q3",
  "Q4",
]);

const MEMO_TOC_CONNECTORS = new Set([
  "and",
  "or",
  "of",
  "in",
  "on",
  "to",
  "for",
  "at",
  "by",
  "with",
]);

function formatMemoTocShortTitle(heading: string): string {
  const stripped = heading
    .replace(/[*_`#]+/g, "")
    .replace(/^(?:section\s*)?\d+\s*[:.)\-–—]\s*/i, "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/[:—–-]+\s*$/, "")
    .trim();
  if (!stripped) return "Section";

  if (/^supply\s+chain(?:\s+analysis)?$/i.test(stripped)) {
    return "Supply Chain";
  }

  const rawTokens = stripped
    .split(/[\s/|—–:,]+/)
    .map((tok) => tok.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ""))
    .filter((tok) => tok.length > 0 && tok !== "&");

  if (rawTokens.length === 0) return "Section";

  const formatWord = (word: string, idx: number): string => {
    const upper = word.toUpperCase();
    if (MEMO_TOC_ACRONYMS.has(upper)) return upper;
    const lower = word.toLowerCase();
    if (idx > 0 && MEMO_TOC_CONNECTORS.has(lower)) return lower;
    if (word !== upper && word !== lower) return word;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  };

  const formatted = rawTokens.map((tok, idx) => formatWord(tok, idx));
  let chosen = formatted.slice(0, 3);
  if (chosen.length === 3 && chosen.join(" ").length > 24) {
    chosen = formatted.slice(0, 2);
  }
  while (
    chosen.length > 1 &&
    MEMO_TOC_CONNECTORS.has(chosen[chosen.length - 1].toLowerCase())
  ) {
    chosen.pop();
  }
  return chosen.join(" ") || "Section";
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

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

function currencyPrefixFor(ticker: string, currency?: string | null): string {
  const upperCur = (currency ?? "").trim().toUpperCase();
  if (upperCur === "HKD" || ticker.trim().toUpperCase().endsWith(".HK")) {
    return "HK$";
  }
  return "$";
}

function fmtPriceValue(value: number | null | undefined, prefix = "$"): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedPct(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}

function signedReturnStyle(value: number | null | undefined): React.CSSProperties | undefined {
  if (value == null || !Number.isFinite(value) || value === 0) return undefined;
  return { color: value > 0 ? "var(--al-green-fg)" : "var(--al-red-fg)" };
}

function signalDirectionStyle(signal: Signal): React.CSSProperties {
  if (signal === "BULLISH") return { color: "var(--al-green-fg)" };
  if (signal === "BEARISH") return { color: "var(--al-red-fg)" };
  return { color: "var(--al-on-surface)" };
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function canonicalizeDeskTicker(raw: string): string {
  const normalized = normalizePortfolioTicker(raw);
  if (!normalized) return "";
  const hkNumericMatch = /^(\d{1,5})(?:\.HK)?$/.exec(normalized);
  if (hkNumericMatch) {
    const num = Number.parseInt(hkNumericMatch[1], 10);
    if (Number.isFinite(num) && num > 0 && num <= 99999) {
      const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
      return `${padded}.HK`;
    }
  }
  return normalized;
}

function normalizeEvidencePct(confidence: number | null | undefined): number | null {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) return null;
  if (confidence <= 1) return Math.round(Math.max(0, confidence) * 100);
  if (confidence <= 10) return Math.round(Math.max(0, confidence) * 10);
  return Math.round(Math.max(0, Math.min(100, confidence)));
}

function resolveBuyCheckConsensusSignal(
  signal: Signal | null | undefined,
): BuyCheckConsensusSignal {
  if (signal === "BULLISH" || signal === "BEARISH" || signal === "NEUTRAL") {
    return signal;
  }
  return "NEUTRAL";
}

function resolveComparePeerTicker(
  canonicalCardTicker: string,
  holdings: readonly PortfolioHolding[],
  pinnedTickers: readonly string[],
): string | null {
  if (!canonicalCardTicker) return null;

  for (const holding of holdings) {
    if (
      !(
        typeof holding.shares === "number" &&
        Number.isFinite(holding.shares) &&
        holding.shares > 0
      )
    ) {
      continue;
    }
    const normalized = normalizePortfolioTicker(holding.ticker);
    const candidate = normalized ? canonicalizeDeskTicker(normalized) : "";
    if (candidate && candidate !== canonicalCardTicker) {
      return candidate;
    }
  }

  for (const pinned of pinnedTickers) {
    const normalized = normalizePinnedTicker(pinned);
    const candidate = normalized ? canonicalizeDeskTicker(normalized) : "";
    if (candidate && candidate !== canonicalCardTicker) {
      return candidate;
    }
  }

  return null;
}

function extractFirstThesisHeadingLine(rawText: string): string {
  if (!rawText) return "";
  const match = rawText.match(/##\s*THESIS\s*\n+([^\n]+)/i);
  if (!match) return "";
  return match[1].trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, "").trim();
}

function extractCleanThesisSectionLine(rawText: string): string {
  if (!rawText) return "";
  const match = rawText.match(/##\s*THESIS\s*\n+([\s\S]+?)(?:\n##\s|$)/i);
  if (!match) return "";
  for (const rawLine of match[1].split(/\r?\n/)) {
    const candidate = rawLine
      .trim()
      .replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, "")
      .trim();
    if (!candidate) continue;
    if (!isDegenerateThesisStub(candidate)) {
      return candidate;
    }
  }
  return "";
}

function extractFirstSubstantiveAnalysisLine(
  rawText: string | null | undefined,
): string {
  if (!rawText) return "";
  let inCodeFence = false;
  for (const rawLine of rawText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^```/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    if (/^#{1,6}\s+/.test(trimmed)) continue;
    if (STANDALONE_HEADING_RE.test(trimmed)) continue;
    if (/^(?:THESIS|SUMMARY|OVERVIEW)\s*:?\s*$/i.test(trimmed)) continue;
    if (/^[-*_]{3,}$/.test(trimmed)) continue;
    if (/^\|?[\s:-]+\|[\s|:-]*$/.test(trimmed)) continue;

    const unprefixed = trimmed
      .replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, "")
      .replace(/^(?:THESIS|SUMMARY)\s*:\s*/i, "")
      .trim();
    if (!unprefixed) continue;
    if (!isDegenerateThesisStub(unprefixed)) {
      return unprefixed;
    }
  }
  return "";
}

function cleanDisplayThesisCandidate(raw: string): string {
  if (/\[(?:SOURCE:\s*[^\]]+|\d{1,2})\]/i.test(raw)) {
    const trimmed = raw
      .replace(/^\s*(?:#{1,6}\s+|>\s+|[-*•]\s+)+/, "")
      .trim();
    const boldCount = (trimmed.match(/\*\*/g) ?? []).length;
    return boldCount % 2 === 1
      ? trimmed.replace(/([:=])\s*\*\*/g, "$1").replace(/\*\*/g, "").trim()
      : trimmed;
  }
  return sanitizeThesisPreview(raw);
}

function resolveSignalDetailThesis(card: SignalCardWithRaw | undefined): {
  analysis: string;
  thesis: string;
  sanitizedThesis: string;
} {
  const analysis = asText(card?.analysis_text) || asText(card?.raw_analysis);
  const cleanThesisBlockLine = extractCleanThesisSectionLine(analysis);
  const firstThesisLine = extractFirstThesisHeadingLine(analysis);
  const fallbackExtractedThesis =
    !cleanThesisBlockLine && !firstThesisLine ? extractThesis(analysis) : "";
  const analysisFallbackLine = extractFirstSubstantiveAnalysisLine(analysis);

  const candidates = [
    cleanThesisBlockLine,
    fallbackExtractedThesis,
    card?.one_line,
    card?.key_catalyst,
    analysisFallbackLine,
  ];

  const sanitizedThesis = sanitizeThesisPreview(
    cleanThesisBlockLine,
    fallbackExtractedThesis,
    card?.one_line,
    card?.key_catalyst,
    analysisFallbackLine,
  );

  let thesis = "";
  for (const candidate of candidates) {
    const raw = asText(candidate);
    if (!raw || isDegenerateThesisStub(raw)) continue;
    const cleaned = cleanDisplayThesisCandidate(raw);
    if (cleaned) {
      thesis = cleaned;
      break;
    }
  }

  return {
    analysis,
    thesis: thesis || sanitizedThesis,
    sanitizedThesis,
  };
}

function observeQuickJumpSections(
  sectionIds: string[],
  onSectionVisible: (sectionId: string) => void,
): (() => void) | undefined {
  if (!sectionIds.length || typeof IntersectionObserver === "undefined") {
    return undefined;
  }
  const targets = sectionIds
    .map((sectionId) => document.getElementById(sectionId))
    .filter((el): el is HTMLElement => el !== null);
  if (!targets.length) return undefined;

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible.length > 0 && visible[0].target.id) {
        onSectionVisible(visible[0].target.id);
      }
    },
    { rootMargin: "-15% 0px -65% 0px", threshold: 0.01 },
  );

  for (const el of targets) observer.observe(el);
  return () => observer.disconnect();
}

function buildSignalDetailNoteSummary(
  card: Pick<SignalCard, "id" | "signal" | "one_line" | "key_catalyst"> & {
    analysis_text?: string | null;
    raw_analysis?: string | null;
  },
  thesis: string,
  convictionText: string,
): string {
  const prefix = `[Signal #${card.id} · ${card.signal} ${convictionText}]`;
  const rawAnalysis = asText(card.analysis_text) || asText(card.raw_analysis);
  const cleanThesis = sanitizeThesisPreview(
    thesis,
    card.one_line,
    card.key_catalyst,
    extractFirstSubstantiveAnalysisLine(rawAnalysis),
  )
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const full = cleanThesis ? `${prefix} ${cleanThesis}` : prefix;
  if (full.length <= TICKER_NOTE_MAX_LENGTH) return full;
  const budget = Math.max(1, TICKER_NOTE_MAX_LENGTH - 1);
  return `${full.slice(0, budget).trimEnd()}…`;
}

type SupplyChainImpactLike = SupplyChainImpact & { detail?: string | null };

function stripInlineMarkupAndSourceTags(text: string | null | undefined): string {
  const base = stripCitationTags(text);
  if (!base) return "";
  return base
    .replace(/\s*\[SOURCE:\s*[^\]]*$/gi, "")
    .replace(/^\s*\*\s+/gm, "")
    .replace(/\*\*([^*]+?)\*\*/g, "$1")
    .replace(/(?<!\w)__([^_]+?)__(?!\w)/g, "$1")
    .replace(/(?<!\*)\*(?!\s)([^*]+?)(?<!\s)\*(?!\*)/g, "$1")
    .replace(/(?<!\w)_(?!\s)([^_]+?)(?<!\s)_(?!\w)/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/(?:^\s*\*+\s+|\s+\*+$)/g, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function isNoisySupplyChainEntity(ticker: string | null | undefined): boolean {
  const sym = ticker?.trim().toUpperCase() ?? "";
  if (!sym) return true;
  if (NOISY_SUPPLY_CHAIN_ENTITIES.has(sym)) return true;
  if (sym.includes(".") && NOISY_SUPPLY_CHAIN_ENTITIES.has(sym.replace(/\./g, ""))) {
    return true;
  }
  return false;
}

function normalizeSupplyChainItem(item: SupplyChainImpactLike): SupplyChainImpact {
  let ticker = stripInlineMarkupAndSourceTags(item.ticker);
  let reason = stripInlineMarkupAndSourceTags(item.reason || item.detail || "");
  reason = reason
    .replace(/\s*[▼▲◆]+\s*/g, " ")
    .replace(/^[\s—–\-:·•|]+/, "")
    .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (ticker.toUpperCase() === "SK" && /^Hynix\b/i.test(reason)) {
    ticker = "SK Hynix";
    reason = reason.replace(/^Hynix\b[\s—–\-:▼▲◆·•|]*/i, "").trim();
  } else if (ticker.toUpperCase() === "SK" && /^Telecom\b/i.test(reason)) {
    ticker = "SK Telecom";
    reason = reason.replace(/^Telecom\b[\s—–\-:▼▲◆·•|]*/i, "").trim();
  }

  return {
    ...item,
    ticker,
    reason,
  };
}

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replaceAll(",", "").replace(/%$/, "");
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function findMatchingSnapshotRow(
  rows: SnapshotRow[],
  targetTicker: string,
): SnapshotRow | null {
  for (const row of rows) {
    const rowTicker = (asText(row.ticker) || asText(row.symbol)).toUpperCase();
    if (rowTicker && rowTicker === targetTicker) return row;
  }
  if (rows.length > 0) return rows[0];
  return null;
}

async function fetchAgentsSafely(): Promise<AgentSummary[]> {
  try {
    const fn = (api as Partial<typeof api>).fetchAgents;
    if (typeof fn !== "function") return [];
    return (await fn()) ?? [];
  } catch {
    return [];
  }
}

async function fetchSiblingSignalsSafely(ticker: string): Promise<SignalCard[]> {
  const symbol = ticker.trim().toUpperCase();
  if (!symbol) return [];
  try {
    const fn = (api as Partial<typeof api>).fetchSignals;
    if (typeof fn !== "function") return [];
    const res = await fn({ ticker: symbol, page_size: 16 });
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

const DESK_ORDER_KEYWORDS = ["supply chain", "momentum", "value", "risk"];

function shortDeskLabel(agentName: string | null | undefined, agentId: number | null): string {
  const trimmed = (agentName ?? "").trim();
  if (!trimmed) {
    return agentId != null ? `Desk #${agentId}` : "General";
  }
  const stripped = trimmed.replace(/\s+(?:Analyst|Desk)$/i, "").trim();
  return stripped || trimmed;
}

function deskSortRank(agentName: string | null | undefined, agentId: number | null): number {
  const lower = (agentName ?? "").toLowerCase();
  const idx = DESK_ORDER_KEYWORDS.findIndex((kw) => lower.includes(kw));
  if (idx >= 0) return idx;
  return 100 + (agentId ?? 999);
}

function cardRecencyMs(card: SignalCard): number {
  const ts = Date.parse(card.created_at ?? "");
  return Number.isNaN(ts) ? 0 : ts;
}

function deduplicateSiblingDeskCards(
  currentCard: SignalCard,
  candidates: SignalCard[],
  agentNameById: Map<number, string>,
): Array<{ card: SignalCard; deskLabel: string; fullAgentName: string | null }> {
  const targetTicker = currentCard.ticker.trim().toUpperCase();
  const byDeskKey = new Map<string, SignalCard>();

  const deskKeyFor = (c: SignalCard): string =>
    c.agent_id != null ? `agent:${c.agent_id}` : `card:${c.id}`;

  // Pin the currently viewed card as the representative for its desk
  byDeskKey.set(deskKeyFor(currentCard), currentCard);

  for (const candidate of candidates) {
    if (!candidate || candidate.ticker.trim().toUpperCase() !== targetTicker) continue;
    const key = deskKeyFor(candidate);
    // Keep the currently viewed card pinned for its own desk
    if (key === deskKeyFor(currentCard)) continue;

    const existing = byDeskKey.get(key);
    if (!existing) {
      byDeskKey.set(key, candidate);
      continue;
    }
    const candTs = cardRecencyMs(candidate);
    const existTs = cardRecencyMs(existing);
    if (candTs > existTs || (candTs === existTs && candidate.id > existing.id)) {
      byDeskKey.set(key, candidate);
    }
  }

  return Array.from(byDeskKey.values())
    .map((sibling) => {
      const fullAgentName =
        sibling.agent_id != null ? (agentNameById.get(sibling.agent_id) ?? null) : null;
      return {
        card: sibling,
        deskLabel: shortDeskLabel(fullAgentName, sibling.agent_id),
        fullAgentName,
      };
    })
    .sort((a, b) => {
      const rankDiff =
        deskSortRank(a.fullAgentName, a.card.agent_id) -
        deskSortRank(b.fullAgentName, b.card.agent_id);
      if (rankDiff !== 0) return rankDiff;
      return a.deskLabel.localeCompare(b.deskLabel);
    });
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
    const cleanedSummary = stripInlineMarkupAndSourceTags(s.summary);
    const cleanedQuote = s.quote != null ? stripInlineMarkupAndSourceTags(s.quote) : null;
    out.push({
      id: s.id ?? `src-${idx + 1}`,
      url: s.url ?? "",
      title: s.title ?? s.domain ?? `Source ${idx + 1}`,
      domain: s.domain ?? "",
      summary: cleanedSummary,
      source_type: s.source_type ?? null,
      section_path: s.section_path ?? null,
      page_number: s.page_number ?? null,
      quote: cleanedQuote || cleanedSummary || null,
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
    const cleanedArticleSummary = stripInlineMarkupAndSourceTags(
      asText(a.condensed_summary) || asText(a.raw_summary),
    );
    out.push({
      id: `art-${idx + 1}`,
      url,
      title,
      domain: asText(a.source) || asText(a.domain),
      summary: cleanedArticleSummary,
      quote: cleanedArticleSummary || null,
      source_type: "web_news",
      retrieval_method: "hybrid_rrf",
      published: asText(a.published) || null,
      verified: true,
    });
  }

  return out;
}

function buildSafeCitationHref(cite: string): string {
  return buildInteractiveCitationHref(cite)
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");
}

function formatCitationsMarkdown(markdown: string): string {
  if (!markdown) return "";
  // Trim stray whitespace between raw inline citation tags and following punctuation
  const preNormalized = markdown
    .replace(/(\[(?:SOURCE:\s*[^\]]+|\d{1,2})\])[ \t\r\n\u00a0]+([.,;:!?)\]])/gi, "$1$2")
    .replace(/(\[(?:SOURCE:\s*[^\]]+|\d{1,2})\])(?=\[(?:SOURCE:|\d{1,2}\]))/gi, "$1 ");
  const linked = linkifyCitations(preNormalized, buildSafeCitationHref, {
    includeNumeric: true,
  });
  return linked
    .replace(/(\]\(#cite:[^)]+\)(?:[*_~`]+)?)[ \t\r\n\u00a0]+([.,;:!?)\]])/g, "$1$2")
    .replace(/(\]\(#cite:[^)]+\))(\[↗)/g, "$1 $2");
}

function toTitleCaseHeading(raw: string): string {
  const cleaned = raw.replace(/:$/, "").trim();
  if (!cleaned) return "Overview";
  if (cleaned !== cleaned.toUpperCase()) return cleaned;
  return cleaned
    .toLowerCase()
    .split(/\s+/)
    .map((word) => (word.length <= 2 ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)))
    .join(" ");
}

/**
 * Parse raw analysis_text into modular named sections.
 * Supports standard `## HEADING` markdown AND legacy ALL-CAPS standalone headings
 * without dropping any content or inline `[N]` citations.
 */
function parseMemoSections(analysis: string): NamedSection[] {
  const trimmed = analysis.trim();
  if (!trimmed) return [];

  const mdSections = splitNamedSections(trimmed);
  const hasExplicitMdHeadings = /^##\s+/m.test(trimmed);
  if (hasExplicitMdHeadings && mdSections.length > 0) {
    return mdSections;
  }

  // Fallback for plain uppercase headers (e.g., `EVIDENCE:\n...`)
  const lines = trimmed.split(/\r?\n/);
  const out: NamedSection[] = [];
  let currentHeading = "Analyst Summary";
  let buffer: string[] = [];

  for (const line of lines) {
    const candidate = line.trim();
    const match = candidate.match(STANDALONE_HEADING_RE);
    if (match) {
      const body = buffer.join("\n").trim();
      if (body) {
        out.push({ heading: currentHeading, content: body });
      }
      currentHeading = toTitleCaseHeading(match[1]);
      buffer = [];
    } else {
      buffer.push(line);
    }
  }

  const tail = buffer.join("\n").trim();
  if (tail) {
    out.push({ heading: currentHeading, content: tail });
  }

  return out.length > 0 ? out : mdSections;
}

interface StructuredBullet {
  lead: string | null;
  body: string;
}

type StructuredContentBlock =
  | { kind: "subheading"; text: string }
  | { kind: "bullets"; items: StructuredBullet[] }
  | { kind: "markdown"; content: string };

function splitLeadLabel(raw: string): StructuredBullet {
  const cleaned = raw.trim();
  // Match leading **Bold Lead**: rest OR **Bold Lead:** rest
  const boldMatch = cleaned.match(
    /^\*\*([^*]{2,56}?)(?::\*\*|\*\*\s*[:—–-])\s+([\s\S]+)$/,
  );
  if (boldMatch) {
    return { lead: boldMatch[1].replace(/[:—–-]\s*$/, "").trim(), body: boldMatch[2].trim() };
  }
  // Match plain `Short Label: rest` (avoiding URLs like http: / https:)
  const plainMatch = cleaned.match(/^([A-Za-z][A-Za-z0-9 &/'()-]{1,42}):\s+([\s\S]+)$/);
  if (plainMatch && !/^https?$/i.test(plainMatch[1].trim())) {
    return { lead: plainMatch[1].trim(), body: plainMatch[2].trim() };
  }
  return { lead: null, body: cleaned };
}

function splitParagraphIntoSentences(paragraph: string): string[] {
  const normalized = paragraph
    .replace(/\s+/g, " ")
    .replace(/(\[(?:SOURCE:\s*[^\]]+|\d{1,2})\])\s+([.,;:!?)\]])/gi, "$1$2")
    .trim();
  if (!normalized) return [];

  const DOT_SENTINEL = "\u0000";
  // Protect decimals, tickers (e.g. 0700.HK, BRK.B), abbreviations, and URLs
  const safe = normalized
    .replace(/https?:\/\/\S+/gi, (m) => m.replaceAll(".", DOT_SENTINEL))
    .replace(/(\d)\.(\d)/g, `$1${DOT_SENTINEL}$2`)
    .replace(/\b([A-Z0-9]{1,6})\.([A-Z]{1,4})\b/g, `$1${DOT_SENTINEL}$2`)
    .replace(ABBREVIATION_DOT_RE, (m) => m.replaceAll(".", DOT_SENTINEL));

  // Split after sentence-ending punctuation (optionally followed by closing quotes/parens or citations)
  const rawParts = safe
    .split(/(?<=[.!?](?:["')]|\s*\[\d+\]|\s*\[SOURCE:[^\]]+\])*)\s+(?=[A-Z0-9$"'(*[])/g)
    .map((part) => part.replaceAll(DOT_SENTINEL, ".").trim())
    .filter(Boolean);

  if (rawParts.length <= 1) {
    return [normalized];
  }

  // Merge leading standalone citations or tiny non-cited fragments into neighbor
  const merged: string[] = [];
  for (const part of rawParts) {
    const isTinyFragment = part.length < 24 && !/\[\d+\]|\[SOURCE:/i.test(part);
    if (merged.length > 0 && (/^(?:\[\d+\]|\[SOURCE:[^\]]+\])$/i.test(part) || isTinyFragment)) {
      const sep = /^[.,;:!?)\]]/.test(part) ? "" : " ";
      merged[merged.length - 1] = `${merged[merged.length - 1]}${sep}${part}`;
    } else {
      merged.push(part);
    }
  }
  return merged;
}

/**
 * Convert a Markdown section body into scannable structured blocks (bullet checklists,
 * subheadings, and preserved tables/code blocks) with zero citation loss.
 */
function parseSectionIntoStructuredBlocks(content: string): {
  blocks: StructuredContentBlock[];
  bulletCount: number;
} {
  const trimmed = content.trim();
  if (!trimmed) return { blocks: [], bulletCount: 0 };

  const blocks: StructuredContentBlock[] = [];
  let bulletCount = 0;

  const pushBullets = (items: StructuredBullet[]) => {
    if (!items.length) return;
    bulletCount += items.length;
    const prev = blocks[blocks.length - 1];
    if (prev && prev.kind === "bullets") {
      prev.items.push(...items);
    } else {
      blocks.push({ kind: "bullets", items });
    }
  };

  // Split by blank lines while respecting fenced code blocks
  const rawParagraphs = trimmed.split(/\n{2,}/);
  let inCodeFence = false;
  let codeBuffer: string[] = [];

  for (const chunk of rawParagraphs) {
    const blockText = chunk.trim();
    if (!blockText) continue;

    if (inCodeFence) {
      codeBuffer.push(blockText);
      if (/```/.test(blockText)) {
        blocks.push({ kind: "markdown", content: codeBuffer.join("\n\n") });
        codeBuffer = [];
        inCodeFence = false;
      }
      continue;
    }

    if (blockText.startsWith("```")) {
      const fenceMatches = blockText.match(/```/g) ?? [];
      if (fenceMatches.length >= 2) {
        blocks.push({ kind: "markdown", content: blockText });
      } else {
        inCodeFence = true;
        codeBuffer = [blockText];
      }
      continue;
    }

    const lines = blockText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    // Preserve Markdown tables intact
    const looksLikeTable =
      lines.length >= 2 &&
      lines[0].includes("|") &&
      /^\|?[\s:-]+\|[\s|:-]*$/.test(lines[1]);
    if (looksLikeTable) {
      blocks.push({ kind: "markdown", content: blockText });
      continue;
    }

    // Handle subheadings (`### Heading` or `#### Heading`)
    if (lines.length === 1 && /^#{3,4}\s+/.test(lines[0])) {
      blocks.push({ kind: "subheading", text: lines[0].replace(/^#{3,4}\s+/, "").trim() });
      continue;
    }

    // Handle leading subheading followed immediately by lines
    let workingLines = lines;
    if (workingLines.length > 1 && /^#{3,4}\s+/.test(workingLines[0])) {
      blocks.push({ kind: "subheading", text: workingLines[0].replace(/^#{3,4}\s+/, "").trim() });
      workingLines = workingLines.slice(1);
    }

    // Explicit bullet / numbered list block
    const isListBlock = workingLines.every((line) => /^(?:[-*•]|\d+[.)])\s+/.test(line));
    if (isListBlock) {
      const items = workingLines.map((line) =>
        splitLeadLabel(line.replace(/^(?:[-*•]|\d+[.)])\s+/, "")),
      );
      pushBullets(items);
      continue;
    }

    // Mixed or multi-line lines where each line is its own sentence or bullet
    const lineBullets: StructuredBullet[] = [];
    for (const line of workingLines) {
      if (/^(?:[-*•]|\d+[.)])\s+/.test(line)) {
        lineBullets.push(splitLeadLabel(line.replace(/^(?:[-*•]|\d+[.)])\s+/, "")));
      } else {
        const sentences = splitParagraphIntoSentences(line);
        for (const s of sentences) {
          lineBullets.push(splitLeadLabel(s));
        }
      }
    }
    pushBullets(lineBullets);
  }

  if (codeBuffer.length > 0) {
    blocks.push({ kind: "markdown", content: codeBuffer.join("\n\n") });
  }

  return { blocks, bulletCount };
}

interface TechnicalSnapshotMetrics {
  currency: "USD" | "HKD";
  prefix: string;
  spot: number | null;
  change1dPct: number | null;
  change1wPct: number | null;
  sma20: number | null;
  sma50: number | null;
  stopOrSupport: number | null;
  stopOrSupportLabel: string;
  supportSecondary: number | null;
  resistance: number | null;
  rsi14: number | null;
  trend: string | null;
  rrRatio: number | null;
}

function buildTechnicalSnapshotMetrics(
  card: SignalCardWithRaw,
  priceLevels: ExtractedPriceLevels | null,
  priceRows: SnapshotRow[],
  techRows: SnapshotRow[],
): TechnicalSnapshotMetrics | null {
  const ticker = asText(card.ticker).toUpperCase();
  const priceRow = findMatchingSnapshotRow(priceRows, ticker);
  const techRow = findMatchingSnapshotRow(techRows, ticker);

  const currency: "USD" | "HKD" =
    priceLevels?.currency ??
    (asText(priceRow?.currency).toUpperCase() === "HKD" || ticker.endsWith(".HK") ? "HKD" : "USD");
  const prefix = currencyPrefixFor(card.ticker, currency);

  const spot =
    priceLevels?.spotPrice ??
    parseFiniteNumber(priceRow?.price) ??
    parseFiniteNumber(priceRow?.current_price) ??
    parseFiniteNumber(techRow?.current_price) ??
    parseFiniteNumber(techRow?.price);

  const change1dPct =
    parseFiniteNumber(priceRow?.change_1d_pct) ?? parseFiniteNumber(techRow?.change_1d_pct);
  const change1wPct =
    parseFiniteNumber(priceRow?.change_1w_pct) ?? parseFiniteNumber(techRow?.change_1w_pct);

  const sma20 =
    priceLevels?.sma20 ??
    parseFiniteNumber(techRow?.sma_20) ??
    parseFiniteNumber(techRow?.sma20);
  const sma50 =
    priceLevels?.sma50 ??
    parseFiniteNumber(techRow?.sma_50) ??
    parseFiniteNumber(techRow?.sma50);

  const invalidation = priceLevels?.invalidationPrice ?? null;
  const support =
    priceLevels?.supportPrice ??
    parseFiniteNumber(techRow?.support_level) ??
    parseFiniteNumber(techRow?.support);
  const stopOrSupport = invalidation ?? support;
  const stopOrSupportLabel =
    invalidation != null && support != null && Math.abs(invalidation - support) > 0.01
      ? `Stop · Sup ${fmtPriceValue(support, prefix)}`
      : invalidation != null
        ? "Invalidation stop"
        : support != null
          ? "Technical support"
          : "Not specified";

  const resistance =
    priceLevels?.resistancePrice ??
    parseFiniteNumber(techRow?.resistance_level) ??
    parseFiniteNumber(techRow?.resistance);

  const rsi14 =
    parseFiniteNumber(techRow?.rsi_14) ??
    parseFiniteNumber(techRow?.rsi) ??
    parseFiniteNumber(techRow?.rsi14);

  const trend = asText(techRow?.trend) || asText(techRow?.macd_signal) || null;

  let rrRatio: number | null = null;
  if (spot != null && stopOrSupport != null && resistance != null) {
    const risk = Math.abs(spot - stopOrSupport);
    const reward = Math.abs(resistance - spot);
    if (risk > 0 && reward > 0) {
      rrRatio = reward / risk;
    }
  }

  const hasAnyMetric =
    spot != null ||
    sma20 != null ||
    sma50 != null ||
    stopOrSupport != null ||
    resistance != null ||
    rsi14 != null;

  if (!hasAnyMetric) return null;

  return {
    currency,
    prefix,
    spot,
    change1dPct,
    change1wPct,
    sma20,
    sma50,
    stopOrSupport,
    stopOrSupportLabel,
    supportSecondary: support,
    resistance,
    rsi14,
    trend,
    rrRatio,
  };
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
  const excerpt = stripInlineMarkupAndSourceTags(src?.quote || src?.summary);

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
            ? "ring-2 ring-[var(--al-gold)] shadow-sm -translate-y-[0.5px]"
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
          className={`not-prose pointer-events-none absolute bottom-full z-50 mb-2 block w-72 max-w-[min(20rem,calc(100vw-2.5rem))] rounded-xl border border-[var(--al-gold)] bg-white p-3 text-left font-sans font-normal tracking-normal opacity-100 shadow-2xl dark:bg-[#161e2e] sm:w-80 ${
            align === "right" ? "right-0" : "left-0"
          }`}
          style={{
            background: "var(--al-surface-elevated)",
            boxShadow: "var(--al-shadow-hover)",
          }}
        >
          <span className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              <ShieldCheck className="size-3 shrink-0" aria-hidden />
              <span>{src ? (matched.verified ? "Verified source" : "Matched source") : "Citation"}</span>
            </span>
            {src?.page_number != null ? (
              <span className="tabular-nums shrink-0 rounded border border-[var(--al-outline)] bg-[var(--al-gray-bg)] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[var(--al-on-surface)]">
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
              style={{ color: "var(--al-on-surface-muted)" }}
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
              Click to inspect source provenance.
            </span>
          ) : null}

          <span
            className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-1.5 text-[10px]"
            style={{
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
          : "prose prose-sm min-w-0 max-w-full break-words [overflow-wrap:anywhere] prose-headings:mt-0 prose-p:leading-6 prose-li:my-1 prose-code:break-words prose-pre:max-w-full prose-pre:overflow-x-auto dark:prose-invert"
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
            const trimmedUrl = url.trim();
            const safeExternal = isSafeHttpCitationUrl(trimmedUrl);
            const safeHash = /^#[a-z0-9_-]+$/i.test(trimmedUrl);
            if (!safeExternal && !safeHash) {
              return (
                <span className="break-words [overflow-wrap:anywhere] font-medium">
                  {linkChildren}
                </span>
              );
            }
            return (
              <a
                href={trimmedUrl}
                {...(safeExternal
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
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
  if (signal === "BULLISH") return <TrendingUp className="size-3.5" aria-hidden />;
  if (signal === "BEARISH") return <TrendingDown className="size-3.5" aria-hidden />;
  return <Gauge className="size-3.5" aria-hidden />;
}

function horizonStanceVariant(stance: string | undefined): PillVariant {
  const upper = (stance ?? "").trim().toUpperCase();
  if (upper === "BUY" || upper === "BULLISH") return "green";
  if (upper === "AVOID" || upper === "SELL" || upper === "BEARISH") return "red";
  return "gray";
}

function deriveTrajectoryLabel(horizons: HorizonMap | null | undefined): string {
  const stances = [
    horizons?.short?.stance,
    horizons?.medium?.stance,
    horizons?.long?.stance,
  ].filter((s): s is string => Boolean(s));
  if (!stances.length) return "Selective / Waiting";
  if (stances.every((s) => s === "BUY")) return "Aligned Bullish";
  if (stances.every((s) => s === "AVOID" || s === "SELL")) return "Defensive Across Horizons";
  if (stances.every((s) => s !== "BUY" && s !== "AVOID" && s !== "SELL")) {
    return "Selective / Hold";
  }
  if (horizons?.short?.stance !== "BUY" && horizons?.long?.stance === "BUY") {
    return "Near-Term Caution · Long-Term Constructive";
  }
  return "Mixed Horizon Stances";
}

function HorizonStanceTable({
  horizons,
  richSources,
  onCitationClick,
  activeLens,
}: {
  horizons: HorizonMap;
  richSources: RichSource[];
  onCitationClick: (label: string) => void;
  activeLens: ProvenanceCategory;
}) {
  const activeEntries = HORIZON_ORDER.flatMap((meta) => {
    const call: HorizonCall | undefined = horizons[meta.key];
    if (!call?.stance) return [];
    return [{ ...meta, call }];
  });

  if (!activeEntries.length) return null;

  const trajectoryLabel = deriveTrajectoryLabel(horizons);

  return (
    <section
      id="horizons"
      data-testid="horizon-stance-section"
      className="al-print-block min-w-0 max-w-full scroll-mt-20 overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
        }}
      >
        <div>
          <div className="al-eyebrow">Multi-Horizon Conviction</div>
          <h2 className="mt-0.5 text-sm font-bold sm:text-base">3-Horizon Stance Table</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill variant="gray" className="normal-case">
            {trajectoryLabel}
          </Pill>
          <span className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
            Not financial advice.
          </span>
        </div>
      </div>

      {/* Mobile Stacked Horizon Cards (< sm) — guaranteed 0px overflow */}
      <div
        data-testid="horizon-stance-mobile-cards"
        className="divide-y sm:hidden print:hidden"
        style={{ borderColor: "var(--al-outline)" }}
      >
        {activeEntries.map(({ key, label, window: winLabel, call }) => {
          const variant = horizonStanceVariant(call.stance);
          const hasConv =
            typeof call.conviction === "number" && Number.isFinite(call.conviction);
          return (
            <div
              key={key}
              data-testid={`horizon-card-${key}`}
              className="space-y-2.5 p-3.5"
            >
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2"
                style={{
                  borderColor: "var(--al-outline)",
                  background: "var(--al-surface)",
                }}
              >
                <div>
                  <div
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Horizon
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <span>{label}</span>
                    <span
                      className="font-mono text-[11px] font-medium"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      ({call.window || winLabel})
                    </span>
                  </div>
                </div>
                <div>
                  <div
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Stance
                  </div>
                  <div className="mt-0.5">
                    <Pill variant={variant}>{stanceLabel(call.stance)}</Pill>
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Conviction
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-foreground">
                    {hasConv ? `${Math.round(call.conviction!)}/5` : "—"}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs leading-5">
                {asText(call.why) ? (
                  <div className="break-words [overflow-wrap:anywhere]">
                    <span className="font-semibold text-foreground">Rationale: </span>
                    <span className="inline">
                      <MarkdownBlock
                        richSources={richSources}
                        onCitationClick={onCitationClick}
                        activeLens={activeLens}
                        className="inline [&_p]:inline [&_p]:m-0"
                      >
                        {formatCitationsMarkdown(call.why ?? "")}
                      </MarkdownBlock>
                    </span>
                  </div>
                ) : null}
                {asText(call.invalidated_if) ? (
                  <div
                    className="break-words [overflow-wrap:anywhere]"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    <span className="font-semibold text-foreground">Invalidation: </span>
                    <span className="inline">
                      <MarkdownBlock
                        richSources={richSources}
                        onCitationClick={onCitationClick}
                        activeLens={activeLens}
                        className="inline [&_p]:inline [&_p]:m-0"
                      >
                        {formatCitationsMarkdown(call.invalidated_if ?? "")}
                      </MarkdownBlock>
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Institutional Table (>= sm & print) */}
      <div
        data-testid="horizon-stance-desktop-table"
        className="hidden overflow-x-auto sm:block print:block"
      >
        <table className="w-full min-w-[640px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b text-[11px] uppercase tracking-wider"
              style={{
                borderColor: "var(--al-outline)",
                color: "var(--al-on-surface-muted)",
              }}
            >
              <th className="px-4 py-2.5 font-semibold">Horizon</th>
              <th className="px-3 py-2.5 font-semibold">Stance</th>
              <th className="px-3 py-2.5 font-semibold">Conviction</th>
              <th className="px-3 py-2.5 font-semibold">Rationale</th>
              <th className="px-4 py-2.5 font-semibold">Invalidation</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
            {activeEntries.map(({ key, label, window: winLabel, call }) => {
              const variant = horizonStanceVariant(call.stance);
              const hasConv =
                typeof call.conviction === "number" && Number.isFinite(call.conviction);
              const pipSignal =
                variant === "green" ? "BULLISH" : variant === "red" ? "BEARISH" : "NEUTRAL";

              return (
                <tr key={key} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="font-semibold text-foreground">{label}</div>
                    <div
                      className="mt-0.5 font-mono text-[11px]"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {call.window || winLabel}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <Pill variant={variant}>{stanceLabel(call.stance)}</Pill>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {hasConv ? (
                      <div className="flex flex-col gap-1">
                        <span className="font-mono font-semibold tabular-nums text-foreground">
                          {Math.round(call.conviction!)}/5
                        </span>
                        <ConvictionPips
                          conviction={call.conviction}
                          signal={pipSignal}
                          size="sm"
                          showLabel={false}
                        />
                      </div>
                    ) : (
                      <span style={{ color: "var(--al-on-surface-muted)" }}>—</span>
                    )}
                  </td>
                  <td className="max-w-[340px] px-3 py-3 leading-5 text-foreground">
                    {asText(call.why) ? (
                      <MarkdownBlock
                        richSources={richSources}
                        onCitationClick={onCitationClick}
                        activeLens={activeLens}
                        className="text-xs leading-5 [&_p]:m-0"
                      >
                        {formatCitationsMarkdown(call.why ?? "")}
                      </MarkdownBlock>
                    ) : (
                      <span style={{ color: "var(--al-on-surface-muted)" }}>—</span>
                    )}
                  </td>
                  <td
                    className="max-w-[260px] px-4 py-3 leading-5"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {asText(call.invalidated_if) ? (
                      <MarkdownBlock
                        richSources={richSources}
                        onCitationClick={onCitationClick}
                        activeLens={activeLens}
                        className="text-xs leading-5 [&_p]:m-0"
                      >
                        {formatCitationsMarkdown(call.invalidated_if ?? "")}
                      </MarkdownBlock>
                    ) : (
                      <span>—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PriceTechnicalSnapshotStrip({
  ticker,
  signal,
  metrics,
  priceLevels,
  hasPriceLevels,
}: {
  ticker: string;
  signal: Signal;
  metrics: TechnicalSnapshotMetrics;
  priceLevels: ExtractedPriceLevels | null;
  hasPriceLevels: boolean;
}) {
  const sma20Delta =
    metrics.spot != null && metrics.sma20 != null && metrics.sma20 > 0
      ? ((metrics.spot - metrics.sma20) / metrics.sma20) * 100
      : null;
  const sma50Delta =
    metrics.spot != null && metrics.sma50 != null && metrics.sma50 > 0
      ? ((metrics.spot - metrics.sma50) / metrics.sma50) * 100
      : null;
  const stopDelta =
    metrics.spot != null && metrics.stopOrSupport != null && metrics.spot > 0
      ? ((metrics.stopOrSupport - metrics.spot) / metrics.spot) * 100
      : null;
  const resDelta =
    metrics.spot != null && metrics.resistance != null && metrics.spot > 0
      ? ((metrics.resistance - metrics.spot) / metrics.spot) * 100
      : null;

  const rsiStatus =
    metrics.rsi14 == null
      ? "Not reported"
      : metrics.rsi14 >= 70
        ? "Overbought (≥70)"
        : metrics.rsi14 <= 30
          ? "Oversold (≤30)"
          : "Neutral zone";

  const cells: Array<{
    key: string;
    label: string;
    value: string;
    sub: string;
    subStyle?: React.CSSProperties;
  }> = [
    {
      key: "spot",
      label: "Spot",
      value: fmtPriceValue(metrics.spot, metrics.prefix),
      sub:
        metrics.change1dPct != null
          ? `${fmtSignedPct(metrics.change1dPct)} (1d)`
          : metrics.change1wPct != null
            ? `${fmtSignedPct(metrics.change1wPct)} (1w)`
            : `${metrics.currency} spot`,
      subStyle: signedReturnStyle(metrics.change1dPct ?? metrics.change1wPct),
    },
    {
      key: "sma20",
      label: "20d SMA",
      value: fmtPriceValue(metrics.sma20, metrics.prefix),
      sub:
        sma20Delta != null
          ? `${fmtSignedPct(sma20Delta)} vs spot`
          : "Short trend line",
    },
    {
      key: "sma50",
      label: "50d SMA",
      value: fmtPriceValue(metrics.sma50, metrics.prefix),
      sub:
        sma50Delta != null
          ? `${fmtSignedPct(sma50Delta)} vs spot`
          : "Medium trend line",
    },
    {
      key: "support-stop",
      label: "Support / Stop",
      value: fmtPriceValue(metrics.stopOrSupport, metrics.prefix),
      sub:
        stopDelta != null
          ? `${fmtSignedPct(stopDelta)} · ${metrics.stopOrSupportLabel}`
          : metrics.stopOrSupportLabel,
    },
    {
      key: "resistance",
      label: "Resistance",
      value: fmtPriceValue(metrics.resistance, metrics.prefix),
      sub:
        resDelta != null
          ? `${fmtSignedPct(resDelta)}${metrics.rrRatio != null ? ` · ${metrics.rrRatio.toFixed(1)}:1 R:R` : ""}`
          : "Upper level",
    },
    {
      key: "rsi14",
      label: "RSI (14)",
      value: metrics.rsi14 != null ? metrics.rsi14.toFixed(1) : "—",
      sub: rsiStatus,
    },
  ];

  return (
    <section
      id="price-technicals"
      data-testid="price-technical-strip"
      className="al-print-block min-w-0 max-w-full scroll-mt-20 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
        }}
      >
        <div>
          <div className="al-eyebrow">Market &amp; Technical Levels</div>
          <h2 className="mt-0.5 text-sm font-bold sm:text-base">
            Price &amp; Technical Snapshot
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill variant="gray">{metrics.currency}</Pill>
          {metrics.trend ? <Pill variant="gray">{metrics.trend}</Pill> : null}
          {metrics.rrRatio != null ? (
            <Pill variant="gray">R:R {metrics.rrRatio.toFixed(1)}:1</Pill>
          ) : null}
        </div>
      </div>

      {/* Crisp 6-Cell Tabular Strip */}
      <div
        role="region"
        aria-label="Key price and technical snapshot"
        className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-3 lg:grid-cols-6 sm:px-5"
      >
        {cells.map((cell) => (
          <div
            key={cell.key}
            data-testid={`tech-cell-${cell.key}`}
            className="min-w-0 rounded-xl border px-3 py-2.5"
            style={{
              borderColor: "var(--al-outline)",
              background: "var(--al-surface)",
            }}
          >
            <div
              className="text-[10px] font-bold uppercase tracking-wider"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {cell.label}
            </div>
            <div className="mt-1 truncate font-mono text-sm font-bold tabular-nums text-foreground">
              {cell.value}
            </div>
            <div
              className="mt-0.5 truncate text-[11px] leading-4 tabular-nums"
              style={cell.subStyle ?? { color: "var(--al-on-surface-muted)" }}
              title={cell.sub}
            >
              {cell.sub}
            </div>
          </div>
        ))}
      </div>

      {hasPriceLevels && priceLevels ? (
        <div
          className="border-t px-4 py-3 sm:px-5"
          style={{ borderColor: "var(--al-outline)" }}
        >
          <PriceLevelRuler
            ticker={ticker}
            currency={priceLevels.currency}
            spotPrice={priceLevels.spotPrice}
            sma20={priceLevels.sma20}
            sma50={priceLevels.sma50}
            invalidationPrice={priceLevels.invalidationPrice}
            supportPrice={priceLevels.supportPrice}
            resistancePrice={priceLevels.resistancePrice}
            week52Low={priceLevels.week52Low}
            week52High={priceLevels.week52High}
            signal={signal}
          />
        </div>
      ) : null}
    </section>
  );
}

function SupplyChainRippleStrip({ card }: { card: SignalCard }) {
  const items = (card.supply_chain_impact ?? [])
    .map((item) => normalizeSupplyChainItem(item as SupplyChainImpactLike))
    .filter((item, idx, arr) => {
      if (isNoisySupplyChainEntity(item.ticker)) return false;
      const sym = item.ticker.trim().toUpperCase();
      return arr.findIndex((other) => other.ticker.trim().toUpperCase() === sym) === idx;
    });
  if (!items.length) return null;

  return (
    <section
      id="supply-chain"
      className="al-print-block min-w-0 max-w-full scroll-mt-20 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
        }}
      >
        <div className="flex items-center gap-2">
          <Workflow className="size-4 shrink-0 text-[var(--al-on-surface-muted)]" aria-hidden />
          <div>
            <div className="al-eyebrow">Second-Order Exposure</div>
            <h2 className="mt-0.5 text-sm font-bold sm:text-base">Supply-Chain Ripple</h2>
          </div>
        </div>
        <Pill variant="gray">{items.length} linked</Pill>
      </div>
      <div className="grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3 sm:px-5">
        {items.slice(0, 6).map((item) => {
          const pillVariant: PillVariant =
            item.direction === "▲" ? "green" : item.direction === "▼" ? "red" : "gray";
          return (
            <Link
              key={`${item.ticker}-${item.direction}`}
              href={`/tickers?ticker=${encodeURIComponent(item.ticker)}`}
              className="al-row-interactive group flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface)",
              }}
            >
              <Pill variant={pillVariant} className="shrink-0 font-mono">
                {item.direction} {item.ticker}
              </Pill>
              <span
                className="min-w-0 flex-1 break-words text-xs leading-5"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {item.reason || "Linked supply-chain exposure."}
              </span>
              <ArrowUpRight
                className="mt-0.5 size-3.5 shrink-0 opacity-45 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                style={{ color: "var(--al-on-surface-muted)" }}
                aria-hidden
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function PredictionsAuditTable({
  predictions,
  defaultPrefix,
}: {
  predictions: Prediction[];
  defaultPrefix: string;
}) {
  if (!predictions.length) return null;

  return (
    <section
      id="predictions-audit"
      className="al-print-block min-w-0 max-w-full scroll-mt-20 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
        }}
      >
        <div>
          <div className="al-eyebrow">Outcome Tracking</div>
          <h2 className="mt-0.5 text-sm font-bold sm:text-base">5-Trading-Day Realized Calls</h2>
        </div>
        <Pill variant="gray">{predictions.length} {predictions.length === 1 ? "call" : "calls"}</Pill>
      </div>

      {/* Mobile Cards (< sm) */}
      <div className="divide-y sm:hidden print:hidden" style={{ borderColor: "var(--al-outline)" }}>
        {predictions.map((prediction) => {
          const direction = (prediction.ai_direction ?? "NEUTRAL").toUpperCase() as Signal;
          const dirVariant = SIGNAL_VARIANT[direction] ?? "gray";
          const prefix = currencyPrefixFor(prediction.ticker, defaultPrefix === "HK$" ? "HKD" : "USD");
          const actualPct =
            prediction.actual_change_1w ??
            (prediction.price_at_report != null &&
            prediction.price_1w_later != null &&
            prediction.price_at_report > 0
              ? ((prediction.price_1w_later - prediction.price_at_report) /
                  prediction.price_at_report) *
                100
              : null);
          const resultMeta =
            prediction.prediction_correct == null
              ? { label: "Pending", variant: "gray" as PillVariant }
              : prediction.prediction_correct
                ? { label: "Correct", variant: "green" as PillVariant }
                : { label: "Missed", variant: "red" as PillVariant };

          return (
            <div key={prediction.id} className="space-y-2 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold">{prediction.ticker}</span>
                <div className="flex items-center gap-1.5">
                  <Pill variant={dirVariant}>{direction.toLowerCase()}</Pill>
                  <Pill variant={resultMeta.variant}>{resultMeta.label}</Pill>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                <span style={{ color: "var(--al-on-surface-muted)" }}>
                  {fmtPriceValue(prediction.price_at_report, prefix)} →{" "}
                  {prediction.price_1w_later != null
                    ? fmtPriceValue(prediction.price_1w_later, prefix)
                    : "Awaiting"}
                </span>
                <span className="font-bold" style={signedReturnStyle(actualPct)}>
                  {actualPct != null ? fmtSignedPct(actualPct) : "Pending"}
                </span>
              </div>
              {prediction.ai_reasoning ? (
                <p className="leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                  {prediction.ai_reasoning}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Desktop Table (>= sm & print) */}
      <div className="hidden overflow-x-auto sm:block print:block">
        <table className="w-full min-w-[640px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b text-[11px] uppercase tracking-wider"
              style={{
                borderColor: "var(--al-outline)",
                color: "var(--al-on-surface-muted)",
              }}
            >
              <th className="px-4 py-2.5 font-semibold">Ticker</th>
              <th className="px-3 py-2.5 font-semibold">Direction</th>
              <th className="px-3 py-2.5 font-semibold">Entry → 5d</th>
              <th className="px-3 py-2.5 font-semibold">Realized</th>
              <th className="px-3 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5 font-semibold">Expected Move &amp; Note</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
            {predictions.map((prediction) => {
              const direction = (prediction.ai_direction ?? "NEUTRAL").toUpperCase() as Signal;
              const dirVariant = SIGNAL_VARIANT[direction] ?? "gray";
              const prefix = currencyPrefixFor(
                prediction.ticker,
                defaultPrefix === "HK$" ? "HKD" : "USD",
              );
              const actualPct =
                prediction.actual_change_1w ??
                (prediction.price_at_report != null &&
                prediction.price_1w_later != null &&
                prediction.price_at_report > 0
                  ? ((prediction.price_1w_later - prediction.price_at_report) /
                      prediction.price_at_report) *
                    100
                  : null);
              const resultMeta =
                prediction.prediction_correct == null
                  ? { label: "Pending", variant: "gray" as PillVariant }
                  : prediction.prediction_correct
                    ? { label: "Correct", variant: "green" as PillVariant }
                    : { label: "Missed", variant: "red" as PillVariant };

              return (
                <tr key={prediction.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-foreground">
                    {prediction.ticker}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <Pill variant={dirVariant}>{direction.toLowerCase()}</Pill>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-foreground">
                    {fmtPriceValue(prediction.price_at_report, prefix)} →{" "}
                    {prediction.price_1w_later != null
                      ? fmtPriceValue(prediction.price_1w_later, prefix)
                      : "Awaiting"}
                  </td>
                  <td
                    className="whitespace-nowrap px-3 py-3 font-mono font-bold tabular-nums"
                    style={signedReturnStyle(actualPct)}
                  >
                    {actualPct != null ? fmtSignedPct(actualPct) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <Pill variant={resultMeta.variant}>{resultMeta.label}</Pill>
                  </td>
                  <td className="max-w-[320px] px-4 py-3 leading-5">
                    {prediction.ai_predicted_change ? (
                      <div className="font-semibold text-foreground">
                        Expected: {prediction.ai_predicted_change}
                      </div>
                    ) : null}
                    {prediction.ai_reasoning ? (
                      <div style={{ color: "var(--al-on-surface-muted)" }}>
                        {prediction.ai_reasoning}
                      </div>
                    ) : null}
                    {prediction.ai_risk ? (
                      <div
                        className="mt-1 flex items-start gap-1.5 text-[11px]"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
                        <span>{prediction.ai_risk}</span>
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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

  const visibleClaims = claims.filter((claim) => {
    if (effectiveFilter === "verified") return claim.verified;
    if (effectiveFilter === "flagged") return !claim.verified;
    return true;
  });

  return (
    <section
      id="numerical-claims"
      className="al-print-block min-w-0 max-w-full scroll-mt-20 space-y-4 overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Verification Audit</div>
          <h2 className="mt-0.5 text-sm font-bold sm:text-base">Numerical Claim Ledger</h2>
        </div>
        <Pill variant="gray">
          {verifiedCount}/{claims.length} verified ({passRatePct}%)
        </Pill>
      </div>

      {/* Verification Pass-Rate Bar — restrained neutral slate */}
      <div
        className="space-y-1.5 rounded-xl border p-3"
        style={{
          borderColor: "var(--al-outline)",
          backgroundColor: "var(--al-surface)",
        }}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--al-on-surface)]">
            Programmatic audit pass rate
          </span>
          <span className="tabular-nums font-mono font-bold text-foreground">
            {verifiedCount}/{claims.length} · {passRatePct}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Numerical claim verification pass rate"
          aria-valuemin={0}
          aria-valuemax={claims.length}
          aria-valuenow={verifiedCount}
          className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
        >
          <div
            className="al-bar-fill-smooth h-full rounded-full"
            style={{ width: `${passRatePct}%`, backgroundColor: "var(--al-on-surface)" }}
          />
        </div>
      </div>

      {showFilters ? (
        <div
          className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden"
          role="group"
          aria-label="Filter numerical claims"
        >
          <button
            type="button"
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              effectiveFilter === "all"
                ? ACTIVE_GOLD_PILL_CLASSES
                : INACTIVE_PILL_CLASSES,
            )}
            aria-pressed={effectiveFilter === "all"}
            data-active={effectiveFilter === "all" ? "true" : "false"}
            onClick={() => setClaimFilter("all")}
          >
            All ({claims.length})
          </button>
          <button
            type="button"
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              effectiveFilter === "verified"
                ? ACTIVE_GOLD_PILL_CLASSES
                : INACTIVE_PILL_CLASSES,
            )}
            aria-pressed={effectiveFilter === "verified"}
            data-active={effectiveFilter === "verified" ? "true" : "false"}
            onClick={() => setClaimFilter("verified")}
          >
            <CheckCircle2 className="size-3.5" aria-hidden />
            Verified ({verifiedCount})
          </button>
          <button
            type="button"
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              effectiveFilter === "flagged"
                ? ACTIVE_GOLD_PILL_CLASSES
                : INACTIVE_PILL_CLASSES,
            )}
            aria-pressed={effectiveFilter === "flagged"}
            data-active={effectiveFilter === "flagged" ? "true" : "false"}
            onClick={() => setClaimFilter("flagged")}
          >
            <AlertTriangle className="size-3.5" aria-hidden />
            Flagged ({flaggedCount})
          </button>
        </div>
      ) : null}

      <div className="divide-y rounded-xl border" style={{ borderColor: "var(--al-outline)", background: "var(--al-surface)" }}>
        {visibleClaims.map((claim, index) => (
          <div
            key={`${claim.claim}-${index}`}
            className="grid min-w-0 gap-2 px-3.5 py-2.5 sm:grid-cols-[20px_1fr_auto] sm:items-start"
          >
            {claim.verified ? (
              <CheckCircle2 className="mt-0.5 size-4 text-[var(--al-on-surface-muted)]" aria-hidden />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 text-[var(--al-on-surface-muted)]" aria-hidden />
            )}
            <div className="min-w-0 break-words text-xs leading-5 sm:text-[13px]">
              <div className="text-foreground">{claim.claim}</div>
              {claim.source ? (
                <div className="mt-0.5 break-words text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
                  {claim.source}
                </div>
              ) : null}
            </div>
            <Pill variant="gray" className="self-start">
              {claim.verified ? "verified" : "flagged"}
            </Pill>
          </div>
        ))}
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
      className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2.5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 pr-0.5">
          <SlidersHorizontal
            className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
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
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              activeLens === "all"
                ? ACTIVE_GOLD_PILL_CLASSES
                : INACTIVE_PILL_CLASSES,
            )}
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
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isActive ? ACTIVE_GOLD_PILL_CLASSES : INACTIVE_PILL_CLASSES,
                )}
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
      className="al-print-block min-w-0 max-w-full scroll-mt-20 space-y-4 overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Verified Source Pack</div>
          <h2 className="mt-0.5 text-sm font-bold sm:text-base">
            Filings, news &amp; retrieved evidence
          </h2>
        </div>
        <Pill variant="gray">
          {activeLens === "all"
            ? `${richSources.length} grounded sources`
            : `${matchingSources.length}/${richSources.length} ${LENS_LABELS[activeLens].toLowerCase()}`}
        </Pill>
      </div>

      {activeLens !== "all" ? (
        <div
          role="status"
          className="al-print-hide flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs print:hidden"
          style={{
            borderColor: "var(--al-outline)",
            backgroundColor: "var(--al-surface)",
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
              className="cursor-pointer rounded-sm font-semibold text-foreground underline decoration-[var(--al-on-surface-muted)] underline-offset-2 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              Clear lens
            </button>
          </div>
          <Pill variant="gray">{LENS_LABELS[activeLens]}</Pill>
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
          const snippet = stripInlineMarkupAndSourceTags(source.quote || source.summary);
          const safeExternalUrl = isSafeHttpCitationUrl(source.url)
            ? source.url.trim()
            : null;
          return (
            <article
              key={`${source.id ?? source.url}-${originalIndex}`}
              className={cn(
                "al-card-interactive al-print-block flex min-w-0 max-w-full flex-col justify-between overflow-hidden rounded-xl border p-3.5",
                activeLens !== "all"
                  ? "border-[var(--al-gold)]"
                  : "border-[var(--al-outline)]",
              )}
              style={{
                background: "var(--al-surface)",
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
                      <Pill variant="gray">{source.retrieval_method.replaceAll("_", " ")}</Pill>
                    ) : null}
                    {source.page_number != null ? (
                      <span className="rounded border border-[var(--al-outline)] bg-[var(--al-gray-bg)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-foreground">
                        p. {source.page_number}
                      </span>
                    ) : null}
                  </div>
                  {safeExternalUrl ? (
                    <a
                      href={safeExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="al-print-hide shrink-0 rounded-md p-1 hover:bg-slate-100 dark:hover:bg-[#1e293b] print:hidden"
                      style={{ color: "var(--al-on-surface-muted)" }}
                      aria-label={`Open ${source.title}`}
                    >
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  ) : null}
                </div>

                <h3 className="mt-2 break-words text-xs font-bold leading-5 sm:text-sm">
                  {source.title || source.domain || `Source ${originalIndex + 1}`}
                </h3>

                {source.section_path ? (
                  <p
                    className="mt-1 flex min-w-0 items-center gap-1 text-[11px] font-medium"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    <BookOpen className="size-3 shrink-0" aria-hidden />
                    <span className="truncate">{source.section_path}</span>
                  </p>
                ) : null}

                {snippet ? (
                  <p
                    className="mt-1.5 line-clamp-2 break-words text-xs leading-5"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {snippet}
                  </p>
                ) : null}
              </div>

              <div
                className="mt-2.5 flex min-w-0 items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-2 text-[11px]"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                <span className="truncate font-mono">
                  {source.domain || source.source_type || "evidence"}
                </span>
                <span className="al-print-hide shrink-0 font-semibold text-foreground print:hidden">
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
  const [memoView, setMemoView] = useState<"compact" | "prose">("compact");
  const [isFocusWidth, setIsFocusWidth] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});
  const [activeMemoSectionSelection, setActiveMemoSectionSelection] = useState<{
    cardId: number;
    idx: number;
  }>({ cardId, idx: 0 });
  const [copiedBrief, setCopiedBrief] = useState(false);
  const copyBriefTimerRef = useRef<number | null>(null);
  const [loggedPlanKey, setLoggedPlanKey] = useState<string | null>(null);
  const logPlanTimerRef = useRef<number | null>(null);
  const [savedNoteKey, setSavedNoteKey] = useState<string | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);
  const [buyCheckCardId, setBuyCheckCardId] = useState<number | null>(null);

  const allLevelAlerts = useLevelAlerts();
  const journalEntries = useTradeJournal();
  const portfolioState = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();

  useEffect(() => {
    return () => {
      if (copyBriefTimerRef.current != null) {
        window.clearTimeout(copyBriefTimerRef.current);
      }
      if (logPlanTimerRef.current != null) {
        window.clearTimeout(logPlanTimerRef.current);
      }
      if (saveNoteTimerRef.current != null) {
        window.clearTimeout(saveNoteTimerRef.current);
      }
    };
  }, []);

  const { data: rawCard, isLoading, isError } = useQuery({
    queryKey: ["signal", cardId],
    queryFn: () => api.fetchSignalCard(cardId),
    enabled: !Number.isNaN(cardId),
  });

  const { data: predictions } = useQuery({
    queryKey: ["signal-predictions", cardId],
    queryFn: () => api.fetchSignalPredictions(cardId),
    enabled: !Number.isNaN(cardId),
  });

  const { data: agents } = useQuery({
    queryKey: ["agents"],
    queryFn: fetchAgentsSafely,
    enabled: Boolean(rawCard),
    staleTime: 60_000,
    retry: false,
  });

  const { data: siblingSignals } = useQuery({
    queryKey: ["signal-siblings", rawCard?.ticker?.toUpperCase() ?? ""],
    queryFn: () => fetchSiblingSignalsSafely(rawCard?.ticker ?? ""),
    enabled: Boolean(rawCard?.ticker),
    staleTime: 30_000,
    retry: false,
  });

  const extendedCard = rawCard as SignalCardWithRaw | undefined;

  const { priceRows, technicalRows, normalizedCard } = useMemo(() => {
    if (!extendedCard) {
      return { priceRows: [] as SnapshotRow[], technicalRows: [] as SnapshotRow[], normalizedCard: undefined };
    }
    const rawPrices = Array.isArray(extendedCard.raw_pipeline_state?.prices)
      ? extendedCard.raw_pipeline_state.prices
      : [];
    const rawTechnicals = Array.isArray(extendedCard.raw_pipeline_state?.technicals)
      ? extendedCard.raw_pipeline_state.technicals
      : [];
    const prices = extendedCard.price_snapshot?.length
      ? extendedCard.price_snapshot
      : extendedCard.prices_snapshot?.length
        ? extendedCard.prices_snapshot
        : rawPrices;
    const technicals = extendedCard.technical_snapshot?.length
      ? extendedCard.technical_snapshot
      : extendedCard.technicals_snapshot?.length
        ? extendedCard.technicals_snapshot
        : rawTechnicals;

    const hydrated: SignalCardWithRaw = {
      ...extendedCard,
      price_snapshot: prices.length ? prices : extendedCard.price_snapshot,
      technical_snapshot: technicals.length ? technicals : extendedCard.technical_snapshot,
    };
    return { priceRows: prices, technicalRows: technicals, normalizedCard: hydrated };
  }, [extendedCard]);

  const card = normalizedCard;

  const agentNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const agent of agents ?? []) {
      map.set(agent.id, agent.name);
    }
    return map;
  }, [agents]);

  const agentName = useMemo(() => {
    if (!card || card.agent_id == null) return null;
    return agentNameById.get(card.agent_id) ?? null;
  }, [agentNameById, card]);

  const siblingDeskCards = useMemo(() => {
    if (!card) return [];
    return deduplicateSiblingDeskCards(card, siblingSignals ?? [], agentNameById);
  }, [agentNameById, card, siblingSignals]);

  const parsed = useMemo(() => {
    const resolved = resolveSignalDetailThesis(card);
    return {
      analysis: resolved.analysis,
      thesis: resolved.thesis,
      sanitizedThesis: resolved.sanitizedThesis,
      sections: parseMemoSections(resolved.analysis),
    };
  }, [card]);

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
  const hasPriceLevels = hasRenderablePriceLevels(priceLevels);

  const techSnapshot = useMemo(
    () =>
      card ? buildTechnicalSnapshotMetrics(card, priceLevels, priceRows, technicalRows) : null,
    [card, priceLevels, priceRows, technicalRows],
  );

  const normalizedTicker = card?.ticker ? normalizePortfolioTicker(card.ticker) : "";
  const canonicalTickerKey = useMemo(
    () => (normalizedTicker ? canonicalizeDeskTicker(normalizedTicker) : ""),
    [normalizedTicker],
  );
  const canonicalCardTicker = canonicalTickerKey;

  const comparePeerTicker = useMemo(
    () =>
      resolveComparePeerTicker(
        canonicalCardTicker,
        portfolioState.holdings,
        pinnedTickers,
      ),
    [canonicalCardTicker, portfolioState.holdings, pinnedTickers],
  );

  const hasBuyCheckSpot =
    card != null &&
    priceLevels?.spotPrice != null &&
    Number.isFinite(priceLevels.spotPrice) &&
    priceLevels.spotPrice > 0;

  const isBuyCheckOpen = Boolean(
    buyCheckCardId != null &&
      card != null &&
      buyCheckCardId === card.id &&
      hasBuyCheckSpot,
  );

  const ownedHolding = useMemo(() => {
    if (!normalizedTicker) return null;
    const exactMatch = portfolioState.holdings.find(
      (holding) =>
        normalizePortfolioTicker(holding.ticker) === normalizedTicker &&
        Number.isFinite(holding.shares) &&
        holding.shares > 0,
    );
    if (exactMatch) return exactMatch;
    if (!canonicalTickerKey) return null;
    return (
      portfolioState.holdings.find(
        (holding) =>
          canonicalizeDeskTicker(holding.ticker) === canonicalTickerKey &&
          Number.isFinite(holding.shares) &&
          holding.shares > 0,
      ) ?? null
    );
  }, [portfolioState.holdings, normalizedTicker, canonicalTickerKey]);

  const isPinned = Boolean(
    normalizedTicker && pinnedTickers.includes(normalizedTicker),
  );

  const reviewedTargetTicker = useMemo(
    () => canonicalizeInspectTicker(card?.ticker ?? ""),
    [card?.ticker],
  );

  const matchingReviewedKeys = useMemo(() => {
    if (!reviewedTargetTicker) return [] as string[];
    const matches: string[] = [];
    for (const raw of reviewedTickers) {
      if (canonicalizeInspectTicker(raw) === reviewedTargetTicker) {
        matches.push(raw);
      }
    }
    return matches;
  }, [reviewedTickers, reviewedTargetTicker]);

  const isReviewedToday = matchingReviewedKeys.length > 0;

  const executionLevels = useMemo(() => {
    if (!card || !normalizedTicker) return null;
    const spot = isPositiveFinite(priceLevels?.spotPrice)
      ? priceLevels.spotPrice
      : isPositiveFinite(techSnapshot?.spot)
        ? techSnapshot.spot
        : null;
    const sma20 = isPositiveFinite(priceLevels?.sma20)
      ? priceLevels.sma20
      : isPositiveFinite(techSnapshot?.sma20)
        ? techSnapshot.sma20
        : null;
    const stop =
      (isPositiveFinite(priceLevels?.invalidationPrice)
        ? priceLevels.invalidationPrice
        : null) ??
      (isPositiveFinite(priceLevels?.supportPrice)
        ? priceLevels.supportPrice
        : null) ??
      (isPositiveFinite(techSnapshot?.stopOrSupport)
        ? techSnapshot.stopOrSupport
        : null) ??
      (isPositiveFinite(spot) &&
      isPositiveFinite(priceLevels?.sma50) &&
      priceLevels.sma50 < spot
        ? priceLevels.sma50
        : null);
    const resistance = isPositiveFinite(priceLevels?.resistancePrice)
      ? priceLevels.resistancePrice
      : isPositiveFinite(techSnapshot?.resistance)
        ? techSnapshot.resistance
        : null;
    const currency: "USD" | "HKD" =
      priceLevels?.currency ??
      techSnapshot?.currency ??
      (normalizedTicker.endsWith(".HK") ? "HKD" : "USD");
    const currencyPrefix = currency === "HKD" ? "HK$" : "$";
    const entryPrice = isPositiveFinite(spot)
      ? isPositiveFinite(sma20) && sma20 < spot
        ? sma20
        : round2(spot * 0.99)
      : 0;
    const entryLabel =
      isPositiveFinite(spot) && isPositiveFinite(sma20) && sma20 < spot
        ? "20d SMA"
        : "Pullback -1%";

    return {
      currency,
      currencyPrefix,
      spot,
      sma20,
      stop,
      resistance,
      entryPrice,
      entryLabel,
    };
  }, [card, normalizedTicker, priceLevels, techSnapshot]);

  const tickerAlerts = useMemo(
    () =>
      normalizedTicker
        ? allLevelAlerts.filter(
            (rule) => rule.ticker.trim().toUpperCase() === normalizedTicker,
          )
        : [],
    [allLevelAlerts, normalizedTicker],
  );
  const isAlertsArmed = tickerAlerts.length > 0;
  const hasAlertableLevels = Boolean(
    executionLevels &&
      (isPositiveFinite(executionLevels.spot) ||
        isPositiveFinite(executionLevels.stop) ||
        isPositiveFinite(executionLevels.resistance)),
  );

  const activeTickerJournalCount = useMemo(() => {
    if (!normalizedTicker) return 0;
    let count = 0;
    for (const entry of journalEntries) {
      if (
        entry.ticker.trim().toUpperCase() === normalizedTicker &&
        (entry.status === "planned" || entry.status === "open")
      ) {
        count += 1;
      }
    }
    return count;
  }, [journalEntries, normalizedTicker]);
  const hasActiveJournalPlan = activeTickerJournalCount > 0;

  const tradePlanDraft = useMemo(() => {
    if (!card || !normalizedTicker || !executionLevels) return null;
    return computePulseTradePlanDraft({
      ticker: normalizedTicker,
      consensusSignal: card.signal,
      priceLevels: {
        spot: executionLevels.spot,
        stop: executionLevels.stop,
        resistance: executionLevels.resistance,
        currency: executionLevels.currency,
      },
      savedPrefs: readPulseTradeSizerPrefs(),
    });
  }, [card, normalizedTicker, executionLevels]);

  const structuredSections = useMemo(() => {
    const baseSections = parsed.sections.length
      ? parsed.sections
      : parsed.analysis
        ? [{ heading: "Analysis", content: parsed.analysis }]
        : [];
    return baseSections.map((sec) => ({
      ...sec,
      structured: parseSectionIntoStructuredBlocks(sec.content),
    }));
  }, [parsed.analysis, parsed.sections]);

  const memoTocItems = useMemo(
    () =>
      structuredSections.map((sec, idx) => ({
        idx,
        number: String(idx + 1).padStart(2, "0"),
        heading: sec.heading,
        shortTitle: formatMemoTocShortTitle(sec.heading),
      })),
    [structuredSections],
  );

  const resolvedActiveMemoSectionIdx =
    activeMemoSectionSelection.cardId === cardId &&
    activeMemoSectionSelection.idx >= 0 &&
    activeMemoSectionSelection.idx < structuredSections.length
      ? activeMemoSectionSelection.idx
      : 0;

  const allSectionsCollapsed = useMemo(
    () =>
      structuredSections.length > 0 &&
      structuredSections.every((_, idx) =>
        Boolean(collapsedSections[`${cardId}:${idx}`]),
      ),
    [cardId, collapsedSections, structuredSections],
  );

  const handleToggleFocusWidth = useCallback(() => {
    playDeskSound("tick");
    setIsFocusWidth((prev) => !prev);
  }, []);

  const handleToggleCollapseAll = useCallback(() => {
    if (structuredSections.length < 2) return;
    playDeskSound("tick");
    setCollapsedSections((prev) => {
      const currentlyAllCollapsed = structuredSections.every((_, idx) =>
        Boolean(prev[`${cardId}:${idx}`]),
      );
      const next = { ...prev };
      if (currentlyAllCollapsed) {
        for (let idx = 0; idx < structuredSections.length; idx += 1) {
          delete next[`${cardId}:${idx}`];
        }
      } else {
        for (let idx = 0; idx < structuredSections.length; idx += 1) {
          next[`${cardId}:${idx}`] = true;
        }
      }
      return next;
    });
  }, [cardId, structuredSections]);

  const handleToggleSection = useCallback(
    (idx: number) => {
      playDeskSound("tick");
      const scopedKey = `${cardId}:${idx}`;
      setCollapsedSections((prev) => {
        const next = { ...prev };
        if (next[scopedKey]) {
          delete next[scopedKey];
        } else {
          next[scopedKey] = true;
        }
        return next;
      });
    },
    [cardId],
  );

  const handleSelectMemoView = useCallback(
    (nextMode: "compact" | "prose") => {
      if (nextMode === memoView) return;
      playDeskSound("tick");
      setMemoView(nextMode);
    },
    [memoView],
  );

  const handleJumpToMemoSection = useCallback(
    (idx: number) => {
      playDeskSound("tick");
      setActiveMemoSectionSelection({ cardId, idx });
      setCollapsedSections((prev) => {
        const scopedKey = `${cardId}:${idx}`;
        if (!prev[scopedKey]) return prev;
        const next = { ...prev };
        delete next[scopedKey];
        return next;
      });
      if (typeof document === "undefined") return;
      const target = document.getElementById(`signal-section-${idx}`);
      if (target && typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [cardId],
  );

  const quickJumpItems = useMemo<QuickJumpItem[]>(() => {
    if (!card) return [];
    const items: QuickJumpItem[] = [{ id: "overview", label: "Summary" }];

    if (countActiveHorizons(card.horizons) > 0) {
      items.push({ id: "horizons", label: "Horizons", count: countActiveHorizons(card.horizons) });
    }

    if (techSnapshot) {
      items.push({ id: "price-technicals", label: "Price & Tech" });
    }

    if (structuredSections.length > 0) {
      items.push({
        id: "full-memo",
        label: "Analyst Memo",
        count: structuredSections.length > 1 ? structuredSections.length : undefined,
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
  }, [card, richSources.length, structuredSections.length, techSnapshot]);

  useEffect(() => {
    return observeQuickJumpSections(
      quickJumpItems.map((item) => item.id),
      setActiveSection,
    );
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
  const evidencePct = normalizeEvidencePct(card.confidence);
  const validation = friendlyValidationStatus(card.validation_score);
  const sourceCount = richSources.length;
  const citedSourcesCount = Array.isArray(card.sources) ? card.sources.length : 0;
  const publisherCount = new Set((card.sources ?? []).map(sourceIdentity).filter(Boolean)).size;
  const tokenUsage = computeTokenUsage(card);
  const showHorizons = hasHorizonCall(card.horizons);
  const defaultPrefix = currencyPrefixFor(card.ticker, techSnapshot?.currency);

  const claims = card.numerical_claims ?? [];
  const verifiedClaimsCount = claims.filter((c) => c.verified).length;
  const pageIndexHits = card.rag_metadata?.page_index_hits ?? 0;

  // Resolve primary 5d prediction outcome for KPI tile #4
  const primaryPrediction =
    (predictions ?? []).find(
      (p) => p.ticker.toUpperCase() === card.ticker.toUpperCase(),
    ) ??
    (predictions ?? [])[0] ??
    null;

  const realizedReturnPct =
    primaryPrediction?.actual_change_1w ??
    (primaryPrediction?.price_at_report != null &&
    primaryPrediction?.price_1w_later != null &&
    primaryPrediction.price_at_report > 0
      ? ((primaryPrediction.price_1w_later - primaryPrediction.price_at_report) /
          primaryPrediction.price_at_report) *
        100
      : null);

  const isOutcomeResolved = realizedReturnPct != null;

  const convictionText =
    card.conviction_stated === false
      ? "Unstated"
      : card.conviction == null
        ? "—"
        : `${card.conviction}/5`;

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
    playDeskSound("tick");
    setActiveSection(sectionId);
    if (sectionId === "full-memo" && allSectionsCollapsed) {
      setCollapsedSections((prev) => {
        const next = { ...prev };
        for (let idx = 0; idx < structuredSections.length; idx += 1) {
          delete next[`${cardId}:${idx}`];
        }
        return next;
      });
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleAskChat() {
    if (!card) return;
    openEvidenceChat({ ticker: card.ticker, cardId: card.id });
  }

  function buildExportCard(sourceCard: SignalCardWithRaw): SignalCard {
    const oneLineStub = isDegenerateThesisStub(sourceCard.one_line);
    const firstThesisLine = extractFirstThesisHeadingLine(
      sourceCard.analysis_text ?? "",
    );
    const extracted = firstThesisLine || extractThesis(sourceCard.analysis_text ?? "");
    const extractedStub = Boolean(extracted) && isDegenerateThesisStub(extracted);
    if (!oneLineStub && !extractedStub) {
      return sourceCard;
    }
    return {
      ...sourceCard,
      one_line: oneLineStub ? (parsed.sanitizedThesis || null) : sourceCard.one_line,
      analysis_text: extractedStub ? undefined : sourceCard.analysis_text,
    };
  }

  async function handleCopyBrief() {
    if (!card) return;
    const markdown = buildSignalTearSheetMarkdown(buildExportCard(card), { agentName });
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

  function handleDownloadBrief() {
    if (!card) return;
    const markdown = buildSignalTearSheetMarkdown(buildExportCard(card), { agentName });
    downloadMarkdownFile(tearSheetFilename(card), markdown);
  }

  const currentPlanKey = `${card.id}:${normalizedTicker}`;
  const isJustLogged = loggedPlanKey === currentPlanKey;
  const isNoteJustSaved = savedNoteKey === currentPlanKey;

  function handleTogglePin() {
    if (!normalizedTicker) return;
    togglePinnedTicker(normalizedTicker);
    playDeskSound("tick");
  }

  function handleToggleReviewed() {
    if (!reviewedTargetTicker) return;
    if (isReviewedToday) {
      for (const key of matchingReviewedKeys) {
        toggleReviewed(key);
      }
      playDeskSound("tick");
      return;
    }
    toggleReviewed(reviewedTargetTicker);
    playDeskSound("complete");
  }

  function handleOpenBuyCheck() {
    if (!card || !hasBuyCheckSpot) return;
    playDeskSound("tick");
    setBuyCheckCardId(card.id);
  }

  function handleSaveToNote() {
    if (!card || !normalizedTicker) return;
    const summary = buildSignalDetailNoteSummary(
      card,
      parsed.sanitizedThesis,
      convictionText,
    );
    const saved = saveTickerNote(normalizedTicker, summary);
    if (!saved) return;
    playDeskSound("complete");
    setSavedNoteKey(currentPlanKey);
    if (saveNoteTimerRef.current != null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      setSavedNoteKey(null);
      saveNoteTimerRef.current = null;
    }, SAVE_NOTE_CONFIRM_MS);
  }

  const logPlanEntryLabel = tradePlanDraft
    ? fmtPriceValue(tradePlanDraft.entryPrice, tradePlanDraft.currencyPrefix)
    : null;
  const logPlanStopLabel = tradePlanDraft
    ? fmtPriceValue(tradePlanDraft.stopPrice, tradePlanDraft.currencyPrefix)
    : null;
  const logPlanTooltip =
    tradePlanDraft && logPlanEntryLabel && logPlanStopLabel
      ? isJustLogged
        ? `Logged ${tradePlanDraft.sizeLabel} · Entry ${logPlanEntryLabel} · Stop ${logPlanStopLabel} to Trade Journal`
        : hasActiveJournalPlan
          ? `In Journal (${activeTickerJournalCount} active) · Click to log ${tradePlanDraft.sizeLabel} · Entry ${logPlanEntryLabel} · Stop ${logPlanStopLabel}`
          : `Log ${tradePlanDraft.sizeLabel} · Entry ${logPlanEntryLabel} · Stop ${logPlanStopLabel} to Trade Journal`
      : undefined;

  function handleToggleAlerts() {
    if (!normalizedTicker) return;
    if (isAlertsArmed) {
      for (const rule of tickerAlerts) {
        removeLevelAlert(rule.id);
      }
      return;
    }
    if (!hasAlertableLevels || !executionLevels) return;
    armTickerPlanAlerts({
      ticker: normalizedTicker,
      currencyPrefix: executionLevels.currencyPrefix,
      entryPrice: executionLevels.entryPrice,
      entryLabel: executionLevels.entryLabel,
      stopPrice: isPositiveFinite(executionLevels.stop) ? executionLevels.stop : 0,
      targetPrice: isPositiveFinite(executionLevels.resistance)
        ? executionLevels.resistance
        : 0,
      armedSpot: isPositiveFinite(executionLevels.spot) ? executionLevels.spot : null,
    });
  }

  function handleLogPlan() {
    if (!card || !normalizedTicker || !tradePlanDraft || !executionLevels || isJustLogged) {
      return;
    }
    const freshDraft =
      computePulseTradePlanDraft({
        ticker: normalizedTicker,
        consensusSignal: card.signal,
        priceLevels: {
          spot: executionLevels.spot,
          stop: executionLevels.stop,
          resistance: executionLevels.resistance,
          currency: executionLevels.currency,
        },
        savedPrefs: readPulseTradeSizerPrefs(),
      }) ?? tradePlanDraft;

    const memoPrefix = agentName
      ? `${agentName} · Card #${card.id}`
      : `Signal Card #${card.id}`;
    const note = freshDraft.note.replace(/^30s Brief/, memoPrefix);

    addTradeJournalEntry({
      ticker: freshDraft.ticker,
      currencyPrefix: freshDraft.currencyPrefix,
      direction: freshDraft.direction,
      stance: freshDraft.stance,
      entryPrice: freshDraft.entryPrice,
      stopPrice: freshDraft.stopPrice,
      targetPrice: freshDraft.targetPrice,
      plannedRr: freshDraft.plannedRr,
      shares: freshDraft.shares,
      lots: freshDraft.lots,
      lotSize: freshDraft.boardLotSize,
      notional: freshDraft.notional,
      riskAmount: freshDraft.riskAmount,
      riskPct: freshDraft.riskPct,
      note,
      status: "planned",
    });

    setLoggedPlanKey(currentPlanKey);
    if (logPlanTimerRef.current != null) {
      window.clearTimeout(logPlanTimerRef.current);
    }
    logPlanTimerRef.current = window.setTimeout(() => {
      setLoggedPlanKey(null);
      logPlanTimerRef.current = null;
    }, LOG_PLAN_CONFIRM_MS);
  }

  function handlePrintBrief() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  const thesisLedgerRows = [
    {
      key: "core-thesis",
      dimension: "Core Thesis",
      content: parsed.thesis,
      fallback: "No executive thesis recorded.",
    },
    {
      key: "key-catalyst",
      dimension: "Key Catalyst",
      content: asText(card.key_catalyst),
      fallback: "No primary catalyst specified.",
    },
    {
      key: "invalidation-risk",
      dimension: "Invalidation / Risk",
      content: asText(card.key_risk),
      fallback: "No invalidation threshold specified.",
    },
  ];

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-clip">
      <ReadingProgressBar />
      <div className="al-print-hide print:hidden">
        <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
      </div>

      {/* Institutional Tear-Sheet Masthead (uses <section> so @media print preserves it) */}
      <section
        aria-label="Signal tear-sheet masthead"
        className="al-print-block relative min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
      >
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: SIGNAL_ACCENT_COLOR[card.signal] ?? "var(--al-neutral)" }}
          aria-hidden
        />

        <div className="space-y-4 p-4 sm:p-5">
          {/* Navigation & Action Toolbar */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5">
            <div className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-3 print:hidden">
              <Link
                href="/signals"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground transition-colors hover:underline sm:text-sm"
              >
                <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
                <span>Back to Library</span>
              </Link>
              <span aria-hidden className="text-xs text-[var(--al-on-surface-muted)]">
                ·
              </span>
              <Link
                href={`/tickers?ticker=${encodeURIComponent(card.ticker)}`}
                className="inline-flex items-center gap-1 text-xs font-medium transition-colors hover:text-foreground hover:underline"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                <span>Decision Desk</span>
                <ArrowUpRight className="size-3 shrink-0" aria-hidden />
              </Link>
            </div>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
              <div
                className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-xs"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {agentName ? (
                  <>
                    <span className="font-semibold text-[var(--al-on-surface)]">{agentName}</span>
                    <span aria-hidden>·</span>
                  </>
                ) : null}
                <span className="font-mono font-semibold">Card #{card.id}</span>
                <span aria-hidden>·</span>
                <span>{fmtDate(card.created_at)}</span>
                <span aria-hidden>·</span>
                <span className="font-semibold text-[var(--al-on-surface)]">
                  {ageLabel(card.created_at)}
                </span>
                {citedSourcesCount > 0 ? (
                  <span
                    data-testid="signal-detail-sources-pill"
                    className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
                  >
                    <FileText className="size-3 shrink-0" aria-hidden="true" />
                    <span>
                      {citedSourcesCount}{" "}
                      {citedSourcesCount === 1 ? "source" : "sources"}
                    </span>
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                data-testid="signal-detail-pin-btn"
                aria-pressed={isPinned}
                data-pinned={isPinned ? "true" : "false"}
                onClick={handleTogglePin}
                title={
                  isPinned
                    ? `Unpin ${normalizedTicker}`
                    : `Pin ${normalizedTicker} for quick access`
                }
                className={cn(
                  "al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                  isPinned
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[var(--al-gold)]",
                )}
              >
                <Star
                  className={cn("size-3.5 shrink-0", isPinned && "fill-current")}
                  fill={isPinned ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                <span>{isPinned ? "Pinned" : "Pin"}</span>
              </button>

              <button
                type="button"
                data-testid="signal-detail-reviewed-btn"
                aria-pressed={isReviewedToday}
                data-reviewed={isReviewedToday ? "true" : "false"}
                disabled={!reviewedTargetTicker}
                onClick={handleToggleReviewed}
                title={
                  isReviewedToday
                    ? `${reviewedTargetTicker} marked reviewed today (HKT) — click to unmark`
                    : reviewedTargetTicker
                      ? `Mark ${reviewedTargetTicker} reviewed in today's HKT triage`
                      : "Mark reviewed"
                }
                className={cn(
                  "al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 print:hidden",
                  isReviewedToday
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-500 hover:bg-emerald-100 focus-visible:ring-emerald-500 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200 dark:hover:border-emerald-500 dark:hover:bg-[#14352c]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:ring-[var(--al-gold)]",
                )}
              >
                {isReviewedToday ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Reviewed</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Mark Reviewed</span>
                  </>
                )}
              </button>

              {hasBuyCheckSpot ? (
                <button
                  type="button"
                  data-testid="signal-detail-buy-check-btn"
                  onClick={handleOpenBuyCheck}
                  title={`Run Anti-FOMO Buy Reality Check for ${canonicalCardTicker || card.ticker}`}
                  className="al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-all duration-150 hover:bg-[#fdf2d4] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910] print:hidden"
                >
                  <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Buy Check</span>
                </button>
              ) : null}

              {card && canonicalCardTicker && comparePeerTicker ? (
                <Link
                  data-testid="signal-detail-compare-link"
                  href={`/tickers?ticker=${encodeURIComponent(canonicalCardTicker)}&compare=${encodeURIComponent(comparePeerTicker)}`}
                  onClick={() => playDeskSound("tick")}
                  title={`Compare ${canonicalCardTicker} side-by-side against ${comparePeerTicker}`}
                  className="al-chip-btn al-print-hide min-w-0 max-w-full shrink-0 whitespace-nowrap no-underline print:hidden"
                >
                  <ArrowLeftRight
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Compare vs {comparePeerTicker}</span>
                </Link>
              ) : null}

              <button
                type="button"
                onClick={handleAskChat}
                title={`Ask Evidence Chat about ${card.ticker} Card #${card.id}`}
                className="al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden"
              >
                <MessageSquareText className="size-3.5 shrink-0" aria-hidden />
                <span>Ask Chat</span>
              </button>

              <button
                type="button"
                data-testid="signal-detail-save-note-btn"
                data-saved={isNoteJustSaved ? "true" : "false"}
                onClick={handleSaveToNote}
                title={
                  isNoteJustSaved
                    ? `Saved Signal #${card.id} summary to ${normalizedTicker} personal note`
                    : `Save Signal #${card.id} thesis summary to ${normalizedTicker} personal note`
                }
                className={cn(
                  "al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                  isNoteJustSaved
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[var(--al-gold)]",
                )}
              >
                {isNoteJustSaved ? (
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <NotebookPen className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{isNoteJustSaved ? "Saved" : "Save to Note"}</span>
              </button>

              {hasAlertableLevels || isAlertsArmed ? (
                <button
                  type="button"
                  data-testid="signal-detail-arm-alerts-btn"
                  aria-pressed={isAlertsArmed}
                  data-armed={isAlertsArmed ? "true" : "false"}
                  onClick={handleToggleAlerts}
                  title={
                    isAlertsArmed
                      ? `Disarm ${tickerAlerts.length} armed price ${tickerAlerts.length === 1 ? "alert" : "alerts"} for ${normalizedTicker}`
                      : `Arm Entry, Stop & Target price alerts for ${normalizedTicker}`
                  }
                  className="al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden"
                  style={
                    isAlertsArmed
                      ? {
                          borderColor: "var(--al-gold)",
                          backgroundColor: "var(--al-gold-container)",
                          color: "var(--al-gold)",
                        }
                      : undefined
                  }
                >
                  {isAlertsArmed ? (
                    <>
                      <BellRing className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{`✓ Alerts Armed (${tickerAlerts.length})`}</span>
                    </>
                  ) : (
                    <>
                      <Bell
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                      <span className="truncate">Arm Alerts</span>
                    </>
                  )}
                </button>
              ) : null}

              {tradePlanDraft ? (
                <button
                  type="button"
                  data-testid="signal-detail-log-plan-btn"
                  data-logged={isJustLogged ? "true" : "false"}
                  data-in-journal={isJustLogged || hasActiveJournalPlan ? "true" : "false"}
                  disabled={isJustLogged}
                  onClick={handleLogPlan}
                  title={logPlanTooltip}
                  aria-label={
                    isJustLogged
                      ? `Logged ${normalizedTicker} trade plan to journal`
                      : hasActiveJournalPlan
                        ? `In Journal (${activeTickerJournalCount} active) — log another ${normalizedTicker} plan (${tradePlanDraft.sizeLabel})`
                        : `Log Plan for ${normalizedTicker} (${tradePlanDraft.sizeLabel}) to journal`
                  }
                  className={cn(
                    "al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:cursor-default disabled:opacity-100 print:hidden",
                    isJustLogged
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                      : hasActiveJournalPlan
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[var(--al-gold)]",
                  )}
                  style={
                    isJustLogged
                      ? {
                          backgroundColor: "var(--al-green-bg)",
                          color: "var(--al-green-fg)",
                        }
                      : hasActiveJournalPlan
                        ? {
                            backgroundColor: "var(--al-gold-container)",
                            color: "var(--al-on-surface)",
                          }
                        : undefined
                  }
                >
                  {isJustLogged ? (
                    <>
                      <ClipboardCheck className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">✓ Logged</span>
                    </>
                  ) : hasActiveJournalPlan ? (
                    <>
                      <ClipboardCheck
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                      <span className="truncate">In Journal</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                      <span className="truncate">Log Plan</span>
                    </>
                  )}
                </button>
              ) : null}

              {/* Compact Institutional Tear-Sheet Export Cluster */}
              <div
                role="group"
                aria-label="Export tear sheet"
                className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
              >
                <button
                  type="button"
                  onClick={handleCopyBrief}
                  title="Copy institutional Markdown brief"
                  className={
                    copiedBrief
                      ? "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-bullish)] dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                      : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  }
                  style={
                    copiedBrief
                      ? {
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
                  <span>{copiedBrief ? "Copied brief" : "Copy Brief"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadBrief}
                  title={`Download ${tearSheetFilename(card)}`}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                >
                  <Download className="size-3.5 shrink-0" aria-hidden />
                  <span>Download .md</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintBrief}
                  title="Print or save as PDF"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                >
                  <Printer className="size-3.5 shrink-0" aria-hidden />
                  <span>Print / PDF</span>
                </button>
              </div>
            </div>
          </div>

          {/* Masthead Identity + Compact Directional Compass */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="al-eyebrow">Institutional Tear-Sheet</span>
                {card.signal_type ? (
                  <Pill variant="gray" className="normal-case">
                    {SIGNAL_TYPE_LABELS[card.signal_type] ?? card.signal_type}
                  </Pill>
                ) : null}
                {card.sector_context ? (
                  <Pill variant="gray" className="normal-case">
                    {card.sector_context}
                  </Pill>
                ) : null}
              </div>

              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
                <h1 className="font-mono text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {card.ticker}
                </h1>
                <Pill variant={SIGNAL_VARIANT[card.signal]}>
                  <SignalIcon signal={card.signal} />
                  {card.signal.toLowerCase()}
                </Pill>
                {ownedHolding ? (
                  <Link
                    href="/portfolio"
                    data-testid="signal-detail-in-book-pill"
                    title={`View ${normalizedTicker} (${ownedHolding.shares.toLocaleString("en-US")} sh) in Personal Portfolio Co-Pilot`}
                    className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[#7c5a00] transition-[border-color,background-color,color,transform] duration-150 hover:bg-[#fdf3d7] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
                  >
                    <Briefcase className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{`In Book · ${ownedHolding.shares.toLocaleString("en-US")} sh`}</span>
                  </Link>
                ) : null}
                {validation ? <Pill variant="gray">{validation.label}</Pill> : null}
                {card.status ? <Pill variant="gray">{card.status}</Pill> : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="al-eyebrow">Conviction</span>
                  <ConvictionPips
                    conviction={card.conviction}
                    stated={card.conviction_stated}
                    signal={card.signal}
                    size="sm"
                  />
                </div>

                {showHorizons ? (
                  <div className="flex items-center gap-2 border-l border-[var(--al-outline)] pl-4">
                    <span className="al-eyebrow">Horizons</span>
                    <HorizonBadges horizons={card.horizons} />
                  </div>
                ) : null}

                {hasTokenUsage(tokenUsage) ? (
                  <div
                    className="flex items-center gap-1.5 border-l border-[var(--al-outline)] pl-4 font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    <span>{formatTokens(tokenUsage.totalTokens)} tok</span>
                    <span aria-hidden>·</span>
                    <span>{formatCostUsd(tokenUsage.estimatedCostUsd)}</span>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="max-w-full shrink-0 self-start lg:self-center">
              <SignalCompassGauge
                signal={card.signal}
                conviction={card.conviction_stated === false ? null : card.conviction}
                confidencePct={confidencePct}
                compact
              />
            </div>
          </div>
        </div>
      </section>

      {/* Sibling 4-Desk Stepper — 1-click navigation across specialist memos for this ticker */}
      {siblingDeskCards.length >= 2 ? (
        <nav
          data-testid="sibling-desk-stepper"
          aria-label={`Switch analyst desk for ${card.ticker}`}
          className="al-print-hide flex min-w-0 max-w-full flex-col gap-2 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:px-3.5 sm:py-2 print:hidden"
        >
          <span className="al-eyebrow shrink-0 whitespace-nowrap pr-0.5">Switch Desk:</span>
          <div
            data-testid="sibling-desk-pill-list"
            className="grid w-full min-w-0 grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2"
          >
            {siblingDeskCards.map(({ card: sibling, deskLabel, fullAgentName }) => {
              const isCurrent = sibling.id === card.id;
              return (
                <Link
                  key={sibling.id}
                  href={`/signals/${sibling.id}`}
                  aria-current={isCurrent ? "page" : undefined}
                  data-active={isCurrent ? "true" : "false"}
                  data-testid={`sibling-desk-pill-${sibling.id}`}
                  title={
                    fullAgentName
                      ? `${fullAgentName} — ${sibling.signal} (Card #${sibling.id})`
                      : `${deskLabel} — ${sibling.signal} (Card #${sibling.id})`
                  }
                  className={
                    isCurrent
                      ? "inline-flex min-w-0 items-center justify-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1.5 text-xs font-semibold text-[#7c5a00] shadow-2xs no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] sm:shrink-0 sm:justify-start sm:gap-1.5 sm:px-3 sm:py-1"
                      : "inline-flex min-w-0 items-center justify-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--al-on-surface)] no-underline transition-colors hover:border-[var(--al-gold)] hover:bg-[var(--al-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:shrink-0 sm:justify-start sm:gap-1.5 sm:px-3 sm:py-1"
                  }
                >
                  <span className="truncate">{deskLabel}</span>
                  <span aria-hidden className="shrink-0 text-[var(--al-on-surface-muted)]">
                    ·
                  </span>
                  <span
                    className="shrink-0 font-mono text-[10px] font-bold tracking-tight sm:text-[11px]"
                    style={signalDirectionStyle(sibling.signal)}
                  >
                    {sibling.signal}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}

      {/* Structured Executive Summary Matrix (Top Card — 4-Tile KPI Strip + 3-Row Thesis Ledger) */}
      <section
        id="overview"
        data-testid="executive-summary-matrix"
        aria-label="Executive summary matrix"
        className="al-print-block min-w-0 max-w-full scroll-mt-20 overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
          style={{
            borderColor: "var(--al-outline)",
            background: "var(--al-surface-elevated)",
          }}
        >
          <div>
            <div className="al-eyebrow">Executive Summary Matrix</div>
            <h2 className="mt-0.5 text-sm font-bold sm:text-base">
              5-Second Institutional Read · {card.ticker}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {card.rag_metadata && (card.rag_metadata.total_results ?? 0) > 0 ? (
              <Pill variant="gray">
                {card.rag_metadata.total_results} RAG docs
              </Pill>
            ) : null}
            <Pill variant="gray">{ageLabel(card.created_at)}</Pill>
          </div>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* 4-Tile KPI Strip */}
          <div
            data-testid="tear-sheet-kpi-strip"
            className="al-print-block grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
          >
            {/* Tile 1: Signal & Conviction */}
            <div
              data-testid="kpi-tile-signal"
              className="rounded-xl border px-3.5 py-2.5"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface)",
              }}
            >
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Signal &amp; Conviction
              </div>
              <div
                className="mt-1 flex items-baseline gap-2 font-mono text-sm font-bold tabular-nums"
                style={signalDirectionStyle(card.signal)}
              >
                <span>{card.signal}</span>
                <span className="text-foreground">· {convictionText}</span>
              </div>
              <div
                className="mt-1 text-[11px] leading-4"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {card.signal_type
                  ? SIGNAL_TYPE_LABELS[card.signal_type] ?? card.signal_type
                  : "Directional analyst call"}
              </div>
            </div>

            {/* Tile 2: Audited Evidence */}
            <div
              data-testid="kpi-tile-evidence"
              className="rounded-xl border px-3.5 py-2.5"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface)",
              }}
            >
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Audited Evidence
              </div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
                {confidencePct != null ? `${confidencePct}%` : "—"}
                {score != null ? (
                  <span
                    className="ml-1.5 text-xs font-medium"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    ({formatScore(score)}/10)
                  </span>
                ) : null}
              </div>
              <div
                className="mt-1 text-[11px] leading-4 tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {sourceCount} {sourceCount === 1 ? "source" : "sources"}
                {publisherCount > 0 ? ` · ${publisherCount} pubs` : ""}
              </div>
            </div>

            {/* Tile 3: Validation & Citations */}
            <div
              data-testid="kpi-tile-validation"
              className="rounded-xl border px-3.5 py-2.5"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface)",
              }}
            >
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Validation &amp; Citations
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-foreground">
                {validation?.label ?? card.validation_score ?? "Audited"}
              </div>
              <div
                className="mt-1 text-[11px] leading-4 tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {claims.length > 0
                  ? `${verifiedClaimsCount}/${claims.length} claims verified`
                  : `${sourceCount} cited sources`}
                {pageIndexHits > 0 ? ` · ${pageIndexHits} PageIndex` : ""}
              </div>
            </div>

            {/* Tile 4: 5d Realized Outcome */}
            <div
              data-testid="kpi-tile-outcome"
              className="rounded-xl border px-3.5 py-2.5"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface)",
              }}
            >
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                5d Realized Outcome
              </div>
              {isOutcomeResolved ? (
                <>
                  <div className="mt-1 flex items-baseline gap-2 font-mono text-sm font-bold tabular-nums">
                    <span style={signedReturnStyle(realizedReturnPct)}>
                      {fmtSignedPct(realizedReturnPct)}
                    </span>
                    {primaryPrediction?.prediction_correct != null ? (
                      <span
                        className="text-[11px] font-semibold"
                        style={{
                          color: primaryPrediction.prediction_correct
                            ? "var(--al-green-fg)"
                            : "var(--al-red-fg)",
                        }}
                      >
                        {primaryPrediction.prediction_correct ? "Hit" : "Missed"}
                      </span>
                    ) : null}
                  </div>
                  <div
                    className="mt-1 font-mono text-[11px] leading-4 tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {fmtPriceValue(primaryPrediction?.price_at_report, defaultPrefix)} →{" "}
                    {fmtPriceValue(primaryPrediction?.price_1w_later, defaultPrefix)}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-1 font-mono text-sm font-bold text-foreground">
                    Pending Resolution
                  </div>
                  <div
                    className="mt-1 text-[11px] leading-4 tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {primaryPrediction?.price_at_report != null
                      ? `Entry ${fmtPriceValue(primaryPrediction.price_at_report, defaultPrefix)} · 5d window open`
                      : "5d check awaiting market close"}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Crisp 3-Row Thesis Ledger Table */}
          <div
            data-testid="thesis-ledger-table"
            className="al-print-block rounded-xl border"
            style={{
              borderColor: "var(--al-outline)",
              background: "var(--al-surface)",
            }}
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr
                  className="border-b text-[11px] uppercase tracking-wider"
                  style={{
                    borderColor: "var(--al-outline)",
                    color: "var(--al-on-surface-muted)",
                    background: "var(--al-surface-elevated)",
                  }}
                >
                  <th className="w-[34%] rounded-tl-xl px-3.5 py-2.5 font-semibold sm:w-[190px] sm:px-4">
                    Dimension
                  </th>
                  <th className="rounded-tr-xl px-3.5 py-2.5 font-semibold sm:px-4">
                    Institutional Read
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
                {thesisLedgerRows.map((row) => (
                  <tr key={row.key} data-testid={`thesis-row-${row.key}`} className="align-top">
                    <td className="px-3.5 py-3 font-semibold text-foreground sm:px-4">
                      {row.dimension}
                    </td>
                    <td className="px-3.5 py-3 leading-6 text-[var(--al-on-surface)] sm:px-4">
                      {row.content ? (
                        <MarkdownBlock
                          richSources={richSources}
                          onCitationClick={handleCitationClick}
                          activeLens={effectiveLens}
                          className="text-xs leading-6 sm:text-[13px] [&_p]:m-0"
                        >
                          {formatCitationsMarkdown(row.content)}
                        </MarkdownBlock>
                      ) : (
                        <span style={{ color: "var(--al-on-surface-muted)" }}>
                          {row.fallback}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Provenance & RAG Summary Strip */}
      <ProvenanceSummaryBar
        sources={richSources}
        ragMetadata={card.rag_metadata}
        className="al-print-block min-w-0 max-w-full"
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

      {/* Sticky Section Quick-Jump Navigation Pill Bar */}
      {quickJumpItems.length > 1 ? (
        <nav
          aria-label="Signal detail sections"
          className="al-no-scrollbar al-scroll-fade-x al-print-hide sticky top-3 z-20 flex max-w-full items-center gap-2 overflow-x-auto rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-2 pr-8 shadow-sm sm:pr-3 print:hidden"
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
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isActive ? ACTIVE_GOLD_PILL_CLASSES : INACTIVE_PILL_CLASSES,
                )}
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

      {/* 3-Horizon Stance Table */}
      {showHorizons && card.horizons ? (
        <HorizonStanceTable
          horizons={card.horizons}
          richSources={richSources}
          onCitationClick={handleCitationClick}
          activeLens={effectiveLens}
        />
      ) : null}

      {/* Key Price & Technical Snapshot Strip + Visual Price Ruler */}
      {techSnapshot ? (
        <PriceTechnicalSnapshotStrip
          ticker={card.ticker}
          signal={card.signal}
          metrics={techSnapshot}
          priceLevels={priceLevels}
          hasPriceLevels={hasPriceLevels}
        />
      ) : null}

      {/* Second-Order Supply Chain Exposure */}
      <SupplyChainRippleStrip card={card} />

      {/* 5-Trading-Day Realized Calls Audit */}
      {predictions && predictions.length > 0 ? (
        <PredictionsAuditTable predictions={predictions} defaultPrefix={defaultPrefix} />
      ) : null}

      {/* Structured Analyst Memo Breakdown (Default: Compact Scannable Checklist + Full Prose Toggle) */}
      {structuredSections.length ? (
        <section
          id="full-memo"
          data-testid="analyst-memo-breakdown"
          className="min-w-0 max-w-full scroll-mt-20 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <div className="al-eyebrow">Analyst Memo Breakdown</div>
              <h2 className="mt-0.5 text-sm font-bold sm:text-base">
                Structured Section Checkpoints
              </h2>
            </div>

            <div className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                data-testid="signal-reading-width-toggle"
                aria-pressed={isFocusWidth}
                data-active={isFocusWidth ? "true" : "false"}
                onClick={handleToggleFocusWidth}
                title={
                  isFocusWidth
                    ? "Switch to full desk width"
                    : "Switch to 72ch reading width"
                }
                className={cn(
                  "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                  isFocusWidth ? ACTIVE_GOLD_PILL_CLASSES : INACTIVE_PILL_CLASSES,
                )}
              >
                {isFocusWidth ? (
                  <>
                    <Maximize2
                      className="size-3 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Full Width</span>
                  </>
                ) : (
                  <>
                    <AlignCenter className="size-3 shrink-0" aria-hidden="true" />
                    <span>Focus Width</span>
                  </>
                )}
              </button>

              {structuredSections.length >= 2 ? (
                <button
                  type="button"
                  data-testid="signal-collapse-all-btn"
                  aria-pressed={allSectionsCollapsed}
                  data-active={allSectionsCollapsed ? "true" : "false"}
                  onClick={handleToggleCollapseAll}
                  title={
                    allSectionsCollapsed
                      ? "Expand all memo sections"
                      : "Collapse all memo sections"
                  }
                  className={cn(
                    "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                    allSectionsCollapsed
                      ? ACTIVE_GOLD_PILL_CLASSES
                      : INACTIVE_PILL_CLASSES,
                  )}
                >
                  {allSectionsCollapsed ? (
                    <>
                      <ChevronsUpDown
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Expand All</span>
                    </>
                  ) : (
                    <>
                      <ChevronsDownUp className="size-3 shrink-0" aria-hidden="true" />
                      <span>Collapse All</span>
                    </>
                  )}
                </button>
              ) : null}

              <div
                role="group"
                aria-label="Analyst memo view mode"
                data-testid="memo-view-toggle"
                className="al-print-hide inline-flex items-center gap-0.5 rounded-full border p-0.5 print:hidden"
                style={{
                  borderColor: "var(--al-outline)",
                  background: "var(--al-surface-elevated)",
                }}
              >
                <button
                  type="button"
                  onClick={() => handleSelectMemoView("compact")}
                  aria-pressed={memoView === "compact"}
                  data-active={memoView === "compact" ? "true" : "false"}
                  className={
                    memoView === "compact"
                      ? "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[var(--al-gold-container)] px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-transparent px-3 py-1 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  }
                >
                  <LayoutList
                    className={
                      memoView === "compact"
                        ? "size-3.5 shrink-0 text-[var(--al-gold)]"
                        : "size-3.5 shrink-0"
                    }
                    aria-hidden
                  />
                  <span>Compact View</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMemoView("prose")}
                  aria-pressed={memoView === "prose"}
                  data-active={memoView === "prose" ? "true" : "false"}
                  className={
                    memoView === "prose"
                      ? "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[var(--al-gold-container)] px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-transparent px-3 py-1 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  }
                >
                  <FileText
                    className={
                      memoView === "prose"
                        ? "size-3.5 shrink-0 text-[var(--al-gold)]"
                        : "size-3.5 shrink-0"
                    }
                    aria-hidden
                  />
                  <span>Full Prose</span>
                </button>
              </div>
            </div>
          </div>

          {effectiveLens !== "all" ? (
            <div
              className="al-print-hide flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs print:hidden"
              style={{
                borderColor: "var(--al-outline)",
                backgroundColor: "var(--al-surface)",
              }}
            >
              <span className="text-[var(--al-on-surface)]">
                Evidence Lens:{" "}
                <strong className="font-semibold">{LENS_LABELS[effectiveLens]}</strong>{" "}
                <span className="text-[var(--al-on-surface-muted)]">
                  · {lensCounts[effectiveLens]}/{richSources.length} matching citations highlighted
                </span>
              </span>
              <button
                type="button"
                onClick={() => setActiveLens("all")}
                className="cursor-pointer rounded-sm font-semibold text-foreground underline decoration-[var(--al-on-surface-muted)] underline-offset-2 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                Show all
              </button>
            </div>
          ) : null}

          {structuredSections.length >= 2 ? (
            <nav
              data-testid="signal-section-toc"
              aria-label="Analyst memo sections"
              className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-2 print:hidden"
            >
              <span className="mr-1 shrink-0 select-none text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--al-on-surface-muted)]">
                Jump to:
              </span>
              {memoTocItems.map((item) => {
                const isActive = resolvedActiveMemoSectionIdx === item.idx;
                return (
                  <button
                    key={`memo-toc-${item.idx}-${item.heading}`}
                    type="button"
                    data-testid={`signal-toc-btn-${item.idx}`}
                    data-active={isActive ? "true" : "false"}
                    aria-current={isActive ? "location" : undefined}
                    onClick={() => handleJumpToMemoSection(item.idx)}
                    title={`Jump to Section ${item.number}: ${item.heading}`}
                    className={cn(
                      "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                      isActive ? ACTIVE_GOLD_PILL_CLASSES : INACTIVE_PILL_CLASSES,
                    )}
                  >
                    <span
                      className={cn(
                        "font-mono text-[10px] font-bold tabular-nums",
                        isActive ? "opacity-90" : "text-[var(--al-on-surface-muted)]",
                      )}
                    >
                      {item.number}
                    </span>{" "}
                    <span>{item.shortTitle}</span>
                  </button>
                );
              })}
            </nav>
          ) : null}

          <div
            data-testid="signal-analysis-container"
            data-reading-width={isFocusWidth ? "focus" : "full"}
            className={cn(
              "min-w-0 space-y-3.5 transition-[max-width] duration-200 print:max-w-none",
              isFocusWidth ? "mx-auto max-w-3xl" : "max-w-none",
            )}
          >
            {structuredSections.map((section, sectionIdx) => {
              const Icon = SECTION_ICONS[section.heading.toUpperCase()] ?? FileText;
              const { blocks, bulletCount } = section.structured;
              const isCollapsed = Boolean(collapsedSections[`${cardId}:${sectionIdx}`]);
              const bodyId = `signal-section-body-${sectionIdx}`;

              return (
                <article
                  key={`${section.heading}-${sectionIdx}`}
                  id={`signal-section-${sectionIdx}`}
                  data-testid={`memo-section-${section.heading.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                  className="al-print-block scroll-mt-24 min-w-0 max-w-full overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
                >
                  <div
                    className={cn(
                      "flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5",
                      isCollapsed ? "border-b-0 print:border-b" : "border-b",
                    )}
                    style={{
                      borderColor: "var(--al-outline)",
                      background: "var(--al-surface-elevated)",
                    }}
                  >
                    <h3 className="min-w-0 flex-1 text-sm font-bold text-foreground">
                      <button
                        type="button"
                        data-testid={`signal-section-toggle-${sectionIdx}`}
                        aria-expanded={!isCollapsed}
                        aria-controls={bodyId}
                        onClick={() => handleToggleSection(sectionIdx)}
                        title={
                          isCollapsed
                            ? `Expand section: ${section.heading}`
                            : `Collapse section: ${section.heading}`
                        }
                        className="group inline-flex max-w-full cursor-pointer items-center gap-2 rounded-lg text-left transition-colors hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                      >
                        <ChevronDown
                          className={cn(
                            "al-print-hide size-4 shrink-0 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:text-[var(--al-gold)] print:hidden",
                            isCollapsed && "-rotate-90",
                          )}
                          aria-hidden="true"
                        />
                        <Icon
                          className="size-4 shrink-0 text-[var(--al-on-surface-muted)] transition-colors group-hover:text-[var(--al-gold)]"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 break-words">{section.heading}</span>
                      </button>
                    </h3>
                    {memoView === "compact" && bulletCount > 0 ? (
                      <Pill variant="gray" className="shrink-0">
                        {bulletCount} {bulletCount === 1 ? "point" : "points"}
                      </Pill>
                    ) : null}
                  </div>

                  <div
                    id={bodyId}
                    data-testid={bodyId}
                    data-collapsed={isCollapsed ? "true" : "false"}
                    className={cn(
                      "p-4 sm:p-5",
                      isCollapsed ? "hidden print:block" : "block",
                    )}
                  >
                    {memoView === "compact" && blocks.length > 0 ? (
                      <div className="space-y-3" data-testid="structured-bullet-view">
                        {blocks.map((block, bIdx) => {
                          if (block.kind === "subheading") {
                            return (
                              <h4
                                key={`sub-${bIdx}`}
                                className="text-xs font-bold uppercase tracking-wider"
                                style={{ color: "var(--al-on-surface-muted)" }}
                              >
                                {block.text}
                              </h4>
                            );
                          }

                          if (block.kind === "markdown") {
                            return (
                              <MarkdownBlock
                                key={`md-${bIdx}`}
                                richSources={richSources}
                                onCitationClick={handleCitationClick}
                                activeLens={effectiveLens}
                              >
                                {formatCitationsMarkdown(block.content)}
                              </MarkdownBlock>
                            );
                          }

                          return (
                            <ul key={`ul-${bIdx}`} className="space-y-2">
                              {block.items.map((item, iIdx) => (
                                <li
                                  key={`item-${iIdx}`}
                                  className="al-print-block flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-5 sm:text-[13px]"
                                  style={{
                                    borderColor: "var(--al-outline)",
                                    background: "var(--al-surface)",
                                  }}
                                >
                                  <span
                                    className="mt-2 inline-block size-1.5 shrink-0 rounded-full"
                                    style={{ background: "var(--al-on-surface-muted)" }}
                                    aria-hidden
                                  />
                                  <div className="min-w-0 flex-1">
                                    {item.lead ? (
                                      <span className="font-bold text-foreground">
                                        {item.lead}:{" "}
                                      </span>
                                    ) : null}
                                    <MarkdownBlock
                                      richSources={richSources}
                                      onCitationClick={handleCitationClick}
                                      activeLens={effectiveLens}
                                      className="inline text-xs leading-5 text-[var(--al-on-surface)] sm:text-[13px] [&_p]:inline [&_p]:m-0"
                                    >
                                      {formatCitationsMarkdown(item.body)}
                                    </MarkdownBlock>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          );
                        })}
                      </div>
                    ) : (
                      <div data-testid="full-prose-view">
                        <MarkdownBlock
                          richSources={richSources}
                          onCitationClick={handleCitationClick}
                          activeLens={effectiveLens}
                        >
                          {formatCitationsMarkdown(section.content)}
                        </MarkdownBlock>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <section
          data-testid="signal-compact-analysis-empty"
          className="al-print-block min-w-0 max-w-full space-y-2 overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
        >
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-[var(--al-on-surface-muted)]" aria-hidden />
            <h2 className="text-sm font-bold sm:text-base">Analysis</h2>
          </div>
          <p className="text-xs leading-6 sm:text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Compact card only — re-run for full memo.
          </p>
        </section>
      )}

      {/* Data Quality Note */}
      {card.sufficiency_reasoning || card.data_sufficiency ? (
        <section className="al-print-block min-w-0 max-w-full space-y-2.5 overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="size-4 text-[var(--al-on-surface-muted)]" aria-hidden />
              <h2 className="text-sm font-bold sm:text-base">Data Quality Audit</h2>
            </div>
            {card.data_sufficiency ? <Pill variant="gray">{card.data_sufficiency}</Pill> : null}
          </div>
          {card.sufficiency_reasoning ? (
            <p className="break-words text-xs leading-6 sm:text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
              {card.sufficiency_reasoning}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Verification Audit: Numerical Claims */}
      <ClaimLedger card={card} />

      {/* Verified Source Pack */}
      <SourcePackGrid
        card={card}
        richSources={richSources}
        activeLens={effectiveLens}
        onClearLens={() => setActiveLens("all")}
        onInspectSource={handleInspectSource}
        onCitationClick={handleCitationClick}
      />

      {/* Footer Actions */}
      <div className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 print:hidden">
        <Link
          href="/signals"
          className={cn(buttonVariants({ variant: "outline" }), "rounded-full")}
        >
          <ArrowLeft data-icon="inline-start" className="size-4" aria-hidden />
          Back to Library
        </Link>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={handleAskChat}
          >
            <MessageSquareText data-icon="inline-start" className="size-4" aria-hidden />
            Ask Chat
          </Button>
          <Link
            href={`/tickers?ticker=${encodeURIComponent(card.ticker)}`}
            className={cn(buttonVariants({ variant: "outline" }), "rounded-full")}
          >
            Decision Desk
            <ArrowUpRight data-icon="inline-end" className="size-4" aria-hidden />
          </Link>
        </div>
      </div>

      <CitationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sources={richSources}
        activeSourceId={activeSourceId}
        activeLabel={activeLabel}
        ragMetadata={card.rag_metadata}
      />

      {card && priceLevels && hasBuyCheckSpot ? (
        <BuyRealityCheckModal
          open={isBuyCheckOpen}
          onClose={() => setBuyCheckCardId(null)}
          ticker={card.ticker}
          spot={priceLevels.spotPrice}
          sma20={priceLevels.sma20}
          sma50={priceLevels.sma50}
          stop={priceLevels.supportPrice ?? priceLevels.invalidationPrice}
          target={priceLevels.resistancePrice}
          consensusSignal={resolveBuyCheckConsensusSignal(card.signal)}
          evidencePct={evidencePct}
          daysToEarnings={null}
        />
      ) : null}
    </div>
  );
}
