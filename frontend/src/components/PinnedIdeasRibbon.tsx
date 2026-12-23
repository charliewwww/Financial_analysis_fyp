"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Check,
  Copy,
  NotebookPen,
  Star,
  X,
  Zap,
} from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  normalizePinnedTicker,
  removePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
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

export function PinnedIdeasRibbon({
  cardsByTicker,
  onOpenQuickBrief,
  onSelectTicker,
  className,
}: PinnedIdeasRibbonProps) {
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();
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

  const resolvedRows = React.useMemo(
    () =>
      pinnedTickers.map((ticker) => {
        const cards = resolveCardsForTicker(cardsByTicker, ticker);
        const snapshot = deriveTickerSnapshot(cards);
        const noteEntry =
          tickerNotes[ticker] ??
          tickerNotes[normalizeNoteTicker(ticker)] ??
          null;
        return {
          ticker,
          hasCoverage: cards.length > 0,
          consensusSignal: snapshot.consensusSignal,
          conviction: snapshot.conviction,
          evidencePct: snapshot.evidencePct,
          noteEntry,
        };
      }),
    [pinnedTickers, cardsByTicker, tickerNotes],
  );

  const coveredPinnedTickers = React.useMemo(
    () => resolvedRows.filter((row) => row.hasCoverage).map((row) => row.ticker),
    [resolvedRows],
  );

  // Zero-Clutter Rule: clean workspaces with 0 pinned ideas render ZERO chrome.
  if (pinnedTickers.length === 0) {
    return null;
  }

  const topTwoTickers: [string, string] | null =
    pinnedTickers.length >= 2 ? [pinnedTickers[0], pinnedTickers[1]] : null;

  async function handleCopyList() {
    const markdown = buildPinnedIdeasMarkdown(
      resolvedRows.map((row) => ({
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
    clearPinnedTickers();
    playDeskSound("tick");
  }

  function handleUnpin(ticker: string) {
    removePinnedTicker(ticker);
    playDeskSound("tick");
  }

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
              className="print:hidden inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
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

      <div className="mt-2.5 flex min-w-0 max-w-full flex-wrap items-center gap-2">
        {resolvedRows.map(
          ({ ticker, hasCoverage, consensusSignal, noteEntry }) => (
            <div
              key={ticker}
              data-testid={`home-pinned-chip-${ticker}`}
              className={cn(
                "inline-flex min-w-0 max-w-full border border-[var(--al-outline)] bg-slate-50 text-xs transition-colors hover:border-[var(--al-gold)]/55 dark:bg-[#0f172a]",
                noteEntry
                  ? "flex-col items-start gap-1 rounded-xl px-2.5 py-1.5 sm:max-w-[18rem]"
                  : "items-center gap-1 rounded-full py-1 pl-2.5 pr-1.5",
              )}
            >
              <div className="flex w-full min-w-0 items-center justify-between gap-1">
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
                        backgroundColor: SIGNAL_DOT_COLOR[consensusSignal],
                      }}
                    />
                  ) : null}
                  <span className="truncate">{ticker}</span>
                  {consensusSignal ? (
                    <span className="sr-only"> ({consensusSignal})</span>
                  ) : null}
                </Link>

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
          ),
        )}
      </div>
    </section>
  );
}
