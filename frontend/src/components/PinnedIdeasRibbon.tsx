"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  BellRing,
  Briefcase,
  Check,
  Clock,
  Copy,
  MessageSquareText,
  NotebookPen,
  RotateCcw,
  Star,
  X,
  Zap,
} from "lucide-react";

import { openEvidenceChat } from "@/lib/chat-events";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import { useLevelAlerts } from "@/lib/level-alerts-store";
import { marketForTicker, type MarketId } from "@/lib/market-context";
import {
  clearPinnedTickers,
  normalizePinnedTicker,
  removePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  normalizeNoteTicker,
  useTickerNotes,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";
import type { Signal, SignalCard } from "@/types/api";

export interface PinnedIdeaMarkdownItem {
  ticker: string;
  signal?: string | null;
  conviction?: number | null;
  evidencePct?: number | null;
  note?: string | null;
}

export type PinnedIdeasSortMode = "pinned" | "conviction" | "alpha";

export interface SortablePinnedIdeaRow {
  ticker: string;
  conviction: number | null;
  evidencePct: number | null;
}

function safeSortMetric(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : -1;
}

/**
 * Pure, non-mutating sorter for pinned stalking ideas.
 * - `"pinned"`: preserves original input order.
 * - `"conviction"`: descending numeric conviction (null/non-finite -> -1),
 *   tie-break descending evidencePct (null/non-finite -> -1), then ascending ticker.
 * - `"alpha"`: ascending ticker A–Z via localeCompare.
 */
export function sortPinnedIdeaRows<T extends SortablePinnedIdeaRow>(
  rows: readonly T[],
  sortBy: PinnedIdeasSortMode = "pinned",
): T[] {
  const copy = [...rows];
  if (sortBy === "pinned" || copy.length <= 1) {
    return copy;
  }

  if (sortBy === "alpha") {
    return copy.sort((a, b) => a.ticker.localeCompare(b.ticker));
  }

  return copy.sort((a, b) => {
    const convDiff =
      safeSortMetric(b.conviction) - safeSortMetric(a.conviction);
    if (convDiff !== 0) return convDiff;
    const evDiff =
      safeSortMetric(b.evidencePct) - safeSortMetric(a.evidencePct);
    if (evDiff !== 0) return evDiff;
    return a.ticker.localeCompare(b.ticker);
  });
}

const PINNED_SORT_OPTIONS: readonly {
  id: PinnedIdeasSortMode;
  label: string;
  testId: string;
}[] = [
  { id: "pinned", label: "Pinned", testId: "pinned-sort-pinned" },
  { id: "conviction", label: "Conviction", testId: "pinned-sort-conviction" },
  { id: "alpha", label: "A–Z", testId: "pinned-sort-alpha" },
];

function formatIsoDate(now?: Date): string {
  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  return safeDate.toISOString().slice(0, 10);
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

/**
 * Pure Markdown exporter for pinned stalking ideas including live consensus
 * signal, conviction, evidence percentage, and saved private notes.
 */
export function buildPinnedIdeasMarkdown(
  items: readonly PinnedIdeaMarkdownItem[],
  now?: Date,
): string {
  const isoDate = formatIsoDate(now);
  const lines: string[] = [
    `# MarketPulse Stalking Ideas (${isoDate})`,
    "",
  ];

  if (items.length === 0) {
    lines.push("_No pinned ideas._");
    return lines.join("\n");
  }

  lines.push(
    `Pinned Ideas: ${items.length}`,
    "",
    "| Ticker | Signal | Conviction | Evidence | Note |",
    "| --- | --- | ---: | ---: | --- |",
  );

  for (const item of items) {
    const ticker = escapeMarkdownCell(item.ticker || "—");
    const signal =
      typeof item.signal === "string" && item.signal.trim()
        ? escapeMarkdownCell(item.signal.trim().toUpperCase())
        : "—";
    const conviction =
      typeof item.conviction === "number" &&
      Number.isFinite(item.conviction) &&
      item.conviction > 0
        ? `${item.conviction.toFixed(1)}/5`
        : "—";
    const evidence =
      typeof item.evidencePct === "number" &&
      Number.isFinite(item.evidencePct) &&
      item.evidencePct >= 0
        ? `${Math.round(item.evidencePct)}%`
        : "—";
    const note =
      typeof item.note === "string" && item.note.trim()
        ? escapeMarkdownCell(item.note)
        : "—";

    lines.push(
      `| ${ticker} | ${signal} | ${conviction} | ${evidence} | ${note} |`,
    );
  }

  return lines.join("\n");
}

export type PinnedCardsLookup =
  | ReadonlyMap<string, readonly SignalCard[]>
  | Readonly<Record<string, readonly SignalCard[]>>;

export interface PinnedIdeasRibbonProps {
  /**
   * Optional ticker -> SignalCard[] coverage lookup used to display a subtle
   * consensus stance dot and unlock the 30s quick-brief micro-button.
   */
  cardsByTicker?: PinnedCardsLookup;
  /**
   * Optional callback triggered when the user clicks the 30s micro-button on a
   * covered pinned ticker. Receives the ticker plus the ordered list of covered
   * pinned tickers so the drawer can blitz through pinned ideas.
   */
  onOpenQuickBrief?: (ticker: string, orderedTickers?: string[]) => void;
  /**
   * Optional callback fired when a user clicks a pinned ticker link (e.g. to
   * sync active market context on Home).
   */
  onSelectTicker?: (ticker: string) => void;
  className?: string;
}

const SIGNAL_DOT_COLOR: Record<Signal, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-neutral)",
};

