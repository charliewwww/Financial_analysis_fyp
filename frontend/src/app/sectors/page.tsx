"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  Check,
  ChevronDown,
  Copy,
  NotebookPen,
  Printer,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import * as api from "@/lib/api";
import type { QuoteRow, SectorRead } from "@/lib/api";
import type { Signal, SignalCard } from "@/types/api";
import {
  marketForTicker,
  useMarket,
  MARKET_LABELS,
  type MarketId,
} from "@/lib/market-context";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
  type PortfolioHolding,
} from "@/lib/portfolio-store";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { playDeskSound } from "@/lib/desk-audio";
import {
  useMagneticPointerProps,
  type MagneticPointerProps,
} from "@/lib/magnetic-hover";
import { InstantThesisPulseModal } from "@/components/InstantThesisPulseModal";
import {
  getPortfolioHoldingSector,
  type PortfolioSectorName,
} from "@/components/PortfolioSectorBalanceStrip";
import { TickerHoverPeek } from "@/components/TickerHoverPeek";
import { MetricChip, Pill } from "@/components/primitives";
import { ErrorState, EmptyState } from "@/components/StateMessage";
import { ReportTable } from "@/components/ReportTable";
import { HubSubNav } from "@/components/HubSubNav";
import { DESK_SUB_NAV } from "@/lib/hub-nav";
import { Skeleton } from "@/components/ui/skeleton";

type MomentumHorizon = "1d" | "1w" | "1m";
type SectorPageSortMode = "return" | "breadth" | "alpha";

const DEFAULT_VISIBLE_SECTOR_CARDS = 4;

const SECTOR_SORT_OPTIONS: ReadonlyArray<{
  mode: SectorPageSortMode;
  label: string;
  testId: string;
  title: string;
}> = [
  {
    mode: "return",
    label: "Return",
    testId: "sectors-page-sort-return",
    title: "Sort sectors by active horizon return (strongest first)",
  },
  {
    mode: "breadth",
    label: "Breadth %",
    testId: "sectors-page-sort-breadth",
    title: "Sort sectors by advancing breadth percentage (highest first)",
  },
  {
    mode: "alpha",
    label: "A–Z",
    testId: "sectors-page-sort-alpha",
    title: "Sort sectors alphabetically A–Z",
  },
];

/**
 * Forward-compatible structural extension of `SectorRead` supporting optional
 * direct 1D fields or inline constituent arrays without modifying `api.ts`.
 */
type ExtendedSectorRead = SectorRead & {
  sector?: string | null;
  instrument: SectorRead["instrument"] & {
    change_1d_pct?: number | null;
  };
  cap_weighted_change_1d_pct?: number | null;
  constituents?: string[];
  stocks?: Array<string | { ticker?: string | null }>;
};

const EMPTY_OWNED_TICKERS: readonly string[] = [];

function normalizeTickerKey(raw: string): string {
  const norm = normalizePortfolioTicker(raw);
  if (!norm) return "";
  const hkShort = /^(\d{1,3})\.HK$/.exec(norm);
  return hkShort ? `${hkShort[1].padStart(4, "0")}.HK` : norm;
}

function formatSharesLabel(shares: number): string {
  const formatted = Number.isInteger(shares)
    ? shares.toLocaleString("en-US")
    : shares.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return `${formatted} sh`;
}

function inferSectorMarket(
  sector: SectorRead,
  activeMarket: MarketId,
): MarketId {
  const idLower = sector.id.trim().toLowerCase();
  const nameLower = sector.name.trim().toLowerCase();
  const instUpper = sector.instrument.ticker.trim().toUpperCase();
  if (
    idLower.startsWith("hk_") ||
    instUpper.endsWith(".HK") ||
    instUpper === "^HSI" ||
    instUpper === "^HSCE" ||
    /hang\s*seng|hkex|china\s*internet/.test(nameLower)
  ) {
    return "hk";
  }
  if (idLower.startsWith("us_")) {
    return "us";
  }
  const sampleMover =
    sector.top_movers[0]?.ticker ?? sector.bottom_movers[0]?.ticker;
  if (sampleMover) {
    return marketForTicker(sampleMover);
  }
  return activeMarket;
}

function canonicalPortfolioSectorsFor(
  sector: SectorRead,
): readonly PortfolioSectorName[] {
  const ext = sector as ExtendedSectorRead;
  const text = `${sector.id} ${sector.name} ${ext.sector ?? ""}`.toLowerCase();
  if (/semiconductor|chip|foundry/.test(text)) {
    return ["Semiconductors & AI Hardware"];
  }
  if (/hang\s*seng\s*tech|hk_tech|china\s*internet|internet/.test(text)) {
    return [
      "China Internet & Platform",
      "Software & Cloud",
      "Semiconductors & AI Hardware",
    ];
  }
  if (/technolog|software|cloud|\btech\b/.test(text)) {
    return ["Software & Cloud", "Semiconductors & AI Hardware"];
  }
  if (/financial|bank|insur/.test(text)) {
    return ["Financials & Insurance"];
  }
  if (/health|biotech|pharma/.test(text)) {
    return ["Healthcare & Biotech"];
  }
  if (/consumer|auto|\bev\b|retail/.test(text)) {
    return ["Consumer, Auto & EV"];
  }
  if (/energy|telecom/.test(text)) {
    return ["Energy, Telecom & Utilities"];
  }
  return [];
}

function computeOwnedTickersInSector(
  sector: SectorRead,
  holdings: readonly PortfolioHolding[],
  ownedByTicker: ReadonlyMap<string, PortfolioHolding>,
  activeMarket: MarketId,
  catalogTickers?: string[],
  quoteTickers?: string[],
): string[] {
  if (ownedByTicker.size === 0 || holdings.length === 0) return [];
  const seen = new Set<string>();
  const matched: string[] = [];

  const candidates = collectSectorCandidateTickers(
    sector,
    catalogTickers,
    quoteTickers,
  );
  for (const candidate of candidates) {
    const normKey = normalizeTickerKey(candidate);
    if (!normKey || seen.has(normKey)) continue;
    const holding = ownedByTicker.get(normKey);
    if (!holding) continue;
    seen.add(normKey);
    matched.push(holding.ticker);
  }

  const canonicalTargets = canonicalPortfolioSectorsFor(sector);
  if (canonicalTargets.length > 0) {
    const sectorMarket = inferSectorMarket(sector, activeMarket);
    for (const holding of holdings) {
      const normKey = normalizeTickerKey(holding.ticker);
      if (!normKey || seen.has(normKey)) continue;
      if (marketForTicker(holding.ticker) !== sectorMarket) continue;
      const canonicalSector = getPortfolioHoldingSector(holding.ticker);
      if (
        canonicalSector !== "Other / Multi-Sector" &&
        canonicalTargets.includes(canonicalSector)
      ) {
        seen.add(normKey);
        matched.push(holding.ticker);
      }
    }
  }

  return matched;
}

interface Sector1DStats {
  instrumentChange1d: number | null;
  basketChange1d: number | null;
  breadth: { advancers: number; decliners: number; total: number } | null;
  tickers: string[];
}

const HORIZON_META: Record<
  MomentumHorizon,
  {
    shortLabel: string;
    eyebrow: string;
    columnHeader: string;
    subtitle: string;
    ariaUnit: string;
  }
> = {
  "1d": {
    shortLabel: "1D",
    eyebrow: "1-day momentum",
    columnHeader: "1D move · breadth",
    subtitle: "Ranked by 1-day ETF or basket move.",
    ariaUnit: "1-day change",
  },
  "1w": {
    shortLabel: "1W",
    eyebrow: "1-week momentum",
    columnHeader: "1W move · breadth",
    subtitle: "Ranked by 1-week ETF or basket move.",
    ariaUnit: "1-week change",
  },
  "1m": {
    shortLabel: "1M",
    eyebrow: "1-month momentum",
    columnHeader: "1M move · breadth",
    subtitle: "Ranked by 1-month sector ETF move.",
    ariaUnit: "1-month change",
  },
};

const HORIZON_OPTIONS: readonly MomentumHorizon[] = ["1d", "1w", "1m"];

const EN_US_INT = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const EN_US_DEC1 = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const EN_US_DEC2 = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatInt(value: number): string {
  return EN_US_INT.format(value);
}

function formatLevel(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return EN_US_DEC2.format(value);
}

