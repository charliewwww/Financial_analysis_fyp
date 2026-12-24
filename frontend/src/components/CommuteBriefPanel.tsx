"use client";

import Link from "next/link";
import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  QueryClient,
  QueryClientContext,
  useQueries,
} from "@tanstack/react-query";
import {
  Activity,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ImageDown,
  Printer,
  RefreshCw,
  Scale,
  Search,
  SlidersHorizontal,
  Star,
  StickyNote,
  X,
  Zap,
} from "lucide-react";

import * as api from "@/lib/api";
import { stripCitationTags } from "@/lib/citations";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import { armTickerPlanAlerts, useLevelAlerts } from "@/lib/level-alerts-store";
import { marketForTicker, type MarketId } from "@/lib/market-context";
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
  extractPriceLevels,
  type ExtractedPriceLevels,
} from "@/lib/price-levels";
import {
  downloadDailyBriefShareCardPng,
  type DailyBriefShareCardRow,
} from "@/lib/share-card-export";
import { downloadMarkdownFile } from "@/lib/tear-sheet";
import {
  computeTickerVisitDeltas,
  readLastSeenSnapshots,
  saveLastSeenSnapshots,
  type TickerDriftDelta,
  type TickerVisitSnapshot,
} from "@/lib/thesis-drift-store";
import {
  normalizeNoteTicker,
  useTickerNotes,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";
import { useTradeJournal } from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";
import type { Signal, SignalCard } from "@/types/api";
import { Pill, type PillVariant } from "@/components/primitives";
import { TickerHoverPeek } from "@/components/TickerHoverPeek";

export const COMMUTE_ROUTINE_STORAGE_KEY = "marketpulse-commute-routine";
const COMMUTE_ROUTINE_EVENT = "marketpulse-commute-routine-change";

export type TriageBucket = "action" | "watch" | "ignore";
export type TriageFilter = "all" | TriageBucket | "gaps" | "personal";
export type CommuteMarketScope = "active" | "combined";

export interface CommuteRoutineState {
  post_us_close: boolean;
  hkex_lunch: boolean;
  pre_us_open: boolean;
}

export const DEFAULT_COMMUTE_ROUTINE: CommuteRoutineState = {
  post_us_close: true,
  hkex_lunch: true,
  pre_us_open: false,
};

const DEFAULT_ROUTINE_JSON = JSON.stringify(DEFAULT_COMMUTE_ROUTINE);

export interface CommuteRoutinePreset {
  key: keyof CommuteRoutineState;
  label: string;
  description: string;
}

export const COMMUTE_ROUTINE_PRESETS: readonly CommuteRoutinePreset[] = [
  {
    key: "post_us_close",
    label: "08:15 HKT · Post-US Close Brief",
    description: "Catch overnight US moves on your morning commute.",
  },
  {
    key: "hkex_lunch",
    label: "12:15 HKT · HKEX Lunch Check",
    description: "Review morning HKEX setups during midday break.",
  },
  {
    key: "pre_us_open",
    label: "21:00 HKT · Pre-US Open Plan",
    description: "Set alerts or limit orders before US cash open.",
  },
] as const;

export interface MarketSessionSnapshot {
  hkexStatus: "Open" | "Lunch" | "After-Hours";
  hkexLabel: string;
  usStatus: "Open" | "Pre-Market" | "Closed";
  usLabel: string;
  hktTime: string;
}

export interface CommuteBriefRow {
  ticker: string;
  displayName: string | null;
  market: MarketId;
  consensusSignal: Signal;
  bullish: number;
  neutral: number;
  bearish: number;
  deskCount: number;
  avgEvidencePct: number | null;
  avgConviction?: number | null;
  bottomLine: string;
  catalyst?: string | null;
  cards?: SignalCard[];
  bucket: TriageBucket;
  inWatchlist: boolean;
  comparePeer: string;
}

export interface CommuteBriefPanelProps {
  /** Live Stage-1 signal cards across US & HKEX. */
  cards: SignalCard[];
  /** Currently selected market in the app shell ("us" | "hk"). */
  activeMarket: MarketId;
  /** Optional saved watchlist tickers to highlight and prioritize for refresh. */
  watchlistTickers?: string[];
  /** Optional loading state while Stage-1 signals are fetching. */
  isLoading?: boolean;
  /** Optional set of tickers already triaged today (HKT). */
  reviewedTickers?: ReadonlySet<string>;
  /** Optional callback to clear today's reviewed progress. */
  onClearReviewed?: () => void;
  /** Optional callback fired after a watchlist refresh batch is queued. */
  onBatchQueued?: () => void;
  /** Optional callback to open the 30-second instant brief drawer for a ticker. */
  onQuickBrief?: (ticker: string, orderedTickers?: string[]) => void;
  /** Optional fixed clock for deterministic rendering in tests. */
  now?: Date;
}

const STARTER_FALLBACK: Record<MarketId, readonly string[]> = {
  us: ["NVDA", "MSFT", "LLY"],
  hk: ["0700.HK", "9988.HK", "1299.HK"],
};

const TICKER_DISPLAY_NAMES: Record<string, string> = {
  NVDA: "NVIDIA",
  MSFT: "Microsoft",
  LLY: "Eli Lilly",
  TSLA: "Tesla",
  TSM: "TSMC",
  AMD: "AMD",
  AAPL: "Apple",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  GOOG: "Alphabet",
  META: "Meta",
  AVGO: "Broadcom",
  NFLX: "Netflix",
  JPM: "JPMorgan Chase",
  "0700.HK": "Tencent 騰訊",
  "9988.HK": "Alibaba 阿里巴巴",
  "1299.HK": "AIA 友邦",
  "0005.HK": "HSBC 滙豐",
  "3690.HK": "Meituan 美團",
  "9618.HK": "JD.com 京東",
  "1810.HK": "Xiaomi 小米",
  "1398.HK": "ICBC 工商銀行",
  "0388.HK": "HKEX 香港交易所",
  "0941.HK": "China Mobile 中國移動",
  "9999.HK": "NetEase 網易",
  "2318.HK": "Ping An 中國平安",
  "1211.HK": "BYD 比亞迪",
  "0981.HK": "SMIC 中芯國際",
  "9888.HK": "Baidu 百度",
};

/**
 * Strict editorial palette: soft sage emerald and restrained crimson
 * are used ONLY on true directional market signals (BULLISH / BEARISH).
 */
const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

const TRIAGE_META: Record<
  TriageBucket,
  { label: string; hint: string; emptyCopy: string }
> = {
  action: {
    label: "Action / Review",
    hint: "Directional consensus, ≥75% evidence, ≥2 desks aligned",
    emptyCopy:
      "No high-conviction directional setups right now — check Watch Levels or refresh.",
  },
  watch: {
    label: "Watch Levels",
    hint: "Split desk debate or directional thesis under 75% evidence",
    emptyCopy: "No split or low-evidence tickers waiting on levels right now.",
  },
  ignore: {
    label: "Safe to Ignore",
    hint: "Neutral consensus with no clear edge — skip the FOMO",
    emptyCopy:
      "Nothing in Safe to Ignore — every covered stock currently shows an active signal or split debate.",
  },
};

const GAPS_FILTER_META = {
  label: "Gaps (≥3%)",
  hint: "Large ≥3.0% single-session move — verify entry & stop levels before market open",
  emptyCopy: "No ≥3.0% gap movers in this scope right now.",
} as const;

const PERSONAL_FILTER_META = {
  label: "My Book & Notes",
  hint: "Stocks held in your Personal Portfolio or tagged with a private thesis note",
  emptyCopy: "No portfolio holdings or private notes match this scope right now.",
} as const;

const BUCKET_ORDER: Record<TriageBucket, number> = {
  action: 0,
  watch: 1,
  ignore: 2,
};

function normalizeSignal(raw: string | null | undefined): Signal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function confidenceToPct(value: number | null | undefined): number | null {
  if (value == null || Number.isNaN(value)) return null;
  const normalized = value <= 1 ? value * 100 : value <= 10 ? value * 10 : value;
  return Math.max(0, Math.min(Math.round(normalized), 100));
}

function resolveConsensusSignal(
  bullish: number,
  neutral: number,
  bearish: number,
): Signal {
  if (bullish > bearish && bullish >= neutral) return "BULLISH";
  if (bearish > bullish && bearish >= neutral) return "BEARISH";
  return "NEUTRAL";
}

function compareLeadPriority(a: SignalCard, b: SignalCard): number {
  const convA =
    a.conviction_stated !== false &&
    typeof a.conviction === "number" &&
    Number.isFinite(a.conviction)
      ? a.conviction
      : -1;
  const convB =
    b.conviction_stated !== false &&
    typeof b.conviction === "number" &&
    Number.isFinite(b.conviction)
      ? b.conviction
      : -1;
  if (convA !== convB) return convB - convA;

  const confA = confidenceToPct(a.confidence) ?? -1;
  const confB = confidenceToPct(b.confidence) ?? -1;
  if (confA !== confB) return confB - confA;

  const tA = Date.parse(a.created_at);
  const tB = Date.parse(b.created_at);
  if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
    return tB - tA;
  }
  return b.id - a.id;
}

export function classifyTriageBucket(input: {
  consensusSignal: Signal;
  bullish: number;
  neutral: number;
  bearish: number;
  avgEvidencePct: number | null;
}): TriageBucket {
  const evidence = input.avgEvidencePct ?? 0;
  const hasDirectionalConsensus =
    input.consensusSignal === "BULLISH" || input.consensusSignal === "BEARISH";
  const hasMajorityAgreement =
    (input.consensusSignal === "BULLISH" && input.bullish >= 2) ||
    (input.consensusSignal === "BEARISH" && input.bearish >= 2);

  if (hasDirectionalConsensus && hasMajorityAgreement && evidence >= 75) {
    return "action";
  }

  const isDirectionalSplit =
    input.bullish > 0 &&
    input.bearish > 0 &&
    input.bullish + input.bearish > input.neutral;

  if (hasDirectionalConsensus || isDirectionalSplit) {
    return "watch";
  }

  return "ignore";
}

function extractZonedParts(
  date: Date,
  timeZone: string,
): {
  weekday: string;
  hour: number;
  minute: number;
  timeText: string;
  offsetHours: number | null;
} {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZoneName: "shortOffset",
    }).formatToParts(date);

    const map = new Map(parts.map((p) => [p.type, p.value]));
    const weekday = map.get("weekday") ?? "Mon";
    const rawHour = Number(map.get("hour") ?? "0");
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(map.get("minute") ?? "0");
    const timeText = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    const tzName = map.get("timeZoneName") ?? "";
    const offsetMatch = tzName.match(/([+-]\d{1,2})/);
    const offsetHours = offsetMatch ? Number(offsetMatch[1]) : null;
    return { weekday, hour, minute, timeText, offsetHours };
  } catch {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const weekday = map.get("weekday") ?? "Mon";
    const rawHour = Number(map.get("hour") ?? "0");
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(map.get("minute") ?? "0");
    const timeText = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    return { weekday, hour, minute, timeText, offsetHours: null };
  }
}

export function computeMarketSessions(date: Date): MarketSessionSnapshot {
  const hk = extractZonedParts(date, "Asia/Hong_Kong");
  const us = extractZonedParts(date, "America/New_York");

  const hkWeekday = hk.weekday !== "Sat" && hk.weekday !== "Sun";
  const hkMins = hk.hour * 60 + hk.minute;
  let hkexStatus: MarketSessionSnapshot["hkexStatus"] = "After-Hours";
  if (hkWeekday) {
    if (
      (hkMins >= 9 * 60 + 30 && hkMins < 12 * 60) ||
      (hkMins >= 13 * 60 && hkMins < 16 * 60)
    ) {
      hkexStatus = "Open";
    } else if (hkMins >= 12 * 60 && hkMins < 13 * 60) {
      hkexStatus = "Lunch";
    }
  }

  const usWeekday = us.weekday !== "Sat" && us.weekday !== "Sun";
  const usMins = us.hour * 60 + us.minute;
  const usOpenHkt = us.offsetHours === -5 ? "22:30 HKT" : "21:30 HKT";
  let usStatus: MarketSessionSnapshot["usStatus"] = "Closed";
  let usLabel = `Closed · ${usOpenHkt}`;
  if (usWeekday) {
    if (usMins >= 9 * 60 + 30 && usMins < 16 * 60) {
      usStatus = "Open";
      usLabel = "Open";
    } else if (usMins >= 4 * 60 && usMins < 9 * 60 + 30) {
      usStatus = "Pre-Market";
      usLabel = "Pre-Market";
    }
  }

  return {
    hkexStatus,
    hkexLabel: hkexStatus,
    usStatus,
    usLabel,
    hktTime: hk.timeText,
  };
}

// ── SSR-safe minute clock via useSyncExternalStore ───────────────────────────

const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;
let clockTickMs = 0;