function normalizeSignal(raw: string | null | undefined): Signal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function resolveCardsForTicker(
  cardsByTicker: PinnedCardsLookup | undefined,
  normalizedTicker: string,
): readonly SignalCard[] {
  if (!cardsByTicker || !normalizedTicker) return [];

  if (typeof (cardsByTicker as ReadonlyMap<string, readonly SignalCard[]>).get === "function") {
    const map = cardsByTicker as ReadonlyMap<string, readonly SignalCard[]>;
    const exact = map.get(normalizedTicker);
    if (Array.isArray(exact)) return exact;
    for (const [key, value] of map.entries()) {
      if (normalizePinnedTicker(key) === normalizedTicker && Array.isArray(value)) {
        return value;
      }
    }
    return [];
  }

  const record = cardsByTicker as Readonly<Record<string, readonly SignalCard[]>>;
  const exact = record[normalizedTicker];
  if (Array.isArray(exact)) return exact;
  for (const [key, value] of Object.entries(record)) {
    if (normalizePinnedTicker(key) === normalizedTicker && Array.isArray(value)) {
      return value;
    }
  }
  return [];
}

function normalizeConfidenceToPct(
  confidence: number | null | undefined,
): number | null {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) {
    return null;
  }
  if (confidence <= 1) {
    return Math.round(Math.max(0, confidence) * 100);
  }
  if (confidence <= 10) {
    return Math.round(confidence * 10);
  }
  return Math.round(Math.min(100, confidence));
}

function deriveTickerSnapshot(cards: readonly SignalCard[]): {
  consensusSignal: Signal | null;
  conviction: number | null;
  evidencePct: number | null;
} {
  if (cards.length === 0) {
    return { consensusSignal: null, conviction: null, evidencePct: null };
  }

  const sorted = [...cards].sort((a, b) => {
    const tA = Date.parse(a.created_at);
    const tB = Date.parse(b.created_at);
    if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
      return tB - tA;
    }
    return b.id - a.id;
  });

  // Deduplicate to latest card per specialist desk so repeated runs don't double-count.
  const seenAgents = new Set<number>();
  const deskCards: SignalCard[] = [];
  for (const card of sorted) {
    if (card.agent_id != null) {
      if (seenAgents.has(card.agent_id)) continue;
      seenAgents.add(card.agent_id);
    }
    deskCards.push(card);
  }

  if (deskCards.length === 0) {
    return { consensusSignal: null, conviction: null, evidencePct: null };
  }

  let bullish = 0;
  let neutral = 0;
  let bearish = 0;
  let convictionSum = 0;
  let convictionCount = 0;
  let evidenceSum = 0;
  let evidenceCount = 0;

  for (const card of deskCards) {
    const sig = normalizeSignal(card.signal);
    if (sig === "BULLISH") bullish += 1;
    else if (sig === "BEARISH") bearish += 1;
    else neutral += 1;

    if (
      card.conviction_stated !== false &&
      typeof card.conviction === "number" &&
      Number.isFinite(card.conviction) &&
      card.conviction > 0
    ) {
      convictionSum += card.conviction;
      convictionCount += 1;
    }

    const pct = normalizeConfidenceToPct(card.confidence);
    if (pct != null) {
      evidenceSum += pct;
      evidenceCount += 1;
    }
  }

  const consensusSignal: Signal =
    bullish > bearish && bullish >= neutral
      ? "BULLISH"
      : bearish > bullish && bearish >= neutral
        ? "BEARISH"
        : "NEUTRAL";

  const conviction =
    convictionCount > 0
      ? Math.round((convictionSum / convictionCount) * 10) / 10
      : null;
  const evidencePct =
    evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;

  return { consensusSignal, conviction, evidencePct };
}