function pct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value > 0 ? "+" : ""}${EN_US_DEC2.format(value)}%`;
}

function pctAxis(value: number): string {
  return `${EN_US_DEC1.format(value)}%`;
}

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function sectorMomentum(
  sector: SectorRead,
  horizon: MomentumHorizon = "1w",
  stats1d?: Sector1DStats,
): {
  value: number | null;
  source: "etf" | "basket" | "none";
} {
  const ext = sector as ExtendedSectorRead;
  if (horizon === "1d") {
    if (isFiniteNumber(ext.instrument.change_1d_pct)) {
      return { value: ext.instrument.change_1d_pct, source: "etf" };
    }
    if (isFiniteNumber(ext.cap_weighted_change_1d_pct)) {
      return { value: ext.cap_weighted_change_1d_pct, source: "basket" };
    }
    if (stats1d && isFiniteNumber(stats1d.instrumentChange1d)) {
      return { value: stats1d.instrumentChange1d, source: "etf" };
    }
    if (stats1d && isFiniteNumber(stats1d.basketChange1d)) {
      return { value: stats1d.basketChange1d, source: "basket" };
    }
    return { value: null, source: "none" };
  }

  if (horizon === "1m") {
    if (isFiniteNumber(sector.instrument.change_1m_pct)) {
      return { value: sector.instrument.change_1m_pct, source: "etf" };
    }
    return { value: null, source: "none" };
  }

  if (isFiniteNumber(sector.instrument.change_1w_pct)) {
    return { value: sector.instrument.change_1w_pct, source: "etf" };
  }
  if (isFiniteNumber(sector.cap_weighted_change_1w_pct)) {
    return { value: sector.cap_weighted_change_1w_pct, source: "basket" };
  }
  return { value: null, source: "none" };
}

function sectorBreadthForHorizon(
  sector: SectorRead,
  horizon: MomentumHorizon,
  stats1d?: Sector1DStats,
): { advancers: number; decliners: number; total: number } {
  if (horizon === "1d" && stats1d?.breadth && stats1d.breadth.total > 0) {
    return stats1d.breadth;
  }
  return sector.breadth;
}

function sectorBreadthRatio(sector: SectorRead): number {
  const total = sector.breadth?.total;
  const advancers = sector.breadth?.advancers;
  if (
    typeof total === "number" &&
    Number.isFinite(total) &&
    total > 0 &&
    typeof advancers === "number" &&
    Number.isFinite(advancers)
  ) {
    return advancers / total;
  }
  return -1;
}

function compareSectorsByReturn(
  a: SectorRead,
  b: SectorRead,
  horizon: MomentumHorizon,
  stats1dBySector: Map<string, Sector1DStats>,
): number {
  const ma = sectorMomentum(a, horizon, stats1dBySector.get(a.id)).value;
  const mb = sectorMomentum(b, horizon, stats1dBySector.get(b.id)).value;
  if (ma == null && mb == null) return a.name.localeCompare(b.name, "en-US");
  if (ma == null) return 1;
  if (mb == null) return -1;
  if (mb !== ma) return mb - ma;
  return a.name.localeCompare(b.name, "en-US");
}

function buildSector1DStatsMap(
  sectors: SectorRead[],
  quoteRows: QuoteRow[] | undefined,
  catalogBySectorId: Map<string, string[]>,
): Map<string, Sector1DStats> {
  const map = new Map<string, Sector1DStats>();
  if (!quoteRows || quoteRows.length === 0) return map;

  const quoteByTicker = new Map<string, QuoteRow>();
  const rowsBySectorName = new Map<string, QuoteRow[]>();

  for (const row of quoteRows) {
    const sym = row.ticker.trim().toUpperCase();
    if (!sym) continue;
    quoteByTicker.set(sym, row);
    for (const sName of row.sectors ?? []) {
      const key = sName.trim().toLowerCase();
      if (!key) continue;
      const bucket = rowsBySectorName.get(key);
      if (bucket) bucket.push(row);
      else rowsBySectorName.set(key, [row]);
    }
  }

  for (const sector of sectors) {
    const instSym = sector.instrument.ticker.trim().toUpperCase();
    const instQuote = instSym ? quoteByTicker.get(instSym) : undefined;
    const instrumentChange1d =
      instQuote && !instQuote.error && isFiniteNumber(instQuote.change_1d_pct)
        ? instQuote.change_1d_pct
        : null;

    // Prefer official sector catalog constituents for clean 1D basket averages;
    // fall back to quote rows tagged with the sector name + movers.
    const officialSymbols = catalogBySectorId.get(sector.id) ?? [];
    const matchedRows: QuoteRow[] = [];
    const seen = new Set<string>();

    const pushIfValid = (row: QuoteRow | undefined) => {
      if (!row || row.error) return;
      const sym = row.ticker.trim().toUpperCase();
      if (!sym || seen.has(sym)) return;
      seen.add(sym);
      matchedRows.push(row);
    };

    for (const rawSym of officialSymbols) {
      pushIfValid(quoteByTicker.get(rawSym.trim().toUpperCase()));
    }

    const sectorNameRows =
      rowsBySectorName.get(sector.name.trim().toLowerCase()) ?? [];

    if (matchedRows.length === 0) {
      for (const row of sectorNameRows) {
        pushIfValid(row);
      }
      for (const mover of [...sector.top_movers, ...sector.bottom_movers]) {
        pushIfValid(quoteByTicker.get(mover.ticker.trim().toUpperCase()));
      }
    }

    let sum = 0;
    let count = 0;
    let advancers = 0;
    let decliners = 0;

    for (const row of matchedRows) {
      if (!isFiniteNumber(row.change_1d_pct)) continue;
      sum += row.change_1d_pct;
      count += 1;
      if (row.change_1d_pct > 0) advancers += 1;
      else if (row.change_1d_pct < 0) decliners += 1;
    }

    const basketChange1d =
      count > 0 ? Math.round((sum / count) * 100) / 100 : null;

    const allSectorTickers = new Set<string>();
    for (const row of matchedRows) {
      allSectorTickers.add(row.ticker.trim().toUpperCase());
    }
    for (const row of sectorNameRows) {
      const sym = row.ticker.trim().toUpperCase();
      if (sym) allSectorTickers.add(sym);
    }

    map.set(sector.id, {
      instrumentChange1d,
      basketChange1d,
      breadth: count > 0 ? { advancers, decliners, total: count } : null,
      tickers: [...allSectorTickers],
    });
  }

  return map;
}

function collectSectorCandidateTickers(
  sector: SectorRead,
  catalogTickers?: string[],
  quoteTickers?: string[],
): string[] {
  const ext = sector as ExtendedSectorRead;
  const out: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string | null | undefined) => {
    const sym = (raw ?? "").trim().toUpperCase();
    if (!sym || seen.has(sym)) return;
    seen.add(sym);
    out.push(sym);
  };

  for (const m of sector.top_movers) push(m.ticker);
  for (const m of sector.bottom_movers) push(m.ticker);
  for (const sym of ext.constituents ?? []) push(sym);
  for (const item of ext.stocks ?? []) {
    if (typeof item === "string") push(item);
    else if (item && typeof item === "object") push(item.ticker);
  }
  for (const sym of catalogTickers ?? []) push(sym);
  for (const sym of quoteTickers ?? []) push(sym);
  push(sector.instrument.ticker);

  return out;
}

function pickRepresentativeTicker(
  sector: SectorRead,
  excludeUpper?: string,
): string | null {
  const candidates: string[] = [];
  for (const m of sector.top_movers) {
    const sym = m.ticker.trim().toUpperCase();
    if (sym) candidates.push(sym);
  }
  const inst = sector.instrument.ticker.trim().toUpperCase();
  // Prefer tradeable non-index ETF ticker next; if index (^HSI), check bottom movers first.
  if (inst && !inst.startsWith("^")) {
    candidates.push(inst);
  }
  for (const m of sector.bottom_movers) {
    const sym = m.ticker.trim().toUpperCase();
    if (sym) candidates.push(sym);
  }
  if (inst && inst.startsWith("^")) {
    candidates.push(inst);
  }

  for (const sym of candidates) {
    if (excludeUpper && sym === excludeUpper) continue;
    return sym;
  }
  return null;
}

function pickSectorRepresentativeTicker(
  sector: SectorRead,
  covered:
    | ReadonlyArray<{ ticker: string; consensus: LiveSignalConsensus }>
    | undefined,
  excludeUpper?: string,
): string | null {
  if (covered && covered.length > 0) {
    for (const item of covered) {
      const sym = item.ticker.trim().toUpperCase();
      if (!sym) continue;
      if (excludeUpper && sym === excludeUpper) continue;
      return sym;
    }
  }
  return pickRepresentativeTicker(sector, excludeUpper);
}

function truncateNoteText(text: string, maxLength: number): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLength) return collapsed;
  if (maxLength <= 1) return collapsed.slice(0, maxLength);
  const limit = maxLength - 1;
  const slice = collapsed.slice(0, limit).trimEnd();
  const lastSpace = slice.lastIndexOf(" ");
  const cleanCut =
    lastSpace >= Math.floor(limit * 0.6)
      ? slice.slice(0, lastSpace).trimEnd()
      : slice;
  const base = cleanCut.replace(/[,;:\-·\s]+$/, "") || slice;
  return `${base}…`;
}

function buildSectorLeaderNoteSummary(params: {
  horizon: MomentumHorizon;
  leaderSectorName: string;
  leaderReturn: number | null;
  leaderTicker: string;
  laggardSectorName?: string | null;
  laggardReturn?: number | null;
}): string {
  const {
    horizon,
    leaderSectorName,
    leaderReturn,
    leaderTicker,
    laggardSectorName,
    laggardReturn,
  } = params;
  const horizonLabel = HORIZON_META[horizon].shortLabel;
  const cleanLeaderSector =
    leaderSectorName.replace(/\s+/g, " ").trim() || "Top Sector";
  const cleanTicker = leaderTicker.trim().toUpperCase();
  const leaderRetLabel = pct(leaderReturn);

  const parts: string[] = [
    `[Sector Rotation · ${horizonLabel}] ${cleanLeaderSector} #1 (${leaderRetLabel})`,
    `Leader ${cleanTicker}`,
  ];

  const cleanLaggardSector = laggardSectorName?.replace(/\s+/g, " ").trim();
  if (
    cleanLaggardSector &&
    isFiniteNumber(leaderReturn) &&
    isFiniteNumber(laggardReturn)
  ) {
    const spreadPct = EN_US_DEC2.format(
      Math.abs(leaderReturn - laggardReturn),
    );
    parts.push(`Spread ${spreadPct}% vs ${cleanLaggardSector}`);
  }

  return truncateNoteText(parts.join(" · "), TICKER_NOTE_MAX_LENGTH);
}

function ChangeValue({ value }: { value: number | null }) {
  if (value == null || !Number.isFinite(value)) return <span>—</span>;
  const tone =
    value > 0 ? "var(--al-bullish)" : value < 0 ? "var(--al-bearish)" : "var(--al-on-surface-muted)";
  return (
    <span style={{ color: tone }} className="inline-flex items-center gap-1 tabular-nums">
      {value > 0 ? (
        <TrendingUp className="size-3.5 shrink-0" aria-hidden />
      ) : value < 0 ? (
        <TrendingDown className="size-3.5 shrink-0" aria-hidden />
      ) : null}
      {pct(value)}
    </span>
  );
}

interface LiveSignalConsensus {
  signal: Signal;
  desks: number;
  bullish: number;
  neutral: number;
  bearish: number;
  avgConviction: number | null;
  avgEvidencePct: number | null;
  latestThesis: string | null;
  deskSummary: string | null;
}

const SIGNAL_DOT_COLOR: Record<Signal, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-amber-bold)",
};

