"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { SignalCard, SupplyChainImpact } from "@/types/api";
import { Badge } from "@/components/ui/badge";
import { Pill } from "@/components/primitives";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConvictionPips } from "@/components/IntuitionSignals";
import { HorizonBadges, hasHorizonCall } from "@/components/HorizonCalls";
import { TickerLogo } from "@/components/TickerLogo";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  MessageSquareText,
  Minus,
  NotebookPen,
  ShieldCheck,
  Star,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import { openEvidenceChat } from "@/lib/chat-events";
import {
  sanitizeThesisPreview,
  stripInlineMarkupAndSourceTags,
} from "@/lib/citations";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import { formatDateTime } from "@/lib/format";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import { usePortfolioState } from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";

const SIGNAL_COLORS: Record<string, string> = {
  BULLISH:
    "bg-[var(--al-green-bg)] text-[var(--al-green-fg)] border-emerald-300 dark:border-emerald-800",
  BEARISH:
    "bg-[var(--al-red-bg)] text-[var(--al-red-fg)] border-rose-300 dark:border-rose-800",
  NEUTRAL:
    "bg-[var(--al-gray-bg)] text-[var(--al-gray-fg)] border-[var(--al-outline)] group-hover:border-amber-400 dark:group-hover:border-amber-700",
};

const SIGNAL_ACCENT: Record<string, string> = {
  BULLISH: "bg-[var(--al-bullish)]",
  BEARISH: "bg-[var(--al-bearish)]",
  NEUTRAL: "bg-[var(--al-outline)]",
};

const SIGNAL_ICON: Record<string, typeof TrendingUp> = {
  BULLISH: TrendingUp,
  BEARISH: TrendingDown,
  NEUTRAL: Minus,
};

const SIGNAL_TYPE_LABELS: Record<string, string> = {
  FUNDAMENTAL_SHIFT: "Fundamental shift",
  MEDIA_NARRATIVE: "Media narrative",
  TECHNICAL_ONLY: "Technical only",
};

/** Non-ticker acronyms, geo/FX codes, and financial metrics suppressed from supply-chain chips. */
export const NOISY_SUPPLY_CHAIN_ENTITIES: ReadonlySet<string> = new Set([
  // Geographic & market/regulator abbreviations
  "NY", "NYC", "CA", "TX", "DC", "US", "USA", "UK", "EU", "HK", "CN", "JP", "KR", "TW",
  "FED", "FOMC", "SEC", "SFC", "HKEX", "NYSE", "NASDAQ",
  // Tech, semiconductor, and corporate acronyms
  "AI", "IT", "EV", "CEO", "CFO", "CTO", "COO",
  "GPU", "CPU", "TPU", "NPU", "HBM", "LLM", "RAG", "API", "SDK",
  "DRAM", "NAND", "ASIC", "SAAS", "IAAS", "PAAS",
  "PC", "VR", "AR", "XR", "IR", "PR", "HR", "QA", "RD", "ESG",
  // Financial metrics, ratios, technicals, and currencies
  "PE", "PB", "PS", "EPS", "EBIT", "EBITDA", "GDP", "CPI", "PPI", "PCE", "PMI",
  "IPO", "ETF", "YOY", "QOQ", "MOM", "SMA", "EMA", "RSI", "MACD",
  "ROI", "ROE", "ROIC", "FCF", "DCF", "WACC",
  "FX", "USD", "HKD", "CNY", "RMB", "JPY", "EUR", "GBP",
  "MNA", "ADR", "REIT", "ARR", "NRR", "GMV", "DAU", "MAU", "ARPU", "ASP",
  "BOM", "CAPEX", "OPEX", "COGS", "CAGR", "BPS",
  // Calendar, session, and timezone codes
  "YTD", "MTD", "WTD", "EOD", "AH", "PM", "AM", "ET", "EST", "EDT", "HKT", "UTC", "GMT",
  "Q1", "Q2", "Q3", "Q4", "FY", "CY", "H1", "H2",
]);

function isNoisySupplyChainEntity(ticker: string | null | undefined): boolean {
  const sym = ticker?.trim().toUpperCase() ?? "";
  if (!sym) return true;
  if (NOISY_SUPPLY_CHAIN_ENTITIES.has(sym)) return true;
  if (sym.includes(".") && NOISY_SUPPLY_CHAIN_ENTITIES.has(sym.replace(/\./g, ""))) {
    return true;
  }
  return false;
}

type SupplyChainImpactLike = SupplyChainImpact & { detail?: string | null };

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

function supplyChainBadgeClass(direction: string): string {
  if (direction === "▲") {
    return "border-emerald-300 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] dark:border-emerald-800";
  }
  if (direction === "▼") {
    return "border-rose-300 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] dark:border-rose-800";
  }
  return "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)]";
}

