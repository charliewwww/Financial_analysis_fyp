"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  QueryClient,
  QueryClientContext,
  useQuery,
} from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Bell,
  BellRing,
  BookmarkPlus,
  Briefcase,
  Calendar,
  Check,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  FileText,
  MessageSquareText,
  NotebookPen,
  Scale,
  ShieldCheck,
  Star,
  X,
  Zap,
} from "lucide-react";

import * as api from "@/lib/api";
import {
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  sanitizeThesisPreview,
  stripInlineMarkupAndSourceTags,
} from "@/lib/citations";
import { playDeskSound } from "@/lib/desk-audio";
import { formatDateTime } from "@/lib/format";
import {
  armTickerPlanAlerts,
  removeLevelAlert,
  upsertSingleLevelAlert,
  useLevelAlerts,
  type LevelAlertDirection,
} from "@/lib/level-alerts-store";
import { marketForTicker } from "@/lib/market-context";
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
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  removeTickerNote,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
  useTickerNote,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  useTradeJournal,
  type TradeJournalCurrencyPrefix,
  type TradeJournalDirection,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";
import type { Signal, SignalCard, WatchlistItem } from "@/types/api";
import { Pill, type PillVariant } from "@/components/primitives";
import { BuyRealityCheckModal } from "@/components/BuyRealityCheckModal";
import { TickerLogo } from "@/components/TickerLogo";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import { buttonVariants } from "@/components/ui/button";

export interface InstantThesisPulseModalProps {
  ticker: string | null;
  companyName?: string | null;
  cards: SignalCard[];
  agentNames?: Map<number, string>;
  tickerQueue?: string[];
  reviewedTickers?: ReadonlySet<string>;
  onToggleReviewed?: (ticker: string) => void;
  onNavigateTicker?: (nextTicker: string) => void;
  onClose: () => void;
}

const INSTANT_PULSE_CATALYST_TTL_MS = 10 * 60 * 1000;
const INSTANT_PULSE_QUOTE_TTL_MS = 2 * 60 * 1000;
const INSTANT_PULSE_GAP_THRESHOLD_PCT = 3.0;
const PULSE_IMMINENT_EARNINGS_DAYS = 14;
const PULSE_IMMINENT_DIVIDEND_DAYS = 14;
const PULSE_UPCOMING_EARNINGS_DAYS = 90;
const PULSE_TRADE_SIZER_STORAGE_KEY = "marketpulse-trade-sizer";
const PULSE_DEFAULT_USD_ACCOUNT = 25_000;
const PULSE_DEFAULT_HKD_ACCOUNT = 250_000;
const PULSE_DEFAULT_RISK_PCT = 1;
const PULSE_LOG_CONFIRM_MS = 2500;

const PULSE_SHORT_MONTHS = [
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

type PulseCatalystItem = api.MarketCatalystItem & {
  upcoming_dividend_date?: string | null;
  upcoming_dividend_label?: string | null;
};

interface InstantPulseCatalystCacheEntry {
  item: PulseCatalystItem | null;
  asOf: Date | null;
  fetchedAt: number;
}

const instantPulseCatalystCache = new Map<
  string,
  InstantPulseCatalystCacheEntry
>();

export function clearInstantPulseCatalystCache(): void {
  instantPulseCatalystCache.clear();
}

function getFreshInstantPulseCatalystEntry(
  ticker: string,
): InstantPulseCatalystCacheEntry | undefined {
  const key = ticker.trim().toUpperCase();
  if (!key) return undefined;
  const entry = instantPulseCatalystCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.fetchedAt > INSTANT_PULSE_CATALYST_TTL_MS) {
    instantPulseCatalystCache.delete(key);
    return undefined;
  }
  return entry;
}

