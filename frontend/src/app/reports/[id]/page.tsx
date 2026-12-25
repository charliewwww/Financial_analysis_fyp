"use client";

import Link from "next/link";
import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  memo,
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
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Brain,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  LayoutList,
  LineChart,
  LinkIcon,
  Maximize2,
  MessageSquareText,
  Newspaper,
  NotebookPen,
  Printer,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Workflow,
  Zap,
} from "lucide-react";

import * as api from "@/lib/api";
import {
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import {
  extractSignals,
  extractThesis,
  splitNamedSections,
  type NamedSection,
} from "@/lib/parse-analysis";
import { confidenceToTen, formatScore } from "@/lib/format";
import {
  buildInteractiveCitationHref,
  linkifyCitations,
  parseInteractiveCitationHref,
  resolveCitationEntry,
  sanitizeThesisPreview,
  stripInlineMarkupAndSourceTags,
} from "@/lib/citations";
import { RESEARCH_SUB_NAV } from "@/lib/hub-nav";
import {
  normalizePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
} from "@/lib/portfolio-store";
import {
  buildReportRichSources,
  buildReportTearSheetMarkdown,
  copyTextToClipboard,
  downloadMarkdownFile,
  reportTearSheetFilename,
} from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import type { Prediction, ReportDetail, Signal, SignalCard } from "@/types/api";
import { HubSubNav } from "@/components/HubSubNav";
import { InstantThesisPulseModal } from "@/components/InstantThesisPulseModal";
import { ReadingProgressBar } from "@/components/ReadingProgressBar";
import {
  CitationDrawer,
  ProvenanceSummaryBar,
  getSourceCategory,
  isSafeHttpCitationUrl,
  type ProvenanceCategory,
  type RichSource,
} from "@/components/CitationDrawer";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Pill,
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

const TECH_COLUMN_LABELS: Record<string, string> = {
  price: "Price",
  rsi: "RSI (14)",
  macd_signal: "MACD",
  trend: "Trend",
  change_1w_pct: "1W Chg",
  sma_20: "20d SMA",
  sma_50: "50d SMA",
};

const STANDALONE_HEADING_RE =
  /^(EVIDENCE|CATALYST|KEY CATALYST|KEY DEVELOPMENTS|DEEP CONTEXT|MACRO|MACROECONOMIC CONTEXT|RISK FACTORS|RISK ASSESSMENT|SUPPLY CHAIN(?: ANALYSIS)?|COMPANY SPOTLIGHT|TECHNICAL ANALYSIS|VALUATION|OUTLOOK)\s*:?\s*$/;

const ABBREVIATION_DOT_RE =
  /\b(U\.S|U\.K|E\.U|Inc|Corp|Ltd|Co|vs|e\.g|i\.e|Mr|Mrs|Ms|Dr|Sr|Jr|St|No|p|pp|Jan|Feb|Mar|Apr|Aug|Sept|Oct|Nov|Dec)\./gi;

const TOC_ACRONYMS = new Set([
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

const TOC_CONNECTORS = new Set([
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

function formatReportTocShortTitle(heading: string): string {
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
    if (TOC_ACRONYMS.has(upper)) return upper;
    const lower = word.toLowerCase();
    if (idx > 0 && TOC_CONNECTORS.has(lower)) return lower;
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
    TOC_CONNECTORS.has(chosen[chosen.length - 1].toLowerCase())
  ) {
    chosen.pop();
  }
  return chosen.join(" ") || "Section";
}

function countAnalysisWords(analysis: string): number {
  const cleaned = analysis
    .replace(/\[SOURCE:[^\]]*\]/gi, " ")
    .replace(/[#*_`|]+/g, " ")
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function estimateReportReadMinutes(wordCount: number): number {
  if (!Number.isFinite(wordCount) || wordCount <= 0) return 1;
  return Math.max(1, Math.round(wordCount / 240));
}

function canonicalizeReportTicker(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "";
  const norm = normalizePortfolioTicker(raw);
  if (!norm) return "";
  const hkMatch = /^(\d{1,5})(?:\.HK)?$/.exec(norm);
  if (hkMatch) {
    const num = Number.parseInt(hkMatch[1], 10);
    if (!Number.isFinite(num) || num <= 0 || num > 99999) return "";
    const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
    return `${padded}.HK`;
  }
  return norm;
}

function formatHoldingShares(shares: number): string {
  return Number.isInteger(shares)
    ? shares.toLocaleString("en-US")
    : shares.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

const INLINE_METADATA_PREFIX_RE =
  /^(?:\*{0,2}(?:ticker|symbol|company|stock|signal|verdict|posture|conviction|horizon|price|date|analyst|author|source|report|sector|role|objective|rating|confidence|market|exchange|currency)\*{0,2}\s*[:=]\s*\*{0,2}[^.!?\n|·—–]{1,40}?)\s*[|·—–]\s+([\s\S]+)$/i;

const LEADING_LIST_MARKER_RE = /^(?:[-*•–—]\s+|\d+[.)]\s+|>\s+)+/;

function stripLeadingMetadataSegments(line: string): string {
  let current = line.trim();
  let guard = 0;
  while (current && guard < 6) {
    guard += 1;
    const match = INLINE_METADATA_PREFIX_RE.exec(current);
    if (!match) break;
    const remainder = match[1].trim();
    if (!remainder || remainder === current) break;
    current = remainder;
  }
  return current;
}

function isSingleStubToken(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (!sanitizeThesisPreview(trimmed)) return true;
  const withoutStrayStars = trimmed.replace(/^\*+/, "").trim();
  if (!sanitizeThesisPreview(withoutStrayStars)) return true;
  return false;
}

function isMetadataStubLine(line: string): boolean {
  const cleaned = stripLeadingMetadataSegments(line);
  if (isSingleStubToken(cleaned)) return true;
  if (/[|·]/.test(cleaned)) {
    const parts = cleaned
      .split(/\s*[|·]\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0 && parts.every((part) => isSingleStubToken(part))) {
      return true;
    }
  }
  return false;
}

function extractFirstCleanAnalysisSentence(sections: NamedSection[]): string {
  for (const section of sections) {
    const chunks = splitMarkdownWithTables(section.content);
    for (const chunk of chunks) {
      if (chunk.kind !== "markdown") continue;
      let inCodeFence = false;
      for (const rawLine of chunk.content.split(/\r?\n/)) {
        const trimmedLine = rawLine.trim();
        if (!trimmedLine) continue;
        if (trimmedLine.startsWith("```")) {
          const fences = trimmedLine.match(/```/g) ?? [];
          if (fences.length === 1) inCodeFence = !inCodeFence;
          continue;
        }
        if (inCodeFence) continue;
        if (/^#{1,6}\s+/.test(trimmedLine)) continue;
        if (STANDALONE_HEADING_RE.test(trimmedLine)) continue;

        const withoutMarker = trimmedLine
          .replace(LEADING_LIST_MARKER_RE, "")
          .trim();
        if (!withoutMarker) continue;

        const stripped = stripLeadingMetadataSegments(withoutMarker);
        if (!stripped || isMetadataStubLine(stripped)) continue;

        const sentences = splitParagraphIntoSentences(stripped);
        for (const sentence of sentences) {
          const cleanSentence = stripLeadingMetadataSegments(sentence);
          if (cleanSentence && !isMetadataStubLine(cleanSentence)) {
            return cleanSentence;
          }
        }
      }
    }
  }
  return "";
}

function extractSanitizedReportThesis(
  analysis: string,
  sections: NamedSection[],
  extraFallbacks: Array<string | null | undefined> = [],
): string {
  const trimmed = analysis.trim();
  if (!trimmed) return "";

  const thesisBlockMatch = trimmed.match(
    /##\s*THESIS[^\n]*\n+([\s\S]*?)(?=\n##\s|$)/i,
  );
  if (thesisBlockMatch) {
    let inCodeFence = false;
    for (const rawLine of thesisBlockMatch[1].split(/\r?\n/)) {
      const trimmedLine = rawLine.trim();
      if (!trimmedLine) continue;
      if (trimmedLine.startsWith("```")) {
        const fences = trimmedLine.match(/```/g) ?? [];
        if (fences.length === 1) inCodeFence = !inCodeFence;
        continue;
      }
      if (inCodeFence) continue;
      if (/^#{1,6}\s+/.test(trimmedLine)) continue;
      if (isTableSeparatorLine(trimmedLine)) continue;

      const withoutMarker = trimmedLine
        .replace(LEADING_LIST_MARKER_RE, "")
        .trim();
      const candidate = stripLeadingMetadataSegments(withoutMarker);
      if (candidate && !isMetadataStubLine(candidate)) {
        return candidate;
      }
    }
  } else {
    const rawFirstLine = extractThesis(trimmed);
    if (rawFirstLine) {
      const candidate = stripLeadingMetadataSegments(rawFirstLine);
      if (candidate && !isMetadataStubLine(candidate)) {
        return candidate;
      }
    }
  }

  const sectionFallback = extractFirstCleanAnalysisSentence(sections);
  if (sectionFallback) {
    return sectionFallback;
  }

  const normalizedExtras = extraFallbacks.map((item) => {
    if (typeof item !== "string") return item;
    const stripped = stripLeadingMetadataSegments(item);
    return isMetadataStubLine(stripped) ? "" : stripped;
  });
  if (normalizedExtras.length > 0) {
    return sanitizeThesisPreview(
      normalizedExtras[0],
      ...normalizedExtras.slice(1),
    );
  }
  return "";
}

function buildReportTakeawayNoteSummary(
  report: Pick<ReportDetail, "id" | "sector_name" | "news_summary">,
  rawThesis: string,
  ...fallbacks: Array<string | null | undefined>
): string {
  const sectorLabel = (report.sector_name || "Sector Report")
    .replace(/\s+/g, " ")
    .trim();
  const prefix = `[Report #${report.id} · ${sectorLabel}]`;
  const normalizedCandidates = [rawThesis, ...fallbacks, report.news_summary].map(
    (item) => {
      if (typeof item !== "string") return item;
      const stripped = stripLeadingMetadataSegments(item);
      return isMetadataStubLine(stripped) ? "" : stripped;
    },
  );
  const sanitized = sanitizeThesisPreview(
    normalizedCandidates[0],
    ...normalizedCandidates.slice(1),
  );
  const cleanThesis = stripInlineMarkupAndSourceTags(sanitized)
    .replace(/\s*\[\d{1,2}\]/g, "")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  const full = cleanThesis ? `${prefix} ${cleanThesis}` : prefix;
  if (full.length <= TICKER_NOTE_MAX_LENGTH) {
    return full;
  }

  const budget = Math.max(1, TICKER_NOTE_MAX_LENGTH - 1);
  const sliced = full.slice(0, budget).trimEnd();
  const lastSpace = sliced.lastIndexOf(" ");
  const cleanCut =
    lastSpace > Math.floor(budget * 0.65)
      ? sliced.slice(0, lastSpace).trimEnd()
      : sliced;
  return `${cleanCut.replace(/[,;:\-–—]+$/, "").trimEnd()}…`;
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

function fmtCompactTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function ageLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "—";
  const hours = Math.max(0, (Date.now() - ts) / 36e5);
  if (hours < 1) return "fresh";
  if (hours < 48) return `${Math.round(hours)}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function fmtMoney(value: number | null | undefined, isHkd = false): string {
  if (value == null || Number.isNaN(value)) return "-";
  return `${isHkd ? "HK$" : "$"}${value.toFixed(2)}`;
}

function fmtSignedPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.replaceAll(",", "").replace(/%$/, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeSnapshotRows(raw: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(raw)) {
    return raw.filter(
      (item): item is Record<string, unknown> => Boolean(item && typeof item === "object"),
    );
  }
  if (raw && typeof raw === "object") {
    return Object.entries(raw as Record<string, unknown>).map(([ticker, value]) => {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return { ticker, ...(value as Record<string, unknown>) };
      }
      return { ticker, price: value };
    });
  }
  return [];
}

function parseBreadcrumbSegments(sectionPath: string | null | undefined): string[] {
  if (!sectionPath) return [];
  return sectionPath
    .split(/\s*(?:>|›|\/|→)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function buildSafeCitationHref(cite: string): string {
  return buildInteractiveCitationHref(cite)
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");
}

function formatCitationsMarkdown(markdown: string): string {
  if (!markdown) return "";
  const preNormalized = markdown
    .replace(
      /(\[(?:SOURCE:\s*[^\]]+|S?\d{1,2})\](?:[*_~`]+)?)[ \t\r\n\u00a0\u2000-\u200b\u202f]+([.,;:!?)\]])/gi,
      "$1$2",
    )
    .replace(
      /(\[(?:SOURCE:\s*[^\]]+|S?\d{1,2})\])(?=\[(?:SOURCE:|S?\d{1,2}\]))/gi,
      "$1 ",
    );
  const linked = linkifyCitations(preNormalized, buildSafeCitationHref, {
    includeNumeric: true,
  });
  return linked
    .replace(
      /(\]\(#cite:[^)]+\)(?:[*_~`]+)?)[ \t\r\n\u00a0\u2000-\u200b\u202f]+([.,;:!?)\]])/g,
      "$1$2",
    )
    .replace(
      /(\]\(#cite:[^)]+\)(?:[*_~`]+)?[)\]])[ \t\r\n\u00a0\u2000-\u200b\u202f]+([.,;:!?)\]])/g,
      "$1$2",
    )
    .replace(/(\]\(#cite:[^)]+\))(\[↗)/g, "$1 $2");
}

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

function parseReportSections(analysis: string): NamedSection[] {
  const trimmed = analysis.trim();
  if (!trimmed) return [];

  const mdSections = splitNamedSections(trimmed);
  const hasExplicitMdHeadings = /^##\s+/m.test(trimmed);
  if (hasExplicitMdHeadings && mdSections.length > 0) {
    return mdSections;
  }

  const lines = trimmed.split(/\r?\n/);
  const out: NamedSection[] = [];
  let currentHeading = "Sector Analysis";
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

interface ParsedMarkdownTable {
  headers: string[];
  rows: string[][];
}

type StructuredContentBlock =
  | { kind: "subheading"; text: string }
  | { kind: "bullets"; items: StructuredBullet[] }
  | { kind: "table"; table: ParsedMarkdownTable }
  | { kind: "markdown"; content: string };

type TableAwareChunk =
  | { kind: "table"; table: ParsedMarkdownTable }
  | { kind: "markdown"; content: string };

function splitPipeRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i += 1;
    } else if (trimmed[i] === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitPipeRow(trimmed);
  return cells.length >= 2 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function splitMarkdownWithTables(markdown: string): TableAwareChunk[] {
  const trimmed = markdown.trim();
  if (!trimmed) return [];

  const lines = trimmed.split(/\r?\n/);
  const chunks: TableAwareChunk[] = [];
  let textBuffer: string[] = [];
  let inCodeFence = false;

  const flushText = () => {
    const content = textBuffer.join("\n").trim();
    if (content) {
      chunks.push({ kind: "markdown", content });
    }
    textBuffer = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmedLine = line.trim();

    if (trimmedLine.startsWith("```")) {
      const fences = trimmedLine.match(/```/g) ?? [];
      if (fences.length === 1) {
        inCodeFence = !inCodeFence;
      }
      textBuffer.push(line);
      continue;
    }

    if (
      !inCodeFence &&
      trimmedLine.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitPipeRow(trimmedLine);
      if (headers.length >= 2) {
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length) {
          const rowLine = lines[j].trim();
          if (!rowLine || !rowLine.includes("|")) break;
          const rawCells = splitPipeRow(rowLine);
          rows.push(headers.map((_, idx) => rawCells[idx] ?? ""));
          j += 1;
        }
        if (rows.length > 0) {
          flushText();
          chunks.push({ kind: "table", table: { headers, rows } });
          i = j - 1;
          continue;
        }
      }
    }

    textBuffer.push(line);
  }

  flushText();
  return chunks;
}

function splitLeadLabel(raw: string): StructuredBullet {
  const cleaned = raw.trim();
  // Match leading **Bold Lead**: rest OR **Bold Lead:** rest
  const boldMatch = cleaned.match(
    /^\*\*([^*]{2,56}?)(?::\*\*|\*\*\s*[:—–-])\s+([\s\S]+)$/,
  );
  if (boldMatch) {
    return {
      lead: boldMatch[1].replace(/[:—–-]\s*$/, "").trim(),
      body: boldMatch[2].trim(),
    };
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
    .replace(
      /(\[(?:SOURCE:\s*[^\]]+|S?\d{1,2})\](?:[*_~`]+)?)[ \t\r\n\u00a0\u2000-\u200b\u202f]+([.,;:!?)\]])/gi,
      "$1$2",
    )
    .trim();
  if (!normalized) return [];

  const DOT_SENTINEL = "\u0000";
  const safe = normalized
    .replace(/https?:\/\/\S+/gi, (m) => m.replaceAll(".", DOT_SENTINEL))
    .replace(/(\d)\.(\d)/g, `$1${DOT_SENTINEL}$2`)
    .replace(/\b([A-Z0-9]{1,6})\.([A-Z]{1,4})\b/g, `$1${DOT_SENTINEL}$2`)
    .replace(ABBREVIATION_DOT_RE, (m) => m.replaceAll(".", DOT_SENTINEL));

  const rawParts = safe
    .split(/(?<=[.!?](?:["')]|\s*\[\d+\]|\s*\[SOURCE:[^\]]+\])*)\s+(?=[A-Z0-9$"'(*[])/g)
    .map((part) => part.replaceAll(DOT_SENTINEL, ".").trim())
    .filter(Boolean);

  if (rawParts.length <= 1) {
    return [normalized];
  }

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

function parseSectionIntoStructuredBlocks(content: string): {
  blocks: StructuredContentBlock[];
  bulletCount: number;
  tableCount: number;
} {
  const trimmed = content.trim();
  if (!trimmed) return { blocks: [], bulletCount: 0, tableCount: 0 };

  const blocks: StructuredContentBlock[] = [];
  let bulletCount = 0;
  let tableCount = 0;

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

  const tableAwareChunks = splitMarkdownWithTables(trimmed);

  for (const topChunk of tableAwareChunks) {
    if (topChunk.kind === "table") {
      tableCount += 1;
      blocks.push({ kind: "table", table: topChunk.table });
      continue;
    }

    const rawParagraphs = topChunk.content.split(/\n{2,}/);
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

      if (lines.length === 1 && /^#{3,4}\s+/.test(lines[0])) {
        blocks.push({
          kind: "subheading",
          text: lines[0].replace(/^#{3,4}\s+/, "").trim(),
        });
        continue;
      }

      let workingLines = lines;
      if (workingLines.length > 1 && /^#{3,4}\s+/.test(workingLines[0])) {
        blocks.push({
          kind: "subheading",
          text: workingLines[0].replace(/^#{3,4}\s+/, "").trim(),
        });
        workingLines = workingLines.slice(1);
      }

      const isListBlock = workingLines.every((line) => /^(?:[-*•]|\d+[.)])\s+/.test(line));
      if (isListBlock) {
        const items = workingLines.map((line) =>
          splitLeadLabel(line.replace(/^(?:[-*•]|\d+[.)])\s+/, "")),
        );
        pushBullets(items);
        continue;
      }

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
  }

  return { blocks, bulletCount, tableCount };
}

function trimCitationChildren(children: React.ReactNode): React.ReactNode {
  if (typeof children === "string") return children.trim();
  if (!Array.isArray(children)) return children;
  const trimmed = [...children];
  while (trimmed.length > 0 && typeof trimmed[0] === "string" && trimmed[0].trim() === "") {
    trimmed.shift();
  }
  while (
    trimmed.length > 0 &&
    typeof trimmed[trimmed.length - 1] === "string" &&
    trimmed[trimmed.length - 1].trim() === ""
  ) {
    trimmed.pop();
  }
  if (trimmed.length > 0 && typeof trimmed[0] === "string") {
    trimmed[0] = trimmed[0].trimStart();
  }
  if (trimmed.length > 0 && typeof trimmed[trimmed.length - 1] === "string") {
    trimmed[trimmed.length - 1] = trimmed[trimmed.length - 1].trimEnd();
  }
  return trimmed;
}

function CitationPillWithPreview({
  citeLabel,
  richSources,
  onCitationClick,
  activeLens = "all",
  followedByPunctuation = false,
  children,
}: {
  citeLabel: string;
  richSources: RichSource[];
  onCitationClick: (citeLabel: string) => void;
  activeLens?: ProvenanceCategory;
  followedByPunctuation?: boolean;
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
  const breadcrumbs = useMemo(
    () => parseBreadcrumbSegments(src?.section_path),
    [src?.section_path],
  );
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
      data-followed-by-punctuation={followedByPunctuation ? "true" : undefined}
      className={cn(
        "relative inline-flex max-w-full align-baseline",
        followedByPunctuation ? "ml-0.5 mr-0 gap-0 pr-0" : "",
      )}
      style={
        followedByPunctuation ? { marginRight: 0, paddingRight: 0 } : undefined
      }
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
        data-followed-by-punctuation={followedByPunctuation ? "true" : undefined}
        style={
          followedByPunctuation
            ? { margin: 0, paddingRight: "3px", gap: 0 }
            : { margin: 0 }
        }
        className={cn(
          "al-cite-pill mx-0 max-w-full font-sans tracking-normal transition-all duration-150",
          followedByPunctuation ? "mr-0 gap-0 pr-1" : "",
          matchesLens
            ? "ring-2 ring-[var(--al-gold)] shadow-sm -translate-y-[0.5px]"
            : dimmedByLens
              ? "opacity-40 hover:opacity-100 focus-visible:opacity-100"
              : "",
        )}
        aria-describedby={open ? tooltipId : undefined}
        title={
          src
            ? undefined
            : `Inspect verified source: ${citeLabel}`
        }
      >
        {trimCitationChildren(children)}
      </button>

      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          className={cn(
            "not-prose pointer-events-none absolute bottom-full z-50 mb-2 block w-72 max-w-[min(20rem,calc(100vw-2.5rem))] rounded-xl border border-[var(--al-gold)] bg-white p-3 text-left font-sans font-normal tracking-normal opacity-100 shadow-2xl dark:bg-[#161e2e] sm:w-80",
            align === "right" ? "right-0" : "left-0",
          )}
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
              <span>
                {src
                  ? matched.verified
                    ? "Verified source"
                    : "Matched source"
                  : "Citation"}
              </span>
            </span>
            {src?.page_number != null ? (
              <span className="shrink-0 rounded border border-[var(--al-outline)] bg-[var(--al-gray-bg)] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-[var(--al-on-surface)]">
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

const CITATION_PUNCT_START_RE = /^[.,;:!?)\]]/;
const CITATION_WS_ONLY_RE = /^[ \t\r\n\u00a0\u2000-\u200b\u202f]+$/;
const CITATION_LEADING_WS_BEFORE_PUNCT_RE =
  /^[ \t\r\n\u00a0\u2000-\u200b\u202f]+(?=[.,;:!?)\]])/;

function isInteractiveCitationNode(node: React.ReactNode): boolean {
  if (!isValidElement(node)) return false;
  const props = node.props as { href?: unknown; children?: React.ReactNode } | null;
  if (typeof props?.href === "string" && parseInteractiveCitationHref(props.href) !== null) {
    return true;
  }
  if (props?.children != null) {
    const kids = Children.toArray(props.children).filter(
      (child) => !(typeof child === "string" && child.length === 0),
    );
    if (kids.length > 0) {
      return isInteractiveCitationNode(kids[kids.length - 1]);
    }
  }
  return false;
}

function startsWithPunctuationNode(node: React.ReactNode): boolean {
  if (typeof node === "string") {
    return CITATION_PUNCT_START_RE.test(
      node.replace(/^[ \t\r\n\u00a0\u2000-\u200b\u202f]+/, ""),
    );
  }
  if (isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode } | null;
    if (props?.children != null) {
      const kids = Children.toArray(props.children).filter(
        (child) =>
          !(typeof child === "string" && (child.length === 0 || CITATION_WS_ONLY_RE.test(child))),
      );
      if (kids.length > 0) {
        return startsWithPunctuationNode(kids[0]);
      }
    }
  }
  return false;
}

function markCitationFollowedByPunctuation(node: React.ReactNode): React.ReactNode {
  if (!isValidElement(node)) return node;
  const props = node.props as { href?: unknown; children?: React.ReactNode } | null;
  if (typeof props?.href === "string" && parseInteractiveCitationHref(props.href) !== null) {
    return cloneElement(node as React.ReactElement<Record<string, unknown>>, {
      "data-followed-by-punctuation": true,
    });
  }
  if (props?.children != null) {
    const kids = Children.toArray(props.children);
    for (let idx = kids.length - 1; idx >= 0; idx -= 1) {
      const child = kids[idx];
      if (typeof child === "string" && child.length === 0) continue;
      if (isInteractiveCitationNode(child)) {
        const nextKids: React.ReactNode[] = [...kids];
        nextKids[idx] = markCitationFollowedByPunctuation(child);
        return cloneElement(
          node as React.ReactElement<Record<string, unknown>>,
          undefined,
          ...nextKids,
        );
      }
      break;
    }
  }
  return node;
}

function trimPostCitationPunctuationSpace(children: React.ReactNode): React.ReactNode {
  const nodes = Children.toArray(children);
  if (nodes.length < 2) return children;
  const out: React.ReactNode[] = [];
  let changed = false;

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (isInteractiveCitationNode(node)) {
      let nextIdx = i + 1;
      while (nextIdx < nodes.length) {
        const candidate = nodes[nextIdx];
        if (
          typeof candidate === "string" &&
          (candidate.length === 0 || CITATION_WS_ONLY_RE.test(candidate))
        ) {
          nextIdx += 1;
        } else {
          break;
        }
      }

      if (nextIdx < nodes.length && startsWithPunctuationNode(nodes[nextIdx])) {
        changed = true;
        out.push(markCitationFollowedByPunctuation(node));
        const punctNode = nodes[nextIdx];
        if (typeof punctNode === "string") {
          out.push(punctNode.replace(CITATION_LEADING_WS_BEFORE_PUNCT_RE, ""));
        } else {
          out.push(punctNode);
        }
        i = nextIdx;
        continue;
      }
    }
    out.push(node);
  }

  return changed ? out : children;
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
          : "prose prose-sm min-w-0 max-w-full break-words [overflow-wrap:anywhere] prose-headings:mt-0 prose-p:leading-6 prose-li:my-1 prose-code:break-words prose-pre:max-w-full prose-pre:overflow-x-auto dark:prose-invert"
      }
    >
      <ReactMarkdown
        components={{
          p: ({ children: pChildren, ...rest }) => (
            <p {...rest}>{trimPostCitationPunctuationSpace(pChildren)}</p>
          ),
          li: ({ children: liChildren, ...rest }) => (
            <li {...rest}>{trimPostCitationPunctuationSpace(liChildren)}</li>
          ),
          strong: ({ children: strongChildren, ...rest }) => (
            <strong {...rest}>{trimPostCitationPunctuationSpace(strongChildren)}</strong>
          ),
          em: ({ children: emChildren, ...rest }) => (
            <em {...rest}>{trimPostCitationPunctuationSpace(emChildren)}</em>
          ),
          blockquote: ({ children: bqChildren, ...rest }) => (
            <blockquote {...rest}>{trimPostCitationPunctuationSpace(bqChildren)}</blockquote>
          ),
          td: ({ children: tdChildren, ...rest }) => (
            <td {...rest}>{trimPostCitationPunctuationSpace(tdChildren)}</td>
          ),
          th: ({ children: thChildren, ...rest }) => (
            <th {...rest}>{trimPostCitationPunctuationSpace(thChildren)}</th>
          ),
          span: ({ children: spanChildren, ...rest }) => (
            <span {...rest}>{trimPostCitationPunctuationSpace(spanChildren)}</span>
          ),
          a: ({ href, children: linkChildren, ...rest }) => {
            const restRecord = rest as Record<string, unknown>;
            const followedByPunctuation = Boolean(restRecord["data-followed-by-punctuation"]);
            const url = typeof href === "string" ? href : "";
            const citeLabel = parseInteractiveCitationHref(url);
            if (citeLabel !== null) {
              return (
                <CitationPillWithPreview
                  citeLabel={citeLabel}
                  richSources={richSources}
                  onCitationClick={onCitationClick}
                  activeLens={activeLens}
                  followedByPunctuation={followedByPunctuation}
                >
                  {linkChildren}
                </CitationPillWithPreview>
              );
            }
            const cleanRest = { ...restRecord };
            delete cleanRest["data-followed-by-punctuation"];
            const trimmedUrl = url.trim();
            const safeExternal = isSafeHttpCitationUrl(trimmedUrl);
            const safeInternal =
              trimmedUrl.startsWith("#") ||
              (trimmedUrl.startsWith("/") && !trimmedUrl.startsWith("//"));
            if (!safeExternal && !safeInternal) {
              return (
                <span className="break-words [overflow-wrap:anywhere] font-medium text-[var(--al-on-surface)]">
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
                {...(cleanRest as React.ComponentPropsWithoutRef<"a">)}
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

function isNumericTableCell(value: string): boolean {
  const cleaned = value.replace(/\*\*/g, "").trim();
  return /^(?:HK\$|\$|€|£)?[+-]?\d[\d,.]*(?:%|[xX]|[BMKT])?(?:\s*(?:to|→|-|–)\s*(?:HK\$|\$|€|£)?[+-]?\d[\d,.]*(?:%|[xX]|[BMKT])?)?$/.test(
    cleaned,
  );
}

function StructuredMarkdownTable({
  table,
  richSources,
  onCitationClick,
  activeLens,
}: {
  table: ParsedMarkdownTable;
  richSources: RichSource[];
  onCitationClick: (citeLabel: string) => void;
  activeLens: ProvenanceCategory;
}) {
  return (
    <div
      data-testid="structured-markdown-table"
      className="al-print-block overflow-hidden rounded-xl border"
      style={{
        borderColor: "var(--al-outline)",
        background: "var(--al-surface)",
      }}
    >
      <div className="max-w-full overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b text-[11px] uppercase tracking-wider"
              style={{
                borderColor: "var(--al-outline)",
                color: "var(--al-on-surface-muted)",
                background: "var(--al-surface-elevated)",
              }}
            >
              {table.headers.map((header, hIdx) => (
                <th
                  key={`hdr-${hIdx}`}
                  className="whitespace-nowrap px-3.5 py-2.5 font-semibold"
                >
                  {header.replace(/\*\*/g, "")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
            {table.rows.map((row, rIdx) => (
              <tr key={`row-${rIdx}`} className="align-top">
                {row.map((cell, cIdx) => {
                  const trimmed = cell.trim();
                  const upperClean = trimmed.replace(/\*\*/g, "").toUpperCase();
                  if (
                    upperClean === "BULLISH" ||
                    upperClean === "BEARISH" ||
                    upperClean === "NEUTRAL"
                  ) {
                    return (
                      <td key={`cell-${rIdx}-${cIdx}`} className="whitespace-nowrap px-3.5 py-2.5">
                        <Pill variant={SIGNAL_VARIANT[upperClean as Signal]}>
                          {upperClean.toLowerCase()}
                        </Pill>
                      </td>
                    );
                  }
                  const numeric = isNumericTableCell(trimmed);
                  return (
                    <td
                      key={`cell-${rIdx}-${cIdx}`}
                      className={cn(
                        "px-3.5 py-2.5 leading-5 text-[var(--al-on-surface)]",
                        numeric
                          ? "whitespace-nowrap font-mono font-semibold tabular-nums"
                          : cIdx === 0
                            ? "font-semibold"
                            : "",
                      )}
                    >
                      {trimmed ? (
                        <MarkdownBlock
                          richSources={richSources}
                          onCitationClick={onCitationClick}
                          activeLens={activeLens}
                          className="text-xs leading-5 [&_p]:m-0"
                        >
                          {formatCitationsMarkdown(trimmed)}
                        </MarkdownBlock>
                      ) : (
                        <span style={{ color: "var(--al-on-surface-muted)" }}>—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const LENS_PILL_BASE =
  "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold leading-none transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]";

const LENS_PILL_ACTIVE =
  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";

const LENS_PILL_INACTIVE =
  "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white";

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
            className={cn(
              LENS_PILL_BASE,
              activeLens === "all" ? LENS_PILL_ACTIVE : LENS_PILL_INACTIVE,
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
                  LENS_PILL_BASE,
                  isActive ? LENS_PILL_ACTIVE : LENS_PILL_INACTIVE,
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

type ReportDetailWithSignalCards = ReportDetail & {
  signal_cards?: Array<Partial<SignalCard> & { ticker?: string | null }> | null;
};

function ReportPredPinButton({
  ticker,
  isPinned,
  onTogglePin,
}: {
  ticker: string;
  isPinned: boolean;
  onTogglePin: (ticker: string) => void;
}) {
  if (!ticker) return null;
  return (
    <button
      type="button"
      data-testid={`report-pred-pin-${ticker}`}
      aria-pressed={isPinned}
      data-pinned={isPinned ? "true" : "false"}
      onClick={() => onTogglePin(ticker)}
      title={isPinned ? `Unpin ${ticker} from Stalk` : `Pin ${ticker} to Stalk`}
      className={cn(
        "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
        isPinned
          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf2d4] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200",
      )}
    >
      {isPinned ? (
        <>
          <Star className="size-3 shrink-0 fill-current" aria-hidden="true" />
          <span>Pinned</span>
        </>
      ) : (
        <>
          <Star
            className="size-3 shrink-0"
            style={{ color: "var(--al-gold)" }}
            aria-hidden="true"
          />
          <span>Pin</span>
        </>
      )}
    </button>
  );
}

type DirectionalCallFilter = "all" | "BULLISH" | "BEARISH" | "NEUTRAL" | "in_book";

const DIRECTIONAL_CALL_FILTER_PILL_BASE =
  "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none tabular-nums transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]";

const DIRECTIONAL_CALL_FILTER_PILL_ACTIVE =
  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";

const DIRECTIONAL_CALL_FILTER_PILL_INACTIVE =
  "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white";

function normalizeCallDirection(raw: string | null | undefined): Signal {
  const normalized = (raw ?? "NEUTRAL").trim().toUpperCase();
  if (normalized === "BULLISH" || normalized === "BEARISH" || normalized === "NEUTRAL") {
    return normalized;
  }
  return "NEUTRAL";
}

function DirectionalCallsTable({
  reportId,
  predictions,
  parsedSignals,
  pricesByTicker,
  latestCardIdByTicker,
  isHkReport,
  richSources,
  activeLens,
  onCitationClick,
  pinnedTickerSet,
  ownedTickerSet,
  onTogglePin,
}: {
  reportId: number;
  predictions: Prediction[];
  parsedSignals: ReturnType<typeof extractSignals>;
  pricesByTicker: Map<string, number>;
  latestCardIdByTicker: Map<string, number>;
  isHkReport: boolean;
  richSources: RichSource[];
  activeLens: ProvenanceCategory;
  onCitationClick: (label: string) => void;
  pinnedTickerSet: ReadonlySet<string>;
  ownedTickerSet: ReadonlySet<string>;
  onTogglePin: (ticker: string) => void;
}) {
  const [selectedFilterState, setSelectedFilterState] = useState<{
    reportId: number;
    filter: DirectionalCallFilter;
  }>({ reportId, filter: "all" });

  const hasPredictions = predictions.length > 0;
  const callCount = hasPredictions ? predictions.length : parsedSignals.length;

  const {
    bullishCount,
    bearishCount,
    neutralCount,
    inBookCount,
    distinctStanceCount,
  } = useMemo(() => {
    let bullish = 0;
    let bearish = 0;
    let neutral = 0;
    let inBook = 0;

    if (hasPredictions) {
      for (const prediction of predictions) {
        const direction = normalizeCallDirection(prediction.ai_direction);
        if (direction === "BULLISH") bullish += 1;
        else if (direction === "BEARISH") bearish += 1;
        else neutral += 1;

        const canonical = canonicalizeReportTicker(prediction.ticker);
        if (canonical && ownedTickerSet.has(canonical)) {
          inBook += 1;
        }
      }
    } else {
      for (const signal of parsedSignals) {
        const direction = normalizeCallDirection(signal.direction);
        if (direction === "BULLISH") bullish += 1;
        else if (direction === "BEARISH") bearish += 1;
        else neutral += 1;

        const canonical = canonicalizeReportTicker(signal.ticker);
        if (canonical && ownedTickerSet.has(canonical)) {
          inBook += 1;
        }
      }
    }

    const distinctStances = [bullish, bearish, neutral].filter(
      (n) => n > 0,
    ).length;

    return {
      bullishCount: bullish,
      bearishCount: bearish,
      neutralCount: neutral,
      inBookCount: inBook,
      distinctStanceCount: distinctStances,
    };
  }, [hasPredictions, ownedTickerSet, parsedSignals, predictions]);

  const showFilterBar =
    callCount >= 2 && (distinctStanceCount >= 2 || inBookCount > 0);

  const selectedFilter: DirectionalCallFilter =
    selectedFilterState.reportId === reportId
      ? selectedFilterState.filter
      : "all";

  const bucketCounts: Record<DirectionalCallFilter, number> = {
    all: callCount,
    BULLISH: bullishCount,
    BEARISH: bearishCount,
    NEUTRAL: neutralCount,
    in_book: inBookCount,
  };

  const effectiveFilter: DirectionalCallFilter =
    showFilterBar &&
    selectedFilter !== "all" &&
    bucketCounts[selectedFilter] > 0
      ? selectedFilter
      : "all";

  const visiblePredictions = useMemo(() => {
    if (!hasPredictions) return [];
    if (effectiveFilter === "all") return predictions;
    return predictions.filter((prediction) => {
      if (effectiveFilter === "in_book") {
        const canonical = canonicalizeReportTicker(prediction.ticker);
        return Boolean(canonical && ownedTickerSet.has(canonical));
      }
      return normalizeCallDirection(prediction.ai_direction) === effectiveFilter;
    });
  }, [effectiveFilter, hasPredictions, ownedTickerSet, predictions]);

  const visibleParsedSignals = useMemo(() => {
    if (hasPredictions) return [];
    if (effectiveFilter === "all") return parsedSignals;
    return parsedSignals.filter((signal) => {
      if (effectiveFilter === "in_book") {
        const canonical = canonicalizeReportTicker(signal.ticker);
        return Boolean(canonical && ownedTickerSet.has(canonical));
      }
      return normalizeCallDirection(signal.direction) === effectiveFilter;
    });
  }, [effectiveFilter, hasPredictions, ownedTickerSet, parsedSignals]);

  if (callCount === 0) return null;

  const visibleCount = hasPredictions
    ? visiblePredictions.length
    : visibleParsedSignals.length;

  const filterOptions: Array<{
    id: DirectionalCallFilter;
    testId: string;
    label: string;
    isInBookOption?: boolean;
  }> = [
    {
      id: "all",
      testId: "report-calls-filter-all",
      label: `All (${callCount})`,
    },
  ];
  if (bullishCount > 0) {
    filterOptions.push({
      id: "BULLISH",
      testId: "report-calls-filter-bullish",
      label: `Bullish (${bullishCount})`,
    });
  }
  if (bearishCount > 0) {
    filterOptions.push({
      id: "BEARISH",
      testId: "report-calls-filter-bearish",
      label: `Bearish (${bearishCount})`,
    });
  }
  if (neutralCount > 0) {
    filterOptions.push({
      id: "NEUTRAL",
      testId: "report-calls-filter-neutral",
      label: `Neutral (${neutralCount})`,
    });
  }
  if (inBookCount > 0) {
    filterOptions.push({
      id: "in_book",
      testId: "report-calls-filter-in-book",
      label: `In Book (${inBookCount})`,
      isInBookOption: true,
    });
  }

  function handleSelectFilter(nextFilter: DirectionalCallFilter) {
    setSelectedFilterState({ reportId, filter: nextFilter });
    playDeskSound("tick");
  }

  return (
    <section
      data-testid="report-directional-calls"
      className="al-print-block min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
        }}
      >
        <div className="min-w-0">
          <div className="al-eyebrow">Valuation &amp; Outcome Distribution</div>
          <h2 className="mt-0.5 text-sm font-bold sm:text-base">
            One-Week Directional Calls
          </h2>
        </div>
        <Pill
          data-testid="report-calls-count-pill"
          variant="gray"
          className="normal-case tabular-nums"
        >
          {effectiveFilter === "all"
            ? `${callCount} ${callCount === 1 ? "call" : "calls"}`
            : `Showing ${visibleCount} of ${callCount} calls`}
        </Pill>
      </div>

      {showFilterBar ? (
        <div
          data-testid="report-calls-filter-bar"
          role="group"
          aria-label="Filter directional calls"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 border-b px-4 py-2.5 sm:px-5"
          style={{
            borderColor: "var(--al-outline)",
            background: "var(--al-surface)",
          }}
        >
          {filterOptions.map((option) => {
            const isActive = effectiveFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                data-testid={option.testId}
                aria-pressed={isActive}
                data-active={isActive ? "true" : "false"}
                onClick={() => handleSelectFilter(option.id)}
                className={cn(
                  DIRECTIONAL_CALL_FILTER_PILL_BASE,
                  isActive
                    ? DIRECTIONAL_CALL_FILTER_PILL_ACTIVE
                    : DIRECTIONAL_CALL_FILTER_PILL_INACTIVE,
                )}
              >
                {option.isInBookOption ? (
                  <Briefcase className="size-3 shrink-0" aria-hidden="true" />
                ) : null}
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="max-w-full overflow-x-auto">
        {hasPredictions ? (
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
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
                <th className="px-3 py-2.5 font-semibold">Price Window</th>
                <th className="px-3 py-2.5 font-semibold">Realized 1W</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Expected Move &amp; Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
              {visiblePredictions.map((prediction) => {
                const direction = normalizeCallDirection(prediction.ai_direction);
                const variant = SIGNAL_VARIANT[direction] ?? "gray";
                const isHkd = isHkReport || prediction.ticker.toUpperCase().endsWith(".HK");
                const result =
                  prediction.prediction_correct == null
                    ? { label: "pending", variant: "gray" as PillVariant }
                    : prediction.prediction_correct
                      ? { label: "correct", variant: "green" as PillVariant }
                      : { label: "missed", variant: "red" as PillVariant };
                const actualChange = prediction.actual_change_1w;
                const normalizedTicker = prediction.ticker.trim().toUpperCase();
                const canonicalTicker = canonicalizeReportTicker(prediction.ticker);
                const isPinned = Boolean(
                  canonicalTicker && pinnedTickerSet.has(canonicalTicker),
                );
                const isInBook = Boolean(
                  canonicalTicker && ownedTickerSet.has(canonicalTicker),
                );
                const encodedTicker = encodeURIComponent(prediction.ticker);
                const deskHref = `/tickers?ticker=${encodedTicker}`;
                const resolvedCardId =
                  prediction.signal_card_id ??
                  latestCardIdByTicker.get(normalizedTicker) ??
                  null;
                const cardHref =
                  resolvedCardId != null
                    ? `/signals/${resolvedCardId}`
                    : `/signals?ticker=${encodedTicker}`;
                const targetHref = resolvedCardId != null ? cardHref : deskHref;

                return (
                  <tr
                    key={prediction.id}
                    data-testid={`directional-call-row-${prediction.ticker}`}
                    className="align-top transition-colors hover:bg-[var(--al-hover)]"
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex flex-col items-start gap-1.5">
                        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                          <Link
                            href={targetHref}
                            className="group inline-flex items-center gap-1 font-mono text-sm font-bold text-[var(--al-on-surface)] no-underline transition-colors hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                          >
                            <span>{prediction.ticker}</span>
                            <ArrowUpRight
                              className="al-print-hide size-3.5 shrink-0 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)] print:hidden"
                              aria-hidden
                            />
                          </Link>
                          {isInBook ? (
                            <span
                              data-testid={`report-call-in-book-${canonicalTicker}`}
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            >
                              <Briefcase className="size-2.5 shrink-0" aria-hidden="true" />
                              <span>In Book</span>
                            </span>
                          ) : null}
                        </div>
                        <div
                          data-testid={`directional-call-actions-${prediction.ticker}`}
                          className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-1 print:hidden"
                        >
                          <Link
                            href={deskHref}
                            title={`Open ${prediction.ticker} on Decision Desk`}
                            className="inline-flex items-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--al-on-surface-muted)] no-underline transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                          >
                            Desk →
                          </Link>
                          <Link
                            href={cardHref}
                            title={
                              resolvedCardId != null
                                ? `Open ${prediction.ticker} Signal Card #${resolvedCardId}`
                                : `Browse ${prediction.ticker} Signal Cards`
                            }
                            className="inline-flex items-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--al-on-surface-muted)] no-underline transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                          >
                            Card ↗
                          </Link>
                          <ReportPredPinButton
                            ticker={canonicalTicker}
                            isPinned={isPinned}
                            onTogglePin={onTogglePin}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <Pill variant={variant}>{direction.toLowerCase()}</Pill>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-[var(--al-on-surface)]">
                      {fmtMoney(prediction.price_at_report, isHkd)} at report
                      {prediction.price_1w_later != null
                        ? ` → ${fmtMoney(prediction.price_1w_later, isHkd)}`
                        : " → awaiting"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {actualChange != null ? (
                        <div className="flex min-w-[96px] items-center gap-2">
                          <div className="bar-track h-1.5 flex-1">
                            <div
                              className={
                                actualChange >= 0
                                  ? "bar-fill bar-bullish"
                                  : "bar-fill bar-bearish"
                              }
                              style={{
                                width: `${Math.min(100, Math.max(10, Math.abs(actualChange) * 8))}%`,
                              }}
                            />
                          </div>
                          <span
                            className="font-mono font-bold tabular-nums"
                            style={{
                              color:
                                actualChange >= 0
                                  ? "var(--al-green-fg)"
                                  : "var(--al-red-fg)",
                            }}
                          >
                            {fmtSignedPct(actualChange)}
                          </span>
                        </div>
                      ) : (
                        <span style={{ color: "var(--al-on-surface-muted)" }}>—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <Pill variant={result.variant}>{result.label}</Pill>
                    </td>
                    <td className="max-w-[360px] px-4 py-3 leading-5">
                      {prediction.ai_predicted_change ? (
                        <div className="font-semibold text-[var(--al-on-surface)]">
                          Expected move: {prediction.ai_predicted_change}
                        </div>
                      ) : null}
                      {prediction.ai_reasoning ? (
                        <div
                          className="mt-0.5"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          <MarkdownBlock
                            richSources={richSources}
                            onCitationClick={onCitationClick}
                            activeLens={activeLens}
                            className="text-xs leading-5 [&_p]:m-0"
                          >
                            {formatCitationsMarkdown(prediction.ai_reasoning)}
                          </MarkdownBlock>
                        </div>
                      ) : null}
                      {prediction.ai_risk ? (
                        <div
                          className="mt-1 flex min-w-0 items-start gap-1.5 text-[11px]"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
                          <span className="min-w-0 break-words">{prediction.ai_risk}</span>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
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
                <th className="px-3 py-2.5 font-semibold">Spot Price</th>
                <th className="px-3 py-2.5 font-semibold">Expected Move</th>
                <th className="px-4 py-2.5 font-semibold">Rationale &amp; Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
              {visibleParsedSignals.map((signal) => {
                const direction = normalizeCallDirection(signal.direction);
                const isHkd = isHkReport || signal.ticker.toUpperCase().endsWith(".HK");
                const normalizedTicker = signal.ticker.trim().toUpperCase();
                const canonicalTicker = canonicalizeReportTicker(signal.ticker);
                const isPinned = Boolean(
                  canonicalTicker && pinnedTickerSet.has(canonicalTicker),
                );
                const isInBook = Boolean(
                  canonicalTicker && ownedTickerSet.has(canonicalTicker),
                );
                const spot = pricesByTicker.get(normalizedTicker) ?? null;
                const encodedTicker = encodeURIComponent(signal.ticker);
                const deskHref = `/tickers?ticker=${encodedTicker}`;
                const resolvedCardId = latestCardIdByTicker.get(normalizedTicker) ?? null;
                const cardHref =
                  resolvedCardId != null
                    ? `/signals/${resolvedCardId}`
                    : `/signals?ticker=${encodedTicker}`;
                const targetHref = resolvedCardId != null ? cardHref : deskHref;
                return (
                  <tr
                    key={signal.ticker}
                    data-testid={`directional-call-row-${signal.ticker}`}
                    className="align-top transition-colors hover:bg-[var(--al-hover)]"
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex flex-col items-start gap-1.5">
                        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                          <Link
                            href={targetHref}
                            className="group inline-flex items-center gap-1 font-mono text-sm font-bold text-[var(--al-on-surface)] no-underline transition-colors hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                          >
                            <span>{signal.ticker}</span>
                            <ArrowUpRight
                              className="al-print-hide size-3.5 shrink-0 text-[var(--al-on-surface-muted)] group-hover:text-[var(--al-gold)] print:hidden"
                              aria-hidden
                            />
                          </Link>
                          {isInBook ? (
                            <span
                              data-testid={`report-call-in-book-${canonicalTicker}`}
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            >
                              <Briefcase className="size-2.5 shrink-0" aria-hidden="true" />
                              <span>In Book</span>
                            </span>
                          ) : null}
                        </div>
                        <div
                          data-testid={`directional-call-actions-${signal.ticker}`}
                          className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-1 print:hidden"
                        >
                          <Link
                            href={deskHref}
                            title={`Open ${signal.ticker} on Decision Desk`}
                            className="inline-flex items-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--al-on-surface-muted)] no-underline transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                          >
                            Desk →
                          </Link>
                          <Link
                            href={cardHref}
                            title={
                              resolvedCardId != null
                                ? `Open ${signal.ticker} Signal Card #${resolvedCardId}`
                                : `Browse ${signal.ticker} Signal Cards`
                            }
                            className="inline-flex items-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--al-on-surface-muted)] no-underline transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                          >
                            Card ↗
                          </Link>
                          <ReportPredPinButton
                            ticker={canonicalTicker}
                            isPinned={isPinned}
                            onTogglePin={onTogglePin}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <Pill variant={SIGNAL_VARIANT[direction]}>
                        {direction.toLowerCase()}
                      </Pill>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-[var(--al-on-surface)]">
                      {spot != null ? fmtMoney(spot, isHkd) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-semibold text-[var(--al-on-surface)]">
                      {signal.move || "—"}
                    </td>
                    <td className="max-w-[380px] px-4 py-3 leading-5">
                      {signal.reasoning ? (
                        <div style={{ color: "var(--al-on-surface-muted)" }}>
                          <MarkdownBlock
                            richSources={richSources}
                            onCitationClick={onCitationClick}
                            activeLens={activeLens}
                            className="text-xs leading-5 [&_p]:m-0"
                          >
                            {formatCitationsMarkdown(signal.reasoning)}
                          </MarkdownBlock>
                        </div>
                      ) : null}
                      {signal.risk ? (
                        <div
                          className="mt-1 flex min-w-0 items-start gap-1.5 text-[11px]"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
                          <span className="min-w-0 break-words">{signal.risk}</span>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

function TechnicalSnapshotTable({
  rows,
  isHkReport,
}: {
  rows: Array<Record<string, unknown>>;
  isHkReport: boolean;
}) {
  if (!rows.length) return null;
  const preferredKeys = [
    "price",
    "rsi",
    "macd_signal",
    "trend",
    "change_1w_pct",
    "sma_20",
    "sma_50",
  ];
  const visibleRows = rows.slice(0, 8);
  const activeKeys = preferredKeys.filter((key) =>
    visibleRows.some((row) => row[key] != null && String(row[key]).trim() !== ""),
  );

  if (activeKeys.length === 0) return null;

  return (
    <section
      data-testid="report-technical-snapshot"
      className="al-print-block min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
        }}
      >
        <div className="min-w-0">
          <div className="al-eyebrow">Market &amp; Technical Levels</div>
          <h2 className="mt-0.5 text-sm font-bold sm:text-base">Technical Snapshot</h2>
        </div>
        <Pill variant="gray" className="normal-case tabular-nums">
          {rows.length} {rows.length === 1 ? "ticker" : "tickers"}
        </Pill>
      </div>

      <div className="max-w-full overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b text-[11px] uppercase tracking-wider"
              style={{
                borderColor: "var(--al-outline)",
                color: "var(--al-on-surface-muted)",
              }}
            >
              <th className="px-4 py-2.5 font-semibold">Ticker</th>
              {activeKeys.map((key) => (
                <th key={key} className="whitespace-nowrap px-3 py-2.5 font-semibold">
                  {TECH_COLUMN_LABELS[key] ?? key.replaceAll("_", " ")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
            {visibleRows.map((row, index) => {
              const ticker = String(row.ticker ?? row.symbol ?? `Ticker ${index + 1}`);
              const isHkd = isHkReport || ticker.toUpperCase().endsWith(".HK");
              return (
                <tr key={`${ticker}-${index}`} className="align-middle">
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-sm font-bold text-[var(--al-on-surface)]">
                    <Link
                      href={`/tickers?ticker=${encodeURIComponent(ticker)}`}
                      className="text-inherit no-underline transition-colors hover:text-[var(--al-gold)]"
                    >
                      {ticker}
                    </Link>
                  </td>
                  {activeKeys.map((key) => {
                    const rawVal = row[key];
                    if (rawVal == null || String(rawVal).trim() === "") {
                      return (
                        <td
                          key={key}
                          className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          —
                        </td>
                      );
                    }
                    if (PRICE_TECH_KEYS.has(key)) {
                      const numeric = asNumber(rawVal);
                      return (
                        <td
                          key={key}
                          className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold tabular-nums text-[var(--al-on-surface)]"
                        >
                          {numeric != null ? fmtMoney(numeric, isHkd) : String(rawVal)}
                        </td>
                      );
                    }
                    if (key === "change_1w_pct") {
                      const pct = asNumber(rawVal);
                      return (
                        <td
                          key={key}
                          className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold tabular-nums"
                          style={
                            pct != null
                              ? {
                                  color:
                                    pct >= 0 ? "var(--al-green-fg)" : "var(--al-red-fg)",
                                }
                              : undefined
                          }
                        >
                          {pct != null ? fmtSignedPct(pct) : String(rawVal)}
                        </td>
                      );
                    }
                    if (key === "trend" || key === "macd_signal") {
                      return (
                        <td key={key} className="whitespace-nowrap px-3 py-2.5">
                          <Pill variant="gray">{String(rawVal)}</Pill>
                        </td>
                      );
                    }
                    return (
                      <td
                        key={key}
                        className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-[var(--al-on-surface)]"
                      >
                        {String(rawVal)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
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
    <section
      id="source-pack"
      className="al-print-block min-w-0 max-w-full space-y-4 overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <LinkIcon
            className="size-4 shrink-0 text-[var(--al-on-surface-muted)]"
            aria-hidden
          />
          <div className="min-w-0">
            <div className="al-eyebrow">Verified Source Pack</div>
            <h2 className="mt-0.5 text-sm font-bold sm:text-base">
              Retrieved evidence &amp; news
            </h2>
          </div>
        </div>
        <Pill variant="gray" className="normal-case tabular-nums">
          {activeLens === "all"
            ? `${richSources.length} grounded ${richSources.length === 1 ? "source" : "sources"}`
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
            <span className="font-semibold tabular-nums">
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
                      <span className="inline-flex size-5 items-center justify-center rounded border border-[var(--al-outline)] font-mono text-[10px] font-bold tabular-nums">
                        {originalIndex + 1}
                      </span>
                      <Pill variant="gray" className="normal-case">
                        {LENS_LABELS[category]}
                      </Pill>
                      {source.retrieval_method ? (
                        <Pill variant="gray">
                          {source.retrieval_method.replaceAll("_", " ")}
                        </Pill>
                      ) : null}
                      {source.page_number != null ? (
                        <span className="rounded border border-[var(--al-outline)] bg-[var(--al-gray-bg)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--al-on-surface)]">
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
                        className="al-print-hide shrink-0 rounded-md p-1 transition-colors hover:bg-[var(--al-hover)] print:hidden"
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
                  <span className="al-print-hide shrink-0 font-semibold text-[var(--al-on-surface)] print:hidden">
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

export default function ReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const reportId = Number(id);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [activeLens, setActiveLens] = useState<ProvenanceCategory>("all");
  const [viewMode, setViewMode] = useState<"compact" | "prose">("compact");
  const [isFocusWidth, setIsFocusWidth] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});
  const [activeSectionSelection, setActiveSectionSelection] = useState<{
    reportId: number;
    idx: number;
  }>({ reportId, idx: 0 });
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [savedNoteKey, setSavedNoteKey] = useState<string | null>(null);
  const [blitzState, setBlitzState] = useState<{
    reportId: number;
    ticker: string;
    queue: string[];
  } | null>(null);
  const copyBriefTimerRef = useRef<number | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const portfolio = usePortfolioState();
  const pinnedTickers = usePinnedTickers();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyBriefTimerRef.current != null) {
        window.clearTimeout(copyBriefTimerRef.current);
        copyBriefTimerRef.current = null;
      }
      if (saveNoteTimerRef.current != null) {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  const { data: report, isLoading, isError } = useQuery({
    queryKey: ["report", reportId],
    queryFn: () => api.fetchReport(reportId),
    enabled: !Number.isNaN(reportId),
  });

  const { data: recentSignals } = useQuery<{ items: SignalCard[] }>({
    queryKey: ["report-ticker-cards", reportId],
    queryFn: async () => {
      try {
        const res = await api.fetchSignals?.({ page: 1, page_size: 40 });
        return res && Array.isArray(res.items) ? res : { items: [] };
      } catch {
        return { items: [] };
      }
    },
    enabled: !Number.isNaN(reportId),
    staleTime: 60_000,
  });

  const latestCardIdByTicker = useMemo(() => {
    const bestByTicker = new Map<string, { id: number; time: number }>();
    for (const card of recentSignals?.items ?? []) {
      const ticker = (card.ticker ?? "").trim().toUpperCase();
      if (!ticker || typeof card.id !== "number" || !Number.isFinite(card.id)) {
        continue;
      }
      const parsedTs = card.created_at ? Date.parse(card.created_at) : Number.NaN;
      const time = Number.isFinite(parsedTs) ? parsedTs : Number.NEGATIVE_INFINITY;
      const prev = bestByTicker.get(ticker);
      if (
        !prev ||
        time > prev.time ||
        (time === prev.time && card.id > prev.id)
      ) {
        bestByTicker.set(ticker, { id: card.id, time });
      }
    }
    const map = new Map<string, number>();
    for (const [ticker, entry] of bestByTicker.entries()) {
      map.set(ticker, entry.id);
    }
    return map;
  }, [recentSignals?.items]);

  const parsed = useMemo(() => {
    const analysis = report?.analysis?.trim() ?? "";
    const parsedSignals = extractSignals(analysis);
    const sections = parseReportSections(analysis);
    const predictionReasonings = Array.isArray(report?.predictions)
      ? report.predictions.map((pred) => pred.ai_reasoning)
      : [];
    const thesis = extractSanitizedReportThesis(analysis, sections, [
      ...predictionReasonings,
      ...parsedSignals.map((sig) => sig.reasoning),
      report?.news_summary,
    ]);
    return {
      analysis,
      thesis,
      parsedSignals,
      sections,
    };
  }, [report]);

  const structuredSections = useMemo(() => {
    const baseSections = parsed.sections.length
      ? parsed.sections
      : parsed.analysis
        ? [{ heading: "Sector Analysis", content: parsed.analysis }]
        : [];
    return baseSections.map((sec) => ({
      ...sec,
      structured: parseSectionIntoStructuredBlocks(sec.content),
      proseChunks: splitMarkdownWithTables(sec.content),
    }));
  }, [parsed.analysis, parsed.sections]);

  const tocItems = useMemo(
    () =>
      structuredSections.map((sec, idx) => ({
        idx,
        number: String(idx + 1).padStart(2, "0"),
        heading: sec.heading,
        shortTitle: formatReportTocShortTitle(sec.heading),
      })),
    [structuredSections],
  );

  const analysisWordCount = useMemo(
    () => countAnalysisWords(parsed.analysis),
    [parsed.analysis],
  );

  const estimatedReadMinutes = useMemo(
    () => estimateReportReadMinutes(analysisWordCount),
    [analysisWordCount],
  );

  const resolvedActiveSectionIdx =
    activeSectionSelection.reportId === reportId &&
    activeSectionSelection.idx >= 0 &&
    activeSectionSelection.idx < structuredSections.length
      ? activeSectionSelection.idx
      : 0;

  const allCollapsed = useMemo(
    () =>
      structuredSections.length > 0 &&
      structuredSections.every((_, idx) =>
        Boolean(collapsedSections[`${reportId}:${idx}`]),
      ),
    [collapsedSections, reportId, structuredSections],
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
        Boolean(prev[`${reportId}:${idx}`]),
      );
      const next = { ...prev };
      if (currentlyAllCollapsed) {
        for (let idx = 0; idx < structuredSections.length; idx += 1) {
          delete next[`${reportId}:${idx}`];
        }
      } else {
        for (let idx = 0; idx < structuredSections.length; idx += 1) {
          next[`${reportId}:${idx}`] = true;
        }
      }
      return next;
    });
  }, [reportId, structuredSections]);

  const handleToggleSection = useCallback(
    (idx: number) => {
      playDeskSound("tick");
      const scopedKey = `${reportId}:${idx}`;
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
    [reportId],
  );

  const handleSelectViewMode = useCallback(
    (nextMode: "compact" | "prose") => {
      if (nextMode === viewMode) return;
      playDeskSound("tick");
      setViewMode(nextMode);
    },
    [viewMode],
  );

  const handleJumpToSection = useCallback(
    (idx: number) => {
      playDeskSound("tick");
      setActiveSectionSelection({ reportId, idx });
      setCollapsedSections((prev) => {
        const scopedKey = `${reportId}:${idx}`;
        if (!prev[scopedKey]) return prev;
        const next = { ...prev };
        delete next[scopedKey];
        return next;
      });
      if (typeof document === "undefined") return;
      const target = document.getElementById(`report-section-${idx}`);
      if (target && typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [reportId],
  );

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

  const filingsCount = Array.isArray(report?.filings_snapshot)
    ? report.filings_snapshot.length
    : 0;
  const newsSnapshotCount = Array.isArray(report?.news_snapshot)
    ? report.news_snapshot.length
    : 0;

  const reportRagMetadata = useMemo(
    () => ({
      total_results: richSources.length,
      filing_hits: filingsCount,
      page_index_hits: filingsCount,
      news_hits: newsSnapshotCount,
      hybrid_hits: newsSnapshotCount,
    }),
    [richSources.length, filingsCount, newsSnapshotCount],
  );

  const priceRows = useMemo(
    () => normalizeSnapshotRows(report?.prices_snapshot),
    [report?.prices_snapshot],
  );
  const technicalRows = useMemo(
    () => normalizeSnapshotRows(report?.technicals_snapshot),
    [report?.technicals_snapshot],
  );

  const pricesByTicker = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of priceRows) {
      const ticker = String(row.ticker ?? row.symbol ?? "").trim().toUpperCase();
      const price = asNumber(row.price ?? row.current_price);
      if (ticker && price != null) {
        map.set(ticker, price);
      }
    }
    return map;
  }, [priceRows]);

  const coveredTickers = useMemo(() => {
    const set = new Set<string>();
    for (const pred of report?.predictions ?? []) {
      if (pred.ticker) set.add(pred.ticker.trim().toUpperCase());
    }
    for (const sig of parsed.parsedSignals) {
      if (sig.ticker) set.add(sig.ticker.trim().toUpperCase());
    }
    for (const row of priceRows) {
      const t = String(row.ticker ?? row.symbol ?? "").trim().toUpperCase();
      if (t) set.add(t);
    }
    for (const row of technicalRows) {
      const t = String(row.ticker ?? row.symbol ?? "").trim().toUpperCase();
      if (t) set.add(t);
    }
    return Array.from(set);
  }, [parsed.parsedSignals, priceRows, report?.predictions, technicalRows]);

  const mentionedReportTickers = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    const addTicker = (raw: string | null | undefined) => {
      const canonical = canonicalizeReportTicker(raw);
      if (!canonical || seen.has(canonical)) return;
      seen.add(canonical);
      ordered.push(canonical);
    };
    for (const pred of report?.predictions ?? []) {
      addTicker(pred.ticker);
    }
    for (const sig of parsed.parsedSignals) {
      addTicker(sig.ticker);
    }
    return ordered;
  }, [parsed.parsedSignals, report?.predictions]);

  const ownedTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const holding of portfolio.holdings) {
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const canonical = canonicalizeReportTicker(holding.ticker);
      if (canonical) set.add(canonical);
    }
    return set;
  }, [portfolio.holdings]);

  const ownedMatches = useMemo(() => {
    if (mentionedReportTickers.length === 0 || portfolio.holdings.length === 0) {
      return [];
    }
    const holdingByCanonical = new Map<
      string,
      { ticker: string; shares: number }
    >();
    for (const holding of portfolio.holdings) {
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const canonical = canonicalizeReportTicker(holding.ticker);
      if (!canonical) continue;
      const existing = holdingByCanonical.get(canonical);
      if (existing) {
        existing.shares =
          Math.round((existing.shares + holding.shares) * 100) / 100;
      } else {
        holdingByCanonical.set(canonical, {
          ticker: canonical,
          shares: holding.shares,
        });
      }
    }
    const matches: Array<{
      ticker: string;
      shares: number;
      sharesFormatted: string;
    }> = [];
    for (const ticker of mentionedReportTickers) {
      const match = holdingByCanonical.get(ticker);
      if (!match) continue;
      matches.push({
        ticker: match.ticker,
        shares: match.shares,
        sharesFormatted: formatHoldingShares(match.shares),
      });
    }
    return matches;
  }, [mentionedReportTickers, portfolio.holdings]);

  const leadNoteTicker = useMemo(() => {
    if (ownedMatches.length > 0) {
      return ownedMatches[0].ticker;
    }
    for (const pred of report?.predictions ?? []) {
      const canonical = canonicalizeReportTicker(pred.ticker);
      if (canonical) return canonical;
    }
    for (const sig of parsed.parsedSignals) {
      const canonical = canonicalizeReportTicker(sig.ticker);
      if (canonical) return canonical;
    }
    return "";
  }, [ownedMatches, parsed.parsedSignals, report?.predictions]);

  const pinnedTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const raw of pinnedTickers) {
      const canonical = canonicalizeReportTicker(normalizePinnedTicker(raw));
      if (canonical) set.add(canonical);
    }
    return set;
  }, [pinnedTickers]);

  const handleTogglePin = useCallback(
    (rawTicker: string) => {
      const canonical = canonicalizeReportTicker(
        normalizePinnedTicker(rawTicker),
      );
      if (!canonical) return;
      const existingRaw = pinnedTickers.find(
        (item) =>
          canonicalizeReportTicker(normalizePinnedTicker(item)) === canonical,
      );
      if (existingRaw && existingRaw !== canonical) {
        togglePinnedTicker(existingRaw);
      } else {
        togglePinnedTicker(canonical);
      }
      playDeskSound("tick");
    },
    [pinnedTickers],
  );

  const reportTickers = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    const addTicker = (raw: string | null | undefined) => {
      const canonical = canonicalizeReportTicker(raw);
      if (!canonical || seen.has(canonical)) return;
      seen.add(canonical);
      ordered.push(canonical);
    };
    for (const pred of report?.predictions ?? []) {
      addTicker(pred.ticker);
    }
    const reportSignalCards = (
      report as ReportDetailWithSignalCards | undefined
    )?.signal_cards;
    if (Array.isArray(reportSignalCards)) {
      for (const card of reportSignalCards) {
        addTicker(card?.ticker);
      }
    }
    if (ordered.length === 0) {
      for (const sig of parsed.parsedSignals) {
        addTicker(sig.ticker);
      }
    }
    return ordered;
  }, [parsed.parsedSignals, report]);

  const pulseCardsByTicker = useMemo(() => {
    const map = new Map<string, SignalCard[]>();
    const seenIds = new Set<number>();
    const pushCard = (card: SignalCard) => {
      const canonical = canonicalizeReportTicker(card.ticker);
      if (!canonical) return;
      if (typeof card.id === "number" && Number.isFinite(card.id)) {
        if (seenIds.has(card.id)) return;
        seenIds.add(card.id);
      }
      const normalizedCard =
        card.ticker === canonical ? card : { ...card, ticker: canonical };
      const bucket = map.get(canonical);
      if (bucket) {
        bucket.push(normalizedCard);
      } else {
        map.set(canonical, [normalizedCard]);
      }
    };
    const reportSignalCards = (
      report as ReportDetailWithSignalCards | undefined
    )?.signal_cards;
    if (Array.isArray(reportSignalCards)) {
      for (const rawCard of reportSignalCards) {
        if (
          rawCard &&
          typeof rawCard.ticker === "string" &&
          typeof rawCard.id === "number"
        ) {
          pushCard(rawCard as SignalCard);
        }
      }
    }
    for (const card of recentSignals?.items ?? []) {
      pushCard(card);
    }
    return map;
  }, [recentSignals?.items, report]);

  const activeBlitzState =
    blitzState && blitzState.reportId === reportId ? blitzState : null;
  const activeBlitzTicker = activeBlitzState?.ticker ?? null;
  const activeBlitzQueue = activeBlitzState?.queue ?? reportTickers;

  const handleNavigateBlitzTicker = useCallback(
    (nextTicker: string) => {
      const canonical =
        canonicalizeReportTicker(nextTicker) || nextTicker.trim().toUpperCase();
      if (!canonical) return;
      setBlitzState((prev) =>
        prev && prev.reportId === reportId
          ? { ...prev, ticker: canonical }
          : { reportId, ticker: canonical, queue: [...reportTickers] },
      );
    },
    [reportId, reportTickers],
  );

  const handleCloseBlitz = useCallback(() => {
    setBlitzState(null);
  }, []);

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
        <div className="flex flex-col items-start gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-6 shadow-[var(--al-shadow-premium)]">
          <p className="text-sm font-semibold text-destructive">Report not found.</p>
          <p
            data-testid="report-not-found-hint"
            className="text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Archived report missing or unavailable.
          </p>
          <Link
            href="/reports"
            className={buttonVariants({
              variant: "outline",
              className: "rounded-full px-4 active:scale-[0.985]",
            })}
          >
            <ArrowLeft data-icon="inline-start" className="size-4" aria-hidden />
            Back to reports
          </Link>
        </div>
      </div>
    );
  }

  const score = confidenceToTen(report.confidence_score);
  const confidencePct = score == null ? null : Math.round(score * 10);
  const validation = friendlyValidationStatus(report.validation_status);
  const isHkReport =
    report.sector_id.toLowerCase().startsWith("hk_") ||
    report.sector_id.toLowerCase().startsWith("hk-");
  const timingSeconds =
    asNumber(report.timing_snapshot?.total_seconds) ??
    asNumber(report.timing_snapshot?.total_s);
  const predictions = Array.isArray(report.predictions) ? report.predictions : [];
  const callCount = predictions.length || parsed.parsedSignals.length;
  const articlesCount = report.news_used ?? newsSnapshotCount;
  const currentNoteKey = leadNoteTicker ? `${report.id}:${leadNoteTicker}` : null;
  const isNoteSaved = Boolean(currentNoteKey && savedNoteKey === currentNoteKey);

  function handleInspectSource(src: RichSource) {
    setActiveSourceId(src.id ?? null);
    setActiveLabel(src.title || src.domain || null);
    setDrawerOpen(true);
  }

  function handleBlitzTickers() {
    if (reportTickers.length === 0) return;
    const queue = [...reportTickers];
    playDeskSound("tick");
    setBlitzState({ reportId, ticker: queue[0], queue });
  }

  function handleAskChat() {
    if (!report) return;
    playDeskSound("tick");
    const targetTicker =
      reportTickers[0] ?? (isHkReport ? "0700.HK" : "NVDA");
    const matchedPrediction = predictions.find(
      (pred) =>
        canonicalizeReportTicker(pred.ticker) === targetTicker &&
        typeof pred.signal_card_id === "number" &&
        Number.isFinite(pred.signal_card_id),
    );
    const cardId =
      matchedPrediction?.signal_card_id ??
      latestCardIdByTicker.get(targetTicker) ??
      null;
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: targetTicker,
      ...(cardId != null ? { cardId } : {}),
      prompt: reportTickers[0]
        ? `Interrogate the ${report.sector_name} report (#${report.id}) thesis, directional calls, and key risks for ${targetTicker}.`
        : `Summarize the ${report.sector_name} report (#${report.id}) executive thesis, key drivers, and risks.`,
    };
    openEvidenceChat(detail);
  }

  function handleSaveTakeawayToNote() {
    if (!report || !leadNoteTicker || !currentNoteKey) return;
    const sectionFallback = extractFirstCleanAnalysisSentence(parsed.sections);
    const summary = buildReportTakeawayNoteSummary(
      report,
      parsed.thesis,
      predictions[0]?.ai_reasoning,
      parsed.parsedSignals[0]?.reasoning,
      sectionFallback,
    );
    const saved = saveTickerNote(leadNoteTicker, summary);
    if (!saved) return;
    playDeskSound("complete");
    const targetKey = currentNoteKey;
    setSavedNoteKey(targetKey);
    if (saveNoteTimerRef.current != null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteKey((current) => (current === targetKey ? null : current));
      }
      saveNoteTimerRef.current = null;
    }, 1800);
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
    <div className="min-w-0 max-w-full space-y-5 overflow-x-clip">
      <ReadingProgressBar />
      <div className="al-print-hide print:hidden">
        <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
      </div>

      {/* Institutional Sector Tear-Sheet Masthead (uses <section> so @media print preserves it) */}
      <section
        aria-label="Sector report tear-sheet masthead"
        className="al-print-block relative min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
      >
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
          aria-hidden
        />

        <div className="space-y-4 p-4 sm:p-5">
          {/* Top bar: Back link + Institutional Tear-Sheet Export Cluster */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5">
            <Link
              href="/reports"
              className={cn(
                "al-print-hide print:hidden inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-1.5 text-xs font-semibold",
                "transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[var(--al-hover)] active:scale-[0.985]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              )}
              style={{ color: "var(--al-gold)" }}
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              Back to reports
            </Link>

            <div
              role="group"
              aria-label="Export report tear sheet"
              className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
            >
              {reportTickers.length > 0 ? (
                <button
                  type="button"
                  data-testid="report-detail-blitz-btn"
                  onClick={handleBlitzTickers}
                  title={`Open 30s Instant Thesis Blitz across ${reportTickers.length} unique report ${reportTickers.length === 1 ? "ticker" : "tickers"}`}
                  className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
                >
                  <Zap className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Blitz Tickers ({reportTickers.length})</span>
                </button>
              ) : null}

              <button
                type="button"
                data-testid="report-detail-ask-chat-btn"
                onClick={handleAskChat}
                title={
                  reportTickers[0]
                    ? `Ask Evidence Chat about ${reportTickers[0]} in this ${report.sector_name} report`
                    : `Ask Evidence Chat about this ${report.sector_name} report`
                }
                className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-colors duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                <MessageSquareText
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Ask Chat</span>
              </button>

              {leadNoteTicker ? (
                <button
                  type="button"
                  data-testid="report-detail-save-note-btn"
                  data-saved={isNoteSaved ? "true" : "false"}
                  data-note-ticker={leadNoteTicker}
                  onClick={handleSaveTakeawayToNote}
                  title={`Save report takeaway to ${leadNoteTicker} private note`}
                  className={cn(
                    "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    isNoteSaved
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[var(--al-gold)]",
                  )}
                >
                  {isNoteSaved ? (
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <NotebookPen
                      className="size-3.5 shrink-0 text-[var(--al-gold)]"
                      aria-hidden="true"
                    />
                  )}
                  <span>{isNoteSaved ? "Saved" : "Save to Note"}</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleCopyReportBrief}
                title="Copy sector synthesis report Markdown brief"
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
                <span>{copiedBrief ? "Copied brief" : "Copy Report Brief"}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadReportBrief}
                title={`Download ${reportTearSheetFilename(report)}`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                <Download className="size-3.5 shrink-0" aria-hidden />
                <span>Download .md</span>
              </button>

              <button
                type="button"
                onClick={handlePrintReportBrief}
                title="Print or save as PDF"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                <Printer className="size-3.5 shrink-0" aria-hidden />
                <span>Print / PDF</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                <span className="al-eyebrow">Institutional Sector Tear-Sheet</span>
                <Pill variant="gray" className="normal-case">
                  {isHkReport ? "HKEX · HKD" : "US · USD"}
                </Pill>
                {richSources.length > 0 ? (
                  <span
                    data-testid="report-detail-sources-pill"
                    className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
                  >
                    <FileText className="size-3 shrink-0" aria-hidden="true" />
                    <span>
                      {richSources.length}{" "}
                      {richSources.length === 1 ? "source" : "sources"}
                    </span>
                  </span>
                ) : null}
              </div>
              <h1 className="mt-1.5 break-words text-2xl sm:text-3xl md:text-4xl">
                {report.sector_name}
              </h1>
              <p
                className="mt-1.5 break-words text-xs tabular-nums sm:text-sm"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Report #{report.id} · {fmtDate(report.created_at)}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {validation ? <Pill variant={validation.variant}>{validation.label}</Pill> : null}
              {report.status ? <Pill variant="gray">{report.status}</Pill> : null}
            </div>
          </div>

          {/* Live Your Book in This Report Strip */}
          {ownedMatches.length > 0 ? (
            <div
              data-testid="report-detail-book-overlap"
              role="region"
              aria-label="Your book holdings in this report"
              className="al-print-block flex min-w-0 max-w-full flex-wrap items-center gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2.5 text-xs text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
            >
              <span className="inline-flex shrink-0 items-center gap-1.5 font-bold uppercase tracking-[0.08em]">
                <Briefcase className="size-3.5 shrink-0" aria-hidden="true" />
                <span>In Your Book</span>
              </span>
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                {ownedMatches.map((item) => (
                  <Link
                    key={item.ticker}
                    href={`/tickers?ticker=${encodeURIComponent(item.ticker)}`}
                    data-testid={`report-detail-book-pill-${item.ticker}`}
                    title={`Open ${item.ticker} (${item.sharesFormatted} sh in your portfolio) on Decision Desk`}
                    className="inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 font-mono text-[11px] font-bold leading-none tabular-nums text-[#7c5a00] no-underline transition-colors duration-150 hover:bg-[#fdf1cf] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#322810]"
                  >
                    <span>{`${item.ticker} · ${item.sharesFormatted} sh`}</span>
                    <ArrowUpRight
                      className="al-print-hide size-3 shrink-0 opacity-75 print:hidden"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* 4-Tile Executive KPI Strip + Executive Thesis Banner */}
      <section
        data-testid="report-executive-summary"
        aria-label="Executive sector KPI summary"
        className="al-print-block min-w-0 max-w-full overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
          style={{
            borderColor: "var(--al-outline)",
            background: "var(--al-surface-elevated)",
          }}
        >
          <div>
            <div className="al-eyebrow">Executive Summary</div>
            <h2 className="mt-0.5 text-sm font-bold sm:text-base">
              Sector Snapshot · {report.sector_name}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {timingSeconds != null ? (
              <Pill variant="gray" className="normal-case tabular-nums">
                {Math.round(timingSeconds)}s pipeline
              </Pill>
            ) : null}
            <Pill variant="gray">{ageLabel(report.created_at)}</Pill>
          </div>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* 4-Tile Executive KPI Strip */}
          <div
            data-testid="report-kpi-strip"
            className="al-print-block grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
          >
            {/* Tile 1: Sector Coverage */}
            <div
              data-testid="report-kpi-coverage"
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
                Sector Coverage
              </div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
                {coveredTickers.length > 0
                  ? `${coveredTickers.length} ${coveredTickers.length === 1 ? "ticker" : "tickers"}`
                  : "Sector Brief"}
              </div>
              <div
                className="mt-1 text-[11px] leading-4 tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {callCount > 0
                  ? `${callCount} directional ${callCount === 1 ? "call" : "calls"}`
                  : "Macro & sector review"}{" "}
                · {isHkReport ? "HKEX" : "US"}
              </div>
            </div>

            {/* Tile 2: Validation & Citations */}
            <div
              data-testid="report-kpi-validation"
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
                {validation?.label ?? report.validation_status ?? "Audited"}
              </div>
              <div
                className="mt-1 text-[11px] leading-4 tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {richSources.length} grounded{" "}
                {richSources.length === 1 ? "source" : "sources"}
                {filingsCount > 0
                  ? ` · ${filingsCount} ${filingsCount === 1 ? "filing" : "filings"}`
                  : ""}
              </div>
            </div>

            {/* Tile 3: Evidence Grounding */}
            <div
              data-testid="report-kpi-grounding"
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
                Evidence Grounding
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
                {articlesCount} {articlesCount === 1 ? "article" : "articles"} ·{" "}
                {priceRows.length} {priceRows.length === 1 ? "quote" : "quotes"}
              </div>
            </div>

            {/* Tile 4: Published Timestamp */}
            <div
              data-testid="report-kpi-published"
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
                Published Timestamp
              </div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
                {fmtCompactTimestamp(report.created_at)}
              </div>
              <div
                className="mt-1 text-[11px] leading-4 tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {ageLabel(report.created_at)} · Report #{report.id}
              </div>
            </div>
          </div>

          {/* Executive Thesis Banner */}
          {parsed.thesis ? (
            <div
              data-testid="report-executive-thesis"
              className="al-thesis-banner al-print-block min-w-0 max-w-full overflow-x-clip rounded-r-[var(--al-radius-card)]"
            >
              <div className="al-thesis-banner-label">Executive Thesis</div>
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
            </div>
          ) : null}
        </div>
      </section>

      {/* Provenance & RAG Summary Strip */}
      <ProvenanceSummaryBar
        sources={richSources}
        ragMetadata={reportRagMetadata}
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

      {/* Directional Calls & Ticker Highlights (Tabular Valuation & Outcome Distribution Style) */}
      <DirectionalCallsTable
        reportId={report.id}
        predictions={predictions}
        parsedSignals={parsed.parsedSignals}
        pricesByTicker={pricesByTicker}
        latestCardIdByTicker={latestCardIdByTicker}
        isHkReport={isHkReport}
        richSources={richSources}
        activeLens={effectiveLens}
        onCitationClick={handleCitationClick}
        pinnedTickerSet={pinnedTickerSet}
        ownedTickerSet={ownedTickerSet}
        onTogglePin={handleTogglePin}
      />

      {/* Technical Snapshot Table */}
      <TechnicalSnapshotTable rows={technicalRows} isHkReport={isHkReport} />

      {/* Structured Modular Sector Tear-Sheet Sections (Default: Compact View + Full Prose Toggle) */}
      {structuredSections.length > 0 ? (
        <section
          data-testid="report-analysis-breakdown"
          className="min-w-0 max-w-full space-y-3.5"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5">
            <div>
              <div className="al-eyebrow">Research Breakdown</div>
              <h2 className="mt-0.5 text-sm font-bold sm:text-base">
                Section Checkpoints
              </h2>
            </div>

            <div className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                data-testid="report-reading-width-toggle"
                aria-pressed={isFocusWidth}
                data-active={isFocusWidth ? "true" : "false"}
                onClick={handleToggleFocusWidth}
                title={
                  isFocusWidth
                    ? "Expand sections to full width"
                    : "Narrow sections to focus width"
                }
                className={cn(
                  "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isFocusWidth
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white",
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
                  data-testid="report-collapse-all-btn"
                  aria-pressed={allCollapsed}
                  data-active={allCollapsed ? "true" : "false"}
                  onClick={handleToggleCollapseAll}
                  title={
                    allCollapsed
                      ? "Expand all sections"
                      : "Collapse all sections"
                  }
                  className={cn(
                    "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    allCollapsed
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white",
                  )}
                >
                  {allCollapsed ? (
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
                aria-label="Report analysis view mode"
                data-testid="report-view-toggle"
                className="al-print-hide inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-full border p-0.5 print:hidden"
                style={{
                  borderColor: "var(--al-outline)",
                  background: "var(--al-surface-elevated)",
                }}
              >
                <button
                  type="button"
                  onClick={() => handleSelectViewMode("compact")}
                  aria-pressed={viewMode === "compact"}
                  data-active={viewMode === "compact" ? "true" : "false"}
                  className={
                    viewMode === "compact"
                      ? "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent px-3 py-1 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  }
                >
                  <LayoutList className="size-3.5 shrink-0" aria-hidden />
                  <span>Compact View</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectViewMode("prose")}
                  aria-pressed={viewMode === "prose"}
                  data-active={viewMode === "prose" ? "true" : "false"}
                  className={
                    viewMode === "prose"
                      ? "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent px-3 py-1 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  }
                >
                  <FileText className="size-3.5 shrink-0" aria-hidden />
                  <span>Full Prose</span>
                </button>
              </div>
            </div>
          </div>

          {effectiveLens !== "all" ? (
            <div
              data-testid="report-active-lens-banner"
              className="al-print-hide flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs print:hidden"
              style={{
                borderColor: "var(--al-outline)",
                backgroundColor: "var(--al-surface)",
              }}
            >
              <span className="text-[var(--al-on-surface)]">
                <strong className="font-semibold">{LENS_LABELS[effectiveLens]}</strong>{" "}
                lens · {lensCounts[effectiveLens]}/{richSources.length} sources highlighted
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

          {viewMode === "compact" && structuredSections.length >= 2 ? (
            <nav
              data-testid="report-section-toc"
              aria-label="Report sections"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-2"
            >
              <span className="mr-1 shrink-0 select-none text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--al-on-surface-muted)]">
                Jump to:
              </span>
              {tocItems.map((item) => {
                const isActive = resolvedActiveSectionIdx === item.idx;
                return (
                  <button
                    key={`toc-${item.idx}-${item.heading}`}
                    type="button"
                    data-testid={`report-toc-btn-${item.idx}`}
                    data-active={isActive ? "true" : "false"}
                    aria-current={isActive ? "location" : undefined}
                    onClick={() => handleJumpToSection(item.idx)}
                    title={`Jump to Section ${item.number}: ${item.heading}`}
                    className={cn(
                      "al-chip-btn max-w-full shrink-0 px-2.5 py-1 text-[11px] print:hidden",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "",
                    )}
                    style={isActive ? { boxShadow: "none" } : undefined}
                  >
                    <span
                      className={cn(
                        "font-mono text-[10px] font-bold tabular-nums",
                        isActive
                          ? "text-[#7c5a00] dark:text-[#f5d57a]"
                          : "text-[var(--al-on-surface-muted)]",
                      )}
                    >
                      {item.number}
                    </span>{" "}
                    <span>{item.shortTitle}</span>
                  </button>
                );
              })}
              <span
                data-testid="report-read-time-pill"
                className="al-print-hide inline-flex max-w-full shrink-0 items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface)] px-2.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--al-on-surface-muted)] sm:ml-auto print:hidden"
                title={`~${analysisWordCount.toLocaleString("en-US")} words`}
              >
                <Clock className="size-3 shrink-0" aria-hidden />
                <span>~{estimatedReadMinutes} min scan</span>
              </span>
            </nav>
          ) : null}

          <div
            data-testid="report-sections-container"
            data-reading-width={isFocusWidth ? "focus" : "full"}
            className={cn(
              "min-w-0 space-y-3.5 transition-[max-width] duration-200 print:max-w-none",
              isFocusWidth ? "mx-auto max-w-3xl" : "max-w-none",
            )}
          >
            {structuredSections.map((section, sectionIdx) => {
              const Icon = SECTION_ICONS[section.heading.toUpperCase()] ?? FileText;
              const { blocks, bulletCount, tableCount } = section.structured;
              const slug = section.heading.toLowerCase().replace(/[^a-z0-9]+/g, "-");
              const isCollapsed = Boolean(collapsedSections[`${reportId}:${sectionIdx}`]);
              const bodyId = `report-section-body-${sectionIdx}`;

              return (
                <article
                  key={`${section.heading}-${sectionIdx}`}
                  id={`report-section-${sectionIdx}`}
                  data-testid={`report-section-${slug}`}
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
                        data-testid={`report-section-toggle-${sectionIdx}`}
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
                    {viewMode === "compact" && (bulletCount > 0 || tableCount > 0) ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        {bulletCount > 0 ? (
                          <Pill variant="gray">
                            {bulletCount} {bulletCount === 1 ? "point" : "points"}
                          </Pill>
                        ) : null}
                        {tableCount > 0 ? (
                          <Pill variant="gray">
                            {tableCount} {tableCount === 1 ? "table" : "tables"}
                          </Pill>
                        ) : null}
                      </div>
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
                    {viewMode === "compact" && blocks.length > 0 ? (
                      <div className="space-y-3" data-testid="report-compact-view">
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

                          if (block.kind === "table") {
                            return (
                              <StructuredMarkdownTable
                                key={`tbl-${bIdx}`}
                                table={block.table}
                                richSources={richSources}
                                onCitationClick={handleCitationClick}
                                activeLens={effectiveLens}
                              />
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
                      <div className="space-y-3" data-testid="report-full-prose-view">
                        {section.proseChunks.map((chunk, cIdx) =>
                          chunk.kind === "table" ? (
                            <StructuredMarkdownTable
                              key={`prose-tbl-${cIdx}`}
                              table={chunk.table}
                              richSources={richSources}
                              onCitationClick={handleCitationClick}
                              activeLens={effectiveLens}
                            />
                          ) : (
                            <MarkdownBlock
                              key={`prose-md-${cIdx}`}
                              richSources={richSources}
                              onCitationClick={handleCitationClick}
                              activeLens={effectiveLens}
                            >
                              {formatCitationsMarkdown(chunk.content)}
                            </MarkdownBlock>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Verified Source Pack */}
      <SourcePackSection
        newsSummary={report.news_summary}
        richSources={richSources}
        activeLens={effectiveLens}
        onClearLens={() => setActiveLens("all")}
        onInspectSource={handleInspectSource}
        onCitationClick={handleCitationClick}
      />

      {report.validation ? (
        <section className="al-print-block min-w-0 max-w-full space-y-2.5 overflow-x-clip rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
          <div className="flex items-center gap-2">
            <ShieldAlert
              className="size-4 shrink-0 text-[var(--al-on-surface-muted)]"
              aria-hidden
            />
            <h2 className="text-sm font-bold sm:text-base">Validation Notes</h2>
          </div>
          <p
            className="break-words text-xs leading-6 sm:text-sm"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {report.validation}
          </p>
        </section>
      ) : null}

      <div className="al-print-hide flex min-w-0 max-w-full flex-wrap justify-end gap-2 print:hidden">
        <Link
          href="/reports"
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "rounded-full px-4 active:scale-[0.985]",
          })}
        >
          <ArrowLeft data-icon="inline-start" className="size-4" aria-hidden />
          Reports Archive
        </Link>
        <Link
          href="/signals"
          className={buttonVariants({
            size: "lg",
            className:
              "al-gold-gradient rounded-full border-0 px-4 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)] active:scale-[0.985]",
          })}
        >
          Signals Feed
          <ArrowUpRight data-icon="inline-end" className="size-4" aria-hidden />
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

      <InstantThesisPulseModal
        ticker={activeBlitzTicker}
        cards={
          activeBlitzTicker
            ? (pulseCardsByTicker.get(activeBlitzTicker) ?? [])
            : []
        }
        tickerQueue={activeBlitzQueue}
        onNavigateTicker={handleNavigateBlitzTicker}
        onClose={handleCloseBlitz}
      />
    </div>
  );
}