function subscribeClock(onStoreChange: () => void): () => void {
  clockTickMs = Date.now();
  clockListeners.add(onStoreChange);
  if (!clockTimer && typeof window !== "undefined") {
    clockTimer = setInterval(() => {
      clockTickMs = Date.now();
      for (const listener of clockListeners) listener();
    }, 30_000);
  }
  return () => {
    clockListeners.delete(onStoreChange);
    if (clockListeners.size === 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

function getClockSnapshot(): number {
  if (clockTickMs === 0) clockTickMs = Date.now();
  return clockTickMs;
}

function getServerClockSnapshot(): null {
  return null;
}

function subscribeHydrated(): () => void {
  return () => {};
}

function getClientHydrated(): boolean {
  return true;
}

function getServerHydrated(): boolean {
  return false;
}

// ── SSR-safe localStorage routine store via useSyncExternalStore ─────────────

function subscribeRoutine(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === COMMUTE_ROUTINE_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(COMMUTE_ROUTINE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(COMMUTE_ROUTINE_EVENT, handleCustom);
  };
}

function getRoutineSnapshot(): string {
  if (typeof window === "undefined") return DEFAULT_ROUTINE_JSON;
  try {
    return (
      window.localStorage.getItem(COMMUTE_ROUTINE_STORAGE_KEY) ??
      DEFAULT_ROUTINE_JSON
    );
  } catch {
    return DEFAULT_ROUTINE_JSON;
  }
}

function getServerRoutineSnapshot(): string {
  return DEFAULT_ROUTINE_JSON;
}

function parseRoutine(raw: string): CommuteRoutineState {
  try {
    const parsed = JSON.parse(raw) as Partial<CommuteRoutineState>;
    return {
      post_us_close:
        typeof parsed.post_us_close === "boolean"
          ? parsed.post_us_close
          : DEFAULT_COMMUTE_ROUTINE.post_us_close,
      hkex_lunch:
        typeof parsed.hkex_lunch === "boolean"
          ? parsed.hkex_lunch
          : DEFAULT_COMMUTE_ROUTINE.hkex_lunch,
      pre_us_open:
        typeof parsed.pre_us_open === "boolean"
          ? parsed.pre_us_open
          : DEFAULT_COMMUTE_ROUTINE.pre_us_open,
    };
  } catch {
    return { ...DEFAULT_COMMUTE_ROUTINE };
  }
}

function writeRoutine(next: CommuteRoutineState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      COMMUTE_ROUTINE_STORAGE_KEY,
      JSON.stringify(next),
    );
    window.dispatchEvent(new Event(COMMUTE_ROUTINE_EVENT));
  } catch {
    /* ignore storage quota / private mode failures */
  }
}

// ── Commute Brief Aggregation & Export ───────────────────────────────────────

export function buildCommuteBriefRows(
  cards: SignalCard[],
  activeMarket: MarketId,
  watchlistTickers?: string[],
): CommuteBriefRow[] {
  const watchlistSet = new Set(
    (watchlistTickers ?? [])
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean),
  );

  const grouped = new Map<string, SignalCard[]>();
  for (const card of cards ?? []) {
    const key = card.ticker.trim().toUpperCase();
    if (!key) continue;
    const list = grouped.get(key);
    if (list) list.push(card);
    else grouped.set(key, [card]);
  }

  const interim: Omit<CommuteBriefRow, "comparePeer">[] = [];

  for (const [ticker, rawCards] of grouped.entries()) {
    const sorted = [...rawCards].sort((a, b) => {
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
    let evidenceSum = 0;
    let evidenceCount = 0;
    let convictionSum = 0;
    let convictionCount = 0;

    for (const card of deskCards) {
      const sig = normalizeSignal(card.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;

      const pct = confidenceToPct(card.confidence);
      if (pct != null) {
        evidenceSum += pct;
        evidenceCount += 1;
      }

      if (
        card.conviction_stated !== false &&
        typeof card.conviction === "number" &&
        Number.isFinite(card.conviction) &&
        card.conviction > 0
      ) {
        convictionSum += card.conviction;
        convictionCount += 1;
      }
    }

    const consensusSignal = resolveConsensusSignal(bullish, neutral, bearish);
    const matching = deskCards.filter(
      (c) => normalizeSignal(c.signal) === consensusSignal,
    );
    const rankedPool = [...(matching.length > 0 ? matching : deskCards)].sort(
      compareLeadPriority,
    );
    const leadCard = rankedPool[0] ?? sorted[0];

    const avgEvidencePct =
      evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;
    const avgConviction =
      convictionCount > 0
        ? Math.round((convictionSum / convictionCount) * 10) / 10
        : null;

    const rawThesis =
      (leadCard.one_line?.trim() ? leadCard.one_line : null) ??
      rankedPool.find((c) => c.one_line?.trim())?.one_line ??
      deskCards.find((c) => c.one_line?.trim())?.one_line ??
      (leadCard.key_catalyst?.trim() ? leadCard.key_catalyst : null) ??
      rankedPool.find((c) => c.key_catalyst?.trim())?.key_catalyst ??
      "";

    const cleanBottomLine =
      stripCitationTags(rawThesis) || "4-desk consensus ready to inspect.";

    const rawCatalyst =
      (leadCard.key_catalyst?.trim() ? leadCard.key_catalyst : null) ??
      rankedPool.find((c) => c.key_catalyst?.trim())?.key_catalyst ??
      deskCards.find((c) => c.key_catalyst?.trim())?.key_catalyst ??
      null;
    const cleanCatalyst = rawCatalyst
      ? stripCitationTags(rawCatalyst) || null
      : null;

    const seenRowCardIds = new Set<number>();
    const orderedRowCards: SignalCard[] = [];
    for (const card of [...rankedPool, ...deskCards]) {
      if (seenRowCardIds.has(card.id)) continue;
      seenRowCardIds.add(card.id);
      orderedRowCards.push(card);
    }

    const bucket = classifyTriageBucket({
      consensusSignal,
      bullish,
      neutral,
      bearish,
      avgEvidencePct,
    });

    interim.push({
      ticker,
      displayName: TICKER_DISPLAY_NAMES[ticker] ?? null,
      market: marketForTicker(ticker),
      consensusSignal,
      bullish,
      neutral,
      bearish,
      deskCount: deskCards.length,
      avgEvidencePct,
      avgConviction,
      bottomLine: cleanBottomLine,
      catalyst: cleanCatalyst,
      cards: orderedRowCards,
      bucket,
      inWatchlist: watchlistSet.has(ticker),
    });
  }

  interim.sort((a, b) => {
    const bucketDiff = BUCKET_ORDER[a.bucket] - BUCKET_ORDER[b.bucket];
    if (bucketDiff !== 0) return bucketDiff;
    if (a.inWatchlist !== b.inWatchlist) return a.inWatchlist ? -1 : 1;
    const marketRankA = a.market === activeMarket ? 0 : 1;
    const marketRankB = b.market === activeMarket ? 0 : 1;
    if (marketRankA !== marketRankB) return marketRankA - marketRankB;
    const evidDiff = (b.avgEvidencePct ?? -1) - (a.avgEvidencePct ?? -1);
    if (evidDiff !== 0) return evidDiff;
    return a.ticker.localeCompare(b.ticker);
  });

  const byMarket: Record<MarketId, string[]> = { us: [], hk: [] };
  for (const row of interim) {
    byMarket[row.market].push(row.ticker);
  }

  return interim.map((row) => {
    const peers = byMarket[row.market];
    let comparePeer: string;
    if (peers.length > 1) {
      const idx = peers.indexOf(row.ticker);
      comparePeer = peers[(idx + 1) % peers.length];
    } else {
      const crossFlagship = row.market === "us" ? "0700.HK" : "NVDA";
      comparePeer =
        crossFlagship !== row.ticker
          ? crossFlagship
          : row.market === "us"
            ? "MSFT"
            : "9988.HK";
    }
    return { ...row, comparePeer };
  });
}

export type CommuteSortMode = "priority" | "move" | "conviction" | "alpha";

export interface CommuteFilterSortableRow {
  ticker: string;
  displayName?: string | null;
  name?: string | null;
  sector?: string | null;
  avgConviction?: number | null;
  conviction?: number | null;
  cards?: readonly { sector_context?: string | null }[];
}

export interface FilterAndSortCommuteRowsOptions {
  query?: string;
  sortBy?: CommuteSortMode;
  change1dByTicker?: ReadonlyMap<string, number | null | undefined>;
}

const COMMUTE_SORT_OPTIONS: readonly {
  id: CommuteSortMode;
  label: string;
  title: string;
}[] = [
  {
    id: "priority",
    label: "Priority",
    title: "Sort by action triage priority and watchlist order",
  },
  {
    id: "move",
    label: "1D Move",
    title: "Sort by largest absolute 1-day price move",
  },
  {
    id: "conviction",
    label: "Conviction",
    title: "Sort by highest average desk conviction",
  },
  {
    id: "alpha",
    label: "A–Z",
    title: "Sort alphabetically by ticker symbol",
  },
] as const;

function normalizeHkNumericCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;
  const match = cleaned.match(/^0*([1-9]\d{0,4})(?:\.HK)?$/);
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  if (!Number.isFinite(num) || num <= 0 || num > 99999) return null;
  const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
  return `${padded}.HK`;
}

function rowMatchesCommuteQuery(
  row: CommuteFilterSortableRow,
  normalizedQuery: string,
  hkQueryCode: string | null,
): boolean {
  const ticker = row.ticker.trim();
  const tickerLower = ticker.toLowerCase();
  if (tickerLower.includes(normalizedQuery)) return true;

  if (hkQueryCode) {
    const rowHkCode = tickerLower.endsWith(".hk")
      ? normalizeHkNumericCode(ticker)
      : null;
    if (rowHkCode && rowHkCode === hkQueryCode) return true;
  }

  const displayName = (row.displayName ?? row.name ?? "").trim().toLowerCase();
  if (displayName && displayName.includes(normalizedQuery)) return true;

  const sector = (row.sector ?? "").trim().toLowerCase();
  if (sector && sector.includes(normalizedQuery)) return true;

  if (Array.isArray(row.cards)) {
    for (const card of row.cards) {
      const ctx = card?.sector_context?.trim().toLowerCase();
      if (ctx && ctx.includes(normalizedQuery)) return true;
    }
  }

  return false;
}

function lookupRowChange1dAbs(
  ticker: string,
  change1dByTicker?: ReadonlyMap<string, number | null | undefined>,
): number | null {
  if (!change1dByTicker || change1dByTicker.size === 0) return null;
  const direct = change1dByTicker.get(ticker);
  const value =
    direct !== undefined
      ? direct
      : change1dByTicker.get(ticker.trim().toUpperCase());
  return typeof value === "number" && Number.isFinite(value)
    ? Math.abs(value)
    : null;
}

function resolveRowConviction(row: CommuteFilterSortableRow): number | null {
  if (
    typeof row.avgConviction === "number" &&
    Number.isFinite(row.avgConviction)
  ) {
    return row.avgConviction;
  }
  if (typeof row.conviction === "number" && Number.isFinite(row.conviction)) {
    return row.conviction;
  }
  return null;
}

/**
 * Pure, non-mutating live ticker filter + 4-lens sort helper for CommuteBriefPanel.
 * Matches trimmed case-insensitive queries across ticker, displayName/name,
 * sector/sector_context, plus HKEX numeric shorthand (e.g. "700" or "00700" -> "0700.HK").
 */
export function filterAndSortCommuteRows<T extends CommuteFilterSortableRow>(
  rows: readonly T[],
  options?: FilterAndSortCommuteRowsOptions,
): T[] {
  if (!rows || rows.length === 0) return [];

  const trimmedQuery = (options?.query ?? "").trim();
  const normalizedQuery = trimmedQuery.toLowerCase();
  const hkQueryCode = normalizedQuery
    ? normalizeHkNumericCode(normalizedQuery)
    : null;

  const indexed: Array<{ row: T; originalIndex: number }> = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (
      !normalizedQuery ||
      rowMatchesCommuteQuery(row, normalizedQuery, hkQueryCode)
    ) {
      indexed.push({ row, originalIndex: i });
    }
  }

  const sortBy: CommuteSortMode = options?.sortBy ?? "priority";

  if (sortBy === "priority") {
    return indexed.map((entry) => entry.row);
  }

  if (sortBy === "move") {
    const changeMap = options?.change1dByTicker;
    indexed.sort((a, b) => {
      const moveA = lookupRowChange1dAbs(a.row.ticker, changeMap);
      const moveB = lookupRowChange1dAbs(b.row.ticker, changeMap);
      if (moveA !== null && moveB !== null) {
        if (moveB !== moveA) return moveB - moveA;
        return a.originalIndex - b.originalIndex;
      }
      if (moveA !== null) return -1;
      if (moveB !== null) return 1;
      return a.originalIndex - b.originalIndex;
    });
    return indexed.map((entry) => entry.row);
  }

  if (sortBy === "conviction") {
    indexed.sort((a, b) => {
      const convA = resolveRowConviction(a.row);
      const convB = resolveRowConviction(b.row);
      if (convA !== null && convB !== null) {
        if (convB !== convA) return convB - convA;
        return a.originalIndex - b.originalIndex;
      }
      if (convA !== null) return -1;
      if (convB !== null) return 1;
      return a.originalIndex - b.originalIndex;
    });
    return indexed.map((entry) => entry.row);
  }

  indexed.sort((a, b) => {
    const cmp = a.row.ticker.localeCompare(b.row.ticker);
    return cmp !== 0 ? cmp : a.originalIndex - b.originalIndex;
  });
  return indexed.map((entry) => entry.row);
}

export function formatCommuteDigestText(
  rows: CommuteBriefRow[],
  options: {
    activeFilter: TriageFilter;
    sessions?: MarketSessionSnapshot | null;
    scope?: CommuteMarketScope;
    activeMarket?: MarketId;
    quotes?: CommuteQuotesLookupInput;
    readiness?: CommuteReadinessSummary | null;
  },
): string {
  const quoteLookup = toLiveQuotesMap(options.quotes);
  const scopeLabel =
    options.scope === "active"
      ? options.activeMarket === "hk"
        ? "HKEX Only"
        : "US Only"
      : "US & HKEX";
  const headerLines = [`MarketPulse Commute Brief · ${scopeLabel}`];
  if (options.sessions) {
    headerLines.push(
      `HKEX: ${options.sessions.hkexLabel} | US Market: ${options.sessions.usLabel} (${options.sessions.hktTime} HKT)`,
    );
  }
  if (options.readiness) {
    headerLines.push(options.readiness.exportLine);
  }

  const formatRowLine = (row: CommuteBriefRow): string => {
    const namePart = row.displayName ? ` (${row.displayName})` : "";
    const marketTag =
      options.scope === "active"
        ? ""
        : row.market === "hk"
          ? " [HK]"
          : " [US]";
    const moveView = buildCommuteMove1dView(
      quoteLookup.get(row.ticker)?.change1dPct,
    );
    const movePart = moveView ? ` · ${moveView.exportText}` : "";
    const split = `${row.bullish}B/${row.neutral}H/${row.bearish}S`;
    const evid =
      row.avgEvidencePct != null ? `${row.avgEvidencePct}% evid.` : "—";
    return `- ${row.ticker}${namePart}${marketTag}${movePart} · ${row.consensusSignal} · ${split} · ${evid} — ${row.bottomLine}`;
  };

  if (options.activeFilter === "gaps") {
    const gapRows =
      quoteLookup.size > 0
        ? rows.filter(
            (row) =>
              buildCommuteMove1dView(quoteLookup.get(row.ticker)?.change1dPct)
                ?.isGap === true,
          )
        : rows;
    const body =
      gapRows.length > 0 ? gapRows.map((row) => formatRowLine(row)) : ["- None"];
    const section = [`${GAPS_FILTER_META.label} (${gapRows.length})`, ...body].join(
      "\n",
    );
    return `${headerLines.join("\n")}\n\n${section}`;
  }

  if (options.activeFilter === "personal") {
    const body =
      rows.length > 0 ? rows.map((row) => formatRowLine(row)) : ["- None"];
    const section = [
      `${PERSONAL_FILTER_META.label} (${rows.length})`,
      ...body,
    ].join("\n");
    return `${headerLines.join("\n")}\n\n${section}`;
  }

  const bucketsToRender: TriageBucket[] =
    options.activeFilter === "all"
      ? ["action", "watch", "ignore"]
      : [options.activeFilter];

  const sections = bucketsToRender.map((bucket) => {
    const bucketRows = rows.filter((r) => r.bucket === bucket);
    const label = TRIAGE_META[bucket].label;
    const body =
      bucketRows.length > 0
        ? bucketRows.map((row) => formatRowLine(row))
        : ["- None"];
    return [`${label} (${bucketRows.length})`, ...body].join("\n");
  });

  return `${headerLines.join("\n")}\n\n${sections.join("\n\n")}`;
}

// ── Price-Level Extraction, Morning Desk Packet (.md) & Action Alert Targets ─

type SnapshotRow = Record<string, unknown>;

type SignalCardWithRawState = SignalCard & {
  prices_snapshot?: SnapshotRow[];
  technicals_snapshot?: SnapshotRow[];
  raw_pipeline_state?:
    | string
    | {
        prices?: unknown;
        technicals?: unknown;
        [key: string]: unknown;
      }
    | null;
};

interface ActionAlertTarget {
  ticker: string;
  currencyPrefix: string;
  spot: number;
  entryPrice: number;
  entryLabel: string;
  stopPrice: number;
  targetPrice: number;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function coerceSnapshotArray(value: unknown): SnapshotRow[] | undefined {
  if (Array.isArray(value)) {
    const rows = value.filter(
      (item): item is SnapshotRow =>
        item != null && typeof item === "object" && !Array.isArray(item),
    );
    return rows.length > 0 ? rows : undefined;
  }
  if (value != null && typeof value === "object") {
    return [value as SnapshotRow];
  }
  return undefined;
}

function parseRawPipelineState(
  raw: SignalCardWithRawState["raw_pipeline_state"],
): { prices?: SnapshotRow[]; technicals?: SnapshotRow[] } | null {
  if (!raw) return null;
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  } else if (typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return null;
  const prices = coerceSnapshotArray(obj.prices);
  const technicals = coerceSnapshotArray(obj.technicals);
  if (!prices && !technicals) return null;
  return { prices, technicals };
}

const NEWER_RUN_THRESHOLD_MS = 10 * 60 * 1000;
const SESSION_COMPAT_WINDOW_MS = 6 * 60 * 60 * 1000;
const SNAPSHOT_COMPAT_SPOT_DRIFT = 0.03;
const MAX_HYDRATED_BRIEF_TICKERS = 8;
const MAX_CATALYST_FETCH_TICKERS = 12;
const MAX_CATALYST_CHIPS = 5;
const IMMINENT_EARNINGS_DAYS = 14;
const SOON_DIVIDEND_DAYS = 7;
const MAX_DIVIDEND_DAYS = 14;

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const commuteCatalystCache = new Map<string, api.MarketCatalystItem>();
let commuteCatalystAsOf: Date | null = null;

/** Clear the in-memory commute catalyst cache (primarily for isolated tests). */
export function clearCommuteCatalystCache(): void {
  commuteCatalystCache.clear();
  commuteCatalystAsOf = null;
}

const COMMUTE_REGIME_CACHE_TTL_MS = 5 * 60 * 1000;

interface CommuteRegimeCacheEntry {
  data: api.MarketRegimeResponse;
  fetchedAtMs: number;
}

let commuteRegimeCache: CommuteRegimeCacheEntry | null = null;

/** Clear the in-memory overnight market regime cache (primarily for isolated tests). */
export function clearCommuteRegimeCache(): void {
  commuteRegimeCache = null;
}

function getFreshCommuteRegimeCache(): api.MarketRegimeResponse | null {
  if (!commuteRegimeCache) return null;
  if (
    Date.now() - commuteRegimeCache.fetchedAtMs >=
    COMMUTE_REGIME_CACHE_TTL_MS
  ) {
    commuteRegimeCache = null;
    return null;
  }
  return commuteRegimeCache.data;
}

export interface CommuteLiveQuote {
  change1dPct: number | null;
  price: number | null;
}

type CommuteQuotesLookupInput =
  | ReadonlyMap<string, CommuteLiveQuote>
  | Readonly<Record<string, CommuteLiveQuote>>
  | readonly api.QuoteRow[]
  | null
  | undefined;

const COMMUTE_QUOTES_CACHE_TTL_MS = 2 * 60 * 1000;
const COMMUTE_GAP_THRESHOLD_PCT = 3.0;
const COMMUTE_GAP_TOOLTIP =
  "Large ≥3% single-session move — verify entry & stop levels before market open";
const COMMUTE_MOVE_TOOLTIP = "1-day price move";

interface CommuteQuotesCacheEntry {
  quotes: Record<string, CommuteLiveQuote>;
  fetchedAtMs: number;
}

const commuteQuotesCache = new Map<MarketId, CommuteQuotesCacheEntry>();

/** Clear the in-memory per-market live quotes cache (primarily for isolated tests). */
export function clearCommuteQuotesCache(): void {
  commuteQuotesCache.clear();
}

function getFreshCommuteQuotesCache(
  market: MarketId,
): Record<string, CommuteLiveQuote> | null {
  const entry = commuteQuotesCache.get(market);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAtMs >= COMMUTE_QUOTES_CACHE_TTL_MS) {
    commuteQuotesCache.delete(market);
    return null;
  }
  return entry.quotes;
}

function readAllFreshCommuteQuotes(): Record<string, CommuteLiveQuote> {
  const merged: Record<string, CommuteLiveQuote> = {};
  for (const market of ["us", "hk"] as const) {
    const cached = getFreshCommuteQuotesCache(market);
    if (cached) {
      Object.assign(merged, cached);
    }
  }
  return merged;
}

export type CommuteMove1dTone = "green" | "red" | "muted";

export interface CommuteMove1dView {
  label: string;
  exportText: string;
  tone: CommuteMove1dTone;
  isGap: boolean;
  title: string;
}

export function buildCommuteMove1dView(
  change1dPct: number | null | undefined,
): CommuteMove1dView | null {
  if (!isFiniteNumber(change1dPct)) return null;
  const rounded1 =
    (Math.sign(change1dPct) *
      Math.round((Math.abs(change1dPct) + Number.EPSILON) * 10)) /
    10;
  if (rounded1 === 0) {
    return {
      label: "0.0%",
      exportText: "1D: 0.0%",
      tone: "muted",
      isGap: false,
      title: COMMUTE_MOVE_TOOLTIP,
    };
  }
  const isGap = Math.abs(rounded1) >= COMMUTE_GAP_THRESHOLD_PCT;
  const sign = rounded1 > 0 ? "+" : "";
  const formattedPct = `${sign}${rounded1.toFixed(1)}%`;
  const tone: CommuteMove1dTone = rounded1 > 0 ? "green" : "red";
  return {
    label: isGap ? `Gap ${formattedPct}` : formattedPct,
    exportText: isGap ? `1D: ${formattedPct} (Gap)` : `1D: ${formattedPct}`,
    tone,
    isGap,
    title: isGap ? COMMUTE_GAP_TOOLTIP : COMMUTE_MOVE_TOOLTIP,
  };
}

function toLiveQuotesMap(
  input: CommuteQuotesLookupInput,
): Map<string, CommuteLiveQuote> {
  const out = new Map<string, CommuteLiveQuote>();
  if (!input) return out;
  if (input instanceof Map) {
    for (const [key, item] of input.entries()) {
      const sym = key.trim().toUpperCase();
      if (sym && item) {
        out.set(sym, {
          change1dPct: isFiniteNumber(item.change1dPct)
            ? item.change1dPct
            : null,
          price: isFiniteNumber(item.price) ? item.price : null,
        });
      }
    }
    return out;
  }
  if (Array.isArray(input)) {
    for (const item of input) {
      const sym = item?.ticker?.trim().toUpperCase();
      if (!sym) continue;
      out.set(sym, {
        change1dPct: isFiniteNumber(item.change_1d_pct)
          ? item.change_1d_pct
          : null,
        price: isFiniteNumber(item.price) ? item.price : null,
      });
    }
    return out;
  }
  for (const [key, item] of Object.entries(input)) {
    const sym = key.trim().toUpperCase();
    if (sym && item) {
      out.set(sym, {
        change1dPct: isFiniteNumber(item.change1dPct)
          ? item.change1dPct
          : null,
        price: isFiniteNumber(item.price) ? item.price : null,
      });
    }
  }
  return out;
}

const REGIME_BADGE_META: Record<
  api.MarketRegimeLabel,
  { label: string; variant: PillVariant }
> = {
  risk_on: { label: "Risk-On", variant: "green" },
  risk_off: { label: "Risk-Off", variant: "red" },
  cautious: { label: "Cautious", variant: "amber" },
  neutral: { label: "Neutral", variant: "gray" },
};

type RegimeChipTone = "green" | "red" | "amber" | "muted";

interface RegimeTapeChipView {
  symbol: string;
  label: string;
  valueText: string;
  tone: RegimeChipTone;
  title: string;
}

interface RegimeTapeView {
  regimeKey: api.MarketRegimeLabel;
  regimeLabel: string;
  variant: PillVariant;
  note: string | null;
  chips: RegimeTapeChipView[];
}

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function resolveRegimeKey(
  raw: string | null | undefined,
): api.MarketRegimeLabel {
  if (
    raw === "risk_on" ||
    raw === "risk_off" ||
    raw === "cautious" ||
    raw === "neutral"
  ) {
    return raw;
  }
  return "neutral";
}

function formatSignedRegimePct(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (rounded === 0) return "0.00%";
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(2)}%`;
}

function formatRegimeIndexLast(value: number, isVol: boolean): string {
  if (isVol) return value.toFixed(1);
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function buildRegimeTapeView(
  regime: api.MarketRegimeResponse | null | undefined,
): RegimeTapeView | null {
  if (!regime || !Array.isArray(regime.indices)) return null;

  const chips: RegimeTapeChipView[] = [];
  for (const item of regime.indices) {
    if (!item || !isFiniteNumber(item.last)) continue;
    const symbol = (item.symbol ?? "").trim();
    const label = (item.label ?? "").trim() || symbol;
    if (!label) continue;

    const isVol =
      item.market === "vol" ||
      symbol.toUpperCase() === "^VIX" ||
      label.toUpperCase() === "VIX";

    let valueText: string;
    let tone: RegimeChipTone;

    if (isVol) {
      valueText = formatRegimeIndexLast(item.last, true);
      if (item.last >= 25) tone = "red";
      else if (item.last >= 20) tone = "amber";
      else tone = "muted";
    } else if (isFiniteNumber(item.change_1d_pct)) {
      const rounded = Math.round(item.change_1d_pct * 100) / 100;
      valueText = formatSignedRegimePct(item.change_1d_pct);
      tone = rounded > 0 ? "green" : rounded < 0 ? "red" : "muted";
    } else {
      valueText = formatRegimeIndexLast(item.last, false);
      tone = "muted";
    }

    const tooltipParts = [
      `${label} ${formatRegimeIndexLast(item.last, isVol)}`,
    ];
    if (isFiniteNumber(item.change_1d_pct)) {
      tooltipParts.push(`1D ${formatSignedRegimePct(item.change_1d_pct)}`);
    }
    if (isFiniteNumber(item.change_5d_pct)) {
      tooltipParts.push(`5D ${formatSignedRegimePct(item.change_5d_pct)}`);
    }

    chips.push({
      symbol: symbol || label,
      label,
      valueText,
      tone,
      title: tooltipParts.join(" · "),
    });
  }

  if (chips.length === 0) return null;

  const regimeKey = resolveRegimeKey(regime.regime);
  const meta = REGIME_BADGE_META[regimeKey];
  const regimeLabel = regime.regime_label?.trim() || meta.label;
  const note = regime.regime_note?.trim() || null;

  return {
    regimeKey,
    regimeLabel,
    variant: meta.variant,
    note,
    chips,
  };
}

function formatOvernightRegimeMarkdownLine(
  regime: api.MarketRegimeResponse | null | undefined,
): string | null {
  const tape = buildRegimeTapeView(regime);
  if (!tape) return null;
  const summary = tape.chips
    .map((chip) => `${chip.label} ${chip.valueText}`)
    .join(" · ");
  return `**Overnight Macro Regime:** ${tape.regimeLabel} (${summary})`;
}

function parseCatalystAsOf(raw: string | null | undefined): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function extractIsoDateKey(
  isoDate: string | null | undefined,
): string | null {
  if (!isoDate || typeof isoDate !== "string") return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Pure helper picking the upcoming dividend or ex-dividend date (>= today UTC)
 * so a past ex_dividend_date is never paired with an upcoming days_to_dividend.
 */
export function resolveUpcomingDividendDate(
  item: api.MarketCatalystItem,
  now?: Date,
): { label: "Ex-Div" | "Div"; date: string } | null {
  const refDate = now && !Number.isNaN(now.getTime()) ? now : new Date();
  const todayIso = refDate.toISOString().slice(0, 10);

  const exDivIso = extractIsoDateKey(item.ex_dividend_date);
  const divIso = extractIsoDateKey(item.dividend_date);

  const exDivUpcoming = exDivIso != null && exDivIso >= todayIso;
  const divUpcoming = divIso != null && divIso >= todayIso;

  if (exDivUpcoming && divUpcoming) {
    return exDivIso <= divIso
      ? { label: "Ex-Div", date: exDivIso }
      : { label: "Div", date: divIso };
  }
  if (divUpcoming) {
    return { label: "Div", date: divIso };
  }
  if (exDivUpcoming) {
    return { label: "Ex-Div", date: exDivIso };
  }

  if (
    typeof item.days_to_dividend === "number" &&
    Number.isFinite(item.days_to_dividend) &&
    item.days_to_dividend >= 0
  ) {
    const rawDiv = item.dividend_date?.trim() || null;
    if (rawDiv) return { label: "Div", date: rawDiv };
    const rawExDiv = item.ex_dividend_date?.trim() || null;
    if (rawExDiv) return { label: "Ex-Div", date: rawExDiv };
  }

  return null;
}

export type CommuteCatalystTone = "imminent" | "dividend_soon" | "neutral";

export interface CommuteCatalystChip {
  ticker: string;
  kind: "earnings" | "dividend";
  tone: CommuteCatalystTone;
  daysUntil: number;
  dateIso: string | null;
  shortDate: string | null;
  detailText: string;
  summaryText: string;
  title: string;
  href: string;
}

type CatalystLookupInput =
  | ReadonlyMap<string, api.MarketCatalystItem>
  | Readonly<Record<string, api.MarketCatalystItem>>
  | readonly api.MarketCatalystItem[]
  | null
  | undefined;

function formatShortCatalystDate(
  isoDate: string | null | undefined,
): string | null {
  if (!isoDate) return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (
    monthIdx < 0 ||
    monthIdx > 11 ||
    !Number.isFinite(day) ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  return `${SHORT_MONTHS[monthIdx]} ${day}`;
}

function toCatalystMap(
  input: CatalystLookupInput,
): Map<string, api.MarketCatalystItem> {
  const out = new Map<string, api.MarketCatalystItem>();
  if (!input) return out;
  if (input instanceof Map) {
    for (const [key, item] of input.entries()) {
      const sym = key.trim().toUpperCase();
      if (sym && item) out.set(sym, item);
    }
    return out;
  }
  if (Array.isArray(input)) {
    for (const item of input) {
      const sym = item?.ticker?.trim().toUpperCase();
      if (sym) out.set(sym, item);
    }
    return out;
  }
  for (const [key, item] of Object.entries(input)) {
    const sym = key.trim().toUpperCase();
    if (sym && item) out.set(sym, item);
  }
  return out;
}

/**
 * Pure helper selecting and sorting the nearest upcoming earnings/dividend
 * event chips for the active commute brief scope.
 */
export function buildUpcomingCatalystChips(
  tickers: readonly string[],
  catalysts: CatalystLookupInput,
  maxItems: number = MAX_CATALYST_CHIPS,
  now?: Date,
): CommuteCatalystChip[] {
  const lookup = toCatalystMap(catalysts);
  if (lookup.size === 0 || tickers.length === 0) return [];

  const seen = new Set<string>();
  const chips: CommuteCatalystChip[] = [];

  for (const rawTicker of tickers) {
    const ticker = rawTicker.trim().toUpperCase();
    if (!ticker || seen.has(ticker)) continue;
    seen.add(ticker);

    const item = lookup.get(ticker);
    if (!item) continue;

    const earningsDays =
      item.earnings_date &&
      typeof item.days_to_earnings === "number" &&
      Number.isFinite(item.days_to_earnings) &&
      item.days_to_earnings >= 0
        ? Math.round(item.days_to_earnings)
        : null;

    const dividendDays =
      typeof item.days_to_dividend === "number" &&
      Number.isFinite(item.days_to_dividend) &&
      item.days_to_dividend >= 0 &&
      item.days_to_dividend <= MAX_DIVIDEND_DAYS
        ? Math.round(item.days_to_dividend)
        : null;

    if (earningsDays == null && dividendDays == null) continue;

    let kind: "earnings" | "dividend";
    let daysUntil: number;
    let tone: CommuteCatalystTone;

    if (earningsDays != null && earningsDays <= IMMINENT_EARNINGS_DAYS) {
      kind = "earnings";
      daysUntil = earningsDays;
      tone = "imminent";
    } else if (
      dividendDays != null &&
      (earningsDays == null || dividendDays < earningsDays)
    ) {
      kind = "dividend";
      daysUntil = dividendDays;
      tone = dividendDays <= SOON_DIVIDEND_DAYS ? "dividend_soon" : "neutral";
    } else if (earningsDays != null) {
      kind = "earnings";
      daysUntil = earningsDays;
      tone = "neutral";
    } else {
      continue;
    }

    const daysLabel = daysUntil === 0 ? "today" : `${daysUntil}d`;
    const href = `/tickers?ticker=${encodeURIComponent(ticker)}#trade-discipline-planner`;

    if (kind === "earnings") {
      const dateIso = item.earnings_date?.trim() || null;
      const shortDate = formatShortCatalystDate(dateIso);
      const eventPrefix = shortDate ? `Earnings ${shortDate}` : "Earnings";
      const detailText = `${eventPrefix} · ${daysLabel}`;
      const summaryText = `${ticker} ${eventPrefix} (${daysLabel})`;
      const epsSuffix =
        typeof item.eps_estimate_avg === "number" &&
        Number.isFinite(item.eps_estimate_avg)
          ? ` · Est. EPS ${item.eps_estimate_avg.toFixed(2)}`
          : "";
      const riskSuffix =
        daysUntil <= IMMINENT_EARNINGS_DAYS
          ? " — binary event risk; open Trade Plan"
          : " — open Trade Plan";
      const title = `${ticker} ${item.is_earnings_estimate ? "estimated " : ""}earnings on ${dateIso ?? "upcoming date"}${epsSuffix}${riskSuffix}`;

      chips.push({
        ticker,
        kind,
        tone,
        daysUntil,
        dateIso,
        shortDate,
        detailText,
        summaryText,
        title,
        href,
      });
    } else {
      const resolvedDiv = resolveUpcomingDividendDate(item, now);
      const dateIso = resolvedDiv?.date ?? null;
      const shortDate = formatShortCatalystDate(dateIso);
      const eventPrefix = shortDate ? `Div ${shortDate}` : "Div";
      const detailText = `${eventPrefix} · ${daysLabel}`;
      const summaryText = `${ticker} ${eventPrefix} (${daysLabel})`;
      const dateNote = resolvedDiv
        ? resolvedDiv.label === "Ex-Div"
          ? `ex-dividend on ${resolvedDiv.date}`
          : `dividend on ${resolvedDiv.date}`
        : "upcoming dividend";
      const title = `${ticker} ${dateNote} — open Trade Plan`;

      chips.push({
        ticker,
        kind,
        tone,
        daysUntil,
        dateIso,
        shortDate,
        detailText,
        summaryText,
        title,
        href,
      });
    }
  }

  const toneRank: Record<CommuteCatalystTone, number> = {
    imminent: 0,
    dividend_soon: 1,
    neutral: 2,
  };

  chips.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    if (toneRank[a.tone] !== toneRank[b.tone]) {
      return toneRank[a.tone] - toneRank[b.tone];
    }
    return a.ticker.localeCompare(b.ticker);
  });

  return chips.slice(0, maxItems);
}

