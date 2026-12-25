"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  MessageSquareText,
  Minus,
  NotebookPen,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import { Pill, type PillVariant } from "@/components/primitives";
import { openEvidenceChat } from "@/lib/chat-events";
import { sanitizeThesisPreview, stripCitationTags } from "@/lib/citations";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export interface AnalystDebateItem {
  agent_id?: number | null;
  agent_name: string;
  signal: string;
  conviction?: number | null;
  one_line?: string | null;
  key_catalyst?: string | null;
  card_id?: number | null;
}

export interface AnalystDebateStripProps {
  analysts: AnalystDebateItem[];
  agreement?: string;
  dissent?: string;
  ticker?: string;
  className?: string;
}

export interface AnalystDebateExportOptions {
  ticker?: string;
  agreement?: string;
  dissent?: string;
}

export type DebateAnalystSortMode = "default" | "conviction" | "dissent";

type NormalizedSignal = "BULLISH" | "BEARISH" | "NEUTRAL";
type StanceFilter = "ALL" | NormalizedSignal;

interface DebateTally {
  bullish: number;
  bearish: number;
  neutral: number;
  bullWeight: number;
  bearWeight: number;
  total: number;
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function normalizeSignal(raw: string | null | undefined): NormalizedSignal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function numericConviction(conviction: number | null | undefined): number {
  if (typeof conviction !== "number" || !Number.isFinite(conviction)) return 0;
  return Math.max(0, Math.min(5, Math.round(conviction)));
}

function sortableConviction(conviction: number | null | undefined): number {
  if (typeof conviction !== "number" || !Number.isFinite(conviction)) return -1;
  return numericConviction(conviction);
}

function computeDebateTally(analysts: readonly AnalystDebateItem[]): DebateTally {
  let bullish = 0;
  let bearish = 0;
  let neutral = 0;
  let bullWeight = 0;
  let bearWeight = 0;
  for (const a of analysts) {
    const sig = normalizeSignal(a.signal);
    const weight = numericConviction(a.conviction);
    if (sig === "BULLISH") {
      bullish += 1;
      bullWeight += weight;
    } else if (sig === "BEARISH") {
      bearish += 1;
      bearWeight += weight;
    } else {
      neutral += 1;
    }
  }
  return { bullish, bearish, neutral, bullWeight, bearWeight, total: analysts.length };
}

function cleanDissentText(dissent: string | null | undefined): string {
  return collapseWhitespace(stripCitationTags(dissent)).replace(
    /([.!?])\s+([—–])/g,
    " $2",
  );
}

function shortDeskLabel(analyst: AnalystDebateItem): string {
  const role = analystRoleMeta(analyst.agent_name);
  return role.shortRole === "Specialist" && analyst.agent_name.trim()
    ? analyst.agent_name.trim()
    : role.shortRole;
}

function formatDeskCompact(analyst: AnalystDebateItem): string {
  const desk = shortDeskLabel(analyst);
  const hasConv =
    typeof analyst.conviction === "number" && Number.isFinite(analyst.conviction);
  return hasConv ? `${desk} (${numericConviction(analyst.conviction)}/5)` : desk;
}

function unquoteText(raw: string | null | undefined): string {
  return (raw ?? "")
    .trim()
    .replace(/^["“”']+/, "")
    .replace(/["“”']+$/, "")
    .trim();
}

function resolveAnalystThesis(analyst: AnalystDebateItem): string {
  return sanitizeThesisPreview(analyst.one_line, analyst.key_catalyst);
}

function pickStrongestOverall(
  analysts: AnalystDebateItem[],
): AnalystDebateItem | null {
  let best: AnalystDebateItem | null = null;
  let bestConv = -1;
  let bestHasThesis = false;
  for (const analyst of analysts) {
    const hasConv =
      typeof analyst.conviction === "number" && Number.isFinite(analyst.conviction);
    const conv = hasConv ? numericConviction(analyst.conviction) : -1;
    const hasThesis = Boolean(resolveAnalystThesis(analyst));
    if (
      best === null ||
      conv > bestConv ||
      (conv === bestConv && hasThesis && !bestHasThesis)
    ) {
      best = analyst;
      bestConv = conv;
      bestHasThesis = hasThesis;
    }
  }
  return best;
}

function compactConvictionLeanLabel(
  bullWeight: number,
  bearWeight: number,
  bullishCount: number,
  bearishCount: number,
): string {
  const net = bullWeight - bearWeight;
  if (net > 0) return `Net +${net} Bullish`;
  if (net < 0) return `Net ${net} Bearish`;
  if (bullishCount === 0 && bearishCount === 0) return "Neutral Balance";
  return "Evenly Contested";
}

function truncateToNoteLimit(
  raw: string,
  maxLength = TICKER_NOTE_MAX_LENGTH,
): string {
  const collapsed = collapseWhitespace(raw);
  if (collapsed.length <= maxLength) return collapsed;
  const budget = Math.max(1, maxLength - 1);
  return `${collapsed.slice(0, budget).trimEnd()}…`;
}

function pickStrongestBySignal(
  analysts: AnalystDebateItem[],
  target: "BULLISH" | "BEARISH",
): AnalystDebateItem | null {
  let best: AnalystDebateItem | null = null;
  let bestConv = -1;
  let bestHasThesis = false;
  for (const analyst of analysts) {
    if (normalizeSignal(analyst.signal) !== target) continue;
    const hasConv =
      typeof analyst.conviction === "number" && Number.isFinite(analyst.conviction);
    const conv = hasConv ? numericConviction(analyst.conviction) : -1;
    const hasThesis = Boolean(resolveAnalystThesis(analyst));
    if (
      best === null ||
      conv > bestConv ||
      (conv === bestConv && hasThesis && !bestHasThesis)
    ) {
      best = analyst;
      bestConv = conv;
      bestHasThesis = hasThesis;
    }
  }
  return best;
}

function formatClashHeader(
  side: "bull" | "bear",
  analyst: AnalystDebateItem,
): string {
  const deskLabel = shortDeskLabel(analyst);
  const hasConv =
    typeof analyst.conviction === "number" && Number.isFinite(analyst.conviction);
  const prefix = side === "bull" ? "Strongest Bull Case" : "Strongest Bear Case";
  return hasConv
    ? `${prefix} · ${deskLabel} · ${numericConviction(analyst.conviction)}/5`
    : `${prefix} · ${deskLabel}`;
}

function formatClashQuote(
  raw: string | null | undefined,
  fallback?: string | null | undefined,
): string | null {
  const cleaned = sanitizeThesisPreview(
    unquoteText(raw),
    unquoteText(fallback),
  )
    .replace(/^["“”']+/, "")
    .replace(/["“”']+$/, "")
    .trim();
  return cleaned ? `“${cleaned}”` : null;
}

function ClashCaseSide({
  side,
  analyst,
}: {
  side: "bull" | "bear";
  analyst: AnalystDebateItem;
}) {
  const isBull = side === "bull";
  const Icon = isBull ? TrendingUp : TrendingDown;
  const header = formatClashHeader(side, analyst);
  const quote = formatClashQuote(analyst.one_line, analyst.key_catalyst);
  const hasLink = analyst.card_id != null;

  const sideClass = cn(
    "group relative flex min-w-0 flex-col justify-between gap-1.5 px-3.5 py-2.5 transition-colors duration-150",
    isBull ? "border-l-[3px]" : "border-r-[3px]",
    hasLink &&
      "cursor-pointer hover:bg-[var(--al-surface-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--al-gold)]/50",
  );

  const sideStyle: React.CSSProperties = isBull
    ? {
        borderLeftColor: "var(--al-bullish)",
        background:
          "linear-gradient(90deg, color-mix(in srgb, var(--al-green-bg) 32%, transparent) 0%, transparent 72%)",
      }
    : {
        borderRightColor: "var(--al-bearish)",
        background:
          "linear-gradient(270deg, color-mix(in srgb, var(--al-red-bg) 32%, transparent) 0%, transparent 72%)",
      };

  const inner = (
    <>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span
          className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-bold leading-snug tracking-tight"
          style={{ color: isBull ? "var(--al-green-fg)" : "var(--al-red-fg)" }}
        >
          <Icon
            className="size-3.5 shrink-0"
            style={{ color: isBull ? "var(--al-bullish)" : "var(--al-bearish)" }}
            aria-hidden
          />
          <span className="min-w-0 break-words">{header}</span>
        </span>
        {hasLink ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-[var(--al-gold)] opacity-80 transition-opacity group-hover:opacity-100">
            Memo
            <ArrowUpRight
              className="size-3 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "line-clamp-2 break-words text-xs leading-relaxed",
          quote
            ? "text-[var(--al-on-surface)]"
            : "italic text-[var(--al-on-surface-muted)]",
        )}
      >
        {quote ?? "No concise thesis headline provided."}
      </p>
    </>
  );

  if (hasLink) {
    return (
      <Link
        href={`/signals/${analyst.card_id}`}
        data-clash-side={side}
        className={sideClass}
        style={sideStyle}
      >
        {inner}
      </Link>
    );
  }

  return (
    <div data-clash-side={side} className={sideClass} style={sideStyle}>
      {inner}
    </div>
  );
}

function resolveMajorityPosture(
  bullish: number,
  neutral: number,
  bearish: number,
  total: number,
): NormalizedSignal | null {
  if (total < 2) return null;
  if (bullish > bearish && bullish > neutral) return "BULLISH";
  if (bearish > bullish && bearish > neutral) return "BEARISH";
  if (neutral > bullish && neutral > bearish) return "NEUTRAL";
  return null;
}

function isDissentingSignal(
  signal: NormalizedSignal,
  majorityPosture: NormalizedSignal | null,
): boolean {
  if (!majorityPosture) return false;
  if (majorityPosture === "BULLISH") return signal === "BEARISH";
  if (majorityPosture === "BEARISH") return signal === "BULLISH";
  return signal !== "NEUTRAL";
}

/**
 * Pure, non-mutating sorter for AnalystDebateStrip specialist cards.
 * - "default": preserves original input order.
 * - "conviction": ranks descending numeric conviction (missing/null = -1), tie-breaking by original index.
 * - "dissent": floats dissenting analysts relative to the full-panel majority posture first,
 *   tie-breaking by descending numeric conviction, then original index.
 */
export function sortDebateAnalysts(
  analysts: readonly AnalystDebateItem[],
  sortBy: DebateAnalystSortMode = "default",
): AnalystDebateItem[] {
  if (analysts.length <= 1 || sortBy === "default") {
    return [...analysts];
  }

  const tally = computeDebateTally(analysts);
  const majorityPosture = resolveMajorityPosture(
    tally.bullish,
    tally.neutral,
    tally.bearish,
    tally.total,
  );

  return analysts
    .map((analyst, index) => ({
      analyst,
      index,
      conviction: sortableConviction(analyst.conviction),
      dissentRank:
        sortBy === "dissent"
          ? isDissentingSignal(normalizeSignal(analyst.signal), majorityPosture)
            ? 0
            : 1
          : 0,
    }))
    .sort((a, b) => {
      if (sortBy === "dissent" && a.dissentRank !== b.dissentRank) {
        return a.dissentRank - b.dissentRank;
      }
      if (b.conviction !== a.conviction) {
        return b.conviction - a.conviction;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.analyst);
}

function convictionLeanMeta(
  bullWeight: number,
  bearWeight: number,
  bullishCount: number,
  bearishCount: number,
): {
  label: string;
  variant: PillVariant;
  icon: LucideIcon;
  tooltip: string;
} {
  const net = bullWeight - bearWeight;
  const tooltip = `Conviction-weighted net lean: Bullish (${bullWeight}) − Bearish (${bearWeight})`;

  if (net > 0) {
    return {
      label: `Net +${net} Bullish Conviction`,
      variant: "green",
      icon: TrendingUp,
      tooltip,
    };
  }
  if (net < 0) {
    return {
      label: `Net ${net} Bearish Conviction`,
      variant: "red",
      icon: TrendingDown,
      tooltip,
    };
  }
  if (bullishCount === 0 && bearishCount === 0) {
    return {
      label: "Neutral Balance",
      variant: "gray",
      icon: Minus,
      tooltip: "All specialist desks are currently neutral.",
    };
  }
  return {
    label: "Evenly Contested",
    variant: "gray",
    icon: Scale,
    tooltip,
  };
}

function analystRoleMeta(name: string): {
  shortRole: string;
  icon: LucideIcon;
  accent: string;
} {
  const lower = name.toLowerCase();
  if (lower.includes("supply")) {
    return { shortRole: "Supply Chain", icon: Workflow, accent: "var(--al-gold)" };
  }
  if (lower.includes("value")) {
    return { shortRole: "Value", icon: Scale, accent: "var(--al-on-surface-muted)" };
  }
  if (lower.includes("momentum")) {
    return { shortRole: "Momentum", icon: Activity, accent: "var(--al-on-surface-muted)" };
  }
  if (lower.includes("risk")) {
    return { shortRole: "Risk", icon: ShieldAlert, accent: "var(--al-on-surface-muted)" };
  }
  return { shortRole: "Specialist", icon: Sparkles, accent: "var(--al-gold)" };
}

function signalMeta(signal: NormalizedSignal): {
  label: string;
  pillVariant: PillVariant;
  barColor: string;
  topAccent: string;
  icon: LucideIcon;
} {
  switch (signal) {
    case "BULLISH":
      return {
        label: "BULLISH",
        pillVariant: "green",
        barColor: "var(--al-bullish)",
        topAccent: "var(--al-bullish)",
        icon: TrendingUp,
      };
    case "BEARISH":
      return {
        label: "BEARISH",
        pillVariant: "red",
        barColor: "var(--al-bearish)",
        topAccent: "var(--al-bearish)",
        icon: TrendingDown,
      };
    case "NEUTRAL":
    default:
      return {
        label: "NEUTRAL",
        pillVariant: "gray",
        barColor: "var(--al-neutral)",
        topAccent: "var(--al-outline)",
        icon: Minus,
      };
  }
}

function agreementBadge(
  agreement: string | undefined,
  bullish: number,
  bearish: number,
  neutral: number,
): { label: string; variant: PillVariant } {
  const trimmed = (agreement ?? "").trim();
  const normalized = trimmed.toLowerCase();
  if (normalized === "aligned" || normalized === "unanimous" || normalized === "consensus") {
    return { label: "Aligned", variant: "gray" };
  }
  if (normalized === "split" || normalized === "divergent" || normalized === "contested") {
    return { label: "Split Debate", variant: "amber" };
  }
  if (normalized === "mixed") {
    return { label: "Mixed Views", variant: "gray" };
  }
  if (trimmed) {
    return { label: trimmed, variant: "gray" };
  }

  const total = bullish + bearish + neutral;
  if (total === 0) return { label: "Pending", variant: "gray" };
  if (bullish === total || bearish === total || neutral === total) {
    return { label: "Aligned", variant: "gray" };
  }
  if (bullish > 0 && bearish > 0) {
    return { label: "Split Debate", variant: "amber" };
  }
  return { label: "Mixed Views", variant: "gray" };
}

function ConvictionMeter({
  conviction,
  color,
}: {
  conviction: number | null | undefined;
  color: string;
}) {
  const hasValue = typeof conviction === "number" && Number.isFinite(conviction);
  const clamped = hasValue ? Math.max(0, Math.min(5, Math.round(conviction))) : 0;

  return (
    <div className="flex items-center gap-2">
      <div
        role="meter"
        aria-label={hasValue ? `Conviction ${clamped} of 5` : "Conviction not stated"}
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={clamped}
        className="flex flex-1 items-center gap-1"
      >
        {Array.from({ length: 5 }, (_, idx) => {
          const filled = hasValue && idx < clamped;
          return (
            <span
              key={idx}
              aria-hidden
              className="h-1.5 flex-1 rounded-full transition-all duration-150"
              style={{
                background: filled ? color : "var(--al-bar-track)",
                opacity: filled ? 1 : 0.9,
              }}
            />
          );
        })}
      </div>
      <span className="tabular-nums shrink-0 font-mono text-[11px] font-bold text-[var(--al-on-surface)]">
        {hasValue ? `${clamped}/5` : "—/5"}
      </span>
    </div>
  );
}

/**
 * Builds a crisp institutional Markdown 4-Desk Debate Brief from the specialist
 * views, vote split, optional Bull vs Bear clash, and key point of tension.
 */
export function buildAnalystDebateMarkdown(
  analysts: AnalystDebateItem[],
  options?: AnalystDebateExportOptions,
): string {
  if (!analysts || analysts.length === 0) return "";

  const tally = computeDebateTally(analysts);
  const consensus = agreementBadge(
    options?.agreement,
    tally.bullish,
    tally.bearish,
    tally.neutral,
  );
  const lean = convictionLeanMeta(
    tally.bullWeight,
    tally.bearWeight,
    tally.bullish,
    tally.bearish,
  );
  const cleanTicker = (options?.ticker ?? "").trim().toUpperCase();
  const cleanDissent = cleanDissentText(options?.dissent);

  const lines: string[] = [
    `# ${cleanTicker ? `${cleanTicker} — ` : ""}Specialist Debate Matrix (${consensus.label})`,
    "",
    `Vote Split: ${tally.bullish} Bullish / ${tally.neutral} Neutral / ${tally.bearish} Bearish · ${lean.label}`,
  ];

  const topBull =
    tally.bullish > 0 ? pickStrongestBySignal(analysts, "BULLISH") : null;
  const topBear =
    tally.bearish > 0 ? pickStrongestBySignal(analysts, "BEARISH") : null;

  if (topBull && topBear) {
    const bullQuote =
      formatClashQuote(topBull.one_line, topBull.key_catalyst) ??
      "No concise thesis headline provided.";
    const bearQuote =
      formatClashQuote(topBear.one_line, topBear.key_catalyst) ??
      "No concise thesis headline provided.";
    lines.push("");
    lines.push("## Bull vs Bear Clash");
    lines.push("");
    lines.push(`- **${formatClashHeader("bull", topBull)}:** ${bullQuote}`);
    lines.push(`- **${formatClashHeader("bear", topBear)}:** ${bearQuote}`);
  }

  lines.push("");
  lines.push("## Desk Breakdown");
  lines.push("");
  for (const analyst of analysts) {
    const agentName = analyst.agent_name.trim() || "Specialist";
    const sig = normalizeSignal(analyst.signal);
    const hasConv =
      typeof analyst.conviction === "number" && Number.isFinite(analyst.conviction);
    const convText = hasConv ? `, ${numericConviction(analyst.conviction)}/5` : "";
    const cleanOneLine =
      resolveAnalystThesis(analyst) || "No thesis summary provided.";
    lines.push(`- **${agentName}** (${sig}${convText}): ${cleanOneLine}`);
  }

  if (cleanDissent) {
    lines.push("");
    lines.push("## Key Point of Tension");
    lines.push("");
    lines.push(cleanDissent);
  }

  return lines.join("\n");
}

/**
 * Builds a single-line private ticker notebook takeaway strictly capped at
 * `TICKER_NOTE_MAX_LENGTH` (200 chars), truncated cleanly with `…` if needed.
 */
export function buildAnalystDebateNoteSummary(
  analysts: AnalystDebateItem[],
  options?: AnalystDebateExportOptions,
): string {
  if (!analysts || analysts.length === 0) return "";

  const tally = computeDebateTally(analysts);
  const consensus = agreementBadge(
    options?.agreement,
    tally.bullish,
    tally.bearish,
    tally.neutral,
  );
  const compactLean = compactConvictionLeanLabel(
    tally.bullWeight,
    tally.bearWeight,
    tally.bullish,
    tally.bearish,
  );
  const prefix = `[${tally.total}-Desk Debate · ${consensus.label} · ${compactLean}]`;

  const topBull =
    tally.bullish > 0 ? pickStrongestBySignal(analysts, "BULLISH") : null;
  const topBear =
    tally.bearish > 0 ? pickStrongestBySignal(analysts, "BEARISH") : null;
  const lead = pickStrongestOverall(analysts);

  let matchup = "";
  if (topBull && topBear) {
    matchup = `Bull: ${formatDeskCompact(topBull)} vs Bear: ${formatDeskCompact(topBear)}`;
  } else if (tally.bullish > 0 && lead) {
    matchup = `${tally.bullish}/${tally.total} Bullish · Lead: ${formatDeskCompact(lead)}`;
  } else if (tally.bearish > 0 && lead) {
    matchup = `${tally.bearish}/${tally.total} Bearish · Lead: ${formatDeskCompact(lead)}`;
  } else if (lead) {
    matchup = `${tally.neutral}/${tally.total} Neutral · Lead: ${formatDeskCompact(lead)}`;
  }

  const cleanDissent = cleanDissentText(options?.dissent);
  let fallbackThesis = "";
  if (!cleanDissent) {
    const preferredOrder: Array<AnalystDebateItem | null> =
      topBull && topBear
        ? numericConviction(topBull.conviction) >= numericConviction(topBear.conviction)
          ? [topBull, topBear, ...analysts]
          : [topBear, topBull, ...analysts]
        : [lead, ...analysts];
    for (const candidate of preferredOrder) {
      if (!candidate) continue;
      const cleaned = resolveAnalystThesis(candidate);
      if (cleaned) {
        fallbackThesis = cleaned;
        break;
      }
    }
  }

  const takeaway = cleanDissent || fallbackThesis;
  const body = [matchup, takeaway].filter(Boolean).join(" — ");
  const full = body ? `${prefix} ${body}` : prefix;

  return truncateToNoteLimit(full, TICKER_NOTE_MAX_LENGTH);
}

export function AnalystDebateStrip({
  analysts,
  agreement,
  dissent,
  ticker,
  className,
}: AnalystDebateStripProps) {
  const normalizedTicker = (ticker ?? "").trim().toUpperCase();
  const scopeKey = normalizedTicker;
  const [stanceFilterState, setStanceFilterState] = React.useState<{
    scope: string;
    filter: StanceFilter;
  }>({ scope: scopeKey, filter: "ALL" });
  const [sortState, setSortState] = React.useState<{
    scope: string;
    sortBy: DebateAnalystSortMode;
  }>({ scope: scopeKey, sortBy: "default" });
  const [copiedScopeKey, setCopiedScopeKey] = React.useState<string | null>(null);
  const [savedNoteScopeKey, setSavedNoteScopeKey] = React.useState<string | null>(null);
  const copyTimerRef = React.useRef<number | null>(null);
  const saveNoteTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (saveNoteTimerRef.current != null) {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  const stanceFilter: StanceFilter =
    stanceFilterState.scope === scopeKey ? stanceFilterState.filter : "ALL";
  const requestedSortBy: DebateAnalystSortMode =
    sortState.scope === scopeKey ? sortState.sortBy : "default";
  const isCopied = copiedScopeKey === scopeKey;
  const isSavedNote = savedNoteScopeKey === scopeKey;

  const tally = React.useMemo(() => computeDebateTally(analysts), [analysts]);

  const majorityPosture = resolveMajorityPosture(
    tally.bullish,
    tally.neutral,
    tally.bearish,
    tally.total,
  );

  const showSortControls = analysts.length >= 2;
  const hasDissenters = React.useMemo(
    () =>
      analysts.some((analyst) =>
        isDissentingSignal(normalizeSignal(analyst.signal), majorityPosture),
      ),
    [analysts, majorityPosture],
  );

  const effectiveSortBy: DebateAnalystSortMode =
    !showSortControls
      ? "default"
      : requestedSortBy === "dissent" && !hasDissenters
        ? "default"
        : requestedSortBy;

  const distinctStances =
    (tally.bullish > 0 ? 1 : 0) +
    (tally.neutral > 0 ? 1 : 0) +
    (tally.bearish > 0 ? 1 : 0);
  const showStanceFilters = distinctStances >= 2;

  const activeFilter: StanceFilter =
    !showStanceFilters
      ? "ALL"
      : stanceFilter === "BULLISH" && tally.bullish === 0
        ? "ALL"
        : stanceFilter === "NEUTRAL" && tally.neutral === 0
          ? "ALL"
          : stanceFilter === "BEARISH" && tally.bearish === 0
            ? "ALL"
            : stanceFilter;

  const sortedAnalysts = React.useMemo(
    () => sortDebateAnalysts(analysts, effectiveSortBy),
    [analysts, effectiveSortBy],
  );

  const visibleAnalysts = React.useMemo(
    () =>
      activeFilter === "ALL"
        ? sortedAnalysts
        : sortedAnalysts.filter((a) => normalizeSignal(a.signal) === activeFilter),
    [sortedAnalysts, activeFilter],
  );

  const lean = convictionLeanMeta(
    tally.bullWeight,
    tally.bearWeight,
    tally.bullish,
    tally.bearish,
  );
  const LeanIcon = lean.icon;

  const consensus = agreementBadge(agreement, tally.bullish, tally.bearish, tally.neutral);
  const trimmedDissent = cleanDissentText(dissent);

  const clashPair = React.useMemo(() => {
    if (tally.bullish === 0 || tally.bearish === 0) return null;
    const topBull = pickStrongestBySignal(analysts, "BULLISH");
    const topBear = pickStrongestBySignal(analysts, "BEARISH");
    if (!topBull || !topBear) return null;
    return { topBull, topBear };
  }, [analysts, tally.bullish, tally.bearish]);

  async function handleCopyDebate() {
    const markdown = buildAnalystDebateMarkdown(analysts, {
      ticker: normalizedTicker || undefined,
      agreement,
      dissent,
    });
    if (!markdown) return;
    const copiedOk = await copyTextToClipboard(markdown);
    if (!copiedOk || !mountedRef.current) return;
    playDeskSound("tick");
    const targetScope = scopeKey;
    setCopiedScopeKey(targetScope);
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedScopeKey((current) => (current === targetScope ? null : current));
      }
      copyTimerRef.current = null;
    }, 1800);
  }

  function handleSaveToNote() {
    if (!normalizedTicker) return;
    const summary = buildAnalystDebateNoteSummary(analysts, {
      ticker: normalizedTicker,
      agreement,
      dissent,
    });
    if (!summary) return;
    const saved = saveTickerNote(normalizedTicker, summary);
    if (!saved) return;
    playDeskSound("complete");
    const targetScope = scopeKey;
    setSavedNoteScopeKey(targetScope);
    if (saveNoteTimerRef.current != null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteScopeKey((current) => (current === targetScope ? null : current));
      }
      saveNoteTimerRef.current = null;
    }, 1800);
  }

  function handleSelectStanceFilter(nextFilter: StanceFilter) {
    setStanceFilterState({ scope: scopeKey, filter: nextFilter });
    playDeskSound("tick");
  }

  function handleSelectSort(nextSort: DebateAnalystSortMode) {
    if (nextSort === effectiveSortBy) {
      if (sortState.scope !== scopeKey || sortState.sortBy !== nextSort) {
        setSortState({ scope: scopeKey, sortBy: nextSort });
      }
      return;
    }
    setSortState({ scope: scopeKey, sortBy: nextSort });
    playDeskSound("tick");
  }

  if (analysts.length === 0) {
    return (
      <section
        data-testid="analyst-debate-strip"
        aria-label="Specialist debate matrix"
        className={cn(
          "min-w-0 max-w-full rounded-2xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 text-center",
          className,
        )}
      >
        <p className="text-sm font-semibold text-[var(--al-on-surface)]">
          No specialist views yet{ticker ? ` for ${ticker}` : ""}
        </p>
        <p className="mt-1 text-xs text-[var(--al-on-surface-muted)]">
          Run the multi-analyst board to compare Supply Chain, Value, Momentum, and Risk desks side by side.
        </p>
      </section>
    );
  }

  const bullPct = tally.total > 0 ? (tally.bullish / tally.total) * 100 : 0;
  const neutralPct = tally.total > 0 ? (tally.neutral / tally.total) * 100 : 0;
  const bearPct = tally.total > 0 ? (tally.bearish / tally.total) * 100 : 0;

  const filterChips = [
    { key: "ALL" as const, label: `All (${tally.total})`, count: tally.total, dot: null },
    { key: "BULLISH" as const, label: `Bullish (${tally.bullish})`, count: tally.bullish, dot: "var(--al-bullish)" },
    { key: "NEUTRAL" as const, label: `Neutral (${tally.neutral})`, count: tally.neutral, dot: "var(--al-neutral)" },
    { key: "BEARISH" as const, label: `Bearish (${tally.bearish})`, count: tally.bearish, dot: "var(--al-bearish)" },
  ].filter((chip) => chip.key === "ALL" || chip.count > 0);

  const sortOptions: ReadonlyArray<{
    mode: DebateAnalystSortMode;
    label: string;
    testId: string;
  }> = hasDissenters
    ? [
        { mode: "default", label: "Default", testId: "debate-sort-default" },
        { mode: "conviction", label: "Conviction", testId: "debate-sort-conviction" },
        { mode: "dissent", label: "Dissent First", testId: "debate-sort-dissent" },
      ]
    : [
        { mode: "default", label: "Default", testId: "debate-sort-default" },
        { mode: "conviction", label: "Conviction", testId: "debate-sort-conviction" },
      ];

  return (
    <section
      data-testid="analyst-debate-strip"
      aria-label={ticker ? `${ticker} specialist debate matrix` : "Specialist debate matrix"}
      className={cn(
        "min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 sm:p-5",
        className,
      )}
    >
      {/* Matrix header */}
      <div className="mb-4 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] text-[var(--al-gold)]">
            <Users className="size-3.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-sm font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-base">
                Specialist Debate Matrix
              </h3>
              {ticker && (
                <span className="rounded-md border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--al-gold)]">
                  {ticker}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--al-on-surface-muted)]">
              Side-by-side conviction across {tally.total}{" "}
              {tally.total === 1 ? "specialist desk" : "specialist desks"}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <Pill variant={consensus.variant} className="normal-case">
            <CheckCircle2 className="size-3" aria-hidden />
            {consensus.label}
          </Pill>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden">
            <button
              type="button"
              data-testid="debate-copy-brief-btn"
              data-copied={isCopied ? "true" : "false"}
              onClick={() => void handleCopyDebate()}
              title={
                normalizedTicker
                  ? `Copy ${normalizedTicker} specialist debate brief as Markdown`
                  : "Copy specialist debate brief as Markdown"
              }
              className={cn(
                "al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                isCopied &&
                  "border-emerald-600/35 bg-emerald-50 text-emerald-800 hover:border-emerald-600/35 hover:bg-emerald-50 hover:text-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:bg-[#0d241b] dark:hover:text-emerald-300",
              )}
            >
              {isCopied ? (
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isCopied ? "Copied" : "Copy Debate"}</span>
            </button>

            {normalizedTicker ? (
              <button
                type="button"
                data-testid="debate-save-note-btn"
                data-saved={isSavedNote ? "true" : "false"}
                onClick={handleSaveToNote}
                title={`Save ${normalizedTicker} debate takeaway to private ticker notebook`}
                className={cn(
                  "al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  isSavedNote &&
                    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                )}
              >
                {isSavedNote ? (
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <NotebookPen
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                )}
                <span>{isSavedNote ? "Saved" : "Save to Note"}</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Controls toolbar: stance filter chips and/or specialist sort pills */}
      {(showStanceFilters || showSortControls) && (
        <div className="mb-3.5 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
          {/* Interactive stance filter chips (only when >= 2 distinct stances exist) */}
          {showStanceFilters && (
            <div
              role="group"
              aria-label="Filter specialists by stance"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
            >
              {filterChips.map((chip) => {
                const active = activeFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    aria-pressed={active}
                    data-active={active}
                    onClick={() => handleSelectStanceFilter(chip.key)}
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                      active
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    {chip.dot && (
                      <span
                        className="inline-block size-1.5 shrink-0 rounded-full"
                        style={{ background: chip.dot }}
                        aria-hidden
                      />
                    )}
                    <span className="tabular-nums">{chip.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Interactive specialist sort controls (when >= 2 analysts exist) */}
          {showSortControls && (
            <div
              data-testid="debate-sort-group"
              role="group"
              aria-label="Sort specialists"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
            >
              <span className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                Sort:
              </span>
              {sortOptions.map((option) => {
                const active = effectiveSortBy === option.mode;
                return (
                  <button
                    key={option.mode}
                    type="button"
                    data-testid={option.testId}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => handleSelectSort(option.mode)}
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                      active
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Bull vs Bear Clash comparison bar (when both Bullish & Bearish views exist) */}
      {clashPair && (
        <div
          data-testid="bull-bear-clash"
          aria-label="Bull vs Bear Clash"
          className="mb-3.5 min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-b border-[var(--al-outline)]/70 bg-[var(--al-surface-card)] px-3.5 py-1.5">
            <span className="al-eyebrow inline-flex items-center gap-1.5">
              <Scale className="size-3 text-[var(--al-gold)]" aria-hidden />
              Bull vs Bear Clash
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums font-mono text-[10px] font-semibold text-[var(--al-on-surface-muted)]">
                <span style={{ color: "var(--al-green-fg)" }}>
                  {typeof clashPair.topBull.conviction === "number" &&
                  Number.isFinite(clashPair.topBull.conviction)
                    ? `${numericConviction(clashPair.topBull.conviction)}/5`
                    : "Bull"}
                </span>
                <span className="mx-1.5 opacity-60">vs</span>
                <span style={{ color: "var(--al-red-fg)" }}>
                  {typeof clashPair.topBear.conviction === "number" &&
                  Number.isFinite(clashPair.topBear.conviction)
                    ? `${numericConviction(clashPair.topBear.conviction)}/5`
                    : "Bear"}
                </span>
              </span>
              {ticker?.trim() ? (
                <button
                  type="button"
                  onClick={() => openEvidenceChat({ ticker: ticker.trim() })}
                  title={`Interrogate ${ticker.trim()} bull vs bear clash in Evidence Chat`}
                  className={cn(
                    "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight transition-all duration-150 active:scale-[0.97] print:hidden",
                    "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
                    "hover:border-[var(--al-gold)]/60 hover:text-[var(--al-gold)]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  )}
                >
                  <MessageSquareText
                    className="size-3 shrink-0 text-[var(--al-gold)]"
                    aria-hidden
                  />
                  <span>Interrogate in Chat</span>
                </button>
              ) : null}
            </div>
          </div>
          <div className="grid grid-cols-1 divide-y divide-[var(--al-outline)]/70 md:grid-cols-2 md:divide-x md:divide-y-0">
            <ClashCaseSide side="bull" analyst={clashPair.topBull} />
            <ClashCaseSide side="bear" analyst={clashPair.topBear} />
          </div>
        </div>
      )}

      {/* 2x2 / 4-column Specialist Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {visibleAnalysts.map((analyst, index) => {
          const role = analystRoleMeta(analyst.agent_name);
          const RoleIcon = role.icon;
          const sig = normalizeSignal(analyst.signal);
          const sMeta = signalMeta(sig);
          const SigIcon = sMeta.icon;
          const isDissent = isDissentingSignal(sig, majorityPosture);
          const cardKey = `${analyst.agent_id ?? analyst.agent_name}-${index}`;
          const hasLink = analyst.card_id != null;

          const normalizedAgentName = analyst.agent_name.trim().toLowerCase();
          const isStandardRoleName =
            role.shortRole !== "Specialist" &&
            (normalizedAgentName === `${role.shortRole.toLowerCase()} analyst` ||
              normalizedAgentName === role.shortRole.toLowerCase());
          const displayTitle =
            role.shortRole === "Specialist" && analyst.agent_name.trim()
              ? analyst.agent_name.trim()
              : role.shortRole;
          const showCustomSubtitle =
            !isStandardRoleName &&
            role.shortRole !== "Specialist" &&
            Boolean(analyst.agent_name.trim());
          const cleanThesis = resolveAnalystThesis(analyst);

          const cardBody = (
            <div className="flex h-full flex-col justify-between gap-3">
              {/* Top role & signal header (stacked cleanly so titles never truncate) */}
              <div>
                <div className="flex items-center gap-2" title={analyst.agent_name}>
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
                    style={{ color: role.accent }}
                  >
                    <RoleIcon className="size-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-sm font-bold leading-snug text-[var(--al-on-surface)]">
                      {displayTitle}
                    </span>
                    {showCustomSubtitle ? (
                      <span className="block text-[10px] leading-tight text-[var(--al-on-surface-muted)]">
                        {analyst.agent_name}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Pill
                    variant={sMeta.pillVariant}
                    className="uppercase tracking-wider"
                  >
                    <SigIcon className="size-3" aria-hidden />
                    {sMeta.label}
                  </Pill>
                  {isDissent && (
                    <span
                      title={`Opposes the majority ${majorityPosture?.toLowerCase()} posture`}
                      className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                      style={{
                        borderColor: "var(--al-outline)",
                        background: "var(--al-surface-card)",
                        color: "var(--al-on-surface-muted)",
                      }}
                    >
                      <AlertTriangle
                        className="size-2.5"
                        style={{ color: "var(--al-amber-bold)" }}
                        aria-hidden
                      />
                      Dissent
                    </span>
                  )}
                </div>

                {/* Thesis quote */}
                <p
                  className={cn(
                    "mt-2.5 line-clamp-3 text-xs leading-relaxed",
                    cleanThesis
                      ? "text-[var(--al-on-surface)]"
                      : "italic text-[var(--al-on-surface-muted)]",
                  )}
                >
                  {cleanThesis || "No thesis summary provided for this pass."}
                </p>
              </div>

              {/* Conviction meter & optional memo cue */}
              <div className="space-y-2 border-t border-[var(--al-outline)]/70 pt-2.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  <span>Conviction</span>
                  {hasLink && (
                    <span className="inline-flex items-center gap-0.5 font-semibold normal-case tracking-normal text-[var(--al-gold)] opacity-85 transition-opacity group-hover:opacity-100">
                      Memo
                      <ArrowUpRight
                        className="size-3 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </span>
                  )}
                </div>
                <ConvictionMeter conviction={analyst.conviction} color={sMeta.barColor} />
              </div>
            </div>
          );

          const baseCardClass = cn(
            "group relative flex h-full flex-col overflow-hidden rounded-xl border p-3.5",
            isDissent
              ? "border-[color-mix(in_srgb,var(--al-amber-bold)_28%,var(--al-outline))] bg-[var(--al-surface-elevated)]"
              : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)]",
            "transition-all duration-150",
          );

          if (hasLink) {
            return (
              <Link
                key={cardKey}
                href={`/signals/${analyst.card_id}`}
                data-testid="debate-analyst-card"
                data-dissent={isDissent ? "true" : undefined}
                className={cn(
                  baseCardClass,
                  "cursor-pointer hover:-translate-y-0.5 hover:border-[var(--al-gold)]/45 hover:shadow-[var(--al-shadow-glass)]",
                  "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-0 top-0 opacity-80 transition-opacity group-hover:opacity-100",
                    isDissent ? "h-[3px]" : "h-[2px]",
                  )}
                  style={{ background: sMeta.topAccent }}
                />
                {cardBody}
              </Link>
            );
          }

          return (
            <article
              key={cardKey}
              data-testid="debate-analyst-card"
              data-dissent={isDissent ? "true" : undefined}
              className={cn(
                baseCardClass,
                "hover:border-[var(--al-gold)]/35",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "absolute inset-x-0 top-0 opacity-75",
                  isDissent ? "h-[3px]" : "h-[2px]",
                )}
                style={{ background: sMeta.topAccent }}
              />
              {cardBody}
            </article>
          );
        })}
      </div>

      {/* Bottom vote split & dissent callout */}
      <div className="mt-4 min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="al-eyebrow">Desk Vote Split</span>
            <Pill
              variant={lean.variant}
              title={lean.tooltip}
              className="normal-case tabular-nums"
            >
              <LeanIcon className="size-3" aria-hidden />
              {lean.label}
            </Pill>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-medium">
            <span className="inline-flex items-center gap-1.5 text-[var(--al-on-surface)]">
              <span
                className="inline-block size-2 rounded-full"
                style={{ background: "var(--al-bullish)" }}
                aria-hidden
              />
              <span className="tabular-nums font-bold">{tally.bullish}</span>
              <span className="text-[var(--al-on-surface-muted)]">Bullish</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[var(--al-on-surface)]">
              <span
                className="inline-block size-2 rounded-full"
                style={{ background: "var(--al-neutral)" }}
                aria-hidden
              />
              <span className="tabular-nums font-bold">{tally.neutral}</span>
              <span className="text-[var(--al-on-surface-muted)]">Neutral</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[var(--al-on-surface)]">
              <span
                className="inline-block size-2 rounded-full"
                style={{ background: "var(--al-bearish)" }}
                aria-hidden
              />
              <span className="tabular-nums font-bold">{tally.bearish}</span>
              <span className="text-[var(--al-on-surface-muted)]">Bearish</span>
            </span>
          </div>
        </div>

        {/* Multi-segment proportional bar */}
        <div
          role="img"
          aria-label={`Vote split: ${tally.bullish} bullish, ${tally.neutral} neutral, ${tally.bearish} bearish`}
          className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--al-bar-track)]"
        >
          {bullPct > 0 && (
            <div
              className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${bullPct}%`, background: "var(--al-bullish)" }}
            />
          )}
          {neutralPct > 0 && (
            <div
              className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${neutralPct}%`, background: "var(--al-neutral)" }}
            />
          )}
          {bearPct > 0 && (
            <div
              className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${bearPct}%`, background: "var(--al-bearish)" }}
            />
          )}
        </div>

        {/* Dissent / Tension callout */}
        {trimmedDissent && (
          <div
            className="flex items-start gap-2.5 rounded-r-xl border border-l-[2.5px] border-[var(--al-outline)] px-3 py-2 text-xs leading-relaxed"
            style={{
              borderLeftColor: "color-mix(in srgb, var(--al-amber-bold) 65%, transparent)",
              background: "var(--al-surface-card)",
            }}
          >
            <AlertTriangle
              className="mt-0.5 size-3.5 shrink-0"
              style={{ color: "var(--al-amber-bold)" }}
              aria-hidden
            />
            <div className="min-w-0">
              <span
                className="font-bold uppercase tracking-wider text-[10px]"
                style={{ color: "var(--al-amber-fg)" }}
              >
                Key Point of Tension
              </span>
              <p className="mt-0.5 text-[var(--al-on-surface)]">{trimmedDissent}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