function normalizeSignal(raw: string | null | undefined): Signal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function buildSignalConsensusMap(
  items: SignalCard[] | undefined,
): Map<string, LiveSignalConsensus> {
  const grouped = new Map<string, SignalCard[]>();
  for (const card of items ?? []) {
    const key = card.ticker.trim().toUpperCase();
    if (!key) continue;
    const bucket = grouped.get(key);
    if (bucket) bucket.push(card);
    else grouped.set(key, [card]);
  }

  const map = new Map<string, LiveSignalConsensus>();
  for (const [ticker, cards] of grouped.entries()) {
    const sorted = [...cards].sort((a, b) => {
      const tA = Date.parse(a.created_at);
      const tB = Date.parse(b.created_at);
      if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
        return tB - tA;
      }
      return b.id - a.id;
    });

    const seenAgents = new Set<number>();
    const deskCards: SignalCard[] = [];
    for (const card of sorted) {
      if (card.agent_id != null) {
        if (seenAgents.has(card.agent_id)) continue;
        seenAgents.add(card.agent_id);
      }
      deskCards.push(card);
    }

    let bullish = 0;
    let neutral = 0;
    let bearish = 0;
    let convictionSum = 0;
    let convictionCount = 0;
    let evidenceSum = 0;
    let evidenceCount = 0;
    let latestThesis: string | null = null;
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

      if (typeof card.confidence === "number" && Number.isFinite(card.confidence)) {
        const scaled = card.confidence <= 1 ? card.confidence * 100 : card.confidence;
        evidenceSum += Math.max(0, Math.min(100, scaled));
        evidenceCount += 1;
      }

      if (!latestThesis) {
        const candidate = card.one_line?.trim() || card.key_catalyst?.trim() || "";
        if (candidate) latestThesis = candidate;
      }
    }

    const signal: Signal =
      bullish > bearish && bullish >= neutral
        ? "BULLISH"
        : bearish > bullish && bearish >= neutral
          ? "BEARISH"
          : "NEUTRAL";

    const avgConviction =
      convictionCount > 0 ? convictionSum / convictionCount : null;
    const avgEvidencePct =
      evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;
    const summaryParts: string[] = [];
    if (bullish > 0) summaryParts.push(`${bullish} Bull`);
    if (neutral > 0) summaryParts.push(`${neutral} Hold`);
    if (bearish > 0) summaryParts.push(`${bearish} Bear`);
    const deskSummary =
      summaryParts.length > 0 ? summaryParts.join(" · ") : null;

    map.set(ticker, {
      signal,
      desks: deskCards.length,
      bullish,
      neutral,
      bearish,
      avgConviction,
      avgEvidencePct,
      latestThesis,
      deskSummary,
    });
  }

  return map;
}

function getSignalConsensus(
  signalMap: Map<string, LiveSignalConsensus>,
  ticker: string,
): LiveSignalConsensus | null {
  const key = ticker.trim().toUpperCase();
  return key ? (signalMap.get(key) ?? null) : null;
}

function LiveDeskDot({
  ticker,
  consensus,
}: {
  ticker: string;
  consensus: LiveSignalConsensus;
}) {
  const color = SIGNAL_DOT_COLOR[consensus.signal];
  const tooltip = `${ticker} · ${consensus.signal} consensus`;
  return (
    <span
      role="img"
      aria-label={tooltip}
      title={tooltip}
      data-consensus={consensus.signal}
      className="inline-block size-2 shrink-0 rounded-full"
      style={{
        background: color,
        boxShadow: `0 0 0 2px color-mix(in srgb, ${color} 22%, transparent)`,
      }}
    />
  );
}

function formatMarketBadge(market: MarketId): string {
  return market === "hk" ? "HKEX" : "US";
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function formatSpreadPp(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${EN_US_DEC2.format(Math.abs(value))} pp`;
}

interface SectorRotationBriefRow {
  rank: number;
  sectorName: string;
  ticker: string;
  returnValue: number | null;
  covered: Array<{ ticker: string; consensus: LiveSignalConsensus }>;
}

function computeRotationSpreadSummary(rows: SectorRotationBriefRow[]): {
  leaderName: string;
  leaderRet: string;
  laggardName: string;
  laggardRet: string;
  spread: string;
} {
  const pricedRows = [...rows]
    .filter((r) => isFiniteNumber(r.returnValue))
    .sort((a, b) => (b.returnValue as number) - (a.returnValue as number));
  const leader = pricedRows[0] ?? rows[0] ?? null;
  const laggard =
    pricedRows.length >= 2
      ? pricedRows[pricedRows.length - 1]
      : rows.length >= 2
        ? rows[rows.length - 1]
        : null;

  const leaderName = leader ? leader.sectorName : "—";
  const leaderRet = leader ? pct(leader.returnValue) : "—";
  const laggardName = laggard ? laggard.sectorName : "—";
  const laggardRet = laggard ? pct(laggard.returnValue) : "—";
  const spread =
    leader &&
    laggard &&
    isFiniteNumber(leader.returnValue) &&
    isFiniteNumber(laggard.returnValue)
      ? formatSpreadPp(leader.returnValue - laggard.returnValue)
      : "—";

  return { leaderName, leaderRet, laggardName, laggardRet, spread };
}

function buildSectorRotationBriefMarkdown(params: {
  market: MarketId;
  horizon: MomentumHorizon;
  rows: SectorRotationBriefRow[];
  snapshotDate: string;
}): string {
  const { market, horizon, rows, snapshotDate } = params;
  const marketLabel = formatMarketBadge(market);
  const horizonLabel = HORIZON_META[horizon].shortLabel;
  const { leaderName, leaderRet, laggardName, laggardRet, spread } =
    computeRotationSpreadSummary(rows);

  const lines: string[] = [
    `# MarketPulse Sector Rotation Brief (${marketLabel} · ${horizonLabel} · ${snapshotDate})`,
    "",
    `Leader: ${leaderName} (${leaderRet}) · Laggard: ${laggardName} (${laggardRet}) · Dispersion: ${spread}`,
    "",
    `| Rank | Sector | ${horizonLabel} Return | Covered Stances |`,
    "| --- | --- | --- | --- |",
  ];

  for (const row of rows) {
    const sectorCell = escapeMarkdownCell(
      row.ticker ? `${row.sectorName} (${row.ticker})` : row.sectorName,
    );
    const returnCell = escapeMarkdownCell(pct(row.returnValue));
    const stancesCell =
      row.covered.length > 0
        ? escapeMarkdownCell(
            row.covered
              .map((item) => `${item.ticker} (${item.consensus.signal})`)
              .join(", "),
          )
        : "—";
    lines.push(
      `| ${formatInt(row.rank)} | ${sectorCell} | ${returnCell} | ${stancesCell} |`,
    );
  }

  lines.push("");
  lines.push(
    "> Generated by MarketPulse · Live sector momentum & multi-desk stances · Not financial advice.",
  );

  return lines.join("\n");
}