export type CommuteReadinessPosture =
  | "Blitz complete"
  | "Gap watch"
  | "Event guard"
  | "Action ready"
  | "Monitor";

export interface CommuteReadinessSummaryInput {
  rows: readonly CommuteBriefRow[];
  quotes?: CommuteQuotesLookupInput;
  catalysts?: CatalystLookupInput;
  armedAlertsCount?: number;
  activePlansCount?: number;
  reviewedTickers?: ReadonlySet<string> | readonly string[] | null;
  reviewedCount?: number;
}

export interface CommuteReadinessSummary {
  actionCount: number;
  gapCount: number;
  imminentEventCount: number;
  armedAlertsCount: number;
  activePlansCount: number;
  reviewedCount: number;
  totalScopedCount: number;
  headlineStatus: CommuteReadinessPosture;
  exportLine: string;
}

function isImminentCatalystItem(
  item: api.MarketCatalystItem | undefined,
): boolean {
  if (!item) return false;
  const hasImminentEarnings =
    typeof item.days_to_earnings === "number" &&
    Number.isFinite(item.days_to_earnings) &&
    item.days_to_earnings >= 0 &&
    Math.round(item.days_to_earnings) <= IMMINENT_EARNINGS_DAYS;
  const hasImminentDividend =
    typeof item.days_to_dividend === "number" &&
    Number.isFinite(item.days_to_dividend) &&
    item.days_to_dividend >= 0 &&
    Math.round(item.days_to_dividend) <= MAX_DIVIDEND_DAYS;
  return hasImminentEarnings || hasImminentDividend;
}

/**
 * Pure helper unifying the 6 morning readiness signals for the active commute
 * brief scope into deterministic counts, a calm institutional posture, and a
 * 1-line summary string for Copy Brief, Morning Packet (.md), and Print Sheet.
 */
export function computeCommuteReadinessSummary(
  input: CommuteReadinessSummaryInput,
): CommuteReadinessSummary {
  const rows = input.rows ?? [];
  const quoteLookup = toLiveQuotesMap(input.quotes);
  const catalystLookup = toCatalystMap(input.catalysts);

  let reviewedSet: Set<string> | null = null;
  if (input.reviewedTickers != null) {
    reviewedSet = new Set<string>();
    for (const raw of input.reviewedTickers) {
      const cleaned = raw.trim().toUpperCase();
      if (cleaned) reviewedSet.add(cleaned);
    }
  }

  let actionCount = 0;
  let gapCount = 0;
  let imminentEventCount = 0;
  let reviewedFromSet = 0;
  const seenEventTickers = new Set<string>();

  for (const row of rows) {
    const ticker = row.ticker.trim().toUpperCase();
    if (row.bucket === "action") {
      actionCount += 1;
    }
    if (
      buildCommuteMove1dView(quoteLookup.get(ticker)?.change1dPct)?.isGap ===
      true
    ) {
      gapCount += 1;
    }
    if (ticker && !seenEventTickers.has(ticker)) {
      seenEventTickers.add(ticker);
      if (isImminentCatalystItem(catalystLookup.get(ticker))) {
        imminentEventCount += 1;
      }
    }
    if (reviewedSet && ticker && reviewedSet.has(ticker)) {
      reviewedFromSet += 1;
    }
  }

  const totalScopedCount = rows.length;
  const armedAlertsCount =
    typeof input.armedAlertsCount === "number" &&
    Number.isFinite(input.armedAlertsCount) &&
    input.armedAlertsCount > 0
      ? Math.floor(input.armedAlertsCount)
      : 0;
  const activePlansCount =
    typeof input.activePlansCount === "number" &&
    Number.isFinite(input.activePlansCount) &&
    input.activePlansCount > 0
      ? Math.floor(input.activePlansCount)
      : 0;
  const reviewedCount =
    reviewedSet != null
      ? reviewedFromSet
      : typeof input.reviewedCount === "number" &&
          Number.isFinite(input.reviewedCount) &&
          input.reviewedCount > 0
        ? Math.min(Math.floor(input.reviewedCount), totalScopedCount)
        : 0;

  let headlineStatus: CommuteReadinessPosture = "Monitor";
  if (totalScopedCount > 0 && reviewedCount >= totalScopedCount) {
    headlineStatus = "Blitz complete";
  } else if (gapCount > 0) {
    headlineStatus = "Gap watch";
  } else if (imminentEventCount > 0) {
    headlineStatus = "Event guard";
  } else if (actionCount > 0) {
    headlineStatus = "Action ready";
  }

  const metricsLine = [
    `${actionCount} Action`,
    `${gapCount} ${gapCount === 1 ? "Gap" : "Gaps"} (≥3%)`,
    `${imminentEventCount} ${imminentEventCount === 1 ? "Event" : "Events"} ≤14d`,
    `${armedAlertsCount} ${armedAlertsCount === 1 ? "Alert" : "Alerts"}`,
    `${activePlansCount} Active ${activePlansCount === 1 ? "Plan" : "Plans"}`,
    `${reviewedCount}/${totalScopedCount} Reviewed`,
  ].join(" · ");

  return {
    actionCount,
    gapCount,
    imminentEventCount,
    armedAlertsCount,
    activePlansCount,
    reviewedCount,
    totalScopedCount,
    headlineStatus,
    exportLine: `Readiness: ${metricsLine}`,
  };
}

interface CommuteRowLevelsView {
  currencyPrefix: "$" | "HK$";
  spotLabel: string;
  stopLabel: string | null;
  targetLabel: string | null;
  rrLabel: string | null;
  rrFavorable: boolean;
}

function normalizeCardTelemetry(card: SignalCard): SignalCard {
  const extended = card as SignalCardWithRawState;
  const existingPrices =
    Array.isArray(card.price_snapshot) && card.price_snapshot.length > 0
      ? card.price_snapshot
      : Array.isArray(extended.prices_snapshot) &&
          extended.prices_snapshot.length > 0
        ? extended.prices_snapshot
        : undefined;
  const existingTech =
    Array.isArray(card.technical_snapshot) && card.technical_snapshot.length > 0
      ? card.technical_snapshot
      : Array.isArray(extended.technicals_snapshot) &&
          extended.technicals_snapshot.length > 0
        ? extended.technicals_snapshot
        : undefined;

  if (existingPrices && existingTech) {
    if (
      card.price_snapshot === existingPrices &&
      card.technical_snapshot === existingTech
    ) {
      return card;
    }
    return {
      ...card,
      price_snapshot: existingPrices,
      technical_snapshot: existingTech,
    };
  }

  const rawState = parseRawPipelineState(extended.raw_pipeline_state);
  const nextPrices = existingPrices ?? rawState?.prices;
  const nextTech = existingTech ?? rawState?.technicals;
  if (
    nextPrices === card.price_snapshot &&
    nextTech === card.technical_snapshot
  ) {
    return card;
  }

  return {
    ...card,
    price_snapshot: nextPrices,
    technical_snapshot: nextTech,
  };
}

function telemetryRichnessScore(card: SignalCard): number {
  const normalized = normalizeCardTelemetry(card) as SignalCardWithRawState;
  const hasPrices =
    (Array.isArray(normalized.price_snapshot) &&
      normalized.price_snapshot.length > 0) ||
    (Array.isArray(normalized.prices_snapshot) &&
      normalized.prices_snapshot.length > 0);
  const hasTech =
    (Array.isArray(normalized.technical_snapshot) &&
      normalized.technical_snapshot.length > 0) ||
    (Array.isArray(normalized.technicals_snapshot) &&
      normalized.technicals_snapshot.length > 0);
  return (hasPrices ? 2 : 0) + (hasTech ? 2 : 0);
}

function isCompatibleCardTime(anchorMs: number, candidateMs: number): boolean {
  if (!Number.isFinite(anchorMs) || !Number.isFinite(candidateMs)) return true;
  return Math.abs(anchorMs - candidateMs) <= SESSION_COMPAT_WINDOW_MS;
}

function isCompatibleSpot(anchorSpot: number, candidateSpot: number): boolean {
  return (
    Math.abs(candidateSpot - anchorSpot) / anchorSpot <=
    SNAPSHOT_COMPAT_SPOT_DRIFT
  );
}

function selectHydrationCardId(
  cards: readonly SignalCard[] | undefined,
): number | null {
  if (!cards || cards.length === 0) return null;
  const leadCard = cards[0];
  let newestCard = leadCard;
  let newestMs = Date.parse(leadCard.created_at);

  for (let i = 1; i < cards.length; i += 1) {
    const candidate = cards[i];
    const candidateMs = Date.parse(candidate.created_at);
    const isNewer =
      Number.isFinite(candidateMs) && Number.isFinite(newestMs)
        ? candidateMs > newestMs ||
          (candidateMs === newestMs && candidate.id > newestCard.id)
        : candidate.id > newestCard.id;
    if (isNewer) {
      newestCard = candidate;
      newestMs = candidateMs;
    }
  }

  const leadMs = Date.parse(leadCard.created_at);
  if (
    newestCard.id !== leadCard.id &&
    Number.isFinite(newestMs) &&
    Number.isFinite(leadMs) &&
    newestMs - leadMs > NEWER_RUN_THRESHOLD_MS
  ) {
    return newestCard.id;
  }

  return leadCard.id;
}

function hasCompletePriceLevels(levels: ExtractedPriceLevels): boolean {
  if (!isPositiveFinite(levels.spotPrice)) return false;
  const spot = levels.spotPrice;
  const hasStop =
    (isPositiveFinite(levels.supportPrice) && levels.supportPrice < spot) ||
    (isPositiveFinite(levels.invalidationPrice) &&
      levels.invalidationPrice < spot);
  const hasResistance =
    isPositiveFinite(levels.resistancePrice) && levels.resistancePrice > spot;
  return hasStop && hasResistance;
}

function resolveRowPriceLevels(
  cards: readonly SignalCard[] | undefined,
  ticker: string,
  consensusSignal?: Signal,
): ExtractedPriceLevels {
  const normalizedTicker = ticker.trim().toUpperCase();
  const merged: ExtractedPriceLevels = {
    currency: normalizedTicker.endsWith(".HK") ? "HKD" : "USD",
    spotPrice: null,
    sma20: null,
    sma50: null,
    supportPrice: null,
    resistancePrice: null,
    invalidationPrice: null,
    week52Low: null,
    week52High: null,
  };

  if (!cards || cards.length === 0) return merged;

  const baseOrdered = consensusSignal
    ? [
        ...cards.filter((c) => normalizeSignal(c.signal) === consensusSignal),
        ...cards.filter((c) => normalizeSignal(c.signal) !== consensusSignal),
      ]
    : [...cards];

  // Prioritize structured price/technical snapshots first; among snapshot cards
  // from distinct runs (>10m apart), prefer the newest so Spot/Stop/Target stay coherent.
  const entries = baseOrdered
    .map((rawCard, index) => {
      const card = normalizeCardTelemetry(rawCard);
      const score = telemetryRichnessScore(card);
      const createdAtMs = Date.parse(card.created_at);
      const levels = extractPriceLevels(card);
      return { card, score, createdAtMs, index, levels };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (
        a.score > 0 &&
        Number.isFinite(a.createdAtMs) &&
        Number.isFinite(b.createdAtMs) &&
        Math.abs(b.createdAtMs - a.createdAtMs) > NEWER_RUN_THRESHOLD_MS
      ) {
        return b.createdAtMs - a.createdAtMs;
      }
      return a.index - b.index;
    });

  const snapshotAnchor =
    entries.find(
      (entry) => entry.score > 0 && isPositiveFinite(entry.levels.spotPrice),
    ) ?? null;

  let anchorSpot: number | null = null;
  let anchorMs = Number.NaN;
  const hasSnapshotAnchor = snapshotAnchor != null;

  if (snapshotAnchor) {
    const { levels } = snapshotAnchor;
    anchorSpot = levels.spotPrice;
    anchorMs = snapshotAnchor.createdAtMs;
    if (levels.currency === "HKD") merged.currency = "HKD";
    merged.spotPrice = levels.spotPrice;
    if (isPositiveFinite(levels.sma20)) merged.sma20 = levels.sma20;
    if (isPositiveFinite(levels.sma50)) merged.sma50 = levels.sma50;
    if (isPositiveFinite(levels.supportPrice)) {
      merged.supportPrice = levels.supportPrice;
    }
    if (isPositiveFinite(levels.invalidationPrice)) {
      merged.invalidationPrice = levels.invalidationPrice;
    }
    if (isPositiveFinite(levels.resistancePrice)) {
      merged.resistancePrice = levels.resistancePrice;
    }
    if (isPositiveFinite(levels.week52Low)) merged.week52Low = levels.week52Low;
    if (isPositiveFinite(levels.week52High)) {
      merged.week52High = levels.week52High;
    }
  }

  for (const entry of entries) {
    if (snapshotAnchor && entry === snapshotAnchor) continue;
    const { levels } = entry;

    if (anchorSpot != null) {
      if (
        isPositiveFinite(levels.spotPrice) &&
        !isCompatibleSpot(anchorSpot, levels.spotPrice)
      ) {
        continue;
      }
      if (
        hasSnapshotAnchor &&
        entry.score === 0 &&
        !isCompatibleCardTime(anchorMs, entry.createdAtMs)
      ) {
        continue;
      }
    }

    if (levels.currency === "HKD") merged.currency = "HKD";
    if (merged.spotPrice == null && isPositiveFinite(levels.spotPrice)) {
      merged.spotPrice = levels.spotPrice;
      anchorSpot = levels.spotPrice;
      anchorMs = entry.createdAtMs;
    }
    if (merged.sma20 == null && isPositiveFinite(levels.sma20)) {
      merged.sma20 = levels.sma20;
    }
    if (merged.sma50 == null && isPositiveFinite(levels.sma50)) {
      merged.sma50 = levels.sma50;
    }
    if (merged.supportPrice == null && isPositiveFinite(levels.supportPrice)) {
      if (anchorSpot == null || levels.supportPrice < anchorSpot) {
        merged.supportPrice = levels.supportPrice;
      }
    }
    if (
      merged.invalidationPrice == null &&
      isPositiveFinite(levels.invalidationPrice)
    ) {
      merged.invalidationPrice = levels.invalidationPrice;
    }
    if (
      merged.resistancePrice == null &&
      isPositiveFinite(levels.resistancePrice)
    ) {
      if (anchorSpot == null || levels.resistancePrice > anchorSpot) {
        merged.resistancePrice = levels.resistancePrice;
      }
    }
    if (merged.week52Low == null && isPositiveFinite(levels.week52Low)) {
      merged.week52Low = levels.week52Low;
    }
    if (merged.week52High == null && isPositiveFinite(levels.week52High)) {
      merged.week52High = levels.week52High;
    }
  }

  // Secondary pass when spot resides on one desk card and support/resistance text on another same-session card.
  if (
    merged.spotPrice != null &&
    (merged.supportPrice == null ||
      merged.resistancePrice == null ||
      merged.invalidationPrice == null)
  ) {
    for (const entry of entries) {
      if (entry.levels.spotPrice != null) continue;
      if (
        hasSnapshotAnchor &&
        !isCompatibleCardTime(anchorMs, entry.createdAtMs)
      ) {
        continue;
      }
      const supplemented = extractPriceLevels({
        ...entry.card,
        price_snapshot: [
          {
            ticker: entry.card.ticker || normalizedTicker,
            price: merged.spotPrice,
            currency: merged.currency,
          },
        ],
      });
      if (
        merged.supportPrice == null &&
        isPositiveFinite(supplemented.supportPrice)
      ) {
        merged.supportPrice = supplemented.supportPrice;
      }
      if (
        merged.invalidationPrice == null &&
        isPositiveFinite(supplemented.invalidationPrice)
      ) {
        merged.invalidationPrice = supplemented.invalidationPrice;
      }
      if (
        merged.resistancePrice == null &&
        isPositiveFinite(supplemented.resistancePrice)
      ) {
        merged.resistancePrice = supplemented.resistancePrice;
      }
    }
  }

  return merged;
}

function buildCommuteRowLevelsView(
  row: CommuteBriefRow,
): CommuteRowLevelsView | null {
  const levels = resolveRowPriceLevels(
    row.cards,
    row.ticker,
    row.consensusSignal,
  );
  if (!isPositiveFinite(levels.spotPrice)) return null;

  const spot = levels.spotPrice;
  const stop =
    (isPositiveFinite(levels.supportPrice) && levels.supportPrice < spot
      ? levels.supportPrice
      : null) ??
    (isPositiveFinite(levels.invalidationPrice) &&
    levels.invalidationPrice < spot
      ? levels.invalidationPrice
      : null);
  const target =
    isPositiveFinite(levels.resistancePrice) && levels.resistancePrice > spot
      ? levels.resistancePrice
      : null;

  if (stop == null && target == null) return null;

  const currencyPrefix: "$" | "HK$" =
    levels.currency === "HKD" || row.market === "hk" ? "HK$" : "$";

  let rrLabel: string | null = null;
  let rrFavorable = false;
  if (stop != null && target != null && spot > stop && target > spot) {
    const risk = spot - stop;
    const reward = target - spot;
    const ratio = risk > 0 ? reward / risk : NaN;
    if (Number.isFinite(ratio) && ratio > 0) {
      rrLabel = `${ratio.toFixed(1)}:1`;
      rrFavorable = ratio >= 2.0;
    }
  }

  return {
    currencyPrefix,
    spotLabel: formatLevelPrice(spot, currencyPrefix),
    stopLabel: stop != null ? formatLevelPrice(stop, currencyPrefix) : null,
    targetLabel:
      target != null ? formatLevelPrice(target, currencyPrefix) : null,
    rrLabel,
    rrFavorable,
  };
}