function evidenceBarColor(pct: number): string {
  if (pct >= 75) return "var(--al-gold)";
  if (pct >= 50) return "var(--al-on-surface-muted)";
  return "var(--al-outline)";
}

function canonicalSignalTicker(raw: string | null | undefined): string {
  const norm = (raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!norm) return "";
  const hkMatch = norm.match(/^0*(\d{1,5})(?:\.HK)?$/);
  if (hkMatch) {
    const num = Number.parseInt(hkMatch[1], 10);
    if (Number.isFinite(num) && num > 0 && num <= 99999) {
      const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
      return `${padded}.HK`;
    }
  }
  return norm;
}

function computeEvidencePct(confidence: number | null | undefined): number | null {
  if (confidence == null || !Number.isFinite(confidence)) return null;
  return Math.round(
    Math.max(
      0,
      Math.min(
        100,
        confidence <= 1
          ? confidence * 100
          : confidence <= 10
            ? confidence * 10
            : confidence,
      ),
    ),
  );
}

/**
 * Pure helper formatting a crisp, citation-stripped institutional Markdown digest
 * for a single SignalCard. Performs no network I/O or side effects.
 */
export function buildSignalCardBriefMarkdown(
  card: SignalCard,
  deskLabel?: string | null,
): string {
  const ticker = (card.ticker ?? "").trim().toUpperCase() || "SIGNAL";
  const signal =
    (card.signal ?? "NEUTRAL").toString().trim().toUpperCase() || "NEUTRAL";
  const cleanedDesk = stripInlineMarkupAndSourceTags(deskLabel);
  const hasConviction =
    card.conviction_stated !== false &&
    typeof card.conviction === "number" &&
    Number.isFinite(card.conviction);
  const evidencePct = computeEvidencePct(card.confidence);

  const lines: string[] = [`# ${ticker} · ${signal} Signal (#${card.id})`];

  const metaParts: string[] = [];
  if (cleanedDesk) {
    metaParts.push(`Desk: ${cleanedDesk}`);
  }
  if (hasConviction) {
    metaParts.push(`Conviction: ${Math.round(card.conviction as number)}/5`);
  }
  if (evidencePct != null) {
    metaParts.push(`Evidence: ${evidencePct}%`);
  }
  if (metaParts.length > 0) {
    lines.push(metaParts.join(" · "));
  }

  const thesis = sanitizeThesisPreview(card.one_line);
  if (thesis) {
    lines.push("", thesis);
  }

  const catalyst = sanitizeThesisPreview(card.key_catalyst);
  const risk = sanitizeThesisPreview(card.key_risk);
  const bullets: string[] = [];
  if (catalyst) {
    bullets.push(`- Catalyst: ${catalyst}`);
  }
  if (risk) {
    bullets.push(`- Risk: ${risk}`);
  }
  if (bullets.length > 0) {
    lines.push("", ...bullets);
  }

  const verifiedSourceCount = (card.sources ?? []).filter(
    (source) => source.verified !== false,
  ).length;
  lines.push("", `Verified sources: ${verifiedSourceCount}`);

  return lines.join("\n");
}

function truncateToNoteLimit(
  raw: string,
  maxLength = TICKER_NOTE_MAX_LENGTH,
): string {
  const collapsed = raw
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (collapsed.length <= maxLength) return collapsed;
  const budget = Math.max(1, maxLength - 1);
  return `${collapsed.slice(0, budget).trimEnd()}…`;
}

/**
 * Pure helper building a compact, `TICKER_NOTE_MAX_LENGTH`-safe private thesis
 * snippet for a single SignalCard, stripping `[SOURCE: ...]` tokens and inline
 * Markdown so zero citation or formatting clutter enters the user's notebook.
 */