function SectorRotationLeaderboard({
  market,
  sectors,
  horizon,
  onHorizonChange,
  sortMode,
  onSortModeChange,
  stats1dBySector,
  isLoading1d,
  coveredBySector,
  totalCoveredTickers,
  unreviewedCoveredCount,
  reviewedTickers,
  ownedSectorCount,
  mySectorsOnly,
  onToggleMySectorsOnly,
  onStartBlitz,
  onOpenBrief,
  onSelectSectorRow,
  copiedBrief,
  onCopyBrief,
  onPrint,
}: {
  market: MarketId;
  sectors: SectorRead[];
  horizon: MomentumHorizon;
  onHorizonChange: (next: MomentumHorizon) => void;
  sortMode: SectorPageSortMode;
  onSortModeChange: (next: SectorPageSortMode) => void;
  stats1dBySector: Map<string, Sector1DStats>;
  isLoading1d: boolean;
  coveredBySector: Map<
    string,
    Array<{ ticker: string; consensus: LiveSignalConsensus }>
  >;
  totalCoveredTickers: number;
  unreviewedCoveredCount: number;
  reviewedTickers: ReadonlySet<string>;
  ownedSectorCount: number;
  mySectorsOnly: boolean;
  onToggleMySectorsOnly: () => void;
  onStartBlitz: () => void;
  onOpenBrief: (ticker: string) => void;
  onSelectSectorRow: (sectorId: string, index: number) => void;
  copiedBrief: boolean;
  onCopyBrief: () => void;
  onPrint: () => void;
}) {
  const meta = HORIZON_META[horizon];
  const [savedLeaderNoteKey, setSavedLeaderNoteKey] = useState<string | null>(
    null,
  );
  const saveLeaderTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (saveLeaderTimerRef.current !== null) {
        window.clearTimeout(saveLeaderTimerRef.current);
        saveLeaderTimerRef.current = null;
      }
    };
  }, []);

  const rows = useMemo(
    () =>
      sectors.map((sector) => {
        const stats1d = stats1dBySector.get(sector.id);
        return {
          sector,
          momentum: sectorMomentum(sector, horizon, stats1d),
          breadth: sectorBreadthForHorizon(sector, horizon, stats1d),
          covered: (coveredBySector.get(sector.id) ?? []).slice(0, 3),
        };
      }),
    [sectors, horizon, stats1dBySector, coveredBySector],
  );

  const {
    topRow,
    bottomRow,
    topSectorRepTicker,
    bottomSectorRepTicker,
    canCompareTopBottom,
  } = useMemo(() => {
    const first = rows[0] ?? null;
    const last = rows.length >= 2 ? rows[rows.length - 1] : null;
    const topTicker = first
      ? pickSectorRepresentativeTicker(
          first.sector,
          coveredBySector.get(first.sector.id),
        )
      : null;
    const bottomTicker =
      last && topTicker
        ? pickSectorRepresentativeTicker(
            last.sector,
            coveredBySector.get(last.sector.id),
            topTicker,
          )
        : null;
    return {
      topRow: first,
      bottomRow: last,
      topSectorRepTicker: topTicker,
      bottomSectorRepTicker: bottomTicker,
      canCompareTopBottom: Boolean(
        rows.length >= 2 &&
          topTicker &&
          bottomTicker &&
          topTicker !== bottomTicker,
      ),
    };
  }, [rows, coveredBySector]);

  const clearSavedLeaderNote = () => {
    if (saveLeaderTimerRef.current !== null) {
      window.clearTimeout(saveLeaderTimerRef.current);
      saveLeaderTimerRef.current = null;
    }
    setSavedLeaderNoteKey(null);
  };

  const leaderNoteScopeKey =
    topRow && topSectorRepTicker
      ? `${market}:${horizon}:${sortMode}:${mySectorsOnly ? "book" : "all"}:${topRow.sector.id}:${topSectorRepTicker}`
      : null;
  const isLeaderNoteSaved = Boolean(
    leaderNoteScopeKey && savedLeaderNoteKey === leaderNoteScopeKey,
  );

  const handleHorizonSelect = (next: MomentumHorizon) => {
    clearSavedLeaderNote();
    onHorizonChange(next);
  };

  const handleSortSelect = (next: SectorPageSortMode) => {
    clearSavedLeaderNote();
    onSortModeChange(next);
  };

  const handleToggleMySectors = () => {
    clearSavedLeaderNote();
    onToggleMySectorsOnly();
  };

  const handleSaveLeaderNote = () => {
    if (!topRow || !topSectorRepTicker || !leaderNoteScopeKey) return;
    const summary = buildSectorLeaderNoteSummary({
      horizon,
      leaderSectorName: topRow.sector.name,
      leaderReturn: topRow.momentum.value,
      leaderTicker: topSectorRepTicker,
      laggardSectorName: bottomRow?.sector.name ?? null,
      laggardReturn: bottomRow?.momentum.value ?? null,
    });
    if (!summary) return;
    const saved = saveTickerNote(topSectorRepTicker, summary);
    if (!saved) return;
    playDeskSound("complete");
    const targetKey = leaderNoteScopeKey;
    setSavedLeaderNoteKey(targetKey);
    if (saveLeaderTimerRef.current !== null) {
      window.clearTimeout(saveLeaderTimerRef.current);
    }
    saveLeaderTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedLeaderNoteKey((current) =>
          current === targetKey ? null : current,
        );
      }
      saveLeaderTimerRef.current = null;
    }, 2000);
  };

  const maxAbs = useMemo(() => {
    const peak = rows.reduce((acc, row) => {
      const val = row.momentum.value;
      return val != null ? Math.max(acc, Math.abs(val)) : acc;
    }, 0);
    return Math.max(1, peak);
  }, [rows]);

  const leadingCount = rows.filter(
    (r) => r.momentum.value != null && r.momentum.value > 0,
  ).length;
  const laggingCount = rows.filter(
    (r) => r.momentum.value != null && r.momentum.value < 0,
  ).length;

  const leaderVsLaggard = useMemo(() => {
    const topAdvancing = rows.find(
      (r) => r.momentum.value != null && r.momentum.value > 0,
    );
    const bottomLagging = [...rows]
      .reverse()
      .find((r) => r.momentum.value != null && r.momentum.value < 0);
    if (
      !topAdvancing ||
      !bottomLagging ||
      topAdvancing.sector.id === bottomLagging.sector.id
    ) {
      return null;
    }
    const leader = pickRepresentativeTicker(topAdvancing.sector);
    if (!leader) return null;
    const laggard = pickRepresentativeTicker(bottomLagging.sector, leader);
    if (!laggard || laggard === leader) return null;
    return {
      leader,
      laggard,
      leaderSector: topAdvancing.sector.name,
      laggardSector: bottomLagging.sector.name,
    };
  }, [rows]);

  const allMissing1d =
    horizon === "1d" && rows.every((row) => row.momentum.value == null);

  return (
    <section
      aria-label="Sector rotation momentum leaderboard"
      className="relative min-w-0 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-4"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background:
            "linear-gradient(90deg, var(--al-gold), var(--al-gold-light), transparent)",
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div
            data-testid="sector-rotation-eyebrow"
            className="al-eyebrow inline-flex items-center gap-1.5"
          >
            <BarChart3
              className="size-3.5 shrink-0"
              aria-hidden
              style={{ color: "var(--al-gold)" }}
            />
            Sector rotation · {meta.eyebrow}
          </div>
          <h2 className="mt-1 text-lg sm:text-xl">Leadership &amp; laggards</h2>
          <p
            data-testid="sector-rotation-subtitle"
            className="mt-0.5 text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {meta.subtitle}
          </p>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <div
            data-testid="sector-horizon-toggle"
            role="group"
            aria-label="Momentum horizon"
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-0.5"
          >
            {HORIZON_OPTIONS.map((option) => {
              const active = horizon === option;
              return (
                <button
                  key={option}
                  type="button"
                  data-testid={`sector-horizon-${option}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleHorizonSelect(option)}
                  className={
                    active
                      ? "cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                      : "cursor-pointer rounded-full border border-transparent px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                  }
                  style={
                    active
                      ? {
                          color: "var(--al-gold)",
                          borderColor:
                            "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                          background:
                            "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-elevated))",
                        }
                      : undefined
                  }
                >
                  {HORIZON_META[option].shortLabel}
                </button>
              );
            })}
          </div>

          {sectors.length > 1 ? (
            <div
              data-testid="sectors-page-sort-bar"
              role="group"
              aria-label="Sort sectors"
              className="al-print-hide inline-flex min-w-0 max-w-full flex-wrap items-center gap-1 print:hidden"
            >
              {SECTOR_SORT_OPTIONS.map((option) => {
                const active = sortMode === option.mode;
                return (
                  <button
                    key={option.mode}
                    type="button"
                    data-testid={option.testId}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    title={option.title}
                    onClick={() => handleSortSelect(option.mode)}
                    className={
                      active
                        ? "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 font-mono text-[11px] font-bold text-[#7c5a00] transition-all duration-150 active:scale-[0.985] dark:bg-[#241d0c] dark:text-[#f5d57a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                        : "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          ) : null}

          {ownedSectorCount > 0 ? (
            <button
              type="button"
              data-testid="sectors-my-book-filter-btn"
              aria-pressed={mySectorsOnly}
              data-active={mySectorsOnly ? "true" : "false"}
              onClick={handleToggleMySectors}
              title={
                mySectorsOnly
                  ? "Showing sectors with holdings in your book — click to show all sectors"
                  : "Filter to sectors with holdings in your book"
              }
              className={
                mySectorsOnly
                  ? "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-all duration-150 active:scale-[0.985] dark:bg-[#241d0c] dark:text-[#f5d57a] print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                  : "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] active:scale-[0.985] print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              }
            >
              <Briefcase className="size-3.5 shrink-0" aria-hidden="true" />
              <span>My Sectors ({formatInt(ownedSectorCount)})</span>
            </button>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5">
            {leadingCount > 0 ? (
              <Pill variant="green" data-testid="sector-advancing-pill">
                {formatInt(leadingCount)} advancing
              </Pill>
            ) : null}
            {laggingCount > 0 ? (
              <Pill variant="red" data-testid="sector-lagging-pill">
                {formatInt(laggingCount)} lagging
              </Pill>
            ) : null}
            {totalCoveredTickers > 0 ? (
              <Pill variant="gold">
                {formatInt(totalCoveredTickers)} desk-covered
              </Pill>
            ) : null}
          </div>

          {totalCoveredTickers > 0 ? (
            <button
              type="button"
              data-testid="sectors-start-blitz-btn"
              onClick={onStartBlitz}
              title={
                unreviewedCoveredCount > 0
                  ? `Start 30-second sector blitz (${formatInt(unreviewedCoveredCount)} unreviewed covered tickers remaining)`
                  : "All covered sector tickers reviewed today — restart 30-second sector blitz"
              }
              className="al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 font-mono text-[11px] font-bold text-[#7c5a00] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] active:scale-[0.985] dark:bg-[#241d0c] dark:text-[#f5d57a] print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            >
              <Zap className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {unreviewedCoveredCount > 0
                  ? `30s Blitz (${formatInt(unreviewedCoveredCount)} left)`
                  : "30s Blitz · All reviewed"}
              </span>
            </button>
          ) : null}

          {canCompareTopBottom && topSectorRepTicker && bottomSectorRepTicker ? (
            <Link
              href={`/tickers?ticker=${encodeURIComponent(topSectorRepTicker)}&compare=${encodeURIComponent(bottomSectorRepTicker)}`}
              data-testid="sectors-compare-top-bottom-link"
              onClick={() => playDeskSound("tick")}
              title={`Compare #1 sector (${topRow?.sector.name ?? "Leader"}: ${topSectorRepTicker}) vs laggard (${bottomRow?.sector.name ?? "Laggard"}: ${bottomSectorRepTicker})`}
              className="al-chip-btn al-print-hide min-w-0 max-w-full shrink-0 whitespace-nowrap print:hidden hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              style={{
                color: "var(--al-gold)",
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
                background:
                  "color-mix(in srgb, var(--al-gold) 9%, var(--al-surface-card))",
              }}
            >
              <ArrowLeftRight className="size-3 shrink-0" aria-hidden="true" />
              <span>
                Compare {topSectorRepTicker} vs {bottomSectorRepTicker}
              </span>
            </Link>
          ) : null}

          {topSectorRepTicker ? (
            <button
              type="button"
              data-testid="sectors-save-leader-note-btn"
              data-saved={isLeaderNoteSaved ? "true" : "false"}
              onClick={handleSaveLeaderNote}
              title={`Save ${meta.shortLabel} #1 sector rotation leader (${topRow?.sector.name ?? "Leader"}: ${topSectorRepTicker}) to private ticker note`}
              className="al-chip-btn al-print-hide min-w-0 max-w-full shrink-0 whitespace-nowrap print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              style={
                isLeaderNoteSaved
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : undefined
              }
            >
              {isLeaderNoteSaved ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Saved {topSectorRepTicker}</span>
                </>
              ) : (
                <>
                  <NotebookPen
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Save {topSectorRepTicker} Note</span>
                </>
              )}
            </button>
          ) : null}

          <div
            role="group"
            aria-label="Export sector rotation brief"
            className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
          >
            <button
              type="button"
              data-testid="sectors-copy-brief-btn"
              onClick={onCopyBrief}
              title={`Copy ${meta.shortLabel} sector rotation brief as Markdown`}
              className="al-chip-btn max-w-full shrink-0 whitespace-nowrap print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              style={
                copiedBrief
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : undefined
              }
            >
              {copiedBrief ? (
                <span>✓ Copied brief</span>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Rotation Brief</span>
                </>
              )}
            </button>
            <button
              type="button"
              data-testid="sectors-print-btn"
              onClick={onPrint}
              title="Print or save Sector Rotation Matrix as PDF"
              className="al-chip-btn max-w-full shrink-0 whitespace-nowrap print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            >
              <Printer className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>
      </div>

      {totalCoveredTickers > 0 || leaderVsLaggard ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {totalCoveredTickers > 0 ? (
            <div
              className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider">
                Live desk dots:
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="inline-block size-2 rounded-full"
                  style={{ background: "var(--al-bullish)" }}
                  aria-hidden
                />
                Bullish
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="inline-block size-2 rounded-full"
                  style={{ background: "var(--al-amber-bold)" }}
                  aria-hidden
                />
                Neutral
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="inline-block size-2 rounded-full"
                  style={{ background: "var(--al-bearish)" }}
                  aria-hidden
                />
                Bearish
              </span>
              <span className="text-[10px] opacity-80">
                · Tap ticker for 30s brief
              </span>
            </div>
          ) : (
            <span />
          )}

          {leaderVsLaggard ? (
            <Link
              href={`/tickers?ticker=${encodeURIComponent(leaderVsLaggard.leader)}&compare=${encodeURIComponent(leaderVsLaggard.laggard)}`}
              data-testid="sector-compare-leader-laggard"
              title={`Compare leading sector (${leaderVsLaggard.leaderSector}: ${leaderVsLaggard.leader}) vs lagging sector (${leaderVsLaggard.laggardSector}: ${leaderVsLaggard.laggard})`}
              className="al-chip-btn max-w-full shrink-0 sm:whitespace-nowrap hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              style={{
                color: "var(--al-gold)",
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
                background:
                  "color-mix(in srgb, var(--al-gold) 9%, var(--al-surface-card))",
              }}
            >
              <ArrowLeftRight className="size-3 shrink-0" aria-hidden />
              <span>Compare Leader vs Laggard →</span>
            </Link>
          ) : null}
        </div>
      ) : null}

      {allMissing1d ? (
        <p
          className="rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-2 text-xs"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          {isLoading1d
            ? "Loading live 1-day constituent quotes…"
            : "1-day constituent quotes are unavailable right now — switch to 1W or 1M for ETF momentum."}
        </p>
      ) : null}

      {/* Zero-axis scale header */}
      <div className="hidden sm:grid sm:grid-cols-[minmax(0,200px)_1fr_minmax(0,156px)] sm:items-center sm:gap-3 px-2.5 text-[10px] font-mono uppercase tracking-wider text-[var(--al-on-surface-muted)]">
        <span>Sector · ETF</span>
        <div
          data-testid="sector-axis-scale"
          className="flex items-center justify-between tabular-nums"
        >
          <span style={{ color: "var(--al-bearish)" }}>−{pctAxis(maxAbs)}</span>
          <span className="font-bold text-[var(--al-on-surface)]">0%</span>
          <span style={{ color: "var(--al-bullish)" }}>+{pctAxis(maxAbs)}</span>
        </div>
        <span data-testid="sector-axis-column-header" className="text-right">
          {meta.columnHeader}
        </span>
      </div>

      <div className="flex items-center justify-between px-1 text-[10px] font-mono tabular-nums text-[var(--al-on-surface-muted)] sm:hidden">
        <span style={{ color: "var(--al-bearish)" }}>−{pctAxis(maxAbs)}</span>
        <span className="font-bold text-[var(--al-on-surface)]">
          0% axis · {meta.shortLabel}
        </span>
        <span style={{ color: "var(--al-bullish)" }}>+{pctAxis(maxAbs)}</span>
      </div>

      <div className="space-y-1.5">
        {rows.map(({ sector, momentum, breadth, covered }, index) => {
          const val = momentum.value;
          const isPositive = val != null && val > 0;
          const isNegative = val != null && val < 0;
          const barWidthPct =
            val != null && val !== 0
              ? Math.max(4, Math.min(100, (Math.abs(val) / maxAbs) * 100))
              : 0;
          const { advancers, decliners, total } = breadth;
          const moveTone = isPositive
            ? "var(--al-bullish)"
            : isNegative
              ? "var(--al-bearish)"
              : "var(--al-on-surface-muted)";

          return (
            <div
              key={sector.id}
              data-testid="sector-leaderboard-row"
              data-sector-id={sector.id}
              className="al-row-interactive min-w-0 rounded-xl border border-transparent px-2.5 py-2 space-y-2"
            >
              <a
                href={`#sector-${sector.id}`}
                onClick={() => onSelectSectorRow(sector.id, index)}
                className="block min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              >
                <div className="flex flex-col gap-2 sm:grid sm:grid-cols-[minmax(0,200px)_1fr_minmax(0,156px)] sm:items-center sm:gap-3">
                  {/* Identity (+ mobile move readout) */}
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="w-4 shrink-0 font-mono text-[11px] font-bold tabular-nums"
                        style={{
                          color:
                            index === 0
                              ? "var(--al-gold)"
                              : "var(--al-on-surface-muted)",
                        }}
                      >
                        {formatInt(index + 1)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[var(--al-on-surface)]">
                          {sector.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--al-on-surface-muted)]">
                          <span className="font-mono font-semibold">
                            {sector.instrument.ticker}
                          </span>
                          {momentum.source === "basket" ? (
                            <span className="rounded border border-[var(--al-outline)] px-1 text-[9px] uppercase tracking-wide">
                              basket
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Mobile-only right summary */}
                    <div className="shrink-0 text-right sm:hidden">
                      <div
                        className="font-mono text-sm font-bold tabular-nums"
                        style={{ color: moveTone }}
                      >
                        {pct(val)}
                      </div>
                      <div className="text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                        {total > 0 ? (
                          <>
                            <span style={{ color: "var(--al-bullish)" }}>
                              {formatInt(advancers)} up
                            </span>
                            {" / "}
                            <span style={{ color: "var(--al-bearish)" }}>
                              {formatInt(decliners)} down
                            </span>
                          </>
                        ) : (
                          "—"
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Centered zero-axis proportional bar */}
                  <div
                    role="img"
                    aria-label={`${sector.name} (${sector.instrument.ticker}): ${pct(val)} ${meta.ariaUnit}, ${formatInt(advancers)} up and ${formatInt(decliners)} down`}
                    className="relative flex h-3 w-full items-center overflow-hidden rounded-full"
                    style={{ background: "var(--al-bar-track)" }}
                  >
                    <div className="flex h-full w-1/2 justify-end pr-px">
                      {isNegative ? (
                        <div
                          className="al-bar-fill-smooth h-full rounded-l-full"
                          style={{
                            width: `${barWidthPct}%`,
                            background:
                              "linear-gradient(270deg, var(--al-bearish), color-mix(in srgb, var(--al-bearish) 75%, #fb7185))",
                          }}
                        />
                      ) : null}
                    </div>
                    <span
                      aria-hidden
                      className="z-10 h-full w-[2px] shrink-0"
                      style={{
                        background:
                          "color-mix(in srgb, var(--al-on-surface-muted) 45%, transparent)",
                      }}
                    />
                    <div className="flex h-full w-1/2 justify-start pl-px">
                      {isPositive ? (
                        <div
                          className="al-bar-fill-smooth h-full rounded-r-full"
                          style={{
                            width: `${barWidthPct}%`,
                            background:
                              "linear-gradient(90deg, var(--al-bullish), color-mix(in srgb, var(--al-bullish) 75%, #34d399))",
                          }}
                        />
                      ) : null}
                    </div>
                  </div>

                  {/* Desktop right metrics */}
                  <div className="hidden min-w-0 text-right sm:block">
                    <div
                      className="inline-flex items-center justify-end gap-1 font-mono text-sm font-bold tabular-nums"
                      style={{ color: moveTone }}
                    >
                      {isPositive ? (
                        <TrendingUp className="size-3.5 shrink-0" aria-hidden />
                      ) : isNegative ? (
                        <TrendingDown className="size-3.5 shrink-0" aria-hidden />
                      ) : null}
                      {pct(val)}
                    </div>
                    <div className="truncate text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                      {total > 0 ? (
                        <>
                          <span style={{ color: "var(--al-bullish)" }}>
                            {formatInt(advancers)} up
                          </span>
                          {" / "}
                          <span style={{ color: "var(--al-bearish)" }}>
                            {formatInt(decliners)} down
                          </span>
                        </>
                      ) : (
                        "no priced breadth"
                      )}
                    </div>
                  </div>
                </div>
              </a>

              {covered.length > 0 ? (
                <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:pl-6">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                    Desk:
                  </span>
                  {covered.map(({ ticker, consensus }) => {
                    const reviewed = reviewedTickers.has(ticker);
                    return (
                      <button
                        key={ticker}
                        type="button"
                        data-testid={`sector-leaderboard-brief-${ticker}`}
                        data-sector-id={sector.id}
                        data-reviewed={reviewed ? "true" : "false"}
                        onClick={() => onOpenBrief(ticker)}
                        aria-label={`Open 30-second instant brief for ${ticker} (${consensus.signal} consensus${reviewed ? ", reviewed today" : ""})`}
                        title={`Open 30s brief for ${ticker} · ${consensus.signal} (${formatInt(consensus.desks)} ${consensus.desks === 1 ? "desk" : "desks"})${reviewed ? " · Reviewed today" : ""}`}
                        className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-0.5 text-[11px] transition-all duration-150 hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-surface-elevated)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                      >
                        <LiveDeskDot ticker={ticker} consensus={consensus} />
                        <span className="font-mono font-bold text-[var(--al-on-surface)]">
                          {ticker}
                        </span>
                        {reviewed ? (
                          <span
                            data-testid={`sector-reviewed-check-${ticker}`}
                            aria-hidden="true"
                            className="text-[10px] font-bold leading-none text-[var(--al-on-surface-muted)]"
                          >
                            ✓
                          </span>
                        ) : null}
                        <span
                          className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold"
                          style={{ color: "var(--al-gold)" }}
                        >
                          <Zap className="size-2.5 shrink-0" aria-hidden="true" />
                          30s
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SectorPulseCard({
  sector,
  signalMap,
  quoteByTicker,
  reviewedTickers,
  ownedTickersInSector,
  ownedByTicker,
  onOpenBrief,
  staggerIndex,
  magneticProps,
}: {
  sector: SectorRead;
  signalMap: Map<string, LiveSignalConsensus>;
  quoteByTicker: Map<string, QuoteRow>;
  reviewedTickers: ReadonlySet<string>;
  ownedTickersInSector: readonly string[];
  ownedByTicker: ReadonlyMap<string, PortfolioHolding>;
  onOpenBrief: (ticker: string) => void;
  staggerIndex: number;
  magneticProps: MagneticPointerProps<HTMLElement>;
}) {
  const { advancers, decliners, total } = sector.breadth;
  const momentum = sectorMomentum(sector, "1w");
  const accentColor =
    momentum.value != null && momentum.value > 0
      ? "var(--al-bullish)"
      : momentum.value != null && momentum.value < 0
        ? "var(--al-bearish)"
        : "var(--al-gold)";

  const deskTicker = sector.top_movers[0]?.ticker ?? sector.instrument.ticker;
  const advancingPct = total > 0 ? Math.round((advancers / total) * 100) : null;
  const advWidthPct = total > 0 ? (advancers / total) * 100 : 0;
  const decWidthPct = total > 0 ? (decliners / total) * 100 : 0;
  const flatCount = Math.max(0, total - advancers - decliners);
  const flatWidthPct = total > 0 ? (flatCount / total) * 100 : 0;

  const breadthTone =
    advancingPct == null
      ? "var(--al-on-surface-muted)"
      : advancingPct >= 55
        ? "var(--al-bullish)"
        : advancingPct <= 45
          ? "var(--al-bearish)"
          : "var(--al-gold)";

  const hasMovers = sector.top_movers.length > 0 || sector.bottom_movers.length > 0;
  const leader = sector.top_movers[0] ?? null;
  const laggard = sector.bottom_movers[0] ?? null;
  const canCompareLeaderLaggard = Boolean(
    leader &&
      laggard &&
      leader.ticker.trim().toUpperCase() !== laggard.ticker.trim().toUpperCase(),
  );

  const cappedStaggerIdx = Math.min(Math.max(0, staggerIndex), 8);

  return (
    <article
      id={`sector-${sector.id}`}
      data-testid="sector-pulse-card"
      data-sector-id={sector.id}
      {...magneticProps}
      className="al-magnetic-card al-stagger-in relative flex min-w-0 flex-col justify-between overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-4 scroll-mt-24"
      style={{ "--stagger-idx": cappedStaggerIdx } as CSSProperties}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{ background: accentColor }}
      />

      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-lg">{sector.name}</h3>
              <Pill variant="gray" className="shrink-0">
                {formatInt(sector.constituent_count)} names
              </Pill>
              {ownedTickersInSector.length > 0 ? (
                <span
                  data-testid={`sector-in-book-badge-${sector.id}`}
                  title={`Held: ${ownedTickersInSector.join(", ")}`}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold tracking-tight"
                  style={{
                    color: "var(--al-gold)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                    background:
                      "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
                  }}
                >
                  <Briefcase className="size-3 shrink-0" aria-hidden="true" />
                  <span>In Book ({formatInt(ownedTickersInSector.length)})</span>
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
              {sector.instrument.name} ·{" "}
              <span className="font-mono font-semibold">{sector.instrument.ticker}</span>
            </p>
          </div>
          <Link
            href={`/tickers?ticker=${encodeURIComponent(deskTicker)}`}
            aria-label={`Open Decision Desk for ${deskTicker}`}
            className="al-chip-btn shrink-0 whitespace-nowrap hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            style={{
              color: "var(--al-gold)",
              borderColor: "color-mix(in srgb, var(--al-gold) 40%, var(--al-outline))",
              background: "color-mix(in srgb, var(--al-gold) 8%, var(--al-surface-card))",
            }}
          >
            Open Desk →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <MetricChip
            className="min-w-0"
            label="Index / ETF · 1-week"
            value={<ChangeValue value={sector.instrument.change_1w_pct} />}
            sub={
              sector.instrument.price != null
                ? `level ${formatLevel(sector.instrument.price)}`
                : "the sector instrument"
            }
          />
          <MetricChip
            className="min-w-0"
            label="Cap-weighted basket · 1-week"
            value={<ChangeValue value={sector.cap_weighted_change_1w_pct} />}
            sub="weighted by market cap"
          />
          <MetricChip
            className="min-w-0"
            label="Breadth"
            value={
              total > 0
                ? `${formatInt(advancers)} up · ${formatInt(decliners)} down`
                : "—"
            }
            sub={`of ${formatInt(total)} priced names`}
          />
        </div>

        {/* Visual Breadth Ratio Bar */}
        <div
          className="rounded-xl border px-3 py-2.5 space-y-2"
          style={{
            borderColor: "var(--al-outline)",
            background: "color-mix(in srgb, var(--al-surface) 65%, transparent)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                Breadth ratio
              </span>
              {total > 0 ? (
                <span className="text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                  <strong style={{ color: "var(--al-bullish)" }}>{formatInt(advancers)}</strong> up /{" "}
                  <strong style={{ color: "var(--al-bearish)" }}>{formatInt(decliners)}</strong> down
                </span>
              ) : null}
            </div>
            <span
              className="font-mono text-xs font-bold tabular-nums"
              style={{ color: breadthTone }}
            >
              {advancingPct != null ? `${formatInt(advancingPct)}% Advancing` : "No breadth data"}
            </span>
          </div>

          <div
            role="img"
            aria-label={
              total > 0
                ? `Sector breadth: ${formatInt(advancers)} advancing (${formatInt(advancingPct ?? 0)}%), ${formatInt(decliners)} declining out of ${formatInt(total)} priced names`
                : "No breadth data available"
            }
            className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full"
            style={{ background: "var(--al-bar-track)" }}
          >
            {advWidthPct > 0 ? (
              <span
                className="al-bar-fill-smooth h-full first:rounded-l-full last:rounded-r-full"
                style={{ width: `${advWidthPct}%`, background: "var(--al-bullish)" }}
              />
            ) : null}
            {flatWidthPct > 0 ? (
              <span
                className="al-bar-fill-smooth h-full first:rounded-l-full last:rounded-r-full"
                style={{
                  width: `${flatWidthPct}%`,
                  background: "color-mix(in srgb, var(--al-on-surface-muted) 35%, transparent)",
                }}
              />
            ) : null}
            {decWidthPct > 0 ? (
              <span
                className="al-bar-fill-smooth h-full first:rounded-l-full last:rounded-r-full"
                style={{ width: `${decWidthPct}%`, background: "var(--al-bearish)" }}
              />
            ) : null}
          </div>
        </div>
      </div>

      {hasMovers ? (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              ...sector.top_movers.map((m) => ({ ...m, slot: "top" as const })),
              ...sector.bottom_movers.map((m) => ({ ...m, slot: "bot" as const })),
            ].map((m) => {
              const val = m.change_1w_pct;
              const isPositive = val != null && !Number.isNaN(val) && val > 0;
              const isNegative = val != null && !Number.isNaN(val) && val < 0;
              // Only paint red/down-arrow when the return is genuinely negative;
              // positive stocks sitting in the relative laggards slot use a calm muted-positive style.
              const isMutedPositiveLaggard = m.slot === "bot" && isPositive;
              const toneColor = isNegative
                ? "var(--al-bearish)"
                : isPositive
                  ? isMutedPositiveLaggard
                    ? "var(--al-on-surface-muted)"
                    : "var(--al-bullish)"
                  : "var(--al-on-surface-muted)";
              const borderColor = isNegative
                ? "color-mix(in srgb, var(--al-bearish) 30%, var(--al-outline))"
                : isPositive && !isMutedPositiveLaggard
                  ? "color-mix(in srgb, var(--al-bullish) 30%, var(--al-outline))"
                  : "var(--al-outline)";
              const background = isNegative
                ? "color-mix(in srgb, var(--al-bearish) 8%, var(--al-surface-card))"
                : isPositive && !isMutedPositiveLaggard
                  ? "color-mix(in srgb, var(--al-bullish) 8%, var(--al-surface-card))"
                  : "var(--al-surface-card)";
              const coverage = getSignalConsensus(signalMap, m.ticker);
              const polarity = isNegative ? "negative" : isPositive ? "positive" : "flat";
              const normTicker = m.ticker.trim().toUpperCase();
              const normKey = normalizeTickerKey(m.ticker);
              const reviewed = reviewedTickers.has(normTicker);
              const ownedHolding = ownedByTicker.get(normKey) ?? null;
              const isOwnedMover = ownedHolding !== null;
              const isDuplicateMoverSlot =
                m.slot === "bot" &&
                sector.top_movers.some(
                  (tm) => normalizeTickerKey(tm.ticker) === normKey,
                );
              const inBookTitleSuffix = ownedHolding
                ? ` · In Book (${formatSharesLabel(ownedHolding.shares)})`
                : "";

              const linkEl = (
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(m.ticker)}`}
                  data-polarity={polarity}
                  data-in-book={isOwnedMover ? "true" : undefined}
                  title={
                    coverage
                      ? `Open ${m.ticker} on the Decision Desk (${pct(val)} 1W) · ${m.ticker} · ${coverage.signal} consensus${inBookTitleSuffix}`
                      : `Open ${m.ticker} on the Decision Desk (${pct(val)} 1W)${inBookTitleSuffix}`
                  }
                  className="al-chip-btn px-2.5 py-1 font-mono tabular-nums hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                  style={{
                    color: toneColor,
                    borderColor: isOwnedMover
                      ? "color-mix(in srgb, var(--al-gold) 55%, var(--al-outline))"
                      : borderColor,
                    background,
                    boxShadow: isOwnedMover
                      ? "0 0 0 1px color-mix(in srgb, var(--al-gold) 32%, transparent)"
                      : undefined,
                  }}
                >
                  {coverage ? (
                    <LiveDeskDot ticker={m.ticker} consensus={coverage} />
                  ) : null}
                  <span className="font-bold text-foreground">{m.ticker}</span>
                  {isNegative ? (
                    <TrendingDown className="size-3 shrink-0" aria-hidden />
                  ) : isPositive ? (
                    <TrendingUp
                      className="size-3 shrink-0"
                      style={{ color: "var(--al-bullish)" }}
                      aria-hidden
                    />
                  ) : null}
                  <span>{pct(val)}</span>
                  {isOwnedMover ? (
                    <span
                      data-testid={
                        !isDuplicateMoverSlot
                          ? `sector-mover-in-book-${normTicker}`
                          : undefined
                      }
                      title={`In Book (${formatSharesLabel(ownedHolding.shares)})`}
                      aria-hidden="true"
                      className="inline-block size-2 shrink-0 rounded-full"
                      style={{
                        background: "var(--al-gold)",
                        boxShadow:
                          "0 0 0 2px color-mix(in srgb, var(--al-gold) 26%, transparent)",
                      }}
                    />
                  ) : null}
                </Link>
              );

              if (!coverage) {
                return (
                  <span
                    key={`${m.slot}-${m.ticker}`}
                    className="inline-flex max-w-full items-center"
                  >
                    {linkEl}
                  </span>
                );
              }

              const moverQuote = quoteByTicker.get(normTicker);

              return (
                <span
                  key={`${m.slot}-${m.ticker}`}
                  className="inline-flex max-w-full items-center gap-1"
                >
                  <TickerHoverPeek
                    ticker={m.ticker}
                    market={marketForTicker(m.ticker)}
                    signal={coverage.signal}
                    conviction={coverage.avgConviction}
                    evidenceScore={coverage.avgEvidencePct}
                    spotPrice={moverQuote?.price ?? m.price ?? null}
                    changePct={moverQuote?.change_1d_pct ?? null}
                    thesis={coverage.latestThesis}
                    deskSummary={coverage.deskSummary}
                  >
                    {linkEl}
                  </TickerHoverPeek>
                  <button
                    type="button"
                    data-testid={`sector-card-brief-${sector.id}-${normTicker}`}
                    data-reviewed={reviewed ? "true" : "false"}
                    onClick={() => onOpenBrief(normTicker)}
                    aria-label={`Open 30-second instant brief for ${normTicker}${reviewed ? " (reviewed today)" : ""}`}
                    title={`Open 30s instant brief for ${normTicker}${reviewed ? " · Reviewed today" : ""}`}
                    className="inline-flex h-[26px] shrink-0 cursor-pointer items-center gap-0.5 rounded-full border px-2 font-mono text-[10px] font-semibold transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--al-gold)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                    style={{
                      color: "var(--al-gold)",
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 38%, var(--al-outline))",
                      background:
                        "color-mix(in srgb, var(--al-gold) 8%, var(--al-surface-card))",
                    }}
                  >
                    {reviewed ? (
                      <span
                        aria-hidden="true"
                        className="text-[var(--al-on-surface-muted)]"
                      >
                        ✓
                      </span>
                    ) : null}
                    <Zap className="size-2.5 shrink-0" aria-hidden="true" />
                    <span>30s</span>
                  </button>
                </span>
              );
            })}
          </div>

          {canCompareLeaderLaggard && leader && laggard ? (
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5"
              style={{ borderColor: "var(--al-outline)" }}
            >
              <span
                className="min-w-0 truncate font-mono text-[11px]"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {leader.ticker} vs {laggard.ticker}
              </span>
              <Link
                href={`/tickers?ticker=${encodeURIComponent(leader.ticker)}&compare=${encodeURIComponent(laggard.ticker)}`}
                title={`Compare ${leader.ticker} vs ${laggard.ticker} in the Head-to-Head Compare Cockpit`}
                className="al-chip-btn max-w-full shrink-0 sm:whitespace-nowrap hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                style={{
                  color: "var(--al-gold)",
                  borderColor: "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
                  background: "color-mix(in srgb, var(--al-gold) 9%, var(--al-surface-card))",
                }}
              >
                <ArrowLeftRight className="size-3 shrink-0" aria-hidden />
                <span>Compare Leader vs Laggard →</span>
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function SectorPulse() {
  const { market } = useMarket();
  const [horizon, setHorizon] = useState<MomentumHorizon>("1w");
  const [sortSelection, setSortSelection] = useState<{
    market: MarketId;
    mode: SectorPageSortMode;
  }>({ market, mode: "return" });
  const sortMode: SectorPageSortMode =
    sortSelection.market === market ? sortSelection.mode : "return";
  const [mySectorsOnlyMarket, setMySectorsOnlyMarket] =
    useState<MarketId | null>(null);
  const [expandedSectorCardsForFilter, setExpandedSectorCardsForFilter] =
    useState<string | null>(null);
  const [activeBriefTicker, setActiveBriefTicker] = useState<string | null>(
    null,
  );
  const [copiedBrief, setCopiedBrief] = useState(false);
  const copyBriefTimerRef = useRef<number | null>(null);
  const revealScrollRafRef = useRef<number | null>(null);
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const portfolioState = usePortfolioState();
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  const ownedByTicker = useMemo(() => {
    const map = new Map<string, PortfolioHolding>();
    for (const holding of portfolioState.holdings) {
      const key = normalizeTickerKey(holding.ticker);
      if (key && !map.has(key)) {
        map.set(key, holding);
      }
    }
    return map;
  }, [portfolioState.holdings]);

  useEffect(
    () => () => {
      if (copyBriefTimerRef.current !== null) {
        window.clearTimeout(copyBriefTimerRef.current);
      }
      if (
        revealScrollRafRef.current !== null &&
        typeof window !== "undefined"
      ) {
        window.cancelAnimationFrame(revealScrollRafRef.current);
      }
    },
    [],
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["market-sectors", market],
    queryFn: () => api.fetchMarketSectors(market),
    staleTime: 5 * 60 * 1000,
  });

  const { data: liveSignals } = useQuery({
    queryKey: ["sectors", "live-signals", market],
    queryFn: () => api.fetchSignals({ market, page: 1, page_size: 40 }),
    staleTime: 60_000,
    retry: false,
  });

  const canFetchCatalog = typeof api.fetchMarketSectorCatalog === "function";
  const { data: sectorCatalog } = useQuery({
    queryKey: ["market-sector-catalog", market],
    queryFn: () => api.fetchMarketSectorCatalog(market),
    enabled: canFetchCatalog,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const canFetchQuotes = typeof api.fetchMarketQuotes === "function";
  const { data: marketQuotes, isLoading: isLoadingQuotes } = useQuery({
    queryKey: ["market-quotes", market],
    queryFn: () => api.fetchMarketQuotes(market),
    enabled: canFetchQuotes,
    staleTime: 60_000,
    retry: false,
  });

  const canFetchAgents = typeof api.fetchAgents === "function";
  const { data: agentsData } = useQuery({
    queryKey: ["agents"],
    queryFn: () => api.fetchAgents(),
    enabled: canFetchAgents,
    staleTime: 60_000,
    retry: false,
  });

  const signalMap = useMemo(
    () => buildSignalConsensusMap(liveSignals?.items),
    [liveSignals?.items],
  );

  const cardsByTicker = useMemo(() => {
    const grouped = new Map<string, SignalCard[]>();
    for (const card of liveSignals?.items ?? []) {
      const key = card.ticker.trim().toUpperCase();
      if (!key) continue;
      const bucket = grouped.get(key);
      if (bucket) bucket.push(card);
      else grouped.set(key, [card]);
    }
    return grouped;
  }, [liveSignals?.items]);

  const agentNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const agent of agentsData ?? []) {
      if (agent.id != null && agent.name) {
        map.set(agent.id, agent.name);
      }
    }
    return map;
  }, [agentsData]);

  const catalogBySectorId = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const item of sectorCatalog?.sectors ?? []) {
      map.set(item.id, item.constituents ?? []);
    }
    return map;
  }, [sectorCatalog?.sectors]);

  const quoteByTicker = useMemo(() => {
    const map = new Map<string, QuoteRow>();
    for (const row of marketQuotes?.rows ?? []) {
      const sym = row.ticker.trim().toUpperCase();
      if (sym) map.set(sym, row);
    }
    return map;
  }, [marketQuotes?.rows]);

  const stats1dBySector = useMemo(
    () =>
      buildSector1DStatsMap(
        data?.sectors ?? [],
        marketQuotes?.rows,
        catalogBySectorId,
      ),
    [data?.sectors, marketQuotes?.rows, catalogBySectorId],
  );

  const sortedSectors = useMemo(() => {
    const raw = data?.sectors ?? [];
    return [...raw].sort((a, b) => {
      if (sortMode === "alpha") {
        const nameCmp = a.name.localeCompare(b.name, "en-US", {
          sensitivity: "base",
        });
        if (nameCmp !== 0) return nameCmp;
        return a.name.localeCompare(b.name, "en-US");
      }
      if (sortMode === "breadth") {
        const ba = sectorBreadthRatio(a);
        const bb = sectorBreadthRatio(b);
        if (bb !== ba) return bb - ba;
        return compareSectorsByReturn(a, b, horizon, stats1dBySector);
      }
      return compareSectorsByReturn(a, b, horizon, stats1dBySector);
    });
  }, [data?.sectors, horizon, stats1dBySector, sortMode]);

  const coveredBySector = useMemo(() => {
    const map = new Map<
      string,
      Array<{ ticker: string; consensus: LiveSignalConsensus }>
    >();
    for (const sector of sortedSectors) {
      const candidates = collectSectorCandidateTickers(
        sector,
        catalogBySectorId.get(sector.id),
        stats1dBySector.get(sector.id)?.tickers,
      );
      const covered = candidates
        .map((ticker, discoveryIndex) => {
          const consensus = signalMap.get(ticker);
          return consensus ? { ticker, consensus, discoveryIndex } : null;
        })
        .filter(
          (
            item,
          ): item is {
            ticker: string;
            consensus: LiveSignalConsensus;
            discoveryIndex: number;
          } => item !== null,
        )
        .sort(
          (a, b) =>
            b.consensus.desks - a.consensus.desks ||
            a.discoveryIndex - b.discoveryIndex,
        )
        .map(({ ticker, consensus }) => ({ ticker, consensus }));
      map.set(sector.id, covered);
    }
    return map;
  }, [sortedSectors, catalogBySectorId, stats1dBySector, signalMap]);

  const ownedTickersBySector = useMemo(() => {
    const map = new Map<string, string[]>();
    if (ownedByTicker.size === 0) return map;
    for (const sector of sortedSectors) {
      const matched = computeOwnedTickersInSector(
        sector,
        portfolioState.holdings,
        ownedByTicker,
        market,
        catalogBySectorId.get(sector.id),
        stats1dBySector.get(sector.id)?.tickers,
      );
      if (matched.length > 0) {
        map.set(sector.id, matched);
      }
    }
    return map;
  }, [
    sortedSectors,
    portfolioState.holdings,
    ownedByTicker,
    market,
    catalogBySectorId,
    stats1dBySector,
  ]);

  const ownedSectorCount = ownedTickersBySector.size;
  const mySectorsOnly =
    mySectorsOnlyMarket === market && ownedSectorCount > 0;

  const displayedSectors = useMemo(() => {
    if (!mySectorsOnly) return sortedSectors;
    return sortedSectors.filter((sector) =>
      ownedTickersBySector.has(sector.id),
    );
  }, [sortedSectors, mySectorsOnly, ownedTickersBySector]);

  const sectorCardsFilterSignature = [
    market,
    horizon,
    sortMode,
    mySectorsOnly,
    displayedSectors.length,
  ].join("|");
  const isSectorCardsSliced =
    displayedSectors.length > DEFAULT_VISIBLE_SECTOR_CARDS;
  const showAllSectorCards =
    expandedSectorCardsForFilter === sectorCardsFilterSignature;
  const visibleSectorCards = useMemo(
    () =>
      showAllSectorCards || !isSectorCardsSliced
        ? displayedSectors
        : displayedSectors.slice(0, DEFAULT_VISIBLE_SECTOR_CARDS),
    [displayedSectors, showAllSectorCards, isSectorCardsSliced],
  );

  const handleToggleAllSectorCards = () => {
    playDeskSound("tick");
    setExpandedSectorCardsForFilter((prev) =>
      prev === sectorCardsFilterSignature ? null : sectorCardsFilterSignature,
    );
  };

  const handleRevealSectorCard = (sectorId: string, index: number) => {
    if (index >= DEFAULT_VISIBLE_SECTOR_CARDS && !showAllSectorCards) {
      setExpandedSectorCardsForFilter(sectorCardsFilterSignature);
      if (typeof window !== "undefined") {
        if (revealScrollRafRef.current !== null) {
          window.cancelAnimationFrame(revealScrollRafRef.current);
        }
        revealScrollRafRef.current = window.requestAnimationFrame(() => {
          revealScrollRafRef.current = null;
          const target = document.getElementById(`sector-${sectorId}`);
          if (target && typeof target.scrollIntoView === "function") {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      }
    }
  };

  const coveredSectorTickersQueue = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const sector of displayedSectors) {
      for (const item of coveredBySector.get(sector.id) ?? []) {
        if (seen.has(item.ticker)) continue;
        seen.add(item.ticker);
        out.push(item.ticker);
      }
    }
    return out;
  }, [displayedSectors, coveredBySector]);

  const firstUnreviewedTicker = useMemo(
    () =>
      coveredSectorTickersQueue.find(
        (ticker) => !reviewedTickers.has(ticker),
      ) ?? null,
    [coveredSectorTickersQueue, reviewedTickers],
  );

  const unreviewedCoveredCount = useMemo(
    () =>
      coveredSectorTickersQueue.reduce(
        (acc, ticker) => acc + (reviewedTickers.has(ticker) ? 0 : 1),
        0,
      ),
    [coveredSectorTickersQueue, reviewedTickers],
  );

  const handleToggleMySectorsOnly = () => {
    playDeskSound("tick");
    setExpandedSectorCardsForFilter(null);
    setMySectorsOnlyMarket((prev) => (prev === market ? null : market));
  };

  const handleStartBlitz = () => {
    const target =
      firstUnreviewedTicker ?? coveredSectorTickersQueue[0] ?? null;
    if (!target) return;
    playDeskSound("tick");
    setActiveBriefTicker(target);
  };

  const handleOpenBrief = (ticker: string) => {
    const sym = ticker.trim().toUpperCase();
    if (sym) setActiveBriefTicker(sym);
  };

  const handleHorizonChange = (next: MomentumHorizon) => {
    playDeskSound("tick");
    setExpandedSectorCardsForFilter(null);
    setHorizon(next);
    if (copyBriefTimerRef.current !== null) {
      window.clearTimeout(copyBriefTimerRef.current);
      copyBriefTimerRef.current = null;
    }
    setCopiedBrief(false);
  };

  const handleSortModeChange = (next: SectorPageSortMode) => {
    playDeskSound("tick");
    setExpandedSectorCardsForFilter(null);
    setSortSelection({ market, mode: next });
    if (copyBriefTimerRef.current !== null) {
      window.clearTimeout(copyBriefTimerRef.current);
      copyBriefTimerRef.current = null;
    }
    setCopiedBrief(false);
  };

  const briefRows = useMemo<SectorRotationBriefRow[]>(
    () =>
      displayedSectors.map((sector, index) => {
        const stats1d = stats1dBySector.get(sector.id);
        return {
          rank: index + 1,
          sectorName: sector.name,
          ticker: sector.instrument.ticker,
          returnValue: sectorMomentum(sector, horizon, stats1d).value,
          covered: (coveredBySector.get(sector.id) ?? []).slice(0, 3),
        };
      }),
    [displayedSectors, horizon, stats1dBySector, coveredBySector],
  );

  const printSummary = useMemo(
    () => computeRotationSpreadSummary(briefRows),
    [briefRows],
  );

  const snapshotDate = new Date().toISOString().slice(0, 10);
  const marketBadge = formatMarketBadge(market);

  const handleCopyBrief = async () => {
    playDeskSound("tick");
    const markdown = buildSectorRotationBriefMarkdown({
      market,
      horizon,
      rows: briefRows,
      snapshotDate,
    });
    const copied = await copyTextToClipboard(markdown);
    if (copied) {
      setCopiedBrief(true);
      if (copyBriefTimerRef.current !== null) {
        window.clearTimeout(copyBriefTimerRef.current);
      }
      copyBriefTimerRef.current = window.setTimeout(() => {
        setCopiedBrief(false);
        copyBriefTimerRef.current = null;
      }, 2000);
    }
  };

  const handlePrint = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  if (isError) {
    return (
      <ErrorState
        title="Failed to load sector data"
        detail={String(error)}
        onRetry={() => refetch()}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (sortedSectors.length === 0) {
    return <EmptyState title="No sectors configured for this market" />;
  }

  return (
    <div className="min-w-0 space-y-5">
      <section
        data-testid="sectors-print-header"
        aria-label="Sector rotation matrix print header"
        className="al-print-block hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-3 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Sector Rotation Matrix ({marketBadge} · {HORIZON_META[horizon].shortLabel})
          </h2>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
            Snapshot: {snapshotDate}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">Leader:</strong>{" "}
            {printSummary.leaderName} ({printSummary.leaderRet})
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">Laggard:</strong>{" "}
            {printSummary.laggardName} ({printSummary.laggardRet})
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">Dispersion:</strong>{" "}
            {printSummary.spread}
          </span>
        </div>
        <p className="mt-1 text-[10px] leading-4 text-[var(--al-on-surface-muted)]">
          Live sector momentum &amp; multi-desk stances · Not financial advice.
        </p>
      </section>

      <SectorRotationLeaderboard
        market={market}
        sectors={displayedSectors}
        horizon={horizon}
        onHorizonChange={handleHorizonChange}
        sortMode={sortMode}
        onSortModeChange={handleSortModeChange}
        stats1dBySector={stats1dBySector}
        isLoading1d={canFetchQuotes && isLoadingQuotes}
        coveredBySector={coveredBySector}
        totalCoveredTickers={coveredSectorTickersQueue.length}
        unreviewedCoveredCount={unreviewedCoveredCount}
        reviewedTickers={reviewedTickers}
        ownedSectorCount={ownedSectorCount}
        mySectorsOnly={mySectorsOnly}
        onToggleMySectorsOnly={handleToggleMySectorsOnly}
        onStartBlitz={handleStartBlitz}
        onOpenBrief={handleOpenBrief}
        onSelectSectorRow={handleRevealSectorCard}
        copiedBrief={copiedBrief}
        onCopyBrief={handleCopyBrief}
        onPrint={handlePrint}
      />
      <div
        data-testid="sector-cards-grid"
        className="grid gap-4 md:grid-cols-2"
      >
        {visibleSectorCards.map((s, idx) => (
          <SectorPulseCard
            key={`${market}:${horizon}:${s.id}`}
            sector={s}
            signalMap={signalMap}
            quoteByTicker={quoteByTicker}
            reviewedTickers={reviewedTickers}
            ownedTickersInSector={
              ownedTickersBySector.get(s.id) ?? EMPTY_OWNED_TICKERS
            }
            ownedByTicker={ownedByTicker}
            onOpenBrief={handleOpenBrief}
            staggerIndex={idx}
            magneticProps={magneticCardProps}
          />
        ))}
      </div>

      {isSectorCardsSliced ? (
        <div
          data-testid="sectors-cards-pagination-bar"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-white px-4 py-2.5 text-xs shadow-xs dark:bg-[#161e2e]"
        >
          <span
            className="font-medium tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Showing {formatInt(visibleSectorCards.length)} of{" "}
            {formatInt(displayedSectors.length)} sectors
          </span>
          <button
            type="button"
            data-testid="sectors-toggle-all-cards"
            aria-expanded={showAllSectorCards}
            onClick={handleToggleAllSectorCards}
            className="inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold tabular-nums text-[#7c5a00] transition-all duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
          >
            <span>
              {showAllSectorCards
                ? `Show top ${DEFAULT_VISIBLE_SECTOR_CARDS}`
                : `Show all ${formatInt(displayedSectors.length)}`}
            </span>
            <ChevronDown
              className={`size-3.5 shrink-0 transition-transform duration-150${
                showAllSectorCards ? " rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>
        </div>
      ) : null}

      <InstantThesisPulseModal
        ticker={activeBriefTicker}
        cards={
          activeBriefTicker
            ? (cardsByTicker.get(activeBriefTicker) ?? [])
            : []
        }
        agentNames={agentNameById.size > 0 ? agentNameById : undefined}
        tickerQueue={coveredSectorTickersQueue}
        reviewedTickers={reviewedTickers}
        onToggleReviewed={toggleReviewed}
        onNavigateTicker={(next) =>
          setActiveBriefTicker(next.trim().toUpperCase())
        }
        onClose={() => setActiveBriefTicker(null)}
      />
    </div>
  );
}

function ArchiveTab() {
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["reports", { page }],
    queryFn: () => api.fetchReports({ page, page_size: PAGE_SIZE }),
  });

  const total = data?.total ?? 0;
  const totalPages = total ? Math.ceil(total / PAGE_SIZE) : 1;

  if (isError) {
    return (
      <ErrorState
        title="Failed to load archive"
        detail={String(error)}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <p
        data-testid="sectors-archive-intro"
        className="text-sm leading-6"
        style={{ color: "var(--al-on-surface-muted)" }}
      >
        Legacy sector reports kept for audit.
      </p>
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : total === 0 ? (
        <EmptyState
          title="No archived reports yet"
          detail="Current runs produce per-stock signal cards."
        />
      ) : (
        <section className="overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-2 shadow-[var(--al-shadow-premium)]">
          <ReportTable reports={data?.items ?? []} />
        </section>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
          >
            ← Previous
          </button>
          <span className="text-sm text-muted-foreground tabular-nums">
            Page {formatInt(page)} of {formatInt(totalPages)}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}

export default function SectorsPage() {
  const { market } = useMarket();
  const [tab, setTab] = useState<"pulse" | "archive">("pulse");

  return (
    <div className="min-w-0 space-y-6">
      <div className="al-print-hide print:hidden">
        <HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />
      </div>
      <header className="min-w-0 max-w-full space-y-2">
        <div className="al-eyebrow">Sector research · {MARKET_LABELS[market].name}</div>
        <h1 className="text-3xl md:text-4xl">Sectors</h1>
        <p
          data-testid="sectors-header-subtitle"
          className="max-w-3xl text-sm leading-6"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          Sector ETF momentum, breadth, and desk coverage.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Sector views"
        className="al-print-hide inline-flex min-w-0 max-w-full flex-wrap gap-1 rounded-full border border-[var(--al-outline)] bg-white p-1 text-sm dark:bg-[#161e2e] print:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "pulse"}
          onClick={() => setTab("pulse")}
          data-active={tab === "pulse"}
          className={
            tab === "pulse"
              ? "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a]"
              : "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-transparent px-3 py-1 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
          }
        >
          Sector pulse
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "archive"}
          onClick={() => setTab("archive")}
          data-active={tab === "archive"}
          className={
            tab === "archive"
              ? "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a]"
              : "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-transparent px-3 py-1 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
          }
        >
          Archive
        </button>
      </div>

      {tab === "pulse" ? <SectorPulse key={market} /> : <ArchiveTab />}
    </div>
  );
}