function formatLevelPrice(value: number, prefix: string): string {
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCommuteDeskSummary(row: CommuteBriefRow): string | null {
  const parts: string[] = [];
  if (row.bullish > 0) parts.push(`${row.bullish} Bull`);
  if (row.neutral > 0) parts.push(`${row.neutral} Hold`);
  if (row.bearish > 0) parts.push(`${row.bearish} Bear`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function formatKeyLevelsCell(
  levels: ExtractedPriceLevels,
  market: MarketId,
): string {
  const spot = isPositiveFinite(levels.spotPrice) ? levels.spotPrice : null;
  const stop =
    spot != null
      ? (isPositiveFinite(levels.supportPrice) && levels.supportPrice < spot
          ? levels.supportPrice
          : null) ??
        (isPositiveFinite(levels.invalidationPrice) &&
        levels.invalidationPrice < spot
          ? levels.invalidationPrice
          : null) ??
        (isPositiveFinite(levels.supportPrice) ? levels.supportPrice : null)
      : isPositiveFinite(levels.supportPrice)
        ? levels.supportPrice
        : null;
  const target =
    spot != null
      ? (isPositiveFinite(levels.resistancePrice) &&
        levels.resistancePrice > spot
          ? levels.resistancePrice
          : null) ??
        (isPositiveFinite(levels.resistancePrice)
          ? levels.resistancePrice
          : null)
      : isPositiveFinite(levels.resistancePrice)
        ? levels.resistancePrice
        : null;

  if (spot == null && stop == null && target == null) return "—";

  const prefix = levels.currency === "HKD" || market === "hk" ? "HK$" : "$";
  return [spot, stop, target]
    .map((val) => (val != null ? formatLevelPrice(val, prefix) : "—"))
    .join(" / ");
}

function resolveActionAlertTarget(
  row: CommuteBriefRow,
): ActionAlertTarget | null {
  const levels = resolveRowPriceLevels(
    row.cards,
    row.ticker,
    row.consensusSignal,
  );
  if (!isPositiveFinite(levels.spotPrice)) return null;

  const rawSpot = levels.spotPrice;
  const rawSupport =
    (isPositiveFinite(levels.supportPrice) && levels.supportPrice < rawSpot
      ? levels.supportPrice
      : null) ??
    (isPositiveFinite(levels.invalidationPrice) &&
    levels.invalidationPrice < rawSpot
      ? levels.invalidationPrice
      : null);
  const rawResistance =
    isPositiveFinite(levels.resistancePrice) && levels.resistancePrice > rawSpot
      ? levels.resistancePrice
      : null;

  if (rawSupport == null || rawResistance == null) return null;

  const spot = round2(rawSpot);
  const stopPrice = round2(rawSupport);
  const targetPrice = round2(rawResistance);
  if (!(spot > 0 && stopPrice > 0 && stopPrice < spot && targetPrice > spot)) {
    return null;
  }

  let entryPrice = spot;
  let entryLabel = "Limit Entry";

  if (isPositiveFinite(levels.sma20)) {
    const roundedSma20 = round2(levels.sma20);
    if (roundedSma20 > stopPrice && roundedSma20 < spot) {
      entryPrice = roundedSma20;
      entryLabel = "Entry (20d SMA)";
    }
  }

  if (entryPrice === spot) {
    const pullback = round2(spot * 0.99);
    if (pullback > stopPrice && pullback < spot) {
      entryPrice = pullback;
      entryLabel = "Entry (-1% pullback)";
    } else {
      const midpoint = round2((spot + stopPrice) / 2);
      if (midpoint > stopPrice && midpoint < spot) {
        entryPrice = midpoint;
        entryLabel = "Entry (pullback)";
      } else {
        const tickAboveStop = round2(stopPrice + 0.01);
        if (tickAboveStop < spot) {
          entryPrice = tickAboveStop;
          entryLabel = "Entry (pullback)";
        }
      }
    }
  }

  const currencyPrefix =
    levels.currency === "HKD" || row.market === "hk" ? "HK$" : "$";

  return {
    ticker: row.ticker,
    currencyPrefix,
    spot,
    entryPrice,
    entryLabel,
    stopPrice,
    targetPrice,
  };
}

function formatHktDateStamp(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Hong_Kong",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const year = map.get("year");
    const month = map.get("month");
    const day = map.get("day");
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    /* fallback to ISO UTC date */
  }
  return date.toISOString().slice(0, 10);
}

function resolvePacketScopeInfo(
  marketScope: CommuteMarketScope | MarketId,
  rows: readonly CommuteBriefRow[],
  activeMarket?: MarketId,
): { scopeLabel: string; scopeSlug: string } {
  if (marketScope === "hk") {
    return { scopeLabel: "HKEX Only", scopeSlug: "hk" };
  }
  if (marketScope === "us") {
    return { scopeLabel: "US Only", scopeSlug: "us" };
  }
  if (marketScope === "active") {
    const inferredMarket: MarketId =
      activeMarket ??
      (rows.length > 0 && rows.every((row) => row.market === "hk")
        ? "hk"
        : "us");
    return inferredMarket === "hk"
      ? { scopeLabel: "HKEX Only", scopeSlug: "hk" }
      : { scopeLabel: "US Only", scopeSlug: "us" };
  }
  return { scopeLabel: "US & HKEX", scopeSlug: "combined" };
}

function escapeMarkdownTableCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

/**
 * Pure helper generating an institutional, zero-prose-wall offline Markdown
 * Morning Desk Packet across non-empty triage buckets.
 */
export function buildMorningPacketMarkdown(
  rows: readonly CommuteBriefRow[],
  session?: MarketSessionSnapshot | null,
  marketScope: CommuteMarketScope | MarketId = "combined",
  now?: Date,
  activeMarket?: MarketId,
  catalysts?: CatalystLookupInput,
  regime?: api.MarketRegimeResponse | null,
  quotes?: CommuteQuotesLookupInput,
  readiness?: CommuteReadinessSummary | null,
): string {
  const effectiveDate = now ?? new Date();
  const dateStamp = formatHktDateStamp(effectiveDate);
  const effectiveSession =
    session ?? (now ? computeMarketSessions(effectiveDate) : null);
  const { scopeLabel } = resolvePacketScopeInfo(
    marketScope,
    rows,
    activeMarket,
  );
  const quoteLookup = toLiveQuotesMap(quotes);

  const buckets: TriageBucket[] = ["action", "watch", "ignore"];
  const grouped: Record<TriageBucket, CommuteBriefRow[]> = {
    action: [],
    watch: [],
    ignore: [],
  };
  for (const row of rows) {
    grouped[row.bucket].push(row);
  }

  const lines: string[] = [
    `# MarketPulse Morning Desk Packet (${scopeLabel} · ${dateStamp})`,
    "",
  ];

  const metaParts: string[] = [];
  if (effectiveSession) {
    metaParts.push(
      `**Sessions:** HKEX: ${effectiveSession.hkexLabel} | US Market: ${effectiveSession.usLabel} (${effectiveSession.hktTime} HKT)`,
    );
  }
  metaParts.push(
    `**Triage:** ${grouped.action.length} Action / Review · ${grouped.watch.length} Watch Levels · ${grouped.ignore.length} Safe to Ignore`,
  );
  lines.push(metaParts.join(" · "));

  const regimeLine = formatOvernightRegimeMarkdownLine(regime);
  if (regimeLine) {
    lines.push(regimeLine);
  }

  const catalystChips = buildUpcomingCatalystChips(
    rows.map((row) => row.ticker),
    catalysts,
    MAX_CATALYST_CHIPS,
    effectiveDate,
  );
  if (catalystChips.length > 0) {
    lines.push(
      `**Upcoming Catalysts:** ${catalystChips.map((chip) => chip.summaryText).join(" · ")}`,
    );
  }
  if (readiness) {
    const readinessBody = readiness.exportLine.replace(/^Readiness:\s*/, "");
    lines.push(`**Readiness:** ${readinessBody}`);
  }
  lines.push("");

  let renderedBuckets = 0;
  for (const bucket of buckets) {
    const bucketRows = grouped[bucket];
    if (bucketRows.length === 0) continue;
    renderedBuckets += 1;

    lines.push(`## ${TRIAGE_META[bucket].label} (${bucketRows.length})`);
    lines.push("");
    lines.push(
      "| Ticker | Market | Consensus | Desk Split | Key Levels (Spot / Stop / Target) | Catalyst / Watchpoint |",
    );
    lines.push("| --- | --- | --- | --- | --- | --- |");

    for (const row of bucketRows) {
      const baseTickerLabel = row.displayName
        ? `${row.ticker} (${row.displayName})`
        : row.ticker;
      const moveView = buildCommuteMove1dView(
        quoteLookup.get(row.ticker)?.change1dPct,
      );
      const tickerCell = escapeMarkdownTableCell(
        moveView
          ? `${baseTickerLabel} · ${moveView.exportText}`
          : baseTickerLabel,
      );
      const marketCell = row.market === "hk" ? "HKEX" : "US";
      const consensusCell = escapeMarkdownTableCell(
        row.avgEvidencePct != null
          ? `${row.consensusSignal} (${row.avgEvidencePct}%)`
          : row.consensusSignal,
      );
      const splitCell = `${row.bullish}B · ${row.neutral}H · ${row.bearish}S`;
      const levels = resolveRowPriceLevels(
        row.cards,
        row.ticker,
        row.consensusSignal,
      );
      const levelsCell = escapeMarkdownTableCell(
        formatKeyLevelsCell(levels, row.market),
      );
      const rawWatchpoint =
        stripCitationTags(row.catalyst) ||
        stripCitationTags(row.bottomLine) ||
        "—";
      const catalystCell = escapeMarkdownTableCell(rawWatchpoint);

      lines.push(
        `| ${tickerCell} | ${marketCell} | ${consensusCell} | ${splitCell} | ${levelsCell} | ${catalystCell} |`,
      );
    }
    lines.push("");
  }

  if (renderedBuckets === 0) {
    lines.push("_No covered signals available for this scope._");
    lines.push("");
  }

  lines.push(
    "> Generated by MarketPulse · Zero-lookahead multi-desk triage · Not financial advice.",
  );

  return lines.join("\n");
}

// ── RFC-5545 Calendar (.ics) Export for HKT Commute Routines & Catalysts ─────

const CALENDAR_CATALYST_MAX_DAYS = 30;

const COMMUTE_ROUTINE_ICS_SCHEDULE: Record<
  keyof CommuteRoutineState,
  {
    uidSlug: string;
    startTime: string;
    endTime: string;
  }
> = {
  post_us_close: {
    uidSlug: "post-us-close",
    startTime: "081500",
    endTime: "083000",
  },
  hkex_lunch: {
    uidSlug: "hkex-lunch",
    startTime: "121500",
    endTime: "123000",
  },
  pre_us_open: {
    uidSlug: "pre-us-open",
    startTime: "210000",
    endTime: "211500",
  },
};

export interface CommuteCalendarIcsInput {
  routine: CommuteRoutineState;
  catalystsByTicker?: CatalystLookupInput;
  scopedTickers?: readonly string[];
  now?: Date;
}

interface CalendarCatalystEvent {
  ticker: string;
  kind: "earnings" | "dividend";
  eventLabel: "Earnings" | "Ex-Dividend" | "Dividend";
  dateIso: string;
  nextDateIso: string;
  daysUntil: number;
  isEstimate: boolean;
  epsEstimateAvg: number | null;
}

function escapeIcsText(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,");
}

function formatIcsUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function addIsoCalendarDays(isoDate: string, deltaDays: number): string | null {
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  if (Number.isNaN(dt.getTime())) return null;
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isoDateToCompact(isoDate: string): string {
  return isoDate.replaceAll("-", "");
}

function resolveNextWeekdayHktIso(date: Date): string {
  const hktIso = formatHktDateStamp(date);
  const match = hktIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return hktIso;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  const dow = dt.getUTCDay(); // 0=Sun, 6=Sat
  if (dow === 6) return addIsoCalendarDays(hktIso, 2) ?? hktIso;
  if (dow === 0) return addIsoCalendarDays(hktIso, 1) ?? hktIso;
  return hktIso;
}

function slugifyIcsIdPart(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "ticker"
  );
}

function collectCalendarCatalystEvents(
  scopedTickers: readonly string[] | undefined,
  catalystsByTicker: CatalystLookupInput,
  now?: Date,
): CalendarCatalystEvent[] {
  const lookup = toCatalystMap(catalystsByTicker);
  if (lookup.size === 0 || !scopedTickers || scopedTickers.length === 0) {
    return [];
  }

  const effectiveNow =
    now && !Number.isNaN(now.getTime()) ? now : new Date();
  const seen = new Set<string>();
  const events: CalendarCatalystEvent[] = [];

  for (const rawTicker of scopedTickers) {
    const ticker = rawTicker.trim().toUpperCase();
    if (!ticker || seen.has(ticker)) continue;
    seen.add(ticker);

    const item = lookup.get(ticker);
    if (!item) continue;

    if (
      typeof item.days_to_earnings === "number" &&
      Number.isFinite(item.days_to_earnings) &&
      item.days_to_earnings >= 0 &&
      item.days_to_earnings <= CALENDAR_CATALYST_MAX_DAYS
    ) {
      const earningsDateIso = extractIsoDateKey(item.earnings_date);
      const nextDateIso = earningsDateIso
        ? addIsoCalendarDays(earningsDateIso, 1)
        : null;
      if (earningsDateIso && nextDateIso) {
        events.push({
          ticker,
          kind: "earnings",
          eventLabel: "Earnings",
          dateIso: earningsDateIso,
          nextDateIso,
          daysUntil: Math.round(item.days_to_earnings),
          isEstimate: Boolean(item.is_earnings_estimate),
          epsEstimateAvg:
            typeof item.eps_estimate_avg === "number" &&
            Number.isFinite(item.eps_estimate_avg)
              ? item.eps_estimate_avg
              : null,
        });
      }
    }

    if (
      typeof item.days_to_dividend === "number" &&
      Number.isFinite(item.days_to_dividend) &&
      item.days_to_dividend >= 0 &&
      item.days_to_dividend <= CALENDAR_CATALYST_MAX_DAYS
    ) {
      const resolvedDiv = resolveUpcomingDividendDate(item, effectiveNow);
      const divDateIso = extractIsoDateKey(resolvedDiv?.date);
      const nextDateIso = divDateIso
        ? addIsoCalendarDays(divDateIso, 1)
        : null;
      if (resolvedDiv && divDateIso && nextDateIso) {
        events.push({
          ticker,
          kind: "dividend",
          eventLabel:
            resolvedDiv.label === "Ex-Div" ? "Ex-Dividend" : "Dividend",
          dateIso: divDateIso,
          nextDateIso,
          daysUntil: Math.round(item.days_to_dividend),
          isEstimate: false,
          epsEstimateAvg: null,
        });
      }
    }
  }

  events.sort((a, b) => {
    if (a.dateIso !== b.dateIso) return a.dateIso.localeCompare(b.dateIso);
    if (a.ticker !== b.ticker) return a.ticker.localeCompare(b.ticker);
    if (a.kind !== b.kind) return a.kind === "earnings" ? -1 : 1;
    return 0;
  });

  return events;
}

/** Generate deterministic HKT date-stamped RFC-5545 calendar filename. */
export function commuteCalendarFilename(now?: Date): string {
  const effectiveDate =
    now && !Number.isNaN(now.getTime()) ? now : new Date();
  const dateStamp = formatHktDateStamp(effectiveDate);
  return `marketpulse-commute-${dateStamp}.ics`;
}

/**
 * Pure RFC-5545 `.ics` builder bundling enabled weekday HKT commute check-in
 * windows (5m reminder) plus upcoming Earnings / Ex-Dividend catalysts (<=30d)
 * as all-day Event Guard reminders (1d prior alarm).
 */
export function buildCommuteCalendarIcs({
  routine,
  catalystsByTicker,
  scopedTickers,
  now,
}: CommuteCalendarIcsInput): string {
  const effectiveNow =
    now && !Number.isNaN(now.getTime()) ? now : new Date();
  const dtstamp = formatIcsUtcStamp(effectiveNow);
  const routineStartCompact = isoDateToCompact(
    resolveNextWeekdayHktIso(effectiveNow),
  );

  const uniqueScopedTickers: string[] = [];
  const seenScope = new Set<string>();
  for (const rawTicker of scopedTickers ?? []) {
    const cleaned = rawTicker.trim().toUpperCase();
    if (!cleaned || seenScope.has(cleaned)) continue;
    seenScope.add(cleaned);
    uniqueScopedTickers.push(cleaned);
  }

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MarketPulse//Commute Brief//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:MarketPulse Commute & Catalysts",
    "X-WR-TIMEZONE:Asia/Hong_Kong",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Hong_Kong",
    "X-LIC-LOCATION:Asia/Hong_Kong",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:+0800",
    "TZOFFSETTO:+0800",
    "TZNAME:HKT",
    "DTSTART:19700101T000000",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const preset of COMMUTE_ROUTINE_PRESETS) {
    if (!routine[preset.key]) continue;
    const sched = COMMUTE_ROUTINE_ICS_SCHEDULE[preset.key];
    const summary = `MarketPulse ${preset.label}`;
    const desc =
      uniqueScopedTickers.length > 0
        ? `${preset.description}\nScoped tickers: ${uniqueScopedTickers.slice(0, 8).join(", ")}`
        : preset.description;

    lines.push(
      "BEGIN:VEVENT",
      `UID:marketpulse-routine-${sched.uidSlug}@marketpulse.app`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;TZID=Asia/Hong_Kong:${routineStartCompact}T${sched.startTime}`,
      `DTEND;TZID=Asia/Hong_Kong:${routineStartCompact}T${sched.endTime}`,
      "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT5M",
      `DESCRIPTION:${escapeIcsText(summary)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }

  const catalystEvents = collectCalendarCatalystEvents(
    uniqueScopedTickers,
    catalystsByTicker,
    effectiveNow,
  );

  for (const event of catalystEvents) {
    const tickerSlug = slugifyIcsIdPart(event.ticker);
    const startCompact = isoDateToCompact(event.dateIso);
    const endCompact = isoDateToCompact(event.nextDateIso);
    const summary = `MarketPulse Event Guard: ${event.ticker} ${event.eventLabel}`;
    const displayName = TICKER_DISPLAY_NAMES[event.ticker];
    const nameSuffix = displayName ? ` (${displayName})` : "";
    const desc =
      event.kind === "earnings"
        ? `${event.ticker}${nameSuffix} ${event.isEstimate ? "estimated " : ""}earnings on ${event.dateIso}${event.epsEstimateAvg != null ? ` · Est. EPS ${event.epsEstimateAvg.toFixed(2)}` : ""}.\nReview stops, sizing, and Trade Plan in MarketPulse.`
        : `${event.ticker}${nameSuffix} ${event.eventLabel.toLowerCase()} on ${event.dateIso}.\nVerify overnight price adjustment and open stops in MarketPulse.`;
    const alarmDesc =
      event.kind === "earnings"
        ? `Tomorrow: ${event.ticker} Earnings — review Trade Plan in MarketPulse`
        : `Tomorrow: ${event.ticker} ${event.eventLabel} — check stops in MarketPulse`;

    lines.push(
      "BEGIN:VEVENT",
      `UID:marketpulse-catalyst-${tickerSlug}-${event.kind}-${startCompact}@marketpulse.app`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${startCompact}`,
      `DTEND;VALUE=DATE:${endCompact}`,
      "TRANSP:TRANSPARENT",
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-P1D",
      `DESCRIPTION:${escapeIcsText(alarmDesc)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

/** Trigger a clean client-side RFC-5545 `.ics` calendar download via Blob URL. */
function downloadCalendarIcsFile(filename: string, content: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function lookupRowHolding(
  ticker: string,
  holdingsMap: ReadonlyMap<string, PortfolioHolding>,
): PortfolioHolding | null {
  const portfolioKey = normalizePortfolioTicker(ticker);
  if (portfolioKey) {
    const direct = holdingsMap.get(portfolioKey);
    if (direct) return direct;
  }
  const noteKey = normalizeNoteTicker(ticker);
  if (noteKey) {
    const canonical = holdingsMap.get(noteKey);
    if (canonical) return canonical;
  }
  return null;
}

function lookupRowNote(
  ticker: string,
  notesMap: ReadonlyMap<string, TickerNoteEntry>,
): TickerNoteEntry | null {
  const noteKey = normalizeNoteTicker(ticker);
  if (noteKey) {
    const direct = notesMap.get(noteKey);
    if (direct) return direct;
  }
  const portfolioKey = normalizePortfolioTicker(ticker);
  if (portfolioKey) {
    const fallback = notesMap.get(portfolioKey);
    if (fallback) return fallback;
  }
  return null;
}

function canonicalPinnedTickerKey(ticker: string): string {
  const sym = normalizePinnedTicker(ticker);
  if (!sym) return "";
  const hkMatch = sym.match(/^0*(\d{1,5})(?:\.HK)?$/);
  if (hkMatch) {
    const num = Number.parseInt(hkMatch[1], 10);
    if (Number.isFinite(num) && num > 0 && num <= 99999) {
      const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
      return `${padded}.HK`;
    }
  }
  return sym;
}

export function CommuteBriefPanel({
  cards,
  activeMarket,
  watchlistTickers,
  isLoading = false,
  reviewedTickers,
  onClearReviewed,
  onBatchQueued,
  onQuickBrief,
  now,
}: CommuteBriefPanelProps) {
  const [activeFilter, setActiveFilter] = useState<TriageFilter>("all");
  const [unreviewedOnly, setUnreviewedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState<CommuteSortMode>("priority");
  const [marketScope, setMarketScope] =
    useState<CommuteMarketScope>("combined");
  const [copied, setCopied] = useState(false);
  const [shareCardSaved, setShareCardSaved] = useState(false);
  const [packetSaved, setPacketSaved] = useState(false);
  const [icsSaved, setIcsSaved] = useState(false);
  const [alertConfirmNotice, setAlertConfirmNotice] = useState<string | null>(
    null,
  );
  const [routineOpen, setRoutineOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shareCardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const packetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const icsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alertConfirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (shareCardTimerRef.current) clearTimeout(shareCardTimerRef.current);
      if (packetTimerRef.current) clearTimeout(packetTimerRef.current);
      if (icsTimerRef.current) clearTimeout(icsTimerRef.current);
      if (alertConfirmTimerRef.current) {
        clearTimeout(alertConfirmTimerRef.current);
      }
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const allAlerts = useLevelAlerts();
  const journalEntries = useTradeJournal();
  const portfolioState = usePortfolioState();
  const tickerNotes = useTickerNotes();
  const pinnedTickers = usePinnedTickers();
  const pinnedByCanonicalKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const symbol of pinnedTickers) {
      const canonical = canonicalPinnedTickerKey(symbol);
      if (canonical && !map.has(canonical)) {
        map.set(canonical, symbol);
      }
    }
    return map;
  }, [pinnedTickers]);
  const holdingsByTicker = useMemo(() => {
    const map = new Map<string, PortfolioHolding>();
    for (const holding of portfolioState.holdings) {
      const portfolioKey = normalizePortfolioTicker(holding.ticker);
      if (portfolioKey) map.set(portfolioKey, holding);
      const noteKey = normalizeNoteTicker(holding.ticker);
      if (noteKey && !map.has(noteKey)) map.set(noteKey, holding);
    }
    return map;
  }, [portfolioState.holdings]);
  const notesByTicker = useMemo(() => {
    const map = new Map<string, TickerNoteEntry>();
    for (const [key, entry] of Object.entries(tickerNotes)) {
      if (!entry || !entry.note.trim()) continue;
      const rawTicker = entry.ticker || key;
      const noteKey = normalizeNoteTicker(rawTicker);
      if (noteKey) map.set(noteKey, entry);
      const portfolioKey = normalizePortfolioTicker(rawTicker);
      if (portfolioKey && !map.has(portfolioKey)) map.set(portfolioKey, entry);
    }
    return map;
  }, [tickerNotes]);
  const {
    reviewedTickers: storeReviewedTickers,
    toggleReviewed: storeToggleReviewed,
    clearReviewed: storeClearReviewed,
  } = useCommuteReviewed();
  const effectiveReviewedTickers = reviewedTickers ?? storeReviewedTickers;
  const effectiveClearReviewed =
    onClearReviewed ??
    (reviewedTickers === undefined ? storeClearReviewed : undefined);
  const activeJournalCount = useMemo(
    () =>
      journalEntries.filter(
        (entry) => entry.status === "planned" || entry.status === "open",
      ).length,
    [journalEntries],
  );

  const liveTickMs = useSyncExternalStore(
    subscribeClock,
    getClockSnapshot,
    getServerClockSnapshot,
  );

  const sessions = useMemo<MarketSessionSnapshot | null>(() => {
    if (now) return computeMarketSessions(now);
    if (liveTickMs == null) return null;
    return computeMarketSessions(new Date(liveTickMs));
  }, [now, liveTickMs]);

  const printDateStamp = useMemo<string | null>(() => {
    if (now) return formatHktDateStamp(now);
    if (liveTickMs == null) return null;
    return formatHktDateStamp(new Date(liveTickMs));
  }, [now, liveTickMs]);

  const routineRaw = useSyncExternalStore(
    subscribeRoutine,
    getRoutineSnapshot,
    getServerRoutineSnapshot,
  );
  const routine = useMemo(() => parseRoutine(routineRaw), [routineRaw]);

  const enabledWindowCount = useMemo(
    () =>
      COMMUTE_ROUTINE_PRESETS.reduce(
        (count, preset) => count + (routine[preset.key] ? 1 : 0),
        0,
      ),
    [routine],
  );

  const ambientQueryClient = useContext(QueryClientContext);
  const [fallbackQueryClient] = useState<QueryClient | undefined>(() =>
    ambientQueryClient
      ? undefined
      : new QueryClient({
          defaultOptions: { queries: { retry: false } },
        }),
  );
  const resolvedQueryClient = ambientQueryClient ?? fallbackQueryClient;

  const allRows = useMemo(
    () => buildCommuteBriefRows(cards, activeMarket, watchlistTickers),
    [cards, activeMarket, watchlistTickers],
  );

  const scopedBaseRows = useMemo(
    () =>
      marketScope === "combined"
        ? allRows
        : allRows.filter((row) => row.market === activeMarket),
    [allRows, marketScope, activeMarket],
  );

  // Lazily fetch upcoming Earnings & Dividend catalysts for up to 12 scoped tickers
  // using an in-memory cache and safe guards so offline/unmocked environments never warn.
  const catalystTickers = useMemo(() => {
    if (isLoading) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const row of scopedBaseRows) {
      const sym = row.ticker.trim().toUpperCase();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      out.push(sym);
      if (out.length >= MAX_CATALYST_FETCH_TICKERS) break;
    }
    return out;
  }, [isLoading, scopedBaseRows]);
  const catalystTickerKey = catalystTickers.join(",");

  const [catalystsByTicker, setCatalystsByTicker] = useState<
    Record<string, api.MarketCatalystItem>
  >(() => Object.fromEntries(commuteCatalystCache.entries()));
  const [catalystAsOf, setCatalystAsOf] = useState<Date | null>(
    () => commuteCatalystAsOf,
  );

  const [marketRegime, setMarketRegime] =
    useState<api.MarketRegimeResponse | null>(() => getFreshCommuteRegimeCache());

  // Lazily fetch cached per-market 1D % moves for active market(s) needed by visible rows.
  const neededQuoteMarkets = useMemo<MarketId[]>(() => {
    if (isLoading || scopedBaseRows.length === 0) return [];
    let hasUs = false;
    let hasHk = false;
    for (const row of scopedBaseRows) {
      if (row.market === "hk") hasHk = true;
      else hasUs = true;
      if (hasUs && hasHk) break;
    }
    const markets: MarketId[] = [];
    if (hasUs) markets.push("us");
    if (hasHk) markets.push("hk");
    return markets;
  }, [isLoading, scopedBaseRows]);
  const neededQuoteMarketsKey = neededQuoteMarkets.join(",");

  const [liveQuotesByTicker, setLiveQuotesByTicker] = useState<
    Record<string, CommuteLiveQuote>
  >(() => readAllFreshCommuteQuotes());

  useEffect(() => {
    if (!neededQuoteMarketsKey) return;
    const markets = neededQuoteMarketsKey.split(",") as MarketId[];
    const missingMarkets = markets.filter(
      (market) => !getFreshCommuteQuotesCache(market),
    );
    if (missingMarkets.length === 0) return;

    let fetchQuotesFn: typeof api.fetchMarketQuotes | null = null;
    try {
      if (
        "fetchMarketQuotes" in api &&
        typeof api.fetchMarketQuotes === "function"
      ) {
        fetchQuotesFn = api.fetchMarketQuotes;
      }
    } catch {
      return;
    }
    if (!fetchQuotesFn) return;

    let cancelled = false;

    for (const market of missingMarkets) {
      let pending: Promise<api.MarketQuotesResponse> | undefined;
      try {
        pending = fetchQuotesFn(market);
      } catch {
        continue;
      }
      if (!pending || typeof pending.then !== "function") continue;

      void pending
        .then((res) => {
          if (cancelled || !res || !Array.isArray(res.rows)) return;
          const marketQuotes: Record<string, CommuteLiveQuote> = {};
          for (const item of res.rows) {
            const sym = item?.ticker?.trim().toUpperCase();
            if (!sym) continue;
            marketQuotes[sym] = {
              change1dPct: isFiniteNumber(item.change_1d_pct)
                ? item.change_1d_pct
                : null,
              price: isFiniteNumber(item.price) ? item.price : null,
            };
          }
          if (Object.keys(marketQuotes).length > 0) {
            commuteQuotesCache.set(market, {
              quotes: marketQuotes,
              fetchedAtMs: Date.now(),
            });
            setLiveQuotesByTicker((prev) => ({ ...prev, ...marketQuotes }));
          }
        })
        .catch(() => {
          /* non-blocking enhancement: omit 1D% move pills cleanly on API error */
        });
    }

    return () => {
      cancelled = true;
    };
  }, [neededQuoteMarketsKey]);

  const scopedQuotesMap = useMemo(() => {
    const map = new Map<string, CommuteLiveQuote>();
    for (const row of scopedBaseRows) {
      const quote =
        liveQuotesByTicker[row.ticker] ??
        getFreshCommuteQuotesCache(row.market)?.[row.ticker];
      if (quote) map.set(row.ticker, quote);
    }
    return map;
  }, [scopedBaseRows, liveQuotesByTicker]);

  useEffect(() => {
    if (getFreshCommuteRegimeCache()) return;
    if (
      !("fetchMarketRegime" in api) ||
      typeof api.fetchMarketRegime !== "function"
    ) {
      return;
    }

    let cancelled = false;
    let pending: Promise<api.MarketRegimeResponse> | undefined;
    try {
      pending = api.fetchMarketRegime();
    } catch {
      return;
    }
    if (!pending || typeof pending.then !== "function") return;

    void pending
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.indices)) return;
        if (res.indices.some((idx) => isFiniteNumber(idx?.last))) {
          commuteRegimeCache = { data: res, fetchedAtMs: Date.now() };
          setMarketRegime(res);
        } else {
          setMarketRegime(null);
        }
      })
      .catch(() => {
        /* non-blocking enhancement: omit regime tape cleanly on API error */
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const regimeTape = useMemo(
    () => buildRegimeTapeView(marketRegime),
    [marketRegime],
  );

  useEffect(() => {
    if (!catalystTickerKey) return;
    if (typeof api.fetchMarketCatalysts !== "function") return;
    const tickers = catalystTickerKey.split(",").filter(Boolean);
    const missing = tickers.filter(
      (ticker) => !commuteCatalystCache.has(ticker),
    );
    if (missing.length === 0) return;

    let cancelled = false;
    const pending = api.fetchMarketCatalysts(missing);
    if (!pending || typeof pending.then !== "function") return;

    void pending
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.items)) return;
        const parsedAsOf = parseCatalystAsOf(res.as_of);
        if (parsedAsOf) {
          commuteCatalystAsOf = parsedAsOf;
          setCatalystAsOf(parsedAsOf);
        }
        const updates: Record<string, api.MarketCatalystItem> = {};
        for (const item of res.items) {
          const sym = item?.ticker?.trim().toUpperCase();
          if (!sym) continue;
          commuteCatalystCache.set(sym, item);
          updates[sym] = item;
        }
        if (Object.keys(updates).length > 0) {
          setCatalystsByTicker((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {
        /* non-blocking enhancement: omit catalyst radar cleanly on API error */
      });

    return () => {
      cancelled = true;
    };
  }, [catalystTickerKey]);

  const scopedCatalystMap = useMemo(() => {
    const map = new Map<string, api.MarketCatalystItem>();
    for (const ticker of catalystTickers) {
      const item =
        catalystsByTicker[ticker] ?? commuteCatalystCache.get(ticker);
      if (item) map.set(ticker, item);
    }
    return map;
  }, [catalystTickers, catalystsByTicker]);

  const effectiveCatalystNow = now ?? catalystAsOf ?? undefined;

  const scopedTickers = useMemo(
    () => scopedBaseRows.map((row) => row.ticker),
    [scopedBaseRows],
  );

  const upcomingCatalysts = useMemo(
    () =>
      isLoading
        ? []
        : buildUpcomingCatalystChips(
            catalystTickers,
            scopedCatalystMap,
            MAX_CATALYST_CHIPS,
            effectiveCatalystNow,
          ),
    [isLoading, catalystTickers, scopedCatalystMap, effectiveCatalystNow],
  );

  const calendarCatalystEvents = useMemo(
    () =>
      isLoading
        ? []
        : collectCalendarCatalystEvents(
            scopedTickers,
            scopedCatalystMap,
            effectiveCatalystNow,
          ),
    [isLoading, scopedTickers, scopedCatalystMap, effectiveCatalystNow],
  );

  const calendarEventCount = enabledWindowCount + calendarCatalystEvents.length;
  const canExportCalendar = calendarEventCount > 0;

  // Lazy lead-card telemetry hydration for Action / Review (first) & Watch Levels rows
  // whose lightweight list payloads omitted price_snapshot / technical_snapshot.
  const hydrationTargets = useMemo(() => {
    if (isLoading || typeof api.fetchSignalCard !== "function") return [];
    const candidates: Array<{ ticker: string; cardId: number }> = [];
    const seenCardIds = new Set<number>();

    for (const bucket of ["action", "watch"] as const) {
      for (const row of scopedBaseRows) {
        if (row.bucket !== bucket) continue;
        if (candidates.length >= MAX_HYDRATED_BRIEF_TICKERS) break;
        const baseLevels = resolveRowPriceLevels(
          row.cards,
          row.ticker,
          row.consensusSignal,
        );
        if (hasCompletePriceLevels(baseLevels)) continue;
        const cardId = selectHydrationCardId(row.cards);
        if (cardId == null || seenCardIds.has(cardId)) continue;
        seenCardIds.add(cardId);
        candidates.push({ ticker: row.ticker, cardId });
      }
      if (candidates.length >= MAX_HYDRATED_BRIEF_TICKERS) break;
    }

    return candidates;
  }, [isLoading, scopedBaseRows]);

  const hydratedCards = useQueries(
    {
      queries: hydrationTargets.map((target) => ({
        queryKey: ["signal-detail-levels", target.cardId] as const,
        queryFn: async (): Promise<SignalCard | null> => {
          if (typeof api.fetchSignalCard !== "function") return null;
          try {
            return (await api.fetchSignalCard(target.cardId)) ?? null;
          } catch {
            return null;
          }
        },
        staleTime: 60_000,
        retry: false,
      })),
      combine: (results) =>
        results
          .map((result) => result.data)
          .filter((card): card is SignalCard => card != null),
    },
    resolvedQueryClient,
  );

  const hydratedCardById = useMemo(() => {
    const byId = new Map<number, SignalCard>();
    for (const card of hydratedCards) {
      if (typeof card.id === "number") {
        byId.set(card.id, normalizeCardTelemetry(card));
      }
    }
    return byId;
  }, [hydratedCards]);

  const allHydratedRows = useMemo(() => {
    if (hydratedCardById.size === 0) return allRows;
    return allRows.map((row) => {
      if (!row.cards || row.cards.length === 0) return row;
      let changed = false;
      const nextCards = row.cards.map((card) => {
        const hydrated = hydratedCardById.get(card.id);
        if (
          !hydrated ||
          hydrated.ticker.trim().toUpperCase() !== row.ticker
        ) {
          return card;
        }
        changed = true;
        return {
          ...card,
          price_snapshot: card.price_snapshot?.length
            ? card.price_snapshot
            : hydrated.price_snapshot,
          technical_snapshot: card.technical_snapshot?.length
            ? card.technical_snapshot
            : hydrated.technical_snapshot,
        };
      });
      return changed ? { ...row, cards: nextCards } : row;
    });
  }, [allRows, hydratedCardById]);

  const rows = useMemo(() => {
    if (marketScope === "combined") return allHydratedRows;
    return allHydratedRows.filter((row) => row.market === activeMarket);
  }, [allHydratedRows, marketScope, activeMarket]);

  // ── "Changed Since Your Last Visit" Thesis Drift Delta Engine ─────────────
  const nowMs = now && !Number.isNaN(now.getTime()) ? now.getTime() : null;
  const isClientHydrated = useSyncExternalStore(
    subscribeHydrated,
    getClientHydrated,
    getServerHydrated,
  );
  const [initialDriftBaseline] = useState<Record<string, TickerVisitSnapshot>>(
    () => readLastSeenSnapshots(),
  );
  const [markedSeenBaseline, setMarkedSeenBaseline] = useState<Record<
    string,
    TickerVisitSnapshot
  > | null>(null);
  const hasInitialDriftBaseline = Object.keys(initialDriftBaseline).length > 0;
  const lastAutoSeedSigRef = useRef("");

  const allVisitSnapshots = useMemo<TickerVisitSnapshot[]>(() => {
    if (isLoading || allHydratedRows.length === 0) return [];
    return allHydratedRows.map((row) => {
      const livePrice =
        liveQuotesByTicker[row.ticker]?.price ??
        getFreshCommuteQuotesCache(row.market)?.[row.ticker]?.price ??
        null;
      let spot: number | null = isPositiveFinite(livePrice) ? livePrice : null;
      if (spot == null) {
        const levels = resolveRowPriceLevels(
          row.cards,
          row.ticker,
          row.consensusSignal,
        );
        if (isPositiveFinite(levels.spotPrice)) {
          spot = levels.spotPrice;
        }
      }

      const catalystItem =
        catalystsByTicker[row.ticker] ?? commuteCatalystCache.get(row.ticker);
      const daysToEarnings =
        catalystItem &&
        typeof catalystItem.days_to_earnings === "number" &&
        Number.isFinite(catalystItem.days_to_earnings) &&
        catalystItem.days_to_earnings >= 0
          ? Math.round(catalystItem.days_to_earnings)
          : null;

      return {
        ticker: row.ticker,
        signal: row.consensusSignal,
        evidencePct: row.avgEvidencePct,
        spot,
        daysToEarnings,
        seenAt: "",
      };
    });
  }, [isLoading, allHydratedRows, liveQuotesByTicker, catalystsByTicker]);

  const scopedVisitSnapshots = useMemo<TickerVisitSnapshot[]>(() => {
    if (allVisitSnapshots.length === 0) return [];
    if (marketScope === "combined") return allVisitSnapshots;
    const scopedSet = new Set(rows.map((row) => row.ticker));
    return allVisitSnapshots.filter((snap) => scopedSet.has(snap.ticker));
  }, [allVisitSnapshots, marketScope, rows]);

  // First-time visitor (no prior localStorage baseline): silently auto-seed
  // live snapshots so the next visit automatically highlights real diffs.
  useEffect(() => {
    if (
      !isClientHydrated ||
      isLoading ||
      hasInitialDriftBaseline ||
      markedSeenBaseline !== null ||
      allVisitSnapshots.length === 0
    ) {
      return;
    }

    const sig = allVisitSnapshots
      .map(
        (s) =>
          `${s.ticker}|${s.signal}|${s.evidencePct ?? ""}|${s.spot ?? ""}|${s.daysToEarnings ?? ""}`,
      )
      .join(";");

    if (sig === lastAutoSeedSigRef.current) return;
    lastAutoSeedSigRef.current = sig;

    const seenAt = (nowMs != null ? new Date(nowMs) : new Date()).toISOString();
    const record: Record<string, TickerVisitSnapshot> = {};
    for (const snap of allVisitSnapshots) {
      record[snap.ticker] = { ...snap, seenAt };
    }
    saveLastSeenSnapshots(record);
  }, [
    isClientHydrated,
    isLoading,
    hasInitialDriftBaseline,
    markedSeenBaseline,
    allVisitSnapshots,
    nowMs,
  ]);

  const effectiveDriftBaseline = isClientHydrated
    ? (markedSeenBaseline ?? initialDriftBaseline)
    : null;

  const driftMap = useMemo(() => {
    if (
      isLoading ||
      !effectiveDriftBaseline ||
      scopedVisitSnapshots.length === 0
    ) {
      return new Map<string, TickerDriftDelta>();
    }
    return computeTickerVisitDeltas(
      scopedVisitSnapshots,
      effectiveDriftBaseline,
    );
  }, [isLoading, effectiveDriftBaseline, scopedVisitSnapshots]);

  const scopedChangedEntries = useMemo(() => {
    if (driftMap.size === 0) return [];
    const list: Array<{ ticker: string; delta: TickerDriftDelta }> = [];
    for (const row of rows) {
      const delta = driftMap.get(row.ticker);
      if (delta) list.push({ ticker: row.ticker, delta });
    }
    return list;
  }, [rows, driftMap]);

  const scopedChangedCount = scopedChangedEntries.length;

  function handleMarkDriftSeen() {
    if (scopedVisitSnapshots.length === 0) return;
    const seenAt = (nowMs != null ? new Date(nowMs) : new Date()).toISOString();
    const committedScoped: Record<string, TickerVisitSnapshot> = {};
    for (const snap of scopedVisitSnapshots) {
      committedScoped[snap.ticker] = { ...snap, seenAt };
    }
    saveLastSeenSnapshots({
      ...readLastSeenSnapshots(),
      ...committedScoped,
    });
    setMarkedSeenBaseline((prev) => ({
      ...(prev ?? initialDriftBaseline),
      ...committedScoped,
    }));
  }

  const counts = useMemo(() => {
    let action = 0;
    let watch = 0;
    let ignore = 0;
    for (const row of rows) {
      if (row.bucket === "action") action += 1;
      else if (row.bucket === "watch") watch += 1;
      else ignore += 1;
    }
    return { all: rows.length, action, watch, ignore };
  }, [rows]);

  const gapCount = useMemo(() => {
    let count = 0;
    for (const row of rows) {
      if (
        buildCommuteMove1dView(scopedQuotesMap.get(row.ticker)?.change1dPct)
          ?.isGap === true
      ) {
        count += 1;
      }
    }
    return count;
  }, [rows, scopedQuotesMap]);

  const personalMatchCount = useMemo(() => {
    let count = 0;
    for (const row of rows) {
      if (
        lookupRowHolding(row.ticker, holdingsByTicker) ||
        lookupRowNote(row.ticker, notesByTicker)
      ) {
        count += 1;
      }
    }
    return count;
  }, [rows, holdingsByTicker, notesByTicker]);

  const effectiveFilter: TriageFilter =
    activeFilter === "personal" && personalMatchCount === 0
      ? "all"
      : activeFilter;

  const normalizedReviewed = useMemo(() => {
    const out = new Set<string>();
    if (!effectiveReviewedTickers) return out;
    for (const sym of effectiveReviewedTickers) {
      const cleaned = sym.trim().toUpperCase();
      if (cleaned) out.add(cleaned);
    }
    return out;
  }, [effectiveReviewedTickers]);

  const reviewedCount = useMemo(() => {
    if (normalizedReviewed.size === 0 || rows.length === 0) return 0;
    let count = 0;
    for (const row of rows) {
      if (normalizedReviewed.has(row.ticker)) count += 1;
    }
    return count;
  }, [rows, normalizedReviewed]);

  const unreviewedCount = Math.max(0, rows.length - reviewedCount);
  const showUnreviewedFilter =
    !isLoading && reviewedCount > 0 && unreviewedCount > 0;
  const effectiveUnreviewedOnly = unreviewedOnly && showUnreviewedFilter;

  const bucketFilteredRows = useMemo(() => {
    if (effectiveFilter === "all") return rows;
    if (effectiveFilter === "gaps") {
      return rows.filter(
        (row) =>
          buildCommuteMove1dView(scopedQuotesMap.get(row.ticker)?.change1dPct)
            ?.isGap === true,
      );
    }
    if (effectiveFilter === "personal") {
      return rows.filter(
        (row) =>
          lookupRowHolding(row.ticker, holdingsByTicker) !== null ||
          lookupRowNote(row.ticker, notesByTicker) !== null,
      );
    }
    return rows.filter((row) => row.bucket === effectiveFilter);
  }, [
    rows,
    effectiveFilter,
    scopedQuotesMap,
    holdingsByTicker,
    notesByTicker,
  ]);

  const effectiveSearchQuery = rows.length > 1 ? searchQuery : "";
  const trimmedSearchQuery = effectiveSearchQuery.trim();
  const effectiveSortMode: CommuteSortMode =
    rows.length > 1 ? sortMode : "priority";

  const change1dByTicker = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const [ticker, quote] of scopedQuotesMap.entries()) {
      map.set(ticker, quote.change1dPct);
    }
    return map;
  }, [scopedQuotesMap]);

  const unreviewedFilteredRows = useMemo(() => {
    if (!effectiveUnreviewedOnly) return bucketFilteredRows;
    return bucketFilteredRows.filter(
      (row) => !normalizedReviewed.has(row.ticker),
    );
  }, [bucketFilteredRows, effectiveUnreviewedOnly, normalizedReviewed]);

  const visibleRows = useMemo(
    () =>
      filterAndSortCommuteRows(unreviewedFilteredRows, {
        query: effectiveSearchQuery,
        sortBy: effectiveSortMode,
        change1dByTicker,
      }),
    [
      unreviewedFilteredRows,
      effectiveSearchQuery,
      effectiveSortMode,
      change1dByTicker,
    ],
  );

  const visibleTickerQueue = useMemo(
    () => visibleRows.map((row) => row.ticker),
    [visibleRows],
  );

  const eligibleAlertTargets = useMemo<ActionAlertTarget[]>(() => {
    const targets: ActionAlertTarget[] = [];
    for (const row of rows) {
      if (row.bucket !== "action") continue;
      const target = resolveActionAlertTarget(row);
      if (target) targets.push(target);
    }
    return targets;
  }, [rows]);

  const armedTickerSet = useMemo(() => {
    const out = new Set<string>();
    for (const rule of allAlerts) {
      const sym = rule.ticker.trim().toUpperCase();
      if (sym) out.add(sym);
    }
    return out;
  }, [allAlerts]);

  const armedEligibleCount = useMemo(
    () =>
      eligibleAlertTargets.reduce(
        (count, target) => count + (armedTickerSet.has(target.ticker) ? 1 : 0),
        0,
      ),
    [eligibleAlertTargets, armedTickerSet],
  );

  const allEligibleArmed =
    eligibleAlertTargets.length > 0 &&
    armedEligibleCount === eligibleAlertTargets.length;

  const visibleReviewedCount = useMemo(() => {
    if (normalizedReviewed.size === 0 || bucketFilteredRows.length === 0) {
      return 0;
    }
    let count = 0;
    for (const row of bucketFilteredRows) {
      if (normalizedReviewed.has(row.ticker)) count += 1;
    }
    return count;
  }, [bucketFilteredRows, normalizedReviewed]);

  const visibleReviewedPct =
    bucketFilteredRows.length > 0
      ? Math.round((visibleReviewedCount / bucketFilteredRows.length) * 100)
      : 0;
  const isVisibleAllReviewed =
    bucketFilteredRows.length > 0 &&
    visibleReviewedCount >= bucketFilteredRows.length;

  const unreviewedTriageTickers = useMemo(() => {
    const out: string[] = [];
    for (const row of bucketFilteredRows) {
      if (!normalizedReviewed.has(row.ticker)) {
        out.push(row.ticker);
      }
    }
    return out;
  }, [bucketFilteredRows, normalizedReviewed]);

  const reviewedTriageTickers = useMemo(() => {
    const out: string[] = [];
    for (const row of bucketFilteredRows) {
      if (normalizedReviewed.has(row.ticker)) {
        out.push(row.ticker);
      }
    }
    return out;
  }, [bucketFilteredRows, normalizedReviewed]);

  function handleMarkAllReviewed() {
    if (unreviewedTriageTickers.length === 0) return;
    const seen = new Set<string>();
    for (const ticker of unreviewedTriageTickers) {
      const sym = ticker.trim().toUpperCase();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      if (!storeReviewedTickers.has(sym)) {
        storeToggleReviewed(sym);
      }
    }
    setUnreviewedOnly(false);
    playDeskSound("complete");
  }

  function handleResetReviewed() {
    if (reviewedTriageTickers.length === 0) return;
    const activeReviewedSet = new Set(reviewedTriageTickers);
    const allReviewedInActiveTriage =
      normalizedReviewed.size > 0 &&
      [...normalizedReviewed].every((sym) => activeReviewedSet.has(sym));

    if (allReviewedInActiveTriage && effectiveClearReviewed) {
      effectiveClearReviewed();
    } else {
      const seen = new Set<string>();
      for (const ticker of reviewedTriageTickers) {
        const sym = ticker.trim().toUpperCase();
        if (!sym || seen.has(sym)) continue;
        seen.add(sym);
        if (storeReviewedTickers.has(sym)) {
          storeToggleReviewed(sym);
        }
      }
    }
    setUnreviewedOnly(false);
    playDeskSound("tick");
  }

  const readinessSummary = useMemo(
    () =>
      computeCommuteReadinessSummary({
        rows: scopedBaseRows,
        quotes: scopedQuotesMap,
        catalysts: scopedCatalystMap,
        armedAlertsCount: allAlerts.length,
        activePlansCount: activeJournalCount,
        reviewedTickers: normalizedReviewed,
      }),
    [
      scopedBaseRows,
      scopedQuotesMap,
      scopedCatalystMap,
      allAlerts.length,
      activeJournalCount,
      normalizedReviewed,
    ],
  );

  const isAllReviewed =
    readinessSummary.totalScopedCount > 0 &&
    readinessSummary.reviewedCount >= readinessSummary.totalScopedCount;

  const imminentEventsTooltip = useMemo(() => {
    if (readinessSummary.imminentEventCount === 0) {
      return "No earnings or dividend events within 14 days in this scope";
    }
    const imminentSummaries = upcomingCatalysts
      .filter((chip) => chip.daysUntil <= IMMINENT_EARNINGS_DAYS)
      .map((chip) => chip.summaryText);
    return imminentSummaries.length > 0
      ? `Imminent events ≤14d: ${imminentSummaries.join(" · ")}`
      : `${readinessSummary.imminentEventCount} imminent earnings or dividend ${readinessSummary.imminentEventCount === 1 ? "event" : "events"} within 14 days`;
  }, [readinessSummary.imminentEventCount, upcomingCatalysts]);

  const blitzPlan = useMemo(() => {
    if (rows.length === 0) return null;
    let pool: CommuteBriefRow[];
    let bucket: TriageBucket | "gaps" | "personal" | "all";

    const hasSearchOrSort =
      trimmedSearchQuery.length > 0 || effectiveSortMode !== "priority";

    if (effectiveFilter !== "all") {
      pool = visibleRows;
      bucket = effectiveFilter;
    } else if (hasSearchOrSort) {
      pool = visibleRows;
      bucket = "all";
    } else {
      const actionRows = rows.filter((row) => row.bucket === "action");
      const watchRows = rows.filter((row) => row.bucket === "watch");
      if (actionRows.length > 0) {
        pool = actionRows;
        bucket = "action";
      } else if (watchRows.length > 0) {
        pool = watchRows;
        bucket = "watch";
      } else {
        pool = rows;
        bucket = "ignore";
      }
    }

    if (pool.length === 0) return null;
    const unreviewed = pool.filter((row) => !normalizedReviewed.has(row.ticker));
    const reviewed = pool.filter((row) => normalizedReviewed.has(row.ticker));
    const queue = [...unreviewed, ...reviewed].map((row) => row.ticker);
    if (queue.length === 0) return null;
    return {
      startTicker: queue[0],
      queue,
      bucket,
      bucketLabel:
        bucket === "all"
          ? trimmedSearchQuery.length > 0
            ? "Filtered"
            : "All"
          : bucket === "gaps"
            ? GAPS_FILTER_META.label
            : bucket === "personal"
              ? PERSONAL_FILTER_META.label
              : TRIAGE_META[bucket].label,
      unreviewedCount: unreviewed.length,
      totalCount: pool.length,
    };
  }, [
    rows,
    visibleRows,
    effectiveFilter,
    trimmedSearchQuery,
    effectiveSortMode,
    normalizedReviewed,
  ]);

  const refreshTargets = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const add = (sym: string) => {
      const cleaned = sym.trim().toUpperCase();
      if (!cleaned || seen.has(cleaned)) return;
      if (marketForTicker(cleaned) !== activeMarket) return;
      seen.add(cleaned);
      out.push(cleaned);
    };

    for (const sym of watchlistTickers ?? []) add(sym);
    for (const row of allRows) {
      if (row.market === activeMarket) add(row.ticker);
    }
    if (out.length === 0) {
      for (const sym of STARTER_FALLBACK[activeMarket]) add(sym);
    }
    return out.slice(0, 8);
  }, [activeMarket, watchlistTickers, allRows]);

  const marketLabel = activeMarket === "hk" ? "HKEX" : "US";
  const printScopeLabel =
    marketScope === "combined"
      ? "US + HKEX Combined"
      : activeMarket === "hk"
        ? "Hong Kong (HKEX)"
        : "US Equities";
  const basePrintFilterLabel =
    effectiveFilter === "all"
      ? null
      : effectiveFilter === "gaps"
        ? GAPS_FILTER_META.label
        : effectiveFilter === "personal"
          ? PERSONAL_FILTER_META.label
          : TRIAGE_META[effectiveFilter].label;
  const printFilterLabel = effectiveUnreviewedOnly
    ? basePrintFilterLabel
      ? `${basePrintFilterLabel} · Unreviewed`
      : "Unreviewed"
    : basePrintFilterLabel;

  function handlePrintSheet() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  async function handleCopyBrief() {
    const text = formatCommuteDigestText(visibleRows, {
      activeFilter: effectiveFilter,
      sessions,
      scope: marketScope,
      activeMarket,
      quotes: scopedQuotesMap,
      readiness: readinessSummary,
    });
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore clipboard permission errors */
    }
  }

  async function handleShareBriefCard() {
    if (isLoading || rows.length === 0) return;
    playDeskSound("tick");

    const exportDate = now ?? new Date();
    const effectiveSessions = sessions ?? computeMarketSessions(exportDate);
    const [hourStr, minStr] = effectiveSessions.hktTime.split(":");
    const hktHour = Number(hourStr);
    const hktMin = Number(minStr);
    const hktMins =
      Number.isFinite(hktHour) && Number.isFinite(hktMin)
        ? hktHour * 60 + hktMin
        : 0;

    let sessionWindowSuffix: string;
    if (effectiveSessions.hkexStatus === "Lunch") {
      sessionWindowSuffix = "HKEX Lunch Brief";
    } else if (effectiveSessions.hkexStatus === "Open") {
      sessionWindowSuffix = "HKEX Live Brief";
    } else if (effectiveSessions.usStatus === "Pre-Market") {
      sessionWindowSuffix = "Pre-US Brief";
    } else if (effectiveSessions.usStatus === "Open") {
      sessionWindowSuffix = "US Live Brief";
    } else if (hktMins < 10 * 60) {
      sessionWindowSuffix = "Pre-HKEX Brief";
    } else if (hktMins >= 16 * 60) {
      sessionWindowSuffix = "Pre-US Brief";
    } else {
      sessionWindowSuffix = "Commute Brief";
    }

    const marketScopeLabel: "US + HKEX" | "US" | "HKEX" =
      marketScope === "combined"
        ? "US + HKEX"
        : activeMarket === "hk"
          ? "HKEX"
          : "US";

    const sourceRows = visibleRows.length > 0 ? visibleRows : rows;
    const topSetupRows: DailyBriefShareCardRow[] = [...sourceRows]
      .sort((a, b) => BUCKET_ORDER[a.bucket] - BUCKET_ORDER[b.bucket])
      .slice(0, 3)
      .map((row) => {
        const liveQuote = scopedQuotesMap.get(row.ticker);
        const move1dView = buildCommuteMove1dView(liveQuote?.change1dPct);
        const extractedSpot = isPositiveFinite(liveQuote?.price)
          ? liveQuote.price
          : resolveRowPriceLevels(
              row.cards,
              row.ticker,
              row.consensusSignal,
            ).spotPrice;
        const spot = isPositiveFinite(extractedSpot) ? extractedSpot : null;
        const market: "US" | "HKEX" = row.market === "hk" ? "HKEX" : "US";
        return {
          ticker: row.ticker,
          companyName: row.displayName,
          market,
          currencyPrefix: market === "HKEX" ? "HK$" : "$",
          bucket: row.bucket,
          signal: row.consensusSignal,
          evidencePct: row.avgEvidencePct,
          spot,
          change1dPct: liveQuote?.change1dPct ?? null,
          isGap: move1dView?.isGap ?? false,
          thesis: row.bottomLine,
          bullishCount: row.bullish,
          neutralCount: row.neutral,
          bearishCount: row.bearish,
        };
      });

    const ok = await downloadDailyBriefShareCardPng({
      marketScopeLabel,
      sessionWindowLabel: `${effectiveSessions.hktTime} HKT · ${sessionWindowSuffix}`,
      macroRegimeLabel: regimeTape?.regimeLabel ?? null,
      macroRegimeKey: regimeTape?.regimeKey ?? null,
      actionCount: counts.action,
      watchCount: counts.watch,
      ignoreCount: counts.ignore,
      gapCount,
      reviewedCount:
        bucketFilteredRows.length > 0 ? visibleReviewedCount : reviewedCount,
      totalCount:
        bucketFilteredRows.length > 0 ? bucketFilteredRows.length : rows.length,
      rows: topSetupRows,
      now: exportDate,
    });

    if (!ok || !mountedRef.current) return;
    setShareCardSaved(true);
    if (shareCardTimerRef.current) {
      clearTimeout(shareCardTimerRef.current);
    }
    shareCardTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setShareCardSaved(false);
      }
      shareCardTimerRef.current = null;
    }, 2000);
  }

  function handleDownloadMorningPacket() {
    if (rows.length === 0) return;
    const packetDate = now ?? new Date();
    const packetSessions = sessions ?? computeMarketSessions(packetDate);
    const { scopeSlug } = resolvePacketScopeInfo(
      marketScope,
      rows,
      activeMarket,
    );
    const dateStamp = formatHktDateStamp(packetDate);
    const filename = `marketpulse-morning-packet-${scopeSlug}-${dateStamp}.md`;
    const markdown = buildMorningPacketMarkdown(
      rows,
      packetSessions,
      marketScope,
      packetDate,
      activeMarket,
      scopedCatalystMap,
      marketRegime,
      scopedQuotesMap,
      readinessSummary,
    );
    downloadMarkdownFile(filename, markdown);
    setPacketSaved(true);
    if (packetTimerRef.current) clearTimeout(packetTimerRef.current);
    packetTimerRef.current = setTimeout(() => {
      setPacketSaved(false);
      packetTimerRef.current = null;
    }, 2000);
  }

  function handleArmActionAlerts() {
    if (eligibleAlertTargets.length === 0) return;
    const targetsToArm = allEligibleArmed
      ? eligibleAlertTargets
      : eligibleAlertTargets.filter(
          (target) => !armedTickerSet.has(target.ticker),
        );

    let armedNow = 0;
    for (const target of targetsToArm) {
      const created = armTickerPlanAlerts({
        ticker: target.ticker,
        currencyPrefix: target.currencyPrefix,
        entryPrice: target.entryPrice,
        entryLabel: target.entryLabel,
        stopPrice: target.stopPrice,
        targetPrice: target.targetPrice,
        armedSpot: target.spot,
      });
      if (created.length > 0) armedNow += 1;
    }

    if (armedNow > 0) {
      const verb = allEligibleArmed ? "Synced" : "Armed";
      const noun = armedNow === 1 ? "ticker" : "tickers";
      setAlertConfirmNotice(
        `${verb} ${armedNow} action ${noun} · view in alert bell`,
      );
      if (alertConfirmTimerRef.current) {
        clearTimeout(alertConfirmTimerRef.current);
      }
      alertConfirmTimerRef.current = setTimeout(() => {
        setAlertConfirmNotice(null);
        alertConfirmTimerRef.current = null;
      }, 2500);
    }
  }

  function handleToggleRoutinePreset(key: keyof CommuteRoutineState) {
    const next: CommuteRoutineState = {
      ...routine,
      [key]: !routine[key],
    };
    writeRoutine(next);
    if (icsTimerRef.current) {
      clearTimeout(icsTimerRef.current);
      icsTimerRef.current = null;
    }
    setIcsSaved(false);
  }

  function handleDownloadCommuteCalendar() {
    if (!canExportCalendar) return;
    const exportDate = now ?? new Date();
    const filename = commuteCalendarFilename(exportDate);
    const ics = buildCommuteCalendarIcs({
      routine,
      catalystsByTicker: scopedCatalystMap,
      scopedTickers,
      now: exportDate,
    });
    downloadCalendarIcsFile(filename, ics);
    setIcsSaved(true);
    if (icsTimerRef.current) clearTimeout(icsTimerRef.current);
    icsTimerRef.current = setTimeout(() => {
      setIcsSaved(false);
      icsTimerRef.current = null;
    }, 2000);
  }

  async function handleRefreshWatchlist() {
    if (refreshing || refreshTargets.length === 0) return;
    const count = refreshTargets.length;
    const launchStatus = `Scanning ${count} ${count === 1 ? "stock" : "stocks"} — live progress in bottom-left dock`;
    setRefreshing(true);
    setRefreshError(null);
    setRefreshNotice(launchStatus);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setRefreshNotice(null);
      noticeTimerRef.current = null;
    }, 4000);
    try {
      await api.createBatch({
        tickers: refreshTargets,
        skip_if_recent_hours: 0,
      });
      setRefreshNotice(launchStatus);
      onBatchQueued?.();
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = setTimeout(() => {
        setRefreshNotice(null);
        noticeTimerRef.current = null;
      }, 4000);
    } catch (err) {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      setRefreshNotice(null);
      setRefreshError(
        err instanceof Error ? err.message : "Could not start refresh batch.",
      );
    } finally {
      setRefreshing(false);
    }
  }

  const triageTabs: Array<{
    id: TriageFilter;
    label: string;
    count: number;
    title: string;
  }> = [
    {
      id: "all",
      label: "All",
      count: counts.all,
      title:
        marketScope === "combined"
          ? "Show all covered US & HKEX tickers"
          : `Show all covered ${marketLabel} tickers`,
    },
    {
      id: "action",
      label: TRIAGE_META.action.label,
      count: counts.action,
      title: TRIAGE_META.action.hint,
    },
    {
      id: "watch",
      label: TRIAGE_META.watch.label,
      count: counts.watch,
      title: TRIAGE_META.watch.hint,
    },
    {
      id: "ignore",
      label: TRIAGE_META.ignore.label,
      count: counts.ignore,
      title: TRIAGE_META.ignore.hint,
    },
  ];

  return (
    <section
      aria-label="60-Second Commute Brief"
      data-testid="commute-brief-panel"
      className="min-w-0 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
    >
      {/* Print-Only Institutional Morning Sheet Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="commute-print-masthead"
        aria-label="Commute action sheet print masthead"
        className="al-print-block hidden border-b border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-3 print:block sm:px-5"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · 60-Second Commute Action Sheet
          </div>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
            {printDateStamp ?? "Live Snapshot"}
            {sessions ? ` · ${sessions.hktTime} HKT` : ""}
          </span>
        </div>
        <div className="mt-1.5 flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Scope:
            </strong>{" "}
            {printScopeLabel}
          </span>
          {printFilterLabel ? (
            <>
              <span aria-hidden="true">·</span>
              <span data-testid="commute-print-active-filter">
                <strong className="font-semibold text-[var(--al-on-surface)]">
                  Filter:
                </strong>{" "}
                {printFilterLabel}
              </span>
            </>
          ) : null}
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Triage:
            </strong>{" "}
            {`${counts.action} Action · ${counts.watch} Watch · ${counts.ignore} Ignore`}
          </span>
          {sessions ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                HKEX {sessions.hkexLabel} · US {sessions.usLabel}
              </span>
            </>
          ) : null}
        </div>
        {regimeTape ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-4 text-[var(--al-on-surface-muted)]">
            <span className="font-semibold text-[var(--al-on-surface)]">
              Macro Regime: {regimeTape.regimeLabel}
            </span>
            {regimeTape.note ? <span>— {regimeTape.note}</span> : null}
          </div>
        ) : null}
        {rows.length > 0 ? (
          <div
            data-testid="commute-print-readiness"
            className="mt-1 font-mono text-[11px] leading-4 tabular-nums text-[var(--al-on-surface-muted)]"
          >
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Readiness:
            </strong>{" "}
            {readinessSummary.exportLine.replace(/^Readiness:\s*/, "")}
          </div>
        ) : null}
      </section>

      {/* Header Strip with Live HK / US Session Clocks */}
      <div className="flex flex-col gap-3 border-b border-[var(--al-outline)]/80 px-4 py-4 print:hidden sm:px-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow">HK / US Action Triage</div>
          <h2 className="mt-1 text-lg font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-xl">
            60-Second Commute Brief
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-[var(--al-on-surface-muted)]">
            What needs your attention today — without staying up until 4:00 AM
            HKT.
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-2 lg:items-end">
          <div
            className="flex flex-wrap items-center gap-1.5"
            aria-label="Live HK and US market sessions"
          >
            <span
              data-testid="session-pill-hkex"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-2.5 py-1 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]"
            >
              <span className="font-semibold text-[var(--al-on-surface)]">
                HKEX
              </span>
              <span aria-hidden>·</span>
              <span>{sessions ? sessions.hkexLabel : "Syncing…"}</span>
            </span>

            <span
              data-testid="session-pill-us"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-2.5 py-1 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]"
            >
              <span className="font-semibold text-[var(--al-on-surface)]">
                US Market
              </span>
              <span aria-hidden>·</span>
              <span>{sessions ? sessions.usLabel : "Syncing…"}</span>
            </span>

            {sessions ? (
              <span
                data-testid="session-clock-hkt"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--al-outline)]/75 bg-transparent px-2.5 py-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]"
              >
                <Clock className="size-3 shrink-0" aria-hidden />
                {sessions.hktTime} HKT
              </span>
            ) : null}
          </div>

          <div
            role="group"
            aria-label="Commute brief market scope"
            data-testid="commute-scope-toggle"
            className="inline-flex max-w-full self-start rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-0.5 lg:self-end"
          >
            <button
              type="button"
              data-testid="commute-scope-active"
              aria-pressed={marketScope === "active"}
              onClick={() => setMarketScope("active")}
              className={cn(
                "cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                marketScope === "active"
                  ? "border-[var(--al-gold)]/55 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-2xs"
                  : "border-transparent text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
              )}
            >
              {activeMarket === "hk" ? "HKEX Only" : "US Only"}
            </button>
            <button
              type="button"
              data-testid="commute-scope-combined"
              aria-pressed={marketScope === "combined"}
              onClick={() => setMarketScope("combined")}
              className={cn(
                "cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                marketScope === "combined"
                  ? "border-[var(--al-gold)]/55 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-2xs"
                  : "border-transparent text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
              )}
            >
              US + HKEX
            </button>
          </div>
        </div>
      </div>

      {/* 1-Line Morning Readiness Cockpit Strip (hidden while loading/empty & on print) */}
      {!isLoading && scopedBaseRows.length > 0 ? (
        <div className="al-print-hide border-b border-[var(--al-outline)]/70 bg-[var(--al-surface-elevated)]/25 px-4 py-2.5 print:hidden sm:px-5">
          <div
            data-testid="commute-readiness-strip"
            aria-label="Morning readiness cockpit"
            className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-2 print:hidden"
          >
            <div className="flex shrink-0 items-center gap-1.5 pr-0.5">
              <span className="text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--al-on-surface-muted)]">
                08:15 Readiness
              </span>
              <span
                data-testid="readiness-posture-label"
                className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-2 py-0.5 text-[10px] font-semibold tracking-tight text-[var(--al-on-surface)]"
              >
                {readinessSummary.headlineStatus}
              </span>
            </div>

            <button
              type="button"
              data-testid="readiness-action-pill"
              data-active={effectiveFilter === "action" ? "true" : "false"}
              aria-pressed={effectiveFilter === "action"}
              title={
                effectiveFilter === "action"
                  ? "Showing Action / Review setups — click to show all"
                  : "Filter brief to Action / Review setups"
              }
              onClick={() =>
                setActiveFilter(effectiveFilter === "action" ? "all" : "action")
              }
              className={cn(
                "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold leading-4 tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                effectiveFilter === "action"
                  ? "border-[var(--al-gold)]/65 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-2xs"
                  : readinessSummary.actionCount > 0
                    ? "border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/75 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/50"
                    : "border-[var(--al-outline)] bg-transparent text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
              )}
            >
              <span>{`${readinessSummary.actionCount} Action`}</span>
            </button>

            <button
              type="button"
              data-testid="readiness-gaps-pill"
              data-active={effectiveFilter === "gaps" ? "true" : "false"}
              data-tone={readinessSummary.gapCount > 0 ? "amber" : "muted"}
              aria-pressed={effectiveFilter === "gaps"}
              disabled={
                readinessSummary.gapCount === 0 && effectiveFilter !== "gaps"
              }
              title={
                readinessSummary.gapCount > 0
                  ? effectiveFilter === "gaps"
                    ? "Showing ≥3.0% gap movers — click to show all"
                    : "Filter brief to ≥3.0% overnight gap movers"
                  : "No ≥3.0% single-session gap movers in this scope"
              }
              onClick={() => {
                if (
                  readinessSummary.gapCount === 0 &&
                  effectiveFilter !== "gaps"
                ) {
                  return;
                }
                setActiveFilter(effectiveFilter === "gaps" ? "all" : "gaps");
              }}
              className={cn(
                "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold leading-4 tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                readinessSummary.gapCount > 0 || effectiveFilter === "gaps"
                  ? "cursor-pointer"
                  : "cursor-default",
                effectiveFilter === "gaps"
                  ? "border-[var(--al-gold)]/65 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-2xs"
                  : readinessSummary.gapCount === 0 &&
                      "border-[var(--al-outline)] bg-transparent text-[var(--al-on-surface-muted)]",
              )}
              style={
                effectiveFilter !== "gaps" && readinessSummary.gapCount > 0
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-amber-bold) 42%, var(--al-outline))",
                      backgroundColor: "var(--al-amber-bg)",
                      color: "var(--al-amber-fg)",
                    }
                  : undefined
              }
            >
              <Zap
                className="size-3 shrink-0"
                style={
                  effectiveFilter === "gaps"
                    ? { color: "var(--al-gold)" }
                    : readinessSummary.gapCount > 0
                      ? { color: "var(--al-amber-bold)" }
                      : undefined
                }
                aria-hidden="true"
              />
              <span>
                {`${readinessSummary.gapCount} ${readinessSummary.gapCount === 1 ? "Gap" : "Gaps"}`}
              </span>
            </button>

            <span
              data-testid="readiness-events-pill"
              data-tone={
                readinessSummary.imminentEventCount > 0 ? "amber" : "muted"
              }
              title={imminentEventsTooltip}
              className={cn(
                "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] leading-4 tabular-nums",
                readinessSummary.imminentEventCount > 0
                  ? "font-semibold"
                  : "border-[var(--al-outline)] bg-transparent font-medium text-[var(--al-on-surface-muted)]",
              )}
              style={
                readinessSummary.imminentEventCount > 0
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-amber-bold) 42%, var(--al-outline))",
                      backgroundColor: "var(--al-amber-bg)",
                      color: "var(--al-amber-fg)",
                    }
                  : undefined
              }
            >
              <Calendar className="size-3 shrink-0" aria-hidden="true" />
              <span>
                {`${readinessSummary.imminentEventCount} ${readinessSummary.imminentEventCount === 1 ? "Event" : "Events"} ≤14d`}
              </span>
            </span>

            <span
              data-testid="readiness-alerts-pill"
              data-armed-count={readinessSummary.armedAlertsCount}
              title={
                readinessSummary.armedAlertsCount > 0
                  ? `${readinessSummary.armedAlertsCount} armed price ${readinessSummary.armedAlertsCount === 1 ? "alert" : "alerts"} live in your alert bell`
                  : "No armed price alerts yet"
              }
              className={cn(
                "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] px-2.5 py-0.5 font-mono text-[11px] leading-4 tabular-nums",
                readinessSummary.armedAlertsCount > 0
                  ? "bg-[var(--al-surface-elevated)]/75 font-semibold text-[var(--al-on-surface)]"
                  : "bg-transparent font-medium text-[var(--al-on-surface-muted)]",
              )}
            >
              {readinessSummary.armedAlertsCount > 0 ? (
                <BellRing
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
              ) : (
                <Bell className="size-3 shrink-0" aria-hidden="true" />
              )}
              <span>{`${readinessSummary.armedAlertsCount} Armed`}</span>
            </span>

            <Link
              href="/profile#trade-journal"
              data-testid="readiness-plans-link"
              data-active-plans={readinessSummary.activePlansCount}
              title={
                readinessSummary.activePlansCount > 0
                  ? `Open ${readinessSummary.activePlansCount} active trade ${readinessSummary.activePlansCount === 1 ? "plan" : "plans"} in Trade Journal`
                  : "Open Trade Journal"
              }
              className={cn(
                "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] leading-4 tabular-nums no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                readinessSummary.activePlansCount > 0
                  ? "font-semibold"
                  : "border-[var(--al-outline)] bg-transparent font-medium text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
              )}
              style={
                readinessSummary.activePlansCount > 0
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                      backgroundColor:
                        "color-mix(in srgb, var(--al-gold) 10%, var(--al-surface-card))",
                      color: "var(--al-on-surface)",
                    }
                  : undefined
              }
            >
              <BookOpen
                className="size-3 shrink-0"
                style={
                  readinessSummary.activePlansCount > 0
                    ? { color: "var(--al-gold)" }
                    : undefined
                }
                aria-hidden="true"
              />
              <span>
                {`${readinessSummary.activePlansCount} ${readinessSummary.activePlansCount === 1 ? "Plan" : "Plans"}`}
              </span>
            </Link>

            <span
              data-testid="readiness-reviewed-pill"
              data-complete={isAllReviewed ? "true" : "false"}
              title={
                isAllReviewed
                  ? `All ${readinessSummary.totalScopedCount} scoped tickers reviewed today`
                  : `${readinessSummary.reviewedCount} of ${readinessSummary.totalScopedCount} scoped tickers reviewed today`
              }
              className={cn(
                "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] leading-4 tabular-nums",
                isAllReviewed
                  ? "font-semibold"
                  : "border-[var(--al-outline)] bg-transparent font-medium text-[var(--al-on-surface-muted)]",
              )}
              style={
                isAllReviewed
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-green-bold) 36%, var(--al-outline))",
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : undefined
              }
            >
              {isAllReviewed ? (
                <Check className="size-3 shrink-0" aria-hidden="true" />
              ) : null}
              <span>
                {`${readinessSummary.reviewedCount}/${readinessSummary.totalScopedCount} Reviewed`}
              </span>
            </span>
          </div>
        </div>
      ) : null}

      {/* Conditional 1-Line "Changed Since Your Last Visit" Thesis Drift Banner */}
      {!isLoading && scopedChangedCount > 0 ? (
        <div className="al-print-hide border-b border-[var(--al-outline)]/70 bg-[var(--al-surface-elevated)]/20 px-4 py-2 print:hidden sm:px-5">
          <div
            data-testid="commute-drift-banner"
            aria-label="Thesis changes since your last visit"
            className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 rounded-xl border px-3 py-1.5 print:hidden"
            style={{
              borderColor:
                "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
              backgroundColor:
                "color-mix(in srgb, var(--al-gold) 9%, var(--al-surface-card))",
            }}
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold tracking-tight text-[var(--al-on-surface)]">
                <span
                  aria-hidden="true"
                  className="inline-flex size-4 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--al-gold) 18%, var(--al-surface-card))",
                    color: "var(--al-gold)",
                  }}
                >
                  Δ
                </span>
                <span>{`Changed since last visit (${scopedChangedCount})`}</span>
              </span>

              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                {scopedChangedEntries.slice(0, 6).map(({ ticker, delta }) => (
                  <span
                    key={ticker}
                    data-testid={`commute-drift-chip-${ticker}`}
                    title={`${ticker}: ${delta.summary}`}
                    className="inline-flex max-w-full shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)]/90 px-2 py-0.5 font-mono text-[10px] font-semibold leading-none text-[var(--al-on-surface)]"
                  >
                    {ticker}
                  </span>
                ))}
                {scopedChangedCount > 6 ? (
                  <span className="font-mono text-[10px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
                    {`+${scopedChangedCount - 6} more`}
                  </span>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              data-testid="commute-drift-catchup-btn"
              onClick={handleMarkDriftSeen}
              className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 50%, var(--al-outline))",
                backgroundColor: "var(--al-surface-card)",
                color: "var(--al-on-surface)",
              }}
            >
              <Check
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Mark Seen</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* 3-Bucket Action Triage Bar */}
      <div className="flex min-w-0 max-w-full flex-col gap-2 border-b border-[var(--al-outline)]/70 bg-[var(--al-surface-elevated)]/40 px-4 py-3 print:hidden sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div
          role="group"
          aria-label="Action triage buckets"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
        >
          {triageTabs.map((tab) => {
            const active = effectiveFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                title={tab.title}
                onClick={() => setActiveFilter(tab.id)}
                className={cn(
                  "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  active
                    ? "border-[var(--al-gold)]/60 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-2xs"
                    : "border-[var(--al-outline)] bg-transparent text-[var(--al-on-surface-muted)] hover:border-[var(--al-outline)] hover:bg-[var(--al-surface-elevated)]/60 hover:text-[var(--al-on-surface)]",
                )}
              >
                <span>{tab.label}</span>{" "}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums",
                    active
                      ? "bg-[var(--al-gray-bg)] text-[var(--al-on-surface)]"
                      : "text-[var(--al-on-surface-muted)]",
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
          {gapCount > 0 || effectiveFilter === "gaps" ? (
            <button
              type="button"
              data-testid="commute-filter-gaps"
              data-active={effectiveFilter === "gaps" ? "true" : "false"}
              aria-pressed={effectiveFilter === "gaps"}
              title="Show only stocks with a ≥3.0% single-session move"
              onClick={() =>
                setActiveFilter(effectiveFilter === "gaps" ? "all" : "gaps")
              }
              className={cn(
                "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                effectiveFilter === "gaps"
                  ? "border-[var(--al-gold)]/60 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-2xs"
                  : "border-[var(--al-outline)] bg-transparent text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:bg-[var(--al-surface-elevated)]/60 hover:text-[var(--al-on-surface)]",
              )}
              style={
                effectiveFilter === "gaps"
                  ? undefined
                  : {
                      borderColor:
                        "color-mix(in srgb, var(--al-amber-bold) 42%, var(--al-outline))",
                    }
              }
            >
              <Zap
                className="size-3 shrink-0"
                style={{
                  color:
                    effectiveFilter === "gaps"
                      ? "var(--al-gold)"
                      : "var(--al-amber-bold)",
                }}
                aria-hidden="true"
              />
              <span>Gaps</span>{" "}
              <span
                className={cn(
                  "font-mono text-[11px] tabular-nums",
                  effectiveFilter === "gaps"
                    ? "text-[var(--al-on-surface)]"
                    : "text-[var(--al-on-surface-muted)]",
                )}
              >
                ({gapCount})
              </span>
            </button>
          ) : null}
          {personalMatchCount > 0 ? (
            <button
              type="button"
              data-testid="commute-filter-personal"
              data-active={effectiveFilter === "personal" ? "true" : "false"}
              aria-pressed={effectiveFilter === "personal"}
              title="Show only stocks held in your Personal Portfolio or tagged with a private thesis note"
              onClick={() => {
                playDeskSound("tick");
                setActiveFilter(
                  effectiveFilter === "personal" ? "all" : "personal",
                );
              }}
              className={cn(
                "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 print:hidden",
                effectiveFilter === "personal"
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-2xs dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-slate-300 bg-white text-slate-700 hover:border-[var(--al-gold)]/60 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-200 dark:hover:border-[var(--al-gold)]/60 dark:hover:bg-[#1e293b] dark:hover:text-white",
              )}
            >
              <Briefcase className="size-3 shrink-0" aria-hidden="true" />
              <span>My Book &amp; Notes</span>{" "}
              <span className="font-mono text-[11px] tabular-nums">
                ({personalMatchCount})
              </span>
            </button>
          ) : null}
          {showUnreviewedFilter ? (
            <button
              type="button"
              data-testid="commute-unreviewed-filter-btn"
              data-active={effectiveUnreviewedOnly ? "true" : "false"}
              aria-pressed={effectiveUnreviewedOnly}
              title={
                effectiveUnreviewedOnly
                  ? "Showing unreviewed setups only — click to show reviewed setups too"
                  : `Hide ${reviewedCount} reviewed ${reviewedCount === 1 ? "setup" : "setups"} and focus on ${unreviewedCount} unreviewed`
              }
              onClick={() => {
                playDeskSound("tick");
                setUnreviewedOnly(!effectiveUnreviewedOnly);
              }}
              className={cn(
                "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 print:hidden",
                effectiveUnreviewedOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-2xs dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-slate-300 bg-white text-slate-700 hover:border-[var(--al-gold)]/60 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-200 dark:hover:border-[var(--al-gold)]/60 dark:hover:bg-[#1e293b] dark:hover:text-white",
              )}
            >
              <span>Unreviewed</span>{" "}
              <span className="font-mono text-[11px] tabular-nums">
                ({unreviewedCount})
              </span>
            </button>
          ) : null}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[11px] leading-4 text-[var(--al-on-surface-muted)]">
          <p>
            {effectiveFilter === "all"
              ? `${counts.action} to review · ${counts.watch} watch · ${counts.ignore} safe to ignore`
              : effectiveFilter === "gaps"
                ? GAPS_FILTER_META.hint
                : effectiveFilter === "personal"
                  ? PERSONAL_FILTER_META.hint
                  : TRIAGE_META[effectiveFilter].hint}
          </p>
          {reviewedCount > 0 ? (
            <span
              data-testid="commute-reviewed-summary"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[var(--al-on-surface-muted)]"
            >
              <span>
                {reviewedCount}/{rows.length} reviewed
              </span>
              {effectiveClearReviewed ? (
                <button
                  type="button"
                  onClick={() => {
                    setUnreviewedOnly(false);
                    effectiveClearReviewed();
                  }}
                  className="cursor-pointer font-sans text-[10px] font-semibold text-[var(--al-on-surface-muted)] underline decoration-[var(--al-outline)] underline-offset-2 transition-colors hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                >
                  Reset
                </button>
              ) : null}
            </span>
          ) : null}
        </div>
      </div>

      {/* Ambient HKT Reviewed Triage Progress Hairline */}
      {!isLoading && bucketFilteredRows.length > 0 ? (
        <div
          data-testid="commute-triage-progress"
          data-complete={isVisibleAllReviewed ? "true" : "false"}
          data-reviewed-count={visibleReviewedCount}
          data-total-count={bucketFilteredRows.length}
          aria-label={`Reviewed ${visibleReviewedCount} of ${bucketFilteredRows.length} visible setups`}
          className="al-print-hide border-b border-[var(--al-outline)]/65 bg-[var(--al-surface-elevated)]/25 px-4 py-2 print:hidden sm:px-5"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 text-[11px] leading-4">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-mono font-medium tabular-nums text-[var(--al-on-surface-muted)]">
              {isVisibleAllReviewed ? (
                <Check
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-green-bold)" }}
                  aria-hidden="true"
                />
              ) : null}
              <span
                className={cn(isVisibleAllReviewed && "font-semibold")}
                style={
                  isVisibleAllReviewed
                    ? { color: "var(--al-green-fg)" }
                    : undefined
                }
              >
                {`Reviewed ${visibleReviewedCount} / ${bucketFilteredRows.length} ${bucketFilteredRows.length === 1 ? "setup" : "setups"}`}
              </span>
            </span>
            <div
              data-testid="commute-triage-progress-controls"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
            >
              <span
                data-testid="commute-triage-progress-pct"
                className="shrink-0 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
                style={
                  isVisibleAllReviewed
                    ? { color: "var(--al-green-fg)" }
                    : undefined
                }
              >
                {isVisibleAllReviewed
                  ? "100% · All reviewed"
                  : `${visibleReviewedPct}%`}
              </span>
              {unreviewedTriageTickers.length > 0 ? (
                <button
                  type="button"
                  data-testid="commute-mark-all-reviewed-btn"
                  onClick={handleMarkAllReviewed}
                  title={`Mark ${unreviewedTriageTickers.length} unreviewed ${unreviewedTriageTickers.length === 1 ? "setup" : "setups"} reviewed today`}
                  className="inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811] print:hidden"
                >
                  Mark All Done
                </button>
              ) : null}
              {visibleReviewedCount > 0 ? (
                <button
                  type="button"
                  data-testid="commute-reset-reviewed-btn"
                  aria-label="Reset reviewed setups"
                  onClick={handleResetReviewed}
                  title={`Clear reviewed state for ${visibleReviewedCount} ${visibleReviewedCount === 1 ? "setup" : "setups"} in this view`}
                  className="inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e] print:hidden"
                >
                  Reset
                </button>
              ) : null}
            </div>
          </div>
          <div
            role="progressbar"
            aria-label="Commute brief triage progress"
            aria-valuemin={0}
            aria-valuemax={bucketFilteredRows.length}
            aria-valuenow={visibleReviewedCount}
            className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
          >
            <div
              data-testid="commute-triage-progress-fill"
              data-tone={isVisibleAllReviewed ? "emerald" : "gold"}
              className="h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{
                width: `${visibleReviewedPct}%`,
                background: isVisibleAllReviewed
                  ? "var(--al-green-bold)"
                  : "linear-gradient(90deg, var(--al-gold), var(--al-gold-light))",
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Compact Overnight Cross-Market Regime Tape (omitted when unavailable/empty) */}
      {regimeTape ? (
        <div
          data-testid="commute-regime-tape"
          aria-label="Overnight cross-market macro regime"
          className="al-print-block flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-[var(--al-outline)]/65 bg-[var(--al-surface-elevated)]/20 px-4 py-2 sm:px-5"
        >
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--al-on-surface-muted)]">
            <Activity className="size-3 shrink-0" aria-hidden="true" />
            <span>Overnight Macro</span>
          </span>

          <Pill
            variant={regimeTape.variant}
            data-testid="commute-regime-badge"
            data-regime={regimeTape.regimeKey}
            title={regimeTape.note ?? undefined}
            className="shrink-0 normal-case px-2 py-0.5 text-[11px] font-semibold tracking-normal"
          >
            {regimeTape.regimeLabel}
          </Pill>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            {regimeTape.chips.map((chip) => (
              <span
                key={chip.symbol}
                data-testid={`commute-regime-chip-${chip.symbol}`}
                data-regime-tone={chip.tone}
                title={chip.title}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--al-outline)]/85 bg-[var(--al-surface-elevated)]/80 px-2 py-0.5 font-mono text-[11px] leading-4 tabular-nums"
              >
                <span className="font-medium text-[var(--al-on-surface-muted)]">
                  {chip.label}
                </span>{" "}
                <span
                  className={cn(
                    "font-semibold",
                    chip.tone === "muted" && "text-[var(--al-on-surface-muted)]",
                  )}
                  style={
                    chip.tone === "green"
                      ? { color: "var(--al-green-fg)" }
                      : chip.tone === "red"
                        ? { color: "var(--al-red-fg)" }
                        : chip.tone === "amber"
                          ? { color: "var(--al-amber-fg)" }
                          : undefined
                  }
                >
                  {chip.valueText}
                </span>
              </span>
            ))}
          </div>

          <Link
            href="/sectors"
            data-testid="commute-regime-sectors-link"
            title="Open Sector Rotation Leaderboard"
            className="al-print-hide ml-auto inline-flex shrink-0 items-center whitespace-nowrap rounded text-[11px] font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 print:hidden"
            style={{ color: "var(--al-gold)" }}
          >
            Sectors →
          </Link>
        </div>
      ) : null}

      {/* Compact Upcoming Event Radar (Earnings & Dividends, omitted when 0 events) */}
      {upcomingCatalysts.length > 0 ? (
        <div
          data-testid="commute-catalyst-radar"
          aria-label="Upcoming earnings and dividend catalysts"
          className="al-print-block flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-[var(--al-outline)]/65 bg-[var(--al-surface-elevated)]/25 px-4 py-2 sm:px-5"
        >
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--al-on-surface-muted)]">
            <Calendar className="size-3 shrink-0" aria-hidden="true" />
            <span>Upcoming Catalysts</span>
          </span>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            {upcomingCatalysts.map((chip) => (
              <Link
                key={chip.ticker}
                href={chip.href}
                data-testid={`commute-catalyst-chip-${chip.ticker}`}
                data-catalyst-kind={chip.kind}
                data-catalyst-tone={chip.tone}
                title={chip.title}
                className={cn(
                  "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  chip.tone === "neutral" &&
                    "border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/80 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
                )}
                style={
                  chip.tone === "imminent"
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-amber-bold) 42%, var(--al-outline))",
                        backgroundColor: "var(--al-amber-bg)",
                        color: "var(--al-amber-fg)",
                      }
                    : chip.tone === "dividend_soon"
                      ? {
                          borderColor:
                            "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                          backgroundColor:
                            "color-mix(in srgb, var(--al-gold) 10%, var(--al-surface-elevated))",
                          color: "var(--al-on-surface)",
                        }
                      : undefined
                }
              >
                <span className="font-mono font-bold">{chip.ticker}</span>{" "}
                <span>{chip.detailText}</span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {/* Live Ticker Search & 4-Lens Setup Sort Strip (omitted while loading or <=1 row) */}
      {!isLoading && rows.length > 1 ? (
        <div
          data-testid="commute-search-and-sort"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-col gap-2 border-b border-[var(--al-outline)]/60 bg-[var(--al-surface-card)] px-4 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5"
        >
          <div
            data-testid="commute-search-wrapper"
            className="relative flex w-full min-w-0 max-w-full items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 transition-colors focus-within:border-[var(--al-gold)] focus-within:ring-2 focus-within:ring-[var(--al-gold)]/30 sm:min-w-[200px] sm:flex-1 sm:max-w-[260px]"
          >
            <Search
              className="pointer-events-none size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="commute-search-input"
              aria-label="Filter commute setups"
              placeholder="Filter ticker or name…"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="min-w-0 w-full flex-1 bg-transparent text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery.length > 0 ? (
              <button
                type="button"
                data-testid="commute-search-clear"
                aria-label="Clear commute search"
                title="Clear search"
                onClick={() => {
                  playDeskSound("tick");
                  setSearchQuery("");
                }}
                className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-gray-bg)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              >
                <X className="size-3 shrink-0" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div
            data-testid="commute-sort-bar"
            role="group"
            aria-label="Sort commute setups"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1"
          >
            {COMMUTE_SORT_OPTIONS.map((option) => {
              const active = effectiveSortMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  data-testid={`commute-sort-${option.id}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  title={option.title}
                  onClick={() => {
                    if (effectiveSortMode === option.id) return;
                    playDeskSound("tick");
                    setSortMode(option.id);
                  }}
                  className={cn(
                    "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Scannable Commute Table (Single-DOM Responsive Tear-Sheet) */}
      <div className="min-w-0 px-4 py-3 sm:px-5">
        {isLoading ? (
          <div className="space-y-2 py-1" aria-busy="true">
            {Array.from({ length: 3 }, (_, idx) => (
              <div
                key={idx}
                className="h-11 animate-pulse rounded-xl bg-[var(--al-bar-track)]"
              />
            ))}
          </div>
        ) : visibleRows.length > 0 ? (
          <div className="min-w-0">
            {/* Desktop institutional tear-sheet column header */}
            <div
              aria-hidden="true"
              className="hidden border-b border-[var(--al-outline)]/80 pb-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--al-on-surface-muted)] md:grid md:grid-cols-[minmax(120px,1.1fr)_88px_84px_56px_minmax(0,1.65fr)_252px] md:items-center md:gap-3 lg:grid-cols-[minmax(126px,1.15fr)_92px_90px_62px_minmax(0,1.8fr)_284px]"
            >
              <span>Stock</span>
              <span>Signal</span>
              <span>Desk Split</span>
              <span>Evidence</span>
              <span>1-Line Bottom Line</span>
              <span className="text-right">Action</span>
            </div>

            <ul
              key={`${marketScope}:${effectiveFilter}`}
              role="list"
              aria-label="Commute brief tickers"
              className="mt-1 space-y-2.5 md:mt-0 md:space-y-0 md:divide-y md:divide-[var(--al-outline)]/65"
            >
              {visibleRows.map((row, idx) => {
                const splitText = `${row.bullish}B · ${row.neutral}H · ${row.bearish}S`;
                const isReviewed = normalizedReviewed.has(row.ticker);
                const matchedPinnedSymbol =
                  pinnedByCanonicalKey.get(
                    canonicalPinnedTickerKey(row.ticker),
                  ) ?? null;
                const isPinned = matchedPinnedSymbol !== null;
                const rowHolding = lookupRowHolding(
                  row.ticker,
                  holdingsByTicker,
                );
                const rowNote = lookupRowNote(row.ticker, notesByTicker);
                const liveQuote = scopedQuotesMap.get(row.ticker);
                const move1dView = buildCommuteMove1dView(
                  liveQuote?.change1dPct,
                );
                const rowDrift = driftMap.get(row.ticker) ?? null;
                const rowLevels =
                  row.bucket === "action"
                    ? buildCommuteRowLevelsView(row)
                    : null;
                const extractedSpot = isPositiveFinite(liveQuote?.price)
                  ? liveQuote.price
                  : resolveRowPriceLevels(
                      row.cards,
                      row.ticker,
                      row.consensusSignal,
                    ).spotPrice;
                const rowSpotPrice = isPositiveFinite(extractedSpot)
                  ? extractedSpot
                  : null;
                const rowDeskSummary = formatCommuteDeskSummary(row);
                const staggerIdx = Math.min(idx, 8);
                return (
                  <li
                    key={row.ticker}
                    data-testid={`commute-row-${row.ticker}`}
                    style={
                      { "--stagger-idx": staggerIdx } as CSSProperties
                    }
                    className="al-print-block al-stagger-in grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/65 p-3 transition-colors md:grid-cols-[minmax(120px,1.1fr)_88px_84px_56px_minmax(0,1.65fr)_252px] md:items-center md:gap-3 md:rounded-none md:border-0 md:bg-transparent md:px-0 md:py-2.5 md:hover:bg-[var(--al-hover)] lg:grid-cols-[minmax(126px,1.15fr)_92px_90px_62px_minmax(0,1.8fr)_284px]"
                  >
                    {/* Stock */}
                    <div className="min-w-0">
                      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                        <TickerHoverPeek
                          ticker={row.ticker}
                          displayName={row.displayName}
                          market={row.market}
                          signal={row.consensusSignal}
                          conviction={row.avgConviction ?? null}
                          evidenceScore={row.avgEvidencePct}
                          spotPrice={rowSpotPrice}
                          changePct={liveQuote?.change1dPct ?? null}
                          thesis={row.bottomLine}
                          deskSummary={rowDeskSummary}
                          className="min-w-0"
                        >
                          <Link
                            href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
                            data-testid={`commute-ticker-link-${row.ticker}`}
                            className="truncate rounded font-mono text-xs font-extrabold tracking-tight text-[var(--al-on-surface)] transition-colors hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                          >
                            {row.ticker}
                          </Link>
                        </TickerHoverPeek>
                        <span
                          data-testid={`commute-row-market-${row.ticker}`}
                          title={row.market === "hk" ? "HKEX" : "US"}
                          className="shrink-0 rounded border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]"
                        >
                          {row.market === "hk" ? "HK" : "US"}
                        </span>
                        {row.inWatchlist ? (
                          <Star
                            className="size-3 shrink-0 fill-current text-[var(--al-gold)]"
                            aria-label="In watchlist"
                          />
                        ) : null}
                        {isReviewed ? (
                          <span
                            data-testid="commute-reviewed-check"
                            title="Reviewed today"
                            aria-label={`${row.ticker} reviewed today`}
                            className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] text-[10px] font-bold leading-none text-[var(--al-on-surface-muted)]"
                          >
                            ✓
                          </span>
                        ) : null}
                        {move1dView ? (
                          <span
                            data-testid={`commute-move-1d-${row.ticker}`}
                            data-move-tone={move1dView.tone}
                            data-move-gap={move1dView.isGap ? "true" : "false"}
                            title={move1dView.title}
                            className={cn(
                              "inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums",
                              move1dView.isGap ? "font-semibold" : "font-medium",
                              move1dView.isGap &&
                                move1dView.tone === "green" &&
                                "border-[var(--al-green-bold)]/45",
                              move1dView.isGap &&
                                move1dView.tone === "red" &&
                                "border-[var(--al-red-bold)]/45",
                              !move1dView.isGap &&
                                move1dView.tone === "green" &&
                                "border-[var(--al-outline)]/80 bg-[var(--al-green-bg)]/55",
                              !move1dView.isGap &&
                                move1dView.tone === "red" &&
                                "border-[var(--al-outline)]/80 bg-[var(--al-red-bg)]/55",
                              move1dView.tone === "muted" &&
                                "border-[var(--al-outline)]/80 bg-[var(--al-gray-bg)]/80 text-[var(--al-on-surface-muted)]",
                            )}
                            style={
                              move1dView.isGap
                                ? move1dView.tone === "green"
                                  ? {
                                      backgroundColor: "var(--al-green-bg)",
                                      color: "var(--al-green-fg)",
                                    }
                                  : {
                                      backgroundColor: "var(--al-red-bg)",
                                      color: "var(--al-red-fg)",
                                    }
                                : move1dView.tone === "green"
                                  ? { color: "var(--al-green-fg)" }
                                  : move1dView.tone === "red"
                                    ? { color: "var(--al-red-fg)" }
                                    : undefined
                            }
                          >
                            {move1dView.label}
                          </span>
                        ) : null}
                      </div>
                      {row.displayName ? (
                        <div className="mt-0.5 truncate text-[11px] text-[var(--al-on-surface-muted)]">
                          {row.displayName}
                        </div>
                      ) : null}
                      {rowHolding || rowNote ? (
                        <div className="mt-1 flex min-w-0 max-w-full flex-wrap items-center gap-1">
                          {rowHolding ? (
                            <span
                              data-testid={`commute-in-book-${row.ticker}`}
                              title={`${row.ticker} held in Personal Portfolio (${rowHolding.shares.toLocaleString("en-US")} sh @ avg ${rowHolding.currency === "HKD" ? "HK$" : "$"}${rowHolding.avgCost.toFixed(2)})`}
                              className="inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/35 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-emerald-800 dark:border-emerald-400/35 dark:bg-[#0f2922] dark:text-emerald-200"
                            >
                              <Briefcase
                                className="size-2.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{`In Book · ${rowHolding.shares.toLocaleString("en-US")} sh`}</span>
                            </span>
                          ) : null}
                          {rowNote ? (
                            <span
                              data-testid={`commute-note-badge-${row.ticker}`}
                              title={rowNote.note}
                              aria-label={`Private note for ${row.ticker}: ${rowNote.note}`}
                              className="inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            >
                              <StickyNote
                                className="size-2.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>Note</span>
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {/* Signal */}
                    <div className="justify-self-end md:justify-self-start">
                      <Pill
                        variant={SIGNAL_VARIANT[row.consensusSignal]}
                        className="uppercase tracking-wider"
                      >
                        {row.consensusSignal}
                      </Pill>
                    </div>

                    {/* Desk Split */}
                    <div
                      title={`${row.bullish} bullish, ${row.neutral} neutral, ${row.bearish} bearish`}
                      className="font-mono text-xs tabular-nums text-[var(--al-on-surface-muted)] md:text-[var(--al-on-surface)]"
                    >
                      <span className="mr-1 font-sans text-[10px] uppercase tracking-wider text-[var(--al-on-surface-muted)] md:hidden">
                        Split
                      </span>
                      {splitText}
                    </div>

                    {/* Evidence */}
                    <div className="justify-self-end font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] md:justify-self-start">
                      {row.avgEvidencePct != null
                        ? `${row.avgEvidencePct}%`
                        : "—"}
                      <span className="ml-1 font-sans text-[10px] font-normal text-[var(--al-on-surface-muted)] md:hidden">
                        evid.
                      </span>
                    </div>

                    {/* 1-Line Bottom Line */}
                    <div className="col-span-2 min-w-0 md:col-span-1">
                      <p
                        title={row.bottomLine}
                        className="truncate text-xs leading-5 text-[var(--al-on-surface-muted)]"
                      >
                        {row.bottomLine}
                      </p>
                      {rowDrift ? (
                        <div className="al-print-hide mt-1 flex min-w-0 max-w-full items-center print:hidden">
                          <span
                            data-testid={`commute-drift-badge-${row.ticker}`}
                            title={`Changed since last visit: ${rowDrift.summary}`}
                            className="inline-block max-w-full truncate rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold leading-4 tabular-nums"
                            style={{
                              borderColor:
                                "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                              backgroundColor:
                                "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
                              color: "var(--al-on-surface)",
                            }}
                          >
                            {`Δ ${rowDrift.summary}`}
                          </span>
                        </div>
                      ) : null}
                      {rowLevels ? (
                        <div
                          data-testid={`commute-row-levels-${row.ticker}`}
                          aria-label={`${row.ticker} key price levels`}
                          className="mt-1 flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] leading-4 tabular-nums text-[var(--al-on-surface-muted)]"
                        >
                          <span className="whitespace-nowrap">
                            Spot{" "}
                            <span className="font-medium text-[var(--al-on-surface)]">
                              {rowLevels.spotLabel}
                            </span>
                          </span>
                          {rowLevels.stopLabel ? (
                            <>
                              <span aria-hidden="true">{" · "}</span>
                              <span className="whitespace-nowrap">
                                Stop{" "}
                                <span className="font-medium text-[var(--al-on-surface)]">
                                  {rowLevels.stopLabel}
                                </span>
                              </span>
                            </>
                          ) : null}
                          {rowLevels.targetLabel ? (
                            <>
                              <span aria-hidden="true">{" · "}</span>
                              <span className="whitespace-nowrap">
                                Target{" "}
                                <span className="font-medium text-[var(--al-on-surface)]">
                                  {rowLevels.targetLabel}
                                </span>
                              </span>
                            </>
                          ) : null}
                          {rowLevels.rrLabel ? (
                            <>
                              <span aria-hidden="true">{" · "}</span>
                              <span className="whitespace-nowrap">
                                R:R{" "}
                                <span
                                  className={cn(
                                    "font-semibold",
                                    !rowLevels.rrFavorable &&
                                      "text-[var(--al-on-surface)]",
                                  )}
                                  style={
                                    rowLevels.rrFavorable
                                      ? { color: "var(--al-green-fg)" }
                                      : undefined
                                  }
                                >
                                  {rowLevels.rrLabel}
                                </span>
                              </span>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {/* Action */}
                    <div className="al-print-hide col-span-2 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/60 pt-2 print:hidden md:col-span-1 md:justify-end md:gap-1.5 md:border-t-0 md:pt-0 lg:flex-nowrap">
                      <button
                        type="button"
                        data-testid={`commute-row-pin-${row.ticker}`}
                        aria-pressed={isPinned}
                        data-pinned={isPinned ? "true" : "false"}
                        aria-label={
                          isPinned
                            ? `Unpin ${row.ticker}`
                            : `Pin ${row.ticker}`
                        }
                        title={
                          isPinned
                            ? `Unpin ${row.ticker} from Pinned Ideas`
                            : `Pin ${row.ticker} to Pinned Ideas`
                        }
                        onClick={(event) => {
                          event.stopPropagation();
                          togglePinnedTicker(
                            matchedPinnedSymbol ?? row.ticker,
                          );
                          playDeskSound("tick");
                        }}
                        className={cn(
                          "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 print:hidden",
                          isPinned
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-slate-300 bg-white text-slate-700 hover:border-[var(--al-gold)]/60 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-200 dark:hover:border-[var(--al-gold)]/60 dark:hover:bg-[#1e293b] dark:hover:text-white",
                        )}
                      >
                        <Star
                          className={cn(
                            "size-3.5 shrink-0",
                            isPinned && "fill-current",
                          )}
                          aria-hidden="true"
                        />
                        <span>{isPinned ? "Pinned" : "Pin"}</span>
                      </button>
                      {onQuickBrief ? (
                        <button
                          type="button"
                          onClick={() =>
                            onQuickBrief(row.ticker, visibleTickerQueue)
                          }
                          aria-label={`30s Read for ${row.ticker} from commute brief`}
                          title={`Open 30-second instant brief for ${row.ticker}`}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)]/40 bg-[var(--al-gold-container)]/35 px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                        >
                          <Zap
                            className="size-3 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden
                          />
                          <span>30s Read</span>
                        </button>
                      ) : null}
                      <TickerHoverPeek
                        ticker={row.ticker}
                        displayName={row.displayName}
                        market={row.market}
                        signal={row.consensusSignal}
                        conviction={row.avgConviction ?? null}
                        evidenceScore={row.avgEvidencePct}
                        spotPrice={rowSpotPrice}
                        changePct={liveQuote?.change1dPct ?? null}
                        thesis={row.bottomLine}
                        deskSummary={rowDeskSummary}
                      >
                        <Link
                          href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
                          aria-label={`Open ${row.ticker} from commute brief`}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded text-xs font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                          style={{ color: "var(--al-gold)" }}
                        >
                          <span>Open →</span>
                        </Link>
                      </TickerHoverPeek>
                      <Link
                        href={`/tickers?ticker=${encodeURIComponent(row.ticker)}&compare=${encodeURIComponent(row.comparePeer)}`}
                        aria-label={`Compare ${row.ticker} with ${row.comparePeer} from commute brief`}
                        title={`Compare ${row.ticker} vs ${row.comparePeer}`}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-background/60 px-2 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                      >
                        <Scale className="size-3 shrink-0" aria-hidden />
                        <span>Compare</span>
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : trimmedSearchQuery.length > 0 ? (
          <div
            data-testid="commute-empty-search"
            className="flex min-w-0 max-w-full flex-col items-center gap-2.5 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-5 text-center text-xs leading-5 text-[var(--al-on-surface-muted)]"
          >
            <p className="max-w-full break-words">
              {`No commute setups match "${trimmedSearchQuery}".`}
            </p>
            <button
              type="button"
              data-testid="commute-search-reset-btn"
              onClick={() => {
                playDeskSound("tick");
                setSearchQuery("");
              }}
              className="inline-flex max-w-full cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
            >
              Reset search
            </button>
          </div>
        ) : (
          <div
            data-testid="commute-empty-state"
            className="flex min-w-0 max-w-full flex-col items-center gap-2.5 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/40 px-4 py-5 text-center text-xs leading-5 text-[var(--al-on-surface-muted)]"
          >
            <p>
              {effectiveUnreviewedOnly
                ? "All setups in this bucket have been reviewed today."
                : effectiveFilter === "all"
                  ? marketScope === "active" && allRows.length > 0
                    ? `No covered ${marketLabel} signals yet — switch to US + HKEX or refresh your watchlist.`
                    : "No covered signals yet — pick any stock above or refresh your watchlist to build today's 60-second brief."
                  : effectiveFilter === "gaps"
                    ? marketScope === "active"
                      ? `No ≥3.0% gap movers in ${marketLabel} right now.`
                      : GAPS_FILTER_META.emptyCopy
                    : effectiveFilter === "personal"
                      ? PERSONAL_FILTER_META.emptyCopy
                      : TRIAGE_META[effectiveFilter].emptyCopy}
            </p>
            {effectiveUnreviewedOnly ? (
              <button
                type="button"
                data-testid="commute-unreviewed-show-all-btn"
                onClick={() => {
                  playDeskSound("tick");
                  setUnreviewedOnly(false);
                }}
                className="al-chip-btn max-w-full cursor-pointer whitespace-nowrap px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              >
                Show Reviewed Too
              </button>
            ) : effectiveFilter === "gaps" ? (
              <button
                type="button"
                data-testid="commute-gaps-show-all-btn"
                onClick={() => setActiveFilter("all")}
                className="al-chip-btn max-w-full cursor-pointer whitespace-nowrap px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              >
                Show All
              </button>
            ) : null}
          </div>
        )}
      </div>

      {/* Office-Worker "Zero-Sleep" Actions Bar */}
      <div className="al-print-hide border-t border-[var(--al-outline)]/80 bg-[var(--al-surface-elevated)]/45 px-4 py-3 print:hidden sm:px-5">
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {onQuickBrief && !isLoading && blitzPlan ? (
              <button
                type="button"
                data-testid="commute-start-blitz-btn"
                data-blitz-mode={
                  blitzPlan.unreviewedCount > 0 ? "start" : "complete"
                }
                data-blitz-scope={marketScope}
                data-blitz-bucket={blitzPlan.bucket}
                onClick={() =>
                  onQuickBrief(blitzPlan.startTicker, blitzPlan.queue)
                }
                title={
                  blitzPlan.unreviewedCount > 0
                    ? `Blitz queue: ${blitzPlan.queue.join(", ")} (${marketScope === "active" ? `${marketLabel} Only` : "US + HKEX"} · ${blitzPlan.bucketLabel} · ${blitzPlan.unreviewedCount} of ${blitzPlan.totalCount} left — press R to mark reviewed & advance)`
                    : `Blitz queue: ${blitzPlan.queue.join(", ")} (${marketScope === "active" ? `${marketLabel} Only` : "US + HKEX"} · ${blitzPlan.bucketLabel} — all ${blitzPlan.totalCount} reviewed today, click to replay)`
                }
                className={cn(
                  "inline-flex max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  blitzPlan.unreviewedCount > 0
                    ? "al-gold-gradient"
                    : "al-chip-btn",
                )}
                style={
                  blitzPlan.unreviewedCount === 0
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-green-bold) 36%, var(--al-gold) 28%)",
                        backgroundColor:
                          "color-mix(in srgb, var(--al-green-bg) 78%, var(--al-surface-card))",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {blitzPlan.unreviewedCount > 0 ? (
                  <>
                    <Zap className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{`Start 60s Blitz (${blitzPlan.unreviewedCount} left)`}</span>
                    {marketScope === "active" ? (
                      <>
                        {" "}
                        <span
                          data-testid="commute-blitz-scope-badge"
                          className="rounded-full bg-black/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase leading-none tracking-wider"
                        >
                          {marketLabel}
                        </span>
                      </>
                    ) : null}
                  </>
                ) : (
                  <>
                    <span>
                      {`✓ Blitz Complete (${blitzPlan.totalCount}/${blitzPlan.totalCount}) · Replay`}
                    </span>
                    {marketScope === "active" ? (
                      <>
                        {" "}
                        <span
                          data-testid="commute-blitz-scope-badge"
                          className="rounded-full border border-current/25 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase leading-none tracking-wider"
                        >
                          {marketLabel}
                        </span>
                      </>
                    ) : null}
                  </>
                )}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              disabled={visibleRows.length === 0}
              className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/55 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              {copied ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden />
                  <span>Copied brief</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden />
                  <span>Copy 60s Brief</span>
                </>
              )}
            </button>

            {!isLoading && rows.length > 0 ? (
              <button
                type="button"
                data-testid="commute-share-card-btn"
                onClick={() => void handleShareBriefCard()}
                title="Download 1200×630 Daily Market Brief PNG card"
                className="al-chip-btn al-print-hide max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 print:hidden"
                style={
                  shareCardSaved
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-green-bold) 45%, var(--al-outline))",
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {shareCardSaved ? (
                  <span>✓ Saved PNG</span>
                ) : (
                  <>
                    <ImageDown
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span>Share Brief</span>
                  </>
                )}
              </button>
            ) : null}

            <button
              type="button"
              data-testid="commute-download-packet-btn"
              onClick={handleDownloadMorningPacket}
              disabled={rows.length === 0}
              title="Download offline Morning Desk Packet (.md)"
              className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs text-[var(--al-on-surface)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={
                packetSaved
                  ? {
                      borderColor: "var(--al-gold)",
                      backgroundColor:
                        "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
                      color: "var(--al-gold)",
                    }
                  : undefined
              }
            >
              {packetSaved ? (
                <span>
                  <span aria-hidden="true">✓</span> Packet saved
                </span>
              ) : (
                <>
                  <Download className="size-3.5 shrink-0" aria-hidden />
                  <span>Morning Packet (.md)</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="commute-print-sheet-btn"
              onClick={handlePrintSheet}
              title="Print or save 60-Second Commute Action Sheet as PDF"
              className="al-chip-btn al-print-hide max-w-full whitespace-nowrap px-3 py-1.5 text-xs text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 print:hidden"
            >
              <Printer className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Print Sheet</span>
            </button>

            {eligibleAlertTargets.length > 0 ? (
              <button
                type="button"
                data-testid="commute-arm-active-alerts-btn"
                aria-pressed={allEligibleArmed}
                data-armed={allEligibleArmed ? "true" : "false"}
                onClick={handleArmActionAlerts}
                title={
                  allEligibleArmed
                    ? `Entry, Stop & Target alerts armed for ${armedEligibleCount} Action / Review ${armedEligibleCount === 1 ? "ticker" : "tickers"}`
                    : `Arm Entry, Stop & Target alerts for ${eligibleAlertTargets.length} Action / Review ${eligibleAlertTargets.length === 1 ? "ticker" : "tickers"}`
                }
                className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                style={
                  allEligibleArmed
                    ? {
                        borderColor: "var(--al-gold)",
                        backgroundColor:
                          "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
                        color: "var(--al-gold)",
                      }
                    : undefined
                }
              >
                {allEligibleArmed ? (
                  <>
                    <BellRing className="size-3.5 shrink-0" aria-hidden />
                    <span>{`Action Alerts Armed (${armedEligibleCount})`}</span>
                  </>
                ) : (
                  <>
                    <Bell className="size-3.5 shrink-0" aria-hidden />
                    <span>{`Arm Action Alerts (${eligibleAlertTargets.length})`}</span>
                  </>
                )}
              </button>
            ) : null}

            {activeJournalCount > 0 ? (
              <Link
                href="/profile#trade-journal"
                data-testid="commute-active-journal-link"
                title={`View ${activeJournalCount} active trade ${activeJournalCount === 1 ? "plan" : "plans"} in your Trade Journal`}
                className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                style={{
                  borderColor:
                    "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                  backgroundColor:
                    "color-mix(in srgb, var(--al-gold) 10%, var(--al-surface-card))",
                  color: "var(--al-on-surface)",
                }}
              >
                <BookOpen
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>{`Active Plans (${activeJournalCount}) →`}</span>
              </Link>
            ) : null}

            <button
              type="button"
              aria-expanded={routineOpen}
              aria-controls="commute-routine-panel"
              onClick={() => setRoutineOpen((prev) => !prev)}
              className={cn(
                "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                routineOpen
                  ? "border-[var(--al-gold)]/60 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]"
                  : "border-[var(--al-outline)] bg-transparent text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
              )}
            >
              <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden />
              <span>Auto-Brief Routine</span>{" "}
              <span className="font-mono text-[10px] tabular-nums text-[var(--al-on-surface-muted)]">
                {enabledWindowCount}/3
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5 shrink-0 transition-transform duration-150",
                  routineOpen && "rotate-180",
                )}
                aria-hidden
              />
            </button>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {alertConfirmNotice ? (
              <span
                role="status"
                data-testid="commute-arm-alerts-status"
                className="inline-flex max-w-full items-center gap-1.5 text-[11px] font-medium text-[var(--al-on-surface-muted)]"
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: "var(--al-gold)" }}
                />
                <span>{alertConfirmNotice}</span>
              </span>
            ) : null}
            {refreshNotice ? (
              <span
                role="status"
                data-testid="commute-refresh-status"
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--al-on-surface-muted)]"
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: "var(--al-gold)" }}
                />
                <span>{refreshNotice}</span>
              </span>
            ) : null}
            {refreshError ? (
              <span
                role="alert"
                className="text-[11px] font-medium text-[var(--al-on-surface-muted)]"
              >
                {refreshError}
              </span>
            ) : null}

            <button
              type="button"
              onClick={() => void handleRefreshWatchlist()}
              disabled={refreshing || refreshTargets.length === 0}
              title={`Run 4-desk refresh on ${refreshTargets.join(", ")}`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/55 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              <RefreshCw
                className={cn(
                  "size-3.5 shrink-0",
                  refreshing && "animate-spin",
                )}
                aria-hidden
              />
              <span>
                {refreshing ? "Refreshing…" : "Refresh Watchlist Now"}
              </span>
            </button>
          </div>
        </div>

        {/* Inline Expandable Auto-Brief Routine Drawer (Collapsed by Default) */}
        {routineOpen ? (
          <div
            id="commute-routine-panel"
            data-testid="commute-routine-panel"
            className="mt-3 min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-white p-3 dark:bg-[#161e2e]"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[var(--al-on-surface)]">
                Preferred HKT Check-In Windows
              </div>
              <div className="min-w-0 break-words font-mono text-[11px] text-[var(--al-on-surface-muted)]">
                Next refresh scope ({marketLabel}): {refreshTargets.join(", ")}
              </div>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
              {COMMUTE_ROUTINE_PRESETS.map((preset) => {
                const checked = routine[preset.key];
                return (
                  <label
                    key={preset.key}
                    className={cn(
                      "flex min-w-0 cursor-pointer items-start justify-between gap-2.5 rounded-xl border p-2.5 transition-colors",
                      checked
                        ? "border-[var(--al-gold)]/55 bg-slate-50 dark:bg-[#1e293b]"
                        : "border-[var(--al-outline)] bg-white hover:border-[var(--al-gold)]/35 dark:bg-[#111827]",
                    )}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-semibold text-[var(--al-on-surface)]">
                        {preset.label}
                      </div>
                      <p className="text-[11px] leading-4 text-[var(--al-on-surface-muted)]">
                        {preset.description}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleRoutinePreset(preset.key)}
                      aria-label={preset.label}
                      className="mt-0.5 size-4 shrink-0 cursor-pointer accent-[var(--al-gold)]"
                    />
                  </label>
                );
              })}
            </div>

            {/* 1-Click RFC-5545 Calendar (.ics) Export Row */}
            <div className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/75 pt-2.5 print:hidden">
              <p className="min-w-0 text-[11px] leading-4 text-[var(--al-on-surface-muted)]">
                {enabledWindowCount > 0 && calendarCatalystEvents.length > 0
                  ? `Bundles ${enabledWindowCount} HKT weekday ${enabledWindowCount === 1 ? "window" : "windows"} (5m alert) + ${calendarCatalystEvents.length} upcoming ${calendarCatalystEvents.length === 1 ? "catalyst" : "catalysts"} ≤30d (1d alert).`
                  : enabledWindowCount > 0
                    ? `Exports ${enabledWindowCount} HKT weekday ${enabledWindowCount === 1 ? "window" : "windows"} with 5m reminders for Apple, Google & Outlook Calendar.`
                    : calendarCatalystEvents.length > 0
                      ? `Exports ${calendarCatalystEvents.length} upcoming ${calendarCatalystEvents.length === 1 ? "catalyst" : "catalysts"} ≤30d with 1d Event Guard reminders.`
                      : "Enable at least one HKT check-in window above (or have an upcoming catalyst ≤30d) to export .ics."}
              </p>
              <button
                type="button"
                data-testid="commute-routine-ics-btn"
                data-saved={icsSaved ? "true" : "false"}
                onClick={handleDownloadCommuteCalendar}
                disabled={!canExportCalendar}
                title={
                  canExportCalendar
                    ? `Download RFC-5545 Calendar (.ics) with ${enabledWindowCount} HKT routine ${enabledWindowCount === 1 ? "window" : "windows"} and ${calendarCatalystEvents.length} upcoming ${calendarCatalystEvents.length === 1 ? "catalyst" : "catalysts"} (≤30d)`
                    : "Enable at least one HKT check-in window or have an upcoming catalyst ≤30d to export"
                }
                className="al-chip-btn max-w-full shrink-0 whitespace-nowrap px-3 py-1.5 text-xs text-[var(--al-on-surface)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                style={
                  icsSaved
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-green-bold) 45%, var(--al-outline))",
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {icsSaved ? (
                  <span>✓ Saved .ics</span>
                ) : (
                  <>
                    <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Add to Calendar (.ics)</span>
                    {calendarEventCount > 0 ? (
                      <span className="rounded-full bg-[var(--al-gray-bg)] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-[var(--al-on-surface-muted)]">
                        {calendarEventCount}
                      </span>
                    ) : null}
                  </>
                )}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
