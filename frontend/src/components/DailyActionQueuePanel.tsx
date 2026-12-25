"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowRight,
  BellRing,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Flame,
  MessageSquareText,
  Moon,
  NotebookPen,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Star,
  Zap,
} from "lucide-react";

import { Pill, type PillVariant } from "@/components/primitives";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import * as api from "@/lib/api";
import {
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { sanitizeThesisPreview } from "@/lib/citations";
import { playDeskSound } from "@/lib/desk-audio";
import {
  computeDisciplineStreak,
  recordDailyDisciplineProgress,
  useDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  upsertSingleLevelAlert,
  useLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { marketForTicker, type MarketId } from "@/lib/market-context";
import {
  normalizePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  DEFAULT_USD_HKD_FX,
  evaluatePortfolioPrescriptions,
  loadSampleHkUsPortfolio,
  normalizePortfolioTicker,
  usePortfolioState,
  type HoldingPrescriptionRow,
} from "@/lib/portfolio-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  TICKER_NOTE_MAX_LENGTH,
  normalizeNoteTicker,
  saveTickerNote,
  useTickerNotes,
} from "@/lib/ticker-notes-store";
import {
  useTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";
import type { Signal, SignalCard } from "@/types/api";

export const DAILY_ACTION_QUEUE_STORAGE_KEY =
  "marketpulse-daily-action-queue-v1";
export const DAILY_ACTION_QUEUE_EVENT = "mp-daily-queue-change";

const MAX_PERSISTED_DAYS = 14;
const EMPTY_STORE_JSON = "{}";
const LIVE_MARKET_CACHE_TTL_MS = 2 * 60 * 1000;

interface DailyQueueMarketCache {
  quotes: Record<string, number>;
  fxRate: number | null;
  fetchedAt: number;
}

let liveMarketCache: DailyQueueMarketCache | null = null;
let liveMarketInFlight: Promise<DailyQueueMarketCache | null> | null = null;

function getFreshCachedMarketSnapshot(): DailyQueueMarketCache | null {
  if (!liveMarketCache) return null;
  if (Date.now() - liveMarketCache.fetchedAt >= LIVE_MARKET_CACHE_TTL_MS) {
    liveMarketCache = null;
    return null;
  }
  return liveMarketCache;
}

function safeApiPromise<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    const pending = call();
    if (!pending || typeof (pending as PromiseLike<T>).then !== "function") {
      return Promise.resolve(null);
    }
    return Promise.resolve(pending).catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}

function hydrateDailyQueueMarketSnapshot(): Promise<DailyQueueMarketCache | null> {
  const fresh = getFreshCachedMarketSnapshot();
  if (fresh) return Promise.resolve(fresh);
  if (liveMarketInFlight) return liveMarketInFlight;

  const canFetchQuotes = typeof api.fetchMarketQuotes === "function";
  const canFetchFx = typeof api.fetchMarketFx === "function";
  if (!canFetchQuotes && !canFetchFx) {
    return Promise.resolve(null);
  }

  const request = Promise.all([
    canFetchQuotes
      ? safeApiPromise(() => api.fetchMarketQuotes("us"))
      : Promise.resolve(null),
    canFetchQuotes
      ? safeApiPromise(() => api.fetchMarketQuotes("hk"))
      : Promise.resolve(null),
    canFetchFx
      ? safeApiPromise(() => api.fetchMarketFx())
      : Promise.resolve(null),
  ])
    .then(([usQuotesRes, hkQuotesRes, fxRes]) => {
      const quotes: Record<string, number> = {};
      for (const res of [usQuotesRes, hkQuotesRes]) {
        if (!res || !Array.isArray(res.rows)) continue;
        for (const row of res.rows) {
          if (
            row &&
            typeof row.ticker === "string" &&
            typeof row.price === "number" &&
            Number.isFinite(row.price) &&
            row.price > 0
          ) {
            quotes[normalizePortfolioTicker(row.ticker)] = row.price;
          }
        }
      }

      const fxRate =
        fxRes &&
        typeof fxRes.rate === "number" &&
        Number.isFinite(fxRes.rate) &&
        fxRes.rate > 0
          ? fxRes.rate
          : null;

      if (usQuotesRes === null && hkQuotesRes === null && fxRes === null) {
        return null;
      }

      const snapshot: DailyQueueMarketCache = {
        quotes,
        fxRate,
        fetchedAt: Date.now(),
      };
      liveMarketCache = snapshot;
      return snapshot;
    })
    .finally(() => {
      liveMarketInFlight = null;
    });

  liveMarketInFlight = request;
  return request;
}

/**
 * Resets the in-memory 2-minute live quote/FX cache used by Step 1.
 */
export function resetDailyActionQueueMarketCache(): void {
  liveMarketCache = null;
  liveMarketInFlight = null;
}

export type HktSessionWindowId =
  | "post_us_close"
  | "hkex_lunch"
  | "pre_us_open"
  | "weekend_review";

export type HktSessionWindowOverride = "auto" | HktSessionWindowId;

export interface HktSessionWindow {
  id: HktSessionWindowId;
  label: string;
  subtitle: string;
}

export interface DailyActionQueueDayState {
  step1Done: boolean;
  step2Done: boolean;
  step3Done: boolean;
  checkedBrokerIds: string[];
}

export interface BrokerOrderChecklistItem {
  id: string;
  source: "journal" | "alert";
  ticker: string;
  action: "LIMIT BUY" | "LIMIT SELL" | "ALERT";
  currencyPrefix: "$" | "HK$";
  shares: number | null;
  lots: number | null;
  lotSize: number | null;
  entryPrice: number | null;
  stopPrice: number | null;
  targetPrice: number | null;
  timeInForce: "GTC" | "DAY";
  note?: string;
}

export interface TopSetupCandidate {
  ticker: string;
  displayName: string | null;
  market: MarketId;
  consensusSignal: Signal;
  bullish: number;
  neutral: number;
  bearish: number;
  deskCount: number;
  avgEvidencePct: number | null;
  avgConviction: number | null;
  thesisPreview: string;
  isActionable: boolean;
  hasCards: boolean;
}

export interface DailyActionQueuePanelProps {
  /** Live Stage-1 signal cards across US & HKEX. */
  cards: SignalCard[];
  /** Optional active market toggle ("us" | "hk") used for tie-breaking fallback. */
  activeMarket?: MarketId;
  /** Optional callback to launch the 30-second instant brief drawer for a ticker. */
  onQuickBrief?: (ticker: string) => void;
  /** Optional fixed clock for deterministic rendering and tests. */
  now?: Date;
}

const DEFAULT_DAY_STATE: DailyActionQueueDayState = Object.freeze({
  step1Done: false,
  step2Done: false,
  step3Done: false,
  checkedBrokerIds: [],
});

const FLAGSHIP_ORDER = new Map<string, number>([
  ["0700.HK", 0],
  ["NVDA", 1],
  ["MSFT", 2],
]);

const TICKER_DISPLAY_NAMES: Readonly<Record<string, string>> = {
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
  ASML: "ASML",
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
  "0388.HK": "HKEX 港交所",
  "0941.HK": "China Mobile 中移動",
  "9999.HK": "NetEase 網易",
  "2318.HK": "Ping An 中國平安",
  "1211.HK": "BYD 比亞迪",
  "0981.HK": "SMIC 中芯國際",
  "9888.HK": "Baidu 百度",
};

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

// ── Pure HKT Session Window & Date Key Helpers ───────────────────────────────

function toSafeDate(now?: Date): Date {
  return now instanceof Date && Number.isFinite(now.getTime())
    ? now
    : new Date();
}

/**
 * Returns the YYYY-MM-DD calendar date key in Asia/Hong_Kong (UTC+8).
 */
export function getHktDateKey(now?: Date): string {
  const safeDate = toSafeDate(now);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(safeDate);

  const map = new Map(parts.map((part) => [part.type, part.value]));
  const year = map.get("year") ?? "1970";
  const month = map.get("month") ?? "01";
  const day = map.get("day") ?? "01";
  return `${year}-${month}-${day}`;
}

const CANONICAL_HKT_SESSION_WINDOWS: Readonly<
  Record<HktSessionWindowId, Readonly<HktSessionWindow>>
> = Object.freeze({
  post_us_close: Object.freeze({
    id: "post_us_close",
    label: "08:15 HKT · Post-US Close Queue",
    subtitle:
      "Morning commute check · protect holdings and triage overnight moves before HKEX open.",
  }),
  hkex_lunch: Object.freeze({
    id: "hkex_lunch",
    label: "12:15 HKT · HKEX Midday Queue",
    subtitle:
      "Midday break check · verify HKEX stops, act or pass on #1 setup, and stage orders.",
  }),
  pre_us_open: Object.freeze({
    id: "pre_us_open",
    label: "21:00 HKT · Pre-US Open & Sleep-Well Queue",
    subtitle:
      "Pre-sleep routine · check stops and stage Futu/IBKR GTC limit orders before US open.",
  }),
  weekend_review: Object.freeze({
    id: "weekend_review",
    label: "Weekend Review",
    subtitle:
      "Markets closed · audit stops, review top idea, and stage Monday GTC orders.",
  }),
});

const HKT_SESSION_SWITCHER_OPTIONS: readonly {
  id: HktSessionWindowOverride;
  shortLabel: string;
  ariaLabel: string;
}[] = [
  {
    id: "auto",
    shortLabel: "Auto",
    ariaLabel: "Use live HKT session window",
  },
  {
    id: "post_us_close",
    shortLabel: "08:15 HK",
    ariaLabel: "Preview 08:15 HKT Post-US Close session window",
  },
  {
    id: "hkex_lunch",
    shortLabel: "12:15 Lunch",
    ariaLabel: "Preview 12:15 HKT HKEX Midday session window",
  },
  {
    id: "pre_us_open",
    shortLabel: "21:00 US",
    ariaLabel: "Preview 21:00 HKT Pre-US Open session window",
  },
  {
    id: "weekend_review",
    shortLabel: "Weekend",
    ariaLabel: "Preview Weekend Review session window",
  },
];

/**
 * Returns the canonical Hong Kong / US commuter session window definition
 * for a given `HktSessionWindowId`.
 */
export function getHktSessionWindowById(
  id: HktSessionWindowId,
): HktSessionWindow {
  const canonical =
    CANONICAL_HKT_SESSION_WINDOWS[id] ??
    CANONICAL_HKT_SESSION_WINDOWS.post_us_close;
  return { ...canonical };
}

/**
 * Resolves the active Hong Kong / US commuter session window cleanly in Asia/Hong_Kong (UTC+8):
 * - Sat/Sun HKT: "Weekend Review"
 * - 00:00–11:29 HKT: "08:15 HKT · Post-US Close Queue"
 * - 11:30–16:29 HKT: "12:15 HKT · HKEX Midday Queue"
 * - 16:30–23:59 HKT: "21:00 HKT · Pre-US Open & Sleep-Well Queue"
 */
export function getActiveHktSessionWindow(now?: Date): HktSessionWindow {
  const safeDate = toSafeDate(now);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Hong_Kong",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(safeDate);

  const map = new Map(parts.map((part) => [part.type, part.value]));
  const weekday = map.get("weekday") ?? "Mon";
  const rawHour = Number(map.get("hour") ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.get("minute") ?? "0");

  if (weekday === "Sat" || weekday === "Sun") {
    return getHktSessionWindowById("weekend_review");
  }

  const totalMinutes = hour * 60 + minute;

  if (totalMinutes < 11 * 60 + 30) {
    return getHktSessionWindowById("post_us_close");
  }

  if (totalMinutes < 16 * 60 + 30) {
    return getHktSessionWindowById("hkex_lunch");
  }

  return getHktSessionWindowById("pre_us_open");
}

// ── SSR-Safe Minute Clock via useSyncExternalStore ───────────────────────────

const clockListeners = new Set<() => void>();
let clockInterval: ReturnType<typeof setInterval> | null = null;
let clockSnapshotMs = 0;

function subscribeMinuteClock(onStoreChange: () => void): () => void {
  clockSnapshotMs = Date.now();
  clockListeners.add(onStoreChange);
  if (!clockInterval && typeof window !== "undefined") {
    clockInterval = setInterval(() => {
      clockSnapshotMs = Date.now();
      for (const listener of clockListeners) listener();
    }, 60_000);
  }
  return () => {
    clockListeners.delete(onStoreChange);
    if (clockListeners.size === 0 && clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  };
}

function getMinuteClockSnapshot(): number {
  if (clockSnapshotMs === 0) clockSnapshotMs = Date.now();
  return clockSnapshotMs;
}

function getServerMinuteClockSnapshot(): null {
  return null;
}

// ── SSR-Safe Per-HKT-Day Persistence Store ───────────────────────────────────

function sanitizeDayState(value: unknown): DailyActionQueueDayState {
  if (!value || typeof value !== "object") {
    return {
      step1Done: false,
      step2Done: false,
      step3Done: false,
      checkedBrokerIds: [],
    };
  }
  const rec = value as Record<string, unknown>;
  const checkedBrokerIds: string[] = [];
  if (Array.isArray(rec.checkedBrokerIds)) {
    const seen = new Set<string>();
    for (const item of rec.checkedBrokerIds) {
      if (typeof item === "string") {
        const trimmed = item.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          checkedBrokerIds.push(trimmed);
        }
      }
    }
  }
  return {
    step1Done: rec.step1Done === true,
    step2Done: rec.step2Done === true,
    step3Done: rec.step3Done === true,
    checkedBrokerIds,
  };
}

function parseQueueStoreMap(
  raw: string,
): Record<string, DailyActionQueueDayState> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, DailyActionQueueDayState> = {};
    for (const [key, val] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
        out[key] = sanitizeDayState(val);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function getQueueStoreRawSnapshot(): string {
  if (typeof window === "undefined") return EMPTY_STORE_JSON;
  try {
    return (
      window.localStorage.getItem(DAILY_ACTION_QUEUE_STORAGE_KEY) ??
      EMPTY_STORE_JSON
    );
  } catch {
    return EMPTY_STORE_JSON;
  }
}

function getServerQueueStoreRawSnapshot(): string {
  return EMPTY_STORE_JSON;
}

function subscribeQueueStore(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === DAILY_ACTION_QUEUE_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(DAILY_ACTION_QUEUE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(DAILY_ACTION_QUEUE_EVENT, handleCustom);
  };
}

function writeQueueStoreMap(
  nextMap: Record<string, DailyActionQueueDayState>,
): void {
  if (typeof window === "undefined") return;
  try {
    const sortedKeys = Object.keys(nextMap).sort().slice(-MAX_PERSISTED_DAYS);
    const pruned: Record<string, DailyActionQueueDayState> = {};
    for (const key of sortedKeys) {
      const entry = nextMap[key];
      if (
        entry.step1Done ||
        entry.step2Done ||
        entry.step3Done ||
        entry.checkedBrokerIds.length > 0
      ) {
        pruned[key] = entry;
      }
    }

    if (Object.keys(pruned).length === 0) {
      window.localStorage.removeItem(DAILY_ACTION_QUEUE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        DAILY_ACTION_QUEUE_STORAGE_KEY,
        JSON.stringify(pruned),
      );
    }
    window.dispatchEvent(new Event(DAILY_ACTION_QUEUE_EVENT));
  } catch {
    /* ignore storage quota / private browsing failures */
  }
}

export function readDailyActionQueueState(
  dateKey: string = getHktDateKey(),
): DailyActionQueueDayState {
  const map = parseQueueStoreMap(getQueueStoreRawSnapshot());
  return map[dateKey] ?? {
    step1Done: false,
    step2Done: false,
    step3Done: false,
    checkedBrokerIds: [],
  };
}

export function updateDailyActionQueueState(
  dateKey: string,
  updater: (prev: DailyActionQueueDayState) => DailyActionQueueDayState,
): DailyActionQueueDayState {
  const currentMap = parseQueueStoreMap(getQueueStoreRawSnapshot());
  const prev = currentMap[dateKey] ?? {
    step1Done: false,
    step2Done: false,
    step3Done: false,
    checkedBrokerIds: [],
  };
  const next = sanitizeDayState(updater(prev));
  const nextMap = { ...currentMap, [dateKey]: next };
  writeQueueStoreMap(nextMap);
  return next;
}

/**
 * Clears daily action queue checklist state from localStorage.
 * Pass `dateKey` to clear only one HKT date, or omit to clear all stored days.
 */
export function clearDailyActionQueueState(dateKey?: string): void {
  if (typeof window === "undefined") return;
  if (!dateKey) {
    resetDailyActionQueueMarketCache();
    try {
      window.localStorage.removeItem(DAILY_ACTION_QUEUE_STORAGE_KEY);
      window.dispatchEvent(new Event(DAILY_ACTION_QUEUE_EVENT));
    } catch {
      /* ignore private browsing failures */
    }
    return;
  }

  const currentMap = parseQueueStoreMap(getQueueStoreRawSnapshot());
  if (!(dateKey in currentMap)) return;
  const nextMap = { ...currentMap };
  delete nextMap[dateKey];
  writeQueueStoreMap(nextMap);
}

/**
 * SSR-safe reactive hook subscribing to the per-HKT-date daily action queue state.
 */
export function useDailyActionQueueState(
  dateKey: string,
): DailyActionQueueDayState {
  const raw = useSyncExternalStore(
    subscribeQueueStore,
    getQueueStoreRawSnapshot,
    getServerQueueStoreRawSnapshot,
  );

  return useMemo(() => {
    if (!dateKey) return DEFAULT_DAY_STATE;
    const map = parseQueueStoreMap(raw);
    return map[dateKey] ?? DEFAULT_DAY_STATE;
  }, [raw, dateKey]);
}

// ── Top Setup Selector (Step 2) ──────────────────────────────────────────────

function normalizeSignal(raw: string | null | undefined): Signal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function confidenceToPct(value: number | null | undefined): number | null {
  if (value == null || Number.isNaN(value)) return null;
  const normalized =
    value <= 1 ? value * 100 : value <= 10 ? value * 10 : value;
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

function rankTopSetupCandidates(
  cards: readonly SignalCard[],
  activeMarket?: MarketId,
): TopSetupCandidate[] {
  const grouped = new Map<string, SignalCard[]>();
  for (const card of cards ?? []) {
    const sym = card.ticker?.trim().toUpperCase();
    if (!sym) continue;
    const bucket = grouped.get(sym);
    if (bucket) bucket.push(card);
    else grouped.set(sym, [card]);
  }

  if (grouped.size === 0) {
    const fallbackTicker = activeMarket === "hk" ? "0700.HK" : "NVDA";
    return [
      {
        ticker: fallbackTicker,
        displayName: TICKER_DISPLAY_NAMES[fallbackTicker] ?? null,
        market: marketForTicker(fallbackTicker),
        consensusSignal: "NEUTRAL",
        bullish: 0,
        neutral: 0,
        bearish: 0,
        deskCount: 0,
        avgEvidencePct: null,
        avgConviction: null,
        thesisPreview:
          "No fresh specialist read loaded yet — inspect a flagship setup or pass today.",
        isActionable: false,
        hasCards: false,
      },
    ];
  }

  const candidates: TopSetupCandidate[] = [];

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
    let evidSum = 0;
    let evidCount = 0;
    let convSum = 0;
    let convCount = 0;

    for (const card of deskCards) {
      const sig = normalizeSignal(card.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;

      const pct = confidenceToPct(card.confidence);
      if (pct != null) {
        evidSum += pct;
        evidCount += 1;
      }

      if (
        card.conviction_stated !== false &&
        typeof card.conviction === "number" &&
        Number.isFinite(card.conviction)
      ) {
        convSum += card.conviction;
        convCount += 1;
      }
    }

    const consensusSignal = resolveConsensusSignal(bullish, neutral, bearish);
    const avgEvidencePct =
      evidCount > 0 ? Math.round(evidSum / evidCount) : null;
    const avgConviction =
      convCount > 0 ? Math.round((convSum / convCount) * 100) / 100 : null;

    const alignedCount =
      consensusSignal === "BULLISH"
        ? bullish
        : consensusSignal === "BEARISH"
          ? bearish
          : 0;
    const isActionable =
      consensusSignal !== "NEUTRAL" &&
      alignedCount >= 2 &&
      (avgEvidencePct ?? 0) >= 75;

    const matching = deskCards.filter(
      (c) => normalizeSignal(c.signal) === consensusSignal,
    );
    const leadPool = [...(matching.length > 0 ? matching : deskCards)].sort(
      compareLeadPriority,
    );
    const leadCard = leadPool[0] ?? sorted[0];

    const thesisPreview =
      sanitizeThesisPreview(
        leadCard.one_line,
        ...leadPool.map((c) => c.one_line),
        ...deskCards.map((c) => c.one_line),
        leadCard.key_catalyst,
        ...leadPool.map((c) => c.key_catalyst),
        ...deskCards.map((c) => c.key_catalyst),
      ) || "4-analyst consensus read ready.";

    candidates.push({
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
      thesisPreview,
      isActionable,
      hasCards: true,
    });
  }

  candidates.sort((a, b) => {
    if (a.isActionable !== b.isActionable) return a.isActionable ? -1 : 1;

    const dirA = a.consensusSignal !== "NEUTRAL" ? 1 : 0;
    const dirB = b.consensusSignal !== "NEUTRAL" ? 1 : 0;
    if (dirA !== dirB) return dirB - dirA;

    const convDiff = (b.avgConviction ?? -1) - (a.avgConviction ?? -1);
    if (convDiff !== 0) return convDiff;

    const evidDiff = (b.avgEvidencePct ?? -1) - (a.avgEvidencePct ?? -1);
    if (evidDiff !== 0) return evidDiff;

    const alignedA =
      a.consensusSignal === "BULLISH"
        ? a.bullish
        : a.consensusSignal === "BEARISH"
          ? a.bearish
          : 0;
    const alignedB =
      b.consensusSignal === "BULLISH"
        ? b.bullish
        : b.consensusSignal === "BEARISH"
          ? b.bearish
          : 0;
    if (alignedA !== alignedB) return alignedB - alignedA;

    const flagA = FLAGSHIP_ORDER.get(a.ticker) ?? 99;
    const flagB = FLAGSHIP_ORDER.get(b.ticker) ?? 99;
    if (flagA !== flagB) return flagA - flagB;

    if (activeMarket) {
      const mA = a.market === activeMarket ? 0 : 1;
      const mB = b.market === activeMarket ? 0 : 1;
      if (mA !== mB) return mA - mB;
    }

    return a.ticker.localeCompare(b.ticker);
  });

  return candidates;
}

export function selectTopActionableSetup(
  cards: readonly SignalCard[],
  activeMarket?: MarketId,
): TopSetupCandidate {
  return rankTopSetupCandidates(cards, activeMarket)[0];
}

// ── Step 2 Setup-to-Note Helper (Cycle 129C) ─────────────────────────────────

export const DAILY_SETUP_NOTE_FEEDBACK_MS = 2000;

/**
 * Formats a concise single-line private ticker note from the active Step 2
 * Daily Action Queue setup, strictly capped at `TICKER_NOTE_MAX_LENGTH` (200)
 * characters with clean `…` truncation.
 */
export function buildDailyQueueSetupNoteSummary(
  setup: TopSetupCandidate,
  windowLabel?: string,
): string {
  const ticker =
    normalizeNoteTicker(setup.ticker) || setup.ticker.trim().toUpperCase();
  if (!ticker) return "";

  const cleanWindow = (windowLabel ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const header = cleanWindow
    ? `[Daily Queue · ${ticker} · ${cleanWindow}]`
    : `[Daily Queue · ${ticker}]`;

  const totalDesks = Math.max(
    0,
    Math.floor(
      setup.deskCount > 0
        ? setup.deskCount
        : setup.bullish + setup.neutral + setup.bearish,
    ),
  );
  const rawAligned =
    setup.consensusSignal === "BULLISH"
      ? setup.bullish
      : setup.consensusSignal === "BEARISH"
        ? setup.bearish
        : setup.neutral;
  const alignedDesks = Math.max(
    0,
    Math.min(totalDesks, Math.floor(rawAligned)),
  );
  const deskPart =
    totalDesks > 0
      ? `(${alignedDesks}/${totalDesks} ${totalDesks === 1 ? "desk" : "desks"})`
      : "";

  const evidPart =
    setup.avgEvidencePct != null && Number.isFinite(setup.avgEvidencePct)
      ? `${Math.max(0, Math.min(100, Math.round(setup.avgEvidencePct)))}% evid`
      : "";

  const evidAndDesks =
    evidPart && deskPart
      ? `${evidPart} ${deskPart}`
      : evidPart || deskPart;

  const cleanThesis = sanitizeThesisPreview(setup.thesisPreview ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const segments: string[] = [setup.consensusSignal];
  if (evidAndDesks) segments.push(evidAndDesks);
  if (cleanThesis) segments.push(cleanThesis);

  const singleLine = `${header} ${segments.join(" · ")}`
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (singleLine.length <= TICKER_NOTE_MAX_LENGTH) {
    return singleLine;
  }
  return `${singleLine.slice(0, TICKER_NOTE_MAX_LENGTH - 1).trimEnd()}…`;
}

// ── Step 2 Compare & Ask Chat Helpers (Cycle 182B) ───────────────────────────

export interface Step2ComparePair {
  primary: string;
  peer: string;
  href: string;
  label: string;
}

const STEP2_ASK_THESIS_MAX_LENGTH = 120;

/**
 * Resolves the active Step 2 primary setup against the next distinct setup
 * in circular order for 1-click Decision Desk side-by-side comparison.
 * Returns `null` when fewer than 2 distinct tickers exist.
 */
export function resolveStep2ComparePair(
  setups: readonly { ticker: string }[],
  activeIndex: number,
): Step2ComparePair | null {
  if (!Array.isArray(setups) || setups.length < 2) return null;

  const len = setups.length;
  const rawIdx = Number.isFinite(activeIndex) ? Math.trunc(activeIndex) : 0;
  const safeIdx = ((rawIdx % len) + len) % len;

  const normalized = setups.map((item) => {
    const raw = typeof item?.ticker === "string" ? item.ticker : "";
    return normalizeNoteTicker(raw) || raw.trim().toUpperCase();
  });

  let primaryIdx = -1;
  let primary = "";
  for (let offset = 0; offset < len; offset += 1) {
    const idx = (safeIdx + offset) % len;
    const candidate = normalized[idx];
    if (candidate) {
      primaryIdx = idx;
      primary = candidate;
      break;
    }
  }
  if (!primary || primaryIdx < 0) return null;

  let peer = "";
  for (let offset = 1; offset < len; offset += 1) {
    const idx = (primaryIdx + offset) % len;
    const candidate = normalized[idx];
    if (candidate && candidate !== primary) {
      peer = candidate;
      break;
    }
  }
  if (!peer) return null;

  return {
    primary,
    peer,
    href: `/tickers?ticker=${encodeURIComponent(primary)}&compare=${encodeURIComponent(peer)}`,
    label: `vs ${peer}`,
  };
}

/**
 * Builds a crisp institutional interrogation prompt for Evidence Chat
 * from the active Step 2 setup, stripping citation tags and newlines cleanly.
 */
export function buildStep2AskChatPrompt(setup: {
  ticker: string;
  consensusSignal: string;
  thesisPreview?: string | null;
}): string {
  const rawTicker = typeof setup.ticker === "string" ? setup.ticker : "";
  const ticker =
    normalizeNoteTicker(rawTicker) || rawTicker.trim().toUpperCase();
  if (!ticker) return "";

  const rawSignal = (setup.consensusSignal ?? "").trim().toUpperCase();
  const signal = rawSignal || "NEUTRAL";

  const basePrompt = `Challenge the ${signal} setup on ${ticker}: what is the cleanest entry trigger, primary invalidation risk, and position-sizing caveat today?`;

  const cleanThesis = sanitizeThesisPreview(setup.thesisPreview ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleanThesis) {
    return basePrompt;
  }

  const boundedThesis =
    cleanThesis.length <= STEP2_ASK_THESIS_MAX_LENGTH
      ? cleanThesis
      : `${cleanThesis.slice(0, STEP2_ASK_THESIS_MAX_LENGTH - 1).trimEnd()}…`;

  return `${basePrompt} Context: ${boundedThesis}`;
}

// ── Broker Order Checklist Builder & Copy Formatter (Step 3) ─────────────────

function formatPrice(value: number, prefix: "$" | "HK$"): string {
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildBrokerChecklistItems(
  journalEntries: readonly TradeJournalEntry[],
  levelAlerts: readonly LevelAlertRule[],
): BrokerOrderChecklistItem[] {
  const plannedEntries = journalEntries.filter(
    (entry) => entry.status === "planned",
  );

  if (plannedEntries.length > 0) {
    return plannedEntries.map((entry) => {
      const ticker = entry.ticker.trim().toUpperCase();
      const currencyPrefix: "$" | "HK$" =
        entry.currencyPrefix === "HK$" || ticker.endsWith(".HK") ? "HK$" : "$";
      const lotSize = entry.lotSize ?? getHkexBoardLotSize(ticker);
      const shares = entry.shares > 0 ? Math.round(entry.shares) : null;
      let lots: number | null =
        entry.lots != null && entry.lots > 0 ? Math.round(entry.lots) : null;
      if (lots == null && lotSize != null && shares != null && shares >= lotSize) {
        lots = Math.floor(shares / lotSize);
      }

      return {
        id: entry.id,
        source: "journal",
        ticker,
        action: entry.direction === "SHORT" ? "LIMIT SELL" : "LIMIT BUY",
        currencyPrefix,
        shares,
        lots,
        lotSize,
        entryPrice: entry.entryPrice > 0 ? entry.entryPrice : null,
        stopPrice: entry.stopPrice > 0 ? entry.stopPrice : null,
        targetPrice:
          entry.targetPrice != null && entry.targetPrice > 0
            ? entry.targetPrice
            : null,
        timeInForce: "GTC",
        note: entry.note || undefined,
      };
    });
  }

  // Fallback to armed price-level alerts grouped by ticker when no planned journal trades exist.
  const groupedAlerts = new Map<string, LevelAlertRule[]>();
  for (const alert of levelAlerts) {
    const ticker = alert.ticker.trim().toUpperCase();
    if (!ticker) continue;
    const list = groupedAlerts.get(ticker);
    if (list) list.push(alert);
    else groupedAlerts.set(ticker, [alert]);
  }

  const alertItems: BrokerOrderChecklistItem[] = [];
  for (const [ticker, rules] of groupedAlerts.entries()) {
    const entryRule = rules.find((r) => r.kind === "entry");
    const stopRule = rules.find((r) => r.kind === "stop");
    const targetRule = rules.find((r) => r.kind === "target");
    const first = rules[0];
    const currencyPrefix: "$" | "HK$" =
      first?.currencyPrefix === "HK$" || ticker.endsWith(".HK") ? "HK$" : "$";
    const lotSize = getHkexBoardLotSize(ticker);

    alertItems.push({
      id: `alert-${ticker}`,
      source: "alert",
      ticker,
      action: entryRule ? "LIMIT BUY" : "ALERT",
      currencyPrefix,
      shares: null,
      lots: null,
      lotSize,
      entryPrice: entryRule ? entryRule.price : null,
      stopPrice: stopRule ? stopRule.price : null,
      targetPrice: targetRule ? targetRule.price : null,
      timeInForce: "GTC",
    });
  }

  return alertItems;
}

export function formatBrokerChecklistLine(
  item: BrokerOrderChecklistItem,
): string {
  const parts: string[] = [`${item.action} ${item.ticker}`];

  let sizeText = "";
  if (item.shares != null && item.shares > 0) {
    const sharesStr = `${item.shares.toLocaleString("en-US")} sh`;
    if (item.lots != null && item.lots > 0) {
      sizeText = `${sharesStr} (${item.lots} ${item.lots === 1 ? "lot" : "lots"})`;
    } else if (item.lotSize != null && item.shares >= item.lotSize) {
      const derivedLots = Math.floor(item.shares / item.lotSize);
      sizeText = `${sharesStr} (${derivedLots} ${derivedLots === 1 ? "lot" : "lots"})`;
    } else {
      sizeText = sharesStr;
    }
  } else if (item.lotSize != null) {
    sizeText = `${item.lotSize} sh/lot`;
  }

  const entryStr =
    item.entryPrice != null && item.entryPrice > 0
      ? `@ ${formatPrice(item.entryPrice, item.currencyPrefix)}`
      : "";

  if (sizeText && entryStr) {
    parts.push(`${sizeText} ${entryStr}`);
  } else if (sizeText) {
    parts.push(sizeText);
  } else if (entryStr) {
    parts[0] = `${parts[0]} ${entryStr}`;
  }

  if (item.stopPrice != null && item.stopPrice > 0) {
    parts.push(`Stop ${formatPrice(item.stopPrice, item.currencyPrefix)}`);
  }

  if (item.targetPrice != null && item.targetPrice > 0) {
    parts.push(`Target ${formatPrice(item.targetPrice, item.currencyPrefix)}`);
  }

  parts.push(item.timeInForce);
  return parts.join(" · ");
}

/**
 * Generates a crisp, broker-ready Markdown / copy-paste order checklist
 * for Futu MooMoo / Interactive Brokers (IBKR).
 */
export function buildFutuIbkrOrderChecklistText(
  items: readonly BrokerOrderChecklistItem[],
  sessionLabel: string,
  now?: Date,
  checkedIds?: ReadonlySet<string> | readonly string[],
  brokerLabel?: string,
): string {
  const dateKey = getHktDateKey(now);
  const checkedSet =
    checkedIds instanceof Set
      ? checkedIds
      : new Set<string>(checkedIds ?? []);
  const customBroker =
    brokerLabel && brokerLabel.trim() && brokerLabel !== "Futu / IBKR"
      ? brokerLabel.trim()
      : null;
  const headingBroker = customBroker ?? "Futu MooMoo / IBKR";
  const footerBroker = customBroker ?? "Futu/IBKR";

  const lines: string[] = [
    `# MarketPulse Pre-Sleep Order Sheet (${headingBroker})`,
    `Session: ${sessionLabel} · ${dateKey} HKT`,
    "Broker Mode: Limit + Attached Stop-Loss · Time-in-Force: GTC",
    "",
  ];

  if (items.length === 0) {
    lines.push(
      "- [x] No new limit orders staged — stay cash-ready and keep existing stops active.",
    );
  } else {
    for (const item of items) {
      const mark = checkedSet.has(item.id) ? "x" : " ";
      lines.push(`- [${mark}] ${formatBrokerChecklistLine(item)}`);
    }
  }

  lines.push("");
  lines.push(
    `> Verify HKEX board-lot multiples and tick sizes in ${footerBroker} before submitting. Not financial advice.`,
  );

  return lines.join("\n");
}

// ── Daily Ritual Brief Markdown Builder (Cycle 103C / 129C) ──────────────────

export const DAILY_BRIEF_COPY_FEEDBACK_MS = 2000;
const MONEY_MASK = "••••";
const BRIEF_HIDDEN_MONEY = "[Hidden]";

function fmtWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

function fmtSignedWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const rounded = Math.round(value);
  if (rounded === 0) return `${prefix}0`;
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${prefix}${Math.abs(rounded).toLocaleString("en-US")}`;
}

function fmtSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

export interface DailyActionQueueBriefInput {
  /** Calendar date key in YYYY-MM-DD (HKT) format. Defaults to getHktDateKey(). */
  isoDate?: string;
  /** Optional active HKT session window label. */
  sessionLabel?: string;
  /** Active market toggle ("us" | "hk"). Defaults to "us". */
  activeMarket?: MarketId;
  /** Current Sleep-Well discipline streak in days. */
  streakDays: number;
  /** Completed ritual steps out of 3 (0..3). */
  completedSteps: number;
  /** Step 1 — total tracked portfolio holdings. */
  holdingsCount: number;
  /** Step 1 — holdings currently covered by an armed stop alert. */
  protectedCount: number;
  /** Step 1 — optional count of holdings flagged STOP_AT_RISK. */
  stopRiskCount?: number;
  /** Step 1 — optional count of holdings flagged TRIM_PROTECT. */
  trimCount?: number;
  /** Step 1 — optional tickers needing urgent stop/trim review. */
  urgentTickers?: readonly string[];
  /** Step 1 — optional tickers currently missing an armed stop alert. */
  missingStopTickers?: readonly string[];
  /** Step 1 — optional display currency prefix ("$" | "HK$"). Defaults to activeMarket === "hk" ? "HK$" : "$". */
  currencyPrefix?: "$" | "HK$";
  /** Step 1 — optional total portfolio equity in display currency. */
  totalEquity?: number;
  /** Step 1 — optional total unrealized P&L in display currency. */
  totalUnrealizedPnl?: number;
  /** Step 1 — optional total unrealized P&L percentage. */
  totalUnrealizedPnlPct?: number;
  /** Step 1 — optional overnight -5% stress dollar drawdown on invested equity. */
  overnightStress5?: number;
  /** Step 1 — optional idle cash balance in display currency. */
  idleCash?: number;
  /** When true, masks personal dollar balances/stress figures with `[Hidden]`. Defaults to false. */
  hideMoney?: boolean;
  /** Step 2 — top bullish / watchlist setups surfaced from specialist cards. */
  topSetups: readonly TopSetupCandidate[];
  /** Step 3 — active broker label (e.g. "Futu / Moomoo", "IBKR", "Futu / IBKR"). */
  brokerLabel?: string;
  /** Step 3 — staged broker order checklist items. */
  brokerItems: readonly BrokerOrderChecklistItem[];
  /** Step 3 — IDs of broker items already checked/staged. */
  checkedBrokerIds?: ReadonlySet<string> | readonly string[];
}

/**
 * Builds a concise, office-worker-friendly Markdown packet summarizing the
 * 3-step Daily Action Queue ritual for pasting into personal notes or Slack.
 */
export function buildDailyActionQueueMarkdown(
  input: DailyActionQueueBriefInput,
): string {
  const isoDate = input.isoDate?.trim() || getHktDateKey();
  const marketLabel = input.activeMarket === "hk" ? "HKEX" : "US";
  const hideMoney = input.hideMoney === true;
  const moneyPrefix: "$" | "HK$" =
    input.currencyPrefix ?? (input.activeMarket === "hk" ? "HK$" : "$");
  const safeStreak = Number.isFinite(input.streakDays)
    ? Math.max(0, Math.floor(input.streakDays))
    : 0;
  const safeCompleted = Number.isFinite(input.completedSteps)
    ? Math.max(0, Math.min(3, Math.floor(input.completedSteps)))
    : 0;
  const safeHoldings = Number.isFinite(input.holdingsCount)
    ? Math.max(0, Math.floor(input.holdingsCount))
    : 0;
  const safeProtected = Number.isFinite(input.protectedCount)
    ? Math.max(0, Math.min(safeHoldings, Math.floor(input.protectedCount)))
    : 0;
  const safeStopRisk =
    typeof input.stopRiskCount === "number" &&
    Number.isFinite(input.stopRiskCount)
      ? Math.max(0, Math.floor(input.stopRiskCount))
      : 0;
  const safeTrim =
    typeof input.trimCount === "number" && Number.isFinite(input.trimCount)
      ? Math.max(0, Math.floor(input.trimCount))
      : 0;
  const urgentTickers = (input.urgentTickers ?? [])
    .map((ticker) => ticker.trim())
    .filter(Boolean);
  const missingStopTickers = (input.missingStopTickers ?? [])
    .map((ticker) => ticker.trim())
    .filter(Boolean);

  const hasTotalEquity =
    typeof input.totalEquity === "number" && Number.isFinite(input.totalEquity);
  const hasUnrealizedPnl =
    typeof input.totalUnrealizedPnl === "number" &&
    Number.isFinite(input.totalUnrealizedPnl);
  const hasUnrealizedPnlPct =
    typeof input.totalUnrealizedPnlPct === "number" &&
    Number.isFinite(input.totalUnrealizedPnlPct);
  const hasOvernightStress5 =
    typeof input.overnightStress5 === "number" &&
    Number.isFinite(input.overnightStress5);
  const hasIdleCash =
    typeof input.idleCash === "number" &&
    Number.isFinite(input.idleCash) &&
    (input.idleCash > 0 || safeHoldings > 0);
  const hasAnyMoneyMetric =
    hasTotalEquity || hasUnrealizedPnl || hasOvernightStress5 || hasIdleCash;

  const activeBroker = input.brokerLabel?.trim() || "Futu / IBKR";
  const checkedSet =
    input.checkedBrokerIds instanceof Set
      ? input.checkedBrokerIds
      : new Set<string>(input.checkedBrokerIds ?? []);
  const stagedCount = input.brokerItems.filter((item) =>
    checkedSet.has(item.id),
  ).length;

  const lines: string[] = [
    `# MarketPulse Daily Ritual Brief (${isoDate})`,
    "",
    `- **Active Market:** ${marketLabel}`,
  ];

  if (input.sessionLabel?.trim()) {
    lines.push(`- **Session:** ${input.sessionLabel.trim()}`);
  }

  lines.push(
    `- **Discipline Streak:** ${safeStreak} ${safeStreak === 1 ? "day" : "days"}`,
    `- **Ritual Progress:** ${safeCompleted}/3 steps`,
    "",
    "## Step 1 — Portfolio Guard",
  );

  if (safeHoldings === 0) {
    lines.push(
      "- **Holdings:** 0 (Cash-only posture)",
      "- **Stop Protection:** 0/0 protected",
    );
    if (hasIdleCash && input.idleCash !== undefined) {
      lines.push(
        `- **Idle Cash:** ${hideMoney ? BRIEF_HIDDEN_MONEY : fmtWholeMoney(input.idleCash, moneyPrefix)}`,
      );
    } else if (hideMoney) {
      lines.push(`- **Personal Balances:** ${BRIEF_HIDDEN_MONEY}`);
    }
  } else {
    lines.push(
      `- **Holdings:** ${safeHoldings} tracked`,
      `- **Stop Protection:** ${safeProtected}/${safeHoldings} protected`,
    );

    if (hasTotalEquity && input.totalEquity !== undefined) {
      lines.push(
        `- **Total Equity:** ${hideMoney ? BRIEF_HIDDEN_MONEY : fmtWholeMoney(input.totalEquity, moneyPrefix)}`,
      );
    }
    if (hasUnrealizedPnl && input.totalUnrealizedPnl !== undefined) {
      const pctSuffix =
        hasUnrealizedPnlPct && input.totalUnrealizedPnlPct !== undefined
          ? ` (${fmtSignedPct(input.totalUnrealizedPnlPct)})`
          : "";
      const pnlDisplay = hideMoney
        ? `${BRIEF_HIDDEN_MONEY}${pctSuffix}`
        : `${fmtSignedWholeMoney(input.totalUnrealizedPnl, moneyPrefix)}${pctSuffix}`;
      lines.push(`- **Unrealized P&L:** ${pnlDisplay}`);
    }
    if (hasOvernightStress5 && input.overnightStress5 !== undefined) {
      const stressDisplay = hideMoney
        ? BRIEF_HIDDEN_MONEY
        : input.overnightStress5 > 0
          ? `-${fmtWholeMoney(input.overnightStress5, moneyPrefix)}`
          : `${moneyPrefix}0`;
      lines.push(`- **Overnight -5% Stress:** ${stressDisplay}`);
    }
    if (hasIdleCash && input.idleCash !== undefined) {
      lines.push(
        `- **Idle Cash:** ${hideMoney ? BRIEF_HIDDEN_MONEY : fmtWholeMoney(input.idleCash, moneyPrefix)}`,
      );
    }
    if (hideMoney && !hasAnyMoneyMetric) {
      lines.push(`- **Personal Balances:** ${BRIEF_HIDDEN_MONEY}`);
    }

    const attentionParts: string[] = [];
    if (safeStopRisk > 0) {
      attentionParts.push(`${safeStopRisk} stop at risk`);
    }
    if (safeTrim > 0) {
      attentionParts.push(`${safeTrim} ${safeTrim === 1 ? "trim" : "trims"}`);
    }
    if (attentionParts.length > 0 || urgentTickers.length > 0) {
      const summaryText =
        attentionParts.length > 0
          ? attentionParts.join(" · ")
          : "Review required";
      const tickersSuffix =
        urgentTickers.length > 0 ? ` (${urgentTickers.join(", ")})` : "";
      lines.push(`- **Urgent Review:** ${summaryText}${tickersSuffix}`);
    }

    if (missingStopTickers.length > 0) {
      lines.push(`- **Missing Stops:** ${missingStopTickers.join(", ")}`);
    } else if (safeProtected < safeHoldings) {
      const unprotected = safeHoldings - safeProtected;
      lines.push(
        `- **Missing Stops:** ${unprotected} unprotected ${unprotected === 1 ? "holding" : "holdings"}`,
      );
    }

    if (
      attentionParts.length === 0 &&
      urgentTickers.length === 0 &&
      missingStopTickers.length === 0 &&
      safeProtected === safeHoldings
    ) {
      lines.push("- **Status:** All stops armed and position sizing balanced.");
    }
  }

  lines.push("", "## Step 2 — Top Setups");

  const validSetups = input.topSetups.slice(0, 3);
  if (validSetups.length === 0) {
    lines.push(
      "- No fresh specialist setups loaded yet — stay patient or pass today.",
    );
  } else {
    for (const setup of validSetups) {
      const nameSuffix = setup.displayName ? ` (${setup.displayName})` : "";
      const evidPart =
        setup.avgEvidencePct != null ? ` · ${setup.avgEvidencePct}% evid.` : "";
      const splitPart = setup.hasCards
        ? ` · ${setup.bullish}B/${setup.neutral}H/${setup.bearish}S`
        : "";
      const tierPart = setup.hasCards
        ? setup.isActionable
          ? " · Actionable"
          : " · Watchlist"
        : "";
      lines.push(
        `- **${setup.ticker}**${nameSuffix} · ${setup.consensusSignal}${evidPart}${splitPart}${tierPart} — ${setup.thesisPreview}`,
      );
    }
  }

  lines.push(
    "",
    "## Step 3 — Staged Broker Orders",
    `- **Active Broker:** ${activeBroker}`,
    `- **Staged Orders:** ${stagedCount}/${input.brokerItems.length}`,
  );

  if (input.brokerItems.length === 0) {
    lines.push(
      "- No new orders staged — stay cash-ready and keep existing stops active.",
    );
  } else {
    for (const item of input.brokerItems) {
      const mark = checkedSet.has(item.id) ? "x" : " ";
      lines.push(`- [${mark}] ${formatBrokerChecklistLine(item)}`);
    }
  }

  lines.push(
    "",
    `> Verify HKEX board-lot multiples, tick sizes, and hard stops in ${activeBroker} before submitting. Not financial advice.`,
  );

  return lines.join("\n");
}

// ── Stop Protection Helpers (matches PortfolioCopilotPanel Arm All Stops) ───

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function hasArmedStop(
  ticker: string,
  alerts: readonly LevelAlertRule[],
): boolean {
  const sym = normalizePortfolioTicker(ticker);
  return alerts.some(
    (rule) =>
      normalizePortfolioTicker(rule.ticker) === sym && rule.kind === "stop",
  );
}

function getSuggestedStopPrice(row: HoldingPrescriptionRow): number | null {
  if (
    row.stopPrice != null &&
    Number.isFinite(row.stopPrice) &&
    row.stopPrice > 0
  ) {
    return round2(row.stopPrice);
  }
  if (Number.isFinite(row.spotPrice) && row.spotPrice > 0) {
    return round2(row.spotPrice * 0.94);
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

// ── Main Component ───────────────────────────────────────────────────────────

export function DailyActionQueuePanel({
  cards,
  activeMarket,
  onQuickBrief,
  now,
}: DailyActionQueuePanelProps) {
  const clockMs = useSyncExternalStore(
    subscribeMinuteClock,
    getMinuteClockSnapshot,
    getServerMinuteClockSnapshot,
  );

  const resolvedNow = useMemo(() => {
    if (now instanceof Date && Number.isFinite(now.getTime())) return now;
    if (clockMs != null) return new Date(clockMs);
    return null;
  }, [now, clockMs]);

  const [sessionOverride, setSessionOverride] =
    useState<HktSessionWindowOverride>("auto");

  const sessionWindow = useMemo<HktSessionWindow>(() => {
    if (sessionOverride !== "auto") {
      return getHktSessionWindowById(sessionOverride);
    }
    if (!resolvedNow) {
      return {
        id: "post_us_close",
        label: "08:15 HKT · Post-US Close Queue",
        subtitle:
          "Guided 3-step routine · protect holdings, triage #1 setup, and stage GTC orders.",
      };
    }
    return getActiveHktSessionWindow(resolvedNow);
  }, [resolvedNow, sessionOverride]);

  const dateKey = useMemo(
    () => (resolvedNow ? getHktDateKey(resolvedNow) : ""),
    [resolvedNow],
  );

  const dayState = useDailyActionQueueState(dateKey);
  const disciplineHistory = useDisciplineHistory();
  const portfolioState = usePortfolioState();
  const journalEntries = useTradeJournal();
  const levelAlerts = useLevelAlerts();
  const riskProfile = usePersonalRiskProfile();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();
  const noteCount = Object.keys(tickerNotes).length;

  const brokerLabel =
    riskProfile.preferredBroker === "Generic"
      ? "Futu / IBKR"
      : riskProfile.customized
        ? riskProfile.preferredBroker
        : "Futu / IBKR";
  const sessionSubtitle =
    sessionWindow.id === "pre_us_open" && brokerLabel !== "Futu / IBKR"
      ? `Pre-sleep routine · check stops and stage ${brokerLabel} GTC limit orders before US open.`
      : sessionWindow.subtitle;

  const hasHoldings = portfolioState.holdings.length > 0;
  const [liveMarketState, setLiveMarketState] = useState<{
    quotes: Record<string, number>;
    fxRate: number;
  }>(() => {
    const fresh = getFreshCachedMarketSnapshot();
    return {
      quotes: fresh?.quotes ?? {},
      fxRate: fresh?.fxRate ?? DEFAULT_USD_HKD_FX,
    };
  });

  const [collapsed, setCollapsed] = useState(false);
  const [hideMoney, setHideMoney] = useState(false);
  const [setupIndex, setSetupIndex] = useState(0);
  const [copiedBroker, setCopiedBroker] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [savedSetupNoteTicker, setSavedSetupNoteTicker] = useState<
    string | null
  >(null);
  const [justArmedStopsCount, setJustArmedStopsCount] = useState<number | null>(
    null,
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const briefCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSetupNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const armStopsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (briefCopyTimerRef.current) {
        clearTimeout(briefCopyTimerRef.current);
        briefCopyTimerRef.current = null;
      }
      if (saveSetupNoteTimerRef.current) {
        clearTimeout(saveSetupNoteTimerRef.current);
        saveSetupNoteTimerRef.current = null;
      }
      if (armStopsTimerRef.current) {
        clearTimeout(armStopsTimerRef.current);
        armStopsTimerRef.current = null;
      }
    };
  }, []);

  // Lazily hydrate cached live US/HK quotes + USD/HKD FX whenever holdings exist
  // so Step 1 matches /portfolio prescriptions 100%.
  useEffect(() => {
    if (!hasHoldings) return;

    let cancelled = false;
    void hydrateDailyQueueMarketSnapshot().then((snapshot) => {
      if (cancelled || !snapshot) return;
      setLiveMarketState((prev) => {
        const nextQuotes =
          Object.keys(snapshot.quotes).length > 0
            ? snapshot.quotes
            : prev.quotes;
        const nextFxRate =
          snapshot.fxRate != null ? snapshot.fxRate : prev.fxRate;
        if (nextQuotes === prev.quotes && nextFxRate === prev.fxRate) {
          return prev;
        }
        return { quotes: nextQuotes, fxRate: nextFxRate };
      });
    });

    return () => {
      cancelled = true;
    };
  }, [hasHoldings]);

  // Group signal cards by normalized ticker for Step 1 portfolio prescriptions
  const cardsByTicker = useMemo(() => {
    const map = new Map<string, SignalCard[]>();
    for (const card of cards ?? []) {
      const sym = card.ticker?.trim().toUpperCase();
      if (!sym) continue;
      const bucket = map.get(sym);
      if (bucket) bucket.push(card);
      else map.set(sym, [card]);
    }
    return map;
  }, [cards]);

  const prescriptions = useMemo(
    () =>
      evaluatePortfolioPrescriptions({
        state: portfolioState,
        cardsByTicker,
        liveQuotesByTicker: liveMarketState.quotes,
        fxRate: liveMarketState.fxRate,
      }),
    [portfolioState, cardsByTicker, liveMarketState],
  );

  const streak = useMemo(
    () =>
      computeDisciplineStreak(disciplineHistory, dateKey || undefined),
    [disciplineHistory, dateKey],
  );

  const topSetupList = useMemo(
    () => rankTopSetupCandidates(cards, activeMarket).slice(0, 3),
    [cards, activeMarket],
  );
  const activeSetupIndex =
    topSetupList.length > 0 ? setupIndex % topSetupList.length : 0;
  const topSetup = topSetupList[activeSetupIndex];

  const topSetupCanonicalPinKey = useMemo(
    () => canonicalPinnedTickerKey(topSetup.ticker),
    [topSetup.ticker],
  );

  const matchedPinnedSymbol = useMemo(() => {
    if (!topSetupCanonicalPinKey) return null;
    return (
      pinnedTickers.find(
        (symbol) => canonicalPinnedTickerKey(symbol) === topSetupCanonicalPinKey,
      ) ?? null
    );
  }, [pinnedTickers, topSetupCanonicalPinKey]);

  const isTopSetupPinned = matchedPinnedSymbol !== null;
  const isSetupNoteSaved =
    Boolean(topSetup) &&
    savedSetupNoteTicker !== null &&
    savedSetupNoteTicker === topSetup.ticker;

  const step2ComparePair = useMemo(
    () => resolveStep2ComparePair(topSetupList, activeSetupIndex),
    [topSetupList, activeSetupIndex],
  );

  const topSetupNormalizedTicker = useMemo(() => {
    const raw = typeof topSetup.ticker === "string" ? topSetup.ticker : "";
    return normalizeNoteTicker(raw) || raw.trim().toUpperCase();
  }, [topSetup.ticker]);

  const isHkDisplay = activeMarket === "hk";
  const step1MoneyPrefix: "$" | "HK$" = isHkDisplay ? "HK$" : "$";
  const step1TotalEquity = isHkDisplay
    ? prescriptions.totalEquityHkd
    : prescriptions.totalEquityUsd;
  const step1UnrealizedPnl = isHkDisplay
    ? prescriptions.totalUnrealizedPnlHkd
    : prescriptions.totalUnrealizedPnlUsd;
  const step1OvernightStress5 = isHkDisplay
    ? prescriptions.overnightShock5Hkd
    : prescriptions.overnightShock5Usd;
  const step1IdleCash = isHkDisplay
    ? prescriptions.idleCashHkdTotal
    : prescriptions.idleCashUsdTotal;

  const brokerItems = useMemo(
    () => buildBrokerChecklistItems(journalEntries, levelAlerts),
    [journalEntries, levelAlerts],
  );

  const checkedBrokerSet = useMemo(
    () => new Set(dayState.checkedBrokerIds),
    [dayState.checkedBrokerIds],
  );

  const checkedBrokerCount = useMemo(
    () => brokerItems.filter((item) => checkedBrokerSet.has(item.id)).length,
    [brokerItems, checkedBrokerSet],
  );

  const allBrokerItemsChecked =
    brokerItems.length > 0 && checkedBrokerCount === brokerItems.length;

  const step1Done = dayState.step1Done;
  const step2Done = dayState.step2Done;
  const step3Done =
    brokerItems.length > 0
      ? allBrokerItemsChecked
      : dayState.step3Done;

  const completedSteps =
    (step1Done ? 1 : 0) + (step2Done ? 1 : 0) + (step3Done ? 1 : 0);
  const isSessionComplete = completedSteps === 3;
  const hasAnyProgress =
    completedSteps > 0 || dayState.checkedBrokerIds.length > 0;

  // Step 1 prescription breakdown
  const stopRiskCount = prescriptions.actionCounts.STOP_AT_RISK;
  const trimCount = prescriptions.actionCounts.TRIM_PROTECT;
  const addCount = prescriptions.actionCounts.ADD_PULLBACK;
  const holdCount = prescriptions.actionCounts.HOLD;
  const attentionCount = stopRiskCount + trimCount;

  const allUrgentTickers = useMemo(
    () =>
      prescriptions.rows
        .filter(
          (row) =>
            row.action === "STOP_AT_RISK" || row.action === "TRIM_PROTECT",
        )
        .map((row) => row.ticker),
    [prescriptions.rows],
  );

  const flaggedTickers = useMemo(
    () => allUrgentTickers.slice(0, 2),
    [allUrgentTickers],
  );

  const protectedHoldingsCount = useMemo(
    () =>
      prescriptions.rows.filter((row) =>
        hasArmedStop(row.ticker, levelAlerts),
      ).length,
    [prescriptions.rows, levelAlerts],
  );

  const unprotectedTickers = useMemo(
    () =>
      prescriptions.rows
        .filter((row) => !hasArmedStop(row.ticker, levelAlerts))
        .map((row) => row.ticker),
    [prescriptions.rows, levelAlerts],
  );

  const missingStopRows = useMemo(
    () =>
      prescriptions.rows.filter((row) => {
        if (hasArmedStop(row.ticker, levelAlerts)) return false;
        const suggested = getSuggestedStopPrice(row);
        return suggested != null && suggested > 0;
      }),
    [prescriptions.rows, levelAlerts],
  );

  function handleArmMissingStops() {
    if (missingStopRows.length === 0) return;

    let armedCount = 0;
    for (const row of missingStopRows) {
      const stopPrice = getSuggestedStopPrice(row);
      if (stopPrice == null || stopPrice <= 0) continue;
      const created = upsertSingleLevelAlert({
        id: `${row.ticker}:stop`,
        ticker: row.ticker,
        kind: "stop",
        label: "Hard Stop",
        price: stopPrice,
        direction: "below",
        currencyPrefix: row.currencyPrefix,
        armedSpot: row.spotPrice,
      });
      if (created) armedCount += 1;
    }

    if (armedCount === 0) return;
    playDeskSound("arm");

    if (!mountedRef.current) return;
    setJustArmedStopsCount(armedCount);
    if (armStopsTimerRef.current) {
      clearTimeout(armStopsTimerRef.current);
    }
    armStopsTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setJustArmedStopsCount(null);
      }
      armStopsTimerRef.current = null;
    }, 2000);
  }

  // Handlers
  function ensureDateKey(): string {
    return dateKey || getHktDateKey();
  }

  function countCompletedStepsForState(
    nextState: DailyActionQueueDayState,
    activeIds: readonly string[],
  ): number {
    const nextStep3Done =
      activeIds.length > 0
        ? activeIds.every((id) => nextState.checkedBrokerIds.includes(id))
        : nextState.step3Done;
    return (
      (nextState.step1Done ? 1 : 0) +
      (nextState.step2Done ? 1 : 0) +
      (nextStep3Done ? 1 : 0)
    );
  }

  function handleToggleStep1() {
    const key = ensureDateKey();
    const activeIds = brokerItems.map((item) => item.id);
    const next = updateDailyActionQueueState(key, (prev) => ({
      ...prev,
      step1Done: !prev.step1Done,
    }));
    const nextCount = countCompletedStepsForState(next, activeIds);
    recordDailyDisciplineProgress(key, nextCount);
    playDeskSound(nextCount === 3 && completedSteps < 3 ? "complete" : "tick");
  }

  function handleToggleStep2() {
    const key = ensureDateKey();
    const activeIds = brokerItems.map((item) => item.id);
    const next = updateDailyActionQueueState(key, (prev) => ({
      ...prev,
      step2Done: !prev.step2Done,
    }));
    const nextCount = countCompletedStepsForState(next, activeIds);
    recordDailyDisciplineProgress(key, nextCount);
    playDeskSound(nextCount === 3 && completedSteps < 3 ? "complete" : "tick");
  }

  function handleSelectSessionOverride(next: HktSessionWindowOverride) {
    if (next === sessionOverride) return;
    setSessionOverride(next);
    playDeskSound("tick");
  }

  function handleToggleHideMoney() {
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }

  function handleCycleTopSetup() {
    if (topSetupList.length < 2) return;
    setSetupIndex((prev) => (prev + 1) % topSetupList.length);
    if (saveSetupNoteTimerRef.current) {
      clearTimeout(saveSetupNoteTimerRef.current);
      saveSetupNoteTimerRef.current = null;
    }
    setSavedSetupNoteTicker(null);
    playDeskSound("tick");
  }

  function handleTogglePinTopSetup() {
    const targetTicker = matchedPinnedSymbol ?? topSetup.ticker;
    if (!normalizePinnedTicker(targetTicker)) return;
    togglePinnedTicker(targetTicker);
    playDeskSound("tick");
  }

  function handleSaveTopSetupNote() {
    if (!topSetup) return;
    const conciseWindowLabel =
      sessionWindow.label.split("·")[0]?.trim() || sessionWindow.label;
    const summary = buildDailyQueueSetupNoteSummary(
      topSetup,
      conciseWindowLabel,
    );
    if (!summary) return;
    const saved = saveTickerNote(topSetup.ticker, summary);
    if (!saved) return;
    playDeskSound("complete");
    if (!mountedRef.current) return;
    const savedForTicker = topSetup.ticker;
    setSavedSetupNoteTicker(savedForTicker);
    if (saveSetupNoteTimerRef.current) {
      clearTimeout(saveSetupNoteTimerRef.current);
    }
    saveSetupNoteTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedSetupNoteTicker((current) =>
          current === savedForTicker ? null : current,
        );
      }
      saveSetupNoteTimerRef.current = null;
    }, DAILY_SETUP_NOTE_FEEDBACK_MS);
  }

  function handleAskTopSetupChat() {
    if (!topSetup || !topSetupNormalizedTicker) return;
    const prompt = buildStep2AskChatPrompt(topSetup);
    if (!prompt) return;
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: topSetupNormalizedTicker,
      prompt,
    };
    openEvidenceChat(detail);
    playDeskSound("tick");
  }

  function handleToggleBrokerItem(itemId: string) {
    const key = ensureDateKey();
    const activeIds = brokerItems.map((item) => item.id);
    const next = updateDailyActionQueueState(key, (prev) => {
      const nextSet = new Set(prev.checkedBrokerIds);
      if (nextSet.has(itemId)) {
        nextSet.delete(itemId);
      } else {
        nextSet.add(itemId);
      }
      const nextChecked = Array.from(nextSet);
      const allChecked =
        activeIds.length > 0 && activeIds.every((id) => nextSet.has(id));
      return {
        ...prev,
        checkedBrokerIds: nextChecked,
        step3Done: allChecked,
      };
    });
    const nextCount = countCompletedStepsForState(next, activeIds);
    recordDailyDisciplineProgress(key, nextCount);
    playDeskSound(nextCount === 3 && completedSteps < 3 ? "complete" : "tick");
  }

  function handleToggleStep3() {
    const key = ensureDateKey();
    const activeIds = brokerItems.map((item) => item.id);
    const next = updateDailyActionQueueState(key, (prev) => {
      if (activeIds.length > 0) {
        const currentlyAllChecked = activeIds.every((id) =>
          prev.checkedBrokerIds.includes(id),
        );
        if (currentlyAllChecked) {
          const remaining = prev.checkedBrokerIds.filter(
            (id) => !activeIds.includes(id),
          );
          return {
            ...prev,
            step3Done: false,
            checkedBrokerIds: remaining,
          };
        }
        const merged = Array.from(
          new Set([...prev.checkedBrokerIds, ...activeIds]),
        );
        return {
          ...prev,
          step3Done: true,
          checkedBrokerIds: merged,
        };
      }
      return {
        ...prev,
        step3Done: !prev.step3Done,
      };
    });
    const nextCount = countCompletedStepsForState(next, activeIds);
    recordDailyDisciplineProgress(key, nextCount);
    playDeskSound(nextCount === 3 && completedSteps < 3 ? "complete" : "tick");
  }

  function handleCompleteAllSteps() {
    if (completedSteps >= 3) return;
    const key = ensureDateKey();
    const activeIds = brokerItems.map((item) => item.id);
    updateDailyActionQueueState(key, (prev) => ({
      step1Done: true,
      step2Done: true,
      step3Done: true,
      checkedBrokerIds: Array.from(
        new Set([...prev.checkedBrokerIds, ...activeIds]),
      ),
    }));
    recordDailyDisciplineProgress(key, 3);
    playDeskSound("complete");
  }

  async function handleCopyDailyBrief() {
    const key = ensureDateKey();
    const markdown = buildDailyActionQueueMarkdown({
      isoDate: key,
      sessionLabel: sessionWindow.label,
      activeMarket,
      streakDays: streak.currentStreakDays,
      completedSteps,
      holdingsCount: prescriptions.rows.length,
      protectedCount: protectedHoldingsCount,
      stopRiskCount,
      trimCount,
      urgentTickers: allUrgentTickers,
      missingStopTickers: unprotectedTickers,
      currencyPrefix: step1MoneyPrefix,
      ...(hasHoldings
        ? {
            totalEquity: step1TotalEquity,
            totalUnrealizedPnl: step1UnrealizedPnl,
            totalUnrealizedPnlPct: prescriptions.totalUnrealizedPnlPct,
            overnightStress5: step1OvernightStress5,
            idleCash: step1IdleCash,
          }
        : step1IdleCash > 0
          ? { idleCash: step1IdleCash }
          : {}),
      hideMoney,
      topSetups: topSetupList,
      brokerLabel,
      brokerItems,
      checkedBrokerIds: checkedBrokerSet,
    });
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedBrief(true);
    if (briefCopyTimerRef.current) {
      clearTimeout(briefCopyTimerRef.current);
    }
    briefCopyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedBrief(false);
      }
      briefCopyTimerRef.current = null;
    }, DAILY_BRIEF_COPY_FEEDBACK_MS);
  }

  function handleReset() {
    const key = ensureDateKey();
    clearDailyActionQueueState(key);
    recordDailyDisciplineProgress(key, 0);
  }

  async function handleCopyBrokerSheet() {
    const text = buildFutuIbkrOrderChecklistText(
      brokerItems,
      sessionWindow.label,
      resolvedNow ?? undefined,
      checkedBrokerSet,
      brokerLabel,
    );
    const ok = await copyTextToClipboard(text);
    if (ok && mountedRef.current) {
      setCopiedBroker(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) {
          setCopiedBroker(false);
        }
        copyTimerRef.current = null;
      }, 2000);
    }
  }

  const voteSplitLabel = `${topSetup.bullish}B · ${topSetup.neutral}H · ${topSetup.bearish}S`;

  return (
    <section
      data-testid="daily-action-queue"
      aria-label="Guided 3-step daily action queue"
      className="min-w-0 overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
    >
      {/* Subtle brushed-gold institutional hairline */}
      <div
        aria-hidden
        className="h-[2px] w-full"
        style={{
          background: isSessionComplete
            ? "linear-gradient(90deg, transparent 0%, var(--al-bullish) 35%, var(--al-gold) 65%, transparent 100%)"
            : "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      <div className="min-w-0 space-y-4 p-4 sm:p-5">
        {/* Header Bar */}
        <div className="flex min-w-0 flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="al-eyebrow">60-Second Daily Queue</span>
              <span
                data-testid="action-queue-session-label"
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                <Clock
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span className="truncate">{sessionWindow.label}</span>
              </span>
              {sessionOverride !== "auto" ? (
                <span
                  data-testid="daily-queue-session-preview-badge"
                  className="inline-flex shrink-0 items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                >
                  Preview
                </span>
              ) : null}
            </div>
            <p
              data-testid="action-queue-session-subtitle"
              className="text-xs leading-5 text-[var(--al-on-surface-muted)]"
            >
              {sessionSubtitle}
            </p>
            <div
              data-testid="daily-queue-session-switcher"
              role="group"
              aria-label="HKT session window switcher"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 pt-0.5"
            >
              {HKT_SESSION_SWITCHER_OPTIONS.map((opt) => {
                const isActive = sessionOverride === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`daily-queue-session-${opt.id}`}
                    aria-pressed={isActive}
                    aria-label={opt.ariaLabel}
                    onClick={() => handleSelectSessionOverride(opt.id)}
                    className={cn(
                      "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 dark:bg-[#161e2e]",
                    )}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Progress Pill, Completion Badge, Quick Actions, Reset & Collapse */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 lg:justify-end">
            <span
              data-testid="action-queue-progress"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums",
                isSessionComplete
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] dark:bg-[#111827]",
              )}
            >
              <span>{completedSteps} / 3 Steps</span>
            </span>

            {streak.currentStreakDays > 0 ? (
              <Link
                href="/profile#discipline-heatmap"
                data-testid="action-queue-streak-badge"
                title={`Sleep-Well Discipline Streak · Best ${streak.bestStreakDays}d · ${streak.consistencyPct}% over 30d`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
              >
                <Flame
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span>{streak.currentStreakDays}d Sleep-Well Streak</span>
              </Link>
            ) : null}

            {isSessionComplete ? (
              <span
                data-testid="action-queue-complete-badge"
                role="status"
                className="al-celebrate-shimmer inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
              >
                <Moon className="size-3.5 shrink-0" aria-hidden />
                <span>✓ Session Complete · Sleep Well</span>
              </span>
            ) : null}

            {!collapsed && completedSteps < 3 ? (
              <button
                type="button"
                data-testid="daily-queue-complete-all-btn"
                onClick={handleCompleteAllSteps}
                aria-label="Complete all 3 daily ritual steps"
                className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
              >
                <CheckCircle2
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span>Complete Ritual</span>
              </button>
            ) : null}

            <button
              type="button"
              data-testid="daily-queue-privacy-btn"
              aria-pressed={hideMoney}
              data-hidden={hideMoney ? "true" : "false"}
              onClick={handleToggleHideMoney}
              aria-label={
                hideMoney
                  ? "Show personal dollar balances"
                  : "Hide personal dollar balances"
              }
              title={
                hideMoney
                  ? "Show personal dollar totals on screen and in copied daily brief"
                  : "Mask personal dollar totals with •••• on screen and [Hidden] in copied daily brief"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                hideMoney
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] dark:bg-[#161e2e] dark:hover:bg-[#241d0c]",
              )}
            >
              {hideMoney ? (
                <>
                  <Eye className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Show $</span>
                </>
              ) : (
                <>
                  <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Hide $</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="daily-queue-copy-brief-btn"
              onClick={() => void handleCopyDailyBrief()}
              aria-label={
                copiedBrief
                  ? "Daily brief copied to clipboard"
                  : "Copy daily ritual brief as Markdown"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                copiedBrief
                  ? "border-emerald-300 bg-[var(--al-green-bg)] text-[var(--al-green-fg)] dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
                  : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] dark:bg-[#161e2e] dark:hover:bg-[#241d0c]",
              )}
            >
              {copiedBrief ? (
                <>
                  <Check className="size-3 shrink-0" aria-hidden />
                  <span>Copied Brief</span>
                </>
              ) : (
                <>
                  <Copy className="size-3 shrink-0" aria-hidden />
                  <span>Copy Daily Brief</span>
                </>
              )}
            </button>

            {hasAnyProgress ? (
              <button
                type="button"
                data-testid="action-queue-reset-btn"
                onClick={handleReset}
                aria-label="Reset daily action queue"
                className="al-print-hide print:hidden inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              >
                <RotateCcw className="size-3 shrink-0" aria-hidden />
                <span>Reset</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-expanded={!collapsed}
              aria-label={
                collapsed
                  ? "Expand 3-step daily action queue"
                  : "Collapse 3-step daily action queue"
              }
              className="al-print-hide print:hidden inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e]"
            >
              {collapsed ? (
                <ChevronDown className="size-3.5" aria-hidden />
              ) : (
                <ChevronUp className="size-3.5" aria-hidden />
              )}
            </button>
          </div>
        </div>

        {/* 3-Column Guided Action Grid */}
        {!collapsed ? (
          <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-3">
            {/* STEP 1 — Protect What You Hold */}
            <article
              data-testid="action-queue-step-1"
              className={cn(
                "flex min-w-0 flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors",
                step1Done
                  ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-[#0d241b]"
                  : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#111827]",
              )}
            >
              <div className="min-w-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold",
                        step1Done
                          ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300 dark:bg-[#133829] dark:text-emerald-200 dark:ring-emerald-700"
                          : "bg-[#fef9eb] text-[#7c5a00] ring-1 ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                      )}
                    >
                      {step1Done ? (
                        <Check className="size-3.5" aria-hidden />
                      ) : (
                        "01"
                      )}
                    </span>
                    <h3 className="truncate text-sm font-bold text-[var(--al-on-surface)]">
                      Protect What You Hold
                    </h3>
                  </div>
                  <ShieldCheck
                    className="size-4 shrink-0 text-[var(--al-on-surface-muted)]"
                    aria-hidden
                  />
                </div>

                {hasHoldings ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                      {stopRiskCount > 0 ? (
                        <span className="rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200">
                          {stopRiskCount} STOP AT RISK
                        </span>
                      ) : null}
                      {trimCount > 0 ? (
                        <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-amber-800 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-200">
                          {trimCount} TRIM
                        </span>
                      ) : null}
                      <span className="rounded-full border border-[var(--al-outline)] bg-white px-2 py-0.5 text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]">
                        {holdCount} HOLD
                      </span>
                      {addCount > 0 ? (
                        <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200">
                          {addCount} ADD
                        </span>
                      ) : null}
                      <span
                        data-testid="daily-queue-step1-stops"
                        className="rounded-full border border-[var(--al-outline)] bg-white px-2 py-0.5 text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]"
                      >
                        {`${protectedHoldingsCount}/${prescriptions.rows.length} STOPS`}
                      </span>
                    </div>

                    <div
                      data-testid="daily-queue-step1-snapshot"
                      className="grid min-w-0 max-w-full grid-cols-2 gap-1.5 rounded-lg border border-[var(--al-outline)] bg-white px-2.5 py-2 dark:bg-[#161e2e]"
                    >
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                          Total Equity
                        </span>
                        <span
                          data-testid="daily-queue-step1-equity"
                          className="block truncate font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]"
                        >
                          {hideMoney
                            ? MONEY_MASK
                            : fmtWholeMoney(step1TotalEquity, step1MoneyPrefix)}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                          Unrealized P&amp;L
                        </span>
                        <span
                          data-testid="daily-queue-step1-pnl"
                          className="block truncate font-mono text-xs font-bold tabular-nums"
                          style={{
                            color:
                              step1UnrealizedPnl > 0
                                ? "var(--al-green-fg)"
                                : step1UnrealizedPnl < 0
                                  ? "var(--al-red-fg)"
                                  : "var(--al-on-surface)",
                          }}
                        >
                          {hideMoney
                            ? `${MONEY_MASK} (${fmtSignedPct(prescriptions.totalUnrealizedPnlPct)})`
                            : `${fmtSignedWholeMoney(step1UnrealizedPnl, step1MoneyPrefix)} (${fmtSignedPct(prescriptions.totalUnrealizedPnlPct)})`}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                          Overnight -5%
                        </span>
                        <span
                          data-testid="daily-queue-step1-stress"
                          className="block truncate font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]"
                        >
                          {hideMoney
                            ? MONEY_MASK
                            : step1OvernightStress5 > 0
                              ? `-${fmtWholeMoney(step1OvernightStress5, step1MoneyPrefix)}`
                              : `${step1MoneyPrefix}0`}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                          Idle Cash
                        </span>
                        <span
                          data-testid="daily-queue-step1-cash"
                          className="block truncate font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]"
                        >
                          {hideMoney
                            ? MONEY_MASK
                            : fmtWholeMoney(step1IdleCash, step1MoneyPrefix)}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
                      {attentionCount > 0
                        ? `${attentionCount} of ${prescriptions.rows.length} holdings need stop/trim review${flaggedTickers.length > 0 ? ` (${flaggedTickers.join(", ")})` : ""}.`
                        : `All ${prescriptions.rows.length} holdings clear — stops intact and balanced.`}
                    </p>

                    {missingStopRows.length > 0 ||
                    justArmedStopsCount !== null ? (
                      <div className="al-print-hide print:hidden pt-0.5">
                        <button
                          type="button"
                          data-testid="daily-queue-arm-stops-btn"
                          disabled={justArmedStopsCount !== null}
                          onClick={handleArmMissingStops}
                          className={cn(
                            "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                            justArmedStopsCount !== null
                              ? "cursor-default border-emerald-300 bg-[var(--al-green-bg)] text-[var(--al-green-fg)] dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
                              : "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf2d0] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]",
                          )}
                        >
                          {justArmedStopsCount !== null ? (
                            <>
                              <Check className="size-3 shrink-0" aria-hidden />
                              <span className="truncate">{`Armed (${justArmedStopsCount})`}</span>
                            </>
                          ) : (
                            <>
                              <BellRing
                                className="size-3 shrink-0"
                                style={{ color: "var(--al-gold)" }}
                                aria-hidden
                              />
                              <span className="truncate">{`Arm Missing Stops (${missingStopRows.length})`}</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
                      No holdings saved yet — load our HK/US starter book or
                      confirm cash-only posture.
                    </p>
                    {step1IdleCash > 0 ? (
                      <div
                        data-testid="daily-queue-step1-snapshot"
                        className="flex min-w-0 max-w-full items-center justify-between gap-2 rounded-lg border border-[var(--al-outline)] bg-white px-2.5 py-1.5 dark:bg-[#161e2e]"
                      >
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                          Idle Cash
                        </span>
                        <span
                          data-testid="daily-queue-step1-cash"
                          className="truncate font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]"
                        >
                          {hideMoney
                            ? MONEY_MASK
                            : fmtWholeMoney(step1IdleCash, step1MoneyPrefix)}
                        </span>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      data-testid="action-queue-load-sample-btn"
                      onClick={() => loadSampleHkUsPortfolio()}
                      className="al-print-hide print:hidden inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
                    >
                      <Sparkles
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                      <span>Load Sample Portfolio</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-2.5">
                <Link
                  href="/portfolio"
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded text-xs font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                  style={{ color: "var(--al-gold)" }}
                >
                  <span>{hasHoldings ? "Open Portfolio" : "Add Holdings"}</span>
                  <ArrowRight className="size-3 shrink-0" aria-hidden />
                </Link>

                <button
                  type="button"
                  data-testid="action-queue-step1-btn"
                  aria-pressed={step1Done}
                  onClick={handleToggleStep1}
                  className={cn(
                    "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    step1Done
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
                      : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#161e2e]",
                  )}
                >
                  <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">
                    {hasHoldings
                      ? step1Done
                        ? "Holdings Checked"
                        : "Mark Holdings Checked"
                      : step1Done
                        ? "Cash-Only Ready"
                        : "Mark Cash-Only Ready"}
                  </span>
                </button>
              </div>
            </article>

            {/* STEP 2 — Act or Pass on Top Setup */}
            <article
              data-testid="action-queue-step-2"
              className={cn(
                "flex min-w-0 flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors",
                step2Done
                  ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-[#0d241b]"
                  : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#111827]",
              )}
            >
              <div className="min-w-0 space-y-2.5">
                <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold",
                        step2Done
                          ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300 dark:bg-[#133829] dark:text-emerald-200 dark:ring-emerald-700"
                          : "bg-[#fef9eb] text-[#7c5a00] ring-1 ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                      )}
                    >
                      {step2Done ? (
                        <Check className="size-3.5" aria-hidden />
                      ) : (
                        "02"
                      )}
                    </span>
                    <h3 className="truncate text-sm font-bold text-[var(--al-on-surface)]">
                      Act or Pass on Top Setup
                    </h3>
                  </div>
                  {topSetupList.length >= 2 ? (
                    <button
                      type="button"
                      data-testid="action-queue-next-setup-btn"
                      aria-label="Cycle to next top setup"
                      onClick={handleCycleTopSetup}
                      className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e] dark:hover:bg-[#241d0c]"
                    >
                      <span>{`${activeSetupIndex + 1}/${topSetupList.length} · Next`}</span>
                      <ArrowRight
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <Zap
                      className="size-4 shrink-0 text-[var(--al-on-surface-muted)]"
                      aria-hidden
                    />
                  )}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-baseline gap-1.5">
                      <span
                        data-testid="action-queue-top-ticker"
                        className="font-mono text-sm font-extrabold tracking-tight text-[var(--al-on-surface)]"
                      >
                        {topSetup.ticker}
                      </span>
                      {topSetup.displayName ? (
                        <span className="truncate text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                          {topSetup.displayName}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Pill
                        variant={SIGNAL_VARIANT[topSetup.consensusSignal]}
                        className="uppercase tracking-wider"
                      >
                        {topSetup.consensusSignal}
                      </Pill>
                      {topSetup.avgEvidencePct != null ? (
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)]">
                          {topSetup.avgEvidencePct}% evid.
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {topSetup.hasCards ? (
                    <div className="text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
                      {voteSplitLabel}
                      {topSetup.isActionable
                        ? " · High-conviction setup"
                        : " · Watch or pass"}
                    </div>
                  ) : null}

                  <p className="line-clamp-2 text-xs leading-5 text-[var(--al-on-surface-muted)]">
                    {topSetup.thesisPreview}
                  </p>
                </div>
              </div>

              <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-2.5">
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                  {onQuickBrief && topSetup.hasCards ? (
                    <button
                      type="button"
                      data-testid="action-queue-step2-brief-btn"
                      onClick={() => onQuickBrief(topSetup.ticker)}
                      aria-label={`30s Read for ${topSetup.ticker}`}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
                    >
                      <Zap
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                      <span>30s Read</span>
                    </button>
                  ) : (
                    <Link
                      href={`/tickers?ticker=${encodeURIComponent(topSetup.ticker)}`}
                      data-testid="action-queue-step2-brief-btn"
                      aria-label={`30s Read for ${topSetup.ticker}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
                    >
                      <Zap
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                      <span>30s Read</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    data-testid="action-queue-pin-top-btn"
                    aria-pressed={isTopSetupPinned}
                    aria-label={
                      isTopSetupPinned
                        ? `Unpin ${topSetup.ticker}`
                        : `Pin ${topSetup.ticker}`
                    }
                    onClick={handleTogglePinTopSetup}
                    className={cn(
                      "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      isTopSetupPinned
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#161e2e]",
                    )}
                  >
                    <Star
                      className={cn(
                        "size-3 shrink-0",
                        isTopSetupPinned && "fill-current",
                      )}
                      aria-hidden="true"
                    />
                    <span>{isTopSetupPinned ? "Pinned" : "Pin"}</span>
                  </button>

                  {topSetup ? (
                    <button
                      type="button"
                      data-testid="daily-queue-save-setup-note-btn"
                      data-saved={isSetupNoteSaved ? "true" : "false"}
                      aria-label={
                        isSetupNoteSaved
                          ? `Saved ${topSetup.ticker} setup to private notebook`
                          : `Save ${topSetup.ticker} setup to private notebook`
                      }
                      title={`Save ${topSetup.ticker} setup summary to private ticker notebook`}
                      onClick={handleSaveTopSetupNote}
                      className={cn(
                        "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                        isSetupNoteSaved
                          ? "border-emerald-300 bg-[var(--al-green-bg)] text-[var(--al-green-fg)] dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
                          : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#161e2e]",
                      )}
                    >
                      {isSetupNoteSaved ? (
                        <>
                          <Check
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <NotebookPen
                            className="size-3.5 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden="true"
                          />
                          <span>Save Note</span>
                        </>
                      )}
                    </button>
                  ) : null}

                  {step2ComparePair ? (
                    <Link
                      href={step2ComparePair.href}
                      data-testid="daily-queue-compare-top2-link"
                      aria-label={`Compare ${step2ComparePair.primary} vs ${step2ComparePair.peer} on Decision Desk`}
                      title={`Compare ${step2ComparePair.primary} vs ${step2ComparePair.peer} on Decision Desk`}
                      onClick={() => playDeskSound("tick")}
                      className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/60 hover:text-[var(--al-gold)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e]"
                    >
                      <Scale
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span>{step2ComparePair.label}</span>
                    </Link>
                  ) : null}

                  {topSetupNormalizedTicker ? (
                    <button
                      type="button"
                      data-testid="daily-queue-step2-ask-btn"
                      aria-label={`Ask Evidence Chat about ${topSetup.ticker}`}
                      title={`Ask Evidence Chat to interrogate the ${topSetup.ticker} setup`}
                      onClick={handleAskTopSetupChat}
                      className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/60 hover:text-[var(--al-gold)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e]"
                    >
                      <MessageSquareText
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span>Ask Chat</span>
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  data-testid="action-queue-step2-btn"
                  aria-pressed={step2Done}
                  onClick={handleToggleStep2}
                  className={cn(
                    "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    step2Done
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
                      : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#161e2e]",
                  )}
                >
                  <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">
                    {step2Done ? "Passed / Actioned" : "Done / Pass Today"}
                  </span>
                </button>
              </div>
            </article>

            {/* STEP 3 — Pre-Sleep Futu / IBKR Order Checklist */}
            <article
              data-testid="action-queue-step-3"
              className={cn(
                "flex min-w-0 flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors",
                step3Done
                  ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-[#0d241b]"
                  : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#111827]",
              )}
            >
              <div className="min-w-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold",
                        step3Done
                          ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300 dark:bg-[#133829] dark:text-emerald-200 dark:ring-emerald-700"
                          : "bg-[#fef9eb] text-[#7c5a00] ring-1 ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                      )}
                    >
                      {step3Done ? (
                        <Check className="size-3.5" aria-hidden />
                      ) : (
                        "03"
                      )}
                    </span>
                    <h3 className="truncate text-sm font-bold text-[var(--al-on-surface)]">
                      {`Pre-Sleep ${brokerLabel} Orders`}
                    </h3>
                  </div>
                  <ClipboardCheck
                    className="size-4 shrink-0 text-[var(--al-on-surface-muted)]"
                    aria-hidden
                  />
                </div>

                {brokerItems.length > 0 ? (
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
                      <span>
                        {brokerItems[0]?.source === "journal"
                          ? "From Planned Trade Journal"
                          : "From Armed Price Alerts"}
                      </span>
                      <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                        {checkedBrokerCount}/{brokerItems.length} staged
                      </span>
                    </div>

                    <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
                      {brokerItems.map((item) => {
                        const isChecked = checkedBrokerSet.has(item.id);
                        const line = formatBrokerChecklistLine(item);
                        return (
                          <li key={item.id} className="min-w-0">
                            <label
                              data-testid={`action-queue-broker-row-${item.id}`}
                              className={cn(
                                "flex min-w-0 cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-4 transition-colors",
                                isChecked
                                  ? "border-emerald-300 bg-emerald-50 text-[var(--al-on-surface-muted)] line-through dark:border-emerald-800 dark:bg-[#0d241b]"
                                  : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/50 dark:bg-[#161e2e]",
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleBrokerItem(item.id)}
                                aria-label={`Stage broker order: ${line}`}
                                className="mt-0.5 size-3.5 shrink-0 accent-[var(--al-gold)]"
                              />
                              <span className="min-w-0 break-words font-mono text-[11px]">
                                {line}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
                    No planned orders or armed alerts staged — confirm no new
                    GTC orders before bed or stage a trade plan on any ticker.
                  </p>
                )}
              </div>

              <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-2.5">
                {brokerItems.length > 0 ? (
                  <button
                    type="button"
                    data-testid="action-queue-copy-broker-btn"
                    onClick={() => void handleCopyBrokerSheet()}
                    className={cn(
                      "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      copiedBroker
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#161e2e]",
                    )}
                  >
                    {copiedBroker ? (
                      <>
                        <Check className="size-3 shrink-0" aria-hidden />
                        <span>Copied sheet</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3 shrink-0" aria-hidden />
                        <span>{`Copy ${brokerLabel} Sheet`}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <Link
                    href="/profile#trade-journal"
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded text-xs font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                    style={{ color: "var(--al-gold)" }}
                  >
                    <span>Open Journal</span>
                    <ArrowRight className="size-3 shrink-0" aria-hidden />
                  </Link>
                )}

                <button
                  type="button"
                  data-testid="action-queue-step3-btn"
                  aria-pressed={step3Done}
                  onClick={handleToggleStep3}
                  className={cn(
                    "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    step3Done
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
                      : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#161e2e]",
                  )}
                >
                  <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">
                    {step3Done
                      ? "Orders Ready"
                      : brokerItems.length > 0
                        ? "Mark Orders Ready"
                        : "Mark Orders Ready / No New Orders"}
                  </span>
                </button>
              </div>
            </article>
          </div>
        ) : null}

        {/* Calm Compact Quick Bridges (Payday DCA & Private Notebook) */}
        {!collapsed && (hasHoldings || noteCount > 0) ? (
          <div
            data-testid="daily-queue-quick-bridges"
            className="al-print-hide print:hidden flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-3"
          >
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
              Quick Bridges
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {hasHoldings ? (
                <Link
                  href="/portfolio#portfolio-payday-dca"
                  data-testid="daily-queue-payday-link"
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/55 hover:bg-[#fef9eb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e] dark:hover:bg-[#241d0c]"
                >
                  <CalendarCheck2
                    className="size-3 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                  <span>Payday DCA →</span>
                </Link>
              ) : null}

              {noteCount > 0 ? (
                <Link
                  href="/profile#private-notebook"
                  data-testid="daily-queue-notebook-link"
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/55 hover:bg-[#fef9eb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e] dark:hover:bg-[#241d0c]"
                >
                  <NotebookPen
                    className="size-3 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                  <span>{`Notebook (${noteCount}) →`}</span>
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
