"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  FileCheck2,
  Layers,
  LayoutGrid,
  List,
  MessageSquareText,
  Minus,
  NotebookPen,
  Printer,
  Search,
  ShieldCheck,
  Star,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import * as api from "@/lib/api";
import type { AgentSummary, HorizonMap, Signal, SignalCard } from "@/types/api";
import { useMarket, MARKET_LABELS, type MarketId } from "@/lib/market-context";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { usePinnedTickers } from "@/lib/pinned-tickers-store";
import {
  usePortfolioState,
  type PortfolioHolding,
} from "@/lib/portfolio-store";
import {
  normalizeNoteTicker,
  useTickerNotes,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";
import { InstantThesisPulseModal } from "@/components/InstantThesisPulseModal";
import { DeskConsensusStrip, SignalCardItem, type DeskSplit } from "@/components/SignalCard";
import { canonicalizeInspectTicker } from "@/components/SignalQuickInspectDrawer";
import { TickerHoverPeek } from "@/components/TickerHoverPeek";
import { HubSubNav } from "@/components/HubSubNav";
import { RESEARCH_SUB_NAV } from "@/lib/hub-nav";
import { playDeskSound } from "@/lib/desk-audio";
import { CatalystRiskBalance, ConvictionPips } from "@/components/IntuitionSignals";
import { HorizonBadges, hasHorizonCall, stanceLabel } from "@/components/HorizonCalls";
import { openEvidenceChat } from "@/lib/chat-events";
import {
  sanitizeThesisPreview,
  stripCitationTags,
  stripInlineMarkupAndSourceTags,
} from "@/lib/citations";
import { extractThesis } from "@/lib/parse-analysis";
import {
  buildSignalTearSheetMarkdown,
  collectTearSheetSources,
  copyTextToClipboard,
} from "@/lib/tear-sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, EmptyState } from "@/components/StateMessage";
import { Pill, friendlyValidationStatus, type PillVariant } from "@/components/primitives";
import { formatClock, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const VIEW_KEY = "marketpulse-signals-view";
const DEFAULT_VISIBLE_SIGNALS = 6;

type ViewMode = "cards" | "compact";
type DirectionFilter = Signal | "";
type SortMode = "newest" | "conviction" | "evidence";
type ArchiveScope = "all" | MarketId;
type PersonalFilter = "all" | "in_book" | "pinned" | "noted";

function canonicalizeSignalTicker(raw: string): string {
  return normalizeNoteTicker(raw);
}

function formatHoldingSharesTitle(holding: PortfolioHolding): string {
  const formattedShares = Number.isInteger(holding.shares)
    ? holding.shares.toLocaleString("en-US")
    : holding.shares.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return `Held in Personal Portfolio Co-Pilot (${formattedShares} sh)`;
}

const SCOPE_OPTIONS: ReadonlyArray<{
  key: ArchiveScope;
  label: string;
  testId: string;
}> = [
  { key: "all", label: "All", testId: "signals-scope-all" },
  { key: "us", label: "US", testId: "signals-scope-us" },
  { key: "hk", label: "HKEX", testId: "signals-scope-hk" },
];

const DEFAULT_DESK_LABELS: Record<number, string> = {
  1: "Supply Chain",
  2: "Value",
  3: "Momentum",
  4: "Risk",
};

function formatCompactDeskLabel(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return "";
  return trimmed.replace(/\s+analyst$/i, "").trim() || trimmed;
}

function resolveDeskLabel(
  agentId: number | null | undefined,
  agentNameById: Map<number, string>,
): string | null {
  if (agentId == null) return null;
  const fetched = agentNameById.get(agentId);
  if (fetched && fetched.trim()) {
    return formatCompactDeskLabel(fetched);
  }
  return DEFAULT_DESK_LABELS[agentId] ?? `Desk #${agentId}`;
}

const DIRECTION_OPTIONS: Array<{
  value: DirectionFilter;
  label: string;
  icon: LucideIcon;
  accentColor?: string;
}> = [
  { value: "", label: "All", icon: Activity },
  { value: "BULLISH", label: "Bullish", icon: TrendingUp, accentColor: "var(--al-bullish)" },
  { value: "NEUTRAL", label: "Neutral", icon: Minus, accentColor: "var(--al-amber-bold)" },
  { value: "BEARISH", label: "Bearish", icon: TrendingDown, accentColor: "var(--al-bearish)" },
];

const SORT_OPTIONS: Array<{ value: SortMode; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "conviction", label: "Highest Conviction" },
  { value: "evidence", label: "Highest Evidence" },
];

const SIGNAL_VARIANT: Record<string, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "amber",
};

const SIGNAL_ICON: Record<string, LucideIcon> = {
  BULLISH: TrendingUp,
  BEARISH: TrendingDown,
  NEUTRAL: Minus,
};

const SIGNAL_STRIPE_COLOR: Record<string, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-amber-bold)",
};

// Reactive localStorage store for view preference (avoids setState-in-effect & hydration mismatch).
const viewListeners = new Set<() => void>();

function subscribeViewPreference(listener: () => void): () => void {
  viewListeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === VIEW_KEY) listener();
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    viewListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getViewSnapshot(): ViewMode {
  try {
    const stored = window.localStorage.getItem(VIEW_KEY);
    return stored === "compact" ? "compact" : "cards";
  } catch {
    return "cards";
  }
}

function getViewServerSnapshot(): ViewMode {
  return "cards";
}

function writeViewPreference(next: ViewMode): void {
  try {
    window.localStorage.setItem(VIEW_KEY, next);
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
  viewListeners.forEach((fn) => fn());
}

function normalizeEvidencePct(confidence: number | null | undefined): number | null {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) return null;
  const pct =
    confidence <= 1
      ? confidence * 100
      : confidence <= 10
        ? confidence * 10
        : confidence;
  return Math.round(Math.max(0, Math.min(100, pct)));
}

function formatLedgerScopeLabel(scope: ArchiveScope): string {
  if (scope === "all") return "All Markets";
  return scope === "hk" ? "HKEX" : "US";
}

function formatPrintScopeLabel(scope: ArchiveScope): string {
  if (scope === "all") return "All Markets";
  return scope === "hk" ? "Hong Kong (HKEX)" : "US Equities";
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function buildSignalsLedgerMarkdown(params: {
  scope: ArchiveScope;
  cards: SignalCard[];
  agentNameById: Map<number, string>;
  snapshotDate: string;
}): string {
  const { scope, cards, agentNameById, snapshotDate } = params;
  const scopeLabel = formatLedgerScopeLabel(scope);
  const countLabel = `${cards.length} ${cards.length === 1 ? "card" : "cards"}`;

  const lines: string[] = [
    `# MarketPulse Signals Ledger (${scopeLabel} · ${countLabel} · ${snapshotDate})`,
    "",
    "| Ticker | Desk | Stance | Conv. | Evidence | Catalyst | Invalidation |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const card of cards) {
    const tickerCell =
      escapeMarkdownCell(
        stripInlineMarkupAndSourceTags(card.ticker).toUpperCase(),
      ) || "—";
    const rawDesk = resolveDeskLabel(card.agent_id, agentNameById);
    const deskCell =
      escapeMarkdownCell(stripInlineMarkupAndSourceTags(rawDesk)) || "—";
    const stanceCell =
      escapeMarkdownCell(
        stripInlineMarkupAndSourceTags(card.signal).toUpperCase(),
      ) || "—";
    const convCell =
      card.conviction_stated !== false &&
      typeof card.conviction === "number" &&
      Number.isFinite(card.conviction)
        ? `${Math.round(card.conviction)}/5`
        : "—";
    const evidencePct = normalizeEvidencePct(card.confidence);
    const evidenceCell = evidencePct != null ? `${evidencePct}%` : "—";
    const catalystCell =
      escapeMarkdownCell(stripInlineMarkupAndSourceTags(card.key_catalyst)) ||
      "—";
    const rawInvalidation =
      card.key_risk?.trim() || card.horizons?.short?.invalidated_if?.trim() || "";
    const invalidationCell =
      escapeMarkdownCell(stripInlineMarkupAndSourceTags(rawInvalidation)) ||
      "—";

    lines.push(
      `| ${tickerCell} | ${deskCell} | ${stanceCell} | ${convCell} | ${evidenceCell} | ${catalystCell} | ${invalidationCell} |`,
    );
  }

  lines.push("");
  lines.push(
    "> Generated by MarketPulse · Multi-desk citation-audited signals · Not financial advice.",
  );

  return lines.join("\n");
}

function buildSignalsDigestMarkdown(
  cards: SignalCard[],
  agentNameById: Map<number, string>,
  scopeLabel: string,
  filterSummary?: string | null,
): string {
  let bullish = 0;
  let neutral = 0;
  let bearish = 0;
  for (const card of cards) {
    if (card.signal === "BULLISH") bullish += 1;
    else if (card.signal === "BEARISH") bearish += 1;
    else neutral += 1;
  }

  const cleanScope = scopeLabel.trim() || "All Markets";
  const cleanFilter = (filterSummary ?? "").trim();
  const hasFilterNote =
    cleanFilter.length > 0 && cleanFilter.toLowerCase() !== "all signals";
  const heading = hasFilterNote
    ? `# MarketPulse Signal Archive Digest (${cleanScope}) — ${cleanFilter}`
    : `# MarketPulse Signal Archive Digest (${cleanScope})`;
  const countLabel = `${cards.length} ${cards.length === 1 ? "card" : "cards"}`;
  const summaryLine = `${countLabel} · ${bullish} Bullish / ${neutral} Neutral / ${bearish} Bearish`;

  const lines: string[] = [
    heading,
    "",
    summaryLine,
    "",
    "| Ticker | Desk | Signal | Conviction | Evidence | Thesis |",
    "| --- | --- | --- | --- | --- | --- |",
  ];

  for (const card of cards) {
    const tickerCell =
      escapeMarkdownCell(stripCitationTags(card.ticker).toUpperCase()) || "—";
    const rawDesk = resolveDeskLabel(card.agent_id, agentNameById);
    const deskCell = escapeMarkdownCell(stripCitationTags(rawDesk)) || "—";
    const signalCell =
      escapeMarkdownCell(stripCitationTags(card.signal).toUpperCase()) || "—";
    const convCell =
      card.conviction_stated !== false &&
      typeof card.conviction === "number" &&
      Number.isFinite(card.conviction)
        ? `${Math.round(card.conviction)}/5`
        : "—";
    const evidencePct = normalizeEvidencePct(card.confidence);
    const evidenceCell = evidencePct != null ? `${evidencePct}%` : "—";
    const rawThesis =
      card.one_line?.trim() ||
      extractThesis(card.analysis_text ?? "") ||
      card.key_catalyst?.trim() ||
      "";
    const thesisCell =
      escapeMarkdownCell(stripCitationTags(rawThesis)) || "—";

    lines.push(
      `| ${tickerCell} | ${deskCell} | ${signalCell} | ${convCell} | ${evidenceCell} | ${thesisCell} |`,
    );
  }

  return lines.join("\n");
}

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest('[contenteditable="true"], [contenteditable=""]'));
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