function parsePulseCatalystAsOf(raw: string | null | undefined): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function extractPulseIsoDateKey(
  isoDate: string | null | undefined,
): string | null {
  if (!isoDate || typeof isoDate !== "string") return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function formatPulseShortDate(
  isoDate: string | null | undefined,
): string | null {
  const key = extractPulseIsoDateKey(isoDate);
  if (!key) return null;
  const monthIdx = Number(key.slice(5, 7)) - 1;
  const day = Number(key.slice(8, 10));
  if (
    monthIdx < 0 ||
    monthIdx > 11 ||
    !Number.isFinite(day) ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  return `${PULSE_SHORT_MONTHS[monthIdx]} ${day}`;
}

function diffPulseIsoDays(targetIso: string, todayIso: string): number | null {
  const targetMs = Date.parse(`${targetIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(targetMs) || !Number.isFinite(todayMs)) return null;
  return Math.round((targetMs - todayMs) / (24 * 60 * 60 * 1000));
}

export type InstantPulseCatalystTone = "imminent" | "dividend" | "upcoming";

export interface InstantPulseCatalystPill {
  kind: "earnings" | "dividend";
  tone: InstantPulseCatalystTone;
  days: number;
  dateIso: string;
  label: string;
}

function resolvePulseUpcomingEarnings(
  item: PulseCatalystItem,
  todayIso: string,
): { days: number; dateIso: string } | null {
  const earningsIso = extractPulseIsoDateKey(item.earnings_date);
  if (!earningsIso || earningsIso < todayIso) return null;

  if (
    typeof item.days_to_earnings === "number" &&
    Number.isFinite(item.days_to_earnings)
  ) {
    if (item.days_to_earnings < 0) return null;
    return { days: Math.round(item.days_to_earnings), dateIso: earningsIso };
  }

  const computedDays = diffPulseIsoDays(earningsIso, todayIso);
  if (computedDays == null || computedDays < 0) return null;
  return { days: computedDays, dateIso: earningsIso };
}

function resolvePulseUpcomingDividend(
  item: PulseCatalystItem,
  todayIso: string,
): { prefix: "Ex-Div" | "Div"; days: number; dateIso: string } | null {
  const explicitUpcomingIso = extractPulseIsoDateKey(
    item.upcoming_dividend_date,
  );
  const exDivIso = extractPulseIsoDateKey(item.ex_dividend_date);
  const divIso = extractPulseIsoDateKey(item.dividend_date);

  let chosenDateIso: string | null = null;
  let chosenPrefix: "Ex-Div" | "Div" = "Div";

  if (explicitUpcomingIso && explicitUpcomingIso >= todayIso) {
    chosenDateIso = explicitUpcomingIso;
    const rawLabel = item.upcoming_dividend_label?.trim().toLowerCase() ?? "";
    if (rawLabel === "ex-dividend" || rawLabel === "ex-div") {
      chosenPrefix = "Ex-Div";
    } else if (rawLabel === "dividend" || rawLabel === "div") {
      chosenPrefix = "Div";
    } else if (exDivIso != null && explicitUpcomingIso === exDivIso) {
      chosenPrefix = "Ex-Div";
    } else {
      chosenPrefix = "Div";
    }
  } else {
    const exDivUpcoming = exDivIso != null && exDivIso >= todayIso;
    const divUpcoming = divIso != null && divIso >= todayIso;

    if (exDivUpcoming && divUpcoming) {
      if (exDivIso <= divIso) {
        chosenDateIso = exDivIso;
        chosenPrefix = "Ex-Div";
      } else {
        chosenDateIso = divIso;
        chosenPrefix = "Div";
      }
    } else if (divUpcoming) {
      chosenDateIso = divIso;
      chosenPrefix = "Div";
    } else if (exDivUpcoming) {
      chosenDateIso = exDivIso;
      chosenPrefix = "Ex-Div";
    }
  }

  if (!chosenDateIso) return null;

  if (
    typeof item.days_to_dividend === "number" &&
    Number.isFinite(item.days_to_dividend)
  ) {
    if (item.days_to_dividend < 0) return null;
    return {
      prefix: chosenPrefix,
      days: Math.round(item.days_to_dividend),
      dateIso: chosenDateIso,
    };
  }

  const computedDays = diffPulseIsoDays(chosenDateIso, todayIso);
  if (computedDays == null || computedDays < 0) return null;
  return {
    prefix: chosenPrefix,
    days: computedDays,
    dateIso: chosenDateIso,
  };
}

export function buildInstantPulseCatalystPill(
  item: PulseCatalystItem | null | undefined,
  now?: Date,
): InstantPulseCatalystPill | null {
  if (!item) return null;
  const refDate = now && !Number.isNaN(now.getTime()) ? now : new Date();
  const todayIso = refDate.toISOString().slice(0, 10);

  const earnings = resolvePulseUpcomingEarnings(item, todayIso);
  const dividend = resolvePulseUpcomingDividend(item, todayIso);

  // Priority 1: Imminent Earnings (0 <= days <= 14)
  if (
    earnings &&
    earnings.days >= 0 &&
    earnings.days <= PULSE_IMMINENT_EARNINGS_DAYS
  ) {
    const shortDate = formatPulseShortDate(earnings.dateIso);
    const label =
      earnings.days === 0
        ? "Earnings Today"
        : shortDate
          ? `Earnings in ${earnings.days}d · ${shortDate}`
          : `Earnings in ${earnings.days}d`;
    return {
      kind: "earnings",
      tone: "imminent",
      days: earnings.days,
      dateIso: earnings.dateIso,
      label,
    };
  }

  // Priority 2: Upcoming Dividend (0 <= days <= 14)
  if (
    dividend &&
    dividend.days >= 0 &&
    dividend.days <= PULSE_IMMINENT_DIVIDEND_DAYS
  ) {
    const shortDate = formatPulseShortDate(dividend.dateIso);
    const label =
      dividend.days === 0
        ? shortDate
          ? `${dividend.prefix} ${shortDate} · Today`
          : `${dividend.prefix} Today`
        : shortDate
          ? `${dividend.prefix} ${shortDate} · ${dividend.days}d`
          : `${dividend.prefix} in ${dividend.days}d`;
    return {
      kind: "dividend",
      tone: "dividend",
      days: dividend.days,
      dateIso: dividend.dateIso,
      label,
    };
  }

  // Priority 3: Upcoming Earnings (15 <= days <= 90)
  if (
    earnings &&
    earnings.days > PULSE_IMMINENT_EARNINGS_DAYS &&
    earnings.days <= PULSE_UPCOMING_EARNINGS_DAYS
  ) {
    const shortDate = formatPulseShortDate(earnings.dateIso);
    const label = shortDate
      ? `Earnings ${shortDate} · ${earnings.days}d`
      : `Earnings in ${earnings.days}d`;
    return {
      kind: "earnings",
      tone: "upcoming",
      days: earnings.days,
      dateIso: earnings.dateIso,
      label,
    };
  }

  return null;
}

interface InstantPulseQuoteCacheEntry {
  quotesByTicker: Map<string, number | null>;
  pricesByTicker: Map<string, number | null>;
  fetchedAt: number;
}

const instantPulseQuoteCache = new Map<string, InstantPulseQuoteCacheEntry>();

export function clearInstantPulseQuoteCache(): void {
  instantPulseQuoteCache.clear();
}

function getFreshInstantPulseQuoteEntry(
  marketId: string,
): InstantPulseQuoteCacheEntry | undefined {
  const key = marketId.trim().toLowerCase();
  if (!key) return undefined;
  const entry = instantPulseQuoteCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.fetchedAt > INSTANT_PULSE_QUOTE_TTL_MS) {
    instantPulseQuoteCache.delete(key);
    return undefined;
  }
  return entry;
}

export type InstantPulseMove1dTone = "gap" | "up" | "down" | "flat";

export interface InstantPulseMove1dPill {
  roundedPct: number;
  isGap: boolean;
  tone: InstantPulseMove1dTone;
  label: string;
  title: string;
}

export function buildInstantPulseMove1dPill(
  change1dPct: number | null | undefined,
): InstantPulseMove1dPill | null {
  if (typeof change1dPct !== "number" || !Number.isFinite(change1dPct)) {
    return null;
  }
  const rounded1 =
    (Math.sign(change1dPct) *
      Math.round((Math.abs(change1dPct) + Number.EPSILON) * 10)) /
    10;
  const normalized = Math.abs(rounded1) < 0.05 ? 0 : rounded1;
  const sign = normalized > 0 ? "+" : normalized < 0 ? "-" : "";
  const absFixed = Math.abs(normalized).toFixed(1);
  const isGap = Math.abs(normalized) >= INSTANT_PULSE_GAP_THRESHOLD_PCT;
  const tone: InstantPulseMove1dTone = isGap
    ? "gap"
    : normalized > 0
      ? "up"
      : normalized < 0
        ? "down"
        : "flat";
  const label = isGap ? `Gap ${sign}${absFixed}%` : `1D ${sign}${absFixed}%`;
  const title = isGap
    ? `Overnight gap ${sign}${absFixed}% (>=3.0% threshold)`
    : `1-day move ${sign}${absFixed}%`;
  return {
    roundedPct: normalized,
    isGap,
    tone,
    label,
    title,
  };
}

const DEFAULT_DESK_LABELS: Record<number, string> = {
  1: "Supply Chain",
  2: "Value",
  3: "Momentum",
  4: "Risk",
};

const DESK_SORT_ORDER: Record<string, number> = {
  "Supply Chain": 0,
  Value: 1,
  Momentum: 2,
  Risk: 3,
};

const TICKER_COMPANY_FALLBACK: Record<string, string> = {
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

const TOP_PEER_MAP: Record<string, string> = {
  // US Semiconductors & AI
  NVDA: "TSM",
  TSM: "NVDA",
  AMD: "NVDA",
  AVGO: "NVDA",
  INTC: "AMD",
  ASML: "TSM",
  MU: "NVDA",
  // US Mega-Cap Cloud / Tech
  MSFT: "AMZN",
  AAPL: "MSFT",
  AMZN: "MSFT",
  GOOGL: "META",
  GOOG: "META",
  META: "GOOGL",
  TSLA: "NVDA",
  NFLX: "META",
  // US Healthcare & Financials
  LLY: "NVDA",
  JPM: "0005.HK",
  // HKEX Internet / AI / Semis / Financials
  "0700.HK": "9988.HK",
  "9988.HK": "0700.HK",
  "1299.HK": "0005.HK",
  "0005.HK": "1299.HK",
  "3690.HK": "0700.HK",
  "9618.HK": "9988.HK",
  "1810.HK": "0700.HK",
  "0981.HK": "TSM",
  "9888.HK": "0700.HK",
  "9999.HK": "0700.HK",
  "1211.HK": "TSLA",
  "2318.HK": "1299.HK",
  "0388.HK": "0005.HK",
  "1398.HK": "0005.HK",
  "0941.HK": "0700.HK",
};

export function resolveInstantBriefComparePeer(
  ticker: string,
  tickerQueue?: readonly string[],
): string {
  const sym = ticker.trim().toUpperCase();
  const mapped = TOP_PEER_MAP[sym];
  if (mapped && mapped !== sym) return mapped;

  if (tickerQueue && tickerQueue.length > 1) {
    const normalized = tickerQueue
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
    const idx = normalized.indexOf(sym);
    if (idx >= 0) {
      for (let offset = 1; offset < normalized.length; offset += 1) {
        const candidate = normalized[(idx + offset) % normalized.length];
        if (candidate && candidate !== sym) return candidate;
      }
    }
    const firstDistinct = normalized.find((item) => item !== sym);
    if (firstDistinct) return firstDistinct;
  }

  if (marketForTicker(sym) === "hk") {
    return sym === "0700.HK" ? "9988.HK" : "0700.HK";
  }
  return sym === "NVDA" ? "TSM" : "NVDA";
}

function canonicalizePulseCompareTicker(raw: string): string {
  const normalized = normalizePortfolioTicker(raw);
  if (!normalized) return "";
  const hkNumericMatch = /^(\d{1,5})(?:\.HK)?$/.exec(normalized);
  if (hkNumericMatch) {
    const num = Number.parseInt(hkNumericMatch[1], 10);
    if (Number.isFinite(num) && num > 0 && num <= 99999) {
      const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
      return `${padded}.HK`;
    }
  }
  return normalized;
}

function resolvePulsePersonalComparePeer(
  normalizedTicker: string,
  holdings: readonly PortfolioHolding[],
  pinnedTickers: readonly string[],
): string | null {
  const canonicalSelf = canonicalizePulseCompareTicker(normalizedTicker);
  if (!canonicalSelf) return null;

  for (const holding of holdings) {
    if (
      !(
        typeof holding.shares === "number" &&
        Number.isFinite(holding.shares) &&
        holding.shares > 0
      )
    ) {
      continue;
    }
    const normalized = normalizePortfolioTicker(holding.ticker);
    const candidate = normalized
      ? canonicalizePulseCompareTicker(normalized)
      : "";
    if (candidate && candidate !== canonicalSelf) {
      return candidate;
    }
  }

  for (const pinned of pinnedTickers) {
    const normalized = normalizePinnedTicker(pinned);
    const candidate = normalized
      ? canonicalizePulseCompareTicker(normalized)
      : "";
    if (candidate && candidate !== canonicalSelf) {
      return candidate;
    }
  }

  return null;
}

export interface NextUnreviewedTickerResult {
  nextTicker: string | null;
  remainingUnreviewedCount: number;
}

export function findNextUnreviewedTicker(
  queue: readonly string[],
  currentTicker: string,
  reviewed: ReadonlySet<string> | undefined,
): NextUnreviewedTickerResult {
  const normalizedQueue: string[] = [];
  const seen = new Set<string>();
  for (const item of queue) {
    const sym = item.trim().toUpperCase();
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    normalizedQueue.push(sym);
  }

  const normalizedCurrent = currentTicker.trim().toUpperCase();
  const normalizedReviewed = new Set<string>();
  if (reviewed) {
    for (const sym of reviewed) {
      const cleaned = sym.trim().toUpperCase();
      if (cleaned) normalizedReviewed.add(cleaned);
    }
  }

  let remainingUnreviewedCount = 0;
  for (const sym of normalizedQueue) {
    if (!normalizedReviewed.has(sym)) {
      remainingUnreviewedCount += 1;
    }
  }

  if (normalizedQueue.length === 0) {
    return { nextTicker: null, remainingUnreviewedCount: 0 };
  }

  const currentIndex = normalizedCurrent
    ? normalizedQueue.indexOf(normalizedCurrent)
    : -1;

  let nextTicker: string | null = null;
  if (currentIndex >= 0) {
    for (let offset = 1; offset < normalizedQueue.length; offset += 1) {
      const candidate =
        normalizedQueue[(currentIndex + offset) % normalizedQueue.length];
      if (
        candidate &&
        candidate !== normalizedCurrent &&
        !normalizedReviewed.has(candidate)
      ) {
        nextTicker = candidate;
        break;
      }
    }
  } else {
    for (const candidate of normalizedQueue) {
      if (
        candidate !== normalizedCurrent &&
        !normalizedReviewed.has(candidate)
      ) {
        nextTicker = candidate;
        break;
      }
    }
  }

  return { nextTicker, remainingUnreviewedCount };
}

function isEditableKeyboardTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  const htmlEl = el as HTMLElement;
  if (htmlEl.isContentEditable) return true;
  const ce = htmlEl.getAttribute?.("contenteditable");
  return ce === "" || ce === "true" || ce === "plaintext-only";
}

/**
 * Calm editorial signal palette:
 * Subtle emerald/crimson reserved strictly for BULLISH / BEARISH directional signals;
 * NEUTRAL stays calm neutral slate.
 */
const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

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

function statedConviction(card: SignalCard): number | null {
  if (
    card.conviction_stated === false ||
    typeof card.conviction !== "number" ||
    !Number.isFinite(card.conviction)
  ) {
    return null;
  }
  return card.conviction;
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
  const convA = statedConviction(a) ?? -1;
  const convB = statedConviction(b) ?? -1;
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

export interface BriefPriceLevelsView {
  currency: "USD" | "HKD";
  spot: number;
  spotLabel: string;
  sma20?: number | null;
  sma50?: number | null;
  stop: number | null;
  stopPriceLabel: string | null;
  stopDeltaLabel: string | null;
  resistance: number | null;
  resistancePriceLabel: string | null;
  resistanceDeltaLabel: string | null;
  spotRR: number | null;
  spotRRLabel: string;
  spotRRTone: "emerald" | "neutral" | "amber" | "muted";
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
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

function normalizeCardTelemetry(card: SignalCard): SignalCard {
  const extended = card as SignalCardWithRawState;
  const hasPriceRows =
    (Array.isArray(card.price_snapshot) && card.price_snapshot.length > 0) ||
    (Array.isArray(extended.prices_snapshot) &&
      extended.prices_snapshot.length > 0);
  const hasTechRows =
    (Array.isArray(card.technical_snapshot) &&
      card.technical_snapshot.length > 0) ||
    (Array.isArray(extended.technicals_snapshot) &&
      extended.technicals_snapshot.length > 0);

  if (hasPriceRows && hasTechRows) return card;

  const rawState = parseRawPipelineState(extended.raw_pipeline_state);
  if (!rawState) return card;

  return {
    ...card,
    price_snapshot: hasPriceRows ? card.price_snapshot : rawState.prices,
    technical_snapshot: hasTechRows
      ? card.technical_snapshot
      : rawState.technicals,
  };
}

const NEWER_RUN_THRESHOLD_MS = 10 * 60 * 1000;
const SESSION_COMPAT_WINDOW_MS = 6 * 60 * 60 * 1000;
const SNAPSHOT_COMPAT_SPOT_DRIFT = 0.03;

function telemetryRichnessScore(card: SignalCard | null | undefined): number {
  if (!card) return 0;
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

function cardHasSnapshotTelemetry(card: SignalCard | null | undefined): boolean {
  return telemetryRichnessScore(card) > 0;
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

function selectBriefHydrationCard(
  cards: readonly SignalCard[],
  leadCard: SignalCard | null,
): SignalCard | null {
  if (!leadCard) return cards[0] ?? null;
  let newestCard = leadCard;
  let newestMs = Date.parse(leadCard.created_at);

  for (const candidate of cards) {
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
    return newestCard;
  }

  return leadCard;
}

interface SnapshotTelemetryEntry {
  card: SignalCard;
  score: number;
  createdAtMs: number;
  index: number;
  levels: ExtractedPriceLevels;
}

function orderSnapshotTelemetryEntries(
  cards: readonly SignalCard[],
): SnapshotTelemetryEntry[] {
  const snapshotEntries: SnapshotTelemetryEntry[] = [];
  const otherEntries: SnapshotTelemetryEntry[] = [];

  for (let index = 0; index < cards.length; index += 1) {
    const card = normalizeCardTelemetry(cards[index]);
    const score = telemetryRichnessScore(card);
    const createdAtMs = Date.parse(card.created_at);
    const levels = extractPriceLevels(card);
    const entry: SnapshotTelemetryEntry = {
      card,
      score,
      createdAtMs,
      index,
      levels,
    };
    if (score > 0) snapshotEntries.push(entry);
    else otherEntries.push(entry);
  }

  if (snapshotEntries.length > 1) {
    // Identify the newest snapshot timestamp so cross-run cards (>10m older)
    // never overwrite a fresh live price/technical snapshot regardless of conviction.
    const spotSnapshots = snapshotEntries.filter((entry) =>
      isPositiveFinite(entry.levels.spotPrice),
    );
    const anchorPool =
      spotSnapshots.length > 0 ? spotSnapshots : snapshotEntries;
    let freshestMs = Number.NEGATIVE_INFINITY;
    for (const entry of anchorPool) {
      if (Number.isFinite(entry.createdAtMs) && entry.createdAtMs > freshestMs) {
        freshestMs = entry.createdAtMs;
      }
    }

    const hasFiniteFreshest = Number.isFinite(freshestMs);
    const isInFreshestRun = (entry: SnapshotTelemetryEntry): boolean => {
      if (!hasFiniteFreshest || !Number.isFinite(entry.createdAtMs)) return true;
      return Math.abs(freshestMs - entry.createdAtMs) <= NEWER_RUN_THRESHOLD_MS;
    };

    snapshotEntries.sort((a, b) => {
      const aFresh = isInFreshestRun(a);
      const bFresh = isInFreshestRun(b);
      if (aFresh !== bFresh) return aFresh ? -1 : 1;

      if (aFresh && bFresh) {
        if (b.score !== a.score) return b.score - a.score;
        if (
          Number.isFinite(a.createdAtMs) &&
          Number.isFinite(b.createdAtMs) &&
          b.createdAtMs !== a.createdAtMs
        ) {
          return b.createdAtMs - a.createdAtMs;
        }
        if (b.card.id !== a.card.id) return b.card.id - a.card.id;
        return a.index - b.index;
      }

      if (
        Number.isFinite(a.createdAtMs) &&
        Number.isFinite(b.createdAtMs) &&
        b.createdAtMs !== a.createdAtMs
      ) {
        return b.createdAtMs - a.createdAtMs;
      }
      if (b.score !== a.score) return b.score - a.score;
      if (b.card.id !== a.card.id) return b.card.id - a.card.id;
      return a.index - b.index;
    });
  }

  return [...snapshotEntries, ...otherEntries];
}

function formatBriefPrice(value: number, currency: "USD" | "HKD"): string {
  const prefix = currency === "HKD" ? "HK$" : "$";
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatSignedDeltaPct(pct: number): string {
  if (!Number.isFinite(pct)) return "0.0%";
  const rounded = Math.round(pct * 10) / 10;
  if (Math.abs(rounded) < 0.05) return "0.0%";
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}%`;
}

function formatPulseUnrealizedPct(
  spot: number | null | undefined,
  avgCost: number,
): { label: string; polarity: "positive" | "negative" | "flat" } | null {
  if (!isPositiveFinite(spot) || !isPositiveFinite(avgCost)) {
    return null;
  }
  const rawPct = ((spot - avgCost) / avgCost) * 100;
  const rounded = Math.round((rawPct + Number.EPSILON) * 10) / 10;
  const normalized = Math.abs(rounded) < 0.05 ? 0 : rounded;
  if (normalized > 0) {
    return { label: `+${normalized.toFixed(1)}%`, polarity: "positive" };
  }
  if (normalized < 0) {
    return {
      label: `-${Math.abs(normalized).toFixed(1)}%`,
      polarity: "negative",
    };
  }
  return { label: "0.0%", polarity: "flat" };
}

function buildBriefPriceLevels(
  cards: SignalCard[],
  ticker: string,
): BriefPriceLevelsView | null {
  const entries = orderSnapshotTelemetryEntries(cards);
  const snapshotAnchor =
    entries.find(
      (entry) => entry.score > 0 && isPositiveFinite(entry.levels.spotPrice),
    ) ?? null;
  if (!snapshotAnchor) return null;

  const anchorSpot = snapshotAnchor.levels.spotPrice;
  if (!isPositiveFinite(anchorSpot)) return null;
  const anchorMs = snapshotAnchor.createdAtMs;

  const merged: ExtractedPriceLevels = {
    currency: ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD",
    spotPrice: anchorSpot,
    sma20: null,
    sma50: null,
    supportPrice: null,
    resistancePrice: null,
    invalidationPrice: null,
    week52Low: null,
    week52High: null,
  };

  if (snapshotAnchor.levels.currency === "HKD") merged.currency = "HKD";
  if (isPositiveFinite(snapshotAnchor.levels.sma20)) {
    merged.sma20 = snapshotAnchor.levels.sma20;
  }
  if (isPositiveFinite(snapshotAnchor.levels.sma50)) {
    merged.sma50 = snapshotAnchor.levels.sma50;
  }
  if (isPositiveFinite(snapshotAnchor.levels.supportPrice)) {
    merged.supportPrice = snapshotAnchor.levels.supportPrice;
  }
  if (isPositiveFinite(snapshotAnchor.levels.invalidationPrice)) {
    merged.invalidationPrice = snapshotAnchor.levels.invalidationPrice;
  }
  if (isPositiveFinite(snapshotAnchor.levels.resistancePrice)) {
    merged.resistancePrice = snapshotAnchor.levels.resistancePrice;
  }

  for (const entry of entries) {
    if (entry === snapshotAnchor) continue;
    const { levels } = entry;
    if (
      isPositiveFinite(levels.spotPrice) &&
      !isCompatibleSpot(anchorSpot, levels.spotPrice)
    ) {
      continue;
    }
    if (!isCompatibleCardTime(anchorMs, entry.createdAtMs)) {
      continue;
    }
    if (levels.currency === "HKD") merged.currency = "HKD";
    if (merged.sma20 == null && isPositiveFinite(levels.sma20)) {
      merged.sma20 = levels.sma20;
    }
    if (merged.sma50 == null && isPositiveFinite(levels.sma50)) {
      merged.sma50 = levels.sma50;
    }
    if (
      merged.supportPrice == null &&
      isPositiveFinite(levels.supportPrice) &&
      levels.supportPrice < anchorSpot
    ) {
      merged.supportPrice = levels.supportPrice;
    }
    if (
      merged.invalidationPrice == null &&
      isPositiveFinite(levels.invalidationPrice)
    ) {
      merged.invalidationPrice = levels.invalidationPrice;
    }
    if (
      merged.resistancePrice == null &&
      isPositiveFinite(levels.resistancePrice) &&
      levels.resistancePrice > anchorSpot
    ) {
      merged.resistancePrice = levels.resistancePrice;
    }
  }

  const spot = merged.spotPrice;
  if (!isPositiveFinite(spot)) return null;

  const stop =
    (isPositiveFinite(merged.supportPrice) && merged.supportPrice < spot
      ? merged.supportPrice
      : null) ??
    (isPositiveFinite(merged.invalidationPrice) &&
    merged.invalidationPrice < spot
      ? merged.invalidationPrice
      : null) ??
    (isPositiveFinite(merged.sma50) && merged.sma50 < spot
      ? merged.sma50
      : null) ??
    (isPositiveFinite(merged.supportPrice) ? merged.supportPrice : null) ??
    (isPositiveFinite(merged.invalidationPrice)
      ? merged.invalidationPrice
      : null);

  const resistance =
    (isPositiveFinite(merged.resistancePrice) && merged.resistancePrice > spot
      ? merged.resistancePrice
      : null) ??
    (isPositiveFinite(merged.resistancePrice) ? merged.resistancePrice : null);

  // Require at least one concrete technical boundary so we never flash an empty shell.
  if (stop == null && resistance == null) return null;

  const stopPct = stop != null ? ((stop - spot) / spot) * 100 : null;
  const resistancePct =
    resistance != null ? ((resistance - spot) / spot) * 100 : null;

  let spotRR: number | null = null;
  if (
    stop != null &&
    resistance != null &&
    spot > stop &&
    resistance > spot
  ) {
    const risk = spot - stop;
    const reward = resistance - spot;
    const rawRatio = risk > 0 ? reward / risk : NaN;
    if (Number.isFinite(rawRatio) && rawRatio > 0) {
      spotRR = rawRatio;
    }
  }

  const spotRRTone: BriefPriceLevelsView["spotRRTone"] =
    spotRR == null
      ? "muted"
      : spotRR >= 2.0
        ? "emerald"
        : spotRR >= 1.2
          ? "neutral"
          : "amber";

  return {
    currency: merged.currency,
    spot,
    spotLabel: formatBriefPrice(spot, merged.currency),
    sma20: merged.sma20,
    sma50: merged.sma50,
    stop,
    stopPriceLabel:
      stop != null ? formatBriefPrice(stop, merged.currency) : null,
    stopDeltaLabel:
      stopPct != null && Number.isFinite(stopPct)
        ? formatSignedDeltaPct(stopPct)
        : null,
    resistance,
    resistancePriceLabel:
      resistance != null ? formatBriefPrice(resistance, merged.currency) : null,
    resistanceDeltaLabel:
      resistancePct != null && Number.isFinite(resistancePct)
        ? formatSignedDeltaPct(resistancePct)
        : null,
    spotRR,
    spotRRLabel: spotRR != null ? `${spotRR.toFixed(1)}:1` : "—",
    spotRRTone,
  };
}

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function extractCardSnapshotChange1dPct(
  card: SignalCard,
  targetTicker: string,
): number | null {
  const normalized = normalizeCardTelemetry(card) as SignalCardWithRawState;
  const rows =
    Array.isArray(normalized.price_snapshot) &&
    normalized.price_snapshot.length > 0
      ? normalized.price_snapshot
      : Array.isArray(normalized.prices_snapshot) &&
          normalized.prices_snapshot.length > 0
        ? normalized.prices_snapshot
        : null;
  if (!rows) return null;

  const exactRow = rows.find((row) => {
    if (!row || typeof row !== "object") return false;
    const rawSym =
      typeof row.ticker === "string"
        ? row.ticker
        : typeof row.symbol === "string"
          ? row.symbol
          : "";
    return rawSym.trim().toUpperCase() === targetTicker;
  });

  const candidateRow =
    exactRow ??
    (() => {
      const first = rows[0];
      if (!first || typeof first !== "object") return null;
      const rawSym =
        typeof first.ticker === "string"
          ? first.ticker
          : typeof first.symbol === "string"
            ? first.symbol
            : "";
      const firstTicker = rawSym.trim().toUpperCase();
      return !firstTicker || firstTicker === targetTicker ? first : null;
    })();

  if (!candidateRow) return null;
  return parseFiniteNumber(candidateRow.change_1d_pct);
}

function extractFallbackPulseChange1dPct(
  cards: readonly SignalCard[],
  ticker: string,
): number | null {
  const target = ticker.trim().toUpperCase();
  if (!target || cards.length === 0) return null;

  const matching = cards
    .filter((card) => {
      const sym = card.ticker?.trim().toUpperCase();
      return !sym || sym === target;
    })
    .sort((a, b) => {
      const tA = Date.parse(a.created_at);
      const tB = Date.parse(b.created_at);
      if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
        return tB - tA;
      }
      return b.id - a.id;
    });

  if (matching.length === 0) return null;

  const anchorCard = matching.find((card) => {
    const normalized = normalizeCardTelemetry(card) as SignalCardWithRawState;
    return (
      (Array.isArray(normalized.price_snapshot) &&
        normalized.price_snapshot.length > 0) ||
      (Array.isArray(normalized.prices_snapshot) &&
        normalized.prices_snapshot.length > 0)
    );
  });

  if (!anchorCard) return null;

  const anchorMs = Date.parse(anchorCard.created_at);
  const anchorLevels = extractPriceLevels(normalizeCardTelemetry(anchorCard));
  const anchorSpot = isPositiveFinite(anchorLevels.spotPrice)
    ? anchorLevels.spotPrice
    : null;

  for (const card of matching) {
    const cardMs = Date.parse(card.created_at);
    if (
      Number.isFinite(anchorMs) &&
      Number.isFinite(cardMs) &&
      anchorMs - cardMs > NEWER_RUN_THRESHOLD_MS
    ) {
      break;
    }
    if (anchorSpot != null) {
      const cardLevels = extractPriceLevels(normalizeCardTelemetry(card));
      if (
        isPositiveFinite(cardLevels.spotPrice) &&
        !isCompatibleSpot(anchorSpot, cardLevels.spotPrice)
      ) {
        continue;
      }
    }
    const pct = extractCardSnapshotChange1dPct(card, target);
    if (pct != null) return pct;
  }

  return null;
}

export interface PulseTradeSizerPrefs {
  accountUsd?: number | null;
  accountHkd?: number | null;
  riskPct?: number | null;
  accountSize?: number | null;
}

export interface PulseTradePlanDraftInput {
  ticker: string;
  companyName?: string | null;
  consensusSignal?: Signal | string | null;
  priceLevels:
    | Pick<BriefPriceLevelsView, "spot" | "stop" | "resistance">
    | {
        spot?: number | null;
        stop?: number | null;
        resistance?: number | null;
        spotRR?: number | null;
        currency?: "USD" | "HKD";
      }
    | null
    | undefined;
  savedPrefs?: PulseTradeSizerPrefs | null;
}

export interface PulseTradePlanDraft {
  ticker: string;
  companyName: string | null;
  direction: TradeJournalDirection;
  stance: Signal;
  currency: "USD" | "HKD";
  currencyPrefix: TradeJournalCurrencyPrefix;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number | null;
  plannedRr: number | null;
  riskPerShare: number;
  accountSize: number;
  riskPct: number;
  actualRiskPct: number;
  maxRiskAmount: number;
  boardLotSize: number | null;
  lots: number | null;
  shares: number;
  notional: number;
  riskAmount: number;
  sizeLabel: string;
  note: string;
}

export function readPulseTradeSizerPrefs(): {
  accountUsd: number;
  accountHkd: number;
  riskPct: number;
} {
  const defaults = {
    accountUsd: PULSE_DEFAULT_USD_ACCOUNT,
    accountHkd: PULSE_DEFAULT_HKD_ACCOUNT,
    riskPct: PULSE_DEFAULT_RISK_PCT,
  };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(PULSE_TRADE_SIZER_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as PulseTradeSizerPrefs;
    const accountUsd = isPositiveFinite(parsed.accountUsd)
      ? parsed.accountUsd
      : isPositiveFinite(parsed.accountSize)
        ? parsed.accountSize
        : defaults.accountUsd;
    const accountHkd = isPositiveFinite(parsed.accountHkd)
      ? parsed.accountHkd
      : defaults.accountHkd;
    const riskPct =
      isPositiveFinite(parsed.riskPct) && parsed.riskPct <= 100
        ? parsed.riskPct
        : defaults.riskPct;
    return { accountUsd, accountHkd, riskPct };
  } catch {
    return defaults;
  }
}

export function computePulseTradePlanDraft(
  input: PulseTradePlanDraftInput,
): PulseTradePlanDraft | null {
  const normalizedTicker = input.ticker.trim().toUpperCase();
  if (!normalizedTicker || !input.priceLevels) return null;

  const rawSpot = input.priceLevels.spot;
  const rawStop = input.priceLevels.stop;
  if (!isPositiveFinite(rawSpot) || !isPositiveFinite(rawStop)) return null;

  const entryPrice = round2(rawSpot);
  const stopPrice = round2(rawStop);
  if (
    !isPositiveFinite(entryPrice) ||
    !isPositiveFinite(stopPrice) ||
    entryPrice === stopPrice
  ) {
    return null;
  }

  const riskPerShare = round2(Math.abs(entryPrice - stopPrice));
  if (!isPositiveFinite(riskPerShare)) return null;

  const direction: TradeJournalDirection =
    stopPrice > entryPrice ? "SHORT" : "LONG";
  const stance = normalizeSignal(input.consensusSignal);
  const isHk = marketForTicker(normalizedTicker) === "hk";
  const currency: "USD" | "HKD" = isHk ? "HKD" : "USD";
  const currencyPrefix: TradeJournalCurrencyPrefix = isHk ? "HK$" : "$";
  const boardLotSize = isHk
    ? (getHkexBoardLotSize(normalizedTicker) ?? 100)
    : null;

  const stored =
    input.savedPrefs !== undefined ? null : readPulseTradeSizerPrefs();
  const accountUsd = isPositiveFinite(input.savedPrefs?.accountUsd)
    ? input.savedPrefs.accountUsd
    : isPositiveFinite(input.savedPrefs?.accountSize)
      ? input.savedPrefs.accountSize
      : (stored?.accountUsd ?? PULSE_DEFAULT_USD_ACCOUNT);
  const accountHkd = isPositiveFinite(input.savedPrefs?.accountHkd)
    ? input.savedPrefs.accountHkd
    : (stored?.accountHkd ?? PULSE_DEFAULT_HKD_ACCOUNT);
  const riskPct =
    isPositiveFinite(input.savedPrefs?.riskPct) &&
    input.savedPrefs.riskPct <= 100
      ? input.savedPrefs.riskPct
      : (stored?.riskPct ?? PULSE_DEFAULT_RISK_PCT);

  const accountSize = isHk ? accountHkd : accountUsd;
  const maxRiskAmount = round2(accountSize * (riskPct / 100));
  const rawShares = Math.floor(maxRiskAmount / riskPerShare);
  const maxAffordableShares = Math.floor(accountSize / entryPrice);

  let shares: number;
  let lots: number | null;
  if (boardLotSize != null) {
    const riskLots = Math.floor(rawShares / boardLotSize);
    const maxAffordableLots = Math.floor(maxAffordableShares / boardLotSize);
    const sizedLots = Math.min(riskLots, maxAffordableLots);
    lots = Math.max(1, sizedLots);
    shares = lots * boardLotSize;
  } else {
    lots = null;
    const cappedShares =
      maxAffordableShares > 0
        ? Math.min(rawShares, maxAffordableShares)
        : rawShares;
    shares = Math.max(1, cappedShares);
  }

  const rawResistance = input.priceLevels.resistance;
  let targetPrice: number | null = null;
  if (isPositiveFinite(rawResistance)) {
    const roundedTarget = round2(rawResistance);
    if (
      (direction === "LONG" && roundedTarget > entryPrice) ||
      (direction === "SHORT" && roundedTarget < entryPrice)
    ) {
      targetPrice = roundedTarget;
    }
  }

  const plannedRr =
    targetPrice != null
      ? round2(Math.abs(targetPrice - entryPrice) / riskPerShare)
      : null;

  const notional = round2(shares * entryPrice);
  const riskAmount = round2(shares * riskPerShare);
  const actualRiskPct =
    accountSize > 0 ? round2((riskAmount / accountSize) * 100) : round2(riskPct);

  const sizeLabel =
    boardLotSize != null && lots != null
      ? `${shares.toLocaleString("en-US")} sh (${lots.toLocaleString("en-US")} ${lots === 1 ? "lot" : "lots"})`
      : `${shares.toLocaleString("en-US")} ${shares === 1 ? "share" : "shares"}`;

  const resolvedCompanyName =
    input.companyName?.trim() ||
    TICKER_COMPANY_FALLBACK[normalizedTicker] ||
    null;

  const noteParts: string[] = [
    "30s Brief",
    `Spot ${formatBriefPrice(entryPrice, currency)}`,
    `Stop ${formatBriefPrice(stopPrice, currency)}`,
  ];
  if (targetPrice != null) {
    noteParts.push(
      plannedRr != null
        ? `Target ${formatBriefPrice(targetPrice, currency)} (${plannedRr.toFixed(1)}:1 R:R)`
        : `Target ${formatBriefPrice(targetPrice, currency)}`,
    );
  }

  return {
    ticker: normalizedTicker,
    companyName: resolvedCompanyName,
    direction,
    stance,
    currency,
    currencyPrefix,
    entryPrice,
    stopPrice,
    targetPrice,
    plannedRr,
    riskPerShare,
    accountSize,
    riskPct: round2(riskPct),
    actualRiskPct,
    maxRiskAmount,
    boardLotSize,
    lots,
    shares,
    notional,
    riskAmount,
    sizeLabel,
    note: noteParts.join(" · "),
  };
}

export function formatInstantBriefClipboardText(input: {
  ticker: string;
  consensusSignal: Signal;
  deskSplit: string;
  avgEvidencePct: number | null;
  priceLevels: BriefPriceLevelsView | null;
  coreThesis: string;
  keyCatalyst: string;
  invalidationRisk: string;
  deskRows: Array<{
    deskLabel: string;
    signal: Signal;
    convictionLabel: string;
    evidenceLabel: string;
    oneLine: string;
  }>;
}): string {
  const headlineMeta = [
    input.consensusSignal,
    input.deskSplit,
    input.avgEvidencePct != null ? `${input.avgEvidencePct}% evidence` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const lines: string[] = [
    `MarketPulse 30s Brief · ${input.ticker} (${headlineMeta})`,
  ];

  if (input.priceLevels) {
    const levelParts: string[] = [`Spot ${input.priceLevels.spotLabel}`];
    if (input.priceLevels.stopPriceLabel) {
      levelParts.push(
        input.priceLevels.stopDeltaLabel
          ? `Stop / Support ${input.priceLevels.stopPriceLabel} (${input.priceLevels.stopDeltaLabel})`
          : `Stop / Support ${input.priceLevels.stopPriceLabel}`,
      );
    }
    if (input.priceLevels.resistancePriceLabel) {
      levelParts.push(
        input.priceLevels.resistanceDeltaLabel
          ? `Resistance ${input.priceLevels.resistancePriceLabel} (${input.priceLevels.resistanceDeltaLabel})`
          : `Resistance ${input.priceLevels.resistancePriceLabel}`,
      );
    }
    if (input.priceLevels.spotRR != null) {
      levelParts.push(`Spot R:R ${input.priceLevels.spotRRLabel}`);
    }
    lines.push(`Key Price Levels: ${levelParts.join(" | ")}`);
  }

  lines.push("");
  lines.push(`Core Thesis: ${input.coreThesis}`);
  lines.push(`Key Catalyst: ${input.keyCatalyst}`);
  lines.push(`Invalidation: ${input.invalidationRisk}`);

  if (input.deskRows.length > 0) {
    lines.push("");
    lines.push("4-Desk Votes:");
    for (const row of input.deskRows) {
      const readSuffix = row.oneLine ? ` — ${row.oneLine}` : "";
      lines.push(
        `- ${row.deskLabel}: ${row.signal} (${row.convictionLabel} · ${row.evidenceLabel})${readSuffix}`,
      );
    }
  }

  return lines.join("\n");
}

const PULSE_ASK_HEADLINE_MAX_LENGTH = 120;

const PULSE_METADATA_FIELD_PATTERN =
  "(?:ticker|symbol|company|stock|signal|verdict|action|posture|conviction|horizon|price|date|analyst|author|source|report|sector|role|objective|rating|confidence|market|exchange|currency)";

const PULSE_LEADING_FIELD_PREFIX_RE = new RegExp(
  `^${PULSE_METADATA_FIELD_PATTERN}\\s*[:=]\\s*[^—–|;·\\n]{1,40}?(?:\\s*[—–|;·]\\s*|\\s+-\\s+|:\\s+)`,
  "i",
);

const PULSE_LEADING_SECTION_PREFIX_RE =
  /^(?:analysis|thesis|summary|overview|headline|one[- ]line|takeaway|conclusion|rationale)\s*(?:[:=–—]\s*|\s+-\s+)/i;

const PULSE_EXTRA_METADATA_STUB_RE =
  /^(?:action|analysis)\s*(?:[:=–—]\s*|\s+-\s+|\s*-\s+)(?:(?:[^.!?\n]|\.(?=\S)){0,40}\.?)$/i;

const PULSE_BARE_EXTRA_LABEL_RE =
  /^(?:action|analysis|overview|headline|one[- ]line|takeaway|conclusion|rationale)\s*[:=\-–—]?$/i;

function sanitizePulsePreviewLine(line: string): string {
  let current = stripInlineMarkupAndSourceTags(
    line
      .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/|#)[^)]+\)/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\s*(?<!\[)\[S?\d{1,2}\](?!\()/gi, ""),
  )
    .replace(/^\s*(?:#{1,6}\s+|>\s+|[-*•–—]\s+)+/, "")
    .trim();

  for (let pass = 0; pass < 4 && current; pass += 1) {
    const afterField = current.replace(PULSE_LEADING_FIELD_PREFIX_RE, "").trim();
    if (afterField !== current) {
      current = afterField.replace(/^(?:\s*[—–|;·:]\s*|\s*-\s+)+/, "").trim();
      continue;
    }
    const afterSection = current
      .replace(PULSE_LEADING_SECTION_PREFIX_RE, "")
      .trim();
    if (afterSection !== current) {
      current = afterSection
        .replace(/^(?:\s*[—–|;·:]\s*|\s*-\s+)+/, "")
        .trim();
      continue;
    }
    break;
  }

  if (
    !current ||
    PULSE_EXTRA_METADATA_STUB_RE.test(current) ||
    PULSE_BARE_EXTRA_LABEL_RE.test(current)
  ) {
    return "";
  }
  return sanitizeThesisPreview(current);
}

function sanitizePulsePreview(
  primary: string | null | undefined,
  ...fallbacks: Array<string | null | undefined>
): string {
  for (const candidate of [primary, ...fallbacks]) {
    if (!candidate) continue;
    const cleanedLines = candidate
      .split(/\r?\n/)
      .map((line) => sanitizePulsePreviewLine(line))
      .filter(Boolean);
    if (cleanedLines.length > 0) {
      const cleaned = sanitizeThesisPreview(cleanedLines.join(" "));
      if (cleaned) return cleaned;
    }
  }
  return "";
}

export function buildPulseAskChatPrompt(input: {
  ticker: string;
  consensusSignal?: string | null;
  headline?: string | null;
}): string {
  const rawTicker = typeof input.ticker === "string" ? input.ticker : "";
  const ticker =
    canonicalizePulseCompareTicker(rawTicker) ||
    rawTicker.trim().toUpperCase();
  if (!ticker) return "";

  const signal = normalizeSignal(input.consensusSignal);
  const basePrompt = `Challenge the ${signal} thesis on ${ticker}: what single catalyst validates entry today and what invalidation level kills the setup?`;

  const cleanHeadline = sanitizePulsePreview(input.headline ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleanHeadline) {
    return basePrompt;
  }

  const boundedHeadline =
    cleanHeadline.length <= PULSE_ASK_HEADLINE_MAX_LENGTH
      ? cleanHeadline
      : `${cleanHeadline.slice(0, PULSE_ASK_HEADLINE_MAX_LENGTH - 1).trimEnd()}…`;

  return `${basePrompt} Context: ${boundedHeadline}`;
}

function shortDeskLabel(
  agentId: number | null,
  agentNames: Map<number, string> | undefined,
  fallbackIndex: number,
): string {
  const rawName = agentId != null ? agentNames?.get(agentId) : undefined;
  if (rawName && rawName.trim()) {
    const trimmed = rawName.trim();
    const lower = trimmed.toLowerCase();
    if (lower.includes("supply")) return "Supply Chain";
    if (lower.includes("value")) return "Value";
    if (lower.includes("momentum")) return "Momentum";
    if (lower.includes("risk")) return "Risk";
    return trimmed.replace(/\s+analyst$/i, "");
  }
  if (agentId != null) {
    return DEFAULT_DESK_LABELS[agentId] ?? `Desk #${agentId}`;
  }
  return `Desk ${fallbackIndex + 1}`;
}

function getWatchlistApiMethod<
  K extends "fetchWatchlist" | "addToWatchlist" | "removeFromWatchlist",
>(key: K): (typeof api)[K] | null {
  try {
    if (key in api && typeof api[key] === "function") {
      return api[key];
    }
  } catch {
    // Graceful degradation when a test mocks @/lib/api without watchlist methods
  }
  return null;
}

export function InstantThesisPulseModal({
  ticker,
  companyName,
  cards,
  agentNames,
  tickerQueue,
  reviewedTickers,
  onToggleReviewed,
  onNavigateTicker,
  onClose,
}: InstantThesisPulseModalProps) {
  const isClient = useIsClient();
  const normalizedTicker = ticker ? ticker.trim().toUpperCase() : "";
  const open = normalizedTicker.length > 0;
  const [copiedTicker, setCopiedTicker] = React.useState<string | null>(null);
  const copyTimerRef = React.useRef<number | null>(null);
  const [loggedTicker, setLoggedTicker] = React.useState<string | null>(null);
  const logTimerRef = React.useRef<number | null>(null);
  const [buyCheckTicker, setBuyCheckTicker] = React.useState<string | null>(
    null,
  );
  const [hideMoney, setHideMoney] = React.useState(false);
  const savedNote = useTickerNote(normalizedTicker);
  const [noteEditorState, setNoteEditorState] = React.useState<{
    ticker: string;
    draft: string;
  } | null>(null);
  const noteInputRef = React.useRef<HTMLInputElement | null>(null);
  const noteToggleRef = React.useRef<HTMLButtonElement | null>(null);
  const [optimisticWatchlist, setOptimisticWatchlist] = React.useState<
    Record<string, boolean>
  >({});
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (!open) {
      if (Object.keys(optimisticWatchlist).length > 0) {
        setOptimisticWatchlist({});
      }
      if (buyCheckTicker !== null) {
        setBuyCheckTicker(null);
      }
      if (noteEditorState !== null) {
        setNoteEditorState(null);
      }
    }
  }
  const buyCheckOpen = Boolean(
    open && normalizedTicker && buyCheckTicker === normalizedTicker,
  );
  const noteEditorOpen = Boolean(
    open && normalizedTicker && noteEditorState?.ticker === normalizedTicker,
  );
  const noteDraft = noteEditorOpen ? (noteEditorState?.draft ?? "") : "";
  const watchlistReqSeqRef = React.useRef<Record<string, number>>({});
  const isMountedRef = React.useRef(true);
  const bodyScrollRef = React.useRef<HTMLDivElement | null>(null);

  const ambientQueryClient = React.useContext(QueryClientContext);
  const [fallbackQueryClient] = React.useState<QueryClient | undefined>(() =>
    ambientQueryClient
      ? undefined
      : new QueryClient({
          defaultOptions: { queries: { retry: false } },
        }),
  );
  const resolvedQueryClient = ambientQueryClient ?? fallbackQueryClient;

  const normalizedQueue = React.useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const item of tickerQueue ?? []) {
      const sym = item.trim().toUpperCase();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      out.push(sym);
    }
    return out;
  }, [tickerQueue]);

  const normalizedReviewed = React.useMemo(() => {
    const out = new Set<string>();
    if (!reviewedTickers) return out;
    for (const sym of reviewedTickers) {
      const cleaned = sym.trim().toUpperCase();
      if (cleaned) out.add(cleaned);
    }
    return out;
  }, [reviewedTickers]);

  const currentIndex = normalizedTicker
    ? normalizedQueue.indexOf(normalizedTicker)
    : -1;
  const hasMultiTickerQueue = Boolean(
    onNavigateTicker && normalizedQueue.length >= 2,
  );
  const canStep =
    Boolean(onNavigateTicker) &&
    normalizedQueue.length > 1 &&
    currentIndex >= 0;

  const isReviewed = Boolean(
    normalizedTicker && normalizedReviewed.has(normalizedTicker),
  );

  const reviewedInQueue = React.useMemo(() => {
    if (normalizedReviewed.size === 0 || normalizedQueue.length === 0) return 0;
    let count = 0;
    for (const sym of normalizedQueue) {
      if (normalizedReviewed.has(sym)) count += 1;
    }
    return count;
  }, [normalizedQueue, normalizedReviewed]);

  const {
    nextTicker: nextUnreviewedTicker,
    remainingUnreviewedCount,
  } = React.useMemo(
    () =>
      findNextUnreviewedTicker(
        normalizedQueue,
        normalizedTicker,
        normalizedReviewed,
      ),
    [normalizedQueue, normalizedTicker, normalizedReviewed],
  );

  const prevTicker = canStep
    ? normalizedQueue[
        (currentIndex - 1 + normalizedQueue.length) % normalizedQueue.length
      ]
    : null;
  const nextTicker = canStep
    ? normalizedQueue[(currentIndex + 1) % normalizedQueue.length]
    : null;

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (logTimerRef.current != null) {
        window.clearTimeout(logTimerRef.current);
      }
    };
  }, []);

  const handleClose = React.useCallback(() => {
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (logTimerRef.current != null) {
      window.clearTimeout(logTimerRef.current);
      logTimerRef.current = null;
    }
    setCopiedTicker(null);
    setLoggedTicker(null);
    setBuyCheckTicker(null);
    setNoteEditorState(null);
    setOptimisticWatchlist({});
    onClose();
  }, [onClose]);

  const handleJumpToTicker = React.useCallback(
    (targetTicker: string) => {
      if (!onNavigateTicker || !targetTicker || targetTicker === normalizedTicker) {
        return;
      }
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (logTimerRef.current != null) {
        window.clearTimeout(logTimerRef.current);
        logTimerRef.current = null;
      }
      setCopiedTicker(null);
      setLoggedTicker(null);
      setBuyCheckTicker(null);
      setNoteEditorState(null);
      if (bodyScrollRef.current) {
        bodyScrollRef.current.scrollTop = 0;
      }
      onNavigateTicker(targetTicker);
    },
    [onNavigateTicker, normalizedTicker],
  );

  const handleStep = React.useCallback(
    (delta: -1 | 1) => {
      if (!onNavigateTicker || normalizedQueue.length <= 1 || currentIndex < 0) {
        return;
      }
      const nextIndex =
        (currentIndex + delta + normalizedQueue.length) %
        normalizedQueue.length;
      const targetTicker = normalizedQueue[nextIndex];
      if (!targetTicker) return;
      playDeskSound("tick");
      handleJumpToTicker(targetTicker);
    },
    [onNavigateTicker, normalizedQueue, currentIndex, handleJumpToTicker],
  );

  const handleMarkReviewedClick = React.useCallback(() => {
    if (!onToggleReviewed || !normalizedTicker) return;
    onToggleReviewed(normalizedTicker);
    playDeskSound("tick");
  }, [onToggleReviewed, normalizedTicker]);

  const handleReviewShortcut = React.useCallback(() => {
    if (!onToggleReviewed || !normalizedTicker) return;
    const markingReviewed = !normalizedReviewed.has(normalizedTicker);
    onToggleReviewed(normalizedTicker);
    playDeskSound("tick");
    if (!markingReviewed || !canStep || !nextUnreviewedTicker) return;

    handleJumpToTicker(nextUnreviewedTicker);
  }, [
    onToggleReviewed,
    normalizedTicker,
    normalizedReviewed,
    canStep,
    nextUnreviewedTicker,
    handleJumpToTicker,
  ]);

  const handleNextUnreviewed = React.useCallback(() => {
    if (!hasMultiTickerQueue || !onNavigateTicker || !nextUnreviewedTicker) {
      return;
    }
    if (
      onToggleReviewed &&
      normalizedTicker &&
      !normalizedReviewed.has(normalizedTicker)
    ) {
      onToggleReviewed(normalizedTicker);
    }
    playDeskSound("tick");
    handleJumpToTicker(nextUnreviewedTicker);
  }, [
    hasMultiTickerQueue,
    onNavigateTicker,
    nextUnreviewedTicker,
    onToggleReviewed,
    normalizedTicker,
    normalizedReviewed,
    handleJumpToTicker,
  ]);

  // Lock body scroll independently of nested modals so closing BuyRealityCheckModal never leaks scroll lock.
  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Focus inline quick-note input when opened.
  React.useEffect(() => {
    if (!noteEditorOpen) return;
    noteInputRef.current?.focus();
  }, [noteEditorOpen]);

  const brief = React.useMemo(() => {
    if (!normalizedTicker) return null;

    const matching = (cards ?? []).filter((card) => {
      const sym = card.ticker?.trim().toUpperCase();
      return !sym || sym === normalizedTicker;
    });

    const sortedByRecency = [...matching].sort((a, b) => {
      const tA = Date.parse(a.created_at);
      const tB = Date.parse(b.created_at);
      if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
        return tB - tA;
      }
      return b.id - a.id;
    });

    // Deduplicate to latest card per specialist desk.
    const seenAgents = new Set<number>();
    const deskCards: SignalCard[] = [];
    for (const card of sortedByRecency) {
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

    for (const card of deskCards) {
      const sig = normalizeSignal(card.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;

      const conv = statedConviction(card);
      if (conv != null) {
        convictionSum += conv;
        convictionCount += 1;
      }

      const pct = confidenceToPct(card.confidence);
      if (pct != null) {
        evidenceSum += pct;
        evidenceCount += 1;
      }
    }

    const consensusSignal = resolveConsensusSignal(bullish, neutral, bearish);
    const consensusPool = deskCards.filter(
      (c) => normalizeSignal(c.signal) === consensusSignal,
    );
    const rankedPool = [
      ...(consensusPool.length > 0 ? consensusPool : deskCards),
    ].sort(compareLeadPriority);
    const leadCard = rankedPool[0] ?? deskCards[0] ?? null;

    const cleanThesis = sanitizePulsePreview(
      leadCard?.one_line,
      ...rankedPool.map((c) => c.one_line),
      ...deskCards.map((c) => c.one_line),
      leadCard?.key_catalyst,
      ...rankedPool.map((c) => c.key_catalyst),
      ...deskCards.map((c) => c.key_catalyst),
    );
    const cleanCatalyst = sanitizePulsePreview(
      leadCard?.key_catalyst,
      ...rankedPool.map((c) => c.key_catalyst),
      ...deskCards.map((c) => c.key_catalyst),
    );
    const cleanRisk = sanitizePulsePreview(
      leadCard?.key_risk,
      ...rankedPool.map((c) => c.key_risk),
      ...deskCards.map((c) => c.key_risk),
    );

    const deskRows = deskCards
      .map((card, index) => {
        const deskLabel = shortDeskLabel(card.agent_id, agentNames, index);
        const signal = normalizeSignal(card.signal);
        const conv = statedConviction(card);
        const evid = confidenceToPct(card.confidence);
        return {
          key: `${card.agent_id ?? "card"}-${card.id}`,
          deskLabel,
          sortOrder: DESK_SORT_ORDER[deskLabel] ?? 99,
          agentId: card.agent_id ?? 999,
          signal,
          convictionLabel: conv != null ? `${Math.round(conv)}/5` : "—",
          evidenceLabel: evid != null ? `${evid}%` : "—",
          oneLine: sanitizePulsePreview(card.one_line, card.key_catalyst),
        };
      })
      .sort(
        (a, b) =>
          a.sortOrder - b.sortOrder ||
          a.agentId - b.agentId ||
          a.deskLabel.localeCompare(b.deskLabel),
      );

    const meanConviction =
      convictionCount > 0 ? (convictionSum / convictionCount).toFixed(1) : null;
    const avgEvidencePct =
      evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;

    const totalDesks = deskCards.length;
    const alignmentLabel =
      totalDesks <= 1
        ? null
        : bullish === totalDesks ||
            bearish === totalDesks ||
            neutral === totalDesks
          ? "Unanimous"
          : bullish > 0 && bearish > 0
            ? "Dissent active"
            : "Majority aligned";

    return {
      leadCard,
      rankedPool,
      deskCards,
      consensusSignal,
      bullish,
      neutral,
      bearish,
      deskSplit: `${bullish}B · ${neutral}H · ${bearish}S`,
      meanConvictionLabel: meanConviction != null ? `${meanConviction}/5` : "—",
      avgEvidencePct,
      avgEvidenceLabel: avgEvidencePct != null ? `${avgEvidencePct}%` : "—",
      rawHeadline: cleanThesis || null,
      coreThesis:
        cleanThesis ||
        "Specialist thesis ready to inspect on the Decision Desk.",
      keyCatalyst:
        cleanCatalyst ||
        "No primary catalyst recorded for this pass.",
      invalidationRisk:
        cleanRisk ||
        "No explicit invalidation trigger recorded for this pass.",
      latestTimestamp: (deskCards[0] ?? leadCard)?.created_at
        ? formatDateTime((deskCards[0] ?? leadCard)!.created_at)
        : null,
      deskRows,
      alignmentLabel,
    };
  }, [normalizedTicker, cards, agentNames]);

  const hydrationCard = React.useMemo(
    () =>
      brief ? selectBriefHydrationCard(brief.deskCards, brief.leadCard) : null,
    [brief],
  );
  const hydrationCardId = hydrationCard?.id ?? null;

  const hasFreshEmbeddedTelemetry = React.useMemo(() => {
    if (!brief || !hydrationCard) return false;
    if (cardHasSnapshotTelemetry(hydrationCard)) return true;
    const hydrationMs = Date.parse(hydrationCard.created_at);
    return brief.deskCards.some((card) => {
      if (!cardHasSnapshotTelemetry(card)) return false;
      const cardMs = Date.parse(card.created_at);
      if (Number.isFinite(hydrationMs) && Number.isFinite(cardMs)) {
        return hydrationMs - cardMs <= NEWER_RUN_THRESHOLD_MS;
      }
      return true;
    });
  }, [brief, hydrationCard]);

  const needsHydration =
    open &&
    hydrationCardId != null &&
    !hasFreshEmbeddedTelemetry &&
    typeof api.fetchSignalCard === "function";

  // Hydrate full price/technical snapshots from the newest run's card (or lead
  // card within the same run) when list cards omitted raw_pipeline_state; shares
  // queryKey with CommuteBriefPanel & TickerBoard for instant 0ms cache hits.
  const leadDetailQuery = useQuery(
    {
      queryKey: ["signal-detail-levels", hydrationCardId],
      queryFn: async () => {
        if (typeof api.fetchSignalCard !== "function" || hydrationCardId == null) {
          return null;
        }
        try {
          return (await api.fetchSignalCard(hydrationCardId)) ?? null;
        } catch {
          return null;
        }
      },
      enabled: needsHydration,
      retry: false,
      staleTime: 60_000,
    },
    resolvedQueryClient,
  );

  // Sync saved watchlist state using shared ["watchlist"] queryKey; degrades
  // gracefully when a test mocks @/lib/api without fetchWatchlist.
  const hasWatchlistFetch = getWatchlistApiMethod("fetchWatchlist") != null;
  const watchlistQuery = useQuery<WatchlistItem[]>(
    {
      queryKey: ["watchlist"],
      queryFn: async () => {
        const fetcher = getWatchlistApiMethod("fetchWatchlist");
        if (!fetcher) return [];
        try {
          const items = await fetcher();
          return Array.isArray(items) ? items : [];
        } catch {
          return [];
        }
      },
      enabled: open && hasWatchlistFetch,
      retry: false,
      staleTime: 30_000,
    },
    resolvedQueryClient,
  );

  const serverStarred = React.useMemo(() => {
    if (!normalizedTicker) return false;
    const items = watchlistQuery.data;
    if (!Array.isArray(items)) return false;
    return items.some(
      (item) =>
        typeof item?.ticker === "string" &&
        item.ticker.trim().toUpperCase() === normalizedTicker,
    );
  }, [watchlistQuery.data, normalizedTicker]);

  const hasOptimisticStar =
    normalizedTicker.length > 0 &&
    Object.prototype.hasOwnProperty.call(optimisticWatchlist, normalizedTicker);
  const isWatchlisted = hasOptimisticStar
    ? Boolean(optimisticWatchlist[normalizedTicker])
    : serverStarred;

  const awaitingNewerSnapshot = needsHydration && leadDetailQuery.isLoading;

  const telemetryPool = React.useMemo(() => {
    if (!brief || !normalizedTicker || awaitingNewerSnapshot) {
      return [] as SignalCard[];
    }
    const hydrated =
      leadDetailQuery.data &&
      (leadDetailQuery.data.id === hydrationCardId ||
        leadDetailQuery.data.ticker?.trim().toUpperCase() === normalizedTicker)
        ? normalizeCardTelemetry(leadDetailQuery.data)
        : null;

    const baseCards: SignalCard[] = [
      ...brief.rankedPool,
      ...brief.deskCards.filter(
        (c) => !brief.rankedPool.some((r) => r.id === c.id),
      ),
    ];

    if (!hydrated) return baseCards;

    let replaced = false;
    const merged = baseCards.map((card) => {
      if (card.id === hydrated.id) {
        replaced = true;
        return {
          ...card,
          price_snapshot: card.price_snapshot?.length
            ? card.price_snapshot
            : hydrated.price_snapshot,
          technical_snapshot: card.technical_snapshot?.length
            ? card.technical_snapshot
            : hydrated.technical_snapshot,
          key_risk: card.key_risk || hydrated.key_risk,
          horizons: card.horizons ?? hydrated.horizons,
        };
      }
      return card;
    });
    return replaced ? merged : [hydrated, ...merged];
  }, [
    brief,
    leadDetailQuery.data,
    hydrationCardId,
    normalizedTicker,
    awaitingNewerSnapshot,
  ]);

  const priceLevels = React.useMemo(() => {
    if (!normalizedTicker || telemetryPool.length === 0) return null;
    return buildBriefPriceLevels(telemetryPool, normalizedTicker);
  }, [telemetryPool, normalizedTicker]);

  const hasBuyCheckSpot = priceLevels?.spot != null;

  const handleTogglePin = React.useCallback(() => {
    if (!normalizedTicker) return;
    togglePinnedTicker(normalizedTicker);
    playDeskSound("tick");
  }, [normalizedTicker]);

  const handleOpenBuyCheck = React.useCallback(() => {
    if (!normalizedTicker || !hasBuyCheckSpot) return;
    setBuyCheckTicker(normalizedTicker);
    playDeskSound("tick");
  }, [normalizedTicker, hasBuyCheckSpot]);

  const handleAskChat = React.useCallback(() => {
    if (!normalizedTicker || !brief) return;
    const prompt = buildPulseAskChatPrompt({
      ticker: normalizedTicker,
      consensusSignal: brief.consensusSignal,
      headline: brief.rawHeadline,
    });
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: normalizedTicker,
      prompt,
    };
    openEvidenceChat(detail);
    playDeskSound("tick");
    handleClose();
  }, [normalizedTicker, brief, handleClose]);

  const handleToggleHideMoney = React.useCallback(() => {
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }, []);

  // Wire Escape + ArrowLeft/ArrowRight + R + U + P + B + C shortcuts while open, pausing whenever BuyRealityCheckModal is on top.
  React.useEffect(() => {
    if (!open || buyCheckOpen) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (noteEditorOpen) {
          setNoteEditorState(null);
          noteToggleRef.current?.focus();
          return;
        }
        handleClose();
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (noteEditorOpen) {
        return;
      }

      const target = event.target as Element | null;
      if (
        isEditableKeyboardTarget(target) ||
        isEditableKeyboardTarget(document.activeElement)
      ) {
        return;
      }

      if ((event.key === "p" || event.key === "P") && normalizedTicker) {
        event.preventDefault();
        handleTogglePin();
        return;
      }

      if (
        (event.key === "b" || event.key === "B") &&
        normalizedTicker &&
        hasBuyCheckSpot
      ) {
        event.preventDefault();
        handleOpenBuyCheck();
        return;
      }

      if (
        (event.key === "c" || event.key === "C") &&
        normalizedTicker &&
        brief
      ) {
        event.preventDefault();
        handleAskChat();
        return;
      }

      if ((event.key === "r" || event.key === "R") && onToggleReviewed) {
        event.preventDefault();
        handleReviewShortcut();
        return;
      }

      if (
        (event.key === "u" || event.key === "U") &&
        hasMultiTickerQueue &&
        nextUnreviewedTicker !== null
      ) {
        event.preventDefault();
        handleNextUnreviewed();
        return;
      }

      if (!canStep) {
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        handleStep(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleStep(1);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [
    open,
    buyCheckOpen,
    noteEditorOpen,
    normalizedTicker,
    brief,
    hasBuyCheckSpot,
    handleClose,
    handleTogglePin,
    handleOpenBuyCheck,
    handleAskChat,
    canStep,
    handleStep,
    onToggleReviewed,
    handleReviewShortcut,
    hasMultiTickerQueue,
    nextUnreviewedTicker,
    handleNextUnreviewed,
  ]);

  const pinnedTickers = usePinnedTickers();
  const isPinned = React.useMemo(() => {
    const sym = normalizePinnedTicker(normalizedTicker);
    return Boolean(sym) && pinnedTickers.includes(sym);
  }, [pinnedTickers, normalizedTicker]);

  const portfolioState = usePortfolioState();
  const portfolioHolding = React.useMemo(() => {
    if (!normalizedTicker) return null;
    const target = normalizePortfolioTicker(normalizedTicker);
    if (!target) return null;
    return (
      portfolioState.holdings.find(
        (holding) => normalizePortfolioTicker(holding.ticker) === target,
      ) ?? null
    );
  }, [portfolioState.holdings, normalizedTicker]);

  const comparePeerTicker = React.useMemo(
    () =>
      resolvePulsePersonalComparePeer(
        normalizedTicker,
        portfolioState.holdings,
        pinnedTickers,
      ),
    [normalizedTicker, portfolioState.holdings, pinnedTickers],
  );

  const allLevelAlerts = useLevelAlerts();
  const tickerAlerts = React.useMemo(
    () =>
      normalizedTicker
        ? allLevelAlerts.filter(
            (rule) => rule.ticker.trim().toUpperCase() === normalizedTicker,
          )
        : [],
    [allLevelAlerts, normalizedTicker],
  );
  const tickerStopAlert = React.useMemo(
    () =>
      tickerAlerts.find(
        (rule) =>
          rule.kind === "stop" || rule.id === `${normalizedTicker}:stop`,
      ) ?? null,
    [tickerAlerts, normalizedTicker],
  );
  const isStopArmed = tickerStopAlert != null;
  const isAlertsArmed = tickerAlerts.length > 0;
  const hasAlertableLevels = Boolean(
    priceLevels &&
      isPositiveFinite(priceLevels.spot) &&
      (isPositiveFinite(priceLevels.stop) ||
        isPositiveFinite(priceLevels.resistance)),
  );

  const journalEntries = useTradeJournal();
  const activeTickerJournalCount = React.useMemo(() => {
    if (!normalizedTicker) return 0;
    let count = 0;
    for (const entry of journalEntries) {
      if (
        entry.ticker.trim().toUpperCase() === normalizedTicker &&
        (entry.status === "planned" || entry.status === "open")
      ) {
        count += 1;
      }
    }
    return count;
  }, [journalEntries, normalizedTicker]);
  const hasActiveJournalPlan = activeTickerJournalCount > 0;

  const pulseTradePlanDraft = React.useMemo(() => {
    if (!open || !normalizedTicker || !priceLevels || !brief) return null;
    return computePulseTradePlanDraft({
      ticker: normalizedTicker,
      companyName:
        companyName?.trim() ||
        TICKER_COMPANY_FALLBACK[normalizedTicker] ||
        null,
      consensusSignal: brief.consensusSignal,
      priceLevels,
    });
  }, [open, normalizedTicker, companyName, brief, priceLevels]);

  const spotForMinTicket = React.useMemo(() => {
    if (priceLevels != null && isPositiveFinite(priceLevels.spot)) {
      return priceLevels.spot;
    }
    if (!normalizedTicker || telemetryPool.length === 0) return null;
    const ordered = orderSnapshotTelemetryEntries(telemetryPool);
    const snapshotEntry = ordered.find(
      (entry) => entry.score > 0 && isPositiveFinite(entry.levels.spotPrice),
    );
    return snapshotEntry?.levels.spotPrice ?? null;
  }, [priceLevels, telemetryPool, normalizedTicker]);

  const minTicketPill = React.useMemo(() => {
    if (!normalizedTicker || !isPositiveFinite(spotForMinTicket)) return null;
    if (marketForTicker(normalizedTicker) === "hk") {
      const lotSize = getHkexBoardLotSize(normalizedTicker) ?? 100;
      const lotCost = Math.round(spotForMinTicket * lotSize);
      return {
        label: `Min 1 lot (${lotSize} sh): HK$${lotCost.toLocaleString("en-US")}`,
        title: `HKEX minimum board lot (${lotSize} shares × HK$${spotForMinTicket.toFixed(2)})`,
      };
    }
    return {
      label: `1 share: $${spotForMinTicket.toFixed(2)}`,
      title: `US single-share reference ticket ($${spotForMinTicket.toFixed(2)})`,
    };
  }, [normalizedTicker, spotForMinTicket]);

  const [catalystState, setCatalystState] = React.useState<{
    ticker: string;
    item: PulseCatalystItem | null;
    asOf: Date | null;
  } | null>(() => {
    if (!normalizedTicker) return null;
    const cached = getFreshInstantPulseCatalystEntry(normalizedTicker);
    return cached
      ? {
          ticker: normalizedTicker,
          item: cached.item,
          asOf: cached.asOf,
        }
      : null;
  });

  // Lazily fetch live earnings/dividend catalysts per active ticker with 10-min cache;
  // silently omits pill on network/mock absence so zero existing views or tests break.
  React.useEffect(() => {
    if (!open || !normalizedTicker) return;
    const cached = getFreshInstantPulseCatalystEntry(normalizedTicker);
    if (cached !== undefined) {
      let cancelled = false;
      void Promise.resolve(cached).then((entry) => {
        if (cancelled) return;
        setCatalystState((prev) =>
          prev &&
          prev.ticker === normalizedTicker &&
          prev.item === entry.item &&
          prev.asOf === entry.asOf
            ? prev
            : {
                ticker: normalizedTicker,
                item: entry.item,
                asOf: entry.asOf,
              },
        );
      });
      return () => {
        cancelled = true;
      };
    }

    let fetcher: typeof api.fetchMarketCatalysts | undefined;
    try {
      if (
        "fetchMarketCatalysts" in api &&
        typeof api.fetchMarketCatalysts === "function"
      ) {
        fetcher = api.fetchMarketCatalysts;
      }
    } catch {
      return;
    }
    if (!fetcher) return;

    let cancelled = false;
    let request: Promise<api.MarketCatalystsResponse> | undefined;
    try {
      request = fetcher([normalizedTicker]);
    } catch {
      return;
    }
    if (!request || typeof request.then !== "function") return;

    void Promise.resolve(request)
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.items)) return;
        const parsedAsOf = parsePulseCatalystAsOf(res.as_of);
        const exactMatch = res.items.find(
          (item) =>
            item?.ticker != null &&
            item.ticker.trim().toUpperCase() === normalizedTicker,
        );
        const match: PulseCatalystItem | null =
          (exactMatch as PulseCatalystItem | undefined) ?? null;
        instantPulseCatalystCache.set(normalizedTicker, {
          item: match,
          asOf: parsedAsOf,
          fetchedAt: Date.now(),
        });
        setCatalystState({
          ticker: normalizedTicker,
          item: match,
          asOf: parsedAsOf,
        });
      })
      .catch(() => {
        /* fail silently — omit pulse catalyst pill cleanly when unavailable */
      });

    return () => {
      cancelled = true;
    };
  }, [open, normalizedTicker]);

  const catalystItem =
    open &&
    normalizedTicker &&
    catalystState &&
    catalystState.ticker === normalizedTicker
      ? catalystState.item
      : null;

  const pulseCatalystPill = React.useMemo(() => {
    if (!open || !normalizedTicker) return null;
    if (!catalystState || catalystState.ticker !== normalizedTicker) {
      return null;
    }
    return buildInstantPulseCatalystPill(
      catalystState.item,
      catalystState.asOf ?? undefined,
    );
  }, [open, normalizedTicker, catalystState]);

  const buyCheckDaysToEarnings = React.useMemo(() => {
    if (
      catalystItem != null &&
      typeof catalystItem.days_to_earnings === "number" &&
      Number.isFinite(catalystItem.days_to_earnings) &&
      catalystItem.days_to_earnings >= 0
    ) {
      return Math.round(catalystItem.days_to_earnings);
    }
    if (pulseCatalystPill?.kind === "earnings") {
      return pulseCatalystPill.days;
    }
    return null;
  }, [catalystItem, pulseCatalystPill]);

  const tickerMarket = normalizedTicker
    ? marketForTicker(normalizedTicker)
    : "";

  const [quoteState, setQuoteState] = React.useState<{
    market: string;
    quotesByTicker: Map<string, number | null>;
    pricesByTicker: Map<string, number | null>;
  } | null>(() => {
    if (!tickerMarket) return null;
    const cached = getFreshInstantPulseQuoteEntry(tickerMarket);
    return cached
      ? {
          market: tickerMarket,
          quotesByTicker: cached.quotesByTicker,
          pricesByTicker: cached.pricesByTicker,
        }
      : null;
  });

  // Lazily fetch cached per-market quotes (2-min TTL) so the pre-trade strip can
  // surface live 1D % / Gap >=3.0% alerts; silently degrades on network/mock absence.
  React.useEffect(() => {
    if (!open || !tickerMarket) return;
    const targetMarket = tickerMarket;
    const cached = getFreshInstantPulseQuoteEntry(targetMarket);
    if (cached !== undefined) {
      let cancelled = false;
      void Promise.resolve(cached).then((entry) => {
        if (cancelled) return;
        setQuoteState((prev) =>
          prev &&
          prev.market === targetMarket &&
          prev.quotesByTicker === entry.quotesByTicker &&
          prev.pricesByTicker === entry.pricesByTicker
            ? prev
            : {
                market: targetMarket,
                quotesByTicker: entry.quotesByTicker,
                pricesByTicker: entry.pricesByTicker,
              },
        );
      });
      return () => {
        cancelled = true;
      };
    }

    let fetcher: typeof api.fetchMarketQuotes | undefined;
    try {
      if (
        "fetchMarketQuotes" in api &&
        typeof api.fetchMarketQuotes === "function"
      ) {
        fetcher = api.fetchMarketQuotes;
      }
    } catch {
      return;
    }
    if (!fetcher) return;

    let cancelled = false;
    let request: Promise<api.MarketQuotesResponse> | undefined;
    try {
      request = fetcher(targetMarket);
    } catch {
      return;
    }
    if (!request || typeof request.then !== "function") return;

    void Promise.resolve(request)
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.rows)) return;
        const quotesByTicker = new Map<string, number | null>();
        const pricesByTicker = new Map<string, number | null>();
        for (const row of res.rows) {
          if (!row || typeof row.ticker !== "string") continue;
          const sym = row.ticker.trim().toUpperCase();
          if (!sym) continue;
          const pct =
            typeof row.change_1d_pct === "number" &&
            Number.isFinite(row.change_1d_pct)
              ? row.change_1d_pct
              : null;
          const price =
            typeof row.price === "number" &&
            Number.isFinite(row.price) &&
            row.price > 0
              ? row.price
              : null;
          quotesByTicker.set(sym, pct);
          if (price != null) {
            pricesByTicker.set(sym, price);
          }
        }
        instantPulseQuoteCache.set(targetMarket, {
          quotesByTicker,
          pricesByTicker,
          fetchedAt: Date.now(),
        });
        setQuoteState({
          market: targetMarket,
          quotesByTicker,
          pricesByTicker,
        });
      })
      .catch(() => {
        /* fail silently — fall back to card snapshot or omit pulse move pill cleanly */
      });

    return () => {
      cancelled = true;
    };
  }, [open, tickerMarket]);

  const liveQuoteSpot =
    open &&
    normalizedTicker &&
    quoteState &&
    quoteState.market === tickerMarket
      ? (quoteState.pricesByTicker.get(normalizedTicker) ?? null)
      : null;

  const drawerSpotForPortfolio = spotForMinTicket ?? liveQuoteSpot;
  const portfolioUnrealized = React.useMemo(() => {
    if (!portfolioHolding) return null;
    return formatPulseUnrealizedPct(
      drawerSpotForPortfolio,
      portfolioHolding.avgCost,
    );
  }, [portfolioHolding, drawerSpotForPortfolio]);

  const pulseMove1dPill = React.useMemo(() => {
    if (!open || !normalizedTicker) return null;
    const liveQuotes =
      quoteState && quoteState.market === tickerMarket
        ? quoteState.quotesByTicker
        : null;
    if (liveQuotes && liveQuotes.has(normalizedTicker)) {
      return buildInstantPulseMove1dPill(liveQuotes.get(normalizedTicker));
    }
    const fallbackChange1dPct = extractFallbackPulseChange1dPct(
      telemetryPool,
      normalizedTicker,
    );
    return buildInstantPulseMove1dPill(fallbackChange1dPct);
  }, [open, normalizedTicker, tickerMarket, quoteState, telemetryPool]);

  if (!open || !isClient || !brief) return null;

  const isCopied = copiedTicker === normalizedTicker;
  const isJustLogged = loggedTicker === normalizedTicker;

  const resolvedCompanyName =
    companyName?.trim() || TICKER_COMPANY_FALLBACK[normalizedTicker] || null;
  const marketLabel =
    marketForTicker(normalizedTicker) === "hk" ? "HKEX" : "US";
  const deskHref = `/tickers?ticker=${encodeURIComponent(normalizedTicker)}`;
  const tradePlanHref = `/tickers?ticker=${encodeURIComponent(normalizedTicker)}#trade-discipline-planner`;
  const comparePeer = resolveInstantBriefComparePeer(
    normalizedTicker,
    normalizedQueue,
  );
  const compareHref = `/tickers?ticker=${encodeURIComponent(normalizedTicker)}&compare=${encodeURIComponent(comparePeer)}`;
  const dossierHref = `/tickers?ticker=${encodeURIComponent(normalizedTicker)}#research-dossier-panel`;

  function handleToggleNoteEditor() {
    if (!normalizedTicker) return;
    playDeskSound("tick");
    if (noteEditorOpen) {
      setNoteEditorState(null);
      return;
    }
    setNoteEditorState({
      ticker: normalizedTicker,
      draft: savedNote?.note ?? "",
    });
  }

  function handleOpenNoteEditorFromPreview() {
    if (!normalizedTicker) return;
    playDeskSound("tick");
    setNoteEditorState({
      ticker: normalizedTicker,
      draft: savedNote?.note ?? "",
    });
  }

  function handleCloseNoteEditor() {
    setNoteEditorState(null);
    noteToggleRef.current?.focus();
  }

  function handleSaveNote() {
    if (!normalizedTicker) return;
    saveTickerNote(normalizedTicker, noteDraft);
    playDeskSound("complete");
    setNoteEditorState(null);
    noteToggleRef.current?.focus();
  }

  function handleClearNote() {
    if (!normalizedTicker) return;
    removeTickerNote(normalizedTicker);
    playDeskSound("tick");
    setNoteEditorState(null);
    noteToggleRef.current?.focus();
  }

  async function handleToggleWatchlist() {
    if (!normalizedTicker) return;
    const targetTicker = normalizedTicker;
    const wasStarred = isWatchlisted;
    const nextStarred = !wasStarred;
    const serverStarredAtCall = serverStarred;

    const addFn = getWatchlistApiMethod("addToWatchlist");
    const removeFn = getWatchlistApiMethod("removeFromWatchlist");
    if (wasStarred ? !removeFn : !addFn) return;

    const nextSeq = (watchlistReqSeqRef.current[targetTicker] ?? 0) + 1;
    watchlistReqSeqRef.current[targetTicker] = nextSeq;

    // Optimistic UI update so star fills/clears instantaneously
    setOptimisticWatchlist((prev) => ({
      ...prev,
      [targetTicker]: nextStarred,
    }));

    const applyCacheDelta = (
      items: WatchlistItem[] | undefined,
    ): WatchlistItem[] | undefined => {
      if (!Array.isArray(items)) return items;
      if (nextStarred) {
        if (
          items.some(
            (item) =>
              typeof item?.ticker === "string" &&
              item.ticker.trim().toUpperCase() === targetTicker,
          )
        ) {
          return items;
        }
        return [
          ...items,
          {
            id: -Date.now(),
            ticker: targetTicker,
            notes: null,
            sector_id: null,
            added_at: new Date().toISOString(),
          },
        ];
      }
      return items.filter(
        (item) =>
          !(
            typeof item?.ticker === "string" &&
            item.ticker.trim().toUpperCase() === targetTicker
          ),
      );
    };

    const prevWatchlistCache =
      resolvedQueryClient?.getQueryData<WatchlistItem[]>(["watchlist"]);
    const prevLandingWatchlistCache =
      resolvedQueryClient?.getQueryData<WatchlistItem[]>([
        "landing",
        "watchlist",
      ]);

    if (resolvedQueryClient) {
      if (Array.isArray(prevWatchlistCache)) {
        resolvedQueryClient.setQueryData<WatchlistItem[]>(
          ["watchlist"],
          applyCacheDelta(prevWatchlistCache),
        );
      }
      if (Array.isArray(prevLandingWatchlistCache)) {
        resolvedQueryClient.setQueryData<WatchlistItem[]>(
          ["landing", "watchlist"],
          applyCacheDelta(prevLandingWatchlistCache),
        );
      }
    }

    try {
      if (wasStarred) {
        await removeFn!(targetTicker);
      } else {
        await addFn!({ ticker: targetTicker });
      }
      if (!isMountedRef.current) return;
      if (watchlistReqSeqRef.current[targetTicker] !== nextSeq) return;

      if (resolvedQueryClient) {
        await Promise.allSettled([
          resolvedQueryClient.invalidateQueries({ queryKey: ["watchlist"] }),
          resolvedQueryClient.invalidateQueries({
            queryKey: ["landing", "watchlist"],
          }),
        ]);
        if (!isMountedRef.current) return;
        if (watchlistReqSeqRef.current[targetTicker] !== nextSeq) return;

        const refreshed = resolvedQueryClient.getQueryData<WatchlistItem[]>([
          "watchlist",
        ]);
        if (Array.isArray(refreshed)) {
          const refreshedHasTicker = refreshed.some(
            (item) =>
              typeof item?.ticker === "string" &&
              item.ticker.trim().toUpperCase() === targetTicker,
          );
          if (refreshedHasTicker === nextStarred) {
            setOptimisticWatchlist((prev) => {
              if (!Object.prototype.hasOwnProperty.call(prev, targetTicker)) {
                return prev;
              }
              const next = { ...prev };
              delete next[targetTicker];
              return next;
            });
          }
        }
      }
    } catch {
      if (!isMountedRef.current) return;
      if (watchlistReqSeqRef.current[targetTicker] !== nextSeq) return;

      if (resolvedQueryClient) {
        if (prevWatchlistCache !== undefined) {
          resolvedQueryClient.setQueryData<WatchlistItem[]>(
            ["watchlist"],
            prevWatchlistCache,
          );
        }
        if (prevLandingWatchlistCache !== undefined) {
          resolvedQueryClient.setQueryData<WatchlistItem[]>(
            ["landing", "watchlist"],
            prevLandingWatchlistCache,
          );
        }
      }
      setOptimisticWatchlist((prev) => {
        const next = { ...prev };
        if (serverStarredAtCall === wasStarred) {
          delete next[targetTicker];
        } else {
          next[targetTicker] = wasStarred;
        }
        return next;
      });
    }
  }

  async function handleCopyBrief() {
    if (!brief || !normalizedTicker) return;
    const text = formatInstantBriefClipboardText({
      ticker: normalizedTicker,
      consensusSignal: brief.consensusSignal,
      deskSplit: brief.deskSplit,
      avgEvidencePct: brief.avgEvidencePct,
      priceLevels,
      coreThesis: brief.coreThesis,
      keyCatalyst: brief.keyCatalyst,
      invalidationRisk: brief.invalidationRisk,
      deskRows: brief.deskRows,
    });
    const ok = await copyTextToClipboard(text);
    if (!ok) return;
    playDeskSound("tick");
    setCopiedTicker(normalizedTicker);
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedTicker(null);
      copyTimerRef.current = null;
    }, 2000);
  }

  const pulseStopDirection: LevelAlertDirection =
    brief.consensusSignal === "BEARISH" &&
    priceLevels != null &&
    isPositiveFinite(priceLevels.stop) &&
    isPositiveFinite(priceLevels.spot) &&
    priceLevels.stop > priceLevels.spot
      ? "above"
      : "below";

  function handleArmPulseStop() {
    if (
      !normalizedTicker ||
      !priceLevels ||
      !isPositiveFinite(priceLevels.stop)
    ) {
      return;
    }
    if (isStopArmed && tickerStopAlert) {
      removeLevelAlert(tickerStopAlert.id);
      playDeskSound("tick");
      return;
    }
    const currencyPrefix = priceLevels.currency === "HKD" ? "HK$" : "$";
    const created = upsertSingleLevelAlert({
      id: `${normalizedTicker}:stop`,
      ticker: normalizedTicker,
      kind: "stop",
      label: "Hard Stop",
      price: priceLevels.stop,
      direction: pulseStopDirection,
      currencyPrefix,
      armedSpot: isPositiveFinite(priceLevels.spot)
        ? priceLevels.spot
        : undefined,
    });
    if (created) {
      playDeskSound("arm");
    }
  }

  function handleTogglePulseAlerts() {
    if (!normalizedTicker) return;
    if (isAlertsArmed) {
      for (const rule of tickerAlerts) {
        removeLevelAlert(rule.id);
      }
      return;
    }
    if (!hasAlertableLevels || !priceLevels) return;
    const spot = priceLevels.spot;
    const sma20 = priceLevels.sma20;
    const entryPrice =
      isPositiveFinite(sma20) && sma20 < spot ? sma20 : round2(spot * 0.99);
    const entryLabel =
      isPositiveFinite(sma20) && sma20 < spot ? "20d SMA" : "Pullback -1%";
    const currencyPrefix = priceLevels.currency === "HKD" ? "HK$" : "$";
    armTickerPlanAlerts({
      ticker: normalizedTicker,
      currencyPrefix,
      entryPrice,
      entryLabel,
      stopPrice: isPositiveFinite(priceLevels.stop) ? priceLevels.stop : 0,
      targetPrice: isPositiveFinite(priceLevels.resistance)
        ? priceLevels.resistance
        : 0,
      armedSpot: spot,
    });
  }

  function handleLogPulsePlan() {
    if (!normalizedTicker || !pulseTradePlanDraft || isJustLogged) return;
    const freshDraft =
      computePulseTradePlanDraft({
        ticker: normalizedTicker,
        companyName: resolvedCompanyName,
        consensusSignal: brief?.consensusSignal ?? "NEUTRAL",
        priceLevels,
      }) ?? pulseTradePlanDraft;

    addTradeJournalEntry({
      ticker: freshDraft.ticker,
      currencyPrefix: freshDraft.currencyPrefix,
      direction: freshDraft.direction,
      stance: freshDraft.stance,
      entryPrice: freshDraft.entryPrice,
      stopPrice: freshDraft.stopPrice,
      targetPrice: freshDraft.targetPrice,
      plannedRr: freshDraft.plannedRr,
      shares: freshDraft.shares,
      lots: freshDraft.lots,
      lotSize: freshDraft.boardLotSize,
      notional: freshDraft.notional,
      riskAmount: freshDraft.riskAmount,
      riskPct: freshDraft.riskPct,
      note: freshDraft.note,
      status: "planned",
    });

    setLoggedTicker(normalizedTicker);
    if (logTimerRef.current != null) {
      window.clearTimeout(logTimerRef.current);
    }
    logTimerRef.current = window.setTimeout(() => {
      setLoggedTicker(null);
      logTimerRef.current = null;
    }, PULSE_LOG_CONFIRM_MS);
  }

  const logPlanEntryLabel = pulseTradePlanDraft
    ? formatBriefPrice(
        pulseTradePlanDraft.entryPrice,
        pulseTradePlanDraft.currency,
      )
    : null;
  const logPlanStopLabel = pulseTradePlanDraft
    ? formatBriefPrice(
        pulseTradePlanDraft.stopPrice,
        pulseTradePlanDraft.currency,
      )
    : null;
  const logPlanTooltip =
    pulseTradePlanDraft && logPlanEntryLabel && logPlanStopLabel
      ? isJustLogged
        ? `Logged ${pulseTradePlanDraft.sizeLabel} · Entry ${logPlanEntryLabel} · Stop ${logPlanStopLabel} to Trade Journal`
        : hasActiveJournalPlan
          ? `In Journal (${activeTickerJournalCount} active) · Click to log ${pulseTradePlanDraft.sizeLabel} · Entry ${logPlanEntryLabel} · Stop ${logPlanStopLabel}`
          : `Log ${pulseTradePlanDraft.sizeLabel} · Entry ${logPlanEntryLabel} · Stop ${logPlanStopLabel} to Trade Journal`
      : undefined;

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 z-50 flex justify-end">
      {/* Separate solid translucent backdrop scrim (zero backdrop-filter / blur) */}
      <button
        type="button"
        aria-label="Close instant brief backdrop"
        onClick={handleClose}
        className="fixed inset-0 cursor-default bg-black/45 dark:bg-black/65"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="instant-brief-title"
        data-testid="instant-brief-drawer"
        className="relative z-10 flex h-full w-full max-w-full flex-col overflow-x-hidden rounded-none border-l border-[var(--al-outline)] bg-[var(--al-surface-elevated)] bg-white opacity-100 text-[var(--al-on-surface)] shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] sm:max-w-xl sm:rounded-l-2xl"
        style={{ opacity: 1, isolation: "isolate" }}
      >
        {/* Signature 2px warm-gold top hairline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
          }}
        />

        {/* Header */}
        <div className="shrink-0 border-b border-[var(--al-outline)] px-4 pb-3.5 pt-4 sm:px-5">
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Zap
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span className="al-eyebrow">30-SECOND INSTANT BRIEF</span>
              </div>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
                {normalizedTicker ? (
                  <TickerLogo ticker={normalizedTicker} size="sm" decorative />
                ) : null}
                <h2
                  id="instant-brief-title"
                  className="font-mono text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
                >
                  {normalizedTicker}
                </h2>
                {resolvedCompanyName ? (
                  <span className="truncate text-sm font-medium text-[var(--al-on-surface-muted)]">
                    {resolvedCompanyName}
                  </span>
                ) : null}
                <span className="shrink-0 rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  {marketLabel}
                </span>
                {portfolioHolding ? (
                  <>
                    <Link
                      href="/portfolio"
                      onClick={handleClose}
                      data-testid="pulse-in-book-pill"
                      data-masked={hideMoney ? "true" : "false"}
                      title={
                        hideMoney
                          ? portfolioUnrealized
                            ? `${normalizedTicker} in Personal Portfolio (hidden · ${portfolioUnrealized.label} vs spot) — Open Portfolio`
                            : `${normalizedTicker} in Personal Portfolio (hidden) — Open Portfolio`
                          : portfolioUnrealized
                            ? `${normalizedTicker} in Personal Portfolio (${portfolioHolding.shares.toLocaleString("en-US")} sh @ avg ${formatBriefPrice(portfolioHolding.avgCost, portfolioHolding.currency)}, ${portfolioUnrealized.label} vs spot) — Open Portfolio`
                            : `${normalizedTicker} in Personal Portfolio (${portfolioHolding.shares.toLocaleString("en-US")} sh @ avg ${formatBriefPrice(portfolioHolding.avgCost, portfolioHolding.currency)}) — Open Portfolio`
                      }
                      className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-[#fef9eb] px-2 py-0.5 text-[11px] font-semibold leading-tight text-slate-900 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-amber-700 dark:bg-[#241d0c] dark:text-slate-100 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#2d240f]"
                    >
                      <Briefcase
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span className="whitespace-nowrap tabular-nums">
                        {hideMoney
                          ? "In Book · ••••"
                          : `In Book · ${portfolioHolding.shares.toLocaleString("en-US")} sh`}
                      </span>
                      {portfolioUnrealized ? (
                        <span
                          data-testid="pulse-in-book-pnl"
                          data-pnl-polarity={portfolioUnrealized.polarity}
                          className={cn(
                            "whitespace-nowrap font-mono text-[10px] font-bold tabular-nums",
                            portfolioUnrealized.polarity === "positive"
                              ? "text-emerald-700 dark:text-emerald-400"
                              : portfolioUnrealized.polarity === "negative"
                                ? "text-rose-700 dark:text-rose-400"
                                : "text-slate-600 dark:text-slate-400",
                          )}
                        >
                          {portfolioUnrealized.label}
                        </span>
                      ) : null}
                    </Link>
                    <button
                      type="button"
                      data-testid="pulse-privacy-toggle-btn"
                      aria-pressed={hideMoney}
                      data-active={hideMoney ? "true" : "false"}
                      aria-label={
                        hideMoney
                          ? "Show portfolio shares and cost"
                          : "Hide portfolio shares and cost"
                      }
                      title={
                        hideMoney
                          ? "Show portfolio shares and average cost"
                          : "Hide portfolio shares and average cost"
                      }
                      onClick={handleToggleHideMoney}
                      className={cn(
                        "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        hideMoney
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
                      )}
                    >
                      {hideMoney ? (
                        <>
                          <Eye className="size-3 shrink-0" aria-hidden="true" />
                          <span>Show $</span>
                        </>
                      ) : (
                        <>
                          <EyeOff
                            className="size-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Hide $</span>
                        </>
                      )}
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  data-testid="pulse-pin-btn"
                  aria-pressed={isPinned}
                  onClick={handleTogglePin}
                  title={
                    isPinned
                      ? `Unpin ${normalizedTicker} from Stalk (P)`
                      : `Pin ${normalizedTicker} to Stalk (P)`
                  }
                  className={cn(
                    "print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    isPinned
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2d240f]"
                      : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
                  )}
                >
                  <Star
                    className={cn("size-3 shrink-0", isPinned && "fill-current")}
                    fill={isPinned ? "currentColor" : "none"}
                    style={isPinned ? { color: "var(--al-gold)" } : undefined}
                    aria-hidden="true"
                  />
                  <span>{isPinned ? "Pinned" : "Pin"}</span>
                  <kbd
                    data-testid="pulse-pin-kbd"
                    aria-hidden="true"
                    className={cn(
                      "hidden sm:inline-flex min-w-[1.0625rem] shrink-0 items-center justify-center rounded border px-1 py-0.5 font-mono text-[9.5px] font-semibold leading-none",
                      isPinned
                        ? "border-[var(--al-gold)] bg-white text-[#7c5a00] dark:bg-[#0f172a] dark:text-[#f5d57a]"
                        : "border-slate-300 bg-white text-[var(--al-on-surface-muted)] dark:border-slate-600 dark:bg-[#161e2e]",
                    )}
                  >
                    P
                  </kbd>
                </button>
                <button
                  ref={noteToggleRef}
                  type="button"
                  data-testid="pulse-note-toggle"
                  aria-expanded={noteEditorOpen}
                  aria-controls={noteEditorOpen ? "pulse-note-editor" : undefined}
                  onClick={handleToggleNoteEditor}
                  title={
                    savedNote
                      ? `Private note: ${savedNote.note} (click to edit)`
                      : `Add a private 1-line note for ${normalizedTicker}`
                  }
                  style={savedNote ? { color: "var(--al-gold)" } : undefined}
                  className={cn(
                    "print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    savedNote || noteEditorOpen
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2d240f]"
                      : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
                  )}
                >
                  <NotebookPen
                    className="size-3 shrink-0"
                    style={savedNote ? { color: "var(--al-gold)" } : undefined}
                    aria-hidden="true"
                  />
                  <span>{savedNote ? "Note ✓" : "My Note"}</span>
                </button>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleToggleWatchlist()}
                data-testid="pulse-watchlist-btn"
                data-starred={isWatchlisted ? "true" : "false"}
                aria-pressed={isWatchlisted}
                aria-label={
                  isWatchlisted
                    ? `Remove ${normalizedTicker} from Watchlist`
                    : `Add ${normalizedTicker} to Watchlist`
                }
                title={
                  isWatchlisted
                    ? `Remove ${normalizedTicker} from Watchlist`
                    : `Add ${normalizedTicker} to Watchlist`
                }
                className={cn(
                  "al-chip-btn h-8 min-w-0 shrink-0 justify-center whitespace-nowrap rounded-xl px-2 text-xs font-semibold sm:px-2.5",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isWatchlisted &&
                    "border-[var(--al-gold)] bg-[var(--al-gold-container)] text-[var(--al-gold)]",
                )}
                style={
                  isWatchlisted
                    ? {
                        borderColor: "var(--al-gold)",
                        backgroundColor: "var(--al-gold-container)",
                        color: "var(--al-gold)",
                      }
                    : undefined
                }
              >
                <Star
                  className={cn(
                    "size-3.5 shrink-0",
                    isWatchlisted && "fill-current",
                  )}
                  fill={isWatchlisted ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {isWatchlisted ? "Saved" : "Watch"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyBrief()}
                data-testid="instant-brief-copy"
                aria-label={
                  isCopied
                    ? `Copied 30s brief for ${normalizedTicker}`
                    : `Copy 30s brief for ${normalizedTicker}`
                }
                className={cn(
                  "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold",
                  "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                  "transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                  "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isCopied && "text-[var(--al-on-surface)]",
                )}
              >
                {isCopied ? (
                  <Check
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-green-fg)" }}
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{isCopied ? "Copied" : "Copy brief"}</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close instant brief"
                className={cn(
                  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border",
                  "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                  "transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                  "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                )}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {canStep ? (
            <div
              data-testid="instant-brief-stepper"
              role="group"
              aria-label="Commute brief stock navigation"
              className="mt-3 space-y-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    aria-label="Previous stock in brief"
                    title={
                      prevTicker
                        ? `Previous stock (${prevTicker})`
                        : "Previous stock"
                    }
                    className={cn(
                      "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold",
                      "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
                      "transition-all duration-150 hover:border-[var(--al-gold)] active:scale-[0.985]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    )}
                  >
                    <span aria-hidden="true">←</span>
                    <span>Prev</span>
                  </button>

                  <span
                    data-testid="instant-brief-stepper-position"
                    aria-live="polite"
                    className="min-w-[3.25rem] px-1 text-center font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]"
                  >
                    {currentIndex + 1} / {normalizedQueue.length}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    aria-label="Next stock in brief"
                    title={
                      nextTicker ? `Next stock (${nextTicker})` : "Next stock"
                    }
                    className={cn(
                      "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold",
                      "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
                      "transition-all duration-150 hover:border-[var(--al-gold)] active:scale-[0.985]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    )}
                  >
                    <span>Next</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {reviewedInQueue > 0 ? (
                    <span
                      data-testid="instant-brief-reviewed-count"
                      className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]"
                    >
                      Reviewed {reviewedInQueue}/{normalizedQueue.length}
                    </span>
                  ) : null}

                  {onToggleReviewed ? (
                    <button
                      type="button"
                      data-testid="instant-brief-mark-reviewed"
                      aria-pressed={isReviewed}
                      onClick={handleMarkReviewedClick}
                      title={
                        isReviewed
                          ? `${normalizedTicker} reviewed today — click or press R to unmark`
                          : `Mark ${normalizedTicker} reviewed (R)`
                      }
                      className={cn(
                        "inline-flex h-7 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-all duration-150 active:scale-[0.985]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        isReviewed
                          ? "border-[var(--al-outline)] bg-[var(--al-gray-bg)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]"
                          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                      )}
                    >
                      {isReviewed ? (
                        <span>
                          <span
                            aria-hidden="true"
                            className="text-[var(--al-on-surface-muted)]"
                          >
                            ✓
                          </span>{" "}
                          Reviewed
                        </span>
                      ) : (
                        <span>Mark Reviewed</span>
                      )}
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-1.5">
                <span
                  data-testid="pulse-unreviewed-count"
                  data-remaining={String(remainingUnreviewedCount)}
                  data-complete={
                    remainingUnreviewedCount === 0 ? "true" : "false"
                  }
                  aria-live="polite"
                  className={cn(
                    "inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums",
                    remainingUnreviewedCount === 0
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200"
                      : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)]",
                  )}
                >
                  {remainingUnreviewedCount === 0
                    ? `All ${normalizedQueue.length} triaged`
                    : `${remainingUnreviewedCount} unreviewed`}
                </span>

                {nextUnreviewedTicker !== null ? (
                  <button
                    type="button"
                    data-testid="pulse-next-unreviewed-btn"
                    onClick={handleNextUnreviewed}
                    title={
                      onToggleReviewed && !isReviewed
                        ? `Mark ${normalizedTicker} reviewed & jump to ${nextUnreviewedTicker} (U)`
                        : `Jump to next unreviewed: ${nextUnreviewedTicker} (U)`
                    }
                    aria-label={`Next unreviewed stock: ${nextUnreviewedTicker}`}
                    className="print:hidden inline-flex h-7 min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 text-xs font-semibold text-[#7c5a00] transition-[background-color,border-color,transform] duration-150 hover:bg-[#fdf3d7] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                  >
                    <span>Next Unreviewed →</span>
                    <kbd
                      aria-hidden="true"
                      className="hidden rounded border border-[var(--al-gold)] bg-white px-1 font-mono text-[10px] font-bold leading-4 text-[#7c5a00] dark:bg-[#161e2e] dark:text-[#f5d57a] sm:inline"
                    >
                      U
                    </kbd>
                  </button>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-1.5">
                <div
                  data-testid="instant-brief-dots"
                  role="group"
                  aria-label="Brief triage progress"
                  className="flex min-w-0 flex-wrap items-center gap-0.5"
                >
                  {normalizedQueue.map((sym, idx) => {
                    const dotActive = idx === currentIndex;
                    const dotReviewed = normalizedReviewed.has(sym);
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => handleJumpToTicker(sym)}
                        aria-label={`Jump to ${sym}${dotReviewed ? " (reviewed)" : ""}${dotActive ? " (current)" : ""}`}
                        aria-current={dotActive ? "step" : undefined}
                        data-ticker={sym}
                        data-active={dotActive ? "true" : "false"}
                        data-reviewed={dotReviewed ? "true" : "false"}
                        title={`${sym}${dotReviewed ? " · Reviewed" : ""}`}
                        className="group inline-flex h-5 cursor-pointer items-center justify-center rounded-full px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "block rounded-full transition-all duration-150",
                            dotActive
                              ? "h-2 w-5"
                              : dotReviewed
                                ? "size-2 bg-[var(--al-on-surface-muted)] group-hover:bg-[var(--al-on-surface)]"
                                : "size-2 border border-[var(--al-outline)] bg-transparent group-hover:border-[var(--al-on-surface)]",
                          )}
                          style={
                            dotActive
                              ? { background: "var(--al-gold)" }
                              : undefined
                          }
                        />
                      </button>
                    );
                  })}
                </div>

                <span className="hidden shrink-0 font-mono text-[11px] text-[var(--al-on-surface-muted)] sm:inline">
                  {onToggleReviewed
                    ? "←/→ step · R review · Esc close"
                    : "←/→ step · Esc close"}
                </span>
              </div>
            </div>
          ) : hasMultiTickerQueue ? (
            <div className="mt-3 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2">
              <span
                data-testid="pulse-unreviewed-count"
                data-remaining={String(remainingUnreviewedCount)}
                data-complete={
                  remainingUnreviewedCount === 0 ? "true" : "false"
                }
                aria-live="polite"
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums",
                  remainingUnreviewedCount === 0
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)]",
                )}
              >
                {remainingUnreviewedCount === 0
                  ? `All ${normalizedQueue.length} triaged`
                  : `${remainingUnreviewedCount} unreviewed`}
              </span>

              {nextUnreviewedTicker !== null ? (
                <button
                  type="button"
                  data-testid="pulse-next-unreviewed-btn"
                  onClick={handleNextUnreviewed}
                  title={
                    onToggleReviewed && !isReviewed
                      ? `Mark ${normalizedTicker} reviewed & jump to ${nextUnreviewedTicker} (U)`
                      : `Jump to next unreviewed: ${nextUnreviewedTicker} (U)`
                  }
                  aria-label={`Next unreviewed stock: ${nextUnreviewedTicker}`}
                  className="print:hidden inline-flex h-7 min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 text-xs font-semibold text-[#7c5a00] transition-[background-color,border-color,transform] duration-150 hover:bg-[#fdf3d7] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                >
                  <span>Next Unreviewed →</span>
                  <kbd
                    aria-hidden="true"
                    className="hidden rounded border border-[var(--al-gold)] bg-white px-1 font-mono text-[10px] font-bold leading-4 text-[#7c5a00] dark:bg-[#161e2e] dark:text-[#f5d57a] sm:inline"
                  >
                    U
                  </kbd>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Scrollable Solid Body */}
        <div
          ref={bodyScrollRef}
          className="min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-5"
        >
          {/* Private Per-Ticker Note Banner / Inline Quick-Editor */}
          {savedNote && !noteEditorOpen ? (
            <button
              type="button"
              data-testid="pulse-saved-note-preview"
              onClick={handleOpenNoteEditorFromPreview}
              title={`Edit private note for ${normalizedTicker}: ${savedNote.note}`}
              className="print:hidden flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border border-amber-300 bg-[#fef9eb] px-3 py-2 text-left text-xs text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-amber-700 dark:bg-[#241d0c]"
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <NotebookPen
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 line-clamp-1 break-words font-medium">
                  {savedNote.note}
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                Edit
              </span>
            </button>
          ) : null}

          {noteEditorOpen ? (
            <div
              id="pulse-note-editor"
              data-testid="pulse-note-editor"
              className="print:hidden min-w-0 space-y-2 rounded-xl border border-[var(--al-gold)] bg-white p-3 text-[var(--al-on-surface)] shadow-sm dark:border-[var(--al-gold)] dark:bg-[#161e2e]"
            >
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-bold tracking-tight text-[var(--al-on-surface)]">
                  <NotebookPen
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    Private Note · {normalizedTicker}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                  {noteDraft.length}/{TICKER_NOTE_MAX_LENGTH}
                </span>
              </div>

              <input
                ref={noteInputRef}
                type="text"
                data-testid="pulse-note-input"
                aria-label={`Private 1-line note for ${normalizedTicker}`}
                maxLength={TICKER_NOTE_MAX_LENGTH}
                value={noteDraft}
                onChange={(e) =>
                  setNoteEditorState({
                    ticker: normalizedTicker,
                    draft: e.target.value.slice(0, TICKER_NOTE_MAX_LENGTH),
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    handleCloseNoteEditor();
                    return;
                  }
                  if (e.key === "Enter" && !e.altKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSaveNote();
                    return;
                  }
                  if (
                    e.key === "ArrowLeft" ||
                    e.key === "ArrowRight" ||
                    e.key === "r" ||
                    e.key === "R" ||
                    e.key === "u" ||
                    e.key === "U" ||
                    e.key === "p" ||
                    e.key === "P" ||
                    e.key === "b" ||
                    e.key === "B" ||
                    e.key === "c" ||
                    e.key === "C"
                  ) {
                    e.stopPropagation();
                  }
                }}
                placeholder="1-line reminder (e.g. Wait for CoWoS earnings pullback)…"
                className="w-full min-w-0 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-600 dark:bg-[#0f172a]"
              />

              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <span className="text-[10.5px] text-[var(--al-on-surface-muted)]">
                  Enter to save · Esc closes editor
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {savedNote ? (
                    <button
                      type="button"
                      data-testid="pulse-note-clear-btn"
                      onClick={handleClearNote}
                      className="inline-flex shrink-0 cursor-pointer items-center rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-rose-300 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#0f172a] dark:hover:border-rose-800 dark:hover:text-rose-400"
                    >
                      Clear
                    </button>
                  ) : null}
                  <button
                    type="button"
                    data-testid="pulse-note-cancel-btn"
                    onClick={handleCloseNoteEditor}
                    className="inline-flex shrink-0 cursor-pointer items-center rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#0f172a]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="pulse-note-save-btn"
                    onClick={handleSaveNote}
                    className="inline-flex shrink-0 cursor-pointer items-center rounded-lg border border-[var(--al-gold)] bg-[var(--al-gold-container)] px-2.5 py-1 text-[11px] font-semibold text-[var(--al-on-surface)] transition-[border-color,background-color,transform] duration-150 hover:border-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Headline Strip */}
          <section
            aria-label="Consensus headline summary"
            data-testid="instant-brief-headline"
            className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Pill
                  variant={SIGNAL_VARIANT[brief.consensusSignal]}
                  data-testid="instant-brief-consensus-pill"
                  className="uppercase tracking-wider"
                >
                  {brief.consensusSignal}
                </Pill>
                {brief.alignmentLabel ? (
                  <Pill variant="gray" className="normal-case">
                    {brief.alignmentLabel}
                  </Pill>
                ) : null}
              </div>

              {brief.latestTimestamp ? (
                <span className="font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                  {brief.latestTimestamp}
                </span>
              ) : null}
            </div>

            <div className="mt-3 grid grid-cols-3 divide-x divide-[var(--al-outline)] border-t border-[var(--al-outline)] pt-3">
              <div className="min-w-0 pr-2.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                  Desk Split
                </div>
                <div
                  data-testid="instant-brief-desk-split"
                  className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)]"
                >
                  {brief.deskSplit}
                </div>
              </div>

              <div className="min-w-0 px-2.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                  Mean Conv.
                </div>
                <div
                  data-testid="instant-brief-mean-conviction"
                  className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)]"
                >
                  {brief.meanConvictionLabel}
                </div>
              </div>

              <div className="min-w-0 pl-2.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                  Audited Evid.
                </div>
                <div
                  data-testid="instant-brief-audited-evidence"
                  className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)]"
                >
                  {brief.avgEvidenceLabel}
                </div>
              </div>
            </div>
          </section>

          {/* Key Price Levels Strip + Pre-Trade Event-Risk, 1D Move/Gap & Min-Ticket Affordability Pills */}
          {priceLevels || pulseMove1dPill || pulseCatalystPill || minTicketPill ? (
            <div className="min-w-0 space-y-2">
              {priceLevels ? (
                <section
                  aria-label="Key price levels"
                  data-testid="instant-brief-price-levels"
                  className="grid min-w-0 grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-outline)] sm:grid-cols-4"
                >
                  <div className="min-w-0 bg-[var(--al-surface-card)] px-3 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                      Spot
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)] sm:text-[13px]">
                      {priceLevels.spotLabel}
                    </div>
                  </div>

                  <div className="min-w-0 bg-[var(--al-surface-card)] px-3 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                      Stop / Support
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)] sm:text-[13px]">
                      {priceLevels.stopPriceLabel ? (
                        <>
                          <span className="whitespace-nowrap">
                            {priceLevels.stopPriceLabel}
                          </span>
                          {priceLevels.stopDeltaLabel ? (
                            <span className="whitespace-nowrap text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                              {" "}
                              · {priceLevels.stopDeltaLabel}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-[var(--al-on-surface-muted)]">—</span>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 bg-[var(--al-surface-card)] px-3 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                      Resistance
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)] sm:text-[13px]">
                      {priceLevels.resistancePriceLabel ? (
                        <>
                          <span className="whitespace-nowrap">
                            {priceLevels.resistancePriceLabel}
                          </span>
                          {priceLevels.resistanceDeltaLabel ? (
                            <span className="whitespace-nowrap text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                              {" "}
                              · {priceLevels.resistanceDeltaLabel}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-[var(--al-on-surface-muted)]">—</span>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 bg-[var(--al-surface-card)] px-3 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                      Spot R:R
                    </div>
                    <div
                      className={cn(
                        "mt-0.5 font-mono text-xs font-bold tabular-nums sm:text-[13px]",
                        priceLevels.spotRRTone === "neutral" &&
                          "text-[var(--al-on-surface)]",
                        priceLevels.spotRRTone === "muted" &&
                          "text-[var(--al-on-surface-muted)]",
                      )}
                      style={
                        priceLevels.spotRRTone === "emerald"
                          ? { color: "var(--al-green-fg)" }
                          : priceLevels.spotRRTone === "amber"
                            ? { color: "var(--al-amber-fg)" }
                            : undefined
                      }
                    >
                      {priceLevels.spotRRLabel}
                    </div>
                  </div>

                  {isPositiveFinite(priceLevels.stop) &&
                  priceLevels.stopPriceLabel ? (
                    <div className="col-span-2 flex min-w-0 flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 dark:bg-[#161e2e] sm:col-span-4 print:hidden">
                      <span className="min-w-0 truncate font-mono text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
                        {`Stop Alert · ${pulseStopDirection === "above" ? "≥" : "≤"} ${priceLevels.stopPriceLabel}`}
                      </span>
                      <button
                        type="button"
                        data-testid="pulse-arm-stop-btn"
                        data-armed={isStopArmed ? "true" : "false"}
                        data-direction={pulseStopDirection}
                        aria-pressed={isStopArmed}
                        onClick={handleArmPulseStop}
                        title={
                          isStopArmed
                            ? `Disarm ${normalizedTicker} protective stop (${pulseStopDirection === "above" ? "≥" : "≤"} ${priceLevels.stopPriceLabel})`
                            : `Arm 1-click protective stop for ${normalizedTicker} (${pulseStopDirection === "above" ? "≥" : "≤"} ${priceLevels.stopPriceLabel})`
                        }
                        className={cn(
                          "al-chip-btn print:hidden h-7 shrink-0 whitespace-nowrap px-2.5 py-0.5 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                          isStopArmed &&
                            "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
                        )}
                        style={
                          isStopArmed
                            ? {
                                backgroundColor: "var(--al-green-bg)",
                                color: "var(--al-green-fg)",
                              }
                            : undefined
                        }
                      >
                        {isStopArmed ? (
                          <>
                            <BellRing
                              className="size-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>✓ Stop Armed</span>
                          </>
                        ) : (
                          <>
                            <Bell
                              className="size-3 shrink-0"
                              style={{ color: "var(--al-gold)" }}
                              aria-hidden="true"
                            />
                            <span>Arm Stop</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : null}
                </section>
              ) : null}

              {pulseMove1dPill || pulseCatalystPill || minTicketPill ? (
                <div
                  data-testid="instant-brief-pretrade-pills"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {pulseCatalystPill ? (
                    <span
                      data-testid="pulse-catalyst-pill"
                      data-catalyst-kind={pulseCatalystPill.kind}
                      data-catalyst-tone={pulseCatalystPill.tone}
                      title={
                        pulseCatalystPill.kind === "earnings"
                          ? pulseCatalystPill.days === 0
                            ? "Earnings scheduled today — elevated event risk"
                            : `Next earnings on ${pulseCatalystPill.dateIso} (${pulseCatalystPill.days}d)`
                          : pulseCatalystPill.days === 0
                            ? `${pulseCatalystPill.label} (${pulseCatalystPill.dateIso})`
                            : `Upcoming dividend on ${pulseCatalystPill.dateIso} (${pulseCatalystPill.days}d)`
                      }
                      className={cn(
                        "inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums",
                        pulseCatalystPill.tone === "imminent"
                          ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200"
                          : pulseCatalystPill.tone === "dividend"
                            ? "border-[var(--al-gold)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)]"
                            : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                      )}
                    >
                      <Calendar
                        className="size-3 shrink-0"
                        style={
                          pulseCatalystPill.tone === "dividend"
                            ? { color: "var(--al-gold)" }
                            : undefined
                        }
                        aria-hidden="true"
                      />
                      <span className="truncate">{pulseCatalystPill.label}</span>
                    </span>
                  ) : null}

                  {pulseMove1dPill ? (
                    <span
                      data-testid="pulse-move-1d-pill"
                      data-move-tone={pulseMove1dPill.tone}
                      data-gap={pulseMove1dPill.isGap ? "true" : "false"}
                      title={pulseMove1dPill.title}
                      className={cn(
                        "inline-flex min-w-0 max-w-full shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums",
                        pulseMove1dPill.tone === "gap"
                          ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200"
                          : pulseMove1dPill.tone === "up"
                            ? "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-green-fg)]"
                            : pulseMove1dPill.tone === "down"
                              ? "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-red-fg)]"
                              : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                      )}
                      style={
                        pulseMove1dPill.tone === "up"
                          ? { color: "var(--al-green-fg)" }
                          : pulseMove1dPill.tone === "down"
                            ? { color: "var(--al-red-fg)" }
                            : pulseMove1dPill.tone === "flat"
                              ? { color: "var(--al-on-surface-muted)" }
                              : undefined
                      }
                    >
                      {pulseMove1dPill.label}
                    </span>
                  ) : null}

                  {minTicketPill ? (
                    <span
                      data-testid="pulse-min-ticket-pill"
                      title={minTicketPill.title}
                      className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-1 font-mono text-[11px] font-semibold leading-tight tabular-nums text-[var(--al-on-surface-muted)]"
                    >
                      <span className="truncate">{minTicketPill.label}</span>
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 3-Row Structured Synthesis Grid */}
          <section
            aria-label="Structured thesis synthesis"
            data-testid="instant-brief-synthesis"
            className="min-w-0 overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
          >
            <dl className="divide-y divide-[var(--al-outline)]">
              <div className="grid grid-cols-1 gap-1 px-3.5 py-2.5 sm:grid-cols-[132px_minmax(0,1fr)] sm:items-baseline sm:gap-3">
                <dt className="text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--al-on-surface-muted)]">
                  Core Thesis
                </dt>
                <dd className="min-w-0 break-words text-xs font-semibold leading-5 text-[var(--al-on-surface)]">
                  {brief.coreThesis}
                </dd>
              </div>

              <div className="grid grid-cols-1 gap-1 px-3.5 py-2.5 sm:grid-cols-[132px_minmax(0,1fr)] sm:items-baseline sm:gap-3">
                <dt className="text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--al-on-surface-muted)]">
                  Key Catalyst
                </dt>
                <dd className="min-w-0 break-words text-xs leading-5 text-[var(--al-on-surface)]">
                  {brief.keyCatalyst}
                </dd>
              </div>

              <div className="grid grid-cols-1 gap-1 px-3.5 py-2.5 sm:grid-cols-[132px_minmax(0,1fr)] sm:items-baseline sm:gap-3">
                <dt className="text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--al-on-surface-muted)]">
                  Invalidation / Risk
                </dt>
                <dd className="min-w-0 break-words text-xs leading-5 text-[var(--al-on-surface)]">
                  {brief.invalidationRisk}
                </dd>
              </div>
            </dl>
          </section>

          {/* Compact 4-Desk Votes Table */}
          <section
            aria-label="Specialist desk votes"
            data-testid="instant-brief-desk-table"
            className="min-w-0 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="al-eyebrow">Specialist Desk Votes</span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                {brief.deskRows.length}{" "}
                {brief.deskRows.length === 1 ? "desk" : "desks"}
              </span>
            </div>

            {brief.deskRows.length > 0 ? (
              <div className="overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)]">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                        <th scope="col" className="whitespace-nowrap px-3 py-2">
                          Desk
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-2.5 py-2"
                        >
                          Signal
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-2 py-2 text-right"
                        >
                          Conv.
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-2 py-2 text-right"
                        >
                          Evidence
                        </th>
                        <th scope="col" className="px-3 py-2">
                          1-Line Read
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--al-outline)]">
                      {brief.deskRows.map((row) => (
                        <tr
                          key={row.key}
                          className="align-top transition-colors hover:bg-[var(--al-hover)]"
                        >
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-[var(--al-on-surface)]">
                            {row.deskLabel}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5">
                            <Pill
                              variant={SIGNAL_VARIANT[row.signal]}
                              className="uppercase tracking-wider"
                            >
                              {row.signal}
                            </Pill>
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums text-[var(--al-on-surface)]">
                            {row.convictionLabel}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums text-[var(--al-on-surface-muted)]">
                            {row.evidenceLabel}
                          </td>
                          <td className="min-w-[160px] px-3 py-2.5 text-[11px] leading-4 text-[var(--al-on-surface-muted)]">
                            <span className="line-clamp-2 break-words">
                              {row.oneLine || "No 1-line read recorded."}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-4 text-xs leading-5 text-[var(--al-on-surface-muted)]">
                No cached desk cards for {normalizedTicker} yet. Open the full
                desk to run all 4 specialists.
              </div>
            )}
          </section>
        </div>

        {/* Solid Action Footer (execution, compare, dossier & desk paths) */}
        <div className="shrink-0 space-y-2 border-t border-[var(--al-outline)] bg-[var(--al-surface-elevated)] bg-white px-4 py-3 dark:bg-[#161e2e] sm:px-5">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="pulse-ask-chat-btn"
              onClick={handleAskChat}
              title={`Ask Evidence Chat about ${normalizedTicker} (C)`}
              aria-label={`Ask Chat about ${normalizedTicker}`}
              className="al-chip-btn al-print-hide print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              <MessageSquareText
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Ask Chat</span>
              <kbd
                data-testid="pulse-ask-chat-kbd"
                aria-hidden="true"
                className="hidden sm:inline-flex min-w-[1.0625rem] shrink-0 items-center justify-center rounded border border-slate-300 bg-white px-1 py-0.5 font-mono text-[9.5px] font-semibold leading-none text-[var(--al-on-surface-muted)] dark:border-slate-600 dark:bg-[#161e2e]"
              >
                C
              </kbd>
            </button>

            {priceLevels?.spot != null ? (
              <button
                type="button"
                data-testid="pulse-buy-check-btn"
                onClick={handleOpenBuyCheck}
                title={`Run 5-check Anti-FOMO Buy Check for ${normalizedTicker} (B)`}
                aria-label={`Run Buy Check for ${normalizedTicker}`}
                className="al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                <ShieldCheck
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Buy Check</span>
                <kbd
                  data-testid="pulse-buy-check-kbd"
                  aria-hidden="true"
                  className="hidden sm:inline-flex min-w-[1.125rem] shrink-0 items-center justify-center rounded border border-[var(--al-gold)] bg-white px-1 py-0.5 font-mono text-[10px] font-semibold leading-none text-[var(--al-gold)] dark:bg-[#0f172a]"
                >
                  B
                </kbd>
              </button>
            ) : null}

            {normalizedTicker && comparePeerTicker ? (
              <Link
                data-testid="pulse-compare-peer-link"
                href={`/tickers?ticker=${encodeURIComponent(normalizedTicker)}&compare=${encodeURIComponent(comparePeerTicker)}`}
                onClick={() => {
                  playDeskSound("tick");
                  handleClose();
                }}
                title={`Compare ${normalizedTicker} side-by-side against ${comparePeerTicker}`}
                className="al-chip-btn al-print-hide print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                <ArrowLeftRight
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Compare vs {comparePeerTicker}</span>
              </Link>
            ) : null}

            {hasAlertableLevels || isAlertsArmed ? (
              <button
                type="button"
                data-testid="pulse-arm-alerts-btn"
                aria-pressed={isAlertsArmed}
                data-armed={isAlertsArmed ? "true" : "false"}
                onClick={handleTogglePulseAlerts}
                title={
                  isAlertsArmed
                    ? `Disarm ${tickerAlerts.length} armed price ${tickerAlerts.length === 1 ? "alert" : "alerts"} for ${normalizedTicker}`
                    : `Arm Entry, Stop & Target price alerts for ${normalizedTicker}`
                }
                className={cn(
                  "al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isAlertsArmed &&
                    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                )}
                style={
                  isAlertsArmed
                    ? {
                        borderColor: "var(--al-gold)",
                        backgroundColor: "var(--al-gold-container)",
                        color: "var(--al-gold)",
                      }
                    : undefined
                }
              >
                {isAlertsArmed ? (
                  <>
                    <BellRing className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{`✓ Alerts Armed (${tickerAlerts.length})`}</span>
                  </>
                ) : (
                  <>
                    <Bell
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span className="truncate">Arm Alerts</span>
                  </>
                )}
              </button>
            ) : null}

            {pulseTradePlanDraft ? (
              <button
                type="button"
                data-testid="pulse-log-journal-btn"
                data-logged={isJustLogged ? "true" : "false"}
                data-in-journal={
                  isJustLogged || hasActiveJournalPlan ? "true" : "false"
                }
                disabled={isJustLogged}
                onClick={handleLogPulsePlan}
                title={logPlanTooltip}
                aria-label={
                  isJustLogged
                    ? `Logged ${normalizedTicker} trade plan to journal`
                    : hasActiveJournalPlan
                      ? `Log another ${normalizedTicker} plan (${pulseTradePlanDraft.sizeLabel}, ${activeTickerJournalCount} active in journal)`
                      : `Log ${normalizedTicker} trade plan (${pulseTradePlanDraft.sizeLabel}) to journal`
                }
                className={cn(
                  "al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:cursor-default disabled:opacity-100",
                  isJustLogged
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                    : hasActiveJournalPlan
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : undefined,
                )}
                style={
                  isJustLogged
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {isJustLogged ? (
                  <>
                    <ClipboardCheck
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">✓ Logged</span>
                  </>
                ) : hasActiveJournalPlan ? (
                  <>
                    <ClipboardCheck
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span className="truncate">In Journal</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span className="truncate">Log Plan</span>
                  </>
                )}
              </button>
            ) : null}

            <Link
              href={tradePlanHref}
              onClick={handleClose}
              data-testid="instant-brief-trade-plan-link"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "rounded-full px-2.5 text-xs font-semibold",
              )}
            >
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Trade Plan</span>
            </Link>

            {!comparePeerTicker ? (
              <Link
                href={compareHref}
                onClick={handleClose}
                data-testid="instant-brief-compare-peer-link"
                title={`Compare ${normalizedTicker} vs ${comparePeer}`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "max-w-full rounded-full px-2.5 text-xs font-semibold",
                )}
              >
                <Scale className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Compare vs {comparePeer}</span>
              </Link>
            ) : null}

            <Link
              href={dossierHref}
              onClick={handleClose}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "rounded-full px-2.5 text-xs font-semibold",
              )}
            >
              <FileText className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Jump to Dossier</span>
            </Link>
          </div>

          <div className="flex min-w-0 items-center justify-end">
            <Link
              href={deskHref}
              onClick={handleClose}
              className="al-gold-gradient inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:w-auto"
            >
              <span>Open Full Desk &amp; Trade Plan →</span>
            </Link>
          </div>
        </div>
      </aside>
    </div>,
        document.body,
      )}
      <BuyRealityCheckModal
        open={buyCheckOpen}
        onClose={() => setBuyCheckTicker(null)}
        ticker={normalizedTicker}
        companyName={resolvedCompanyName}
        spot={priceLevels?.spot ?? null}
        sma20={priceLevels?.sma20 ?? null}
        sma50={priceLevels?.sma50 ?? null}
        stop={priceLevels?.stop ?? null}
        target={priceLevels?.resistance ?? null}
        consensusSignal={brief.consensusSignal}
        evidencePct={brief.avgEvidencePct}
        daysToEarnings={buyCheckDaysToEarnings}
      />
    </>
  );
}