export function buildSignalCardNoteText(
  card: SignalCard,
  deskLabel?: string | null,
): string {
  const resolvedDesk =
    stripInlineMarkupAndSourceTags(deskLabel)
      .replace(/[\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Signal";
  const signal =
    (card.signal ?? "NEUTRAL").toString().trim().toUpperCase() || "NEUTRAL";
  const hasConviction =
    card.conviction_stated !== false &&
    typeof card.conviction === "number" &&
    Number.isFinite(card.conviction);
  const convictionPart = hasConviction
    ? ` · ${Math.round(card.conviction as number)}/5`
    : "";
  const evidencePct = computeEvidencePct(card.confidence);
  const evidencePart = evidencePct != null ? ` · ${evidencePct}%` : "";

  const cleanedSummary = sanitizeThesisPreview(
    card.one_line,
    card.key_catalyst,
    card.key_risk,
  )
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const prefix = `[${resolvedDesk}] ${signal}${convictionPart}${evidencePart}`;
  const full = cleanedSummary ? `${prefix}: ${cleanedSummary}` : prefix;
  return truncateToNoteLimit(full, TICKER_NOTE_MAX_LENGTH);
}

export interface DeskSplit {
  bullish: number;
  neutral: number;
  bearish: number;
}

type ConsensusDotKind = "bullish" | "neutral" | "bearish";
type ConsensusTone = "split" | "bullish" | "bearish" | "neutral" | "aligned";

const MAX_CONSENSUS_DOTS = 8;

interface DeskSplitSummary {
  bullish: number;
  neutral: number;
  bearish: number;
  total: number;
  dots: ConsensusDotKind[];
  label: string;
  shortLabel: string;
  tooltip: string;
  tone: ConsensusTone;
}

function summarizeDeskSplit(split: DeskSplit): DeskSplitSummary | null {
  const bullish = Math.max(0, Math.floor(split.bullish));
  const neutral = Math.max(0, Math.floor(split.neutral));
  const bearish = Math.max(0, Math.floor(split.bearish));
  const total = bullish + neutral + bearish;
  if (total < 2) return null;

  const isContested = bullish > 0 && bearish > 0;
  const maxCount = Math.max(bullish, neutral, bearish);
  const isUnanimous = maxCount === total;

  const dominantLabel =
    bullish >= neutral && bullish >= bearish
      ? "Bullish"
      : bearish >= bullish && bearish >= neutral
        ? "Bearish"
        : "Neutral";

  const compactRatio = [
    bullish > 0 ? `${bullish}B` : null,
    neutral > 0 ? `${neutral}H` : null,
    bearish > 0 ? `${bearish}S` : null,
  ]
    .filter(Boolean)
    .join("/");

  let label: string;
  let shortLabel: string;
  let statusNote: string;
  let tone: ConsensusTone;

  if (isContested) {
    label = `Split · ${compactRatio}`;
    shortLabel = compactRatio;
    statusNote = "Contested debate";
    tone = "split";
  } else if (isUnanimous) {
    label = `${total}/${total} Unanimous`;
    shortLabel = `${total}/${total}`;
    statusNote = `Unanimous ${dominantLabel.toLowerCase()} board`;
    tone = bullish === total ? "bullish" : bearish === total ? "bearish" : "neutral";
  } else if (maxCount > total / 2) {
    label = `${maxCount}/${total} Aligned`;
    shortLabel = `${maxCount}/${total}`;
    statusNote = `Aligned ${dominantLabel.toLowerCase()} lean`;
    tone = "aligned";
  } else {
    label = `Mixed · ${compactRatio}`;
    shortLabel = compactRatio;
    statusNote = "Mixed desk stance";
    tone = "aligned";
  }

  const dots: ConsensusDotKind[] = [
    ...Array<ConsensusDotKind>(bullish).fill("bullish"),
    ...Array<ConsensusDotKind>(neutral).fill("neutral"),
    ...Array<ConsensusDotKind>(bearish).fill("bearish"),
  ];

  const tooltip = `Cross-desk consensus (${total} desks): ${bullish} Bullish · ${neutral} Neutral · ${bearish} Bearish — ${statusNote}`;

  return {
    bullish,
    neutral,
    bearish,
    total,
    dots,
    label,
    shortLabel,
    tooltip,
    tone,
  };
}

function consensusDotStyle(kind: ConsensusDotKind): CSSProperties {
  if (kind === "bullish") {
    return {
      backgroundColor: "var(--al-bullish)",
    };
  }
  if (kind === "bearish") {
    return {
      backgroundColor: "var(--al-bearish)",
    };
  }
  return {
    backgroundColor: "var(--al-neutral)",
  };
}

function consensusPillClass(tone: ConsensusTone): string {
  if (tone === "split") {
    return "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-200";
  }
  if (tone === "bullish") {
    return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200";
  }
  if (tone === "bearish") {
    return "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200";
  }
  return "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]";
}

export function DeskConsensusStrip({
  deskSplit,
  compact = false,
}: {
  deskSplit?: DeskSplit;
  compact?: boolean;
}) {
  if (!deskSplit) return null;
  const summary = summarizeDeskSplit(deskSplit);
  if (!summary) return null;

  const visibleDots = summary.dots.slice(0, MAX_CONSENSUS_DOTS);
  const overflowCount = summary.dots.length - visibleDots.length;

  return (
    <span
      data-testid="desk-consensus-strip"
      title={summary.tooltip}
      aria-label={summary.tooltip}
      className={`${
        compact
          ? "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none tabular-nums"
          : "inline-flex w-fit items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold leading-none tabular-nums"
      } ${consensusPillClass(summary.tone)}`}
    >
      <span className="inline-flex shrink-0 items-center gap-1" aria-hidden="true">
        {visibleDots.map((kind, idx) => (
          <span
            key={`${kind}-${idx}`}
            className={compact ? "block size-1.5 rounded-full" : "block size-[7px] rounded-full"}
            style={consensusDotStyle(kind)}
          />
        ))}
        {overflowCount > 0 ? (
          <span className="font-mono text-[9px] text-current">+{overflowCount}</span>
        ) : null}
      </span>
      <span className="font-mono tracking-tight">
        {compact ? summary.shortLabel : summary.label}
      </span>
    </span>
  );
}

export type SignalCardOutcome = "correct" | "missed" | "pending";

const OUTCOME_PILL_META: Record<
  SignalCardOutcome,
  { label: string; badgeClass: string; dotClass: string }
> = {
  correct: {
    label: "Correct",
    badgeClass:
      "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
  },
  missed: {
    label: "Missed",
    badgeClass:
      "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200",
    dotClass: "bg-rose-600 dark:bg-rose-400",
  },
  pending: {
    label: "Pending",
    badgeClass:
      "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-200",
    dotClass: "bg-amber-600 dark:bg-amber-400",
  },
};

export interface SignalCardItemProps {
  card: SignalCard;
  deskSplit?: DeskSplit;
  deskLabel?: string | null;
  reviewedToday?: boolean;
  verifiedOutcome?: SignalCardOutcome | null;
  onQuickInspect?: (card: SignalCard) => void;
  onQuickBrief?: (ticker: string) => void;
}

export function SignalCardItem({
  card,
  deskSplit,
  deskLabel,
  reviewedToday = false,
  verifiedOutcome = null,
  onQuickInspect,
  onQuickBrief,
}: SignalCardItemProps) {
  const colorClass = SIGNAL_COLORS[card.signal] ?? SIGNAL_COLORS["NEUTRAL"];
  const accentClass = SIGNAL_ACCENT[card.signal] ?? SIGNAL_ACCENT["NEUTRAL"];
  const SignalIcon = SIGNAL_ICON[card.signal] ?? Minus;
  const cleanedDeskLabel = deskLabel?.trim() || "";
  const magneticCardProps = useMagneticPointerProps<HTMLDivElement>();
  const portfolioState = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const [copiedCardId, setCopiedCardId] = useState<number | null>(null);
  const [savedNoteCardId, setSavedNoteCardId] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (saveNoteTimerRef.current !== null) {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  const canonicalTicker = useMemo(
    () => canonicalSignalTicker(card.ticker),
    [card.ticker],
  );

  const isInBook = useMemo(() => {
    if (!canonicalTicker) return false;
    return portfolioState.holdings.some(
      (holding) =>
        holding.shares > 0 &&
        canonicalSignalTicker(holding.ticker) === canonicalTicker,
    );
  }, [portfolioState.holdings, canonicalTicker]);

  const matchedPinnedSymbol = useMemo(() => {
    if (!canonicalTicker) return null;
    return (
      pinnedTickers.find(
        (symbol) => canonicalSignalTicker(symbol) === canonicalTicker,
      ) ?? null
    );
  }, [pinnedTickers, canonicalTicker]);

  const matchingReviewedKeys = useMemo(() => {
    if (!canonicalTicker) return [] as string[];
    const matches: string[] = [];
    for (const raw of reviewedTickers) {
      if (canonicalSignalTicker(raw) === canonicalTicker) {
        matches.push(raw);
      }
    }
    return matches;
  }, [reviewedTickers, canonicalTicker]);

  const isPinned = matchedPinnedSymbol !== null;
  const isCopied = copiedCardId === card.id;
  const isSavedNote = savedNoteCardId === card.id;
  const effectiveReviewed = Boolean(
    reviewedToday || matchingReviewedKeys.length > 0,
  );

  const handleTogglePin = () => {
    const target = matchedPinnedSymbol ?? canonicalTicker;
    if (!target) return;
    togglePinnedTicker(target);
    playDeskSound("tick");
  };

  const handleCopyBrief = async () => {
    const targetId = card.id;
    const markdown = buildSignalCardBriefMarkdown(
      card,
      cleanedDeskLabel || null,
    );
    const copiedOk = await copyTextToClipboard(markdown);
    if (!copiedOk || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedCardId(targetId);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedCardId((prev) => (prev === targetId ? null : prev));
    }, 2000);
  };

  const handleSaveNote = () => {
    if (!canonicalTicker) return;
    const targetId = card.id;
    const noteText = buildSignalCardNoteText(card, cleanedDeskLabel || null);
    const saved = saveTickerNote(card.ticker, noteText);
    if (!saved || !isMountedRef.current) return;
    playDeskSound("complete");
    setSavedNoteCardId(targetId);
    if (saveNoteTimerRef.current !== null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      saveNoteTimerRef.current = null;
      if (isMountedRef.current) {
        setSavedNoteCardId((prev) => (prev === targetId ? null : prev));
      }
    }, 2000);
  };

  const handleToggleReviewed = () => {
    if (!canonicalTicker) return;
    if (effectiveReviewed) {
      if (matchingReviewedKeys.length > 0) {
        for (const key of matchingReviewedKeys) {
          toggleReviewed(key);
        }
      } else {
        toggleReviewed(canonicalTicker);
      }
      playDeskSound("tick");
      return;
    }
    toggleReviewed(canonicalTicker);
    playDeskSound("complete");
  };

  const evidencePct = computeEvidencePct(card.confidence);

  const sources = Array.isArray(card.sources) ? card.sources : [];
  const citedSourceCount = sources.length;
  const verifiedSourceCount = sources.filter((s) => s.verified !== false).length;
  const pageIndexSource = sources.find(
    (s) => typeof s.page_number === "number" && Number.isFinite(s.page_number),
  );
  const supplyChainItems = (card.supply_chain_impact ?? [])
    .map((item) => normalizeSupplyChainItem(item as SupplyChainImpactLike))
    .filter((item, idx, arr) => {
      if (isNoisySupplyChainEntity(item.ticker)) return false;
      const sym = item.ticker.trim().toUpperCase();
      return arr.findIndex((other) => other.ticker.trim().toUpperCase() === sym) === idx;
    });
  const displayCatalyst = sanitizeThesisPreview(card.key_catalyst);
  const displayRisk = sanitizeThesisPreview(card.key_risk);
  const displayThesis = sanitizeThesisPreview(
    card.one_line,
    displayCatalyst,
    displayRisk,
  );
  const showHorizons = hasHorizonCall(card.horizons);
  const showProvenance = verifiedSourceCount > 0 || pageIndexSource != null;
  const outcomeMeta = verifiedOutcome ? OUTCOME_PILL_META[verifiedOutcome] : null;
  const hasCatalystOrRisk = Boolean(displayCatalyst || displayRisk);
  const showDeskSplit =
    deskSplit != null &&
    Math.max(0, Math.floor(deskSplit.bullish)) +
      Math.max(0, Math.floor(deskSplit.neutral)) +
      Math.max(0, Math.floor(deskSplit.bearish)) >=
      2;

  return (
    <Card
      {...magneticCardProps}
      className="al-card-interactive al-magnetic-card group relative flex h-full min-w-0 max-w-full flex-col gap-0 overflow-hidden border border-[var(--al-outline)] bg-white py-0 shadow-xs ring-0 ring-transparent dark:bg-[#161e2e] has-[>a:focus-visible]:ring-2 has-[>a:focus-visible]:ring-[var(--al-gold)]"
    >
      <Link
        href={`/signals/${card.id}`}
        className="flex min-w-0 max-w-full flex-1 flex-col gap-4 focus-visible:outline-none"
      >
        <div
          className={`h-[2px] w-full ${accentClass} transition-opacity group-hover:opacity-100`}
          aria-hidden
        />
        <CardHeader className="min-w-0 max-w-full pb-2 pt-3">
          <div className="flex min-w-0 max-w-full items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <TickerLogo ticker={card.ticker} size="xs" decorative />
              <CardTitle className="font-mono text-lg font-extrabold tracking-tight text-foreground">
                {card.ticker}
              </CardTitle>
              {isInBook ? (
                <span
                  data-testid={`signal-card-in-book-${card.id}`}
                  title="Held in personal portfolio"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-800 dark:border-emerald-800 dark:bg-[#0f2922] dark:text-emerald-200"
                >
                  <span
                    aria-hidden="true"
                    className="inline-block size-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400"
                  />
                  <span>In Book</span>
                </span>
              ) : null}
              {effectiveReviewed ? (
                <span
                  data-testid="signal-card-reviewed-badge"
                  aria-label="Reviewed today"
                  title="Reviewed today"
                  className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-emerald-300 bg-emerald-50 text-[10px] font-bold leading-none text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                >
                  ✓
                </span>
              ) : null}
              <ArrowUpRight
                className="size-3.5 -translate-x-0.5 opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
            </div>
            <Badge variant="outline" className={`shrink-0 transition-colors ${colorClass}`}>
              <SignalIcon className="mr-1 size-3" aria-hidden />
              {card.signal}
            </Badge>
          </div>
          {(cleanedDeskLabel ||
            card.signal_type ||
            showHorizons ||
            outcomeMeta ||
            citedSourceCount > 0) && (
            <div className="mt-1 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                {cleanedDeskLabel ? (
                  <span
                    data-testid="signal-card-desk-badge"
                    title={`Specialist desk: ${cleanedDeskLabel}`}
                    className="inline-flex shrink-0 items-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 text-[11px] font-semibold leading-none text-[var(--al-on-surface)]"
                  >
                    {cleanedDeskLabel}
                  </span>
                ) : null}
                {outcomeMeta && verifiedOutcome ? (
                  <span
                    data-testid={`signal-card-outcome-${card.id}`}
                    data-outcome={verifiedOutcome}
                    title={`Verified outcome: ${outcomeMeta.label}`}
                    className={`inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none ${outcomeMeta.badgeClass}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block size-1.5 shrink-0 rounded-full ${outcomeMeta.dotClass}`}
                    />
                    <span>{outcomeMeta.label}</span>
                  </span>
                ) : null}
                {citedSourceCount > 0 ? (
                  <span
                    data-testid="signal-card-source-count-pill"
                    title={`${citedSourceCount} cited ${citedSourceCount === 1 ? "source" : "sources"}`}
                    className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-[var(--al-on-surface-muted)]"
                  >
                    <FileText
                      className="size-2.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {citedSourceCount}{" "}
                      {citedSourceCount === 1 ? "source" : "sources"}
                    </span>
                  </span>
                ) : null}
                {card.signal_type ? (
                  <span className="text-xs text-muted-foreground">
                    {SIGNAL_TYPE_LABELS[card.signal_type] ?? card.signal_type}
                  </span>
                ) : null}
              </div>
              {showHorizons ? <HorizonBadges horizons={card.horizons} /> : null}
            </div>
          )}
          {showDeskSplit ? (
            <div className="mt-1.5 flex min-w-0 max-w-full items-center">
              <DeskConsensusStrip deskSplit={deskSplit} />
            </div>
          ) : null}
        </CardHeader>

        <CardContent className="min-w-0 max-w-full flex-1 space-y-3">
          {displayThesis && (
            <p className="min-w-0 max-w-full break-words text-sm leading-relaxed text-[var(--al-on-surface)]">
              {displayThesis}
            </p>
          )}

          {hasCatalystOrRisk && (
            <div
              className={`grid min-w-0 max-w-full gap-2 text-xs text-muted-foreground ${
                displayCatalyst && displayRisk
                  ? "grid-cols-1 sm:grid-cols-2"
                  : "grid-cols-1"
              }`}
            >
              {displayCatalyst && (
                <div className="min-w-0 max-w-full rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface)] px-2.5 py-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <span
                      className="inline-block size-1.5 rounded-full"
                      style={{ backgroundColor: "var(--al-bullish)" }}
                      aria-hidden
                    />
                    Catalyst
                  </span>
                  <p className="mt-0.5 line-clamp-2 break-words text-slate-600 dark:text-slate-300">
                    {displayCatalyst}
                  </p>
                </div>
              )}
              {displayRisk && (
                <div className="min-w-0 max-w-full rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface)] px-2.5 py-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <span
                      className="inline-block size-1.5 rounded-full"
                      style={{ backgroundColor: "var(--al-bearish)" }}
                      aria-hidden
                    />
                    Risk
                  </span>
                  <p className="mt-0.5 line-clamp-2 break-words text-slate-600 dark:text-slate-300">
                    {displayRisk}
                  </p>
                </div>
              )}
            </div>
          )}

          {supplyChainItems.length > 0 || showProvenance ? (
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 pt-0.5">
              {supplyChainItems.length > 0 ? (
                <div className="flex min-w-0 max-w-full flex-wrap gap-1">
                  {supplyChainItems.slice(0, 3).map((s) => (
                    <Badge
                      key={s.ticker}
                      variant="outline"
                      title={
                        s.reason
                          ? `${s.direction} ${s.ticker} — ${s.reason}`
                          : `${s.direction} ${s.ticker}`
                      }
                      className={`font-mono text-[11px] font-semibold ${supplyChainBadgeClass(s.direction)}`}
                    >
                      {s.direction} {s.ticker}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span />
              )}

              {showProvenance ? (
                <div className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  {verifiedSourceCount > 0 ? (
                    <Pill
                      variant="gray"
                      data-testid={`signal-card-verified-sources-${card.id}`}
                      className="px-2 py-0.5 text-[10px] font-medium normal-case text-slate-700 dark:text-slate-200"
                      title={`${verifiedSourceCount} verified ${verifiedSourceCount === 1 ? "source" : "sources"}`}
                    >
                      <ShieldCheck
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-on-surface-muted)" }}
                        aria-hidden
                      />
                      <span className="tabular-nums">{verifiedSourceCount}</span>
                      <span>verified</span>
                    </Pill>
                  ) : null}
                  {pageIndexSource != null ? (
                    <span
                      data-testid={`signal-card-pageindex-${card.id}`}
                      title={
                        pageIndexSource.section_path
                          ? `PageIndex: ${pageIndexSource.section_path}`
                          : `PageIndex page ${pageIndexSource.page_number}`
                      }
                      className="inline-flex items-center gap-1 rounded border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    >
                      <BookOpen className="size-2.5 shrink-0" aria-hidden />
                      p. {pageIndexSource.page_number}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>

        <CardFooter
          className={`mt-auto flex min-w-0 max-w-full flex-col items-stretch gap-2 rounded-b-none border-t-0 bg-transparent pt-0 text-xs text-muted-foreground ${
            onQuickInspect ? "pb-1.5" : "pb-3"
          }`}
        >
          {/* Sleek 3px Evidence Strength Micro-Bar */}
          {evidencePct != null ? (
            <div
              role="progressbar"
              aria-label="Evidence strength"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={evidencePct}
              className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
            >
              <div
                className="al-bar-fill-smooth h-full rounded-full"
                style={{
                  width: `${evidencePct}%`,
                  backgroundColor: evidenceBarColor(evidencePct),
                }}
              />
            </div>
          ) : (
            <div className="h-px w-full bg-[var(--al-outline)]" aria-hidden />
          )}

          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {card.conviction_stated ? (
                <ConvictionPips
                  conviction={card.conviction}
                  stated={card.conviction_stated}
                  signal={card.signal}
                  size="sm"
                  showLabel={false}
                />
              ) : (
                <span className="text-xs italic text-muted-foreground">
                  Conviction not stated
                </span>
              )}
            </div>
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 tabular-nums">
              {evidencePct != null && (
                <span
                  data-testid={`signal-card-evidence-${card.id}`}
                  className="font-medium tabular-nums text-foreground"
                >
                  {evidencePct}% evidence
                </span>
              )}
              <span>{formatDateTime(card.created_at)}</span>
            </div>
          </div>
        </CardFooter>
      </Link>

      {/* Non-link sibling action bar: interactive controls NEVER nested inside <a> */}
      <div className="flex min-w-0 max-w-full flex-col gap-2 rounded-b-xl border-t border-[var(--al-outline)] bg-[var(--al-surface)] px-4 py-2.5 text-xs text-muted-foreground">
        {onQuickInspect ? (
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              #{card.id}
            </span>
            <button
              type="button"
              data-testid={`signal-card-inspect-${card.id}`}
              onClick={() => onQuickInspect(card)}
              aria-label={`Quick inspect ${card.ticker} signal #${card.id}`}
              title={`Quick inspect ${card.ticker} signal #${card.id}`}
              className="inline-flex h-[26px] min-w-0 max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] hover:text-[#7c5a00] dark:hover:text-[#f5d57a] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              <Eye className="size-3 shrink-0" aria-hidden="true" />
              <span>Quick Inspect</span>
            </button>
          </div>
        ) : null}
        <div
          className={`flex min-w-0 max-w-full flex-wrap items-center gap-1.5 ${
            onQuickInspect ? "justify-end" : "justify-between"
          }`}
        >
          {!onQuickInspect ? (
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              #{card.id}
            </span>
          ) : null}
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            data-testid={`signal-card-pin-${card.id}`}
            aria-pressed={isPinned}
            onClick={handleTogglePin}
            aria-label={
              isPinned
                ? `Unpin ${card.ticker} from pinned ideas`
                : `Pin ${card.ticker} to pinned ideas`
            }
            title={
              isPinned
                ? `Unpin ${card.ticker}`
                : `Pin ${card.ticker} to pinned ideas`
            }
            className={`al-print-hide print:hidden inline-flex h-[26px] min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] ${
              isPinned
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] hover:text-[#7c5a00] dark:hover:text-[#f5d57a]"
            }`}
          >
            <Star
              className={
                isPinned
                  ? "size-3 shrink-0 fill-current"
                  : "size-3 shrink-0 text-[var(--al-on-surface-muted)]"
              }
              aria-hidden="true"
            />
            <span>{isPinned ? "Pinned" : "Pin"}</span>
          </button>
          <button
            type="button"
            data-testid={`signal-card-copy-${card.id}`}
            data-copied={isCopied ? "true" : "false"}
            onClick={() => void handleCopyBrief()}
            aria-label={
              isCopied
                ? `Copied ${card.ticker} signal #${card.id} brief`
                : `Copy ${card.ticker} signal #${card.id} brief as Markdown`
            }
            title={
              isCopied
                ? "Copied Markdown brief"
                : `Copy ${card.ticker} signal #${card.id} Markdown brief`
            }
            className={`al-print-hide print:hidden inline-flex h-[26px] min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] ${
              isCopied
                ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] hover:text-[#7c5a00] dark:hover:text-[#f5d57a]"
            }`}
          >
            {isCopied ? (
              <Check className="size-3 shrink-0" aria-hidden="true" />
            ) : (
              <Copy
                className="size-3 shrink-0 text-[var(--al-on-surface-muted)]"
                aria-hidden="true"
              />
            )}
            <span>{isCopied ? "Copied" : "Copy Brief"}</span>
          </button>
          <button
            type="button"
            data-testid={`signal-card-note-${card.id}`}
            data-saved={isSavedNote ? "true" : "false"}
            disabled={!canonicalTicker}
            onClick={handleSaveNote}
            aria-label={
              isSavedNote
                ? `Saved ${card.ticker} signal #${card.id} to private notebook`
                : `Save ${card.ticker} signal #${card.id} to private notebook`
            }
            title={
              isSavedNote
                ? `Saved ${card.ticker} signal #${card.id} to private notebook`
                : `Save ${card.ticker} signal #${card.id} thesis to private notebook`
            }
            className={`al-print-hide print:hidden inline-flex h-[26px] min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] ${
              isSavedNote
                ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] hover:text-[#7c5a00] dark:hover:text-[#f5d57a]"
            }`}
          >
            {isSavedNote ? (
              <Check className="size-3 shrink-0" aria-hidden="true" />
            ) : (
              <NotebookPen
                className="size-3 shrink-0 text-[var(--al-on-surface-muted)]"
                aria-hidden="true"
              />
            )}
            <span>{isSavedNote ? "Saved" : "Save Note"}</span>
          </button>
          <button
            type="button"
            data-testid={`signal-card-review-${card.id}`}
            aria-pressed={effectiveReviewed}
            data-reviewed={effectiveReviewed ? "true" : "false"}
            disabled={!canonicalTicker}
            onClick={handleToggleReviewed}
            aria-label={
              effectiveReviewed
                ? `Unmark ${card.ticker} reviewed today`
                : `Mark ${card.ticker} reviewed today`
            }
            title={
              effectiveReviewed
                ? `Unmark ${card.ticker} reviewed today`
                : `Mark ${card.ticker} reviewed today (syncs across Home & Watchlist)`
            }
            className={`al-print-hide print:hidden inline-flex h-[26px] min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] ${
              effectiveReviewed
                ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] hover:text-[#7c5a00] dark:hover:text-[#f5d57a]"
            }`}
          >
            {effectiveReviewed ? (
              <Check className="size-3 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2
                className="size-3 shrink-0 text-[var(--al-on-surface-muted)]"
                aria-hidden="true"
              />
            )}
            <span>{effectiveReviewed ? "Reviewed" : "Review"}</span>
          </button>
          <button
            type="button"
            data-testid={`signal-card-ask-${card.id}`}
            onClick={() =>
              openEvidenceChat({ ticker: card.ticker, cardId: card.id })
            }
            aria-label={`Ask desk about ${card.ticker} signal #${card.id}`}
            title={`Ask the Evidence Desk about ${card.ticker} (#${card.id})`}
            className="group/ask inline-flex h-[26px] min-w-0 max-w-full cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] hover:text-[#7c5a00] dark:hover:text-[#f5d57a] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <MessageSquareText
              className="size-3 shrink-0 text-[var(--al-on-surface-muted)] transition-colors group-hover/ask:text-[var(--al-gold)]"
              aria-hidden="true"
            />
            <span>Ask Desk</span>
          </button>
          {onQuickBrief ? (
            <button
              type="button"
              data-testid="signal-card-30s-btn"
              onClick={() => onQuickBrief(card.ticker)}
              aria-label={`Open 30-second instant brief for ${card.ticker}`}
              title={`Open 30s Commuter Blitz brief for ${card.ticker}`}
              className="inline-flex h-[26px] min-w-0 max-w-full cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 font-mono text-[11px] font-bold text-[#7c5a00] transition-all duration-150 hover:bg-[#fdf3d0] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#31260f] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              <Zap
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>30s</span>
            </button>
          ) : null}
          </div>
        </div>
      </div>
    </Card>
  );
}