const QUICK_INSPECT_HORIZONS: Array<{
  key: keyof HorizonMap;
  shortCode: string;
  label: string;
}> = [
  { key: "short", shortCode: "S", label: "Short (5d)" },
  { key: "medium", shortCode: "M", label: "Medium (1–3m)" },
  { key: "long", shortCode: "L", label: "Long (6–12m)" },
];

function horizonStanceVariant(stance: string | undefined): PillVariant {
  if (stance === "BUY") return "green";
  if (stance === "AVOID") return "red";
  if (stance === "HOLD") return "amber";
  return "gray";
}

function isPageIndexBacked(card: SignalCard): boolean {
  if ((card.rag_metadata?.page_index_hits ?? 0) > 0) return true;
  if ((card.rag_metadata?.filing_hits ?? 0) > 0) return true;
  return Boolean(
    card.sources?.some(
      (s) =>
        s.retrieval_method === "page_index" ||
        s.source_type === "sec_filing" ||
        s.page_number != null ||
        Boolean(s.section_path?.trim()),
    ),
  );
}

function timestampMs(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

function effectiveConviction(card: SignalCard): number {
  if (card.conviction_stated === false) return -1;
  return typeof card.conviction === "number" && Number.isFinite(card.conviction)
    ? card.conviction
    : -1;
}

function isNewerCard(candidate: SignalCard, current: SignalCard): boolean {
  const cMs = timestampMs(candidate.created_at);
  const curMs = timestampMs(current.created_at);
  if (cMs !== curMs) return cMs > curMs;
  return candidate.id > current.id;
}

function buildDeskSplitByTicker(cards: SignalCard[]): Map<string, DeskSplit> {
  const perTicker = new Map<string, Map<string, SignalCard>>();

  for (const card of cards) {
    const tickerKey = card.ticker.trim().toUpperCase();
    if (!tickerKey) continue;
    const slotKey = card.agent_id != null ? `agent:${card.agent_id}` : "default";

    let byAgent = perTicker.get(tickerKey);
    if (!byAgent) {
      byAgent = new Map([[slotKey, card]]);
      perTicker.set(tickerKey, byAgent);
      continue;
    }

    const existing = byAgent.get(slotKey);
    if (!existing || isNewerCard(card, existing)) {
      byAgent.set(slotKey, card);
    }
  }

  const result = new Map<string, DeskSplit>();
  for (const [tickerKey, byAgent] of perTicker.entries()) {
    let bullish = 0;
    let neutral = 0;
    let bearish = 0;
    for (const card of byAgent.values()) {
      if (card.signal === "BULLISH") bullish += 1;
      else if (card.signal === "BEARISH") bearish += 1;
      else neutral += 1;
    }
    result.set(tickerKey, { bullish, neutral, bearish });
  }

  return result;
}

function CardSkeleton() {
  return (
    <div className="rounded-xl border border-border p-4 space-y-3">
      <Skeleton className="h-5 w-20" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  );
}

function SignalsScopeToggle({
  activeScope,
  onChange,
}: {
  activeScope: ArchiveScope;
  onChange: (next: ArchiveScope) => void;
}) {
  return (
    <div
      data-testid="signals-market-scope"
      role="group"
      aria-label="Filter signals by market scope"
      className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-0.5"
    >
      {SCOPE_OPTIONS.map((option) => {
        const active = activeScope === option.key;
        return (
          <button
            key={option.key}
            type="button"
            data-testid={option.testId}
            aria-pressed={active}
            data-active={active ? "true" : "false"}
            onClick={() => onChange(option.key)}
            className={
              active
                ? "cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                : "cursor-pointer rounded-full border border-transparent px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            }
            style={
              active
                ? {
                    color: "var(--al-gold)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                    background:
                      "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
                  }
                : undefined
            }
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function formatRowPeekDeskSummary(
  deskLabel: string,
  deskSplit?: DeskSplit,
): string | null {
  const parts: string[] = [];
  if (deskSplit) {
    if (deskSplit.bullish > 0) parts.push(`${deskSplit.bullish} Bull`);
    if (deskSplit.neutral > 0) parts.push(`${deskSplit.neutral} Hold`);
    if (deskSplit.bearish > 0) parts.push(`${deskSplit.bearish} Bear`);
  }
  const splitSummary = parts.length > 0 ? parts.join(" · ") : null;
  if (deskLabel && splitSummary) {
    return `${deskLabel} · ${splitSummary}`;
  }
  return deskLabel || splitSummary;
}

/** Dense institutional row with specialist desk column, stripped thesis, conviction pips, horizon badges & 30s brief trigger. */
function SignalRow({
  card,
  deskSplit,
  deskLabel,
  reviewedToday = false,
  holding = null,
  savedNote = null,
  staggerIdx = 0,
  onQuickInspect,
  onQuickBrief,
  keyboardFocused = false,
  rowRef,
}: {
  card: SignalCard;
  deskSplit?: DeskSplit;
  deskLabel?: string | null;
  reviewedToday?: boolean;
  holding?: PortfolioHolding | null;
  savedNote?: TickerNoteEntry | null;
  staggerIdx?: number;
  onQuickInspect?: (card: SignalCard) => void;
  onQuickBrief?: (ticker: string) => void;
  keyboardFocused?: boolean;
  rowRef?: (el: HTMLElement | null) => void;
}) {
  const Icon = SIGNAL_ICON[card.signal] ?? Minus;
  const stripeColor = SIGNAL_STRIPE_COLOR[card.signal] ?? "var(--al-amber-bold)";
  const cleanOneLine = sanitizeThesisPreview(card.one_line, card.key_catalyst);
  const evidencePct = normalizeEvidencePct(card.confidence);
  const filingBacked = isPageIndexBacked(card);
  const cleanedDeskLabel = deskLabel?.trim() || "";
  const isInBook = holding != null;
  const showDeskSplit =
    deskSplit != null &&
    deskSplit.bullish + deskSplit.neutral + deskSplit.bearish >= 2;
  const peekConviction =
    card.conviction_stated !== false &&
    typeof card.conviction === "number" &&
    Number.isFinite(card.conviction)
      ? card.conviction
      : null;
  const peekDeskSummary = formatRowPeekDeskSummary(cleanedDeskLabel, deskSplit);
  const cappedStaggerIdx = Math.min(Math.max(0, staggerIdx), 8);

  return (
    <div
      data-testid={`signal-row-${card.id}`}
      className={cn(
        "al-row-interactive al-print-block al-stagger-in group relative flex min-w-0 items-center overflow-hidden rounded-xl border bg-[var(--al-surface-card)]",
        keyboardFocused && "shadow-[var(--al-shadow-hover)]",
      )}
      style={
        {
          "--stagger-idx": cappedStaggerIdx,
          borderColor: keyboardFocused
            ? "color-mix(in srgb, var(--al-gold) 60%, var(--al-outline))"
            : "var(--al-outline)",
        } as CSSProperties
      }
    >
      {/* Semantic directional hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[3px]"
        style={{ backgroundColor: stripeColor }}
      />

      <TickerHoverPeek
        ticker={card.ticker}
        signal={card.signal}
        conviction={peekConviction}
        evidenceScore={evidencePct}
        thesis={cleanOneLine || card.key_catalyst || null}
        deskSummary={peekDeskSummary}
        className="flex min-w-0 flex-1"
      >
        <Link
          ref={rowRef}
          href={`/signals/${card.id}`}
          data-testid={`signal-row-link-${card.id}`}
          data-keyboard-focused={keyboardFocused ? "true" : undefined}
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2.5 py-2.5 pl-3.5 pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            keyboardFocused && "ring-2 ring-inset ring-[var(--al-gold)]/75",
          )}
        >
        {/* Ticker + Reviewed ✓ + Desk Attribution Column + Clean Stripped Thesis */}
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:w-[206px]">
            <div className="flex min-w-0 items-center gap-1.5 pl-0.5 sm:w-[94px] sm:shrink-0">
              <span className="truncate font-mono text-sm font-extrabold tracking-tight text-[var(--al-on-surface)]">
                {card.ticker}
              </span>
              {reviewedToday ? (
                <span
                  data-testid="signal-row-reviewed-badge"
                  aria-label="Reviewed today"
                  title="Reviewed today"
                  className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] text-[10px] font-bold leading-none text-[var(--al-on-surface-muted)]"
                >
                  ✓
                </span>
              ) : null}
              {filingBacked ? (
                <span
                  title="Backed by PageIndex verified filing evidence"
                  className="inline-flex shrink-0 items-center text-[var(--al-gold)]"
                >
                  <FileCheck2 className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">PageIndex verified filing</span>
                </span>
              ) : null}
            </div>

            {cleanedDeskLabel ? (
              <span
                data-testid="signal-row-desk-badge"
                title={`Specialist desk: ${cleanedDeskLabel}`}
                className="inline-flex max-w-[104px] shrink-0 items-center truncate rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--al-on-surface)]"
              >
                {cleanedDeskLabel}
              </span>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
            <p className="min-w-0 flex-1 truncate text-xs leading-5 text-[var(--al-on-surface-muted)] sm:text-sm sm:text-[var(--al-on-surface)]">
              {cleanOneLine || (
                <span className="italic" style={{ color: "var(--al-on-surface-muted)" }}>
                  No summary
                </span>
              )}
            </p>
            {isInBook || savedNote ? (
              <span className="flex shrink-0 flex-wrap items-center gap-1.5">
                {isInBook ? (
                  <span
                    data-testid={`signals-in-book-badge-${card.id}`}
                    title={formatHoldingSharesTitle(holding)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none"
                    style={{
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 55%, var(--al-outline))",
                      backgroundColor:
                        "color-mix(in srgb, var(--al-gold) 16%, var(--al-surface-elevated))",
                      color: "var(--al-amber-fg)",
                    }}
                  >
                    <Briefcase className="size-2.5 shrink-0" aria-hidden="true" />
                    <span>In Book</span>
                  </span>
                ) : null}
                {savedNote ? (
                  <span
                    data-testid={`signals-note-badge-${card.id}`}
                    title={savedNote.note}
                    aria-label={`Private note: ${savedNote.note}`}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none"
                    style={{
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                      backgroundColor: "var(--al-gold-container)",
                      color: "var(--al-gold)",
                    }}
                  >
                    <NotebookPen className="size-2.5 shrink-0" aria-hidden="true" />
                    <span>Note</span>
                  </span>
                ) : null}
              </span>
            ) : null}
          </div>
        </div>

        {/* Right intuition cluster: Desk split · Horizons · Conviction · Evidence % · Timestamp · Signal Pill */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {showDeskSplit ? (
            <div className="hidden lg:inline-flex">
              <DeskConsensusStrip deskSplit={deskSplit} compact />
            </div>
          ) : null}

          <div className="hidden sm:inline-flex">
            <HorizonBadges horizons={card.horizons} />
          </div>

          <div className="hidden md:inline-flex">
            <ConvictionPips
              conviction={card.conviction}
              stated={card.conviction_stated}
              signal={card.signal}
              size="sm"
              showLabel={false}
            />
          </div>

          {evidencePct != null ? (
            <span
              title={`Evidence confidence ${evidencePct}%`}
              className="hidden items-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)] sm:inline-flex"
            >
              {evidencePct}% ev.
            </span>
          ) : null}

          <span
            className="hidden text-xs tabular-nums xl:inline"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {formatDateTime(card.created_at)}
          </span>

          <Pill variant={SIGNAL_VARIANT[card.signal] ?? "amber"}>
            <Icon className="size-3" aria-hidden="true" />
            {card.signal.toLowerCase()}
          </Pill>

          <ArrowUpRight
            className="hidden size-3.5 shrink-0 text-[var(--al-gold)] opacity-0 -translate-x-0.5 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 sm:inline"
            aria-hidden="true"
          />
        </div>
        </Link>
      </TickerHoverPeek>

      {onQuickInspect || onQuickBrief ? (
        <div className="flex shrink-0 items-center gap-1.5 pr-2.5">
          {onQuickInspect ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickInspect(card);
              }}
              aria-label={`Quick inspect ${card.ticker} signal #${card.id}`}
              title={`Quick inspect ${card.ticker} signal #${card.id}`}
              className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:bg-[var(--al-gold-container)]/55 hover:text-[var(--al-gold)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <Eye className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {onQuickBrief ? (
            <button
              type="button"
              data-testid="signal-row-30s-btn"
              onClick={() => onQuickBrief(card.ticker)}
              aria-label={`Open 30-second instant brief for ${card.ticker}`}
              title={`Open 30s Commuter Blitz brief for ${card.ticker}`}
              className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)]/45 bg-[var(--al-gold-container)]/35 px-2 font-mono text-[11px] font-bold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]/65 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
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
      ) : null}
    </div>
  );
}

interface SignalQuickInspectDrawerProps {
  card: SignalCard | null;
  index: number;
  total: number;
  deskSplit?: DeskSplit;
  agentName?: string | null;
  onClose: () => void;
  onStep: (delta: -1 | 1) => void;
}

function SignalQuickInspectDrawer({
  card,
  index,
  total,
  deskSplit,
  agentName,
  onClose,
  onStep,
}: SignalQuickInspectDrawerProps) {
  const isClient = useIsClient();
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const [copiedCardId, setCopiedCardId] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isOpen = card != null;

  // Lock body scroll and wire Escape / ArrowLeft / ArrowRight shortcuts while open.
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (total <= 1 || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onStep(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onStep(1);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, total, onClose, onStep]);

  const sources = useMemo(
    () => (card ? collectTearSheetSources(card) : []),
    [card],
  );

  const normalizedTicker =
    card?.ticker?.trim().toUpperCase().replace(/\s+/g, "") ?? "";
  const canonicalTicker = useMemo(
    () => canonicalizeInspectTicker(normalizedTicker),
    [normalizedTicker],
  );

  const matchingReviewedKeys = useMemo(() => {
    if (!canonicalTicker) return [] as string[];
    const matches: string[] = [];
    for (const raw of reviewedTickers) {
      if (canonicalizeInspectTicker(raw) === canonicalTicker) {
        matches.push(raw);
      }
    }
    return matches;
  }, [reviewedTickers, canonicalTicker]);

  const isReviewedToday = matchingReviewedKeys.length > 0;

  if (!card || !isClient) return null;

  const displayTicker = canonicalTicker || normalizedTicker;
  const hasTargetTicker = Boolean(displayTicker);

  const Icon = SIGNAL_ICON[card.signal] ?? Minus;
  const evidencePct = normalizeEvidencePct(card.confidence);
  const validation = friendlyValidationStatus(card.validation_score);
  const extractedThesisCandidate = extractThesis(card.analysis_text ?? "").replace(
    /^\*+(?=[A-Za-z0-9\u4e00-\u9fff][^*\n]*[:=])/,
    "",
  );
  const analysisLines = (card.analysis_text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => Boolean(line) && !/^#{1,6}\s/.test(line))
    .slice(0, 12);
  const thesis = sanitizeThesisPreview(
    extractedThesisCandidate,
    card.one_line,
    ...analysisLines,
    card.key_catalyst,
  );
  const showHorizons = hasHorizonCall(card.horizons);
  const activeHorizons = QUICK_INSPECT_HORIZONS.flatMap((entry) => {
    const call = card.horizons?.[entry.key];
    if (!call?.stance) return [];
    return [{ ...entry, call }];
  });
  const showDeskSplit =
    deskSplit != null &&
    deskSplit.bullish + deskSplit.neutral + deskSplit.bearish >= 2;
  const isCopied = copiedCardId === card.id;
  const visibleSources = sources.slice(0, 5);

  async function handleCopyBrief() {
    if (!card) return;
    const targetId = card.id;
    const markdown = buildSignalTearSheetMarkdown(card, { agentName });
    const ok = await copyTextToClipboard(markdown);
    if (ok) {
      setCopiedCardId(targetId);
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedCardId((current) => (current === targetId ? null : current));
        copyTimerRef.current = null;
      }, 2000);
    }
  }

  function handleToggleReviewed() {
    if (!card || !hasTargetTicker) return;
    if (isReviewedToday) {
      for (const key of matchingReviewedKeys) {
        toggleReviewed(key);
      }
      playDeskSound("tick");
      return;
    }
    toggleReviewed(displayTicker);
    playDeskSound("complete");
  }

  function handleAskChat() {
    if (!card) return;
    openEvidenceChat({ ticker: card.ticker, cardId: card.id });
    onClose();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end overflow-hidden bg-black/45 dark:bg-black/65"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Signal quick inspect"
        className="flex h-full w-full max-w-xl flex-col overflow-hidden border-l border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-[var(--al-shadow-premium)]"
      >
        {/* Top warm-gold hairline */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full shrink-0"
          style={{
            background:
              "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 70%, transparent 100%)",
          }}
        />

        {/* Sticky Drawer Header */}
        <div className="shrink-0 space-y-3 border-b border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-[var(--al-on-surface-muted)]">
              <span className="al-eyebrow" style={{ color: "var(--al-gold)" }}>
                Quick Inspect
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                #{card.id}
              </span>
              {agentName ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate font-medium text-[var(--al-on-surface)]">
                    {agentName}
                  </span>
                </>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {total > 1 ? (
                <div
                  role="group"
                  aria-label="Step through visible signals"
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1 py-0.5"
                >
                  <button
                    type="button"
                    onClick={() => onStep(-1)}
                    aria-label="Previous signal"
                    title="Previous signal (Left arrow)"
                    className="inline-flex size-6 cursor-pointer items-center justify-center rounded-lg text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                  </button>
                  <span
                    data-testid="quick-inspect-position"
                    className="px-1 font-mono text-[11px] font-bold tabular-nums text-[var(--al-on-surface)]"
                  >
                    {index + 1} / {total}
                  </span>
                  <button
                    type="button"
                    onClick={() => onStep(1)}
                    aria-label="Next signal"
                    title="Next signal (Right arrow)"
                    className="inline-flex size-6 cursor-pointer items-center justify-center rounded-lg text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick inspect drawer"
                className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] transition-all duration-150 hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Ticker + Signal Pill + Validation + Desk Consensus */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h2 className="font-mono text-2xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
                {card.ticker}
              </h2>
              <Pill variant={SIGNAL_VARIANT[card.signal] ?? "amber"}>
                <Icon className="size-3" aria-hidden="true" />
                {card.signal.toLowerCase()}
              </Pill>
              {validation ? (
                <Pill variant={validation.variant}>{validation.label}</Pill>
              ) : null}
            </div>

            {showDeskSplit ? <DeskConsensusStrip deskSplit={deskSplit} /> : null}
          </div>

          {/* Conviction + Evidence Score + Timestamp */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="al-eyebrow">Conviction</span>
              <ConvictionPips
                conviction={card.conviction}
                stated={card.conviction_stated}
                signal={card.signal}
                size="sm"
              />
            </div>

            {evidencePct != null ? (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[var(--al-on-surface)]">
                <ShieldCheck
                  className="size-3 shrink-0"
                  style={{
                    color: evidencePct >= 70 ? "var(--al-bullish)" : "var(--al-gold)",
                  }}
                  aria-hidden="true"
                />
                <span>{evidencePct}% evidence</span>
              </div>
            ) : null}

            <span className="ml-auto text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
              {formatDateTime(card.created_at)}
            </span>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-5">
          {/* Executive Thesis Banner */}
          {thesis ? (
            <section
              aria-label="Executive thesis"
              className="al-thesis-banner min-w-0 max-w-full rounded-r-xl px-4 py-3"
            >
              <div className="al-thesis-banner-label">Executive Thesis</div>
              <p className="min-w-0 break-words [overflow-wrap:anywhere] text-sm font-semibold leading-relaxed text-[var(--al-on-surface)]">
                {thesis}
              </p>
            </section>
          ) : null}

          {/* Key Catalyst vs Invalidation Risk */}
          <CatalystRiskBalance
            catalyst={card.key_catalyst}
            risk={card.key_risk}
            className="min-w-0 max-w-full"
          />

          {/* 3-Horizon Trajectory */}
          {showHorizons && activeHorizons.length > 0 ? (
            <section
              aria-label="Multi-horizon trajectory"
              className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="al-eyebrow">Multi-Horizon Trajectory</span>
                <HorizonBadges horizons={card.horizons} />
              </div>

              <div className="space-y-2">
                {activeHorizons.map(({ key, shortCode, label, call }) => {
                  const cleanWhy = stripCitationTags(call.why);
                  const hasConv =
                    typeof call.conviction === "number" &&
                    Number.isFinite(call.conviction);
                  return (
                    <div
                      key={key}
                      className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--al-on-surface)]">
                          <span className="inline-flex size-5 items-center justify-center rounded border border-[var(--al-outline)] bg-[var(--al-surface-card)] font-mono text-[10px] font-bold">
                            {shortCode}
                          </span>
                          <span>{label}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Pill variant={horizonStanceVariant(call.stance)}>
                            {stanceLabel(call.stance)}
                          </Pill>
                          {hasConv ? (
                            <span className="font-mono text-[11px] font-bold tabular-nums text-[var(--al-on-surface-muted)]">
                              {Math.round(call.conviction as number)}/5
                            </span>
                          ) : null}
                        </div>
                      </div>
                      {cleanWhy ? (
                        <p className="mt-1.5 break-words [overflow-wrap:anywhere] text-xs leading-relaxed text-[var(--al-on-surface-muted)]">
                          {cleanWhy}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Top Grounded Citations */}
          <section
            aria-label="Grounded citations"
            className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="al-eyebrow">Top Grounded Citations</span>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                {sources.length} {sources.length === 1 ? "source" : "sources"}
              </span>
            </div>

            {visibleSources.length > 0 ? (
              <ol className="space-y-2">
                {visibleSources.map((src, idx) => {
                  const hasUrl = Boolean(src.url && /^https?:\/\//i.test(src.url));
                  return (
                    <li
                      key={`${src.title}-${src.url}-${idx}`}
                      className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="inline-flex size-5 shrink-0 items-center justify-center rounded border border-[var(--al-outline)] bg-[var(--al-surface-card)] font-mono text-[10px] font-bold tabular-nums text-[var(--al-on-surface)]">
                            {idx + 1}
                          </span>
                          <span className="min-w-0 break-words text-xs font-semibold text-[var(--al-on-surface)]">
                            {src.title}
                          </span>
                          {src.pageNumber != null ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)]/65 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[var(--al-gold)]">
                              <BookOpen className="size-2.5 shrink-0" aria-hidden="true" />
                              p. {src.pageNumber}
                            </span>
                          ) : null}
                        </div>
                        {hasUrl ? (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open external source ${src.title}`}
                            className="shrink-0 rounded-md p-1 text-[var(--al-gold)] transition-colors hover:bg-[var(--al-hover)]"
                          >
                            <ExternalLink className="size-3.5" aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>

                      {src.sectionPath ? (
                        <p
                          className="mt-1 break-words text-[11px] font-medium"
                          style={{ color: "var(--al-gold)" }}
                        >
                          {src.sectionPath}
                        </p>
                      ) : null}

                      {src.quote ? (
                        <blockquote className="mt-1.5 line-clamp-3 border-l-2 border-[var(--al-gold)]/45 pl-2.5 break-words [overflow-wrap:anywhere] text-xs leading-relaxed text-[var(--al-on-surface-muted)]">
                          &ldquo;{src.quote}&rdquo;
                        </blockquote>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-xs italic text-[var(--al-on-surface-muted)]">
                No grounded citations attached to this signal card.
              </p>
            )}
          </section>
        </div>

        {/* Sticky Action Footer */}
        <div
          data-testid="signals-drawer-footer"
          className="min-w-0 max-w-full shrink-0 border-t border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-3 sm:px-5"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyBrief}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  !isCopied &&
                    "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)]",
                )}
                style={
                  isCopied
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {isCopied ? (
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{isCopied ? "Copied brief" : "Copy Brief"}</span>
              </button>

              <button
                type="button"
                data-testid="signals-drawer-reviewed-btn"
                aria-pressed={isReviewedToday}
                data-reviewed={isReviewedToday ? "true" : "false"}
                onClick={handleToggleReviewed}
                disabled={!hasTargetTicker}
                title={
                  isReviewedToday
                    ? `${displayTicker} marked reviewed today (HKT) — click to unmark`
                    : hasTargetTicker
                      ? `Mark ${displayTicker} reviewed in today's HKT triage`
                      : "Mark reviewed"
                }
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98]",
                  "focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
                  isReviewedToday
                    ? "border-emerald-500/45 bg-emerald-50 text-emerald-800 hover:border-emerald-600/65 hover:bg-emerald-100 focus-visible:ring-emerald-500/55 dark:border-emerald-400/45 dark:bg-[#0f2922] dark:text-emerald-200 dark:hover:border-emerald-400/70 dark:hover:bg-[#14352c]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] focus-visible:ring-[var(--al-gold)]/50",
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

              <button
                type="button"
                onClick={handleAskChat}
                className="inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <MessageSquareText className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Ask Chat</span>
              </button>
            </div>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              {hasTargetTicker ? (
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(canonicalTicker || card.ticker)}`}
                  data-testid="signals-drawer-open-desk-link"
                  onClick={() => {
                    playDeskSound("tick");
                    onClose();
                  }}
                  title={`Open ${displayTicker} Decision Desk`}
                  className={cn(
                    "inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold no-underline",
                    "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
                    "transition-all duration-150 hover:border-[var(--al-gold)]/65 hover:text-[var(--al-gold)]",
                    "active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  )}
                >
                  Open Desk →
                </Link>
              ) : null}

              <Link
                href={`/signals/${card.id}`}
                className="al-gold-gradient inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-bold text-[var(--al-gold-on)] no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              >
                <span>Open Full Memo</span>
                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  );
}

export default function SignalsPage() {
  const { market } = useMarket();
  const [scopeOverride, setScopeOverride] = useState<{
    baseMarket: MarketId;
    scope: ArchiveScope;
  } | null>(null);
  const activeScope: ArchiveScope =
    scopeOverride && scopeOverride.baseMarket === market
      ? scopeOverride.scope
      : market;
  const queryMarket: MarketId | undefined =
    activeScope === "all" ? undefined : activeScope;
  const currentScopeKey = `${market}:${activeScope}`;
  const activeScopeLabel =
    activeScope === "all" ? "All Markets" : MARKET_LABELS[activeScope].short;

  const [ticker, setTicker] = useState("");
  const [signal, setSignal] = useState<DirectionFilter>("");
  const [sortBy, setSortBy] = useState<SortMode>("newest");
  const [latestPerTicker, setLatestPerTicker] = useState(false);
  const [personalFilter, setPersonalFilter] = useState<PersonalFilter>("all");
  const [unreviewedOnly, setUnreviewedOnly] = useState(false);
  const [expandedForFilter, setExpandedForFilter] = useState<string | null>(null);
  const [inspectedCardId, setInspectedCardId] = useState<number | null>(null);
  const [activeBriefTicker, setActiveBriefTicker] = useState<string | null>(null);
  const [blitzQueueOverride, setBlitzQueueOverride] = useState<string[] | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [copiedLedger, setCopiedLedger] = useState(false);
  const copyLedgerTimerRef = useRef<number | null>(null);
  const [copiedDigest, setCopiedDigest] = useState(false);
  const copyDigestTimerRef = useRef<number | null>(null);
  const cardNodeRefs = useRef<Map<number, HTMLElement>>(new Map());
  const [pageState, setPageState] = useState<{ scopeKey: string; page: number }>({
    scopeKey: currentScopeKey,
    page: 1,
  });
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const portfolioState = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();

  const holdingsByCanonicalTicker = useMemo(() => {
    const map = new Map<string, PortfolioHolding>();
    for (const holding of portfolioState.holdings) {
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const key = canonicalizeSignalTicker(holding.ticker);
      if (key && !map.has(key)) {
        map.set(key, holding);
      }
    }
    return map;
  }, [portfolioState.holdings]);

  const pinnedCanonicalSet = useMemo(() => {
    const set = new Set<string>();
    for (const sym of pinnedTickers) {
      const key = canonicalizeSignalTicker(sym);
      if (key) set.add(key);
    }
    return set;
  }, [pinnedTickers]);

  const notesByCanonicalTicker = useMemo(() => {
    const map = new Map<string, TickerNoteEntry>();
    for (const [rawKey, entry] of Object.entries(tickerNotes)) {
      if (!entry?.note?.trim()) continue;
      const key = canonicalizeSignalTicker(entry.ticker || rawKey);
      if (key && !map.has(key)) {
        map.set(key, entry);
      }
    }
    return map;
  }, [tickerNotes]);

  const reviewedCanonicalSet = useMemo(() => {
    const set = new Set<string>();
    for (const sym of reviewedTickers) {
      const key = canonicalizeSignalTicker(sym);
      if (key) set.add(key);
    }
    return set;
  }, [reviewedTickers]);

  useEffect(() => {
    return () => {
      if (copyLedgerTimerRef.current !== null) {
        window.clearTimeout(copyLedgerTimerRef.current);
        copyLedgerTimerRef.current = null;
      }
      if (copyDigestTimerRef.current !== null) {
        window.clearTimeout(copyDigestTimerRef.current);
        copyDigestTimerRef.current = null;
      }
    };
  }, []);

  const view = useSyncExternalStore(
    subscribeViewPreference,
    getViewSnapshot,
    getViewServerSnapshot,
  );

  // Automatically resets to page 1 whenever global market or local scope switches without an effect.
  const page = pageState.scopeKey === currentScopeKey ? pageState.page : 1;
  const setPage = (next: number | ((prev: number) => number)) => {
    setPageState((prev) => {
      const current = prev.scopeKey === currentScopeKey ? prev.page : 1;
      return {
        scopeKey: currentScopeKey,
        page: typeof next === "function" ? next(current) : next,
      };
    });
  };

  function handleScopeChange(nextScope: ArchiveScope) {
    if (nextScope !== activeScope) {
      playDeskSound("tick");
    }
    setScopeOverride({ baseMarket: market, scope: nextScope });
    setPageState({ scopeKey: `${market}:${nextScope}`, page: 1 });
  }

  const PAGE_SIZE = 12;

  const { data, isLoading, isError, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["signals", { ticker, signal, page, market: queryMarket ?? "all" }],
    queryFn: () =>
      api.fetchSignals({
        ticker: ticker || undefined,
        signal: signal || undefined,
        market: queryMarket,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  // Unfiltered active-scope snapshot so direction/page filters preserve true cross-desk consensus splits and 30s brief decks.
  const { data: marketSignals } = useQuery({
    queryKey: ["signals-consensus", queryMarket ?? "all"],
    queryFn: () =>
      api.fetchSignals({
        market: queryMarket,
        page: 1,
        page_size: 100,
      }),
    staleTime: 60_000,
  });

  const canFetchAgents = (() => {
    try {
      return typeof (api as Partial<typeof api>).fetchAgents === "function";
    } catch {
      return false;
    }
  })();

  const { data: agents } = useQuery({
    queryKey: ["agents"],
    queryFn: fetchAgentsSafely,
    enabled: canFetchAgents,
    staleTime: 60_000,
    retry: false,
  });

  const agentNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const agent of agents ?? []) {
      map.set(agent.id, agent.name);
    }
    return map;
  }, [agents]);

  const marketItems = marketSignals?.items;
  const pageItems = data?.items;

  const allBriefCards = useMemo(() => {
    const byId = new Map<number, SignalCard>();
    for (const card of marketItems ?? []) {
      byId.set(card.id, card);
    }
    for (const card of pageItems ?? []) {
      byId.set(card.id, card);
    }
    return Array.from(byId.values());
  }, [marketItems, pageItems]);

  const deskSplitByTicker = useMemo(() => {
    const pool = marketItems?.length
      ? [...marketItems, ...(pageItems ?? [])]
      : (pageItems ?? []);
    return buildDeskSplitByTicker(pool);
  }, [marketItems, pageItems]);

  const sortedItems = useMemo(() => {
    const raw = data?.items ?? [];
    if (raw.length <= 1) return raw;
    const copy = [...raw];
    if (sortBy === "conviction") {
      copy.sort((a, b) => {
        const convDiff = effectiveConviction(b) - effectiveConviction(a);
        if (convDiff !== 0) return convDiff;
        const evDiff = (b.confidence ?? -1) - (a.confidence ?? -1);
        if (evDiff !== 0) return evDiff;
        return timestampMs(b.created_at) - timestampMs(a.created_at);
      });
    } else if (sortBy === "evidence") {
      copy.sort((a, b) => {
        const evDiff = (b.confidence ?? -1) - (a.confidence ?? -1);
        if (evDiff !== 0) return evDiff;
        const convDiff = effectiveConviction(b) - effectiveConviction(a);
        if (convDiff !== 0) return convDiff;
        return timestampMs(b.created_at) - timestampMs(a.created_at);
      });
    } else {
      copy.sort((a, b) => {
        const tDiff = timestampMs(b.created_at) - timestampMs(a.created_at);
        return tDiff !== 0 ? tDiff : b.id - a.id;
      });
    }
    return copy;
  }, [data?.items, sortBy]);

  const uniqueTickerCount = useMemo(() => {
    const seen = new Set<string>();
    for (const card of sortedItems) {
      const sym =
        canonicalizeSignalTicker(card.ticker) || card.ticker.trim().toUpperCase();
      if (sym) seen.add(sym);
    }
    return seen.size;
  }, [sortedItems]);

  const baseItems = useMemo(() => {
    if (!latestPerTicker) return sortedItems;
    const seen = new Set<string>();
    const deduped: SignalCard[] = [];
    for (const card of sortedItems) {
      const sym =
        canonicalizeSignalTicker(card.ticker) || card.ticker.trim().toUpperCase();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      deduped.push(card);
    }
    return deduped;
  }, [sortedItems, latestPerTicker]);

  const inBookCount = useMemo(() => {
    if (holdingsByCanonicalTicker.size === 0) return 0;
    let count = 0;
    for (const card of baseItems) {
      const key = canonicalizeSignalTicker(card.ticker);
      if (key && holdingsByCanonicalTicker.has(key)) count += 1;
    }
    return count;
  }, [baseItems, holdingsByCanonicalTicker]);

  const pinnedCount = useMemo(() => {
    if (pinnedCanonicalSet.size === 0) return 0;
    let count = 0;
    for (const card of baseItems) {
      const key = canonicalizeSignalTicker(card.ticker);
      if (key && pinnedCanonicalSet.has(key)) count += 1;
    }
    return count;
  }, [baseItems, pinnedCanonicalSet]);

  const notedCount = useMemo(() => {
    if (notesByCanonicalTicker.size === 0) return 0;
    let count = 0;
    for (const card of baseItems) {
      const key = canonicalizeSignalTicker(card.ticker);
      if (key && notesByCanonicalTicker.has(key)) count += 1;
    }
    return count;
  }, [baseItems, notesByCanonicalTicker]);

  const unreviewedSignalCount = useMemo(() => {
    let count = 0;
    for (const card of baseItems) {
      const key = canonicalizeSignalTicker(card.ticker);
      if (!key || !reviewedCanonicalSet.has(key)) {
        count += 1;
      }
    }
    return count;
  }, [baseItems, reviewedCanonicalSet]);

  const effectivePersonalFilter: PersonalFilter =
    personalFilter === "in_book" && inBookCount === 0
      ? "all"
      : personalFilter === "pinned" && pinnedCount === 0
        ? "all"
        : personalFilter === "noted" && notedCount === 0
          ? "all"
          : personalFilter;

  const effectiveUnreviewedOnly = unreviewedOnly && unreviewedSignalCount > 0;

  const displayedItems = useMemo(() => {
    let items = baseItems;
    if (effectivePersonalFilter === "in_book") {
      items = items.filter((card) => {
        const key = canonicalizeSignalTicker(card.ticker);
        return Boolean(key && holdingsByCanonicalTicker.has(key));
      });
    } else if (effectivePersonalFilter === "pinned") {
      items = items.filter((card) => {
        const key = canonicalizeSignalTicker(card.ticker);
        return Boolean(key && pinnedCanonicalSet.has(key));
      });
    } else if (effectivePersonalFilter === "noted") {
      items = items.filter((card) => {
        const key = canonicalizeSignalTicker(card.ticker);
        return Boolean(key && notesByCanonicalTicker.has(key));
      });
    }
    if (effectiveUnreviewedOnly) {
      items = items.filter((card) => {
        const key = canonicalizeSignalTicker(card.ticker);
        return !key || !reviewedCanonicalSet.has(key);
      });
    }
    return items;
  }, [
    baseItems,
    effectivePersonalFilter,
    effectiveUnreviewedOnly,
    holdingsByCanonicalTicker,
    pinnedCanonicalSet,
    notesByCanonicalTicker,
    reviewedCanonicalSet,
  ]);

  const displayedUniqueTickers = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const card of displayedItems) {
      const sym =
        canonicalizeSignalTicker(card.ticker) || card.ticker.trim().toUpperCase();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      out.push(sym);
    }
    return out;
  }, [displayedItems]);

  // Derived filter-signature expansion state: automatically resets to top 6 on any filter/sort/page change with zero useEffect setState.
  const filterSignature = `${currentScopeKey}|${signal}|${ticker.trim()}|${sortBy}|${page}|${latestPerTicker ? "1" : "0"}|${effectivePersonalFilter}|${effectiveUnreviewedOnly ? "1" : "0"}`;
  const effectiveShowAll = expandedForFilter === filterSignature;
  const isSliced = displayedItems.length > DEFAULT_VISIBLE_SIGNALS;
  const visibleItems = useMemo(
    () =>
      effectiveShowAll || !isSliced
        ? displayedItems
        : displayedItems.slice(0, DEFAULT_VISIBLE_SIGNALS),
    [displayedItems, effectiveShowAll, isSliced],
  );

  const pulseStats = useMemo(() => {
    const items = displayedItems;
    let bullish = 0;
    let neutral = 0;
    let bearish = 0;
    let evSum = 0;
    let evCount = 0;
    let pageIndexBacked = 0;

    for (const card of items) {
      if (card.signal === "BULLISH") bullish += 1;
      else if (card.signal === "BEARISH") bearish += 1;
      else neutral += 1;

      const pct = normalizeEvidencePct(card.confidence);
      if (pct != null) {
        evSum += pct;
        evCount += 1;
      }

      if (isPageIndexBacked(card)) {
        pageIndexBacked += 1;
      }
    }

    const loaded = items.length;
    return {
      loaded,
      bullish,
      neutral,
      bearish,
      bullishPct: loaded > 0 ? (bullish / loaded) * 100 : 0,
      neutralPct: loaded > 0 ? (neutral / loaded) * 100 : 0,
      bearishPct: loaded > 0 ? (bearish / loaded) * 100 : 0,
      avgEvidencePct: evCount > 0 ? Math.round(evSum / evCount) : null,
      pageIndexBacked,
    };
  }, [displayedItems]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const personalFilterLabel =
    effectivePersonalFilter === "in_book"
      ? "In Book"
      : effectivePersonalFilter === "pinned"
        ? "Pinned"
        : effectivePersonalFilter === "noted"
          ? "Noted"
          : null;
  const activeResultsSummary = latestPerTicker
    ? isLoading
      ? "— latest tickers"
      : `${displayedItems.length} ${displayedItems.length === 1 ? "latest ticker" : "latest tickers"}`
    : effectivePersonalFilter !== "all" || effectiveUnreviewedOnly
      ? `${displayedItems.length} ${displayedItems.length === 1 ? "card" : "cards"}`
      : data?.total == null
        ? "— cards"
        : `${data.total} ${data.total === 1 ? "card" : "cards"}`;
  const activeFilter =
    [
      ticker || null,
      signal ? signal.toLowerCase() : null,
      latestPerTicker ? "latest/ticker" : null,
      personalFilterLabel ? personalFilterLabel.toLowerCase() : null,
      effectiveUnreviewedOnly ? "unreviewed" : null,
    ]
      .filter(Boolean)
      .join(" / ") || "All signals";
  const hasFilters = Boolean(
    ticker ||
      signal ||
      latestPerTicker ||
      effectivePersonalFilter !== "all" ||
      effectiveUnreviewedOnly,
  );
  const printDateStamp = new Date().toISOString().slice(0, 10);
  const printScopeLabel = formatPrintScopeLabel(activeScope);
  const printDirectionLabel =
    DIRECTION_OPTIONS.find((opt) => opt.value === signal)?.label ?? "All";
  const printFilterSummary =
    [
      signal ? printDirectionLabel : null,
      ticker.trim() ? `Ticker ${ticker.trim()}` : null,
      latestPerTicker ? "Latest per ticker" : null,
      personalFilterLabel,
      effectiveUnreviewedOnly ? "Unreviewed" : null,
    ]
      .filter(Boolean)
      .join(" · ") || "All signals";

  function handleClearAllFilters() {
    playDeskSound("tick");
    setTicker("");
    setSignal("");
    setLatestPerTicker(false);
    setPersonalFilter("all");
    setUnreviewedOnly(false);
    setExpandedForFilter(null);
    setPage(1);
  }

  const inspectedIndex = useMemo(() => {
    if (inspectedCardId == null) return -1;
    return visibleItems.findIndex((item) => item.id === inspectedCardId);
  }, [inspectedCardId, visibleItems]);

  const inspectedCard = inspectedIndex >= 0 ? visibleItems[inspectedIndex] : null;

  const clampedFocusedIndex =
    focusedIndex == null || visibleItems.length === 0
      ? null
      : Math.min(Math.max(focusedIndex, 0), visibleItems.length - 1);

  const setCardNodeRef = useCallback((cardId: number, el: HTMLElement | null) => {
    if (el) {
      cardNodeRefs.current.set(cardId, el);
    } else {
      cardNodeRefs.current.delete(cardId);
    }
  }, []);

  const scrollCardIntoView = useCallback((cardId: number | undefined) => {
    if (cardId == null) return;
    const el = cardNodeRefs.current.get(cardId);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, []);

  const handleQuickInspect = useCallback((card: SignalCard) => {
    setActiveBriefTicker(null);
    setBlitzQueueOverride(null);
    setInspectedCardId(card.id);
  }, []);

  const handleCloseQuickInspect = useCallback(() => {
    setInspectedCardId(null);
  }, []);

  const handleOpenQuickBrief = useCallback((rawTicker: string) => {
    const sym =
      canonicalizeSignalTicker(rawTicker) || rawTicker.trim().toUpperCase();
    if (!sym) return;
    setInspectedCardId(null);
    setBlitzQueueOverride(null);
    setActiveBriefTicker(sym);
  }, []);

  const handleBlitzFiltered = useCallback(() => {
    if (displayedUniqueTickers.length === 0) return;
    playDeskSound("tick");
    setInspectedCardId(null);
    setBlitzQueueOverride([...displayedUniqueTickers]);
    setActiveBriefTicker(displayedUniqueTickers[0]);
  }, [displayedUniqueTickers]);

  const handleCloseBriefModal = useCallback(() => {
    setActiveBriefTicker(null);
    setBlitzQueueOverride(null);
  }, []);

  function handlePrintSignals() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  async function handleCopyLedger() {
    if (displayedItems.length === 0) return;
    const snapshotDate = new Date().toISOString().slice(0, 10);
    const markdown = buildSignalsLedgerMarkdown({
      scope: activeScope,
      cards: displayedItems,
      agentNameById,
      snapshotDate,
    });
    const copied = await copyTextToClipboard(markdown);
    if (copied) {
      playDeskSound("tick");
      setCopiedLedger(true);
      if (copyLedgerTimerRef.current !== null) {
        window.clearTimeout(copyLedgerTimerRef.current);
      }
      copyLedgerTimerRef.current = window.setTimeout(() => {
        setCopiedLedger(false);
        copyLedgerTimerRef.current = null;
      }, 2000);
    }
  }

  async function handleCopyDigest() {
    if (displayedItems.length === 0) return;
    const markdown = buildSignalsDigestMarkdown(
      displayedItems,
      agentNameById,
      formatLedgerScopeLabel(activeScope),
      hasFilters ? printFilterSummary : null,
    );
    const copied = await copyTextToClipboard(markdown);
    if (copied) {
      playDeskSound("tick");
      setCopiedDigest(true);
      if (copyDigestTimerRef.current !== null) {
        window.clearTimeout(copyDigestTimerRef.current);
      }
      copyDigestTimerRef.current = window.setTimeout(() => {
        setCopiedDigest(false);
        copyDigestTimerRef.current = null;
      }, 1800);
    }
  }

  const handleStepQuickInspect = useCallback(
    (delta: -1 | 1) => {
      if (visibleItems.length <= 1 || inspectedIndex < 0) return;
      const nextIdx = (inspectedIndex + delta + visibleItems.length) % visibleItems.length;
      const nextCard = visibleItems[nextIdx];
      if (nextCard) {
        setInspectedCardId(nextCard.id);
        setFocusedIndex((prev) => (prev != null ? nextIdx : prev));
      }
    },
    [inspectedIndex, visibleItems],
  );

  // Keyboard-first analyst triage (J / K to navigate visible cards, I to quick-inspect, Escape to clear).
  useEffect(() => {
    if (inspectedCard != null || activeBriefTicker != null) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) {
        return;
      }

      if (e.key === "Escape") {
        if (clampedFocusedIndex != null) {
          e.preventDefault();
          setFocusedIndex(null);
        }
        return;
      }

      if (visibleItems.length === 0) return;

      const key = e.key.toLowerCase();
      if (key === "j") {
        e.preventDefault();
        const nextIndex =
          clampedFocusedIndex == null
            ? 0
            : Math.min(clampedFocusedIndex + 1, visibleItems.length - 1);
        setFocusedIndex(nextIndex);
        scrollCardIntoView(visibleItems[nextIndex]?.id);
      } else if (key === "k") {
        e.preventDefault();
        const prevIndex =
          clampedFocusedIndex == null
            ? 0
            : Math.max(clampedFocusedIndex - 1, 0);
        setFocusedIndex(prevIndex);
        scrollCardIntoView(visibleItems[prevIndex]?.id);
      } else if (key === "i") {
        e.preventDefault();
        const targetIndex = clampedFocusedIndex ?? 0;
        const targetCard = visibleItems[targetIndex];
        if (targetCard) {
          if (clampedFocusedIndex == null) {
            setFocusedIndex(0);
          }
          setInspectedCardId(targetCard.id);
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [inspectedCard, activeBriefTicker, clampedFocusedIndex, visibleItems, scrollCardIntoView]);

  return (
    <div className="min-w-0 max-w-full space-y-5">
      {/* Print-Only Institutional Signals Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="signals-print-masthead"
        aria-label="Signals ledger print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Multi-Desk Signals Ledger
          </div>
          <span
            suppressHydrationWarning
            className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
          >
            {printDateStamp}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Market:
            </strong>{" "}
            {printScopeLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Filters:
            </strong>{" "}
            {printFilterSummary}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Visible:
            </strong>{" "}
            {displayedItems.length}{" "}
            {displayedItems.length === 1 ? "card" : "cards"}
            {totalPages > 1 ? ` · Page ${page}/${totalPages}` : ""}
          </span>
        </div>
      </section>

      <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />

      <header className="flex min-w-0 max-w-full flex-col gap-1">
        <h1 className="text-3xl md:text-4xl">Signal Evidence Library</h1>
        <p
          data-testid="signals-header-subtitle"
          className="max-w-2xl text-sm leading-5"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          Published analyst verdicts with cited sources.
        </p>
      </header>

      {/* Live Signal Pulse Summary Strip */}
      <section
        aria-label="Live signal pulse summary"
        className="al-print-block relative overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-3 shadow-[var(--al-shadow-premium)]"
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, var(--al-gold) 30%, var(--al-gold-light) 70%, transparent 100%)",
          }}
        />

        {isLoading ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Skeleton className="h-5 w-60" />
              <div className="flex items-center gap-2">
                <Skeleton className="h-7 w-28 rounded-xl" />
                <Skeleton className="h-7 w-24 rounded-xl" />
              </div>
            </div>
            <Skeleton className="h-2.5 w-full rounded-full" />
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block size-2 rounded-full"
                    style={{
                      backgroundColor: "var(--al-gold)",
                      boxShadow: "0 0 0 3px color-mix(in srgb, var(--al-gold) 20%, transparent)",
                    }}
                    aria-hidden="true"
                  />
                  <span className="al-eyebrow">Live Signal Pulse</span>
                  <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                    · {activeScopeLabel} ·{" "}
                    {latestPerTicker
                      ? `${pulseStats.loaded} ${pulseStats.loaded === 1 ? "latest ticker" : "latest tickers"}`
                      : `${pulseStats.loaded} loaded`}
                  </span>
                </div>

                {/* Live directional legend */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                    <span
                      className="inline-block size-2 rounded-full"
                      style={{ backgroundColor: "var(--al-bullish)" }}
                      aria-hidden="true"
                    />
                    <span style={{ color: "var(--al-green-fg)" }}>
                      {pulseStats.bullish} Bullish
                    </span>
                  </span>
                  <span className="text-[var(--al-on-surface-muted)]" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                    <span
                      className="inline-block size-2 rounded-full"
                      style={{ backgroundColor: "var(--al-amber-bold)" }}
                      aria-hidden="true"
                    />
                    <span style={{ color: "var(--al-amber-fg)" }}>
                      {pulseStats.neutral} Neutral
                    </span>
                  </span>
                  <span className="text-[var(--al-on-surface-muted)]" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                    <span
                      className="inline-block size-2 rounded-full"
                      style={{ backgroundColor: "var(--al-bearish)" }}
                      aria-hidden="true"
                    />
                    <span style={{ color: "var(--al-red-fg)" }}>
                      {pulseStats.bearish} Bearish
                    </span>
                  </span>
                </div>
              </div>

              {/* Compact Avg Evidence % + Verified Filings chips */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  title="Average evidence score across loaded signals"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs"
                >
                  <ShieldCheck
                    className="size-3.5 shrink-0"
                    style={{
                      color:
                        pulseStats.avgEvidencePct != null && pulseStats.avgEvidencePct >= 70
                          ? "var(--al-bullish)"
                          : "var(--al-gold)",
                    }}
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                    Avg Evidence
                  </span>
                  <span className="font-mono text-xs font-extrabold tabular-nums text-[var(--al-on-surface)]">
                    {pulseStats.avgEvidencePct != null ? `${pulseStats.avgEvidencePct}%` : "—"}
                  </span>
                </div>

                <div
                  title={`PageIndex verified filings (${pulseStats.pageIndexBacked})`}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs"
                  style={
                    pulseStats.pageIndexBacked > 0
                      ? {
                          borderColor: "color-mix(in srgb, var(--al-gold) 35%, var(--al-outline))",
                          backgroundColor:
                            "color-mix(in srgb, var(--al-gold-container) 35%, var(--al-surface-elevated))",
                        }
                      : {
                          borderColor: "var(--al-outline)",
                          backgroundColor: "var(--al-surface-elevated)",
                        }
                  }
                >
                  <FileCheck2
                    className="size-3.5 shrink-0"
                    style={{
                      color:
                        pulseStats.pageIndexBacked > 0
                          ? "var(--al-gold)"
                          : "var(--al-on-surface-muted)",
                    }}
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                    Filings
                  </span>
                  <span className="font-mono text-xs font-extrabold tabular-nums text-[var(--al-on-surface)]">
                    {pulseStats.pageIndexBacked}
                  </span>
                </div>
              </div>
            </div>

            {/* Proportional Directional Spectrum Bar */}
            <div
              role="img"
              aria-label={`Directional spectrum: ${pulseStats.bullish} bullish, ${pulseStats.neutral} neutral, ${pulseStats.bearish} bearish`}
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)] p-[1px]"
            >
              {pulseStats.loaded > 0 ? (
                <div className="flex h-full w-full gap-[2px] overflow-hidden rounded-full">
                  {pulseStats.bullish > 0 ? (
                    <div
                      className="al-bar-fill-smooth h-full rounded-l-full first:rounded-l-full last:rounded-r-full"
                      style={{
                        width: `${pulseStats.bullishPct}%`,
                        backgroundColor: "var(--al-bullish)",
                      }}
                      title={`Bullish: ${pulseStats.bullish} (${Math.round(pulseStats.bullishPct)}%)`}
                    />
                  ) : null}
                  {pulseStats.neutral > 0 ? (
                    <div
                      className="al-bar-fill-smooth h-full first:rounded-l-full last:rounded-r-full"
                      style={{
                        width: `${pulseStats.neutralPct}%`,
                        backgroundColor: "var(--al-amber-bold)",
                      }}
                      title={`Neutral: ${pulseStats.neutral} (${Math.round(pulseStats.neutralPct)}%)`}
                    />
                  ) : null}
                  {pulseStats.bearish > 0 ? (
                    <div
                      className="al-bar-fill-smooth h-full rounded-r-full first:rounded-l-full last:rounded-r-full"
                      style={{
                        width: `${pulseStats.bearishPct}%`,
                        backgroundColor: "var(--al-bearish)",
                      }}
                      title={`Bearish: ${pulseStats.bearish} (${Math.round(pulseStats.bearishPct)}%)`}
                    />
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </section>

      {/* Tactile Filter & Sort Toolbar */}
      <section className="min-w-0 max-w-full space-y-2.5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3 shadow-[var(--al-shadow-premium)] print:hidden">
        {/* Primary filter row */}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
          {/* Ticker search with clear button */}
          <div className="relative flex max-w-full items-center">
            <Search
              className="pointer-events-none absolute left-2.5 size-3.5 text-[var(--al-on-surface-muted)]"
              aria-hidden="true"
            />
            <input
              value={ticker}
              onChange={(e) => {
                setTicker(e.target.value.toUpperCase());
                setPage(1);
              }}
              placeholder="Filter ticker…"
              aria-label="Filter signals by ticker"
              className={cn(
                "w-36 max-w-full rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] py-1.5 pl-8 text-xs font-mono font-semibold uppercase tracking-wide text-[var(--al-on-surface)] placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[var(--al-on-surface-muted)] sm:w-40",
                "transition-colors focus:border-[var(--al-gold)]/55 focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                ticker ? "pr-7" : "pr-3",
              )}
            />
            {ticker ? (
              <button
                type="button"
                onClick={() => {
                  setTicker("");
                  setPage(1);
                }}
                aria-label="Clear ticker filter"
                title="Clear ticker filter"
                className="absolute right-1.5 inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* Local Archive Scope Toggle (All / US / HKEX) */}
          <SignalsScopeToggle activeScope={activeScope} onChange={handleScopeChange} />

          {/* Directional Filter Chips */}
          <div
            role="group"
            aria-label="Filter signals by direction"
            className="flex flex-wrap items-center gap-1.5"
          >
            {DIRECTION_OPTIONS.map((opt) => {
              const active = signal === opt.value;
              const ChipIcon = opt.icon;
              return (
                <button
                  key={opt.value || "ALL"}
                  type="button"
                  onClick={() => {
                    if (opt.value !== signal) {
                      playDeskSound("tick");
                    }
                    setSignal(opt.value);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  data-active={active}
                  className="al-chip-btn"
                >
                  <ChipIcon
                    className="size-3.5 shrink-0"
                    style={!active && opt.accentColor ? { color: opt.accentColor } : undefined}
                    aria-hidden="true"
                  />
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Conditional Personal Portfolio & Pinned Quick Filters */}
          {inBookCount > 0 ? (
            <button
              type="button"
              data-testid="signals-filter-in-book"
              aria-pressed={effectivePersonalFilter === "in_book"}
              data-active={effectivePersonalFilter === "in_book"}
              title="Show only signal cards for holdings in your Personal Portfolio Co-Pilot"
              onClick={() => {
                playDeskSound("tick");
                setPersonalFilter((prev) => (prev === "in_book" ? "all" : "in_book"));
              }}
              className="al-chip-btn shrink-0 whitespace-nowrap print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              style={
                effectivePersonalFilter === "in_book"
                  ? undefined
                  : {
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                      backgroundColor:
                        "color-mix(in srgb, var(--al-gold) 10%, var(--al-surface-card))",
                      color: "var(--al-on-surface)",
                    }
              }
            >
              <Briefcase
                className="size-3.5 shrink-0"
                style={{
                  color:
                    effectivePersonalFilter === "in_book"
                      ? "currentColor"
                      : "var(--al-gold)",
                }}
                aria-hidden="true"
              />
              <span>In Book ({inBookCount})</span>
            </button>
          ) : null}

          {pinnedCount > 0 ? (
            <button
              type="button"
              data-testid="signals-filter-pinned"
              aria-pressed={effectivePersonalFilter === "pinned"}
              data-active={effectivePersonalFilter === "pinned"}
              title="Show only signal cards for your Pinned Stock Ideas"
              onClick={() => {
                playDeskSound("tick");
                setPersonalFilter((prev) => (prev === "pinned" ? "all" : "pinned"));
              }}
              className="al-chip-btn shrink-0 whitespace-nowrap print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              style={
                effectivePersonalFilter === "pinned"
                  ? undefined
                  : {
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                      backgroundColor:
                        "color-mix(in srgb, var(--al-gold) 10%, var(--al-surface-card))",
                      color: "var(--al-on-surface)",
                    }
              }
            >
              <Star
                className={cn(
                  "size-3.5 shrink-0",
                  effectivePersonalFilter === "pinned" && "fill-current",
                )}
                style={{
                  color:
                    effectivePersonalFilter === "pinned"
                      ? "currentColor"
                      : "var(--al-gold)",
                }}
                fill={effectivePersonalFilter === "pinned" ? "currentColor" : "none"}
                aria-hidden="true"
              />
              <span>Pinned ({pinnedCount})</span>
            </button>
          ) : null}

          {notedCount > 0 || effectivePersonalFilter === "noted" ? (
            <button
              type="button"
              data-testid="signals-filter-noted"
              aria-pressed={effectivePersonalFilter === "noted"}
              data-active={effectivePersonalFilter === "noted" ? "true" : "false"}
              title="Show only signal cards for tickers with saved personal notes"
              onClick={() => {
                playDeskSound("tick");
                setPersonalFilter((prev) => (prev === "noted" ? "all" : "noted"));
              }}
              className={cn(
                "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                effectivePersonalFilter === "noted"
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
              )}
            >
              <NotebookPen className="size-3 shrink-0" aria-hidden="true" />
              <span>Noted ({notedCount})</span>
            </button>
          ) : null}

          {unreviewedSignalCount > 0 ? (
            <button
              type="button"
              data-testid="signals-filter-unreviewed"
              aria-pressed={effectiveUnreviewedOnly}
              data-active={effectiveUnreviewedOnly ? "true" : "false"}
              title="Show only signal cards for tickers not yet reviewed today"
              onClick={() => {
                playDeskSound("tick");
                setUnreviewedOnly((prev) => !(prev && unreviewedSignalCount > 0));
              }}
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                effectiveUnreviewedOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
              )}
            >
              <Eye className="size-3 shrink-0" aria-hidden="true" />
              <span>Unreviewed ({unreviewedSignalCount})</span>
            </button>
          ) : null}

          {/* Card / Compact view switcher */}
          <div
            role="group"
            aria-label="Signal view mode"
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-1"
          >
            <button
              type="button"
              onClick={() => {
                if (view !== "cards") {
                  playDeskSound("tick");
                }
                writeViewPreference("cards");
              }}
              aria-pressed={view === "cards"}
              data-active={view === "cards"}
              title="Card view"
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                view === "cards"
                  ? "al-gold-gradient text-[var(--al-gold-on)]"
                  : "bg-transparent text-[var(--al-on-surface-muted)] hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)]",
              )}
            >
              <LayoutGrid className="size-3.5 shrink-0" aria-hidden="true" /> Cards
            </button>
            <button
              type="button"
              onClick={() => {
                if (view !== "compact") {
                  playDeskSound("tick");
                }
                writeViewPreference("compact");
              }}
              aria-pressed={view === "compact"}
              data-active={view === "compact"}
              title="Compact list"
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                view === "compact"
                  ? "al-gold-gradient text-[var(--al-gold-on)]"
                  : "bg-transparent text-[var(--al-on-surface-muted)] hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)]",
              )}
            >
              <List className="size-3.5 shrink-0" aria-hidden="true" /> Compact
            </button>
          </div>
        </div>

        {/* Secondary sort, de-dupe & live count row */}
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 border-t border-[var(--al-outline)]/70 pt-2.5">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Sort signals"
              className="flex flex-wrap items-center gap-1.5"
            >
              <span
                title="Sort signals"
                className="inline-flex items-center pr-0.5 text-[var(--al-gold)]"
              >
                <ArrowUpDown className="size-3.5" aria-hidden="true" />
              </span>
              {SORT_OPTIONS.map((opt) => {
                const active = sortBy === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      if (opt.value !== sortBy) {
                        playDeskSound("tick");
                      }
                      setSortBy(opt.value);
                    }}
                    aria-pressed={active}
                    data-active={active}
                    className="al-chip-btn"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="signals-dedupe-toggle"
              onClick={() => {
                playDeskSound("tick");
                setLatestPerTicker((prev) => !prev);
              }}
              aria-pressed={latestPerTicker}
              data-active={latestPerTicker}
              title="Collapse duplicate specialist cards to one lead card per unique ticker"
              className="al-chip-btn"
            >
              <Layers className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Latest per ticker ({uniqueTickerCount})</span>
            </button>

            {!isLoading && displayedUniqueTickers.length > 0 ? (
              <button
                type="button"
                data-testid="signals-blitz-filtered-btn"
                onClick={handleBlitzFiltered}
                title={`Launch 30-second instant brief queue across ${displayedUniqueTickers.length} filtered ${displayedUniqueTickers.length === 1 ? "ticker" : "tickers"}`}
                className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
              >
                <Zap className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Blitz Filtered ({displayedUniqueTickers.length})</span>
              </button>
            ) : null}

            <button
              type="button"
              data-testid="signals-copy-ledger-btn"
              onClick={handleCopyLedger}
              disabled={isLoading || displayedItems.length === 0}
              title={
                displayedItems.length === 0
                  ? "No visible signal cards to copy"
                  : `Copy ${displayedItems.length} visible ${displayedItems.length === 1 ? "signal card" : "signal cards"} as Markdown ledger`
              }
              className="al-chip-btn max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              style={
                copiedLedger
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : undefined
              }
            >
              {copiedLedger ? (
                <span>✓ Copied ledger</span>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Signals Ledger</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="signals-print-btn"
              onClick={handlePrintSignals}
              disabled={isLoading || displayedItems.length === 0}
              title={
                displayedItems.length === 0
                  ? "No visible signal cards to print"
                  : `Print or save ${displayedItems.length} visible ${displayedItems.length === 1 ? "signal card" : "signal cards"} as PDF`
              }
              className="al-chip-btn max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            >
              <Printer className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Print / PDF</span>
            </button>

            <button
              type="button"
              data-testid="signals-copy-digest-btn"
              onClick={handleCopyDigest}
              disabled={isLoading || displayedItems.length === 0}
              title={
                displayedItems.length === 0
                  ? "No visible signal cards to copy"
                  : `Copy ${displayedItems.length} visible ${displayedItems.length === 1 ? "signal card" : "signal cards"} as Markdown digest`
              }
              className="al-chip-btn max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              style={
                copiedDigest
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : undefined
              }
            >
              {copiedDigest ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copied digest</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Digest</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-[var(--al-on-surface-muted)]">
            <span
              data-testid="signals-keyboard-hint"
              title="Keyboard triage: J/K to move between cards, I to quick inspect, Esc to clear"
              className="hidden items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] lg:inline-flex"
            >
              <kbd className="font-mono text-[10px] font-bold text-[var(--al-gold)]">J/K</kbd>{" "}
              <span>move</span>{" "}
              <span aria-hidden="true">·</span>{" "}
              <kbd className="font-mono text-[10px] font-bold text-[var(--al-gold)]">I</kbd>{" "}
              <span>inspect</span>
            </span>
            <span data-testid="signals-summary-caption">
              {activeScopeLabel} · {activeResultsSummary}
              {hasFilters ? ` · ${activeFilter}` : ""}
              {totalPages > 1 ? ` · p.${page}/${totalPages}` : ""}
              {dataUpdatedAt ? (
                <span aria-live="polite"> · {formatClock(dataUpdatedAt)}</span>
              ) : null}
            </span>
            {hasFilters ? (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="cursor-pointer font-semibold text-[var(--al-gold)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Error state */}
      {isError && (
        <ErrorState
          title="Failed to load signals"
          detail={String(error)}
          onRetry={() => refetch()}
        />
      )}

      {/* Cards grid or Compact rows */}
      {view === "compact" ? (
        <div
          key={`compact:${activeScope}:${signal || "ALL"}:${latestPerTicker ? "latest" : "all"}:${effectivePersonalFilter}:${effectiveUnreviewedOnly ? "unreviewed" : "all"}:${sortBy}`}
          className="min-w-0 space-y-2"
        >
          {isLoading
            ? Array.from({ length: DEFAULT_VISIBLE_SIGNALS }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))
            : visibleItems.map((card, idx) => {
                const normalizedTicker = card.ticker.trim().toUpperCase();
                const canonicalTicker = canonicalizeSignalTicker(card.ticker);
                const holding = canonicalTicker
                  ? (holdingsByCanonicalTicker.get(canonicalTicker) ?? null)
                  : null;
                const savedNote = canonicalTicker
                  ? (notesByCanonicalTicker.get(canonicalTicker) ?? null)
                  : null;
                const isReviewedToday =
                  reviewedTickers.has(normalizedTicker) ||
                  (Boolean(canonicalTicker) &&
                    reviewedCanonicalSet.has(canonicalTicker));
                return (
                  <SignalRow
                    key={card.id}
                    card={card}
                    deskSplit={deskSplitByTicker.get(normalizedTicker)}
                    deskLabel={resolveDeskLabel(card.agent_id, agentNameById)}
                    reviewedToday={isReviewedToday}
                    holding={holding}
                    savedNote={savedNote}
                    staggerIdx={Math.min(idx, 8)}
                    onQuickInspect={handleQuickInspect}
                    onQuickBrief={handleOpenQuickBrief}
                    keyboardFocused={clampedFocusedIndex === idx}
                    rowRef={(el) => setCardNodeRef(card.id, el)}
                  />
                );
              })}
        </div>
      ) : (
        <div
          key={`cards:${activeScope}:${signal || "ALL"}:${latestPerTicker ? "latest" : "all"}:${effectivePersonalFilter}:${effectiveUnreviewedOnly ? "unreviewed" : "all"}:${sortBy}`}
          className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {isLoading
            ? Array.from({ length: DEFAULT_VISIBLE_SIGNALS }).map((_, i) => (
                <CardSkeleton key={i} />
              ))
            : visibleItems.map((card, idx) => {
                const isKeyboardFocused = clampedFocusedIndex === idx;
                const normalizedTicker = card.ticker.trim().toUpperCase();
                const canonicalTicker = canonicalizeSignalTicker(card.ticker);
                const holding = canonicalTicker
                  ? (holdingsByCanonicalTicker.get(canonicalTicker) ?? null)
                  : null;
                const savedNote = canonicalTicker
                  ? (notesByCanonicalTicker.get(canonicalTicker) ?? null)
                  : null;
                const isReviewedToday =
                  reviewedTickers.has(normalizedTicker) ||
                  (Boolean(canonicalTicker) &&
                    reviewedCanonicalSet.has(canonicalTicker));
                const hasPersonalBadges = holding != null || savedNote != null;
                const staggerIdx = Math.min(idx, 8);
                return (
                  <div
                    key={card.id}
                    ref={(el) => setCardNodeRef(card.id, el)}
                    data-testid={`signal-card-slot-${card.id}`}
                    data-keyboard-focused={isKeyboardFocused ? "true" : undefined}
                    style={{ "--stagger-idx": staggerIdx } as CSSProperties}
                    className={cn(
                      "al-print-block al-stagger-in flex h-full min-w-0 flex-col rounded-xl transition-shadow duration-150",
                      hasPersonalBadges &&
                        "overflow-hidden border border-[var(--al-outline)] bg-[var(--al-surface-card)] [&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:border-0 [&_[data-slot=card]]:ring-0",
                      isKeyboardFocused &&
                        "ring-2 ring-[var(--al-gold)]/75 shadow-[var(--al-shadow-hover)]",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <SignalCardItem
                        card={card}
                        deskSplit={deskSplitByTicker.get(normalizedTicker)}
                        deskLabel={resolveDeskLabel(card.agent_id, agentNameById)}
                        reviewedToday={isReviewedToday}
                        onQuickInspect={handleQuickInspect}
                        onQuickBrief={handleOpenQuickBrief}
                      />
                    </div>
                    {hasPersonalBadges ? (
                      <div
                        data-testid={`signals-card-personal-strip-${card.id}`}
                        className="flex min-w-0 flex-wrap items-center gap-1.5 border-t border-[var(--al-outline)]/70 bg-[var(--al-surface-elevated)] px-4 py-1.5"
                      >
                        {holding ? (
                          <span
                            data-testid={`signals-in-book-badge-${card.id}`}
                            title={formatHoldingSharesTitle(holding)}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold leading-none"
                            style={{
                              borderColor:
                                "color-mix(in srgb, var(--al-gold) 55%, var(--al-outline))",
                              backgroundColor:
                                "color-mix(in srgb, var(--al-gold) 16%, var(--al-surface-card))",
                              color: "var(--al-amber-fg)",
                            }}
                          >
                            <Briefcase className="size-2.5 shrink-0" aria-hidden="true" />
                            <span>In Book</span>
                          </span>
                        ) : null}
                        {savedNote ? (
                          <span
                            data-testid={`signals-note-badge-${card.id}`}
                            title={savedNote.note}
                            aria-label={`Private note: ${savedNote.note}`}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold leading-none"
                            style={{
                              borderColor:
                                "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                              backgroundColor: "var(--al-gold-container)",
                              color: "var(--al-gold)",
                            }}
                          >
                            <NotebookPen className="size-2.5 shrink-0" aria-hidden="true" />
                            <span>Note</span>
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
        </div>
      )}

      {/* Smart default pagination slice footer bar */}
      {!isLoading && isSliced ? (
        <div
          data-testid="signals-pagination-slice-bar"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--al-gold)]/55 bg-[var(--al-surface-card)] px-4 py-2.5 text-xs shadow-[var(--al-shadow-premium)]"
        >
          <span
            data-testid="signals-slice-count"
            className="min-w-0 font-mono font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
          >
            Showing{" "}
            <strong className="font-bold text-[var(--al-on-surface)]">
              {visibleItems.length}
            </strong>{" "}
            of{" "}
            <strong className="font-bold text-[var(--al-on-surface)]">
              {displayedItems.length}
            </strong>
          </span>

          <button
            type="button"
            data-testid="signals-toggle-all-cards"
            aria-expanded={effectiveShowAll}
            data-expanded={effectiveShowAll ? "true" : "false"}
            onClick={() => {
              playDeskSound("tick");
              setExpandedForFilter((prev) =>
                prev === filterSignature ? null : filterSignature,
              );
            }}
            className="inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
          >
            <span>
              {effectiveShowAll
                ? `Show top ${DEFAULT_VISIBLE_SIGNALS}`
                : `Show all ${displayedItems.length} cards`}
            </span>
          </button>
        </div>
      ) : null}

      <SignalQuickInspectDrawer
        card={inspectedCard}
        index={inspectedIndex}
        total={visibleItems.length}
        deskSplit={
          inspectedCard
            ? deskSplitByTicker.get(inspectedCard.ticker.trim().toUpperCase())
            : undefined
        }
        agentName={
          inspectedCard?.agent_id != null
            ? (agentNameById.get(inspectedCard.agent_id) ??
                resolveDeskLabel(inspectedCard.agent_id, agentNameById))
            : null
        }
        onClose={handleCloseQuickInspect}
        onStep={handleStepQuickInspect}
      />

      <InstantThesisPulseModal
        ticker={activeBriefTicker}
        cards={allBriefCards}
        agentNames={agentNameById.size > 0 ? agentNameById : undefined}
        tickerQueue={blitzQueueOverride ?? displayedUniqueTickers}
        reviewedTickers={reviewedCanonicalSet}
        onToggleReviewed={toggleReviewed}
        onNavigateTicker={(next) =>
          setActiveBriefTicker(
            canonicalizeSignalTicker(next) || next.trim().toUpperCase(),
          )
        }
        onClose={handleCloseBriefModal}
      />

      {!isLoading && displayedItems.length === 0 && (
        <EmptyState
          title="No signal cards match this filter"
          detail="Run Decision Desk or clear filters."
          action={
            hasFilters ? (
              <button
                type="button"
                data-testid="signals-clear-filters-btn"
                onClick={handleClearAllFilters}
                className="al-chip-btn print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              >
                Clear filters
              </button>
            ) : undefined
          }
        />
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2 print:hidden">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="al-chip-btn disabled:pointer-events-none disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="text-xs font-medium tabular-nums text-[var(--al-on-surface-muted)]">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="al-chip-btn disabled:pointer-events-none disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