type PinnedMarketFilter = "all" | MarketId;

function buildCanonicalReviewedSet(
  reviewedTickers: ReadonlySet<string>,
): ReadonlySet<string> {
  const out = new Set<string>();
  for (const raw of reviewedTickers) {
    const pinnedNorm = normalizePinnedTicker(raw);
    if (pinnedNorm) out.add(pinnedNorm);
    const canonicalNorm = normalizeNoteTicker(raw);
    if (canonicalNorm) out.add(canonicalNorm);
  }
  return out;
}

function isTickerReviewedToday(
  ticker: string,
  reviewedSet: ReadonlySet<string>,
): boolean {
  if (reviewedSet.size === 0) return false;
  const pinnedNorm = normalizePinnedTicker(ticker);
  if (pinnedNorm && reviewedSet.has(pinnedNorm)) return true;
  const canonicalNorm = normalizeNoteTicker(ticker);
  return Boolean(canonicalNorm && reviewedSet.has(canonicalNorm));
}

export function PinnedIdeasRibbon({
  cardsByTicker,
  onOpenQuickBrief,
  onSelectTicker,
  className,
}: PinnedIdeasRibbonProps) {
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();
  const portfolioState = usePortfolioState();
  const levelAlerts = useLevelAlerts();
  const { reviewedTickers } = useCommuteReviewed();
  const [marketFilter, setMarketFilter] =
    React.useState<PinnedMarketFilter>("all");
  const [notedOnly, setNotedOnly] = React.useState(false);
  const [inBookOnly, setInBookOnly] = React.useState(false);
  const [unreviewedOnly, setUnreviewedOnly] = React.useState(false);
  const [sortBy, setSortBy] = React.useState<PinnedIdeasSortMode>("pinned");
  const [copiedList, setCopiedList] = React.useState(false);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const holdingSharesByTicker = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const holding of portfolioState.holdings) {
      const sym = normalizePinnedTicker(
        normalizePortfolioTicker(holding.ticker),
      );
      if (!sym || !Number.isFinite(holding.shares) || holding.shares <= 0) {
        continue;
      }
      map.set(sym, (map.get(sym) ?? 0) + holding.shares);
    }
    return map;
  }, [portfolioState.holdings]);

  const alertCountByTicker = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const alert of levelAlerts) {
      const sym = normalizePinnedTicker(alert.ticker);
      if (!sym) continue;
      map.set(sym, (map.get(sym) ?? 0) + 1);
    }
    return map;
  }, [levelAlerts]);

  const reviewedSet = React.useMemo(
    () => buildCanonicalReviewedSet(reviewedTickers),
    [reviewedTickers],
  );

  const resolvedRows = React.useMemo(
    () =>
      pinnedTickers.map((ticker) => {
        const cards = resolveCardsForTicker(cardsByTicker, ticker);
        const snapshot = deriveTickerSnapshot(cards);
        const noteEntry =
          tickerNotes[ticker] ??
          tickerNotes[normalizeNoteTicker(ticker)] ??
          null;
        const ownedShares = holdingSharesByTicker.get(ticker) ?? null;
        const armedAlertCount = alertCountByTicker.get(ticker) ?? 0;
        const isReviewed = isTickerReviewedToday(ticker, reviewedSet);
        const market = marketForTicker(ticker);
        return {
          ticker,
          market,
          hasCoverage: cards.length > 0,
          consensusSignal: snapshot.consensusSignal,
          conviction: snapshot.conviction,
          evidencePct: snapshot.evidencePct,
          noteEntry,
          ownedShares,
          armedAlertCount,
          isReviewed,
        };
      }),
    [
      pinnedTickers,
      cardsByTicker,
      tickerNotes,
      holdingSharesByTicker,
      alertCountByTicker,
      reviewedSet,
    ],
  );

  const marketCounts = React.useMemo(() => {
    let hk = 0;
    let us = 0;
    for (const row of resolvedRows) {
      if (row.market === "hk") {
        hk += 1;
      } else {
        us += 1;
      }
    }
    return { all: resolvedRows.length, hk, us };
  }, [resolvedRows]);

  const hasBothMarkets = marketCounts.hk > 0 && marketCounts.us > 0;

  const effectiveMarketFilter: PinnedMarketFilter = !hasBothMarkets
    ? "all"
    : marketFilter === "hk" && marketCounts.hk === 0
      ? "all"
      : marketFilter === "us" && marketCounts.us === 0
        ? "all"
        : marketFilter;

  const marketScopedRows = React.useMemo(() => {
    if (effectiveMarketFilter === "all") return resolvedRows;
    return resolvedRows.filter((row) => row.market === effectiveMarketFilter);
  }, [resolvedRows, effectiveMarketFilter]);

  const notedInMarketCount = React.useMemo(
    () => marketScopedRows.filter((row) => Boolean(row.noteEntry)).length,
    [marketScopedRows],
  );

  const inBookInMarketCount = React.useMemo(
    () =>
      marketScopedRows.filter(
        (row) => row.ownedShares != null && row.ownedShares > 0,
      ).length,
    [marketScopedRows],
  );

  const unreviewedInMarketCount = React.useMemo(
    () => marketScopedRows.filter((row) => !row.isReviewed).length,
    [marketScopedRows],
  );

  const showNotedToggle =
    notedInMarketCount > 0 && notedInMarketCount < marketScopedRows.length;
  const showInBookToggle =
    inBookInMarketCount > 0 && inBookInMarketCount < marketScopedRows.length;
  const showUnreviewedToggle =
    unreviewedInMarketCount > 0 &&
    unreviewedInMarketCount < marketScopedRows.length;

  const effectiveNotedOnly = notedOnly && showNotedToggle;
  const effectiveInBookOnly = inBookOnly && showInBookToggle;
  const effectiveUnreviewedOnly = unreviewedOnly && showUnreviewedToggle;

  const hasAttributeToggles =
    showNotedToggle || showInBookToggle || showUnreviewedToggle;
  const showFilterBar = hasBothMarkets || hasAttributeToggles;

  const filteredRows = React.useMemo(() => {
    if (
      !effectiveNotedOnly &&
      !effectiveInBookOnly &&
      !effectiveUnreviewedOnly
    ) {
      return marketScopedRows;
    }
    return marketScopedRows.filter((row) => {
      if (effectiveNotedOnly && !row.noteEntry) return false;
      if (
        effectiveInBookOnly &&
        !(row.ownedShares != null && row.ownedShares > 0)
      ) {
        return false;
      }
      if (effectiveUnreviewedOnly && row.isReviewed) return false;
      return true;
    });
  }, [
    marketScopedRows,
    effectiveNotedOnly,
    effectiveInBookOnly,
    effectiveUnreviewedOnly,
  ]);

  const visibleRows = React.useMemo(
    () => sortPinnedIdeaRows(filteredRows, sortBy),
    [filteredRows, sortBy],
  );

  const coveredPinnedTickers = React.useMemo(
    () => visibleRows.filter((row) => row.hasCoverage).map((row) => row.ticker),
    [visibleRows],
  );

  // Zero-Clutter Rule: clean workspaces with 0 pinned ideas render ZERO chrome.
  if (pinnedTickers.length === 0) {
    return null;
  }

  const topTwoTickers: [string, string] | null =
    visibleRows.length >= 2
      ? [visibleRows[0].ticker, visibleRows[1].ticker]
      : null;

  const canBlitzAll =
    typeof onOpenQuickBrief === "function" && coveredPinnedTickers.length >= 2;

  function handleSelectMarketFilter(next: PinnedMarketFilter) {
    if (next === effectiveMarketFilter) return;
    setMarketFilter(next);
    const nextRows =
      next === "all"
        ? resolvedRows
        : resolvedRows.filter((row) => row.market === next);
    const nextNoted = nextRows.filter((row) => Boolean(row.noteEntry)).length;
    if (nextNoted === 0 || nextNoted === nextRows.length) {
      setNotedOnly(false);
    }
    const nextInBook = nextRows.filter(
      (row) => row.ownedShares != null && row.ownedShares > 0,
    ).length;
    if (nextInBook === 0 || nextInBook === nextRows.length) {
      setInBookOnly(false);
    }
    const nextUnreviewed = nextRows.filter((row) => !row.isReviewed).length;
    if (nextUnreviewed === 0 || nextUnreviewed === nextRows.length) {
      setUnreviewedOnly(false);
    }
    playDeskSound("tick");
  }

  function handleToggleNotedOnly() {
    if (!showNotedToggle) return;
    setNotedOnly(!effectiveNotedOnly);
    playDeskSound("tick");
  }

  function handleToggleInBookOnly() {
    if (!showInBookToggle) return;
    setInBookOnly(!effectiveInBookOnly);
    playDeskSound("tick");
  }

  function handleToggleUnreviewedOnly() {
    if (!showUnreviewedToggle) return;
    setUnreviewedOnly(!effectiveUnreviewedOnly);
    playDeskSound("tick");
  }

  function handleResetFilters() {
    setMarketFilter("all");
    setNotedOnly(false);
    setInBookOnly(false);
    setUnreviewedOnly(false);
    playDeskSound("tick");
  }

  function handleSelectSortBy(next: PinnedIdeasSortMode) {
    if (next === sortBy) return;
    setSortBy(next);
    playDeskSound("tick");
  }

  function handleAskChat(ticker: string) {
    playDeskSound("tick");
    openEvidenceChat({ ticker });
  }

  function handleBlitzAll() {
    if (
      typeof onOpenQuickBrief !== "function" ||
      coveredPinnedTickers.length < 2
    ) {
      return;
    }
    playDeskSound("tick");
    onOpenQuickBrief(coveredPinnedTickers[0], coveredPinnedTickers);
  }

  async function handleCopyList() {
    const markdown = buildPinnedIdeasMarkdown(
      visibleRows.map((row) => ({
        ticker: row.ticker,
        signal: row.consensusSignal,
        conviction: row.conviction,
        evidencePct: row.evidencePct,
        note: row.noteEntry?.note ?? null,
      })),
    );
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedList(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedList(false);
      }
      copyTimerRef.current = null;
    }, 2000);
  }

  function handleClearAll() {
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setCopiedList(false);
    setMarketFilter("all");
    setNotedOnly(false);
    setInBookOnly(false);
    setUnreviewedOnly(false);
    setSortBy("pinned");
    clearPinnedTickers();
    playDeskSound("tick");
  }

  function handleUnpin(ticker: string) {
    const removedMarket = marketForTicker(ticker);
    const nextHk = marketCounts.hk - (removedMarket === "hk" ? 1 : 0);
    const nextUs = marketCounts.us - (removedMarket === "us" ? 1 : 0);
    const nextMarketFilter: PinnedMarketFilter =
      nextHk <= 0 || nextUs <= 0 ? "all" : effectiveMarketFilter;
    if (nextMarketFilter !== effectiveMarketFilter) {
      setMarketFilter(nextMarketFilter);
    }
    const nextMarketRows = resolvedRows.filter(
      (row) =>
        row.ticker !== ticker &&
        (nextMarketFilter === "all" || row.market === nextMarketFilter),
    );
    const nextNotedCount = nextMarketRows.filter((row) =>
      Boolean(row.noteEntry),
    ).length;
    if (nextNotedCount === 0 || nextNotedCount === nextMarketRows.length) {
      setNotedOnly(false);
    }
    const nextInBookCount = nextMarketRows.filter(
      (row) => row.ownedShares != null && row.ownedShares > 0,
    ).length;
    if (nextInBookCount === 0 || nextInBookCount === nextMarketRows.length) {
      setInBookOnly(false);
    }
    const nextUnreviewedCount = nextMarketRows.filter(
      (row) => !row.isReviewed,
    ).length;
    if (
      nextUnreviewedCount === 0 ||
      nextUnreviewedCount === nextMarketRows.length
    ) {
      setUnreviewedOnly(false);
    }
    if (resolvedRows.length <= 1) {
      setSortBy("pinned");
    }
    removePinnedTicker(ticker);
    playDeskSound("tick");
  }

  const showSortGroup = visibleRows.length >= 2 || sortBy !== "pinned";

  const sortGroup = showSortGroup ? (
    <div
      data-testid="pinned-ribbon-sort-group"
      role="group"
      aria-label="Sort pinned ideas"
      className={cn(
        "al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5",
        !showFilterBar && "mt-2",
      )}
    >
      <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
        Sort:
      </span>
      {PINNED_SORT_OPTIONS.map((option) => {
        const isActive = sortBy === option.id;
        return (
          <button
            key={option.id}
            type="button"
            data-testid={option.testId}
            aria-pressed={isActive}
            data-active={isActive ? "true" : "false"}
            onClick={() => handleSelectSortBy(option.id)}
            className={cn(
              "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              isActive
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <section
      data-testid="home-pinned-ideas-ribbon"
      aria-label="Pinned stock ideas"
      className={cn(
        "print:hidden min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white px-4 py-3 text-[var(--al-on-surface)] shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]",
        className,
      )}
    >
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Star
            className="size-3.5 shrink-0 fill-current"
            fill="currentColor"
            style={{ color: "var(--al-gold)" }}
            aria-hidden="true"
          />
          <span className="al-eyebrow truncate">
            STALKING · PINNED IDEAS ({pinnedTickers.length})
          </span>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
          {topTwoTickers ? (
            <Link
              href={`/tickers?ticker=${encodeURIComponent(topTwoTickers[0])}&compare=${encodeURIComponent(topTwoTickers[1])}`}
              data-testid="pinned-ribbon-compare-top2"
              className="al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={{
                backgroundColor: "var(--al-gold-container)",
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
              }}
            >
              <ArrowLeftRight
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>
                Compare {topTwoTickers[0]} vs {topTwoTickers[1]}
              </span>
            </Link>
          ) : null}

          {canBlitzAll ? (
            <button
              type="button"
              data-testid="pinned-ribbon-blitz-all-btn"
              onClick={handleBlitzAll}
              aria-label={`Blitz all ${coveredPinnedTickers.length} covered pinned ideas`}
              title={`Open 30s quick-brief blitz across ${coveredPinnedTickers.length} covered pinned ideas`}
              className="al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710]"
            >
              <Zap
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Blitz All ({coveredPinnedTickers.length})</span>
            </button>
          ) : null}

          <button
            type="button"
            data-testid="pinned-ribbon-copy-btn"
            onClick={() => void handleCopyList()}
            aria-label={
              copiedList
                ? "Copied pinned ideas list"
                : "Copy pinned ideas list as Markdown"
            }
            title="Copy pinned stalking ideas as Markdown"
            className={cn(
              "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              !copiedList &&
                "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
            )}
            style={
              copiedList
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                  }
                : undefined
            }
          >
            {copiedList ? (
              <>
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>
                  <span className="sr-only">✓ </span>Copied
                </span>
              </>
            ) : (
              <>
                <Copy className="size-3 shrink-0" aria-hidden="true" />
                <span>Copy List</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="home-pinned-clear-btn"
            onClick={handleClearAll}
            aria-label="Clear all pinned ideas"
            className="inline-flex shrink-0 cursor-pointer items-center rounded-lg border border-transparent px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-outline)] hover:bg-slate-50 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:hover:bg-[#0f172a]"
          >
            Clear
          </button>
        </div>
      </div>

      {showFilterBar ? (
        <div
          data-testid="pinned-ribbon-market-filter"
          role="group"
          aria-label={
            hasBothMarkets && hasAttributeToggles
              ? "Filter pinned ideas by market and status"
              : hasBothMarkets
                ? "Filter pinned ideas by market"
                : "Filter pinned ideas by status"
          }
          className="al-print-hide print:hidden mt-2 flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
        >
          {hasBothMarkets
            ? (
                [
                  {
                    id: "all",
                    label: `All (${marketCounts.all})`,
                    testId: "pinned-filter-all",
                  },
                  {
                    id: "hk",
                    label: `HKEX (${marketCounts.hk})`,
                    testId: "pinned-filter-hk",
                  },
                  {
                    id: "us",
                    label: `US (${marketCounts.us})`,
                    testId: "pinned-filter-us",
                  },
                ] as const
              ).map((pill) => {
                const isActive = effectiveMarketFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    data-testid={pill.testId}
                    aria-pressed={isActive}
                    data-active={isActive ? "true" : "false"}
                    onClick={() => handleSelectMarketFilter(pill.id)}
                    className={cn(
                      "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })
            : null}

          {hasBothMarkets && hasAttributeToggles ? (
            <span
              aria-hidden="true"
              className="hidden h-3.5 w-px shrink-0 bg-[var(--al-outline)] sm:inline-block"
            />
          ) : null}

          {showNotedToggle ? (
            <button
              type="button"
              data-testid="pinned-filter-noted"
              aria-pressed={effectiveNotedOnly}
              data-active={effectiveNotedOnly ? "true" : "false"}
              onClick={handleToggleNotedOnly}
              className={cn(
                "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                effectiveNotedOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
              )}
            >
              <NotebookPen className="size-3 shrink-0" aria-hidden="true" />
              <span>Noted ({notedInMarketCount})</span>
            </button>
          ) : null}

          {showInBookToggle ? (
            <button
              type="button"
              data-testid="pinned-filter-in-book"
              aria-pressed={effectiveInBookOnly}
              data-active={effectiveInBookOnly ? "true" : "false"}
              onClick={handleToggleInBookOnly}
              className={cn(
                "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                effectiveInBookOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
              )}
            >
              <Briefcase className="size-3 shrink-0" aria-hidden="true" />
              <span>In Book ({inBookInMarketCount})</span>
            </button>
          ) : null}

          {showUnreviewedToggle ? (
            <button
              type="button"
              data-testid="pinned-filter-unreviewed"
              aria-pressed={effectiveUnreviewedOnly}
              data-active={effectiveUnreviewedOnly ? "true" : "false"}
              onClick={handleToggleUnreviewedOnly}
              className={cn(
                "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                effectiveUnreviewedOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
              )}
            >
              <Clock className="size-3 shrink-0" aria-hidden="true" />
              <span>Unreviewed ({unreviewedInMarketCount})</span>
            </button>
          ) : null}

          {showSortGroup ? (
            <>
              <span
                aria-hidden="true"
                className="hidden h-3.5 w-px shrink-0 bg-[var(--al-outline)] sm:inline-block"
              />
              {sortGroup}
            </>
          ) : null}
        </div>
      ) : (
        sortGroup
      )}

      {visibleRows.length === 0 ? (
        <div
          data-testid="pinned-ribbon-empty-filter"
          role="status"
          className="al-print-hide print:hidden mt-2.5 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--al-outline)] bg-slate-50 px-3 py-2 text-xs text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
        >
          <span className="min-w-0">
            No pinned ideas match the active filters.
          </span>
          <button
            type="button"
            data-testid="pinned-ribbon-reset-filters-btn"
            onClick={handleResetFilters}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710]"
          >
            <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
            <span>Reset filters</span>
          </button>
        </div>
      ) : (
        <div className="mt-2.5 flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {visibleRows.map(
            ({
              ticker,
              hasCoverage,
              consensusSignal,
              noteEntry,
              ownedShares,
              armedAlertCount,
            }) => {
              const hasOwned = ownedShares != null && ownedShares > 0;
              const hasAlerts = armedAlertCount > 0;
              const hasMetaBadges = hasOwned || hasAlerts;

              return (
                <div
                  key={ticker}
                  data-testid={`home-pinned-chip-${ticker}`}
                  className={cn(
                    "inline-flex min-w-0 max-w-full border border-[var(--al-outline)] bg-slate-50 text-xs transition-colors hover:border-[var(--al-gold)]/55 dark:bg-[#0f172a]",
                    noteEntry
                      ? "flex-col items-start gap-1 rounded-xl px-2.5 py-1.5 sm:max-w-[22rem]"
                      : hasMetaBadges
                        ? "items-center gap-1 rounded-2xl py-1 pl-2.5 pr-1.5"
                        : "items-center gap-1 rounded-full py-1 pl-2.5 pr-1.5",
                  )}
                >
                  <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                      <Link
                        href={`/tickers?ticker=${encodeURIComponent(ticker)}`}
                        onClick={() => onSelectTicker?.(ticker)}
                        className="inline-flex min-w-0 items-center gap-1.5 rounded-full py-0.5 pr-0.5 font-mono text-xs font-bold tracking-tight text-[var(--al-on-surface)] transition-colors hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                      >
                        {consensusSignal ? (
                          <span
                            data-testid={`home-pinned-signal-dot-${ticker}`}
                            data-signal={consensusSignal}
                            title={`${ticker} consensus: ${consensusSignal}`}
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor:
                                SIGNAL_DOT_COLOR[consensusSignal],
                            }}
                          />
                        ) : null}
                        <span className="truncate">{ticker}</span>
                        {consensusSignal ? (
                          <span className="sr-only"> ({consensusSignal})</span>
                        ) : null}
                      </Link>

                      {hasOwned ? (
                        <span
                          data-testid={`pinned-in-book-${ticker}`}
                          title={`${ticker} held in Personal Portfolio (${ownedShares.toLocaleString("en-US")} shares)`}
                          className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-emerald-500/40 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-emerald-800 dark:border-emerald-500/40 dark:bg-[#0f2922] dark:text-emerald-300"
                        >
                          {`In Book · ${ownedShares.toLocaleString("en-US")} sh`}
                        </span>
                      ) : null}

                      {hasAlerts ? (
                        <span
                          data-testid={`pinned-alerts-badge-${ticker}`}
                          title={`${armedAlertCount} price ${armedAlertCount === 1 ? "alert" : "alerts"} armed for ${ticker}`}
                          aria-label={`${armedAlertCount} price ${armedAlertCount === 1 ? "alert" : "alerts"} armed for ${ticker}`}
                          className="inline-flex max-w-full shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        >
                          <BellRing
                            className="size-2.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{armedAlertCount}</span>
                        </span>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {onOpenQuickBrief && hasCoverage ? (
                        <button
                          type="button"
                          data-testid={`home-pinned-30s-${ticker}`}
                          onClick={() =>
                            onOpenQuickBrief(ticker, coveredPinnedTickers)
                          }
                          aria-label={`Open 30s brief for ${ticker}`}
                          title={`Open 30-second instant brief for ${ticker}`}
                          className="inline-flex h-5 shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--al-gold)]/40 bg-[var(--al-gold-container)] px-1.5 font-mono text-[10px] font-bold leading-none text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                        >
                          <Zap
                            className="size-2.5 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden="true"
                          />
                          <span>30s</span>
                        </button>
                      ) : null}

                      {hasCoverage ? (
                        <button
                          type="button"
                          data-testid={`home-pinned-chat-${ticker}`}
                          onClick={() => handleAskChat(ticker)}
                          aria-label={`Ask Evidence Chat about ${ticker}`}
                          title={`Ask Evidence Chat about ${ticker}`}
                          className="al-print-hide print:hidden inline-flex h-5 shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-1.5 font-mono text-[10px] font-bold leading-none text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e]"
                        >
                          <MessageSquareText
                            className="size-2.5 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden="true"
                          />
                          <span>Ask</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        data-testid={`home-pinned-unpin-${ticker}`}
                        aria-label={`Unpin ${ticker}`}
                        title={`Unpin ${ticker}`}
                        onClick={() => handleUnpin(ticker)}
                        className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200/80 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:hover:bg-slate-700/80"
                      >
                        <X className="size-3 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {noteEntry ? (
                    <div
                      data-testid={`pinned-idea-note-${ticker}`}
                      title={noteEntry.note}
                      className="flex w-full min-w-0 items-center gap-1.5 border-t border-[var(--al-outline)]/70 pt-1 text-[11px] leading-4 text-[var(--al-on-surface-muted)]"
                    >
                      <NotebookPen
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 line-clamp-1 break-words">
                        {noteEntry.note}
                      </span>
                    </div>
                  ) : null}
                </div>
              );
            },
          )}
        </div>
      )}
    </section>
  );
}
