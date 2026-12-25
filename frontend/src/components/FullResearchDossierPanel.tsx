"use client";

import * as React from "react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import {
  AlertCircle,
  AlignCenter,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  MessageSquare,
  MessageSquareText,
  NotebookPen,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from "lucide-react";

import * as api from "@/lib/api";
import type {
  DossierAuditClaim,
  DossierBulletItem,
  DossierColumnCard,
  DossierEvidenceMathDimension,
  DossierMetricItem,
  DossierOutcomeReceipt,
  DossierRawDataLocker,
  DossierScenario,
  DossierSection,
  DossierTable,
  TickerDossier,
} from "@/lib/api";
import {
  CitationDrawer,
  type RichSource,
} from "@/components/CitationDrawer";
import { ReadingProgressBar } from "@/components/ReadingProgressBar";
import { Pill, type PillVariant } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import { roundToHkexTick } from "@/lib/hkex-ticks";
import { upsertSingleLevelAlert } from "@/lib/level-alerts-store";
import {
  normalizePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import {
  buildInteractiveCitationHref,
  linkifyCitations,
  parseInteractiveCitationHref,
  resolveCitationEntry,
  stripCitationTags,
  stripInlineMarkupAndSourceTags,
} from "@/lib/citations";
import {
  copyTextToClipboard,
  downloadMarkdownFile,
} from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

export interface FullResearchDossierPanelProps {
  ticker: string;
  hasStage1Cards: boolean;
}

type DossierTab = "report" | "audit";
type LockerTab = "prices" | "technicals" | "filings" | "news_macro";

const LOCKER_TABS: Array<{ id: LockerTab; label: string }> = [
  { id: "prices", label: "Prices & Fundamentals" },
  { id: "technicals", label: "Technicals" },
  { id: "filings", label: "Filing MD&A Quotes" },
  { id: "news_macro", label: "News & Macro" },
];

const SHORT_DIMENSION_LABELS: Record<string, string> = {
  news_coverage: "News",
  price_data: "Price",
  technicals: "Technicals",
  filings: "Filings",
  macro_data: "Macro",
  source_diversity: "Diversity",
  validation: "Validation",
};

function normalizeTicker(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

function currencyPrefix(ticker: string, locker?: DossierRawDataLocker | null): string {
  const firstPrice = locker?.prices?.[0];
  const rawCurr =
    firstPrice && typeof firstPrice.currency === "string"
      ? firstPrice.currency.trim().toUpperCase()
      : "";
  if (rawCurr === "HKD" || ticker.toUpperCase().endsWith(".HK")) {
    return "HK$";
  }
  return "$";
}

function fmtPrice(value: number | null | undefined, prefix: string): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function fmtTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toISOString().slice(0, 10);
}

function stanceVariant(signal: string): PillVariant {
  const up = signal.toUpperCase();
  if (up === "BULLISH" || up === "BUY") return "green";
  if (up === "BEARISH" || up === "SELL") return "red";
  return "gray";
}

function deltaToneStyle(value: number | null | undefined): React.CSSProperties {
  if (value == null || !Number.isFinite(value) || value === 0) {
    return { color: "var(--al-on-surface-muted)" };
  }
  return { color: value > 0 ? "var(--al-bullish)" : "var(--al-bearish)" };
}

function formatLockerValue(key: string, value: unknown, prefix: string): string {
  if (value == null || value === "") return "—";
  if (typeof value === "number" && Number.isFinite(value)) {
    const lower = key.toLowerCase();
    if (lower.includes("market_cap")) {
      if (value >= 1e12) return `${prefix}${(value / 1e12).toFixed(2)}T`;
      if (value >= 1e9) return `${prefix}${(value / 1e9).toFixed(1)}B`;
      return `${prefix}${value.toLocaleString("en-US")}`;
    }
    if (lower.includes("pct") || lower.includes("change")) {
      return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
    }
    if (lower.includes("pe_ratio")) {
      return `${value.toFixed(1)}x`;
    }
    if (lower.includes("rsi")) {
      return value.toFixed(1);
    }
    if (
      lower.includes("price") ||
      lower.includes("sma") ||
      lower.includes("support") ||
      lower.includes("resistance")
    ) {
      return fmtPrice(value, prefix);
    }
    return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  return String(value);
}

function humanizeFieldKey(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/\bsma\b/gi, "SMA")
    .replace(/\brsi\b/gi, "RSI")
    .replace(/\bpe\b/gi, "P/E")
    .replace(/\bpct\b/gi, "%")
    .replace(/\b1w\b/gi, "1W")
    .replace(/\b1d\b/gi, "1D")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function dossierFilename(ticker: string): string {
  const slug = ticker
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "TICKER"}-research-dossier.md`;
}

export function cleanDossierProse(text: string | null | undefined): string {
  if (!text) return "";
  let cleaned = text;
  for (let i = 0; i < 3; i += 1) {
    const prev = cleaned;
    cleaned = cleaned
      .replace(/\.{3,}/g, "…")
      .replace(/\.+\s*…/g, "…")
      .replace(/…\s*\.+/g, "…")
      .replace(/…{2,}/g, "…")
      .replace(/\.{2,}/g, ".")
      .replace(/(?:\.\s+)+\./g, ".")
      .replace(/([!?])\s*\.+/g, "$1");
    if (cleaned === prev) break;
  }
  return cleaned.trim();
}

function formatCitationsMarkdown(markdown: string): string {
  const linked = linkifyCitations(cleanDossierProse(markdown), buildInteractiveCitationHref, {
    includeNumeric: true,
  });
  return linked
    .replace(/(\]\(#cite:[^)]+\))\s+([.,;:!?])/g, "$1$2")
    .replace(/(\]\(#cite:[^)]+\))(\[↗)/g, "$1 $2");
}

function buildDossierRichSources(dossier: TickerDossier): RichSource[] {
  return (dossier.sources ?? []).map((src, idx) => ({
    id: src.id || `src-${idx + 1}`,
    url: src.url || "",
    title: src.title || src.domain || `Source ${idx + 1}`,
    domain: src.domain || "",
    summary: src.summary || "",
    source_type: src.source_type ?? null,
    section_path: src.section_path ?? null,
    page_number: src.page_number ?? null,
    quote: src.quote ?? src.summary ?? null,
    retrieval_method: src.retrieval_method ?? null,
    published: src.published ?? null,
    verified: src.verified ?? true,
  }));
}

export interface DossierSectionTocItem {
  id: string;
  number: string;
  shortTitle: string;
  label: string;
  title: string;
}

export interface DossierSearchableSection {
  id: string;
  title: string;
  content?: string | null;
  summary?: string | null;
  markdown?: string | null;
  key_takeaway?: string | null;
  metrics?: ReadonlyArray<Pick<DossierMetricItem, "label" | "value" | "sub">>;
  tables?: ReadonlyArray<Pick<DossierTable, "title" | "columns" | "rows">>;
  bullets?: ReadonlyArray<Pick<DossierBulletItem, "lead" | "detail">>;
  columns?: ReadonlyArray<Pick<DossierColumnCard, "title" | "items">>;
}

function buildDossierSectionSearchHaystack(
  section: DossierSearchableSection,
): string {
  const parts: string[] = [];
  if (typeof section.title === "string" && section.title) {
    parts.push(section.title);
  }
  if (typeof section.content === "string" && section.content) {
    parts.push(section.content);
  }
  if (typeof section.summary === "string" && section.summary) {
    parts.push(section.summary);
  }
  if (typeof section.markdown === "string" && section.markdown) {
    parts.push(section.markdown);
  }
  if (typeof section.key_takeaway === "string" && section.key_takeaway) {
    parts.push(section.key_takeaway);
  }
  if (Array.isArray(section.metrics)) {
    for (const metric of section.metrics) {
      if (metric.label) parts.push(metric.label);
      if (metric.value) parts.push(metric.value);
      if (metric.sub) parts.push(metric.sub);
    }
  }
  if (Array.isArray(section.tables)) {
    for (const table of section.tables) {
      if (table.title) parts.push(table.title);
      if (Array.isArray(table.columns)) {
        for (const col of table.columns) {
          if (col) parts.push(col);
        }
      }
      if (Array.isArray(table.rows)) {
        for (const row of table.rows) {
          if (!Array.isArray(row)) continue;
          for (const cell of row) {
            if (cell) parts.push(cell);
          }
        }
      }
    }
  }
  if (Array.isArray(section.bullets)) {
    for (const bullet of section.bullets) {
      if (bullet.lead) parts.push(bullet.lead);
      if (bullet.detail) parts.push(bullet.detail);
    }
  }
  if (Array.isArray(section.columns)) {
    for (const col of section.columns) {
      if (col.title) parts.push(col.title);
      if (Array.isArray(col.items)) {
        for (const item of col.items) {
          if (item) parts.push(item);
        }
      }
    }
  }
  return parts.join(" ").toLowerCase();
}

/**
 * Pure, non-mutating multi-token keyword filter over dossier sections.
 * When `query.trim()` is empty, returns a shallow copy of `sections`.
 * Otherwise every whitespace-separated token must appear case-insensitively
 * across `section.title` and `section.content` (plus structured dossier fields
 * when filtering persisted `DossierSection` records).
 */
export function filterDossierSections<T extends DossierSearchableSection>(
  sections: readonly T[],
  query: string,
): T[] {
  if (!Array.isArray(sections) || sections.length === 0) return [];
  const trimmed = typeof query === "string" ? query.trim() : "";
  if (!trimmed) return [...sections];

  const tokens = trimmed
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return [...sections];

  return sections.filter((section) => {
    const haystack = buildDossierSectionSearchHaystack(section);
    return tokens.every((token) => haystack.includes(token));
  });
}

export function estimateDossierReadMinutes(
  wordCount: number | null | undefined,
): number {
  if (wordCount == null || !Number.isFinite(wordCount) || wordCount <= 0) {
    return 1;
  }
  return Math.max(1, Math.round(wordCount / 240));
}

function resolveDossierTocShortTitle(section: DossierSection): string {
  const cleanTitle = cleanDossierProse(
    stripInlineMarkupAndSourceTags(stripCitationTags(section.title || "")),
  );
  const lower = `${section.id || ""} ${cleanTitle}`.toLowerCase();

  if (lower.includes("executive") || lower.includes("thesis")) return "Thesis";
  if (lower.includes("valuation") || lower.includes("financial")) {
    return "Valuation";
  }
  if (
    lower.includes("pre-mortem") ||
    lower.includes("premortem") ||
    lower.includes("risk") ||
    lower.includes("invalidation")
  ) {
    return "Risks";
  }
  if (lower.includes("action")) return "Action";
  if (lower.includes("scenario")) return "Scenarios";
  if (lower.includes("catalyst")) return "Catalysts";
  if (lower.includes("technical")) return "Technicals";
  if (lower.includes("supply")) return "Supply Chain";
  if (lower.includes("quality") || lower.includes("business")) return "Quality";

  const fallbackTokens = cleanTitle
    .replace(/^(?:section\s*)?\d+\s*[:.)\-–—]\s*/i, "")
    .split(/[\s/|—–:,]+/)
    .map((tok) => tok.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ""))
    .filter((tok) => tok.length > 0 && tok !== "&");

  if (fallbackTokens.length > 0) {
    return fallbackTokens.slice(0, 2).join(" ");
  }
  return "Section";
}

export function buildDossierSectionTocItems(
  sections: readonly DossierSection[] | null | undefined,
): DossierSectionTocItem[] {
  if (!sections || sections.length === 0) return [];
  return sections.map((section, idx) => {
    const id = section.id || String(idx);
    const number = String(idx + 1).padStart(2, "0");
    const shortTitle = resolveDossierTocShortTitle(section);
    const cleanTitle =
      cleanDossierProse(
        stripInlineMarkupAndSourceTags(stripCitationTags(section.title || "")),
      ) || shortTitle;
    return {
      id,
      number,
      shortTitle,
      label: `${number} ${shortTitle}`,
      title: cleanTitle,
    };
  });
}

const DossierMarkdown = memo(function DossierMarkdown({
  markdown,
  richSources,
  onCitationClick,
}: {
  markdown: string;
  richSources: RichSource[];
  onCitationClick: (label: string) => void;
}) {
  const formatted = useMemo(() => formatCitationsMarkdown(markdown), [markdown]);

  return (
    <div className="prose prose-sm min-w-0 max-w-none break-words [overflow-wrap:anywhere] prose-headings:font-heading prose-headings:tracking-tight prose-h3:mt-5 prose-h3:mb-2 prose-h3:text-sm prose-h3:font-bold prose-p:leading-7 prose-p:text-[var(--al-on-surface)] prose-li:my-1 prose-li:leading-7 prose-strong:text-[var(--al-on-surface)] dark:prose-invert">
      <ReactMarkdown
        components={{
          a: ({ href, children: linkChildren, ...rest }) => {
            const url = typeof href === "string" ? href : "";
            const citeLabel = parseInteractiveCitationHref(url);
            if (citeLabel !== null) {
              const matched = resolveCitationEntry(citeLabel, richSources);
              return (
                <button
                  type="button"
                  onClick={() => onCitationClick(citeLabel)}
                  className="al-cite-pill mx-0.5 font-sans tracking-normal"
                  title={`Inspect verified source ${matched.label || citeLabel}`}
                >
                  {linkChildren}
                </button>
              );
            }
            const external = /^https?:\/\//i.test(url);
            return (
              <a
                href={url || "#"}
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
        {formatted}
      </ReactMarkdown>
    </div>
  );
});

function computeScenarioEv(
  scenarios: readonly DossierScenario[],
  spotPrice: number | null,
): { weightedTarget: number | null; weightedReturnPct: number | null } {
  if (
    !scenarios.length ||
    !scenarios.every(
      (s) =>
        typeof s.target_price === "number" &&
        Number.isFinite(s.target_price) &&
        typeof s.probability_pct === "number" &&
        Number.isFinite(s.probability_pct),
    )
  ) {
    return { weightedTarget: null, weightedReturnPct: null };
  }
  const weightedTarget = scenarios.reduce(
    (acc, sc) => acc + (sc.target_price ?? 0) * (sc.probability_pct / 100),
    0,
  );
  const weightedReturnPct =
    spotPrice != null && Number.isFinite(spotPrice) && spotPrice > 0
      ? ((weightedTarget - spotPrice) / spotPrice) * 100
      : null;
  return { weightedTarget, weightedReturnPct };
}

function sanitizeScenarioMatrixCell(raw: string | null | undefined): string {
  if (!raw) return "—";
  const stripped = stripInlineMarkupAndSourceTags(raw)
    .replace(/[ \t]*\[\d{1,2}\]/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  const cleaned = cleanDossierProse(stripped).replaceAll("|", "\\|").trim();
  return cleaned || "—";
}

/**
 * Formats a standalone Bull / Base / Bear Scenario Valuation Matrix Markdown
 * table ready to paste into Notion, WhatsApp, or Excel, with pipe/newline
 * escaping and citation/markup sanitization so tables never break.
 */
export function buildDossierScenarioMatrixMarkdown(input: {
  ticker: string;
  scenarios: readonly DossierScenario[];
  prefix: string;
  spotPrice?: number | null;
  generatedAt?: string | null;
}): string {
  const scenarios = Array.isArray(input.scenarios) ? input.scenarios : [];
  if (scenarios.length === 0) return "";

  const symbol = normalizeTicker(input.ticker) || "TICKER";
  const resolvedPrefix = input.prefix || currencyPrefix(symbol);
  const resolvedSpot =
    typeof input.spotPrice === "number" &&
    Number.isFinite(input.spotPrice) &&
    input.spotPrice > 0
      ? input.spotPrice
      : null;

  const { weightedTarget, weightedReturnPct } = computeScenarioEv(
    scenarios,
    resolvedSpot,
  );

  const titleParts = [`### ${symbol} Bull / Base / Bear Valuation Matrix`];
  if (resolvedSpot != null) {
    titleParts.push(`Spot ${fmtPrice(resolvedSpot, resolvedPrefix)}`);
  }
  if (weightedTarget != null) {
    const evValue = fmtPrice(weightedTarget, resolvedPrefix);
    const evSuffix =
      weightedReturnPct != null ? ` (${fmtSignedPct(weightedReturnPct)})` : "";
    titleParts.push(`Prob-Weighted EV: ${evValue}${evSuffix}`);
  }

  const lines: string[] = [
    titleParts.join(" · "),
    "",
    "| Case | Prob. | Target | Expected Return | Trigger | Invalidation |",
    "| --- | --- | --- | --- | --- | --- |",
  ];

  for (const sc of scenarios) {
    const caseCell = sanitizeScenarioMatrixCell(sc.case);
    const probCell =
      typeof sc.probability_pct === "number" &&
      Number.isFinite(sc.probability_pct)
        ? `${sc.probability_pct}%`
        : "—";
    const targetCell = fmtPrice(sc.target_price, resolvedPrefix);
    const returnCell = fmtSignedPct(sc.expected_return_pct);
    const triggerCell = sanitizeScenarioMatrixCell(sc.trigger);
    const invalidationCell = sanitizeScenarioMatrixCell(sc.invalidation);
    lines.push(
      `| ${caseCell} | ${probCell} | ${targetCell} | ${returnCell} | ${triggerCell} | ${invalidationCell} |`,
    );
  }

  const dateStr = input.generatedAt ? formatDateShort(input.generatedAt) : "";
  if (dateStr && dateStr !== "—") {
    lines.push(
      "",
      `_Generated by MarketPulse (${dateStr}) · Research & educational use only._`,
    );
  }

  return lines.join("\n");
}

function roundTo2Decimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Extracts Bull (upside target) and Bear (downside invalidation stop) levels
 * from a Stage-2 dossier's scenario matrix.
 *
 * For Hong Kong `.HK` equities, both prices are snapped cleanly onto the
 * Official HKEX Rule 501 Spread Table (`nearest` for Bull target, `down` for
 * conservative Bear stop) so armed alerts and broker orders sit on valid SEHK
 * tick spreads.
 */
export function extractDossierScenarioAlertLevels(
  scenarios: readonly DossierScenario[] | null | undefined,
  ticker: string,
): { bullTarget: number | null; bearTarget: number | null } {
  const list = Array.isArray(scenarios) ? scenarios : [];
  if (list.length === 0) {
    return { bullTarget: null, bearTarget: null };
  }

  const sym = normalizeTicker(ticker);
  const isHk = sym.endsWith(".HK") || /^\d{1,5}$/.test(sym);

  const bullScenario = list.find(
    (sc) => typeof sc.case === "string" && sc.case.trim().toLowerCase() === "bull",
  );
  const bearScenario = list.find(
    (sc) => typeof sc.case === "string" && sc.case.trim().toLowerCase() === "bear",
  );

  const rawBull =
    bullScenario &&
    typeof bullScenario.target_price === "number" &&
    Number.isFinite(bullScenario.target_price) &&
    bullScenario.target_price > 0
      ? bullScenario.target_price
      : null;

  const rawBear =
    bearScenario &&
    typeof bearScenario.target_price === "number" &&
    Number.isFinite(bearScenario.target_price) &&
    bearScenario.target_price > 0
      ? bearScenario.target_price
      : null;

  const snappedBull =
    rawBull != null
      ? isHk
        ? roundToHkexTick(rawBull, "nearest")
        : roundTo2Decimals(rawBull)
      : null;

  const snappedBear =
    rawBear != null
      ? isHk
        ? roundToHkexTick(rawBear, "down")
        : roundTo2Decimals(rawBear)
      : null;

  return {
    bullTarget: snappedBull != null && snappedBull > 0 ? snappedBull : null,
    bearTarget: snappedBear != null && snappedBear > 0 ? snappedBear : null,
  };
}

/**
 * Builds a crisp single-line private notebook summary for a Stage-2 dossier,
 * stripping `[SOURCE: ...]` tags, numeric citations, and inline Markdown markup,
 * and strictly capping output at `TICKER_NOTE_MAX_LENGTH` (200 chars) with clean
 * `…` truncation.
 */
export function buildDossierNoteSummary(
  dossier: TickerDossier,
  spotPrice?: number | null,
  prefix?: string,
): string {
  const symbol = normalizeTicker(dossier.ticker);
  const resolvedPrefix = prefix ?? currencyPrefix(symbol, dossier.raw_data_locker);
  const rawSpot = dossier.raw_data_locker?.prices?.[0]?.price;
  const resolvedSpot =
    spotPrice !== undefined
      ? spotPrice
      : typeof rawSpot === "number" && Number.isFinite(rawSpot)
        ? rawSpot
        : null;

  const { weightedTarget, weightedReturnPct } = computeScenarioEv(
    dossier.scenarios ?? [],
    resolvedSpot,
  );

  const signal = (dossier.consensus_signal || "NEUTRAL").trim().toUpperCase();
  const convictionStr =
    typeof dossier.conviction === "number" && Number.isFinite(dossier.conviction)
      ? `${dossier.conviction.toFixed(1)}/5`
      : null;
  const stancePart = convictionStr ? `${signal} ${convictionStr}` : signal;

  const evPart =
    weightedTarget != null
      ? `EV ${fmtPrice(weightedTarget, resolvedPrefix)}${
          weightedReturnPct != null ? ` (${fmtSignedPct(weightedReturnPct)})` : ""
        }`
      : null;

  const headerSegments = ["Dossier", stancePart, ...(evPart ? [evPart] : [])];
  const header = `[${headerSegments.join(" · ")}]`;

  const rawBody =
    dossier.executive_summary?.trim() ||
    dossier.sections?.[0]?.key_takeaway?.trim() ||
    dossier.sections?.[0]?.summary?.trim() ||
    "";

  const cleanBody = cleanDossierProse(
    stripInlineMarkupAndSourceTags(stripCitationTags(rawBody))
      .replace(/[ \t]*\[\d{1,2}\]/g, "")
      .replace(/[\r\n]+/g, " ")
      .replace(/\s+([.,;:!?])/g, "$1")
      .replace(/\s{2,}/g, " ")
      .trim(),
  );

  const combined = cleanBody ? `${header} ${cleanBody}` : header;
  if (combined.length <= TICKER_NOTE_MAX_LENGTH) {
    return combined;
  }

  const maxChars = TICKER_NOTE_MAX_LENGTH - 1;
  let truncated = combined.slice(0, maxChars).trimEnd();
  const lastSpace = truncated.lastIndexOf(" ");
  if (lastSpace > Math.floor(maxChars * 0.65)) {
    truncated = truncated.slice(0, lastSpace).trimEnd();
  }
  truncated = truncated.replace(/[.,;:!?—–\-…]+$/, "").trimEnd();
  return `${truncated}…`;
}

const KNOWN_COMPANY_NAMES: Readonly<Record<string, string>> = {
  NVDA: "NVIDIA Corporation",
  TSM: "Taiwan Semiconductor",
  MSFT: "Microsoft Corporation",
  AAPL: "Apple Inc.",
  AMD: "Advanced Micro Devices",
  AVGO: "Broadcom Inc.",
  ASML: "ASML Holding",
  AMZN: "Amazon.com",
  GOOGL: "Alphabet Inc.",
  META: "Meta Platforms",
  LLY: "Eli Lilly",
  "0700.HK": "Tencent Holdings",
  "9988.HK": "Alibaba Group",
  "3690.HK": "Meituan",
  "9618.HK": "JD.com",
  "1810.HK": "Xiaomi Corporation",
  "0981.HK": "SMIC",
  "1299.HK": "AIA Group",
};

function cleanExecMemoText(raw: string | null | undefined): string {
  if (!raw) return "";
  return cleanDossierProse(
    raw
      .replace(/[ \t]*\[SOURCE:\s*[^\]]+\]/gi, "")
      .replace(/[ \t]*\[\d{1,2}\]/g, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/[ \t]+([.,;:!?])/g, "$1")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

function escapeMemoCell(raw: string | null | undefined): string {
  return cleanExecMemoText(raw).replaceAll("|", "\\|") || "—";
}

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractDossierCompanyName(dossier: TickerDossier): string | null {
  const symbol = normalizeTicker(
    typeof dossier.ticker === "string" ? dossier.ticker : "",
  );
  const firstPrice = dossier.raw_data_locker?.prices?.[0];
  if (firstPrice) {
    for (const key of ["company_name", "name", "shortName"] as const) {
      const val = firstPrice[key];
      if (typeof val === "string" && val.trim() && val.trim().toUpperCase() !== symbol) {
        return val.trim();
      }
    }
  }

  const escaped = escapeRegexLiteral(symbol);
  if (symbol && typeof dossier.full_markdown === "string") {
    const headingMatch = dossier.full_markdown.match(
      new RegExp(`^#\\s+(.+?)\\s*\\(${escaped}\\)`, "m"),
    );
    if (headingMatch?.[1]?.trim()) {
      return cleanExecMemoText(headingMatch[1]);
    }
  }

  const sections = Array.isArray(dossier.sections) ? dossier.sections : [];
  const summarySources = [
    typeof dossier.executive_summary === "string"
      ? dossier.executive_summary
      : "",
    sections[0]?.key_takeaway ?? "",
  ];
  if (symbol) {
    const inlinePattern = new RegExp(`^([A-Za-z0-9&.,'\\- ]+?)\\s*\\(${escaped}\\)`);
    for (const src of summarySources) {
      const cleaned = cleanExecMemoText(src);
      const match = cleaned.match(inlinePattern);
      if (match?.[1]?.trim()) {
        return match[1].trim();
      }
    }
  }

  return KNOWN_COMPANY_NAMES[symbol] ?? null;
}

function extractHardInvalidationStop(dossier: TickerDossier, prefix: string): string {
  const orderedSections = [
    ...dossier.sections.filter(
      (s) =>
        s.id.toLowerCase().includes("technical") ||
        s.title.toLowerCase().includes("technical"),
    ),
    ...dossier.sections.filter(
      (s) =>
        !s.id.toLowerCase().includes("technical") &&
        !s.title.toLowerCase().includes("technical"),
    ),
  ];

  for (const sec of orderedSections) {
    for (const tbl of sec.tables ?? []) {
      for (const row of tbl.rows ?? []) {
        const label = cleanExecMemoText(row[0]);
        if (/invalidation|hard\s+stop/i.test(label)) {
          const price = cleanExecMemoText(row[1]);
          const pct = cleanExecMemoText(row[2]);
          const role = cleanExecMemoText(row[3]);
          const core = [price, pct ? `(${pct})` : ""].filter(Boolean).join(" ");
          if (core) {
            return role ? `${core} — ${role}` : core;
          }
        }
      }
    }
  }

  for (const sec of orderedSections) {
    for (const bullet of sec.bullets ?? []) {
      if (/stop|invalidation|discipline/i.test(bullet.lead)) {
        const detail = cleanExecMemoText(bullet.detail);
        if (detail) return detail;
      }
    }
  }

  const baseInv = cleanExecMemoText(
    dossier.scenarios.find((s) => s.case === "Base")?.invalidation,
  );
  if (baseInv) return baseInv;

  const bullInv = cleanExecMemoText(
    dossier.scenarios.find((s) => s.case === "Bull")?.invalidation,
  );
  if (bullInv) return bullInv;

  const supportVal = dossier.raw_data_locker?.technicals?.[0]?.support_level;
  if (typeof supportVal === "number" && Number.isFinite(supportVal)) {
    return `${fmtPrice(supportVal, prefix)} technical support`;
  }

  return "Verify technical support shelf before sizing.";
}

function extractPrimaryRisk(dossier: TickerDossier, topTakeaways: string[]): string {
  const seen = new Set(topTakeaways.map((item) => item.toLowerCase()));
  const riskSection = dossier.sections.find(
    (s) =>
      s.id.toLowerCase().includes("premortem") ||
      s.id.toLowerCase().includes("risk") ||
      s.title.toLowerCase().includes("pre-mortem"),
  );

  const riskTakeaway = cleanExecMemoText(riskSection?.key_takeaway);
  if (riskTakeaway && !seen.has(riskTakeaway.toLowerCase())) {
    return riskTakeaway;
  }

  const failureRow = riskSection?.tables?.[0]?.rows?.[0];
  if (failureRow?.length) {
    const vector = cleanExecMemoText(failureRow[0]);
    const warning = cleanExecMemoText(failureRow[1]);
    if (vector && warning) return `${vector}: ${warning}`;
    if (vector || warning) return vector || warning;
  }

  for (const sec of dossier.sections) {
    for (const col of sec.columns ?? []) {
      if (col.tone === "bear" && col.items.length > 0) {
        const bearItem = cleanExecMemoText(col.items[0]);
        if (bearItem) return bearItem;
      }
    }
  }

  if (riskTakeaway) return riskTakeaway;

  const bearTrigger = cleanExecMemoText(
    dossier.scenarios.find((s) => s.case === "Bear")?.trigger,
  );
  if (bearTrigger) return bearTrigger;

  return "Monitor downside catalyst drift and enforce hard stop.";
}

/**
 * Build a tight, zero-prose, structured 60s institutional Executive Memo
 * formatted cleanly for Notion, WhatsApp, Obsidian, or Slack.
 */
export function buildDossierExecMemo(
  dossier: TickerDossier,
  options?: { prefix?: string; spotPrice?: number | null },
): string {
  const symbol = normalizeTicker(dossier.ticker);
  const resolvedPrefix =
    options?.prefix ?? currencyPrefix(symbol, dossier.raw_data_locker);
  const rawSpot = dossier.raw_data_locker?.prices?.[0]?.price;
  const resolvedSpot =
    options?.spotPrice !== undefined
      ? options.spotPrice
      : typeof rawSpot === "number" && Number.isFinite(rawSpot)
        ? rawSpot
        : null;

  const companyName = extractDossierCompanyName(dossier);
  const { weightedTarget, weightedReturnPct } = computeScenarioEv(
    dossier.scenarios,
    resolvedSpot,
  );

  const headerTitle = companyName
    ? `${symbol} (${companyName}) · MarketPulse Institutional Tear-Sheet`
    : `${symbol} · MarketPulse Institutional Tear-Sheet`;

  const evSegment =
    weightedTarget != null
      ? `${fmtPrice(weightedTarget, resolvedPrefix)}${
          weightedReturnPct != null ? ` (${fmtSignedPct(weightedReturnPct)})` : ""
        }`
      : resolvedSpot != null
        ? `${fmtPrice(resolvedSpot, resolvedPrefix)} spot`
        : "N/A";

  const topTakeaways: string[] = [];
  const seenTakeaways = new Set<string>();
  for (const sec of dossier.sections) {
    const cleaned = cleanExecMemoText(sec.key_takeaway);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seenTakeaways.has(key)) continue;
    seenTakeaways.add(key);
    topTakeaways.push(cleaned);
    if (topTakeaways.length >= 3) break;
  }

  if (topTakeaways.length === 0) {
    const execFallback = cleanExecMemoText(dossier.executive_summary);
    if (execFallback) {
      topTakeaways.push(execFallback);
      seenTakeaways.add(execFallback.toLowerCase());
    }
    for (const sec of dossier.sections) {
      if (topTakeaways.length >= 3) break;
      const summary = cleanExecMemoText(sec.summary);
      if (!summary || seenTakeaways.has(summary.toLowerCase())) continue;
      seenTakeaways.add(summary.toLowerCase());
      topTakeaways.push(summary);
    }
  }

  const hardStop = extractHardInvalidationStop(dossier, resolvedPrefix);
  const primaryRisk = extractPrimaryRisk(dossier, topTakeaways);

  const lines: string[] = [
    `# ${headerTitle}`,
    `Consensus: ${dossier.consensus_signal} · EV: ${evSegment} · Evidence: ${dossier.evidence_score_pct}%`,
    "",
  ];

  if (dossier.scenarios.length > 0) {
    lines.push("## Scenario Matrix");
    lines.push("| Case | Prob | Target | Return | Invalidation |");
    lines.push("| --- | --- | --- | --- | --- |");
    for (const sc of dossier.scenarios) {
      lines.push(
        `| ${escapeMemoCell(sc.case)} | ${sc.probability_pct}% | ${fmtPrice(sc.target_price, resolvedPrefix)} | ${fmtSignedPct(sc.expected_return_pct)} | ${escapeMemoCell(sc.invalidation)} |`,
      );
    }
    lines.push("");
  }

  if (topTakeaways.length > 0) {
    lines.push("## Top 3 Key Takeaways");
    for (const item of topTakeaways) {
      lines.push(`- ${item}`);
    }
    lines.push("");
  }

  lines.push("## Risk & Invalidation");
  lines.push(`- **Hard Invalidation Stop:** ${hardStop}`);
  lines.push(`- **Primary Risk:** ${primaryRisk}`);
  lines.push("");
  lines.push(
    `_Generated by MarketPulse (${formatDateShort(dossier.generated_at)}) · Research & educational use only._`,
  );

  return lines.join("\n");
}

export type TickerDossierResponse = TickerDossier;

const DOSSIER_HOME_DIR_SEG = ["Us", "ers"].join("");
const DOSSIER_LINUX_DIR_SEG = ["ho", "me"].join("");
const DOSSIER_LOCAL_PATH_REDACT_RE = new RegExp(
  `(?:[A-Za-z]:[\\\\/]${DOSSIER_HOME_DIR_SEG}[\\\\/][^\\s"')\\],;|]+|(?:\\/${DOSSIER_HOME_DIR_SEG}\\/|\\/${DOSSIER_LINUX_DIR_SEG}\\/)[^\\s"')\\],;|]+)`,
  "gi",
);
const DOSSIER_SECRET_TOKEN_REDACT_RE =
  /\b(?:sk-(?:proj-|or-v1-|ant-)?[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|gsk_[A-Za-z0-9_-]{12,}|xai-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{12,}|Bearer\s+[A-Za-z0-9._~+/-]{8,}|(?:api[_-]?key|access[_-]?token|secret[_-]?key|auth[_-]?token|token)\s*[:=]\s*["']?[A-Za-z0-9._~+/-]{6,}["']?)/gi;

function redactDossierSensitiveText(raw: string): string {
  return raw
    .replace(DOSSIER_LOCAL_PATH_REDACT_RE, "[redacted-path]")
    .replace(DOSSIER_SECRET_TOKEN_REDACT_RE, "[redacted-secret]");
}

function sanitizeSummaryLine(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "";
  const redacted = redactDossierSensitiveText(raw);
  const stripped = stripInlineMarkupAndSourceTags(stripCitationTags(redacted))
    .replace(/[ \t]*\[\d{1,2}\]/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  const cleaned = cleanDossierProse(stripped);
  if (!cleaned || /^(?:nan|undefined|null)$/i.test(cleaned)) {
    return "";
  }
  return cleaned;
}

function sanitizeSummaryCell(raw: string | null | undefined): string {
  const cleaned = sanitizeSummaryLine(raw).replaceAll("|", "\\|").trim();
  return cleaned || "—";
}

function extractSummaryHouseVerdict(
  dossier: TickerDossierResponse,
  consensusStance: string,
): string {
  const sections = Array.isArray(dossier.sections) ? dossier.sections : [];
  for (const sec of sections) {
    for (const metric of sec.metrics ?? []) {
      if (
        typeof metric?.label === "string" &&
        /house\s+verdict/i.test(metric.label)
      ) {
        const val = sanitizeSummaryLine(metric.value).toUpperCase();
        if (val) return val;
      }
    }
  }
  const summarySources = [dossier.executive_summary, sections[0]?.key_takeaway];
  for (const src of summarySources) {
    const cleaned = sanitizeSummaryLine(src);
    const match = cleaned.match(
      /\b(BUY|HOLD|SELL|AVOID)\s+house\s+(?:stance|call|verdict)\b/i,
    );
    if (match?.[1]) {
      return match[1].toUpperCase();
    }
  }
  if (consensusStance === "BULLISH" || consensusStance === "BUY") return "BUY";
  if (consensusStance === "BEARISH" || consensusStance === "SELL") return "SELL";
  return "HOLD";
}

function extractSummaryCatalystsAndRisks(
  dossier: TickerDossierResponse,
): { catalysts: string[]; risks: string[] } {
  const sections = Array.isArray(dossier.sections) ? dossier.sections : [];
  const scenarios = Array.isArray(dossier.scenarios) ? dossier.scenarios : [];

  const catalysts: string[] = [];
  const catalystKeys = new Set<string>();
  const risks: string[] = [];
  const riskKeys = new Set<string>();

  const normalizeKey = (text: string) =>
    text.toLowerCase().replace(/[.!?…]+$/, "").trim();

  const pushCatalyst = (raw: string | null | undefined) => {
    if (catalysts.length >= 3) return;
    const cleaned = sanitizeSummaryLine(raw);
    if (!cleaned || cleaned === "—") return;
    const key = normalizeKey(cleaned);
    if (!key || catalystKeys.has(key)) return;
    catalystKeys.add(key);
    catalysts.push(cleaned);
  };

  const pushRisk = (raw: string | null | undefined) => {
    if (risks.length >= 3) return;
    const cleaned = sanitizeSummaryLine(raw);
    if (!cleaned || cleaned === "—") return;
    const key = normalizeKey(cleaned);
    if (!key || riskKeys.has(key) || catalystKeys.has(key)) return;
    riskKeys.add(key);
    risks.push(cleaned);
  };

  for (const sec of sections) {
    for (const col of sec.columns ?? []) {
      const colTitle = typeof col.title === "string" ? col.title : "";
      const isBullCol =
        col.tone === "bull" || /bull|catalyst|driver|tailwind/i.test(colTitle);
      const isBearCol =
        col.tone === "bear" ||
        /bear|risk|invalidation|headwind/i.test(colTitle);
      for (const item of col.items ?? []) {
        if (isBullCol) pushCatalyst(item);
        else if (isBearCol) pushRisk(item);
      }
    }
  }

  for (const sec of sections) {
    const isRiskSec =
      (typeof sec.id === "string" && /premortem|risk/i.test(sec.id)) ||
      (typeof sec.title === "string" && /pre-mortem|risk/i.test(sec.title));
    if (isRiskSec) {
      pushRisk(sec.key_takeaway);
    }
    for (const tbl of sec.tables ?? []) {
      const cols = Array.isArray(tbl.columns) ? tbl.columns : [];
      const catColIdx = cols.findIndex(
        (c) => typeof c === "string" && /catalyst/i.test(c),
      );
      if (catColIdx >= 0) {
        for (const row of tbl.rows ?? []) {
          if (Array.isArray(row)) pushCatalyst(row[catColIdx]);
        }
      }
      if (isRiskSec && Array.isArray(tbl.rows)) {
        for (const row of tbl.rows) {
          if (!Array.isArray(row) || row.length === 0) continue;
          const vector = sanitizeSummaryLine(row[0]);
          const warning = sanitizeSummaryLine(row[1]);
          if (vector && warning) pushRisk(`${vector}: ${warning}`);
          else pushRisk(vector || warning);
        }
      }
    }
  }

  for (const sec of sections) {
    for (const bullet of sec.bullets ?? []) {
      const lead = sanitizeSummaryLine(bullet.lead).replace(/:+\s*$/, "");
      const detail = sanitizeSummaryLine(bullet.detail);
      const formatted = lead && detail ? `${lead}: ${detail}` : detail || lead;
      if (!formatted) continue;
      if (
        bullet.tone === "bull" ||
        /catalyst|upgrade|breakout|driver/i.test(lead)
      ) {
        pushCatalyst(formatted);
      } else if (
        bullet.tone === "bear" ||
        /risk|stop|invalidation|margin-of-safety/i.test(lead)
      ) {
        pushRisk(formatted);
      }
    }
  }

  const bullScenario = scenarios.find(
    (s) => typeof s.case === "string" && s.case.trim().toLowerCase() === "bull",
  );
  if (bullScenario) {
    pushCatalyst(bullScenario.trigger);
  }
  const bearScenario = scenarios.find(
    (s) => typeof s.case === "string" && s.case.trim().toLowerCase() === "bear",
  );
  if (bearScenario) {
    pushRisk(bearScenario.trigger);
  }
  const baseScenario = scenarios.find(
    (s) => typeof s.case === "string" && s.case.trim().toLowerCase() === "base",
  );
  if (baseScenario) {
    pushRisk(baseScenario.invalidation);
  }

  return { catalysts, risks };
}

/**
 * Formats a crisp, compact, privacy-safe structured Markdown Executive Summary
 * tear-sheet for a Stage-2 research dossier: header, key metrics bullet strip,
 * Bull/Base/Bear Valuation & Outcome Distribution table (when present), and
 * concise Top Catalysts & Key Risks lists (omitting blank sections cleanly).
 */
export function buildDossierSummaryMarkdown(
  dossier: TickerDossierResponse,
): string {
  const symbol =
    normalizeTicker(typeof dossier.ticker === "string" ? dossier.ticker : "") ||
    "TICKER";
  const rawCompanyName = extractDossierCompanyName(dossier);
  const companyName = rawCompanyName ? sanitizeSummaryLine(rawCompanyName) : "";

  const headerLine = companyName
    ? `# ${symbol} — ${companyName} Executive Summary`
    : `# ${symbol} — Executive Summary`;

  const resolvedPrefix = currencyPrefix(symbol, dossier.raw_data_locker);
  const currencyCode = resolvedPrefix === "HK$" ? "HKD" : "USD";

  const lockerSpot = dossier.raw_data_locker?.prices?.[0]?.price;
  const technicalSpot = dossier.raw_data_locker?.technicals?.[0]?.current_price;
  const resolvedSpot =
    typeof lockerSpot === "number" &&
    Number.isFinite(lockerSpot) &&
    lockerSpot > 0
      ? lockerSpot
      : typeof technicalSpot === "number" &&
          Number.isFinite(technicalSpot) &&
          technicalSpot > 0
        ? technicalSpot
        : null;

  const consensusStance =
    sanitizeSummaryLine(dossier.consensus_signal).toUpperCase() || "NEUTRAL";
  const houseVerdict = extractSummaryHouseVerdict(dossier, consensusStance);
  const convictionStr =
    typeof dossier.conviction === "number" &&
    Number.isFinite(dossier.conviction) &&
    dossier.conviction >= 0
      ? `${dossier.conviction.toFixed(1)}/5`
      : null;

  const evidencePctStr =
    typeof dossier.evidence_score_pct === "number" &&
    Number.isFinite(dossier.evidence_score_pct)
      ? `${Math.round(Math.max(0, Math.min(100, dossier.evidence_score_pct)))}%`
      : "—";

  const auditClaims = Array.isArray(dossier.audit_claims)
    ? dossier.audit_claims
    : [];
  const verifiedClaimsCount = filterAuditClaims(auditClaims, "verified").length;

  const scenarios = Array.isArray(dossier.scenarios) ? dossier.scenarios : [];
  const { weightedTarget, weightedReturnPct } = computeScenarioEv(
    scenarios,
    resolvedSpot,
  );

  const spotText =
    resolvedSpot != null
      ? `${fmtPrice(resolvedSpot, resolvedPrefix)} (${currencyCode})`
      : `— (${currencyCode})`;
  const evSuffix =
    weightedTarget != null
      ? ` · Prob-Weighted EV: ${fmtPrice(weightedTarget, resolvedPrefix)}${
          weightedReturnPct != null
            ? ` (${fmtSignedPct(weightedReturnPct)})`
            : ""
        }`
      : "";

  const lines: string[] = [
    headerLine,
    "",
    `- **Consensus Stance:** ${consensusStance}`,
    `- **House Verdict & Conviction:** ${
      convictionStr ? `${houseVerdict} · ${convictionStr}` : houseVerdict
    }`,
    `- **Audited Evidence:** ${evidencePctStr} (${verifiedClaimsCount}/${auditClaims.length} verified)`,
    `- **Spot Price & Currency:** ${spotText}${evSuffix}`,
  ];

  if (scenarios.length > 0) {
    lines.push(
      "",
      "## Valuation & Outcome Distribution",
      "",
      "| Case | Prob. | Target | Expected Return | Trigger | Invalidation |",
      "| --- | --- | --- | --- | --- | --- |",
    );
    for (const sc of scenarios) {
      const caseCell = sanitizeSummaryCell(sc.case);
      const probCell =
        typeof sc.probability_pct === "number" &&
        Number.isFinite(sc.probability_pct)
          ? `${sc.probability_pct}%`
          : "—";
      const targetCell = fmtPrice(sc.target_price, resolvedPrefix);
      const returnCell = fmtSignedPct(sc.expected_return_pct);
      const triggerCell = sanitizeSummaryCell(sc.trigger);
      const invalidationCell = sanitizeSummaryCell(sc.invalidation);
      lines.push(
        `| ${caseCell} | ${probCell} | ${targetCell} | ${returnCell} | ${triggerCell} | ${invalidationCell} |`,
      );
    }
  }

  const { catalysts, risks } = extractSummaryCatalystsAndRisks(dossier);

  if (catalysts.length > 0) {
    lines.push("", "## Top Catalysts", "");
    for (const item of catalysts) {
      lines.push(`- ${item}`);
    }
  }

  if (risks.length > 0) {
    lines.push("", "## Key Risks", "");
    for (const item of risks) {
      lines.push(`- ${item}`);
    }
  }

  const formattedDate = dossier.generated_at
    ? formatDateShort(dossier.generated_at)
    : "";
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(formattedDate)
    ? formattedDate
    : "";
  lines.push(
    "",
    validDate
      ? `_Generated by MarketPulse (${validDate}) · Research & educational use only._`
      : "_Generated by MarketPulse · Research & educational use only._",
  );

  return lines.join("\n");
}

function cleanSectionInlineText(raw: string | null | undefined): string {
  if (!raw) return "";
  return cleanDossierProse(
    stripInlineMarkupAndSourceTags(stripCitationTags(raw)),
  );
}

function escapeSectionTableCell(raw: string | null | undefined): string {
  const cleaned = cleanSectionInlineText(raw)
    .replace(/\r?\n+/g, " ")
    .replaceAll("|", "\\|")
    .trim();
  return cleaned || "—";
}

function copyWithFocusedTextareaFallback(text: string): boolean {
  if (typeof document === "undefined" || !text) return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function"
      ? document.execCommand("copy")
      : false;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

/**
 * Format a single Stage-2 Institutional Initiation Dossier section into clean,
 * shareable Markdown (WhatsApp, Slack, Notion) with all inline `[SOURCE: ...]`
 * tags and stray emphasis stripped.
 */
export function buildDossierSectionMarkdown(
  ticker: string,
  section: DossierSection,
  index: number,
): string {
  const symbol = normalizeTicker(ticker) || "TICKER";
  const sectionNum = String(Math.max(0, index) + 1).padStart(2, "0");
  const title = cleanSectionInlineText(section.title) || "Untitled Section";

  const lines: string[] = [`## ${symbol} — Section ${sectionNum}: ${title}`, ""];

  const keyTakeaway = cleanSectionInlineText(section.key_takeaway);
  if (keyTakeaway) {
    lines.push(`**Bottom Line:** ${keyTakeaway}`, "");
  }

  const metricLines: string[] = [];
  for (const metric of section.metrics ?? []) {
    const label = cleanSectionInlineText(metric.label).replace(/:+\s*$/, "");
    const value = cleanSectionInlineText(metric.value);
    const detail = cleanSectionInlineText(metric.sub);
    if (!label && !value) continue;
    const detailSuffix = detail ? ` (${detail})` : "";
    if (label && value) {
      metricLines.push(`- **${label}:** ${value}${detailSuffix}`);
    } else if (label) {
      metricLines.push(`- **${label}**${detailSuffix}`);
    } else {
      metricLines.push(`- ${value}${detailSuffix}`);
    }
  }
  if (metricLines.length > 0) {
    lines.push(...metricLines, "");
  }

  let renderedTables = 0;
  for (const table of section.tables ?? []) {
    if (!table.columns?.length || !table.rows?.length) continue;
    const tableTitle = cleanSectionInlineText(table.title);
    if (tableTitle) {
      lines.push(`### ${tableTitle}`);
    }
    const headerCells = table.columns.map((col) => escapeSectionTableCell(col));
    lines.push(`| ${headerCells.join(" | ")} |`);
    lines.push(`| ${table.columns.map(() => "---").join(" | ")} |`);
    for (const row of table.rows) {
      const normalizedRow = normalizeDossierTableRow(row);
      const rowCells = table.columns.map((_col, colIdx) =>
        escapeSectionTableCell(normalizedRow[colIdx]),
      );
      lines.push(`| ${rowCells.join(" | ")} |`);
    }
    lines.push("");
    renderedTables += 1;
  }

  let renderedColumns = 0;
  for (const col of section.columns ?? []) {
    const colTitle = cleanSectionInlineText(col.title);
    const items = (col.items ?? [])
      .map((item) => cleanSectionInlineText(item))
      .filter(Boolean);
    if (!colTitle && items.length === 0) continue;
    if (colTitle) {
      lines.push(`### ${colTitle}`);
    }
    for (const item of items) {
      lines.push(`- ${item}`);
    }
    lines.push("");
    renderedColumns += 1;
  }

  const bulletLines: string[] = [];
  for (const bullet of section.bullets ?? []) {
    const lead = cleanSectionInlineText(bullet.lead).replace(/:+\s*$/, "");
    const detail = cleanSectionInlineText(bullet.detail);
    if (!lead && !detail) continue;
    if (lead && detail) {
      bulletLines.push(`- **${lead}:** ${detail}`);
    } else if (lead) {
      bulletLines.push(`- **${lead}**`);
    } else {
      bulletLines.push(`- ${detail}`);
    }
  }
  if (bulletLines.length > 0) {
    if (renderedColumns > 0) {
      lines.push("### Key Checkpoints");
    }
    lines.push(...bulletLines, "");
  }

  const hasStructured =
    Boolean(keyTakeaway) ||
    metricLines.length > 0 ||
    renderedTables > 0 ||
    renderedColumns > 0 ||
    bulletLines.length > 0;

  if (!hasStructured) {
    const legacyBodyField = (section as DossierSection & { body?: unknown }).body;
    const rawBody =
      (typeof section.markdown === "string" && section.markdown.trim()
        ? section.markdown
        : typeof legacyBodyField === "string" && legacyBodyField.trim()
          ? legacyBodyField
          : section.summary) ?? "";

    const bodyLines = rawBody.split(/\r?\n/).map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return "";
      const listMatch = trimmed.match(/^[-*•]\s+(.*)$/);
      if (listMatch) {
        const cleanedItem = cleanSectionInlineText(listMatch[1]);
        return cleanedItem ? `- ${cleanedItem}` : "";
      }
      return cleanSectionInlineText(trimmed);
    });

    const compactBody: string[] = [];
    for (const line of bodyLines) {
      if (!line) {
        if (compactBody.length > 0 && compactBody[compactBody.length - 1] !== "") {
          compactBody.push("");
        }
      } else {
        compactBody.push(line);
      }
    }
    while (compactBody.length > 0 && compactBody[compactBody.length - 1] === "") {
      compactBody.pop();
    }
    if (compactBody.length > 0) {
      lines.push(...compactBody, "");
    }
  }

  lines.push(
    "> Excerpt from MarketPulse Stage-2 Institutional Initiation Dossier · Not financial advice.",
  );

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function metricToneStyle(tone?: DossierMetricItem["tone"]): React.CSSProperties {
  if (tone === "bull") return { color: "var(--al-bullish)" };
  if (tone === "bear") return { color: "var(--al-bearish)" };
  if (tone === "gold") return { color: "var(--al-gold)" };
  return { color: "var(--al-on-surface)" };
}

function accentColorForTone(tone?: "neutral" | "bull" | "bear" | "gold"): string {
  if (tone === "bull") return "var(--al-bullish)";
  if (tone === "bear") return "var(--al-bearish)";
  if (tone === "gold") return "var(--al-gold)";
  return "var(--al-on-surface-muted)";
}

function classifyTableBadge(cell: string): PillVariant | null {
  const up = cell.trim().toUpperCase();
  if (
    up === "BULLISH" ||
    up === "BUY" ||
    up === "BULL" ||
    up === "UPTREND" ||
    up === "▲ TAILWIND"
  ) {
    return "green";
  }
  if (
    up === "BEARISH" ||
    up === "SELL" ||
    up === "BEAR" ||
    up === "DOWNTREND" ||
    up === "AVOID" ||
    up === "▼ HEADWIND"
  ) {
    return "red";
  }
  if (
    up === "NEUTRAL" ||
    up === "MIXED" ||
    up === "HOLD" ||
    up === "NO_EDGE" ||
    up === "BASE" ||
    up === "RANGE-BOUND" ||
    up === "VERIFIED" ||
    up === "◆ WATCH"
  ) {
    return "gray";
  }
  return null;
}

const SIGNED_PCT_RE = /^[+-]\d+(?:\.\d+)?%$/;
const SIGNED_PAIR_RE = /^([+-]\d+(?:\.\d+)?%|N\/A)\s*\/\s*([+-]\d+(?:\.\d+)?%|N\/A)$/;
const MONO_NUMERIC_RE =
  /^(?:(?:HK|US)?\$[\d,]+(?:\.\d+)?[TBMK]?|\d+(?:\.\d+)?(?:x|%|:1)|0\.00%|\d+\/\d+|N\/A|—)$/i;

function renderSignedToken(token: string): React.ReactNode {
  const trimmed = token.trim();
  if (SIGNED_PCT_RE.test(trimmed)) {
    const num = Number.parseFloat(trimmed);
    return (
      <span className="font-mono font-semibold tabular-nums" style={deltaToneStyle(num)}>
        {trimmed}
      </span>
    );
  }
  return (
    <span className="font-mono font-semibold tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
      {trimmed}
    </span>
  );
}

const InlineCitedText = memo(function InlineCitedText({
  text,
  richSources,
  onCitationClick,
  allowBold = false,
}: {
  text: string;
  richSources: RichSource[];
  onCitationClick: (label: string) => void;
  allowBold?: boolean;
}) {
  const parts = useMemo(() => {
    const sanitized = allowBold
      ? stripCitationTags(text).replace(/\s*\[SOURCE:\s*[^\]]*$/gi, "").trim()
      : stripInlineMarkupAndSourceTags(text);
    const normalizedText = cleanDossierProse(sanitized);
    if (!normalizedText) return [] as Array<{ type: "text" | "bold" | "cite"; value: string }>;
    const tokenRe = allowBold ? /(\*\*[^*]+\*\*|\[\d{1,2}\])/g : /(\[\d{1,2}\])/g;
    const out: Array<{ type: "text" | "bold" | "cite"; value: string }> = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = tokenRe.exec(normalizedText)) !== null) {
      if (match.index > lastIndex) {
        out.push({ type: "text", value: normalizedText.slice(lastIndex, match.index) });
      }
      const token = match[0];
      if (token.startsWith("**") && token.endsWith("**")) {
        out.push({ type: "bold", value: token.slice(2, -2) });
      } else if (token.startsWith("[") && token.endsWith("]")) {
        out.push({ type: "cite", value: token.slice(1, -1) });
      }
      lastIndex = tokenRe.lastIndex;
    }
    if (lastIndex < normalizedText.length) {
      out.push({ type: "text", value: normalizedText.slice(lastIndex) });
    }
    return out;
  }, [text, allowBold]);

  return (
    <>
      {parts.map((part, idx) => {
        if (part.type === "bold") {
          return (
            <strong key={idx} className="font-semibold text-foreground">
              {part.value}
            </strong>
          );
        }
        if (part.type === "cite") {
          const matched = resolveCitationEntry(part.value, richSources);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onCitationClick(part.value)}
              className="al-cite-pill mx-0.5 font-sans tracking-normal"
              title={`Inspect verified source ${matched.label || part.value}`}
            >
              ↗ [{part.value}]
            </button>
          );
        }
        return <React.Fragment key={idx}>{part.value}</React.Fragment>;
      })}
    </>
  );
});

function sanitizeDossierTableCell(raw: string): string {
  const cleaned = stripInlineMarkupAndSourceTags(raw);
  if (!cleaned) return "";
  if (classifyTableBadge(cleaned)) {
    return cleaned;
  }
  return cleaned
    .replace(/^\s*[▼▲◆]+[\s—–\-:·•|]*/g, "")
    .replace(/\s*[▼▲◆]+\s*/g, " ")
    .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Defensively normalize legacy persisted DossierTable rows (especially
 * Section 02 Supply-Chain Matrix rows) so split entities (`SK` + `Hynix ...`)
 * merge cleanly into `SK Hynix`, residual `[SOURCE: ...]` / `**...**` /
 * stray directional arrows are stripped, and clickable `[1]` citation pills
 * remain intact.
 */
export function normalizeDossierTableRow(row: string[]): string[] {
  const cells = row.map((cell) => sanitizeDossierTableCell(cell ?? ""));
  if (cells.length >= 2 && cells[0].toUpperCase() === "SK") {
    const impactIdx =
      classifyTableBadge(cells[1]) && cells.length >= 3 ? 2 : 1;
    const impactCell = cells[impactIdx] ?? "";
    if (/^Hynix\b/i.test(impactCell)) {
      cells[0] = "SK Hynix";
      cells[impactIdx] = impactCell
        .replace(/^Hynix\b[\s—–\-:·•|▼▲◆]*/i, "")
        .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
        .replace(/\s{2,}/g, " ")
        .trim();
    } else if (/^Telecom\b/i.test(impactCell)) {
      cells[0] = "SK Telecom";
      cells[impactIdx] = impactCell
        .replace(/^Telecom\b[\s—–\-:·•|▼▲◆]*/i, "")
        .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
        .replace(/\s{2,}/g, " ")
        .trim();
    }
  }
  return cells;
}

function TearSheetTable({
  table,
  richSources,
  onCitationClick,
}: {
  table: DossierTable;
  richSources: RichSource[];
  onCitationClick: (label: string) => void;
}) {
  if (!table.columns?.length || !table.rows?.length) return null;

  return (
    <div
      className="al-print-block overflow-hidden rounded-xl border"
      style={{
        borderColor: "var(--al-outline)",
        background: "var(--al-surface)",
      }}
    >
      {table.title ? (
        <div
          className="border-b px-4 py-2.5"
          style={{
            borderColor: "var(--al-outline)",
            background: "var(--al-surface-elevated)",
          }}
        >
          <h4 className="text-xs font-bold tracking-tight text-foreground">{table.title}</h4>
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[580px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b text-[11px] uppercase tracking-wider"
              style={{
                borderColor: "var(--al-outline)",
                color: "var(--al-on-surface-muted)",
              }}
            >
              {table.columns.map((col, idx) => (
                <th
                  key={`${col}-${idx}`}
                  className={cn(
                    "py-2.5 font-semibold",
                    idx === 0 ? "px-4" : idx === table.columns.length - 1 ? "px-4" : "px-3",
                  )}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
            {table.rows.map((row, rowIdx) => {
              const normalizedRow = normalizeDossierTableRow(row);
              return (
              <tr key={rowIdx} className="align-top">
                {table.columns.map((_col, colIdx) => {
                  const rawCell = normalizedRow[colIdx] ?? "";
                  const trimmed = rawCell.trim();
                  const padCls =
                    colIdx === 0
                      ? "px-4 py-2.5"
                      : colIdx === table.columns.length - 1
                        ? "px-4 py-2.5"
                        : "px-3 py-2.5";

                  const badgeVariant = classifyTableBadge(trimmed);
                  if (badgeVariant) {
                    return (
                      <td key={colIdx} className={padCls}>
                        <Pill variant={badgeVariant}>{trimmed}</Pill>
                      </td>
                    );
                  }

                  if (SIGNED_PCT_RE.test(trimmed)) {
                    const num = Number.parseFloat(trimmed);
                    return (
                      <td
                        key={colIdx}
                        className={cn(padCls, "whitespace-nowrap font-mono font-semibold tabular-nums")}
                        style={deltaToneStyle(num)}
                      >
                        {trimmed}
                      </td>
                    );
                  }

                  const pairMatch = trimmed.match(SIGNED_PAIR_RE);
                  if (pairMatch) {
                    return (
                      <td key={colIdx} className={cn(padCls, "whitespace-nowrap")}>
                        {renderSignedToken(pairMatch[1])}
                        <span className="mx-1" style={{ color: "var(--al-on-surface-muted)" }}>
                          /
                        </span>
                        {renderSignedToken(pairMatch[2])}
                      </td>
                    );
                  }

                  if (MONO_NUMERIC_RE.test(trimmed)) {
                    return (
                      <td
                        key={colIdx}
                        className={cn(
                          padCls,
                          "whitespace-nowrap font-mono font-semibold tabular-nums text-foreground",
                        )}
                      >
                        {trimmed}
                      </td>
                    );
                  }

                  return (
                    <td
                      key={colIdx}
                      className={cn(
                        padCls,
                        "leading-5",
                        colIdx === 0 ? "font-semibold text-foreground" : "text-foreground",
                      )}
                    >
                      <InlineCitedText
                        text={rawCell}
                        richSources={richSources}
                        onCitationClick={onCitationClick}
                      />
                    </td>
                  );
                })}
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TearSheetSectionBody({
  section,
  richSources,
  onCitationClick,
}: {
  section: DossierSection;
  richSources: RichSource[];
  onCitationClick: (label: string) => void;
}) {
  const metrics: DossierMetricItem[] = section.metrics ?? [];
  const tables: DossierTable[] = section.tables ?? [];
  const columns: DossierColumnCard[] = section.columns ?? [];
  const bullets: DossierBulletItem[] = section.bullets ?? [];
  const keyTakeaway = (section.key_takeaway ?? "").trim();

  const hasStructured =
    Boolean(keyTakeaway) ||
    metrics.length > 0 ||
    tables.length > 0 ||
    columns.length > 0 ||
    bullets.length > 0;

  if (!hasStructured) {
    return (
      <DossierMarkdown
        markdown={section.markdown}
        richSources={richSources}
        onCitationClick={onCitationClick}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Bottom-Line Takeaway Banner */}
      {keyTakeaway ? (
        <div
          data-testid="dossier-section-bottom-line"
          className="al-print-block rounded-r-xl border border-[var(--al-outline)] border-l-[3px] border-l-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2.5 text-xs leading-5 dark:bg-[#241d0c]"
        >
          <span className="mr-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7c5a00] dark:text-[#f5d57a]">
            Bottom Line
          </span>
          <span className="font-medium text-foreground">
            <InlineCitedText
              text={keyTakeaway}
              richSources={richSources}
              onCitationClick={onCitationClick}
            />
          </span>
        </div>
      ) : null}

      {/* Responsive 2-col / 4-col Tabular KPI Strip */}
      {metrics.length > 0 ? (
        <div
          className={cn(
            "al-print-block grid gap-2.5",
            metrics.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2 lg:grid-cols-4",
          )}
        >
          {metrics.map((metric, idx) => (
            <div
              key={`${metric.label}-${idx}`}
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
                {metric.label}
              </div>
              <div
                className="mt-1 font-mono text-sm font-bold tabular-nums"
                style={metricToneStyle(metric.tone)}
              >
                {metric.value}
              </div>
              {metric.sub ? (
                <div
                  className="mt-0.5 text-[11px] leading-4"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {metric.sub}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {/* Structured Institutional Tables */}
      {tables.map((tbl, idx) => (
        <TearSheetTable
          key={`${tbl.title || "table"}-${idx}`}
          table={tbl}
          richSources={richSources}
          onCitationClick={onCitationClick}
        />
      ))}

      {/* Optional 2-Column Side-by-Side Comparison Cards */}
      {columns.length > 0 ? (
        <div className="al-print-block grid gap-3 md:grid-cols-2">
          {columns.map((col, idx) => {
            const accent = accentColorForTone(col.tone);
            return (
              <div
                key={`${col.title}-${idx}`}
                className="rounded-xl border border-t-2 p-3.5"
                style={{
                  borderColor: "var(--al-outline)",
                  borderTopColor: accent,
                  background: "var(--al-surface)",
                }}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <span
                    className="inline-block size-2 shrink-0 rounded-full"
                    style={{ background: accent }}
                    aria-hidden
                  />
                  {col.title}
                </div>
                <ul className="mt-2.5 space-y-2 text-xs leading-5 text-foreground">
                  {col.items.map((item, j) => (
                    <li key={j} className="flex items-start gap-2">
                      <span
                        className="mt-2 inline-block size-1 shrink-0 rounded-full"
                        style={{ background: "var(--al-on-surface-muted)" }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <InlineCitedText
                          text={item}
                          richSources={richSources}
                          onCitationClick={onCitationClick}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Concise Actionable Checkpoints Checklist */}
      {bullets.length > 0 ? (
        <ul className="space-y-2">
          {bullets.map((bullet, idx) => {
            const inlineNums = new Set(
              Array.from(bullet.detail.matchAll(/\[(\d{1,2})\]/g), (m) => Number(m[1])),
            );
            const extraCites = (bullet.citation_ids ?? []).filter((id) => !inlineNums.has(id));
            return (
              <li
                key={`${bullet.lead}-${idx}`}
                className="al-print-block flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-5"
                style={{
                  borderColor: "var(--al-outline)",
                  background: "var(--al-surface)",
                }}
              >
                <span
                  className="mt-1.5 inline-block size-1.5 shrink-0 rounded-full"
                  style={{ background: accentColorForTone(bullet.tone) }}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <span className="font-bold text-foreground">{bullet.lead}: </span>
                  <span style={{ color: "var(--al-on-surface)" }}>
                    <InlineCitedText
                      text={bullet.detail}
                      richSources={richSources}
                      onCitationClick={onCitationClick}
                    />
                  </span>
                  {extraCites.map((cid) => {
                    const label = String(cid);
                    const matched = resolveCitationEntry(label, richSources);
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => onCitationClick(label)}
                        className="al-cite-pill ml-1 font-sans tracking-normal"
                        title={`Inspect verified source ${matched.label || label}`}
                      >
                        ↗ [{label}]
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function ScenarioMatrixTable({
  ticker,
  scenarios,
  prefix,
  spotPrice,
  armedAlertsCount,
  onArmScenarioAlerts,
  isScenariosCopied,
  onCopyScenarios,
}: {
  ticker: string;
  scenarios: DossierScenario[];
  prefix: string;
  spotPrice: number | null;
  armedAlertsCount: number | null;
  onArmScenarioAlerts: (levels: {
    bullTarget: number | null;
    bearTarget: number | null;
  }) => void;
  isScenariosCopied: boolean;
  onCopyScenarios: () => void;
}) {
  if (!scenarios.length) return null;

  const { weightedTarget, weightedReturnPct } = computeScenarioEv(scenarios, spotPrice);
  const alertLevels = extractDossierScenarioAlertLevels(scenarios, ticker);
  const canArmAlerts =
    alertLevels.bullTarget != null || alertLevels.bearTarget != null;
  const isArmedFeedback = armedAlertsCount != null && armedAlertsCount > 0;

  return (
    <div
      className="al-print-block overflow-hidden rounded-2xl border"
      style={{
        borderColor: "var(--al-outline)",
        background: "var(--al-surface-elevated)",
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
        style={{ borderColor: "var(--al-outline)" }}
      >
        <div>
          <div className="al-eyebrow">Valuation &amp; Outcome Distribution</div>
          <h3 className="mt-0.5 text-sm font-bold">Bull / Base / Bear Scenario Matrix</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {weightedTarget != null ? (
            <div className="flex items-center gap-2 text-xs tabular-nums">
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                Probability-weighted EV:
              </span>
              <span className="font-mono font-bold text-foreground">
                {fmtPrice(weightedTarget, prefix)}
              </span>
              {weightedReturnPct != null ? (
                <span className="font-mono font-semibold" style={deltaToneStyle(weightedReturnPct)}>
                  ({fmtSignedPct(weightedReturnPct)})
                </span>
              ) : null}
            </div>
          ) : null}
          {canArmAlerts ? (
            <button
              type="button"
              data-testid="dossier-arm-scenario-alerts-btn"
              data-armed={isArmedFeedback ? "true" : "false"}
              onClick={() => onArmScenarioAlerts(alertLevels)}
              className={cn(
                "al-chip-btn al-print-hide min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                isArmedFeedback
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[#d4b054] bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] dark:border-[#6e5415] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:border-[var(--al-gold)]",
              )}
              title={
                alertLevels.bullTarget != null && alertLevels.bearTarget != null
                  ? `Arm price alerts at Bull target ${fmtPrice(alertLevels.bullTarget, prefix)} (above) & Bear stop ${fmtPrice(alertLevels.bearTarget, prefix)} (below)`
                  : alertLevels.bullTarget != null
                    ? `Arm price alert at Bull target ${fmtPrice(alertLevels.bullTarget, prefix)} (above)`
                    : `Arm price alert at Bear stop ${fmtPrice(alertLevels.bearTarget, prefix)} (below)`
              }
            >
              {isArmedFeedback ? (
                <>
                  <Check className="size-3 shrink-0" aria-hidden="true" />
                  <span>{armedAlertsCount === 1 ? "Alert Armed" : "Alerts Armed"}</span>
                </>
              ) : (
                <>
                  <BellRing className="size-3 shrink-0" aria-hidden="true" />
                  <span>Arm Scenario Alerts</span>
                </>
              )}
            </button>
          ) : null}
          <button
            type="button"
            data-testid="dossier-copy-scenarios-btn"
            data-copied={isScenariosCopied ? "true" : "false"}
            onClick={onCopyScenarios}
            className={cn(
              "al-chip-btn al-print-hide min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
              isScenariosCopied
                ? "border-emerald-300 dark:border-emerald-800"
                : "border-[#d4b054] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:border-[#6e5415] dark:hover:border-[var(--al-gold)]",
            )}
            style={
              isScenariosCopied
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }
                : undefined
            }
            title={`Copy ${ticker} Bull / Base / Bear Scenario Matrix as Markdown`}
          >
            {isScenariosCopied ? (
              <>
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Scenarios</span>
              </>
            )}
          </button>
        </div>
      </div>
      {/* Mobile Stacked Scenario Cards (< sm) */}
      <div
        data-testid="scenario-matrix-mobile-cards"
        className="divide-y sm:hidden print:hidden"
        style={{ borderColor: "var(--al-outline)" }}
      >
        {scenarios.map((sc) => {
          const caseVariant: PillVariant =
            sc.case === "Bull" ? "green" : sc.case === "Bear" ? "red" : "gray";
          return (
            <div
              key={sc.case}
              data-testid={`scenario-card-${sc.case.toLowerCase()}`}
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
                    Case
                  </div>
                  <div className="mt-0.5">
                    <Pill variant={caseVariant}>{sc.case}</Pill>
                  </div>
                </div>
                <div>
                  <div
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Prob
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-foreground">
                    {sc.probability_pct}%
                  </div>
                </div>
                <div>
                  <div
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Target
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-foreground">
                    {fmtPrice(sc.target_price, prefix)}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Return
                  </div>
                  <div
                    className="mt-1 font-mono text-xs font-semibold tabular-nums"
                    style={deltaToneStyle(sc.expected_return_pct)}
                  >
                    {fmtSignedPct(sc.expected_return_pct)}
                  </div>
                </div>
              </div>
              <div className="space-y-1.5 text-xs leading-5">
                <div className="break-words [overflow-wrap:anywhere]">
                  <span className="font-semibold text-foreground">Trigger: </span>
                  <span className="text-foreground">
                    {cleanDossierProse(stripInlineMarkupAndSourceTags(sc.trigger))}
                  </span>
                </div>
                <div
                  className="break-words [overflow-wrap:anywhere]"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <span className="font-semibold">Invalidation: </span>
                  <span>
                    {cleanDossierProse(stripInlineMarkupAndSourceTags(sc.invalidation))}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Scenario Table (>= sm) */}
      <div
        data-testid="scenario-matrix-desktop-table"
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
              <th className="px-4 py-2.5 font-semibold">Case</th>
              <th className="px-3 py-2.5 font-semibold">Prob.</th>
              <th className="px-3 py-2.5 font-semibold">Target</th>
              <th className="px-3 py-2.5 font-semibold">Expected Return</th>
              <th className="px-3 py-2.5 font-semibold">Trigger</th>
              <th className="px-4 py-2.5 font-semibold">Invalidation</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
            {scenarios.map((sc) => {
              const caseVariant: PillVariant =
                sc.case === "Bull" ? "green" : sc.case === "Bear" ? "red" : "gray";
              return (
                <tr key={sc.case} className="align-top">
                  <td className="px-4 py-3">
                    <Pill variant={caseVariant}>{sc.case}</Pill>
                  </td>
                  <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                    {sc.probability_pct}%
                  </td>
                  <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                    {fmtPrice(sc.target_price, prefix)}
                  </td>
                  <td
                    className="px-3 py-3 font-mono font-semibold tabular-nums"
                    style={deltaToneStyle(sc.expected_return_pct)}
                  >
                    {fmtSignedPct(sc.expected_return_pct)}
                  </td>
                  <td className="max-w-[260px] px-3 py-3 leading-5 text-foreground">
                    {cleanDossierProse(stripInlineMarkupAndSourceTags(sc.trigger))}
                  </td>
                  <td
                    className="max-w-[240px] px-4 py-3 leading-5"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {cleanDossierProse(stripInlineMarkupAndSourceTags(sc.invalidation))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EvidenceMathBlock({
  dimensions,
  scorePct,
}: {
  dimensions: DossierEvidenceMathDimension[];
  scorePct: number;
}) {
  const totalEarned = dimensions.reduce((sum, d) => sum + d.earned, 0);
  const totalMax = dimensions.reduce((sum, d) => sum + d.max, 0) || 10;

  const formulaTerms = dimensions.map((d) => {
    const shortName = SHORT_DIMENSION_LABELS[d.key] ?? d.label;
    return `${shortName} ${d.earned.toFixed(2)}/${d.max.toFixed(1)}`;
  });

  return (
    <div
      className="al-print-block space-y-4 rounded-2xl border p-4 md:p-5"
      style={{
        borderColor: "var(--al-outline)",
        background: "var(--al-surface-elevated)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="al-eyebrow">Deterministic Formula · 7 Dimensions</div>
          <h3 className="mt-0.5 text-base font-bold">Evidence Score Math</h3>
        </div>
        <div
          className="rounded-xl border px-3 py-1.5 font-mono text-xs font-bold tabular-nums"
          style={{
            borderColor: "var(--al-outline)",
            background: "var(--al-surface-card)",
          }}
        >
          {totalEarned.toFixed(2)} / {totalMax.toFixed(1)} → {scorePct}%
        </div>
      </div>

      <div
        className="rounded-xl border px-3.5 py-2.5 font-mono text-[11px] leading-5 tabular-nums"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-gray-bg)",
          color: "var(--al-on-surface-muted)",
        }}
        data-testid="evidence-math-formula"
      >
        {formulaTerms.join(" + ")} ={" "}
        <span className="font-bold text-foreground">
          {totalEarned.toFixed(2)}/{totalMax.toFixed(1)} → {scorePct}%
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {dimensions.map((dim) => {
          const pct = dim.max > 0 ? Math.min(100, Math.round((dim.earned / dim.max) * 100)) : 0;
          return (
            <div
              key={dim.key}
              className="rounded-xl border p-3"
              style={{ borderColor: "var(--al-outline)" }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-foreground">{dim.label}</span>
                <span className="font-mono font-semibold tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
                  {dim.earned.toFixed(2)} / {dim.max.toFixed(1)}
                </span>
              </div>
              <div
                className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                style={{ background: "var(--al-bar-track)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    background:
                      pct >= 80
                        ? "var(--al-gold)"
                        : "var(--al-on-surface-muted)",
                  }}
                />
              </div>
              {dim.note ? (
                <p
                  className="mt-1.5 text-[11px] leading-4"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {dim.note}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type AuditClaimFilterMode = "all" | "verified" | "warning";

/**
 * Pure, non-mutating filter over Stage-2 audited telemetry claims.
 * `"verified"` matches case-insensitive `VERIFIED`; `"warning"` matches any
 * non-verified claim status (`WARNING`, `UNVERIFIED`, `MISMATCH`, etc.).
 */
export function filterAuditClaims(
  claims: readonly DossierAuditClaim[],
  filter: AuditClaimFilterMode = "all",
): DossierAuditClaim[] {
  if (!Array.isArray(claims) || claims.length === 0) return [];
  if (filter === "verified") {
    return claims.filter(
      (claim) => String(claim.status ?? "").trim().toUpperCase() === "VERIFIED",
    );
  }
  if (filter === "warning") {
    return claims.filter(
      (claim) => String(claim.status ?? "").trim().toUpperCase() !== "VERIFIED",
    );
  }
  return [...claims];
}

function escapeAuditClaimCell(raw: string | null | undefined): string {
  if (raw == null) return "—";
  const cleaned = cleanDossierProse(String(raw))
    .replace(/\r?\n+/g, " ")
    .replace(/\s{2,}/g, " ")
    .replaceAll("|", "\\|")
    .trim();
  return cleaned || "—";
}

/**
 * Formats audited telemetry claims into an institutional Markdown receipt table
 * with pipe- and newline-escaping for clean pasting into Notion, Slack, or memos.
 * Returns `""` when `claims` is empty.
 */
export function buildAuditClaimsMarkdown(
  ticker: string,
  claims: readonly DossierAuditClaim[],
  filterLabel?: string,
): string {
  if (!Array.isArray(claims) || claims.length === 0) return "";
  const symbol = normalizeTicker(ticker) || "TICKER";
  const lines: string[] = [`# ${symbol} — Audit Claim Verification Receipt`];
  const cleanSubtitle =
    typeof filterLabel === "string"
      ? filterLabel.replace(/\r?\n+/g, " ").trim()
      : "";
  if (cleanSubtitle) {
    lines.push(`_Filter: ${cleanSubtitle}_`);
  }
  lines.push(
    "",
    "| Claim | Claimed | Observed | Delta | Rule | Status |",
    "| --- | --- | --- | --- | --- | --- |",
  );
  for (const claim of claims) {
    lines.push(
      `| ${escapeAuditClaimCell(claim.claim)} | ${escapeAuditClaimCell(claim.claimed_value)} | ${escapeAuditClaimCell(claim.observed_value)} | ${escapeAuditClaimCell(claim.delta)} | ${escapeAuditClaimCell(claim.tolerance_rule)} | ${escapeAuditClaimCell(claim.status)} |`,
    );
  }
  return lines.join("\n");
}

function cleanSingleLineClaimField(
  raw: string | null | undefined,
  fallback = "—",
): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = cleanDossierProse(raw)
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

/**
 * Builds a crisp single-line Evidence Chat challenge prompt naming the
 * normalized ticker, audited claim, claimed value, observed value, and source.
 */
export function buildClaimChallengePrompt(
  ticker: string,
  claim: Pick<
    DossierAuditClaim,
    "claim" | "claimed_value" | "observed_value" | "source"
  >,
): string {
  const symbol = normalizeTicker(ticker) || "TICKER";
  const claimLabel = cleanSingleLineClaimField(claim.claim, "audited claim");
  const claimedVal = cleanSingleLineClaimField(claim.claimed_value);
  const observedVal = cleanSingleLineClaimField(claim.observed_value);
  const sourceLabel = cleanSingleLineClaimField(claim.source, "stage-1 telemetry");

  return `Verify and challenge this ${symbol} audited dossier claim: ${claimLabel} — claimed ${claimedVal} vs observed ${observedVal} (source: ${sourceLabel}). Explain any discrepancy and verify against primary filings or latest market telemetry.`;
}

/**
 * Builds a single-line Evidence Chat audit prompt for a set of dossier claims.
 * Focuses exclusively on non-VERIFIED warning claims when any exist (delegating
 * to `buildClaimChallengePrompt` for a single warning), or cross-checks verified
 * claims when all claims pass. Returns `""` when `claims` is empty.
 */
export function buildAuditClaimsAskPrompt(
  ticker: string,
  claims: readonly DossierAuditClaim[],
): string {
  if (!Array.isArray(claims) || claims.length === 0) return "";

  const symbol = normalizeTicker(ticker) || "TICKER";
  const warningClaims = filterAuditClaims(claims, "warning");
  const targetClaims = warningClaims.length > 0 ? warningClaims : [...claims];

  if (warningClaims.length === 1) {
    return buildClaimChallengePrompt(symbol, warningClaims[0]);
  }

  const maxInline = 5;
  const shown = targetClaims.slice(0, maxInline);
  const remaining = targetClaims.length - shown.length;

  const formattedItems = shown.map((item) => {
    const claimLabel = cleanSingleLineClaimField(item.claim, "audited claim");
    const claimedVal = cleanSingleLineClaimField(item.claimed_value);
    const observedVal = cleanSingleLineClaimField(item.observed_value);
    const sourceLabel = cleanSingleLineClaimField(
      item.source,
      "stage-1 telemetry",
    );
    return `${claimLabel} (claimed ${claimedVal} vs observed ${observedVal}; source: ${sourceLabel})`;
  });

  const overflowSuffix = remaining > 0 ? `; plus ${remaining} more` : "";

  if (warningClaims.length > 0) {
    return `Audit and reconcile ${warningClaims.length} flagged dossier claims for ${symbol}: ${formattedItems.join("; ")}${overflowSuffix}. Explain each discrepancy and verify against primary filings or latest market telemetry.`;
  }

  if (targetClaims.length === 1) {
    return `Cross-check this verified ${symbol} dossier claim: ${formattedItems[0]}. Confirm alignment with primary filings and flag any stale telemetry or edge-case caveats.`;
  }

  return `Cross-check ${targetClaims.length} verified dossier claims for ${symbol}: ${formattedItems.join("; ")}${overflowSuffix}. Confirm alignment with primary filings and flag any stale telemetry or edge-case caveats.`;
}

function ClaimVerificationTable({
  ticker,
  claims,
}: {
  ticker: string;
  claims: DossierAuditClaim[];
}) {
  const symbol = normalizeTicker(ticker) || ticker;
  const [claimFilterState, setClaimFilterState] = useState<{
    scope: string;
    mode: AuditClaimFilterMode;
  }>({ scope: symbol, mode: "all" });
  const [copiedScope, setCopiedScope] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const claimFilter: AuditClaimFilterMode =
    claimFilterState.scope === symbol ? claimFilterState.mode : "all";

  const verifiedCount = useMemo(
    () => filterAuditClaims(claims, "verified").length,
    [claims],
  );
  const warningCount = claims.length - verifiedCount;
  const hasMixedClaimStatuses = verifiedCount > 0 && warningCount > 0;
  const effectiveFilter: AuditClaimFilterMode = hasMixedClaimStatuses
    ? claimFilter
    : "all";

  const visibleClaims = useMemo(
    () => filterAuditClaims(claims, effectiveFilter),
    [claims, effectiveFilter],
  );

  const copyScopeKey = `${symbol}:${effectiveFilter}`;
  const copiedClaims = copiedScope === copyScopeKey;

  const filterLabel =
    effectiveFilter === "verified"
      ? `Verified (${visibleClaims.length} of ${claims.length})`
      : effectiveFilter === "warning"
        ? `Warnings (${visibleClaims.length} of ${claims.length})`
        : `All (${claims.length})`;

  const handleSelectFilter = useCallback(
    (nextMode: AuditClaimFilterMode) => {
      if (nextMode === effectiveFilter) return;
      playDeskSound("tick");
      setClaimFilterState({ scope: symbol, mode: nextMode });
    },
    [effectiveFilter, symbol],
  );

  const askClaimsPrompt = useMemo(() => {
    if (claims.length === 0) return "";
    if (warningCount > 0) {
      return buildAuditClaimsAskPrompt(symbol, claims);
    }
    return buildAuditClaimsAskPrompt(symbol, visibleClaims);
  }, [claims, symbol, visibleClaims, warningCount]);

  const askClaimsLabel =
    warningCount > 0
      ? `Ask Chat (${warningCount} ${warningCount === 1 ? "Warning" : "Warnings"})`
      : "Ask Chat on Claims";

  const handleAskClaimsChat = useCallback(() => {
    if (!askClaimsPrompt) return;
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: symbol,
      prompt: askClaimsPrompt,
    };
    openEvidenceChat(detail);
    playDeskSound("tick");
  }, [askClaimsPrompt, symbol]);

  const handleCopyClaims = useCallback(async () => {
    if (visibleClaims.length === 0) return;
    const markdown = buildAuditClaimsMarkdown(ticker, visibleClaims, filterLabel);
    if (!markdown) return;

    let copiedOk = false;
    try {
      copiedOk = await copyTextToClipboard(markdown);
    } catch {
      copiedOk = false;
    }

    if (!copiedOk) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!mountedRef.current) return;
    playDeskSound("tick");
    setCopiedScope(copyScopeKey);
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedScope((current) =>
          current === copyScopeKey ? null : current,
        );
      }
      copyTimerRef.current = null;
    }, 2000);
  }, [copyScopeKey, filterLabel, ticker, visibleClaims]);

  const filterOptions: ReadonlyArray<{
    id: AuditClaimFilterMode;
    label: string;
    testId: string;
  }> = [
    {
      id: "all",
      label: `All (${claims.length})`,
      testId: "dossier-claims-filter-all",
    },
    {
      id: "verified",
      label: `Verified (${verifiedCount})`,
      testId: "dossier-claims-filter-verified",
    },
    {
      id: "warning",
      label: `Warnings (${warningCount})`,
      testId: "dossier-claims-filter-warning",
    },
  ];

  return (
    <div
      className="al-print-block overflow-hidden rounded-2xl border"
      style={{
        borderColor: "var(--al-outline)",
        background: "var(--al-surface-elevated)",
      }}
    >
      <div
        className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
        style={{ borderColor: "var(--al-outline)" }}
      >
        <div className="min-w-0">
          <div className="al-eyebrow">Show the Receipts · Cross-Checked Telemetry</div>
          <h3 className="mt-0.5 text-base font-bold">Claim-by-Claim Verification Table</h3>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums"
            style={{
              borderColor: "var(--al-outline)",
              background: "var(--al-gray-bg)",
              color: "var(--al-on-surface-muted)",
            }}
          >
            <CheckCircle2 className="size-3.5" aria-hidden />
            {verifiedCount}/{claims.length} verified
          </span>
          <button
            type="button"
            data-testid="dossier-ask-claims-btn"
            data-warning-count={warningCount}
            disabled={!askClaimsPrompt}
            onClick={handleAskClaimsChat}
            className={cn(
              "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              !askClaimsPrompt
                ? "cursor-not-allowed border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] opacity-50"
                : warningCount > 0
                  ? "cursor-pointer border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:opacity-90 dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "cursor-pointer border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]",
            )}
            title={
              askClaimsPrompt ||
              `No audited claims available to inspect in Evidence Chat for ${symbol}`
            }
          >
            <MessageSquareText
              className="size-3 shrink-0"
              style={
                warningCount > 0 && askClaimsPrompt
                  ? undefined
                  : { color: "var(--al-gold)" }
              }
              aria-hidden="true"
            />
            <span>{askClaimsLabel}</span>
          </button>
          <button
            type="button"
            data-testid="dossier-copy-claims-btn"
            data-copied={copiedClaims ? "true" : "false"}
            disabled={visibleClaims.length === 0}
            onClick={() => void handleCopyClaims()}
            className={cn(
              "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              visibleClaims.length === 0
                ? "cursor-not-allowed border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] opacity-50"
                : copiedClaims
                  ? "cursor-pointer border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-200"
                  : "cursor-pointer border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]",
            )}
            title={
              visibleClaims.length === 0
                ? "No audited claims available to copy"
                : `Copy ${visibleClaims.length} audited ${visibleClaims.length === 1 ? "claim" : "claims"} for ${symbol} as Markdown`
            }
          >
            {copiedClaims ? (
              <>
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Claims (.md)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {hasMixedClaimStatuses ? (
        <div
          data-testid="dossier-claims-filter-group"
          role="group"
          aria-label="Filter audited claims"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 border-b px-4 py-2.5"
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
                  "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isActive
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b text-[11px] uppercase tracking-wider"
              style={{
                borderColor: "var(--al-outline)",
                color: "var(--al-on-surface-muted)",
              }}
            >
              <th className="px-4 py-2.5 font-semibold">Claim</th>
              <th className="px-3 py-2.5 font-semibold">Claimed</th>
              <th className="px-3 py-2.5 font-semibold">Observed Source</th>
              <th className="px-3 py-2.5 font-semibold">Delta</th>
              <th className="px-3 py-2.5 font-semibold">Rule</th>
              <th className="px-3 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5 text-right font-semibold print:hidden">Verify</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
            {visibleClaims.map((row, idx) => {
              const isWarning =
                String(row.status ?? "").trim().toUpperCase() !== "VERIFIED";
              const challengePrompt = `Verify or challenge this audited claim for ${symbol}: ${row.claim} (claimed ${row.claimed_value} vs observed ${row.observed_value}).`;
              return (
                <tr
                  key={`${row.claim}-${row.status}-${idx}`}
                  data-testid="dossier-audit-claim-row"
                  data-claim-status={row.status}
                  className="align-middle"
                >
                  <td className="px-4 py-2.5 font-medium text-foreground">
                    <div>{row.claim}</div>
                    <div
                      className="mt-0.5 text-[11px]"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {row.source}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums">{row.claimed_value}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums">{row.observed_value}</td>
                  <td
                    className="px-3 py-2.5 font-mono tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {row.delta}
                  </td>
                  <td
                    className="px-3 py-2.5 text-[11px]"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {row.tolerance_rule}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                        isWarning
                          ? "border-amber-300 dark:border-amber-800"
                          : "border-[var(--al-outline)]",
                      )}
                      style={
                        isWarning
                          ? {
                              background: "var(--al-amber-bg)",
                              color: "var(--al-amber-fg)",
                            }
                          : {
                              background: "var(--al-gray-bg)",
                              color: "var(--al-on-surface-muted)",
                            }
                      }
                    >
                      {isWarning ? (
                        <AlertCircle className="size-3" aria-hidden />
                      ) : (
                        <CheckCircle2 className="size-3" aria-hidden />
                      )}
                      {row.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right print:hidden">
                    <button
                      type="button"
                      onClick={() => openEvidenceChat({ ticker })}
                      data-challenge-prompt={challengePrompt}
                      className="al-print-hide inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden"
                      style={{
                        borderColor: "var(--al-outline)",
                        color: "var(--al-on-surface-muted)",
                      }}
                      title={challengePrompt}
                    >
                      <MessageSquare className="size-3" aria-hidden />
                      Challenge
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OutcomeReceiptCard({
  ticker,
  receipt,
  prefix,
}: {
  ticker: string;
  receipt: DossierOutcomeReceipt | null;
  prefix: string;
}) {
  if (!receipt) {
    return (
      <div
        className="al-print-block rounded-2xl border p-4 text-xs leading-5"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
          color: "var(--al-on-surface-muted)",
        }}
      >
        <div className="al-eyebrow">5-Day Outcome Proof Receipt</div>
        <p className="mt-1">
          No 5-trading-day prediction outcome has matured for <strong className="text-foreground">{ticker}</strong> yet.
          MarketPulse records verified T+5d close receipts only after the real trading window elapses.
        </p>
      </div>
    );
  }

  return (
    <div
      className="al-print-block space-y-3 rounded-2xl border p-4 md:p-5"
      style={{
        borderColor: "var(--al-outline)",
        background: "var(--al-surface-elevated)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="al-eyebrow">Accountability Ledger · {receipt.horizon_days}-Day Outcome Proof Receipt</div>
          <h3 className="mt-0.5 text-base font-bold">Realized Out-of-Sample Receipt</h3>
        </div>
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
          style={{
            borderColor: "var(--al-outline)",
            background: "var(--al-gray-bg)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          <ShieldCheck className="size-3.5" aria-hidden />
          Zero-Lookahead Verified · Cutoff {formatDateShort(receipt.zero_lookahead_cutoff || receipt.published_at)}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border p-3" style={{ borderColor: "var(--al-outline)" }}>
          <div className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
            Published T0
          </div>
          <div className="mt-1 font-mono text-xs font-semibold tabular-nums">
            {formatDateShort(receipt.published_at)}
          </div>
        </div>
        <div className="rounded-xl border p-3" style={{ borderColor: "var(--al-outline)" }}>
          <div className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
            Entry → T+{receipt.horizon_days}d Close
          </div>
          <div className="mt-1 font-mono text-xs font-semibold tabular-nums">
            {fmtPrice(receipt.entry_price, prefix)} → {fmtPrice(receipt.exit_price, prefix)}
          </div>
        </div>
        <div className="rounded-xl border p-3" style={{ borderColor: "var(--al-outline)" }}>
          <div className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
            Raw Move
          </div>
          <div
            className="mt-1 font-mono text-sm font-bold tabular-nums"
            style={deltaToneStyle(receipt.actual_change_pct)}
          >
            {fmtSignedPct(receipt.actual_change_pct)}
          </div>
        </div>
        <div className="rounded-xl border p-3" style={{ borderColor: "var(--al-outline)" }}>
          <div className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
            Benchmark ({receipt.benchmark_ticker})
          </div>
          <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
            {fmtSignedPct(receipt.benchmark_change_pct)}
          </div>
        </div>
        <div className="rounded-xl border p-3" style={{ borderColor: "var(--al-outline)" }}>
          <div className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
            Excess Alpha
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span
              className="font-mono text-sm font-bold tabular-nums"
              style={deltaToneStyle(receipt.excess_return_pct)}
            >
              {fmtSignedPct(receipt.excess_return_pct)}
            </span>
            {receipt.correct != null ? (
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                  receipt.correct
                    ? "border-emerald-300 dark:border-emerald-800"
                    : "border-rose-300 dark:border-rose-800",
                )}
                style={{
                  background: receipt.correct
                    ? "var(--al-green-bg)"
                    : "var(--al-red-bg)",
                  color: receipt.correct
                    ? "var(--al-green-fg)"
                    : "var(--al-red-fg)",
                }}
              >
                {receipt.correct ? "Hit" : "Miss"}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function RawDataLockerView({
  locker,
  prefix,
}: {
  locker: DossierRawDataLocker;
  prefix: string;
}) {
  const [activeLockerTab, setActiveLockerTab] = useState<LockerTab>("prices");

  const prices = Array.isArray(locker.prices) ? locker.prices : [];
  const technicals = Array.isArray(locker.technicals) ? locker.technicals : [];
  const filings = Array.isArray(locker.filings) ? locker.filings : [];
  const newsMacro = Array.isArray(locker.news_macro) ? locker.news_macro : [];

  return (
    <div
      className="al-print-block space-y-4 rounded-2xl border p-4 md:p-5"
      style={{
        borderColor: "var(--al-outline)",
        background: "var(--al-surface-elevated)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow flex items-center gap-1.5">
            <Database className="size-3.5" aria-hidden /> Raw Data Locker
          </div>
          <h3 className="mt-0.5 text-base font-bold">Exact Stage-1 Telemetry &amp; Source Snapshots</h3>
        </div>
        <div className="al-print-hide flex flex-wrap gap-1.5 print:hidden" role="tablist" aria-label="Raw Data Locker categories">
          {LOCKER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeLockerTab === tab.id}
              data-active={activeLockerTab === tab.id}
              onClick={() => setActiveLockerTab(tab.id)}
              className="al-chip-btn"
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeLockerTab === "prices" ? (
        prices.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {prices.map((row, idx) => (
              <div
                key={idx}
                className="rounded-xl border p-3.5 text-xs"
                style={{ borderColor: "var(--al-outline)" }}
              >
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  {Object.entries(row).map(([k, v]) => (
                    <div key={k}>
                      <div className="text-[10px] uppercase" style={{ color: "var(--al-on-surface-muted)" }}>
                        {humanizeFieldKey(k)}
                      </div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums">
                        {formatLockerValue(k, v, prefix)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            No raw price snapshot rows were stored on Stage-1 cards.
          </p>
        )
      ) : null}

      {activeLockerTab === "technicals" ? (
        technicals.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {technicals.map((row, idx) => (
              <div
                key={idx}
                className="rounded-xl border p-3.5 text-xs"
                style={{ borderColor: "var(--al-outline)" }}
              >
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  {Object.entries(row).map(([k, v]) => (
                    <div key={k}>
                      <div className="text-[10px] uppercase" style={{ color: "var(--al-on-surface-muted)" }}>
                        {humanizeFieldKey(k)}
                      </div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums">
                        {formatLockerValue(k, v, prefix)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            No technical indicator snapshots were stored on Stage-1 cards.
          </p>
        )
      ) : null}

      {activeLockerTab === "filings" ? (
        filings.length > 0 ? (
          <div className="space-y-2.5">
            {filings.map((item, idx) => {
              const title = String(item.title || `Filing ${idx + 1}`);
              const sectionPath = item.section_path ? String(item.section_path) : null;
              const pageNum = typeof item.page_number === "number" ? item.page_number : null;
              const quote = String(item.quote || item.summary || "");
              const url = typeof item.url === "string" ? item.url : "";
              return (
                <div
                  key={`${title}-${idx}`}
                  className="rounded-xl border p-3.5 text-xs"
                  style={{ borderColor: "var(--al-outline)" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-foreground">{title}</div>
                    {url && /^https?:\/\//i.test(url) ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium hover:underline"
                        style={{ color: "var(--al-gold)" }}
                      >
                        Open filing <ExternalLink className="size-3" aria-hidden />
                      </a>
                    ) : null}
                  </div>
                  {sectionPath || pageNum != null ? (
                    <div
                      className="mt-1 font-mono text-[11px]"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {[sectionPath, pageNum != null ? `Page ${pageNum}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  ) : null}
                  {quote ? (
                    <blockquote
                      className="mt-2 border-l-2 pl-3 italic leading-5"
                      style={{
                        borderColor: "var(--al-gold)",
                        color: "var(--al-on-surface)",
                      }}
                    >
                      &ldquo;{quote}&rdquo;
                    </blockquote>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            No regulatory filing MD&amp;A quotes were indexed for this ticker yet.
          </p>
        )
      ) : null}

      {activeLockerTab === "news_macro" ? (
        newsMacro.length > 0 ? (
          <ul className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
            {newsMacro.map((item, idx) => {
              const title = String(item.title || item.domain || `Source ${idx + 1}`);
              const domain = String(item.domain || "");
              const quote = String(item.quote || item.summary || "");
              const url = typeof item.url === "string" ? item.url : "";
              return (
                <li key={`${title}-${idx}`} className="py-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-foreground">{title}</div>
                    {url && /^https?:\/\//i.test(url) ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 hover:underline"
                        style={{ color: "var(--al-gold)" }}
                      >
                        Source <ExternalLink className="size-3" aria-hidden />
                      </a>
                    ) : null}
                  </div>
                  {domain ? (
                    <div className="mt-0.5 text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
                      {domain}
                    </div>
                  ) : null}
                  {quote ? (
                    <p className="mt-1 leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                      {quote}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            No news or macro snapshots recorded in Stage-1 evidence.
          </p>
        )
      ) : null}
    </div>
  );
}

export type DossierErrorCategory =
  | "engine_offline"
  | "rate_limit"
  | "timeout"
  | "auth"
  | "generic";

export interface ClassifiedDossierError {
  category: DossierErrorCategory;
  hint: string;
}

const DOSSIER_ERROR_HINTS: Record<DossierErrorCategory, string> = {
  engine_offline: "Engine offline — start Ollama or switch provider.",
  rate_limit: "Rate limit hit — retry in a moment.",
  timeout: "Model timeout — retry or switch to faster model.",
  auth: "API key or provider auth issue — check Settings.",
  generic: "Dossier generation failed — check engine and retry.",
};

function extractDossierErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message.trim();
  }
  if (typeof error === "string") {
    return error.trim();
  }
  if (error && typeof error === "object") {
    const record = error as {
      message?: unknown;
      detail?: unknown;
      error?: unknown;
    };
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message.trim();
    }
    if (typeof record.detail === "string" && record.detail.trim()) {
      return record.detail.trim();
    }
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error.trim();
    }
  }
  return "";
}

/**
 * Pure error classifier mapping Stage-2 dossier generation failures into one
 * of 5 recovery categories with a crisp 1-line actionable hint.
 */
export function classifyDossierError(error: unknown): ClassifiedDossierError {
  const raw = extractDossierErrorMessage(error);
  if (!raw) {
    return {
      category: "generic",
      hint: DOSSIER_ERROR_HINTS.generic,
    };
  }
  const msg = raw.toLowerCase();

  if (
    /cannot connect to local engine|engine[\s_-]?offline|provider[\s_-]?offline|ollama.*(?:offline|down|unreachable|not running)|(?:offline|unreachable).*ollama|connection refused|econnrefused|winerror 10061|connecterror|connection error|cannot reach|11434|failed to fetch/.test(
      msg,
    )
  ) {
    return {
      category: "engine_offline",
      hint: DOSSIER_ERROR_HINTS.engine_offline,
    };
  }

  if (
    /\b429\b|rate[\s_-]?limit|too many requests|quota|credit|overloaded/.test(
      msg,
    )
  ) {
    return {
      category: "rate_limit",
      hint: DOSSIER_ERROR_HINTS.rate_limit,
    };
  }

  if (
    /\b401\b|\b403\b|unauthorized|unauthenticated|forbidden|api[\s_-]?key|invalid[\s_-]?key|authentication|\bauth\b|disable_deepseek/.test(
      msg,
    )
  ) {
    return {
      category: "auth",
      hint: DOSSIER_ERROR_HINTS.auth,
    };
  }

  if (/timed?[\s_-]?out|timeout|deadline|\b504\b|\b408\b/.test(msg)) {
    return {
      category: "timeout",
      hint: DOSSIER_ERROR_HINTS.timeout,
    };
  }

  if (/\bollama\b|name resolution|\boffline\b/.test(msg)) {
    return {
      category: "engine_offline",
      hint: DOSSIER_ERROR_HINTS.engine_offline,
    };
  }

  return {
    category: "generic",
    hint: DOSSIER_ERROR_HINTS.generic,
  };
}

function DossierGenerateErrorRecovery({
  error,
  isPending,
  onRetry,
  className,
}: {
  error: unknown;
  isPending: boolean;
  onRetry: () => void;
  className?: string;
}) {
  const classified = classifyDossierError(error);
  const rawMessage = extractDossierErrorMessage(error);
  const showRawMessage =
    rawMessage.length > 0 &&
    rawMessage.toLowerCase() !== classified.hint.toLowerCase();

  return (
    <div
      data-testid="dossier-generate-error-recovery"
      role="alert"
      className={cn(
        "al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <AlertCircle
          className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400"
          aria-hidden
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p
            data-testid="dossier-error-hint"
            data-error-category={classified.category}
            className="break-words font-semibold leading-5"
          >
            {classified.hint}
          </p>
          {showRawMessage ? (
            <p
              data-testid="dossier-error-raw"
              className="break-words text-[11px] leading-4 text-rose-700 dark:text-rose-300"
            >
              {rawMessage}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="dossier-retry-generate-btn"
          disabled={isPending}
          aria-busy={isPending}
          onClick={onRetry}
          className="al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2cc] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
        >
          <RefreshCw
            className={cn("size-3.5 shrink-0", isPending && "animate-spin")}
            aria-hidden
          />
          <span>{isPending ? "Retrying..." : "Retry Generate"}</span>
        </button>
        <Link
          href="/settings"
          data-testid="dossier-error-settings-link"
          className="al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] no-underline transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
        >
          Settings →
        </Link>
      </div>
    </div>
  );
}

export function FullResearchDossierPanel({
  ticker,
  hasStage1Cards,
}: FullResearchDossierPanelProps) {
  const symbol = normalizeTicker(ticker);
  const queryClient = useQueryClient();
  const pinnedTickers = usePinnedTickers();

  const [activeTab, setActiveTab] = useState<DossierTab>("report");
  const [activeSectionId, setActiveSectionId] = useState<string>("executive-summary");
  const [focusWidth, setFocusWidth] = useState(false);
  const [sectionSearchState, setSectionSearchState] = useState<{
    scope: string;
    value: string;
  }>({ scope: symbol, value: "" });
  const [collapsedSectionMap, setCollapsedSectionMap] = useState<
    Record<string, boolean>
  >({});
  const [copied, setCopied] = useState(false);
  const [execMemoCopied, setExecMemoCopied] = useState(false);
  const [copiedSummaryScopeKey, setCopiedSummaryScopeKey] = useState<string | null>(null);
  const [copiedSectionKey, setCopiedSectionKey] = useState<string | null>(null);
  const [copiedScenariosScopeKey, setCopiedScenariosScopeKey] = useState<string | null>(null);
  const [savedNoteScopeKey, setSavedNoteScopeKey] = useState<string | null>(null);
  const [armedScenarioState, setArmedScenarioState] = useState<{
    scopeKey: string;
    count: number;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [activeCiteLabel, setActiveCiteLabel] = useState<string | null>(null);
  const [generateErrorState, setGenerateErrorState] = useState<{
    scope: string;
    error: unknown;
  } | null>(null);

  const copiedTimerRef = useRef<number | null>(null);
  const execMemoTimerRef = useRef<number | null>(null);
  const summaryCopyTimerRef = useRef<number | null>(null);
  const sectionCopyTimerRef = useRef<number | null>(null);
  const scenariosCopyTimerRef = useRef<number | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);
  const armScenarioTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copiedTimerRef.current != null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
      if (execMemoTimerRef.current != null) {
        window.clearTimeout(execMemoTimerRef.current);
        execMemoTimerRef.current = null;
      }
      if (summaryCopyTimerRef.current != null) {
        window.clearTimeout(summaryCopyTimerRef.current);
        summaryCopyTimerRef.current = null;
      }
      if (sectionCopyTimerRef.current != null) {
        window.clearTimeout(sectionCopyTimerRef.current);
        sectionCopyTimerRef.current = null;
      }
      if (scenariosCopyTimerRef.current != null) {
        window.clearTimeout(scenariosCopyTimerRef.current);
        scenariosCopyTimerRef.current = null;
      }
      if (saveNoteTimerRef.current != null) {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
      if (armScenarioTimerRef.current != null) {
        window.clearTimeout(armScenarioTimerRef.current);
        armScenarioTimerRef.current = null;
      }
    };
  }, []);

  const dossierQuery = useQuery<TickerDossier | null>({
    queryKey: ["ticker-dossier", symbol],
    queryFn: async () => {
      if (typeof api.fetchTickerDossier !== "function") return null;
      return api.fetchTickerDossier(symbol);
    },
    enabled: Boolean(symbol) && hasStage1Cards,
    staleTime: 60_000,
    retry: false,
  });

  const generateMutation = useMutation<TickerDossier, unknown, string>({
    mutationFn: async (targetSymbol) => api.generateTickerDossier(targetSymbol),
    onSuccess: (created, targetSymbol) => {
      setGenerateErrorState((prev) =>
        prev?.scope === targetSymbol ? null : prev,
      );
      queryClient.setQueryData(["ticker-dossier", targetSymbol], created);
      setActiveTab("report");
      if (created.sections[0]?.id) {
        setActiveSectionId(created.sections[0].id);
      }
    },
    onError: (err, targetSymbol) => {
      setGenerateErrorState({ scope: targetSymbol, error: err });
    },
  });

  const { mutate: triggerGenerate, isPending: isGenerating } = generateMutation;
  const hasGenerateError =
    generateErrorState !== null && generateErrorState.scope === symbol;

  const handleRetryGenerate = useCallback(() => {
    if (isGenerating) return;
    playDeskSound("tick");
    triggerGenerate(symbol);
  }, [isGenerating, symbol, triggerGenerate]);

  const dossier = dossierQuery.data ?? null;
  const richSources = useMemo(
    () => (dossier ? buildDossierRichSources(dossier) : []),
    [dossier],
  );
  const prefix = useMemo(
    () => currencyPrefix(symbol, dossier?.raw_data_locker),
    [symbol, dossier?.raw_data_locker],
  );
  const spotPrice = useMemo(() => {
    const px = dossier?.raw_data_locker?.prices?.[0]?.price;
    return typeof px === "number" && Number.isFinite(px) ? px : null;
  }, [dossier?.raw_data_locker]);

  const totalWords = useMemo(
    () => (dossier ? dossier.sections.reduce((acc, s) => acc + (s.word_count || 0), 0) : 0),
    [dossier],
  );
  const readMinutes = useMemo(
    () => estimateDossierReadMinutes(totalWords),
    [totalWords],
  );
  const tocItems = useMemo(
    () => buildDossierSectionTocItems(dossier?.sections),
    [dossier?.sections],
  );
  const sectionKeys = useMemo(
    () =>
      dossier
        ? dossier.sections.map((section, idx) => section.id || String(idx))
        : [],
    [dossier],
  );
  const sectionQuery =
    sectionSearchState.scope === symbol ? sectionSearchState.value : "";
  const effectiveSectionQuery = sectionQuery.trim();
  const hasActiveSectionQuery = effectiveSectionQuery.length > 0;

  const indexedSections = useMemo(
    () =>
      dossier
        ? dossier.sections.map((section, originalIndex) => ({
            section,
            originalIndex,
          }))
        : [],
    [dossier],
  );

  const visibleSections = useMemo(() => {
    if (!dossier) return [];
    if (!hasActiveSectionQuery) return indexedSections;
    const matched = new Set(
      filterDossierSections(dossier.sections, effectiveSectionQuery),
    );
    return indexedSections.filter((entry) => matched.has(entry.section));
  }, [dossier, effectiveSectionQuery, hasActiveSectionQuery, indexedSections]);

  const handleClearSectionSearch = useCallback(() => {
    playDeskSound("tick");
    setSectionSearchState({ scope: symbol, value: "" });
  }, [symbol]);

  const allCollapsed = useMemo(
    () =>
      sectionKeys.length > 0 &&
      sectionKeys.every((key) => Boolean(collapsedSectionMap[`${symbol}:${key}`])),
    [sectionKeys, collapsedSectionMap, symbol],
  );
  const resolvedActiveSectionId = useMemo(() => {
    if (!tocItems.length) return "";
    if (tocItems.some((item) => item.id === activeSectionId)) {
      return activeSectionId;
    }
    return tocItems[0].id;
  }, [tocItems, activeSectionId]);

  const handleSelectTab = useCallback(
    (nextTab: DossierTab) => {
      if (nextTab === activeTab) return;
      playDeskSound("tick");
      setActiveTab(nextTab);
    },
    [activeTab],
  );

  const handleToggleFocusWidth = useCallback(() => {
    playDeskSound("tick");
    setFocusWidth((prev) => !prev);
  }, []);

  const handleToggleCollapseAll = useCallback(() => {
    if (sectionKeys.length === 0) return;
    playDeskSound("tick");
    setCollapsedSectionMap((prev) => {
      const currentlyAllCollapsed = sectionKeys.every((key) =>
        Boolean(prev[`${symbol}:${key}`]),
      );
      const next = { ...prev };
      if (currentlyAllCollapsed) {
        for (const key of sectionKeys) {
          delete next[`${symbol}:${key}`];
        }
      } else {
        for (const key of sectionKeys) {
          next[`${symbol}:${key}`] = true;
        }
      }
      return next;
    });
  }, [sectionKeys, symbol]);

  const handleToggleSection = useCallback(
    (sectionKey: string) => {
      playDeskSound("tick");
      const scopedKey = `${symbol}:${sectionKey}`;
      setCollapsedSectionMap((prev) => {
        const next = { ...prev };
        if (next[scopedKey]) {
          delete next[scopedKey];
        } else {
          next[scopedKey] = true;
        }
        return next;
      });
    },
    [symbol],
  );

  const handleCitationClick = useCallback(
    (citeLabel: string) => {
      const matched = resolveCitationEntry(citeLabel, richSources);
      setActiveSourceId(matched.sourceId);
      setActiveCiteLabel(citeLabel);
      setDrawerOpen(true);
    },
    [richSources],
  );

  const handleJumpSection = useCallback(
    (sectionId: string) => {
      playDeskSound("tick");
      setActiveSectionId(sectionId);
      setSectionSearchState((prev) =>
        prev.scope === symbol && prev.value === ""
          ? prev
          : { scope: symbol, value: "" },
      );
      setCollapsedSectionMap((prev) => {
        const scopedKey = `${symbol}:${sectionId}`;
        if (!prev[scopedKey]) return prev;
        const next = { ...prev };
        delete next[scopedKey];
        return next;
      });
      if (typeof document === "undefined") return;
      const el = document.getElementById(`dossier-section-${sectionId}`);
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [symbol],
  );

  const handleJumpToTradePlan = useCallback(() => {
    if (typeof document === "undefined") return;
    const target = document.getElementById("trade-discipline-planner");
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const handleOpenTradePlanLink = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (typeof document === "undefined") return;
      const target = document.getElementById("trade-discipline-planner");
      if (target && typeof target.scrollIntoView === "function") {
        event.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [],
  );

  const handleCopyMarkdown = useCallback(async () => {
    if (!dossier?.full_markdown) return;
    const ok = await copyTextToClipboard(dossier.full_markdown);
    if (ok) {
      setCopied(true);
      if (copiedTimerRef.current != null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedTimerRef.current = null;
      }, 2000);
    }
  }, [dossier]);

  const handleCopyExecMemo = useCallback(async () => {
    if (!dossier) return;
    const memo = buildDossierExecMemo(dossier, { prefix, spotPrice });
    const ok = await copyTextToClipboard(memo);
    if (ok) {
      setExecMemoCopied(true);
      if (execMemoTimerRef.current != null) {
        window.clearTimeout(execMemoTimerRef.current);
      }
      execMemoTimerRef.current = window.setTimeout(() => {
        setExecMemoCopied(false);
        execMemoTimerRef.current = null;
      }, 2000);
    }
  }, [dossier, prefix, spotPrice]);

  const handleCopySection = useCallback(
    async (section: DossierSection, index: number) => {
      if (!dossier) return;
      playDeskSound("tick");
      const sectionKey = section.id || String(index);
      const scopedKey = `${dossier.ticker}:${sectionKey}`;
      const markdown = buildDossierSectionMarkdown(dossier.ticker, section, index);
      if (!markdown) return;

      let copiedOk = false;
      try {
        copiedOk = await copyTextToClipboard(markdown);
      } catch {
        copiedOk = false;
      }

      if (!copiedOk) {
        copyWithFocusedTextareaFallback(markdown);
      }

      if (!mountedRef.current) return;
      setCopiedSectionKey(scopedKey);
      if (sectionCopyTimerRef.current != null) {
        window.clearTimeout(sectionCopyTimerRef.current);
      }
      sectionCopyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedSectionKey((current) =>
            current === scopedKey ? null : current,
          );
        }
        sectionCopyTimerRef.current = null;
      }, 2000);
    },
    [dossier],
  );

  const handleDownloadMarkdown = useCallback(() => {
    if (!dossier?.full_markdown) return;
    downloadMarkdownFile(dossier.full_markdown, dossierFilename(dossier.ticker));
  }, [dossier]);

  const handleSaveDossierNote = useCallback(() => {
    if (!dossier || !symbol) return;
    const summary = buildDossierNoteSummary(dossier, spotPrice, prefix);
    if (!summary) return;
    const saved = saveTickerNote(symbol, summary);
    if (!saved) return;
    playDeskSound("complete");
    if (!mountedRef.current) return;
    const targetScope = `${dossier.ticker}:${dossier.generated_at || dossier.id}`;
    setSavedNoteScopeKey(targetScope);
    if (saveNoteTimerRef.current != null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteScopeKey((current) =>
          current === targetScope ? null : current,
        );
      }
      saveNoteTimerRef.current = null;
    }, 1800);
  }, [dossier, symbol, spotPrice, prefix]);

  const handleArmScenarioAlerts = useCallback(
    (levels: { bullTarget: number | null; bearTarget: number | null }) => {
      if (!dossier || !symbol) return;
      let armedCount = 0;
      if (levels.bullTarget != null && levels.bullTarget > 0) {
        const created = upsertSingleLevelAlert({
          id: `${symbol}:target`,
          ticker: symbol,
          kind: "target",
          label: "Dossier Bull Target",
          price: levels.bullTarget,
          direction: "above",
          currencyPrefix: prefix,
          armedSpot: spotPrice,
        });
        if (created) armedCount += 1;
      }
      if (levels.bearTarget != null && levels.bearTarget > 0) {
        const created = upsertSingleLevelAlert({
          id: `${symbol}:stop`,
          ticker: symbol,
          kind: "stop",
          label: "Dossier Bear Stop",
          price: levels.bearTarget,
          direction: "below",
          currencyPrefix: prefix,
          armedSpot: spotPrice,
        });
        if (created) armedCount += 1;
      }
      if (armedCount === 0) return;

      playDeskSound("arm");
      if (!mountedRef.current) return;
      const targetScope = `${dossier.ticker}:${dossier.generated_at || dossier.id}`;
      setArmedScenarioState({ scopeKey: targetScope, count: armedCount });
      if (armScenarioTimerRef.current != null) {
        window.clearTimeout(armScenarioTimerRef.current);
      }
      armScenarioTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setArmedScenarioState((current) =>
            current?.scopeKey === targetScope ? null : current,
          );
        }
        armScenarioTimerRef.current = null;
      }, 2000);
    },
    [dossier, symbol, prefix, spotPrice],
  );

  const handleCopySummary = useCallback(async () => {
    if (!dossier) return;
    const markdown = buildDossierSummaryMarkdown(dossier);
    if (!markdown) return;
    let copiedOk = false;
    try {
      copiedOk = await copyTextToClipboard(markdown);
    } catch {
      return;
    }
    if (!copiedOk || !mountedRef.current) return;
    playDeskSound("tick");
    const targetScope = `${dossier.ticker}:${dossier.generated_at || dossier.id}`;
    setCopiedSummaryScopeKey(targetScope);
    if (summaryCopyTimerRef.current != null) {
      window.clearTimeout(summaryCopyTimerRef.current);
    }
    summaryCopyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedSummaryScopeKey((current) =>
          current === targetScope ? null : current,
        );
      }
      summaryCopyTimerRef.current = null;
    }, 2000);
  }, [dossier]);

  const handleCopyScenarios = useCallback(async () => {
    if (!dossier || !dossier.scenarios.length) return;
    const markdown = buildDossierScenarioMatrixMarkdown({
      ticker: dossier.ticker,
      scenarios: dossier.scenarios,
      prefix,
      spotPrice,
      generatedAt: dossier.generated_at,
    });
    if (!markdown) return;

    let copiedOk = false;
    try {
      copiedOk = await copyTextToClipboard(markdown);
    } catch {
      copiedOk = false;
    }

    if (!copiedOk) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!mountedRef.current) return;
    playDeskSound("complete");
    const targetScope = `${dossier.ticker}:${dossier.generated_at || dossier.id}`;
    setCopiedScenariosScopeKey(targetScope);
    if (scenariosCopyTimerRef.current != null) {
      window.clearTimeout(scenariosCopyTimerRef.current);
    }
    scenariosCopyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedScenariosScopeKey((current) =>
          current === targetScope ? null : current,
        );
      }
      scenariosCopyTimerRef.current = null;
    }, 2000);
  }, [dossier, prefix, spotPrice]);

  const handleTogglePin = useCallback(() => {
    if (!dossier?.ticker) return;
    togglePinnedTicker(dossier.ticker);
    playDeskSound("tick");
  }, [dossier]);

  const handlePrint = useCallback(() => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }, []);

  if (!symbol) return null;

  // Locked preview when Step 1 has not yet produced cards for this ticker
  if (!hasStage1Cards) {
    return (
      <section
        className="al-print-hide flex min-w-0 max-w-full flex-col gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 opacity-60 shadow-[var(--al-shadow-premium)] sm:flex-row sm:items-center sm:justify-between print:hidden"
        aria-label="Stage 2 Full Research Dossier"
      >
        <div className="space-y-1">
          <div className="al-eyebrow">Step 2 · In-Depth Research Dossier &amp; Audit Proof</div>
          <h2 className="text-lg font-bold">Full Research Dossier for {symbol}</h2>
          <p className="max-w-2xl text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
            Run Step 1 (<strong className="text-foreground">Run board on {symbol}</strong>) first to gather all 4 specialist desks, then synthesize a full 6-section institutional report with verifiable audit receipts.
          </p>
        </div>
        <Button type="button" variant="outline" disabled className="shrink-0 rounded-full px-4">
          <FileText data-icon="inline-start" className="size-4" aria-hidden />
          Awaiting Step 1 Cards
        </Button>
      </section>
    );
  }

  // Initial read-only fetch skeleton
  if (dossierQuery.isLoading) {
    return (
      <section className="min-w-0 max-w-full space-y-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]" aria-label="Loading research dossier">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-7 w-80" />
        <Skeleton className="h-16 w-full" />
      </section>
    );
  }

  // Pre-generation State: Stage 1 cards exist, Stage 2 not yet generated
  if (!dossier) {
    return (
      <section
        className="al-print-hide min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] md:p-6 print:hidden"
        aria-label="Step 2 Full Research Dossier generator"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="al-eyebrow flex items-center gap-1.5">
              <Sparkles className="size-3.5" style={{ color: "var(--al-gold)" }} aria-hidden />
              Step 2 · In-Depth Research Dossier &amp; Audit Proof
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">
              Synthesize Full Institutional Dossier for {symbol}
            </h2>
            <p
              className="max-w-2xl text-sm leading-6"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Synthesize all 4 specialist desks into a full 6-section equity research report with Bull/Base/Bear targets, claim-by-claim verification math, and raw filing receipts.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {[
                "6 Research Sections",
                "Bull / Base / Bear Targets",
                "7-Dim Evidence Math",
                "Claim Audit & Raw Locker",
              ].map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                  style={{
                    borderColor: "var(--al-outline)",
                    background: "var(--al-gray-bg)",
                    color: "var(--al-on-surface-muted)",
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
            <button
              type="button"
              onClick={() => triggerGenerate(symbol)}
              disabled={isGenerating}
              className="al-gold-gradient inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-65"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Synthesizing Dossier...
                </>
              ) : (
                <>
                  <FileText className="size-4" aria-hidden />
                  Generate Full Research Dossier
                </>
              )}
            </button>
            <span className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
              100% grounded in Stage-1 telemetry &amp; filings
            </span>
          </div>
        </div>

        {hasGenerateError ? (
          <DossierGenerateErrorRecovery
            error={generateErrorState.error}
            isPending={isGenerating}
            onRetry={handleRetryGenerate}
            className="mt-4"
          />
        ) : null}
      </section>
    );
  }

  // Generated Dossier Reader
  const verifiedClaimsCount = dossier.audit_claims.filter(
    (c) => c.status === "VERIFIED",
  ).length;
  const headlineEv = computeScenarioEv(dossier.scenarios, spotPrice);
  const dossierScopeKey = `${dossier.ticker}:${dossier.generated_at || dossier.id}`;
  const isPinned = pinnedTickers.includes(normalizePinnedTicker(dossier.ticker));
  const isSummaryCopied = copiedSummaryScopeKey === dossierScopeKey;
  const isScenariosCopied = copiedScenariosScopeKey === dossierScopeKey;
  const isNoteSaved = savedNoteScopeKey === dossierScopeKey;
  const armedScenarioCount =
    armedScenarioState?.scopeKey === dossierScopeKey
      ? armedScenarioState.count
      : null;

  return (
    <section
      className="al-print-flow min-w-0 max-w-full space-y-5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] md:p-6"
      aria-label={`${symbol} Full Research Dossier`}
    >
      {/* Print-Only Institutional Masthead */}
      <div
        data-testid="dossier-print-masthead"
        className="hidden print:flex items-baseline justify-between border-b-2 border-neutral-900 pb-2 mb-4"
      >
        <span className="font-heading text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-900">
          MARKETPULSE INSTITUTIONAL TEAR-SHEET · {dossier.ticker}
        </span>
        <span className="font-mono text-[10px] font-medium tabular-nums text-neutral-600">
          Audited Evidence {dossier.evidence_score_pct}% · Consensus {dossier.consensus_signal} · Generated {formatDateShort(dossier.generated_at)}
        </span>
      </div>

      {/* Top Header & Action Bar */}
      <div className="flex flex-col gap-4 border-b pb-4 lg:flex-row lg:items-start lg:justify-between" style={{ borderColor: "var(--al-outline)" }}>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="al-eyebrow">Step 2 · Persisted Research Dossier &amp; Audit Proof</span>
            <Pill variant={stanceVariant(dossier.consensus_signal)}>
              {dossier.consensus_signal}
            </Pill>
          </div>
          <h2 className="text-xl font-extrabold tracking-tight md:text-2xl">
            {dossier.ticker} Institutional Initiation Dossier
          </h2>
          <div
            className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <span>
              Mean Conviction:{" "}
              <strong className="font-mono text-foreground">
                {dossier.conviction.toFixed(1)}/5
              </strong>
            </span>
            <span>
              Audited Evidence:{" "}
              <strong className="font-mono text-foreground">
                {dossier.evidence_score_pct}%
              </strong>
            </span>
            <span>
              Length:{" "}
              <strong className="font-mono text-foreground">
                {totalWords.toLocaleString("en-US")} words
              </strong>
            </span>
            <span>Generated {fmtTimestamp(dossier.generated_at)}</span>
          </div>
        </div>

        <div className="al-print-hide flex flex-wrap items-center gap-2 print:hidden">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => triggerGenerate(symbol)}
            disabled={isGenerating}
            className="rounded-full print:hidden"
          >
            <RefreshCw
              className={cn("size-3.5", isGenerating && "animate-spin")}
              aria-hidden
            />
            {isGenerating ? "Regenerating..." : "Regenerate"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyMarkdown}
            className="rounded-full print:hidden"
          >
            {copied ? (
              <>
                <Check className="size-3.5" aria-hidden />
                Copied
              </>
            ) : (
              <>
                <Copy className="size-3.5" aria-hidden />
                Copy Dossier
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadMarkdown}
            className="rounded-full print:hidden"
          >
            <Download className="size-3.5" aria-hidden />
            Download .md
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="rounded-full print:hidden"
          >
            <Printer className="size-3.5" aria-hidden />
            Print / PDF
          </Button>
          <button
            type="button"
            data-testid="dossier-copy-summary-btn"
            data-copied={isSummaryCopied ? "true" : "false"}
            onClick={() => void handleCopySummary()}
            className={cn(
              "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              isSummaryCopied
                ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-200"
                : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
            )}
            title={`Copy structured ${dossier.ticker} Executive Summary as Markdown`}
          >
            {isSummaryCopied ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied Summary</span>
              </>
            ) : (
              <>
                <Copy
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Summary</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="dossier-copy-exec-memo"
            onClick={handleCopyExecMemo}
            className={cn(
              "al-chip-btn al-print-hide text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
              execMemoCopied
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[#d4b054] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:border-[#6e5415] dark:hover:border-[var(--al-gold)]",
            )}
            title={`Copy 60s structured Executive Memo for ${dossier.ticker}`}
          >
            {execMemoCopied ? (
              <span>✓ Memo copied</span>
            ) : (
              <>
                <Copy className="size-3.5" style={{ color: "var(--al-gold)" }} aria-hidden />
                <span>Copy Exec Memo</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="dossier-save-note-btn"
            data-saved={isNoteSaved ? "true" : "false"}
            onClick={handleSaveDossierNote}
            className={cn(
              "al-chip-btn al-print-hide text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
              isNoteSaved
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[#d4b054] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:border-[#6e5415] dark:hover:border-[var(--al-gold)]",
            )}
            title={`Save ${dossier.ticker} Stage-2 dossier takeaway to private ticker notebook`}
          >
            {isNoteSaved ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <NotebookPen
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Save to Note</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="dossier-pin-btn"
            aria-pressed={isPinned}
            data-pinned={isPinned ? "true" : "false"}
            onClick={handleTogglePin}
            className={cn(
              "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              isPinned
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]",
            )}
            title={
              isPinned
                ? `Unpin ${dossier.ticker} from pinned stock ideas`
                : `Pin ${dossier.ticker} to pinned stock ideas`
            }
          >
            {isPinned ? (
              <>
                <Star className="size-3.5 shrink-0 fill-current" aria-hidden="true" />
                <span>Pinned</span>
              </>
            ) : (
              <>
                <Star
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Pin</span>
              </>
            )}
          </button>
          <a
            href="#trade-discipline-planner"
            data-testid="dossier-open-trade-plan-btn"
            onClick={handleOpenTradePlanLink}
            className="al-chip-btn al-print-hide border-[#d4b054] text-xs text-[var(--al-on-surface)] no-underline hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-[#6e5415] dark:hover:border-[var(--al-gold)] print:hidden"
            title={`Jump to Sleep-Well Trade Plan & Position Sizer for ${dossier.ticker}`}
          >
            <span>
              Trade Plan{" "}
              <span style={{ color: "var(--al-gold)" }}>→</span>
            </span>
          </a>
        </div>
      </div>

      {hasGenerateError ? (
        <DossierGenerateErrorRecovery
          error={generateErrorState.error}
          isPending={isGenerating}
          onRetry={handleRetryGenerate}
        />
      ) : null}

      {/* Crisp Executive Bottom Line Strip + 4 Compact Headline KPI Pills */}
      <div
        className="al-print-block space-y-3 rounded-2xl border p-4"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
        }}
      >
        {dossier.executive_summary ? (
          <div
            data-testid="dossier-executive-summary-banner"
            className="rounded-r-xl border border-[var(--al-outline)] border-l-[3px] border-l-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2.5 text-xs leading-5 dark:bg-[#241d0c]"
          >
            <div className="al-eyebrow mb-0.5 text-[#7c5a00] dark:text-[#f5d57a]">
              Executive Bottom Line
            </div>
            <p
              data-testid="dossier-executive-bottom-line"
              className="break-words text-xs leading-5 text-foreground"
            >
              <InlineCitedText
                text={cleanDossierProse(dossier.executive_summary)}
                richSources={richSources}
                onCitationClick={handleCitationClick}
                allowBold
              />
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div
            className="rounded-xl border px-3.5 py-2.5"
            style={{ borderColor: "var(--al-outline)", background: "var(--al-surface)" }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--al-on-surface-muted)" }}>
              Consensus
            </div>
            <div className="mt-1">
              <Pill variant={stanceVariant(dossier.consensus_signal)}>
                {dossier.consensus_signal}
              </Pill>
            </div>
          </div>
          <div
            className="rounded-xl border px-3.5 py-2.5"
            style={{ borderColor: "var(--al-outline)", background: "var(--al-surface)" }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--al-on-surface-muted)" }}>
              Conviction
            </div>
            <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
              {dossier.conviction.toFixed(1)}/5
            </div>
          </div>
          <div
            className="rounded-xl border px-3.5 py-2.5"
            style={{ borderColor: "var(--al-outline)", background: "var(--al-surface)" }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--al-on-surface-muted)" }}>
              Audited Evidence
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono text-sm font-bold tabular-nums text-foreground">
              <span>{dossier.evidence_score_pct}%</span>
              <span className="text-[11px] font-normal" style={{ color: "var(--al-on-surface-muted)" }}>
                ({verifiedClaimsCount}/{dossier.audit_claims.length})
              </span>
            </div>
          </div>
          <div
            className="rounded-xl border px-3.5 py-2.5"
            style={{ borderColor: "var(--al-outline)", background: "var(--al-surface)" }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--al-on-surface-muted)" }}>
              Prob-Weighted EV
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5 font-mono text-sm font-bold tabular-nums text-foreground">
              <span>
                {headlineEv.weightedTarget != null
                  ? fmtPrice(headlineEv.weightedTarget, prefix)
                  : fmtPrice(spotPrice, prefix)}
              </span>
              {headlineEv.weightedReturnPct != null ? (
                <span className="text-xs font-semibold" style={deltaToneStyle(headlineEv.weightedReturnPct)}>
                  {fmtSignedPct(headlineEv.weightedReturnPct)}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Two Clean Sub-Tabs */}
      <div
        className="al-print-hide flex flex-wrap items-center gap-2 border-b pb-3 print:hidden"
        style={{ borderColor: "var(--al-outline)" }}
        role="tablist"
        aria-label="Research Dossier Views"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "report"}
          data-active={activeTab === "report"}
          onClick={() => handleSelectTab("report")}
          className="al-chip-btn px-4 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
        >
          <BookOpen className="size-3.5" aria-hidden />
          Full Research Report
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "audit"}
          data-active={activeTab === "audit"}
          onClick={() => handleSelectTab("audit")}
          className="al-chip-btn px-4 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
        >
          <ShieldCheck className="size-3.5" aria-hidden />
          Audit Proof &amp; Raw Data
          <span
            data-testid="dossier-audit-tab-count"
            className="ml-1 rounded-full border border-[var(--al-outline)] bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--al-on-surface)] dark:bg-[#0f172a]"
          >
            {verifiedClaimsCount}/{dossier.audit_claims.length}
          </span>
        </button>
      </div>

      {/* Tab 1: Full Research Report */}
      {activeTab === "report" ? (
        <div role="tabpanel" aria-label="Full Research Report" className="space-y-6">
          <ReadingProgressBar />
          {/* Sticky Horizontal Quick-Jump Section TOC Strip */}
          {tocItems.length > 0 ? (
            <nav
              data-testid="dossier-section-toc"
              aria-label="Dossier sections"
              className="al-print-hide sticky top-2 z-10 flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-2xl border px-3 py-2 print:hidden"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface-card)",
              }}
            >
              <span className="al-eyebrow mr-1 shrink-0 select-none">
                Jump to:
              </span>
              {tocItems.map((item) => {
                const isActive = resolvedActiveSectionId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`dossier-toc-btn-${item.id}`}
                    data-active={isActive ? "true" : "false"}
                    aria-current={isActive ? "location" : undefined}
                    onClick={() => handleJumpSection(item.id)}
                    title={`Jump to Section ${item.number}: ${item.title}`}
                    className={cn(
                      "al-chip-btn max-w-full shrink-0 px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                      isActive &&
                        "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-none dark:bg-[#241d0c] dark:text-[#f5d57a]",
                    )}
                  >
                    <span
                      className="font-mono text-[10px] font-bold tabular-nums"
                      style={{
                        color: isActive
                          ? "var(--al-gold)"
                          : "var(--al-on-surface-muted)",
                      }}
                    >
                      {item.number}
                    </span>{" "}
                    <span>{item.shortTitle}</span>
                  </button>
                );
              })}
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 sm:ml-auto">
                <button
                  type="button"
                  data-testid="dossier-reading-width-toggle"
                  aria-pressed={focusWidth}
                  data-active={focusWidth ? "true" : "false"}
                  onClick={handleToggleFocusWidth}
                  title={
                    focusWidth
                      ? "Switch dossier sections back to full desk width"
                      : "Switch dossier sections to comfortable ~72ch editorial reading width"
                  }
                  className={cn(
                    "al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                    focusWidth &&
                      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-none dark:bg-[#241d0c] dark:text-[#f5d57a]",
                  )}
                >
                  {focusWidth ? (
                    <>
                      <Maximize2
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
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
                <button
                  type="button"
                  data-testid="dossier-collapse-all-btn"
                  aria-pressed={allCollapsed}
                  data-active={allCollapsed ? "true" : "false"}
                  onClick={handleToggleCollapseAll}
                  title={
                    allCollapsed
                      ? "Expand all narrative dossier sections"
                      : "Collapse all narrative dossier sections"
                  }
                  className={cn(
                    "al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                    allCollapsed &&
                      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-none dark:bg-[#241d0c] dark:text-[#f5d57a]",
                  )}
                >
                  {allCollapsed ? (
                    <>
                      <ChevronsUpDown
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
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
                <span
                  data-testid="dossier-read-time-pill"
                  className="al-print-hide inline-flex max-w-full shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums print:hidden"
                  style={{
                    borderColor: "var(--al-outline)",
                    background: "var(--al-surface)",
                    color: "var(--al-on-surface-muted)",
                  }}
                  title={`Estimated institutional scan time (~240 words/min across ${totalWords.toLocaleString("en-US")} words)`}
                >
                  <Clock className="size-3 shrink-0" aria-hidden />
                  <span>~{readMinutes} min scan</span>
                </span>
              </div>
            </nav>
          ) : null}

          {/* Bull / Base / Bear Scenario Matrix */}
          <ScenarioMatrixTable
            ticker={symbol}
            scenarios={dossier.scenarios}
            prefix={prefix}
            spotPrice={spotPrice}
            armedAlertsCount={armedScenarioCount}
            onArmScenarioAlerts={handleArmScenarioAlerts}
            isScenariosCopied={isScenariosCopied}
            onCopyScenarios={() => void handleCopyScenarios()}
          />

          {/* Dossier Section Keyword Search Bar (shown when >= 2 sections) */}
          {dossier.sections.length >= 2 ? (
            <div
              data-testid="dossier-section-search-bar"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-col gap-2.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="relative w-full min-w-0 max-w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  data-testid="dossier-section-search-input"
                  aria-label="Search dossier sections"
                  value={sectionQuery}
                  onChange={(event) =>
                    setSectionSearchState({
                      scope: symbol,
                      value: event.target.value,
                    })
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && sectionQuery.length > 0) {
                      event.preventDefault();
                      handleClearSectionSearch();
                    }
                  }}
                  placeholder="Search dossier sections (e.g. margin, risk, SMA50)…"
                  className="w-full min-w-0 max-w-full rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] py-1.5 pl-8 pr-8 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]"
                />
                {sectionQuery.length > 0 ? (
                  <button
                    type="button"
                    data-testid="dossier-section-search-clear"
                    aria-label="Clear dossier section search"
                    onClick={handleClearSectionSearch}
                    className="absolute right-2 top-1/2 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-gray-bg)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <span
                data-testid="dossier-section-search-count"
                data-active={hasActiveSectionQuery ? "true" : "false"}
                className={cn(
                  "inline-flex w-fit max-w-full shrink-0 items-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors",
                  hasActiveSectionQuery
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                )}
              >
                {hasActiveSectionQuery
                  ? `Matching ${visibleSections.length} of ${dossier.sections.length} sections`
                  : `${dossier.sections.length} sections`}
              </span>
            </div>
          ) : null}

          {/* 6 Long-Form Institutional Sections */}
          <div
            data-testid="dossier-sections-container"
            className={cn(
              "min-w-0 space-y-5 transition-[max-width] duration-200 print:max-w-none",
              focusWidth ? "mx-auto max-w-3xl" : "max-w-none",
            )}
          >
            {hasActiveSectionQuery && visibleSections.length === 0 ? (
              <div
                data-testid="dossier-section-search-empty"
                className="al-print-hide print:hidden flex flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-5 py-8 text-center"
              >
                <p className="text-sm font-semibold text-foreground">
                  No dossier sections match &ldquo;{effectiveSectionQuery}&rdquo;
                </p>
                <p
                  className="max-w-md text-xs leading-5"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Try a broader keyword like margin, risk, SMA50, or valuation, or reset the filter to restore all {dossier.sections.length} sections.
                </p>
                <button
                  type="button"
                  data-testid="dossier-section-search-reset-btn"
                  onClick={handleClearSectionSearch}
                  className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                >
                  <X className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Clear Search</span>
                </button>
              </div>
            ) : (
              visibleSections.map(({ section, originalIndex }) => {
              const isTechnicalSection =
                section.id === "technical-geometry" ||
                section.id.toLowerCase().includes("technical") ||
                section.title.toLowerCase().includes("technical");
              const sectionKey = section.id || String(originalIndex);
              const scopedSectionKey = `${dossier.ticker}:${sectionKey}`;
              const isSectionCopied = copiedSectionKey === scopedSectionKey;
              const isCollapsed =
                !hasActiveSectionQuery &&
                Boolean(collapsedSectionMap[`${symbol}:${sectionKey}`]);
              const sectionNumber = String(originalIndex + 1).padStart(2, "0");
              return (
                <article
                  key={sectionKey}
                  id={`dossier-section-${sectionKey}`}
                  className="al-print-block scroll-mt-24 rounded-2xl border p-5 md:p-6"
                  style={{
                    borderColor: "var(--al-outline)",
                    background: "var(--al-surface-elevated)",
                  }}
                >
                  <div
                    className={cn(
                      "flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between",
                      isCollapsed
                        ? "mb-0 border-b-0 pb-0 print:mb-3 print:border-b print:pb-3"
                        : "mb-3 border-b pb-3",
                    )}
                    style={{ borderColor: "var(--al-outline)" }}
                  >
                    <div className="w-full min-w-0 max-w-full sm:w-auto sm:flex-1">
                      <div className="al-eyebrow">Section {sectionNumber}</div>
                      <h3 className="mt-0.5 text-lg font-extrabold tracking-tight">
                        <button
                          type="button"
                          data-testid={`dossier-section-toggle-${sectionKey}`}
                          aria-expanded={!isCollapsed}
                          aria-controls={`dossier-section-body-${sectionKey}`}
                          onClick={() => handleToggleSection(sectionKey)}
                          title={
                            isCollapsed
                              ? `Expand Section ${sectionNumber}: ${section.title}`
                              : `Collapse Section ${sectionNumber}: ${section.title}`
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
                          <span className="min-w-0 break-words">{section.title}</span>
                        </button>
                      </h3>
                    </div>
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                      {isTechnicalSection ? (
                        <button
                          type="button"
                          onClick={handleJumpToTradePlan}
                          className="al-print-hide inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden"
                          style={{
                            borderColor: "var(--al-outline)",
                            background: "var(--al-surface)",
                            color: "var(--al-gold)",
                          }}
                        >
                          Jump to Trade Plan ↑
                        </button>
                      ) : null}
                      <button
                        type="button"
                        data-testid={`dossier-copy-section-${sectionKey}`}
                        onClick={() => void handleCopySection(section, originalIndex)}
                        className={cn(
                          "al-chip-btn al-print-hide shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                          isSectionCopied
                            ? "border-emerald-300 dark:border-emerald-800"
                            : "border-[var(--al-outline)] text-[var(--al-on-surface-muted)]",
                        )}
                        style={
                          isSectionCopied
                            ? {
                                backgroundColor: "var(--al-green-bg)",
                                color: "var(--al-green-fg)",
                              }
                            : undefined
                        }
                        title={`Copy Section ${sectionNumber}: ${section.title} as Markdown`}
                      >
                        {isSectionCopied ? (
                          <span>✓ Copied</span>
                        ) : (
                          <>
                            <Copy className="size-3 shrink-0" aria-hidden />
                            <span>Copy Section</span>
                          </>
                        )}
                      </button>
                      <span
                        className="font-mono text-[11px] tabular-nums"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {section.word_count} words
                      </span>
                    </div>
                  </div>
                  <div
                    id={`dossier-section-body-${sectionKey}`}
                    data-testid={`dossier-section-body-${sectionKey}`}
                    data-collapsed={isCollapsed ? "true" : "false"}
                    className={cn(isCollapsed ? "hidden print:block" : "block")}
                  >
                    <TearSheetSectionBody
                      section={section}
                      richSources={richSources}
                      onCitationClick={handleCitationClick}
                    />
                  </div>
                </article>
              );
            })
            )}
          </div>
        </div>
      ) : null}

      {/* Tab 2: Audit Proof & Raw Data */}
      {activeTab === "audit" ? (
        <div role="tabpanel" aria-label="Audit Proof and Raw Data" className="space-y-5">
          <EvidenceMathBlock
            dimensions={dossier.evidence_math}
            scorePct={dossier.evidence_score_pct}
          />

          <ClaimVerificationTable
            ticker={dossier.ticker}
            claims={dossier.audit_claims}
          />

          <OutcomeReceiptCard
            ticker={dossier.ticker}
            receipt={dossier.outcome_receipt}
            prefix={prefix}
          />

          <RawDataLockerView
            locker={dossier.raw_data_locker}
            prefix={prefix}
          />
        </div>
      ) : null}

      {/* Interactive Citation Drawer for clickable [1]..[N] inline citations */}
      <CitationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sources={richSources}
        activeSourceId={activeSourceId}
        activeLabel={activeCiteLabel}
        ticker={dossier.ticker}
      />
    </section>
  );
}
