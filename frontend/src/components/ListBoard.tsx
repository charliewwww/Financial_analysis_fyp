"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpDown,
  BookOpen,
  Briefcase,
  Calculator,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  Heart,
  Info,
  LoaderCircle,
  MessageSquareText,
  NotebookPen,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  ScanSearch,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

import * as api from "@/lib/api";
import { sanitizeThesisPreview } from "@/lib/citations";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { marketForTicker, useMarket } from "@/lib/market-context";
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
import { extractPriceLevels } from "@/lib/price-levels";
import { BatchProgress, batchStatusFor, useActiveBatch } from "@/components/BatchProgress";
import { BuyRealityCheckModal } from "@/components/BuyRealityCheckModal";
import { hasHorizonCall, HorizonBadges } from "@/components/HorizonCalls";
import { InstantThesisPulseModal } from "@/components/InstantThesisPulseModal";
import { TickerHoverPeek } from "@/components/TickerHoverPeek";
import {
  PortfolioRiskAllocator,
  type AllocatorWatchlistRow,
} from "@/components/PortfolioRiskAllocator";
import { WatchlistRiskGuard, type WatchlistRiskRow } from "@/components/WatchlistRiskGuard";
import { Pill, type PillVariant } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useOvernight,
} from "@/components/overnight/OvernightContext";
import { copyTextToClipboard, downloadMarkdownFile } from "@/lib/tear-sheet";
import {
  normalizeNoteTicker,
  useTickerNotes,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";
import { formatCostUsd, summarizeSpend } from "@/lib/token-cost";
import { useTradeJournal } from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";
import type { AgentSummary, HorizonMap, Signal, SignalCard } from "@/types/api";

type MarketCatalystItem = api.MarketCatalystItem;
type OutcomeBadge = api.OutcomeBadge;
type QuoteRow = api.QuoteRow;

type SortKey = "1d" | "1w" | "evidence" | "conviction" | "ticker";
type InvestorLens = "all" | "commuter" | "swing" | "compounder";
type QuickFilter =
  | "all"
  | "covered"
  | "bullish"
  | "mixed"
  | "neutral"
  | "bearish"
  | "favourites"
  | "setups"
  | "gaps"
  | "pinned";
type DeskConsensus = Signal | "MIXED";
type TacticalSetupKind = "pullback" | "breakout" | "bounce" | "split";
type WeeklySetupCueKind =
  | "pullback-entry"
  | "extended-1w"
  | "bounce-into-risk"
  | "downtrend-intact"
  | "high-evid-trend"
  | "high-conv-split";

interface InvestorLensOption {
  id: InvestorLens;
  label: string;
  tooltip: string;
  captionLead?: string;
  captionDetail?: string;
  icon?: LucideIcon;
}

const INVESTOR_LENS_KEY = "marketpulse-investor-lens";
const INVESTOR_LENS_EVENT = "marketpulse-investor-lens-change";

const INVESTOR_LENS_OPTIONS: readonly InvestorLensOption[] = [
  {
    id: "all",
    label: "All",
    tooltip: "Default universe order sorted by 1D, 1W, evidence, conviction, or ticker",
  },
  {
    id: "commuter",
    label: "Commuter",
    tooltip: "High-evidence (≥75%) setups ready for quick review",
    captionLead: "Commuter lens",
    captionDetail: "sorted by evidence rigor & clear desk consensus",
    icon: Briefcase,
  },
  {
    id: "swing",
    label: "Swing (5d)",
    tooltip: "Active short-term directional movers & catalysts",
    captionLead: "Swing (5d) lens",
    captionDetail: "sorted by short-term directional signal & 1d/1w momentum",
    icon: Zap,
  },
  {
    id: "compounder",
    label: "Compounder (12m)",
    tooltip: "High-conviction quality & lower-volatility holds",
    captionLead: "Compounder (12m) lens",
    captionDetail: "sorted by long-term BUY/HOLD stance & evidence depth",
    icon: ShieldCheck,
  },
] as const;

function isInvestorLens(value: string | null): value is InvestorLens {
  return (
    value === "all" ||
    value === "commuter" ||
    value === "swing" ||
    value === "compounder"
  );
}

function subscribeInvestorLens(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === INVESTOR_LENS_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(INVESTOR_LENS_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(INVESTOR_LENS_EVENT, handleCustom);
  };
}

function getInvestorLensSnapshot(): InvestorLens {
  if (typeof window === "undefined") return "all";
  try {
    const raw = window.localStorage.getItem(INVESTOR_LENS_KEY);
    return isInvestorLens(raw) ? raw : "all";
  } catch {
    return "all";
  }
}

function getServerInvestorLensSnapshot(): InvestorLens {
  return "all";
}

function writeInvestorLens(next: InvestorLens): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(INVESTOR_LENS_KEY, next);
    window.dispatchEvent(new Event(INVESTOR_LENS_EVENT));
  } catch {
    /* ignore storage quota / private mode failures */
  }
}

interface SpecialistVote {
  key: string;
  agentId: number | null;
  label: string;
  signal: Signal;
  conviction: number | null;
}

interface TickerDeskSummary {
  ticker: string;
  votes: SpecialistVote[];
  cards: SignalCard[];
  bullish: number;
  bearish: number;
  neutral: number;
  avgConviction: number | null;
  avgEvidencePct: number | null;
  consensus: DeskConsensus;
  latestCard: SignalCard;
  horizons?: HorizonMap;
  tooltip: string;
}

interface TacticalSetup {
  kind: TacticalSetupKind;
  label: string;
  tooltip: string;
}

interface WeeklySetupCue {
  kind: WeeklySetupCueKind;
  label: string;
  title: string;
}

const TICKER_COMPANY_NAMES: Record<string, string> = {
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

const SETUP_CUE_LEGEND_ITEMS: readonly {
  kind: WeeklySetupCueKind;
  label: string;
  rule: string;
}[] = [
  {
    kind: "pullback-entry",
    label: "Pullback entry",
    rule: "Bullish consensus + 1W dip ≤ -1.5%",
  },
  {
    kind: "high-evid-trend",
    label: "High-evid trend",
    rule: "Bullish consensus + ≥ 80% audited evidence",
  },
  {
    kind: "extended-1w",
    label: "Extended +1w",
    rule: "Bullish consensus + 1W rally ≥ +6.0%",
  },
  {
    kind: "bounce-into-risk",
    label: "Bounce into risk",
    rule: "Bearish consensus + 1W bounce ≥ +2.0%",
  },
  {
    kind: "downtrend-intact",
    label: "Downtrend intact",
    rule: "Bearish consensus + 1W slide ≤ -3.0%",
  },
  {
    kind: "high-conv-split",
    label: "High-conv split",
    rule: "Active 2B vs 2S specialist desk clash",
  },
];

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest('[contenteditable="true"], [contenteditable=""]'));
}

const DISABLED_AGENTS_KEY = "marketpulse-disabled-agents";
const SCAN_POLL_MS = 4_000;
const LIST_CATALYST_CACHE_TTL_MS = 5 * 60 * 1000;
const LIST_CATALYST_MAX_TICKERS = 20;
const LIST_IMMINENT_EARNINGS_DAYS = 14;
const LIST_UPCOMING_EARNINGS_DAYS = 90;
const LIST_IMMINENT_DIVIDEND_DAYS = 7;

interface ListCatalystCacheEntry {
  item: MarketCatalystItem | null;
  fetchedAt: number;
}

const listCatalystCache = new Map<string, ListCatalystCacheEntry>();

/** Clear the in-memory 5-minute watchlist catalyst cache (primarily for isolated tests). */
export function clearListCatalystCache(): void {
  listCatalystCache.clear();
}

function hasFreshListCatalystEntry(ticker: string, nowMs: number): boolean {
  const entry = listCatalystCache.get(ticker);
  if (!entry) return false;
  if (nowMs - entry.fetchedAt > LIST_CATALYST_CACHE_TTL_MS) {
    listCatalystCache.delete(ticker);
    return false;
  }
  return true;
}

function readFreshListCatalystsSnapshot(
  nowMs: number = Date.now(),
): Record<string, MarketCatalystItem> {
  const snapshot: Record<string, MarketCatalystItem> = {};
  for (const [ticker, entry] of listCatalystCache.entries()) {
    if (nowMs - entry.fetchedAt > LIST_CATALYST_CACHE_TTL_MS) {
      listCatalystCache.delete(ticker);
    } else if (entry.item) {
      snapshot[ticker] = entry.item;
    }
  }
  return snapshot;
}

export type ListCatalystPillTone = "amber" | "gold" | "muted";

export interface ListCatalystPill {
  label: string;
  tone: ListCatalystPillTone;
  title: string;
}

type MarketCatalystItemWithUpcoming = MarketCatalystItem & {
  upcoming_dividend_date?: string | null;
};

function extractIsoDateKey(isoDate: string | null | undefined): string | null {
  if (!isoDate || typeof isoDate !== "string") return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function resolveUpcomingDividendInfo(
  item: MarketCatalystItemWithUpcoming,
  now?: Date,
): { label: "Ex-Dividend" | "Dividend"; date: string } | null {
  const refDate = now && !Number.isNaN(now.getTime()) ? now : new Date();
  const todayIso = refDate.toISOString().slice(0, 10);

  const explicitUpcoming = extractIsoDateKey(item.upcoming_dividend_date);
  const exDivIso = extractIsoDateKey(item.ex_dividend_date);
  const divIso = extractIsoDateKey(item.dividend_date);

  if (explicitUpcoming) {
    const label =
      exDivIso != null && explicitUpcoming === exDivIso
        ? "Ex-Dividend"
        : "Dividend";
    return { label, date: explicitUpcoming };
  }

  const exDivUpcoming = exDivIso != null && exDivIso >= todayIso;
  const divUpcoming = divIso != null && divIso >= todayIso;

  if (exDivUpcoming && divUpcoming) {
    return exDivIso <= divIso
      ? { label: "Ex-Dividend", date: exDivIso }
      : { label: "Dividend", date: divIso };
  }
  if (divUpcoming) {
    return { label: "Dividend", date: divIso };
  }
  if (exDivUpcoming) {
    return { label: "Ex-Dividend", date: exDivIso };
  }

  if (
    typeof item.days_to_dividend === "number" &&
    Number.isFinite(item.days_to_dividend) &&
    item.days_to_dividend >= 0
  ) {
    const rawDiv = item.dividend_date?.trim() || null;
    if (rawDiv) return { label: "Dividend", date: rawDiv };
    const rawExDiv = item.ex_dividend_date?.trim() || null;
    if (rawExDiv) return { label: "Ex-Dividend", date: rawExDiv };
  }

  return null;
}

export function formatListCatalystPill(
  item: MarketCatalystItem | null | undefined,
  now?: Date,
): ListCatalystPill | null {
  if (!item) return null;

  const earningsDays =
    typeof item.days_to_earnings === "number" &&
    Number.isFinite(item.days_to_earnings) &&
    item.days_to_earnings >= 0
      ? Math.round(item.days_to_earnings)
      : null;

  // Priority 1: Imminent Earnings (0 <= days_to_earnings <= 14)
  if (earningsDays != null && earningsDays <= LIST_IMMINENT_EARNINGS_DAYS) {
    const earningsDate = item.earnings_date?.trim() || null;
    return {
      label: earningsDays === 0 ? "Earn today" : `Earn ${earningsDays}d`,
      tone: "amber",
      title: earningsDate
        ? `Earnings on ${earningsDate} (${earningsDays}d)`
        : earningsDays === 0
          ? "Earnings today"
          : `Earnings in ${earningsDays}d`,
    };
  }

  const dividendDays =
    typeof item.days_to_dividend === "number" &&
    Number.isFinite(item.days_to_dividend) &&
    item.days_to_dividend >= 0
      ? Math.round(item.days_to_dividend)
      : null;

  // Priority 2: Imminent Dividend (0 <= days_to_dividend <= 7)
  if (dividendDays != null && dividendDays <= LIST_IMMINENT_DIVIDEND_DAYS) {
    const upcoming = resolveUpcomingDividendInfo(item, now);
    const eventLabel = upcoming?.label ?? "Dividend";
    const dateText = upcoming?.date ?? item.dividend_date?.trim() ?? null;
    return {
      label: dividendDays === 0 ? "Div today" : `Div ${dividendDays}d`,
      tone: "gold",
      title: dateText
        ? `${eventLabel} on ${dateText} (${dividendDays}d)`
        : dividendDays === 0
          ? `${eventLabel} today`
          : `${eventLabel} in ${dividendDays}d`,
    };
  }

  // Priority 3: Upcoming Earnings (15 <= days_to_earnings <= 90)
  if (
    earningsDays != null &&
    earningsDays > LIST_IMMINENT_EARNINGS_DAYS &&
    earningsDays <= LIST_UPCOMING_EARNINGS_DAYS
  ) {
    const earningsDate = item.earnings_date?.trim() || null;
    return {
      label: `Earn ${earningsDays}d`,
      tone: "muted",
      title: earningsDate
        ? `Next Earnings on ${earningsDate} (${earningsDays}d)`
        : `Next Earnings in ${earningsDays}d`,
    };
  }

  return null;
}

const SPECIALIST_SORT_RANK: Record<string, number> = {
  "Supply Chain": 0,
  Momentum: 1,
  Value: 2,
  Risk: 3,
};

const CONSENSUS_VARIANT: Record<DeskConsensus, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
  MIXED: "gray",
};

function readDisabledAgentIds(): Set<number> {
  try {
    const raw = localStorage.getItem(DISABLED_AGENTS_KEY);
    const ids = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === "number") : []);
  } catch {
    return new Set();
  }
}

async function fetchRecentSignals(): Promise<SignalCard[]> {
  const all: SignalCard[] = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  while (all.length < total && page <= 5) {
    const response = await api.fetchSignals({ page, page_size: 100 });
    total = response.total;
    all.push(...response.items);
    if (response.items.length === 0) break;
    page += 1;
  }
  return all;
}

function shortSpecialistName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "Analyst";
  const lower = trimmed.toLowerCase();
  if (lower.includes("supply")) return "Supply Chain";
  if (lower.includes("momentum")) return "Momentum";
  if (lower.includes("value")) return "Value";
  if (lower.includes("risk")) return "Risk";
  return trimmed.replace(/\s+analyst$/i, "");
}

function deriveConsensus(bullish: number, bearish: number, neutral: number): DeskConsensus {
  if (bullish > bearish && bullish >= neutral) return "BULLISH";
  if (bearish > bullish && bearish >= neutral) return "BEARISH";
  if (bullish > 0 && bearish > 0 && bullish === bearish && bullish >= neutral) return "MIXED";
  return "NEUTRAL";
}

function pickDivergentComparePair(
  rows: QuoteRow[],
  deskByTicker: Map<string, TickerDeskSummary>,
): [string, string] | null {
  const seen = new Set<string>();
  const covered: TickerDeskSummary[] = [];

  for (const row of rows) {
    const key = row.ticker.trim().toUpperCase();
    if (!key || seen.has(key)) continue;
    const desk = deskByTicker.get(key);
    if (!desk) continue;
    seen.add(key);
    covered.push(desk);
  }

  if (covered.length < 2) return null;

  const netScore = (desk: TickerDeskSummary) =>
    (desk.bullish - desk.bearish) / Math.max(1, desk.votes.length);

  const byBullishStrength = (a: TickerDeskSummary, b: TickerDeskSummary) => {
    const scoreDiff = netScore(b) - netScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    const convDiff = (b.avgConviction ?? 0) - (a.avgConviction ?? 0);
    if (convDiff !== 0) return convDiff;
    if (b.votes.length !== a.votes.length) return b.votes.length - a.votes.length;
    return a.ticker.localeCompare(b.ticker);
  };

  const byBearishStrength = (a: TickerDeskSummary, b: TickerDeskSummary) => {
    const scoreDiff = netScore(a) - netScore(b);
    if (scoreDiff !== 0) return scoreDiff;
    const convDiff = (b.avgConviction ?? 0) - (a.avgConviction ?? 0);
    if (convDiff !== 0) return convDiff;
    if (b.votes.length !== a.votes.length) return b.votes.length - a.votes.length;
    return a.ticker.localeCompare(b.ticker);
  };

  const byCoverageStrength = (a: TickerDeskSummary, b: TickerDeskSummary) => {
    const convDiff = (b.avgConviction ?? 0) - (a.avgConviction ?? 0);
    if (convDiff !== 0) return convDiff;
    if (b.votes.length !== a.votes.length) return b.votes.length - a.votes.length;
    return a.ticker.localeCompare(b.ticker);
  };

  const bullish = covered.filter((d) => d.consensus === "BULLISH").sort(byBullishStrength);
  const bearish = covered.filter((d) => d.consensus === "BEARISH").sort(byBearishStrength);
  const mixed = covered.filter((d) => d.consensus === "MIXED").sort(byCoverageStrength);
  const neutral = covered.filter((d) => d.consensus === "NEUTRAL").sort(byCoverageStrength);

  if (bullish.length > 0 && bearish.length > 0) {
    return [bullish[0].ticker, bearish[0].ticker];
  }
  if (bullish.length > 0 && mixed.length > 0) {
    return [bullish[0].ticker, mixed[0].ticker];
  }
  if (bullish.length > 0 && neutral.length > 0) {
    return [bullish[0].ticker, neutral[0].ticker];
  }
  if (bearish.length > 0 && mixed.length > 0) {
    return [mixed[0].ticker, bearish[0].ticker];
  }
  if (bearish.length > 0 && neutral.length > 0) {
    return [neutral[0].ticker, bearish[0].ticker];
  }

  const ranked = [...covered].sort(byCoverageStrength);
  return [ranked[0].ticker, ranked[1].ticker];
}

function isNewerCard(candidate: SignalCard, current: SignalCard): boolean {
  if (candidate.created_at !== current.created_at) {
    return candidate.created_at > current.created_at;
  }
  return candidate.id > current.id;
}

type ListSnapshotRow = Record<string, unknown>;

type ListSignalCardWithTelemetry = SignalCard & {
  prices_snapshot?: ListSnapshotRow[];
  technicals_snapshot?: ListSnapshotRow[];
  raw_pipeline_state?:
    | string
    | {
        prices?: unknown;
        technicals?: unknown;
        [key: string]: unknown;
      }
    | null;
};

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function coerceListSnapshotArray(value: unknown): ListSnapshotRow[] | undefined {
  if (Array.isArray(value)) {
    const rows = value.filter(
      (item): item is ListSnapshotRow =>
        item != null && typeof item === "object" && !Array.isArray(item),
    );
    return rows.length > 0 ? rows : undefined;
  }
  if (value != null && typeof value === "object") {
    return [value as ListSnapshotRow];
  }
  return undefined;
}

function parseListRawPipelineState(
  raw: ListSignalCardWithTelemetry["raw_pipeline_state"],
): { prices?: ListSnapshotRow[]; technicals?: ListSnapshotRow[] } | null {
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
  const prices = coerceListSnapshotArray(obj.prices);
  const technicals = coerceListSnapshotArray(obj.technicals);
  if (!prices && !technicals) return null;
  return { prices, technicals };
}

function normalizeListCardTelemetry(card: SignalCard): SignalCard {
  const extended = card as ListSignalCardWithTelemetry;
  const priceRows =
    Array.isArray(card.price_snapshot) && card.price_snapshot.length > 0
      ? card.price_snapshot
      : Array.isArray(extended.prices_snapshot) &&
          extended.prices_snapshot.length > 0
        ? extended.prices_snapshot
        : undefined;
  const techRows =
    Array.isArray(card.technical_snapshot) && card.technical_snapshot.length > 0
      ? card.technical_snapshot
      : Array.isArray(extended.technicals_snapshot) &&
          extended.technicals_snapshot.length > 0
        ? extended.technicals_snapshot
        : undefined;

  if (priceRows && techRows) {
    if (priceRows === card.price_snapshot && techRows === card.technical_snapshot) {
      return card;
    }
    return {
      ...card,
      price_snapshot: priceRows,
      technical_snapshot: techRows,
    };
  }

  const rawState = parseListRawPipelineState(extended.raw_pipeline_state);
  const nextPrices = priceRows ?? rawState?.prices;
  const nextTechs = techRows ?? rawState?.technicals;
  if (!nextPrices && !nextTechs) return card;

  return {
    ...card,
    price_snapshot: nextPrices,
    technical_snapshot: nextTechs,
  };
}

function cardHasTechnicalTelemetry(card: SignalCard | null | undefined): boolean {
  if (!card) return false;
  const normalized = normalizeListCardTelemetry(card);
  return (
    Array.isArray(normalized.technical_snapshot) &&
    normalized.technical_snapshot.length > 0
  );
}

interface ListBuyCheckLevels {
  spot: number | null;
  sma20: number | null;
  sma50: number | null;
  stop: number | null;
  target: number | null;
}

function resolveListBuyCheckLevels(
  cards: readonly SignalCard[],
  ticker: string,
  liveSpot: number | null,
): ListBuyCheckLevels {
  const normalizedTicker = ticker.trim().toUpperCase();
  const isHk = marketForTicker(normalizedTicker) === "hk";
  const resolvedLiveSpot = isPositiveFiniteNumber(liveSpot) ? liveSpot : null;

  let snapshotSpot: number | null = null;
  let sma20: number | null = null;
  let sma50: number | null = null;
  let supportBelowSpot: number | null = null;
  let fallbackSupport: number | null = null;
  let invalidationBelowSpot: number | null = null;
  let resistanceAboveSpot: number | null = null;
  let fallbackResistance: number | null = null;

  // First pass: capture real snapshot spot if live quote is missing
  const normalizedCards = cards.map((card) => normalizeListCardTelemetry(card));
  for (const card of normalizedCards) {
    const rawLevels = extractPriceLevels(card);
    if (snapshotSpot == null && isPositiveFiniteNumber(rawLevels.spotPrice)) {
      snapshotSpot = rawLevels.spotPrice;
    }
  }

  const spot = resolvedLiveSpot ?? snapshotSpot;

  for (const card of normalizedCards) {
    const hasPriceRows =
      Array.isArray(card.price_snapshot) && card.price_snapshot.length > 0;
    const cardForExtraction =
      !hasPriceRows && spot != null
        ? {
            ...card,
            price_snapshot: [
              {
                ticker: normalizedTicker,
                price: spot,
                currency: isHk ? "HKD" : "USD",
              },
            ],
          }
        : card;

    const levels = extractPriceLevels(cardForExtraction);

    if (sma20 == null && isPositiveFiniteNumber(levels.sma20)) {
      sma20 = levels.sma20;
    }
    if (sma50 == null && isPositiveFiniteNumber(levels.sma50)) {
      sma50 = levels.sma50;
    }
    if (isPositiveFiniteNumber(levels.supportPrice)) {
      if (fallbackSupport == null) fallbackSupport = levels.supportPrice;
      if (
        supportBelowSpot == null &&
        (spot == null || levels.supportPrice < spot)
      ) {
        supportBelowSpot = levels.supportPrice;
      }
    }
    if (
      invalidationBelowSpot == null &&
      isPositiveFiniteNumber(levels.invalidationPrice) &&
      (spot == null || levels.invalidationPrice < spot)
    ) {
      invalidationBelowSpot = levels.invalidationPrice;
    }
    if (isPositiveFiniteNumber(levels.resistancePrice)) {
      if (fallbackResistance == null) fallbackResistance = levels.resistancePrice;
      if (
        resistanceAboveSpot == null &&
        (spot == null || levels.resistancePrice > spot)
      ) {
        resistanceAboveSpot = levels.resistancePrice;
      }
    }
  }

  const stop =
    supportBelowSpot ??
    invalidationBelowSpot ??
    (spot != null && sma50 != null && sma50 < spot ? sma50 : null) ??
    fallbackSupport;

  const target = resistanceAboveSpot ?? fallbackResistance;

  return { spot, sma20, sma50, stop, target };
}

function buildDeskByTicker(
  cards: SignalCard[],
  agentList: AgentSummary[],
): Map<string, TickerDeskSummary> {
  const agentNameById = new Map<number, string>();
  for (const agent of agentList) {
    agentNameById.set(agent.id, shortSpecialistName(agent.name));
  }

  const grouped = new Map<string, { perAgent: Map<string, SignalCard>; latestCard: SignalCard }>();

  for (const card of cards) {
    const tickerKey = card.ticker.trim().toUpperCase();
    if (!tickerKey) continue;
    const slotKey = card.agent_id != null ? `agent:${card.agent_id}` : "default";
    let entry = grouped.get(tickerKey);
    if (!entry) {
      entry = { perAgent: new Map([[slotKey, card]]), latestCard: card };
      grouped.set(tickerKey, entry);
      continue;
    }
    const prev = entry.perAgent.get(slotKey);
    if (!prev || isNewerCard(card, prev)) {
      entry.perAgent.set(slotKey, card);
    }
    if (isNewerCard(card, entry.latestCard)) {
      entry.latestCard = card;
    }
  }

  const result = new Map<string, TickerDeskSummary>();
  for (const [tickerKey, entry] of grouped.entries()) {
    const dedupedCards = Array.from(entry.perAgent.values());
    const votes: SpecialistVote[] = dedupedCards.map((card) => {
      const label =
        card.agent_id != null
          ? agentNameById.get(card.agent_id) ?? `Analyst #${card.agent_id}`
          : "Analyst";
      const statedConviction =
        card.conviction_stated !== false &&
        typeof card.conviction === "number" &&
        Number.isFinite(card.conviction) &&
        card.conviction > 0
          ? card.conviction
          : null;
      return {
        key: card.agent_id != null ? `agent:${card.agent_id}` : `card:${card.id}`,
        agentId: card.agent_id,
        label,
        signal: card.signal,
        conviction: statedConviction,
      };
    });

    votes.sort((a, b) => {
      const ra = SPECIALIST_SORT_RANK[a.label] ?? 99;
      const rb = SPECIALIST_SORT_RANK[b.label] ?? 99;
      if (ra !== rb) return ra - rb;
      const nameCmp = a.label.localeCompare(b.label);
      if (nameCmp !== 0) return nameCmp;
      return (a.agentId ?? 0) - (b.agentId ?? 0);
    });

    let bullish = 0;
    let bearish = 0;
    let neutral = 0;
    let convictionSum = 0;
    let convictionCount = 0;
    for (const vote of votes) {
      if (vote.signal === "BULLISH") bullish += 1;
      else if (vote.signal === "BEARISH") bearish += 1;
      else neutral += 1;
      if (vote.conviction != null) {
        convictionSum += vote.conviction;
        convictionCount += 1;
      }
    }
    const avgConviction = convictionCount > 0 ? convictionSum / convictionCount : null;

    let evidenceSum = 0;
    let evidenceCount = 0;
    for (const card of dedupedCards) {
      if (typeof card.confidence === "number" && Number.isFinite(card.confidence)) {
        const scaled = card.confidence <= 1 ? card.confidence * 100 : card.confidence;
        evidenceSum += Math.max(0, Math.min(100, scaled));
        evidenceCount += 1;
      }
    }
    const avgEvidencePct = evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;

    let horizons: HorizonMap | undefined = hasHorizonCall(entry.latestCard.horizons)
      ? entry.latestCard.horizons
      : undefined;
    if (!horizons) {
      const withHorizons = dedupedCards
        .filter((card) => hasHorizonCall(card.horizons))
        .sort((a, b) => (isNewerCard(a, b) ? -1 : 1));
      horizons = withHorizons[0]?.horizons;
    }

    const tooltip = votes
      .map((vote) => {
        const conv =
          typeof vote.conviction === "number" && Number.isFinite(vote.conviction)
            ? ` (${Math.round(vote.conviction)}/5)`
            : "";
        return `${vote.label}: ${vote.signal}${conv}`;
      })
      .join(" · ");

    result.set(tickerKey, {
      ticker: tickerKey,
      votes,
      cards: dedupedCards,
      bullish,
      bearish,
      neutral,
      avgConviction,
      avgEvidencePct,
      consensus: deriveConsensus(bullish, bearish, neutral),
      latestCard: entry.latestCard,
      horizons,
      tooltip,
    });
  }

  return result;
}

function deriveTacticalSetup(
  change1d: number | null,
  desk?: TickerDeskSummary,
): TacticalSetup | null {
  if (!desk) return null;
  const total = desk.votes.length;
  const moveLabel = change1d == null ? null : pctText(change1d);
  const dissentNote =
    desk.bullish > 0 && desk.bearish > 0
      ? ` Desk also shows dissent (${desk.bullish} bullish vs ${desk.bearish} bearish).`
      : "";

  if (change1d != null && change1d <= -0.5 && desk.consensus === "BULLISH") {
    return {
      kind: "pullback",
      label: "Pullback · Bullish Desk",
      tooltip: `Buy-the-dip cue: price is ${moveLabel} today while the specialist desk leans bullish (${desk.bullish}/${total}).${dissentNote}`,
    };
  }
  if (change1d != null && change1d >= 1.0 && desk.consensus === "BULLISH") {
    return {
      kind: "breakout",
      label: "Breakout · Aligned",
      tooltip: `Momentum confirmation: price is ${moveLabel} today in sync with a bullish specialist desk (${desk.bullish}/${total}).${dissentNote}`,
    };
  }
  if (change1d != null && change1d >= 0.5 && desk.consensus === "BEARISH") {
    return {
      kind: "bounce",
      label: "Bounce · Bearish Desk",
      tooltip: `Fade / caution cue: price is bouncing ${moveLabel} today against a bearish specialist desk (${desk.bearish}/${total}).${dissentNote}`,
    };
  }
  if (desk.bullish > 0 && desk.bearish > 0) {
    return {
      kind: "split",
      label: "Split Debate",
      tooltip: `Contested desk: specialists hold opposing directional views (${desk.bullish} bullish vs ${desk.bearish} bearish).`,
    };
  }
  return null;
}

function deriveWeeklySetupCue(
  change1w: number | null | undefined,
  desk?: TickerDeskSummary,
): WeeklySetupCue | null {
  if (!desk) return null;
  const has1w = change1w != null && Number.isFinite(change1w);

  if (has1w) {
    if (desk.consensus === "BULLISH" && change1w <= -1.5) {
      return {
        kind: "pullback-entry",
        label: "Pullback entry",
        title: "Bullish consensus on a 1-week dip — check 20d/50d SMA entry",
      };
    }
    if (desk.consensus === "BULLISH" && change1w >= 6.0) {
      return {
        kind: "extended-1w",
        label: "Extended +1w",
        title: "Strong 1-week rally — watch for pullback before chasing",
      };
    }
    if (desk.consensus === "BEARISH" && change1w >= 2.0) {
      return {
        kind: "bounce-into-risk",
        label: "Bounce into risk",
        title: "Rallying against bearish 4-desk consensus",
      };
    }
    if (desk.consensus === "BEARISH" && change1w <= -3.0) {
      return {
        kind: "downtrend-intact",
        label: "Downtrend intact",
        title: "Bearish consensus confirmed by a 1-week slide",
      };
    }
  }

  if (
    desk.consensus === "BULLISH" &&
    desk.avgEvidencePct != null &&
    desk.avgEvidencePct >= 80
  ) {
    return {
      kind: "high-evid-trend",
      label: "High-evid trend",
      title: "Bullish consensus backed by ≥80% audited evidence",
    };
  }

  if (
    (desk.consensus === "NEUTRAL" || desk.consensus === "MIXED") &&
    desk.bullish >= 2 &&
    desk.bearish >= 2
  ) {
    return {
      kind: "high-conv-split",
      label: "High-conv split",
      title: "Active bull vs bear specialist clash (2B/2S) — inspect debate before sizing",
    };
  }

  return null;
}

function priceText(price: number | null): string {
  if (price == null) return "—";
  return price.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const LIST_GAP_THRESHOLD_PCT = 3.0;
const LIST_GAP_TOOLTIP =
  "Large ≥3% single-session move — verify stop & sizing before market open";

export interface ListGapBadge {
  tone: "green" | "red";
  rounded1: number;
  title: string;
}

export function roundPct1(value: number): number {
  return (
    (Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 10)) /
    10
  );
}

export function deriveListGapBadge(
  pct: number | null | undefined,
): ListGapBadge | null {
  if (pct == null || !Number.isFinite(pct)) return null;
  const rounded1 = roundPct1(pct);
  if (Math.abs(rounded1) < LIST_GAP_THRESHOLD_PCT) return null;
  return {
    tone: rounded1 > 0 ? "green" : "red",
    rounded1,
    title: LIST_GAP_TOOLTIP,
  };
}

function pctText(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const rounded1 = roundPct1(value);
  if (rounded1 === 0) return "0.0%";
  const sign = rounded1 > 0 ? "+" : "";
  return `${sign}${rounded1.toFixed(1)}%`;
}

function pctColor(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "var(--al-on-surface-muted)";
  const rounded1 = roundPct1(value);
  if (rounded1 === 0) return "var(--al-on-surface-muted)";
  return rounded1 > 0 ? "var(--al-bullish)" : "var(--al-bearish)";
}

function volumeText(value: number | null): string {
  if (value == null) return "—";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(value);
}

function scannedLabel(epochSeconds: number | undefined): string {
  if (!epochSeconds) return "";
  const date = new Date(epochSeconds * 1000);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

const QUICK_FILTER_LABELS: Record<QuickFilter, string> = {
  all: "All",
  covered: "Covered",
  bullish: "Bullish",
  mixed: "Mixed",
  neutral: "Neutral",
  bearish: "Bearish",
  favourites: "Favourites",
  setups: "Setups",
  gaps: "Gaps (≥3%)",
  pinned: "Pinned",
};

const SORT_LABELS: Record<SortKey, string> = {
  "1d": "1D",
  "1w": "1W",
  evidence: "Evidence",
  conviction: "Conviction",
  ticker: "A–Z",
};

function escapeMarkdownCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function getSavedNoteForTicker(
  ticker: string,
  notes: Readonly<Record<string, TickerNoteEntry>>,
): TickerNoteEntry | null {
  const normalized = normalizeNoteTicker(ticker);
  if (normalized && notes[normalized]) return notes[normalized];
  const upper = ticker.trim().toUpperCase();
  if (upper && notes[upper]) return notes[upper];
  return null;
}

export interface ListShortlistRow {
  ticker: string;
  company?: string | null;
  sector?: string | null;
  sectors?: readonly string[] | null;
  price?: number | null;
  currency?: string | null;
  change1dPct?: number | null;
  change_1d_pct?: number | null;
  signal?: string | null;
  conviction?: number | null;
  evidencePct?: number | null;
}

export interface BuildListShortlistOptions {
  market?: string;
  filterSummary?: string;
  maxRows?: number;
}

const DEFAULT_SHORTLIST_MAX_ROWS = 25;

function formatShortlistMarketLabel(market: string | undefined): string {
  const raw = market?.trim() ?? "";
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (lower === "hk" || lower === "hkex") return "HKEX";
  if (lower === "us") return "US";
  return raw.toUpperCase();
}

function formatShortlistEvidence(evidencePct: number | null | undefined): string {
  if (typeof evidencePct !== "number" || !Number.isFinite(evidencePct)) {
    return "—";
  }
  const scaled =
    evidencePct > 0 && evidencePct <= 1 ? evidencePct * 100 : evidencePct;
  return `${Math.round(Math.max(0, Math.min(100, scaled)))}%`;
}

function formatShortlistPriceAndChange(
  row: ListShortlistRow,
  tickerKey: string,
  marketLabel: string,
): string {
  const hasPrice =
    typeof row.price === "number" && Number.isFinite(row.price);
  const raw1d =
    row.change1dPct !== undefined ? row.change1dPct : (row.change_1d_pct ?? null);
  const has1d = typeof raw1d === "number" && Number.isFinite(raw1d);

  if (!hasPrice && !has1d) return "—";

  const isHk =
    row.currency?.trim().toUpperCase() === "HKD" ||
    tickerKey.endsWith(".HK") ||
    marketLabel === "HKEX";
  const pricePrefix = isHk ? "HK$" : "$";
  const pricePart = hasPrice
    ? `${pricePrefix}${priceText(row.price as number)}`
    : "—";
  const changePart = has1d ? pctText(raw1d as number) : "—";
  return `${pricePart} / ${changePart}`;
}

export function buildListShortlistMarkdown(
  rows: readonly ListShortlistRow[],
  options?: BuildListShortlistOptions,
): string {
  if (!rows || rows.length === 0) return "";

  const rawMax = options?.maxRows;
  const maxRows =
    typeof rawMax === "number" && Number.isFinite(rawMax) && rawMax > 0
      ? Math.floor(rawMax)
      : DEFAULT_SHORTLIST_MAX_ROWS;
  const shownRows = rows.slice(0, maxRows);
  const marketLabel = formatShortlistMarketLabel(options?.market);
  const filterSummary = options?.filterSummary?.trim() ?? "";

  let heading = "# MarketPulse Screener Shortlist";
  if (marketLabel && filterSummary) {
    heading += ` — ${marketLabel} (${filterSummary})`;
  } else if (marketLabel) {
    heading += ` — ${marketLabel}`;
  } else if (filterSummary) {
    heading += ` (${filterSummary})`;
  }

  const countLabel =
    rows.length === 1 ? "1 stock shown" : `${rows.length} stocks shown`;
  const summaryLine =
    rows.length > shownRows.length
      ? `${countLabel} (showing top ${shownRows.length} of ${rows.length})`
      : countLabel;

  const lines: string[] = [
    heading,
    "",
    summaryLine,
    "",
    "| Ticker | Company | Sector | Price / 1D | Signal | Conviction | Evidence |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const row of shownRows) {
    const tickerKey = row.ticker.trim().toUpperCase();
    const tickerCell = tickerKey || "—";
    const companyCell =
      row.company !== undefined
        ? row.company?.trim() || "—"
        : (TICKER_COMPANY_NAMES[tickerKey] ?? "—");
    const sectorCell =
      typeof row.sector === "string" && row.sector.trim()
        ? row.sector.trim()
        : Array.isArray(row.sectors) && row.sectors.length > 0
          ? row.sectors
              .map((s) => s.trim())
              .filter(Boolean)
              .join(" · ") || "—"
          : "—";
    const priceChangeCell = formatShortlistPriceAndChange(
      row,
      tickerKey,
      marketLabel,
    );
    const signalCell =
      typeof row.signal === "string" && row.signal.trim()
        ? row.signal.trim().toUpperCase()
        : "—";
    const convictionCell =
      typeof row.conviction === "number" && Number.isFinite(row.conviction)
        ? `${row.conviction.toFixed(1)}/5`
        : "—";
    const evidenceCell = formatShortlistEvidence(row.evidencePct);

    lines.push(
      `| ${escapeMarkdownCell(tickerCell)} | ${escapeMarkdownCell(companyCell)} | ${escapeMarkdownCell(sectorCell)} | ${escapeMarkdownCell(priceChangeCell)} | ${escapeMarkdownCell(signalCell)} | ${escapeMarkdownCell(convictionCell)} | ${escapeMarkdownCell(evidenceCell)} |`,
    );
  }

  lines.push("");
  lines.push(
    "> Not financial advice. Generated by MarketPulse for research & educational use.",
  );

  return lines.join("\n");
}

const TRADINGVIEW_NYSE_TICKERS = new Set<string>([
  "LLY",
  "TSM",
  "JPM",
  "BAC",
  "V",
  "MA",
  "UNH",
  "JNJ",
  "WMT",
  "XOM",
  "CVX",
  "PG",
  "KO",
  "DIS",
  "ORCL",
  "CRM",
  "BA",
  "GS",
  "MS",
  "CAT",
  "NKE",
  "GE",
  "IBM",
  "BABA",
  "UBER",
  "SPOT",
  "SNOW",
]);

const TRADINGVIEW_NASDAQ_TICKERS = new Set<string>([
  "NVDA",
  "MSFT",
  "AAPL",
  "AMZN",
  "GOOGL",
  "GOOG",
  "META",
  "TSLA",
  "AMD",
  "AVGO",
  "NFLX",
  "INTC",
  "QCOM",
  "MU",
  "ASML",
  "ARM",
  "COST",
  "CSCO",
  "ADBE",
  "INTU",
  "TXN",
  "AMAT",
  "LRCX",
  "KLAC",
  "MRVL",
  "CRWD",
  "PANW",
  "PLTR",
  "SHOP",
  "COIN",
  "MSTR",
]);

/**
 * Format a MarketPulse ticker into a TradingView-compatible watchlist symbol.
 * - HKEX (`*.HK`): strips leading zeros from numeric code (`0700.HK` -> `HKEX:700`).
 * - Known US NYSE / NASDAQ symbols: prefixes with `NYSE:` or `NASDAQ:`.
 * - Unmapped symbols: falls back cleanly to the normalized bare symbol (`SYM`).
 */
export function formatTradingViewSymbol(ticker: string): string {
  const normalized = ticker.trim().toUpperCase();
  if (!normalized) return "";

  if (normalized.endsWith(".HK")) {
    const code = normalized.slice(0, -3).trim();
    if (!code) return "";
    const stripped = /^\d+$/.test(code) ? code.replace(/^0+(?=\d)/, "") : code;
    return `HKEX:${stripped}`;
  }

  if (TRADINGVIEW_NASDAQ_TICKERS.has(normalized)) {
    return `NASDAQ:${normalized}`;
  }
  if (TRADINGVIEW_NYSE_TICKERS.has(normalized)) {
    return `NYSE:${normalized}`;
  }

  return normalized;
}

/**
 * Format a list of tickers into a comma-separated TradingView watchlist string,
 * normalizing and deduplicating while preserving first-seen order.
 */
export function formatTradingViewWatchlist(tickers: readonly string[]): string {
  const formatted: string[] = [];
  const seen = new Set<string>();
  for (const ticker of tickers) {
    const symbol = formatTradingViewSymbol(ticker);
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    formatted.push(symbol);
  }
  return formatted.join(", ");
}

export function watchlistPacketFilename(
  market: string,
  date: Date = new Date(),
): string {
  const slug =
    market
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "us";
  const isoDate = Number.isNaN(date.getTime())
    ? new Date().toISOString().slice(0, 10)
    : date.toISOString().slice(0, 10);
  return `marketpulse-watchlist-${slug}-${isoDate}.md`;
}

function buildWatchlistPacketMarkdown(params: {
  market: string;
  currency: string;
  investorLens: InvestorLens;
  quickFilter: QuickFilter;
  inBookOnly?: boolean;
  notedOnly?: boolean;
  unreviewedOnly?: boolean;
  sector: string;
  query: string;
  sort: SortKey;
  totalUniverseCount: number;
  visibleRows: QuoteRow[];
  deskByTicker: Map<string, TickerDeskSummary>;
  setupCueByTicker: Map<string, WeeklySetupCue>;
  setupByTicker: Map<string, TacticalSetup>;
  generatedAt?: Date;
}): string {
  const {
    market,
    currency,
    investorLens,
    quickFilter,
    inBookOnly = false,
    notedOnly = false,
    unreviewedOnly = false,
    sector,
    query,
    sort,
    totalUniverseCount,
    visibleRows,
    deskByTicker,
    setupCueByTicker,
    setupByTicker,
    generatedAt = new Date(),
  } = params;

  const marketLabel = market.trim().toLowerCase() === "hk" ? "HKEX" : "US";
  const lensOption = INVESTOR_LENS_OPTIONS.find((opt) => opt.id === investorLens);
  const lensLabel = lensOption?.label ?? "All";
  const dateStamp = Number.isNaN(generatedAt.getTime())
    ? new Date().toISOString().slice(0, 10)
    : generatedAt.toISOString().slice(0, 10);

  let activeSetupCount = 0;
  for (const row of visibleRows) {
    const key = row.ticker.trim().toUpperCase();
    if (setupCueByTicker.has(key)) activeSetupCount += 1;
  }

  const filterTags: string[] = [];
  if (quickFilter !== "all") {
    filterTags.push(QUICK_FILTER_LABELS[quickFilter]);
  }
  if (inBookOnly) filterTags.push("In Book");
  if (notedOnly) filterTags.push("Noted");
  if (unreviewedOnly) filterTags.push("Unreviewed");
  const filterScopeLabel =
    filterTags.length > 0 ? filterTags.join(" · ") : QUICK_FILTER_LABELS.all;

  const scopeParts = [
    `Filter: ${filterScopeLabel}`,
    `Sector: ${sector === "all" ? "All sectors" : sector}`,
    query ? `Search: ${query}` : null,
    `Sort: ${SORT_LABELS[sort]}`,
  ].filter(Boolean);

  const totalRowsText =
    totalUniverseCount > 0 && visibleRows.length !== totalUniverseCount
      ? `${visibleRows.length} (of ${totalUniverseCount})`
      : `${visibleRows.length}`;

  const lines: string[] = [
    `# MarketPulse Watchlist Packet — ${marketLabel} (${dateStamp})`,
    "",
    `- Market: ${marketLabel}`,
    `- Lens: ${lensLabel}`,
    `- Scope: ${scopeParts.join(" · ")}`,
    `- Total rows: ${totalRowsText}`,
    `- Active setups: ${activeSetupCount}`,
    "",
    "| Ticker | Name | Sector | Price | 1D % | 1W % | Desk Consensus | Evidence | Setup Cue |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const row of visibleRows) {
    const key = row.ticker.trim().toUpperCase();
    const desk = deskByTicker.get(key);
    const weeklyCue = setupCueByTicker.get(key);
    const tacticalSetup = setupByTicker.get(key);

    const companyName = TICKER_COMPANY_NAMES[key] ?? "—";
    const sectorCell = row.sectors.join(" · ") || "—";
    const pricePrefix = currency === "HKD" || key.endsWith(".HK") ? "HK$" : "$";
    const priceCell =
      row.price != null ? `${pricePrefix}${priceText(row.price)}` : "—";
    const oneDayCell = pctText(row.change_1d_pct);
    const oneWeekCell = pctText(row.change_1w_pct);
    const consensusCell = desk
      ? desk.avgConviction != null
        ? `${desk.consensus} (${desk.avgConviction.toFixed(1)}/5)`
        : desk.consensus
      : "—";
    const evidenceCell =
      desk?.avgEvidencePct != null ? `${desk.avgEvidencePct}%` : "—";
    const setupCueCell = weeklyCue?.label ?? tacticalSetup?.label ?? "—";

    lines.push(
      `| ${escapeMarkdownCell(row.ticker)} | ${escapeMarkdownCell(companyName)} | ${escapeMarkdownCell(sectorCell)} | ${escapeMarkdownCell(priceCell)} | ${escapeMarkdownCell(oneDayCell)} | ${escapeMarkdownCell(oneWeekCell)} | ${escapeMarkdownCell(consensusCell)} | ${escapeMarkdownCell(evidenceCell)} | ${escapeMarkdownCell(setupCueCell)} |`,
    );
  }

  lines.push("");
  lines.push(
    "> Not financial advice. Generated by MarketPulse for research & educational use.",
  );

  return lines.join("\n");
}

export interface ActiveListFilterState {
  query?: string;
  sector?: string;
  quickFilter?: string;
  signalFilter?: string;
  investorLens?: string;
  inBookOnly?: boolean;
  pinnedOnly?: boolean;
  notedOnly?: boolean;
  unreviewedOnly?: boolean;
  gapsOnly?: boolean;
}

/**
 * Pure helper returning deduplicated uppercase tickers from the visible covered
 * shortlist that have not yet been marked reviewed today.
 */
export function computeUnreviewedFilteredTickers(
  visibleCoveredTickers: readonly string[],
  reviewedSet: ReadonlySet<string>,
): string[] {
  const normalizedReviewed = new Set<string>();
  for (const raw of reviewedSet) {
    const sym = raw.trim().toUpperCase();
    if (sym) normalizedReviewed.add(sym);
  }

  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of visibleCoveredTickers) {
    const sym = raw.trim().toUpperCase();
    if (!sym || seen.has(sym) || normalizedReviewed.has(sym)) continue;
    seen.add(sym);
    out.push(sym);
  }
  return out;
}

/**
 * Pure helper counting the exact number of currently active non-default filters
 * across search, sector, signal/quick stance, investor lens, and triage pills.
 */
export function countActiveListFilters(state: ActiveListFilterState): number {
  let count = 0;

  if (typeof state.query === "string" && state.query.trim().length > 0) {
    count += 1;
  }

  if (typeof state.sector === "string") {
    const normalizedSector = state.sector.trim().toLowerCase();
    if (normalizedSector && normalizedSector !== "all") {
      count += 1;
    }
  }

  const normalizedSignal =
    typeof state.signalFilter === "string"
      ? state.signalFilter.trim().toLowerCase()
      : "";
  const normalizedQuick =
    typeof state.quickFilter === "string"
      ? state.quickFilter.trim().toLowerCase()
      : "";
  const activeSignalOrQuick =
    normalizedSignal && normalizedSignal !== "all"
      ? normalizedSignal
      : normalizedQuick;

  if (activeSignalOrQuick && activeSignalOrQuick !== "all") {
    const overlapsPinned =
      activeSignalOrQuick === "pinned" && Boolean(state.pinnedOnly);
    const overlapsGaps =
      activeSignalOrQuick === "gaps" && Boolean(state.gapsOnly);
    if (!overlapsPinned && !overlapsGaps) {
      count += 1;
    }
  }

  if (typeof state.investorLens === "string") {
    const normalizedLens = state.investorLens.trim().toLowerCase();
    if (normalizedLens && normalizedLens !== "all") {
      count += 1;
    }
  }

  if (state.inBookOnly) count += 1;
  if (state.pinnedOnly) count += 1;
  if (state.notedOnly) count += 1;
  if (state.unreviewedOnly) count += 1;
  if (state.gapsOnly) count += 1;

  return count;
}

export const DEFAULT_VISIBLE_LIST_ROWS = 15;

/**
 * Pure helper slicing the filtered/sorted watchlist rows to the default
 * visible page size (15) unless expanded, always returning a shallow copy.
 */
export function sliceVisibleListRows<T>(
  rows: readonly T[],
  showAll: boolean,
  limit: number = DEFAULT_VISIBLE_LIST_ROWS,
): T[] {
  const safeLimit =
    typeof limit === "number" && Number.isFinite(limit) && limit >= 0
      ? Math.floor(limit)
      : DEFAULT_VISIBLE_LIST_ROWS;
  if (showAll || rows.length <= safeLimit) {
    return [...rows];
  }
  return rows.slice(0, safeLimit);
}

export function ListBoard() {
  const { market } = useMarket();
  const queryClient = useQueryClient();
  const overnight = useOvernight();
  const forceRefresh = useRef(false);
  const [query, setQuery] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [inBookOnly, setInBookOnly] = useState(false);
  const [notedOnlyState, setNotedOnlyState] = useState<{
    market: string;
    active: boolean;
  }>({ market, active: false });
  const [unreviewedOnlyState, setUnreviewedOnlyState] = useState<{
    market: string;
    active: boolean;
  }>({ market, active: false });
  const [sector, setSector] = useState("all");
  const [sort, setSort] = useState<SortKey>("1d");
  const investorLens = useSyncExternalStore(
    subscribeInvestorLens,
    getInvestorLensSnapshot,
    getServerInvestorLensSnapshot,
  );
  const setInvestorLens = (next: InvestorLens) => writeInvestorLens(next);
  const activeLensMeta = useMemo(
    () =>
      investorLens === "all"
        ? null
        : (INVESTOR_LENS_OPTIONS.find((opt) => opt.id === investorLens) ?? null),
    [investorLens],
  );
  const [confirmScanAll, setConfirmScanAll] = useState(false);
  const [skipRecent, setSkipRecent] = useState(true);
  const { batchId, batch, remember } = useActiveBatch();
  const [scanning, setScanning] = useState<Record<string, string[]>>({});
  const [scanError, setScanError] = useState<string | null>(null);
  const [quickBriefTicker, setQuickBriefTicker] = useState<string | null>(null);
  const [quickBriefQueueOverride, setQuickBriefQueueOverride] = useState<string[] | null>(null);
  const [buyCheckTicker, setBuyCheckTicker] = useState<string | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [showRiskGuard, setShowRiskGuard] = useState(false);
  const [expandedRowsForFilter, setExpandedRowsForFilter] = useState<string | null>(null);
  const [selectedCompareTickers, setSelectedCompareTickers] = useState<string[]>([]);
  const [allocatorOpen, setAllocatorOpen] = useState(false);
  const [exportedPacket, setExportedPacket] = useState(false);
  const [copiedShortlist, setCopiedShortlist] = useState(false);
  const [copiedTvCount, setCopiedTvCount] = useState<number | null>(null);
  const [markedFilteredDone, setMarkedFilteredDone] = useState<{
    market: string;
    count: number;
  } | null>(null);
  const [catalystsByTicker, setCatalystsByTicker] = useState<
    Record<string, MarketCatalystItem>
  >(() => readFreshListCatalystsSnapshot());
  const magneticSpectrumProps = useMagneticPointerProps<HTMLElement>();
  const magneticSummaryTileProps = useMagneticPointerProps<HTMLDivElement>();
  const exportTimerRef = useRef<number | null>(null);
  const copyShortlistTimerRef = useRef<number | null>(null);
  const copyTvTimerRef = useRef<number | null>(null);
  const markFilteredTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const rowNodeRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const journalEntries = useTradeJournal();
  const tickerNotes = useTickerNotes();
  const pinnedTickers = usePinnedTickers();
  const pinnedSet = useMemo(() => {
    const set = new Set<string>();
    for (const ticker of pinnedTickers) {
      const normalized = normalizePinnedTicker(ticker);
      if (normalized) set.add(normalized);
    }
    return set;
  }, [pinnedTickers]);
  const portfolioState = usePortfolioState();
  const holdingsByTicker = useMemo(() => {
    const map = new Map<string, PortfolioHolding>();
    for (const holding of portfolioState.holdings) {
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const key = normalizePortfolioTicker(holding.ticker);
      if (key) {
        map.set(key, holding);
      }
    }
    return map;
  }, [portfolioState.holdings]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (exportTimerRef.current != null) {
        window.clearTimeout(exportTimerRef.current);
        exportTimerRef.current = null;
      }
      if (copyShortlistTimerRef.current != null) {
        window.clearTimeout(copyShortlistTimerRef.current);
        copyShortlistTimerRef.current = null;
      }
      if (copyTvTimerRef.current != null) {
        window.clearTimeout(copyTvTimerRef.current);
        copyTvTimerRef.current = null;
      }
      if (markFilteredTimerRef.current != null) {
        window.clearTimeout(markFilteredTimerRef.current);
        markFilteredTimerRef.current = null;
      }
    };
  }, []);

  const toggleCompareTicker = useCallback((rawTicker: string) => {
    const normalized = rawTicker.trim().toUpperCase();
    if (!normalized) return;
    setSelectedCompareTickers((prev) => {
      if (prev.includes(normalized)) {
        return prev.filter((item) => item !== normalized);
      }
      if (prev.length >= 2) {
        return [prev[1], normalized];
      }
      return [...prev, normalized];
    });
  }, []);

  const swapCompareTickers = useCallback(() => {
    setSelectedCompareTickers((prev) =>
      prev.length === 2 ? [prev[1], prev[0]] : prev,
    );
  }, []);

  const clearCompareTickers = useCallback(() => {
    setSelectedCompareTickers([]);
  }, []);

  const quotes = useQuery({
    queryKey: ["market-quotes", market],
    queryFn: () => {
      const refresh = forceRefresh.current;
      forceRefresh.current = false;
      return api.fetchMarketQuotes(market, { refresh });
    },
    staleTime: 60_000,
  });

  const signals = useQuery({
    queryKey: ["list-signals"],
    queryFn: fetchRecentSignals,
    staleTime: 60_000,
  });

  const outcomes = useQuery({
    queryKey: ["performance-latest", market],
    queryFn: () => api.fetchPerformance({ market }),
    staleTime: 60_000,
    retry: false,
  });

  const rows = useMemo(() => quotes.data?.rows ?? [], [quotes.data?.rows]);
  const sectors = useMemo(() => {
    const names: string[] = [];
    for (const row of rows) {
      for (const name of row.sectors) {
        if (!names.includes(name)) names.push(name);
      }
    }
    return names;
  }, [rows]);

  const agents = useQuery({
    queryKey: ["agents"],
    queryFn: api.fetchAgents,
    retry: false,
    staleTime: 60_000,
  });

  const deskByTicker = useMemo(
    () => buildDeskByTicker(signals.data ?? [], agents.data ?? []),
    [signals.data, agents.data],
  );

  const cardsByTicker = useMemo(() => {
    const map = new Map<string, SignalCard[]>();
    for (const [tickerKey, summary] of deskByTicker.entries()) {
      map.set(tickerKey, summary.cards);
    }
    return map;
  }, [deskByTicker]);

  const agentNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const agent of agents.data ?? []) {
      map.set(agent.id, agent.name);
    }
    return map;
  }, [agents.data]);

  const watchlist = useQuery({
    queryKey: ["watchlist"],
    queryFn: api.fetchWatchlist,
    retry: false,
    staleTime: 30_000,
  });
  const favourites = useMemo(
    () => new Set((watchlist.data ?? []).map((item) => item.ticker.trim().toUpperCase())),
    [watchlist.data],
  );

  const toggleFavourite = useMutation({
    mutationFn: async (ticker: string) => {
      if (favourites.has(ticker.trim().toUpperCase())) await api.removeFromWatchlist(ticker);
      else await api.addToWatchlist({ ticker });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["watchlist"] }),
  });

  function analystSelection(): { agentIds: number[] | undefined; count: number } {
    const all = (agents.data ?? []).map((agent) => agent.id);
    const disabled = readDisabledAgentIds();
    const enabled = all.filter((id) => !disabled.has(id));
    return {
      agentIds: disabled.size ? enabled : undefined,
      count: enabled.length,
    };
  }

  const scanOne = useMutation({
    mutationFn: async (ticker: string) => {
      const { agentIds, count } = analystSelection();
      if (agents.data && count === 0) {
        throw new Error("Every analyst is switched off on the Stocks page.");
      }
      const response = await api.triggerBoardRun({ ticker, agent_ids: agentIds });
      return { ticker, runIds: response.runs.map((run) => run.run_id) };
    },
    onMutate: () => setScanError(null),
    onSuccess: ({ ticker, runIds }) => {
      setScanning((prev) => ({ ...prev, [ticker]: runIds }));
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    },
    onError: (error) =>
      setScanError(error instanceof Error ? error.message : "The scan didn’t start."),
  });

  const scanningKey = Object.entries(scanning)
    .map(([ticker, ids]) => `${ticker}:${ids.length}`)
    .join(",");

  useEffect(() => {
    if (!scanningKey) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      const finished: string[] = [];
      for (const [ticker, runIds] of Object.entries(scanning)) {
        const statuses = await Promise.all(
          runIds.map((id) => api.fetchRun(id).then((run) => run.status).catch(() => "unknown")),
        );
        if (statuses.every((status) => status === "completed" || status === "failed")) {
          finished.push(ticker);
        }
      }
      if (cancelled || !finished.length) return;
      setScanning((prev) => {
        const next = { ...prev };
        for (const ticker of finished) delete next[ticker];
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["list-signals"] });
      queryClient.invalidateQueries({ queryKey: ["signals"] });
    }, SCAN_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [scanningKey, scanning, queryClient]);

  const queueTicker = overnight.status.currentTicker;
  const lastQueueCompleted = useRef(overnight.status.completedRuns);
  useEffect(() => {
    if (overnight.status.completedRuns !== lastQueueCompleted.current) {
      lastQueueCompleted.current = overnight.status.completedRuns;
      queryClient.invalidateQueries({ queryKey: ["list-signals"] });
    }
  }, [overnight.status.completedRuns, queryClient]);

  const effectiveSector = sector === "all" || sectors.includes(sector) ? sector : "all";

  const heldRowCount = useMemo(() => {
    let count = 0;
    for (const row of rows) {
      const key = normalizePortfolioTicker(row.ticker);
      if (key && holdingsByTicker.has(key)) count += 1;
    }
    return count;
  }, [rows, holdingsByTicker]);

  const effectiveInBookOnly = inBookOnly && heldRowCount > 0;

  const notedCount = useMemo(() => {
    let count = 0;
    for (const row of rows) {
      if (getSavedNoteForTicker(row.ticker, tickerNotes)) count += 1;
    }
    return count;
  }, [rows, tickerNotes]);

  const notedOnly = notedOnlyState.market === market && notedOnlyState.active;
  const effectiveNotedOnly = notedOnly && notedCount > 0;

  const handleToggleNotedOnly = useCallback(() => {
    playDeskSound("tick");
    setNotedOnlyState((prev) => ({
      market,
      active: prev.market === market ? !prev.active : true,
    }));
  }, [market]);

  const unreviewedCoveredCount = useMemo(() => {
    let count = 0;
    for (const row of rows) {
      const key = row.ticker.trim().toUpperCase();
      if (key && deskByTicker.has(key) && !reviewedTickers.has(key)) {
        count += 1;
      }
    }
    return count;
  }, [rows, deskByTicker, reviewedTickers]);

  const effectiveUnreviewedOnly =
    unreviewedOnlyState.market === market &&
    unreviewedOnlyState.active &&
    unreviewedCoveredCount > 0;

  if (
    unreviewedOnlyState.market === market &&
    unreviewedOnlyState.active &&
    unreviewedCoveredCount === 0
  ) {
    setUnreviewedOnlyState({ market, active: false });
  }

  const handleToggleUnreviewedOnly = useCallback(() => {
    playDeskSound("tick");
    setUnreviewedOnlyState((prev) => ({
      market,
      active: prev.market === market ? !prev.active : true,
    }));
  }, [market]);

  const resetAllFilters = useCallback(() => {
    setQuery("");
    setSector("all");
    setQuickFilter("all");
    setInBookOnly(false);
    setNotedOnlyState({ market, active: false });
    setUnreviewedOnlyState({ market, active: false });
    setExpandedRowsForFilter(null);
    writeInvestorLens("all");
  }, [market]);

  const handleResetAllFilters = useCallback(() => {
    playDeskSound("tick");
    resetAllFilters();
  }, [resetAllFilters]);

  const pinnedCountInMarket = useMemo(() => {
    let count = 0;
    for (const row of rows) {
      const key = normalizePinnedTicker(row.ticker);
      if (key && pinnedSet.has(key)) count += 1;
    }
    return count;
  }, [rows, pinnedSet]);

  const effectiveQuickFilter: QuickFilter =
    quickFilter === "pinned" && pinnedCountInMarket === 0 ? "all" : quickFilter;

  const handleTogglePin = useCallback(
    (ticker: string) => {
      const nextPinned = togglePinnedTicker(ticker);
      playDeskSound("tick");
      if (
        quickFilter === "pinned" &&
        ((!nextPinned && pinnedCountInMarket <= 1) ||
          (nextPinned && pinnedCountInMarket === 0))
      ) {
        setQuickFilter("all");
      }
    },
    [quickFilter, pinnedCountInMarket],
  );

  const handleSelectSort = useCallback((nextSort: SortKey) => {
    playDeskSound("tick");
    setSort(nextSort);
  }, []);

  const setupByTicker = useMemo(() => {
    const map = new Map<string, TacticalSetup>();
    for (const row of rows) {
      const key = row.ticker.trim().toUpperCase();
      const setup = deriveTacticalSetup(row.change_1d_pct, deskByTicker.get(key));
      if (setup) map.set(key, setup);
    }
    return map;
  }, [rows, deskByTicker]);

  const setupCueByTicker = useMemo(() => {
    const map = new Map<string, WeeklySetupCue>();
    for (const row of rows) {
      const key = row.ticker.trim().toUpperCase();
      const cue = deriveWeeklySetupCue(row.change_1w_pct, deskByTicker.get(key));
      if (cue) map.set(key, cue);
    }
    return map;
  }, [rows, deskByTicker]);

  const baseFiltered = useMemo(() => {
    const needle = query.trim().toUpperCase();
    return rows.filter((row) => {
      if (effectiveSector !== "all" && !row.sectors.includes(effectiveSector)) {
        return false;
      }
      if (needle && !row.ticker.toUpperCase().includes(needle)) return false;
      return true;
    });
  }, [rows, query, effectiveSector]);

  const quickCounts = useMemo(() => {
    let covered = 0;
    let bullish = 0;
    let bearish = 0;
    let favCount = 0;
    let setups = 0;
    let gaps = 0;

    for (const row of baseFiltered) {
      const key = row.ticker.trim().toUpperCase();
      const desk = deskByTicker.get(key);
      if (desk) {
        covered += 1;
        if (desk.consensus === "BULLISH") bullish += 1;
        else if (desk.consensus === "BEARISH") bearish += 1;
      }
      if (favourites.has(key)) favCount += 1;
      if (setupCueByTicker.has(key)) setups += 1;
      if (deriveListGapBadge(row.change_1d_pct) !== null) gaps += 1;
    }

    return {
      all: baseFiltered.length,
      covered,
      bullish,
      bearish,
      favourites: favCount,
      setups,
      gaps,
    };
  }, [baseFiltered, deskByTicker, favourites, setupCueByTicker]);

  const visible = useMemo(() => {
    const filtered = baseFiltered.filter((row) => {
      const key = row.ticker.trim().toUpperCase();
      if (
        effectiveInBookOnly &&
        !holdingsByTicker.has(normalizePortfolioTicker(row.ticker))
      ) {
        return false;
      }
      if (
        effectiveNotedOnly &&
        !getSavedNoteForTicker(row.ticker, tickerNotes)
      ) {
        return false;
      }
      if (
        effectiveUnreviewedOnly &&
        (!deskByTicker.has(key) || reviewedTickers.has(key))
      ) {
        return false;
      }
      if (effectiveQuickFilter === "covered") return deskByTicker.has(key);
      if (effectiveQuickFilter === "bullish") return deskByTicker.get(key)?.consensus === "BULLISH";
      if (effectiveQuickFilter === "mixed") return deskByTicker.get(key)?.consensus === "MIXED";
      if (effectiveQuickFilter === "neutral") return deskByTicker.get(key)?.consensus === "NEUTRAL";
      if (effectiveQuickFilter === "bearish") return deskByTicker.get(key)?.consensus === "BEARISH";
      if (effectiveQuickFilter === "favourites") return favourites.has(key);
      if (effectiveQuickFilter === "setups") return setupCueByTicker.has(key);
      if (effectiveQuickFilter === "gaps") return deriveListGapBadge(row.change_1d_pct) !== null;
      if (effectiveQuickFilter === "pinned") {
        return pinnedSet.has(normalizePinnedTicker(row.ticker));
      }
      return true;
    });
    const copy = [...filtered];
    if (investorLens === "all") {
      copy.sort((a, b) => compareRows(a, b, sort, deskByTicker));
    } else {
      copy.sort((a, b) =>
        compareRowsByLens(a, b, investorLens, sort, deskByTicker, setupByTicker),
      );
    }
    return copy;
  }, [
    baseFiltered,
    effectiveInBookOnly,
    holdingsByTicker,
    effectiveNotedOnly,
    tickerNotes,
    effectiveUnreviewedOnly,
    reviewedTickers,
    effectiveQuickFilter,
    deskByTicker,
    favourites,
    pinnedSet,
    setupCueByTicker,
    setupByTicker,
    sort,
    investorLens,
  ]);

  const rowsFilterSignature = useMemo(
    () =>
      [
        market,
        query.trim().toUpperCase(),
        effectiveSector,
        effectiveQuickFilter,
        sort,
        investorLens,
        effectiveInBookOnly ? "book" : "all",
        effectiveNotedOnly ? "noted" : "all",
        effectiveUnreviewedOnly ? "unreviewed" : "all",
      ].join("|"),
    [
      market,
      query,
      effectiveSector,
      effectiveQuickFilter,
      sort,
      investorLens,
      effectiveInBookOnly,
      effectiveNotedOnly,
      effectiveUnreviewedOnly,
    ],
  );

  const showAllRows = expandedRowsForFilter === rowsFilterSignature;

  const visibleListRows = useMemo(
    () => sliceVisibleListRows(visible, showAllRows),
    [visible, showAllRows],
  );

  const handleToggleShowAllRows = useCallback(() => {
    playDeskSound("tick");
    setExpandedRowsForFilter((prev) =>
      prev === rowsFilterSignature ? null : rowsFilterSignature,
    );
  }, [rowsFilterSignature]);

  const visibleCoveredTickers = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const row of visible) {
      const key = row.ticker.trim().toUpperCase();
      if (!key || seen.has(key) || !deskByTicker.has(key)) continue;
      seen.add(key);
      out.push(key);
    }
    return out;
  }, [visible, deskByTicker]);

  const handleBlitzFiltered = useCallback(() => {
    if (visibleCoveredTickers.length === 0) return;
    playDeskSound("tick");
    setQuickBriefQueueOverride(visibleCoveredTickers);
    setQuickBriefTicker(visibleCoveredTickers[0]);
  }, [visibleCoveredTickers]);

  const unreviewedFilteredTickers = useMemo(
    () =>
      computeUnreviewedFilteredTickers(visibleCoveredTickers, reviewedTickers),
    [visibleCoveredTickers, reviewedTickers],
  );

  const effectiveMarkedFilteredCount =
    markedFilteredDone?.market === market ? markedFilteredDone.count : null;

  const handleMarkFilteredReviewed = useCallback(() => {
    const targets = computeUnreviewedFilteredTickers(
      visibleCoveredTickers,
      reviewedTickers,
    );
    if (targets.length === 0) return;

    for (const ticker of targets) {
      if (!reviewedTickers.has(ticker)) {
        toggleReviewed(ticker);
      }
    }

    setUnreviewedOnlyState((prev) =>
      prev.market === market && prev.active
        ? { market, active: false }
        : prev,
    );
    playDeskSound("complete");
    setMarkedFilteredDone({ market, count: targets.length });
    if (markFilteredTimerRef.current != null) {
      window.clearTimeout(markFilteredTimerRef.current);
    }
    markFilteredTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) {
        setMarkedFilteredDone(null);
      }
      markFilteredTimerRef.current = null;
    }, 2000);
  }, [visibleCoveredTickers, reviewedTickers, toggleReviewed, market]);

  const activeFilterCount = useMemo(
    () =>
      countActiveListFilters({
        query,
        sector: effectiveSector,
        signalFilter:
          effectiveQuickFilter !== "pinned" && effectiveQuickFilter !== "gaps"
            ? effectiveQuickFilter
            : "all",
        investorLens,
        inBookOnly: effectiveInBookOnly,
        pinnedOnly: effectiveQuickFilter === "pinned",
        notedOnly: effectiveNotedOnly,
        unreviewedOnly: effectiveUnreviewedOnly,
        gapsOnly: effectiveQuickFilter === "gaps",
      }),
    [
      query,
      effectiveSector,
      effectiveQuickFilter,
      investorLens,
      effectiveInBookOnly,
      effectiveNotedOnly,
      effectiveUnreviewedOnly,
    ],
  );

  // Lazily fetch upcoming earnings & dividend catalysts for up to 20 visible
  // covered/watchlist tickers (5-minute cache, guarded for partial test mocks).
  const catalystTickers = useMemo(() => {
    const deduped: string[] = [];
    const seen = new Set<string>();
    if (buyCheckTicker) {
      seen.add(buyCheckTicker);
      deduped.push(buyCheckTicker);
    }
    for (const row of visible) {
      const key = row.ticker.trim().toUpperCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.push(key);
    }
    if (deduped.length <= LIST_CATALYST_MAX_TICKERS) {
      return deduped;
    }
    const prioritized: string[] = [];
    const rest: string[] = [];
    for (const key of deduped) {
      if (
        key === buyCheckTicker ||
        deskByTicker.has(key) ||
        favourites.has(key) ||
        pinnedSet.has(normalizePinnedTicker(key))
      ) {
        prioritized.push(key);
      } else {
        rest.push(key);
      }
    }
    return [...prioritized, ...rest].slice(0, LIST_CATALYST_MAX_TICKERS);
  }, [visible, deskByTicker, favourites, pinnedSet, buyCheckTicker]);

  const catalystTickerKey = useMemo(
    () => catalystTickers.join(","),
    [catalystTickers],
  );

  useEffect(() => {
    if (!catalystTickerKey) return;
    if (
      !("fetchMarketCatalysts" in api) ||
      typeof api.fetchMarketCatalysts !== "function"
    ) {
      return;
    }

    const tickers = catalystTickerKey.split(",").filter(Boolean);
    const nowMs = Date.now();
    const missing = tickers.filter(
      (ticker) => !hasFreshListCatalystEntry(ticker, nowMs),
    );
    if (missing.length === 0) return;

    let cancelled = false;
    let pending: unknown;
    try {
      pending = api.fetchMarketCatalysts(missing);
    } catch {
      return;
    }
    if (
      !pending ||
      typeof (pending as PromiseLike<api.MarketCatalystsResponse>).then !==
        "function"
    ) {
      return;
    }

    void Promise.resolve(pending as PromiseLike<api.MarketCatalystsResponse>)
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.items)) return;
        const fetchedAt = Date.now();
        const returnedSet = new Set<string>();
        const updates: Record<string, MarketCatalystItem> = {};
        for (const item of res.items) {
          const sym = item?.ticker?.trim().toUpperCase();
          if (!sym) continue;
          returnedSet.add(sym);
          listCatalystCache.set(sym, { item, fetchedAt });
          updates[sym] = item;
        }
        for (const sym of missing) {
          if (!returnedSet.has(sym)) {
            listCatalystCache.set(sym, { item: null, fetchedAt });
          }
        }
        if (Object.keys(updates).length > 0) {
          setCatalystsByTicker((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {
        /* non-blocking enhancement: omit catalyst pills cleanly if unavailable */
      });

    return () => {
      cancelled = true;
    };
  }, [catalystTickerKey]);

  const catalystPillByTicker = useMemo(() => {
    const map = new Map<string, ListCatalystPill>();
    for (const [tickerKey, item] of Object.entries(catalystsByTicker)) {
      const pill = formatListCatalystPill(item);
      if (pill) {
        map.set(tickerKey, pill);
      }
    }
    return map;
  }, [catalystsByTicker]);

  const clampedFocusedIndex =
    focusedIndex == null || visibleListRows.length === 0
      ? null
      : Math.min(Math.max(focusedIndex, 0), visibleListRows.length - 1);

  const setRowNodeRef = useCallback((tickerKey: string, el: HTMLLIElement | null) => {
    if (el) {
      rowNodeRefs.current.set(tickerKey, el);
    } else {
      rowNodeRefs.current.delete(tickerKey);
    }
  }, []);

  const scrollRowIntoView = useCallback((tickerKey: string | undefined) => {
    if (!tickerKey) return;
    const el = rowNodeRefs.current.get(tickerKey);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, []);

  const handleNavigateBriefTicker = useCallback(
    (next: string) => {
      const normalized = next.trim().toUpperCase();
      setQuickBriefTicker(normalized);
      setFocusedIndex((prev) => {
        if (prev == null) return prev;
        const nextIdx = visibleListRows.findIndex(
          (row) => row.ticker.trim().toUpperCase() === normalized,
        );
        return nextIdx >= 0 ? nextIdx : prev;
      });
    },
    [visibleListRows],
  );

  const buyCheckRow = useMemo(() => {
    if (!buyCheckTicker) return null;
    return (
      rows.find((row) => row.ticker.trim().toUpperCase() === buyCheckTicker) ??
      null
    );
  }, [rows, buyCheckTicker]);

  const buyCheckDesk = useMemo(
    () => (buyCheckTicker ? (deskByTicker.get(buyCheckTicker) ?? null) : null),
    [buyCheckTicker, deskByTicker],
  );

  const buyCheckHydrationCardId =
    buyCheckDesk?.latestCard?.id ?? buyCheckDesk?.cards[0]?.id ?? null;

  const buyCheckHasEmbeddedTech = useMemo(() => {
    if (!buyCheckDesk) return false;
    const latestCard = buyCheckDesk.latestCard;
    if (cardHasTechnicalTelemetry(latestCard)) return true;
    const latestMs = Date.parse(latestCard.created_at);
    return buyCheckDesk.cards.some((card) => {
      if (!cardHasTechnicalTelemetry(card)) return false;
      const cardMs = Date.parse(card.created_at);
      if (Number.isFinite(latestMs) && Number.isFinite(cardMs)) {
        return latestMs - cardMs <= 10 * 60 * 1000;
      }
      return true;
    });
  }, [buyCheckDesk]);

  const buyCheckNeedsHydration =
    buyCheckTicker != null &&
    buyCheckHydrationCardId != null &&
    !buyCheckHasEmbeddedTech &&
    typeof api.fetchSignalCard === "function";

  const buyCheckDetailQuery = useQuery({
    queryKey: ["signal-detail-levels", buyCheckHydrationCardId],
    queryFn: async () => {
      if (
        typeof api.fetchSignalCard !== "function" ||
        buyCheckHydrationCardId == null
      ) {
        return null;
      }
      try {
        return (await api.fetchSignalCard(buyCheckHydrationCardId)) ?? null;
      } catch {
        return null;
      }
    },
    enabled: buyCheckNeedsHydration,
    retry: false,
    staleTime: 60_000,
  });

  const buyCheckLevels = useMemo<ListBuyCheckLevels>(() => {
    if (!buyCheckTicker) {
      return { spot: null, sma20: null, sma50: null, stop: null, target: null };
    }
    const orderedCards = buyCheckDesk
      ? [...buyCheckDesk.cards].sort((a, b) => (isNewerCard(a, b) ? -1 : 1))
      : [];
    const hydrated =
      buyCheckDetailQuery.data &&
      (buyCheckDetailQuery.data.id === buyCheckHydrationCardId ||
        buyCheckDetailQuery.data.ticker?.trim().toUpperCase() === buyCheckTicker)
        ? buyCheckDetailQuery.data
        : null;
    const pool = hydrated
      ? [hydrated, ...orderedCards.filter((card) => card.id !== hydrated.id)]
      : orderedCards;
    return resolveListBuyCheckLevels(
      pool,
      buyCheckTicker,
      buyCheckRow?.price ?? null,
    );
  }, [
    buyCheckTicker,
    buyCheckDesk,
    buyCheckDetailQuery.data,
    buyCheckHydrationCardId,
    buyCheckRow,
  ]);

  const buyCheckDaysToEarnings = useMemo(() => {
    if (!buyCheckTicker) return null;
    const catalyst = catalystsByTicker[buyCheckTicker];
    if (
      catalyst != null &&
      typeof catalyst.days_to_earnings === "number" &&
      Number.isFinite(catalyst.days_to_earnings) &&
      catalyst.days_to_earnings >= 0
    ) {
      return Math.round(catalyst.days_to_earnings);
    }
    return null;
  }, [buyCheckTicker, catalystsByTicker]);

  const hasSelectedCompare = selectedCompareTickers.length > 0;

  // Hands-free desktop keyboard triage: J/K move rows, I opens 30s brief on covered rows, Esc clears focus or compare selection.
  // Pauses cleanly whenever InstantThesisPulseModal, BuyRealityCheckModal, or batch confirmation is open.
  useEffect(() => {
    if (quickBriefTicker != null || buyCheckTicker != null || confirmScanAll) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) {
        return;
      }

      if (event.key === "Escape") {
        if (clampedFocusedIndex != null || legendOpen) {
          event.preventDefault();
          setFocusedIndex(null);
          setLegendOpen(false);
        } else if (hasSelectedCompare) {
          event.preventDefault();
          setSelectedCompareTickers([]);
        }
        return;
      }

      if (visibleListRows.length === 0) return;

      const key = event.key.toLowerCase();
      if (key === "j") {
        event.preventDefault();
        const nextIndex =
          clampedFocusedIndex == null
            ? 0
            : Math.min(clampedFocusedIndex + 1, visibleListRows.length - 1);
        setFocusedIndex(nextIndex);
        scrollRowIntoView(visibleListRows[nextIndex]?.ticker.trim().toUpperCase());
      } else if (key === "k") {
        event.preventDefault();
        const prevIndex =
          clampedFocusedIndex == null
            ? 0
            : Math.max(clampedFocusedIndex - 1, 0);
        setFocusedIndex(prevIndex);
        scrollRowIntoView(visibleListRows[prevIndex]?.ticker.trim().toUpperCase());
      } else if (key === "i") {
        if (clampedFocusedIndex == null) return;
        const targetKey = visibleListRows[clampedFocusedIndex]?.ticker.trim().toUpperCase();
        if (targetKey && cardsByTicker.has(targetKey)) {
          event.preventDefault();
          setQuickBriefQueueOverride(null);
          setQuickBriefTicker(targetKey);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    quickBriefTicker,
    buyCheckTicker,
    confirmScanAll,
    clampedFocusedIndex,
    legendOpen,
    hasSelectedCompare,
    visibleListRows,
    cardsByTicker,
    scrollRowIntoView,
  ]);

  const maxAbs1d = useMemo(() => {
    let peak = 2;
    for (const row of visible) {
      if (row.change_1d_pct != null && Number.isFinite(row.change_1d_pct)) {
        const abs = Math.abs(row.change_1d_pct);
        if (abs > peak) peak = abs;
      }
    }
    return peak;
  }, [visible]);

  const metrics = useMemo(() => {
    let advancers = 0;
    let decliners = 0;
    let favouriteInMarket = 0;
    let covered = 0;
    let bullishSignals = 0;
    let mixedSignals = 0;
    let neutralSignals = 0;
    let bearishSignals = 0;
    let setups = 0;
    let gaps = 0;

    for (const row of rows) {
      const key = row.ticker.trim().toUpperCase();
      if (row.change_1d_pct != null) {
        if (row.change_1d_pct > 0) advancers += 1;
        else if (row.change_1d_pct < 0) decliners += 1;
      }
      if (favourites.has(key)) favouriteInMarket += 1;
      const desk = deskByTicker.get(key);
      if (desk) {
        covered += 1;
        if (desk.consensus === "BULLISH") bullishSignals += 1;
        else if (desk.consensus === "MIXED") mixedSignals += 1;
        else if (desk.consensus === "NEUTRAL") neutralSignals += 1;
        else if (desk.consensus === "BEARISH") bearishSignals += 1;
      }
      if (setupCueByTicker.has(key)) setups += 1;
      if (deriveListGapBadge(row.change_1d_pct) !== null) gaps += 1;
    }
    const breadthTotal = advancers + decliners;
    const advPct = breadthTotal > 0 ? Math.round((advancers / breadthTotal) * 100) : 0;
    return {
      advancers,
      decliners,
      advPct,
      favouriteInMarket,
      covered,
      bullishSignals,
      mixedSignals,
      neutralSignals,
      bearishSignals,
      setups,
      gaps,
    };
  }, [rows, favourites, deskByTicker, setupCueByTicker]);

  const gapCount = metrics.gaps;

  const costPerRun = useMemo(() => {
    const recorded = summarizeSpend(signals.data ?? []).lines.filter(
      (line) => line.recorded && line.estimatedCostUsd != null,
    );
    if (!recorded.length) return null;
    return recorded.reduce((sum, line) => sum + (line.estimatedCostUsd ?? 0), 0) / recorded.length;
  }, [signals.data]);

  const analystCount = analystSelection().count;
  const scanAllRuns = visible.length * analystCount;
  const scanAllCost = costPerRun == null ? null : costPerRun * scanAllRuns;
  const preview = useQuery({
    queryKey: ["batch-preview", visible.map((row) => row.ticker).join(","), analystCount, scanAllCost, skipRecent],
    queryFn: () =>
      api.previewBatch({
        tickers: visible.map((row) => row.ticker),
        agent_ids: analystSelection().agentIds,
        cost_per_run: costPerRun,
        skip_if_recent_hours: skipRecent ? 12 : 0,
      }),
    enabled: confirmScanAll && visible.length > 0,
  });
  const batchRunning = Boolean(batch.data && !["completed", "cancelled", "failed"].includes(batch.data.status));

  function startScanAll() {
    const { agentIds } = analystSelection();
    setScanError(null);
    void api.createBatch({
      tickers: visible.map((row) => row.ticker),
      agent_ids: agentIds,
      skip_if_recent_hours: skipRecent ? 12 : 0,
      cost_per_run: costPerRun,
    })
      .then((created) => {
        remember(created.id);
        setConfirmScanAll(false);
        void queryClient.invalidateQueries({ queryKey: ["runs"] });
      })
      .catch((error: unknown) => {
        setScanError(error instanceof Error ? error.message : "The batch did not start.");
      });
  }

  const currency = quotes.data?.market.currency ?? (market === "hk" ? "HKD" : "USD");
  const when = scannedLabel(quotes.data?.scanned_at);
  const hasActiveFilters = activeFilterCount > 0;
  const showCounts = !quotes.isLoading || rows.length > 0;
  const spectrumSegments = useMemo(
    () =>
      [
        {
          filter: "bullish" as const,
          label: "Bullish",
          count: metrics.bullishSignals,
          barColor: "var(--al-bullish)",
          activeBg: "var(--al-green-bg)",
          activeFg: "var(--al-green-fg)",
        },
        {
          filter: "mixed" as const,
          label: "Mixed",
          count: metrics.mixedSignals,
          barColor: "color-mix(in srgb, var(--al-gold) 68%, var(--al-neutral))",
          activeBg: "var(--al-gray-bg)",
          activeFg: "var(--al-on-surface)",
        },
        {
          filter: "neutral" as const,
          label: "Neutral",
          count: metrics.neutralSignals,
          barColor: "var(--al-neutral)",
          activeBg: "var(--al-gray-bg)",
          activeFg: "var(--al-on-surface)",
        },
        {
          filter: "bearish" as const,
          label: "Bearish",
          count: metrics.bearishSignals,
          barColor: "var(--al-bearish)",
          activeBg: "var(--al-red-bg)",
          activeFg: "var(--al-red-fg)",
        },
      ],
    [metrics.bullishSignals, metrics.mixedSignals, metrics.neutralSignals, metrics.bearishSignals],
  );

  const divergentComparePair = useMemo(
    () => pickDivergentComparePair(rows, deskByTicker),
    [rows, deskByTicker],
  );

  const riskGuardRows = useMemo<WatchlistRiskRow[]>(() => {
    const scope =
      effectiveQuickFilter === "favourites"
        ? rows.filter((row) => favourites.has(row.ticker.trim().toUpperCase()))
        : rows;
    return scope.map((row) => {
      const key = row.ticker.trim().toUpperCase();
      const desk = deskByTicker.get(key);
      return {
        ticker: row.ticker,
        sector: row.sectors[0] ?? null,
        signal: desk?.consensus ?? null,
        evidencePct: desk?.avgEvidencePct ?? null,
        conviction: desk?.avgConviction ?? null,
      };
    });
  }, [rows, favourites, effectiveQuickFilter, deskByTicker]);

  const allocatorRows = useMemo<AllocatorWatchlistRow[]>(() => {
    const out: AllocatorWatchlistRow[] = [];
    for (const row of visible) {
      const key = row.ticker.trim().toUpperCase();
      const desk = deskByTicker.get(key);
      if (!desk) continue;
      out.push({
        ticker: key,
        name: TICKER_COMPANY_NAMES[key] ?? row.sectors[0] ?? key,
        signal: desk.consensus,
        conviction: desk.avgConviction,
        confidencePct: desk.avgEvidencePct,
        leadCardId: desk.latestCard?.id ?? desk.cards[0]?.id ?? null,
        cards: desk.cards,
        quotePrice: row.price,
      });
    }
    return out;
  }, [visible, deskByTicker]);

  function toggleSpectrumFilter(target: "bullish" | "mixed" | "neutral" | "bearish") {
    playDeskSound("tick");
    setQuickFilter((prev) => (prev === target ? "all" : target));
  }

  function handleExportWatchlistPacket() {
    if (visible.length === 0) return;
    const now = new Date();
    const filename = watchlistPacketFilename(market, now);
    const markdown = buildWatchlistPacketMarkdown({
      market,
      currency,
      investorLens,
      quickFilter: effectiveQuickFilter,
      inBookOnly: effectiveInBookOnly,
      notedOnly: effectiveNotedOnly,
      unreviewedOnly: effectiveUnreviewedOnly,
      sector: effectiveSector,
      query: query.trim(),
      sort,
      totalUniverseCount: rows.length,
      visibleRows: visible,
      deskByTicker,
      setupCueByTicker,
      setupByTicker,
      generatedAt: now,
    });
    downloadMarkdownFile(filename, markdown);
    setExportedPacket(true);
    if (exportTimerRef.current != null) {
      window.clearTimeout(exportTimerRef.current);
    }
    exportTimerRef.current = window.setTimeout(() => {
      setExportedPacket(false);
      exportTimerRef.current = null;
    }, 2000);
  }

  const shortlistFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (activeLensMeta) parts.push(`${activeLensMeta.label} lens`);
    if (effectiveQuickFilter !== "all") {
      parts.push(QUICK_FILTER_LABELS[effectiveQuickFilter]);
    }
    if (effectiveInBookOnly) parts.push("In Book");
    if (effectiveNotedOnly) parts.push("Noted");
    if (effectiveUnreviewedOnly) parts.push("Unreviewed");
    if (effectiveSector !== "all") parts.push(effectiveSector);
    if (query.trim()) parts.push(`"${query.trim()}"`);
    return parts.length > 0 ? parts.join(" · ") : "All stocks";
  }, [
    activeLensMeta,
    effectiveQuickFilter,
    effectiveInBookOnly,
    effectiveNotedOnly,
    effectiveUnreviewedOnly,
    effectiveSector,
    query,
  ]);

  async function handleCopyShortlist() {
    if (visible.length === 0) return;
    const shortlistRows: ListShortlistRow[] = visible.map((row) => {
      const key = row.ticker.trim().toUpperCase();
      const desk = deskByTicker.get(key);
      return {
        ticker: row.ticker,
        company: TICKER_COMPANY_NAMES[key] ?? null,
        sectors: row.sectors,
        price: row.price,
        currency,
        change1dPct: row.change_1d_pct,
        signal: desk?.consensus ?? null,
        conviction: desk?.avgConviction ?? null,
        evidencePct: desk?.avgEvidencePct ?? null,
      };
    });
    const markdown = buildListShortlistMarkdown(shortlistRows, {
      market,
      filterSummary: shortlistFilterSummary,
    });
    if (!markdown) return;
    const copied = await copyTextToClipboard(markdown);
    if (!copied || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedShortlist(true);
    if (copyShortlistTimerRef.current != null) {
      window.clearTimeout(copyShortlistTimerRef.current);
    }
    copyShortlistTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) {
        setCopiedShortlist(false);
      }
      copyShortlistTimerRef.current = null;
    }, 1800);
  }

  const tradingViewWatchlist = useMemo(() => {
    const text = formatTradingViewWatchlist(visible.map((row) => row.ticker));
    const symbols = text ? text.split(", ") : [];
    const preview =
      symbols.length > 4
        ? `${symbols.slice(0, 4).join(", ")} +${symbols.length - 4} more`
        : text;
    return { text, count: symbols.length, preview };
  }, [visible]);

  async function handleCopyTradingView() {
    if (visible.length === 0 || !tradingViewWatchlist.text) return;
    playDeskSound("tick");
    const count = tradingViewWatchlist.count;
    const copied = await copyTextToClipboard(tradingViewWatchlist.text);
    if (!copied || !isMountedRef.current) return;
    setCopiedTvCount(count);
    if (copyTvTimerRef.current != null) {
      window.clearTimeout(copyTvTimerRef.current);
    }
    copyTvTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) {
        setCopiedTvCount(null);
      }
      copyTvTimerRef.current = null;
    }, 2000);
  }

  function handlePrintSheet() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  const printMarketLabel =
    market === "hk" ? "Hong Kong (HKEX)" : "US Equities";
  const printLensLabel = activeLensMeta?.label ?? "All";
  const printFilterTags: string[] = [];
  if (effectiveQuickFilter !== "all") {
    printFilterTags.push(QUICK_FILTER_LABELS[effectiveQuickFilter]);
  }
  if (effectiveInBookOnly) printFilterTags.push("In Book");
  if (effectiveNotedOnly) printFilterTags.push("Noted");
  if (effectiveUnreviewedOnly) printFilterTags.push("Unreviewed");
  const printFilterLabel =
    printFilterTags.length > 0
      ? printFilterTags.join(" · ")
      : QUICK_FILTER_LABELS.all;
  const printDateStamp = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-w-0 max-w-full space-y-5">
      {/* Print-Only Institutional Watchlist Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="list-print-masthead"
        aria-label="Watchlist and universe sheet print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Watchlist &amp; Universe Sheet
          </div>
          <span
            suppressHydrationWarning
            className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
          >
            {printDateStamp}
            {when ? ` · ${when}` : ""}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Market:
            </strong>{" "}
            {printMarketLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Lens:
            </strong>{" "}
            {printLensLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Filter:
            </strong>{" "}
            {printFilterLabel}
            {effectiveSector !== "all" ? ` · ${effectiveSector}` : ""}
            {query.trim() ? ` · "${query.trim()}"` : ""}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Tickers:
            </strong>{" "}
            {rows.length > 0
              ? `${visible.length} of ${rows.length} visible`
              : `${visible.length} visible`}{" "}
            · {metrics.covered} covered
          </span>
        </div>
      </section>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="al-eyebrow">Tracked universe</div>
          <h1 className="text-3xl md:text-4xl">Stock list</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
            Live quotes, desk signals, and one-click scans.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="flex-1 rounded-full px-4 font-semibold active:scale-[0.985] sm:flex-none"
            onClick={() => {
              forceRefresh.current = true;
              void quotes.refetch();
            }}
            disabled={quotes.isFetching}
          >
            <RefreshCw
              data-icon="inline-start"
              className={cn("size-4", quotes.isFetching && "animate-spin")}
              aria-hidden
            />
            {quotes.isFetching ? "Refreshing…" : "Refresh prices"}
          </Button>
          {batchRunning ? (
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="flex-1 rounded-full border border-destructive/35 px-4 font-semibold active:scale-[0.985] sm:flex-none"
              onClick={() => batchId && void api.cancelBatch(batchId)}
            >
              <X data-icon="inline-start" className="size-4" aria-hidden />
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              className="al-gold-gradient flex-1 rounded-full border-0 px-4 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)] active:scale-[0.985] sm:flex-none"
              onClick={() => setConfirmScanAll(true)}
              disabled={!visible.length || analystCount === 0}
            >
              <ScanSearch data-icon="inline-start" className="size-4" aria-hidden />
              Scan all ({visible.length})
            </Button>
          )}
        </div>
      </header>

      {/* Summary KPI strip — solid magnetic specular cards (zero glassmorphism) */}
      <section
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Watchlist summary"
        data-testid="list-summary-strip"
      >
        <WatchlistSummaryTile
          label="Tracked Names"
          value={quotes.isLoading ? "—" : rows.length}
          sub={
            <span className="tabular-nums">
              {visible.length} visible · {currency}
              {when ? ` · ${when}` : ""}
            </span>
          }
          adornment={<Pill variant="gold" className="normal-case">{market.toUpperCase()}</Pill>}
          magneticProps={magneticSummaryTileProps}
        />
        <WatchlistSummaryTile
          label="1D Breadth"
          value={
            quotes.isLoading ? (
              "—"
            ) : (
              <span className="inline-flex items-baseline gap-1.5">
                <span style={{ color: "var(--al-bullish)" }}>{metrics.advancers}</span>
                <span className="text-sm font-medium" style={{ color: "var(--al-on-surface-muted)" }}>/</span>
                <span style={{ color: "var(--al-bearish)" }}>{metrics.decliners}</span>
              </span>
            )
          }
          sub={
            <div className="mt-1 space-y-1">
              <div className="bar-track h-1.5">
                <div
                  className="bar-fill bar-bullish"
                  style={{ width: `${metrics.advPct}%` }}
                />
              </div>
              <span className="tabular-nums">{metrics.advPct}% advancing</span>
            </div>
          }
          adornment={
            <TrendingUp
              className="size-4"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
          }
          magneticProps={magneticSummaryTileProps}
        />
        <WatchlistSummaryTile
          label="Signal Coverage"
          value={quotes.isLoading ? "—" : metrics.covered}
          sub={
            <span className="tabular-nums">
              {metrics.bullishSignals} bullish · {metrics.bearishSignals} bearish
              {metrics.setups > 0 ? ` · ${metrics.setups} setups` : ""}
            </span>
          }
          adornment={<Pill variant="gray" className="normal-case">{analystCount} analysts</Pill>}
          magneticProps={magneticSummaryTileProps}
        />
        <WatchlistSummaryTile
          label="Favourites"
          value={metrics.favouriteInMarket}
          sub={
            metrics.favouriteInMarket > 0
              ? "Saved in market"
              : "Tap heart to save"
          }
          adornment={
            <Heart
              className="size-4"
              style={{ color: metrics.favouriteInMarket > 0 ? "#e11d48" : "var(--al-on-surface-muted)" }}
              fill={metrics.favouriteInMarket > 0 ? "#e11d48" : "none"}
              aria-hidden
            />
          }
          magneticProps={magneticSummaryTileProps}
        />
      </section>

      {confirmScanAll && !batchRunning ? (
        <section
          className="relative overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
          style={{ borderColor: "color-mix(in srgb, var(--al-gold) 55%, var(--al-outline))" }}
        >
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-[2px]"
            style={{ background: "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)" }}
          />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="al-eyebrow">Batch scan confirmation</div>
              <h2 className="mt-1 text-base font-bold">
                Scan {visible.length} {visible.length === 1 ? "stock" : "stocks"}?
              </h2>
            </div>
            <Pill variant="gold" className="normal-case tabular-nums">
              {preview.data ? `${preview.data.runs} runs` : `${scanAllRuns} runs`}
            </Pill>
          </div>
          <p className="mt-2 text-sm leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
            {preview.data
              ? `~${Math.ceil((preview.data.eta_seconds || 0) / 60)} min · ${preview.data.runs} runs`
              : `${scanAllRuns} runs · 24 parallel slots`}
            {" · "}
            {preview.data?.estimated_cost_usd != null
              ? `Est. ${formatCostUsd(preview.data.estimated_cost_usd)}`
              : scanAllCost == null
                ? "Cost est. pending"
                : `Est. ${formatCostUsd(scanAllCost)}`}
          </p>
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm select-none">
            <input
              type="checkbox"
              checked={skipRecent}
              onChange={(event) => setSkipRecent(event.target.checked)}
              className="size-4 cursor-pointer accent-[var(--al-gold)]"
            />
            <span>Skip scanned in last 12h</span>
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              className="al-gold-gradient rounded-full border-0 px-4 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)] active:scale-[0.985]"
              onClick={startScanAll}
            >
              <ScanSearch data-icon="inline-start" className="size-4" aria-hidden />
              Start scan
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-full px-4 font-semibold active:scale-[0.985]"
              onClick={() => setConfirmScanAll(false)}
            >
              Cancel
            </Button>
          </div>
        </section>
      ) : null}

      {batch.data ? (
        <BatchProgress batch={batch.data} onRetry={() => batchId && void api.retryBatch(batchId)} />
      ) : null}

      {scanError ? (
        <div
          data-testid="list-scan-error-alert"
          role="alert"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
        >
          <span className="min-w-0 flex-1 break-words font-medium leading-5">
            {scanError}
          </span>
          <Link
            href="/settings"
            data-testid="list-scan-error-settings-link"
            className={cn(
              "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-rose-500/35 bg-white px-2.5 py-1 text-xs font-semibold leading-tight text-rose-800 transition-colors duration-150 active:scale-[0.97]",
              "hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00]",
              "dark:border-rose-500/40 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            )}
          >
            Settings →
          </Link>
        </div>
      ) : null}

      {/* Coverage Stance Spectrum — solid magnetic specular surface (zero glassmorphism) */}
      {metrics.covered > 0 ? (
        <section
          aria-label="Coverage stance spectrum"
          data-testid="list-coverage-spectrum"
          {...magneticSpectrumProps}
          className="al-magnetic-card al-print-block min-w-0 max-w-full space-y-2.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3.5 shadow-[var(--al-shadow-premium)] sm:px-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="al-eyebrow">Coverage Stance Spectrum</span>
              <span
                className="text-xs tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {metrics.covered} covered in {market.toUpperCase()}
              </span>
            </div>
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter by desk stance"
              >
                {spectrumSegments
                  .filter((seg) => seg.filter !== "neutral" || seg.count > 0)
                  .map((seg) => {
                    const active = effectiveQuickFilter === seg.filter;
                    return (
                      <button
                        key={seg.filter}
                        type="button"
                        onClick={() => toggleSpectrumFilter(seg.filter)}
                        aria-pressed={active}
                        data-active={active ? "true" : "false"}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-all duration-150",
                          "active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                          !active &&
                            "border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55",
                        )}
                        style={
                          active
                            ? {
                                backgroundColor: seg.activeBg,
                                borderColor: seg.barColor,
                                color: seg.activeFg,
                              }
                            : undefined
                        }
                      >
                        <span
                          aria-hidden
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: seg.barColor }}
                        />
                        <span>
                          {seg.label} {seg.count}
                        </span>
                      </button>
                    );
                  })}
              </div>

              {divergentComparePair ? (
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(divergentComparePair[0])}&compare=${encodeURIComponent(divergentComparePair[1])}`}
                  data-testid="watchlist-compare-pair-cta"
                  className={cn(
                    "inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all duration-150",
                    "hover:border-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  )}
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--al-gold) 14%, var(--al-surface-elevated))",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 48%, var(--al-outline))",
                    color: "var(--al-on-surface)",
                  }}
                >
                  <Scale
                    className="size-3 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                  <span className="truncate font-mono">
                    Compare {divergentComparePair[0]} vs {divergentComparePair[1]} →
                  </span>
                </Link>
              ) : null}
            </div>
          </div>

          <div
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
            role="img"
            aria-label={`Coverage stance spectrum: ${metrics.bullishSignals} bullish, ${metrics.mixedSignals} mixed, ${metrics.neutralSignals} neutral, ${metrics.bearishSignals} bearish`}
          >
            {spectrumSegments
              .filter((seg) => seg.count > 0)
              .map((seg) => {
                const pct = (seg.count / metrics.covered) * 100;
                const activeStanceFilter =
                  effectiveQuickFilter === "bullish" ||
                  effectiveQuickFilter === "mixed" ||
                  effectiveQuickFilter === "neutral" ||
                  effectiveQuickFilter === "bearish";
                const dimmed = activeStanceFilter && effectiveQuickFilter !== seg.filter;
                return (
                  <button
                    key={seg.filter}
                    type="button"
                    onClick={() => toggleSpectrumFilter(seg.filter)}
                    title={`${seg.label}: ${seg.count} of ${metrics.covered} covered (${Math.round(pct)}%) — click to filter`}
                    aria-label={`Filter ${seg.label} (${seg.count})`}
                    className="h-full cursor-pointer border-r border-white/25 transition-opacity duration-150 last:border-r-0 focus:outline-none dark:border-slate-900/40"
                    style={{
                      width: `${pct.toFixed(2)}%`,
                      minWidth: "6px",
                      backgroundColor: seg.barColor,
                      opacity: dimmed ? 0.35 : 1,
                    }}
                  />
                );
              })}
          </div>
        </section>
      ) : null}

      {/* Collapsible Portfolio Risk Guard Disclosure Bar */}
      {riskGuardRows.length >= 2 ? (
        <section
          data-testid="list-risk-guard-section"
          aria-label="Risk Guard and Portfolio Heat"
          className="al-print-hide print:hidden min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
        >
          <button
            type="button"
            data-testid="list-risk-guard-toggle"
            aria-expanded={showRiskGuard}
            aria-controls="list-risk-guard-body"
            onClick={() => {
              playDeskSound("tick");
              setShowRiskGuard((prev) => !prev);
            }}
            className={cn(
              "flex w-full min-w-0 max-w-full cursor-pointer flex-wrap items-center justify-between gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:hover:bg-[#1c263a]",
              showRiskGuard ? "rounded-t-2xl" : "rounded-2xl",
            )}
          >
            <span className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1">
              <ShieldCheck
                className="size-4 shrink-0 text-[var(--al-gold)]"
                aria-hidden="true"
              />
              <span className="text-sm font-bold tracking-tight text-[var(--al-on-surface)]">
                Risk Guard &amp; Portfolio Heat
              </span>
              <span
                data-testid="list-risk-guard-badge"
                className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#1e293b] dark:text-slate-300"
              >
                Sleep-Well Checks
              </span>
            </span>

            <span
              data-testid="list-risk-guard-pill"
              className={cn(
                "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                showRiskGuard
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] dark:bg-[#1e293b] dark:text-slate-100",
              )}
            >
              <span>{showRiskGuard ? "Hide" : "Expand"}</span>
              <ChevronDown
                className={cn(
                  "size-3.5 shrink-0 transition-transform duration-150",
                  showRiskGuard && "rotate-180",
                )}
                aria-hidden="true"
              />
            </span>
          </button>

          {showRiskGuard ? (
            <div
              id="list-risk-guard-body"
              data-testid="list-risk-guard-body"
              className="min-w-0 max-w-full border-t border-[var(--al-outline)] p-3 sm:p-4"
            >
              <WatchlistRiskGuard
                rows={riskGuardRows}
                activeSector={effectiveSector}
                onSelectSector={(selected) => {
                  const match = sectors.find(
                    (name) => name.trim().toLowerCase() === selected.trim().toLowerCase(),
                  );
                  if (match) {
                    setSector((prev) =>
                      prev.trim().toLowerCase() === match.trim().toLowerCase() ? "all" : match,
                    );
                  }
                }}
                scopeLabel={
                  effectiveQuickFilter === "favourites"
                    ? `${market.toUpperCase()} Favourites`
                    : `${market.toUpperCase()} Universe`
                }
              />
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Filter & Sort toolbar */}
      <section className="min-w-0 max-w-full space-y-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2"
              style={{ color: "var(--al-on-surface-muted)" }}
              aria-hidden
            />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setExpandedRowsForFilter(null);
              }}
              placeholder="Filter by ticker"
              aria-label="Filter by ticker"
              className={cn(
                "h-9 w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 pl-9 pr-8 font-mono text-sm",
                "text-[var(--al-on-surface)] placeholder:font-sans placeholder:text-[var(--al-on-surface-muted)]",
                "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
              )}
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setExpandedRowsForFilter(null);
                }}
                aria-label="Clear ticker filter"
                className={cn(
                  "absolute right-2 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full",
                  "text-[var(--al-on-surface-muted)] transition-all duration-150 hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)] active:scale-[0.95]",
                )}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            <span
              data-testid="list-keyboard-hint"
              title="Keyboard triage: J/K to move rows, I to open 30s brief, Esc to clear"
              className="hidden items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] lg:inline-flex"
            >
              <kbd className="font-mono text-[10px] font-bold text-[var(--al-on-surface)]">J/K</kbd>{" "}
              <span>move</span>{" "}
              <span aria-hidden="true">·</span>{" "}
              <kbd className="font-mono text-[10px] font-bold text-[var(--al-on-surface)]">I</kbd>{" "}
              <span>30s brief</span>
            </span>
            <span className="tabular-nums font-medium">
              {visible.length} of {rows.length || "—"} · {currency}
              {when ? ` · ${when}` : ""}
            </span>
            <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1" role="group" aria-label="Sort stocks">
                <ArrowUpDown className="mr-0.5 size-3.5 shrink-0" aria-hidden />
                <SortChip
                  active={sort === "1d"}
                  onClick={() => handleSelectSort("1d")}
                  testId="list-sort-1d"
                >
                  1D
                </SortChip>
                <SortChip
                  active={sort === "1w"}
                  onClick={() => handleSelectSort("1w")}
                  testId="list-sort-1w"
                >
                  1W
                </SortChip>
                <SortChip
                  active={sort === "evidence"}
                  onClick={() => handleSelectSort("evidence")}
                  testId="list-sort-evidence"
                  title="Sort by highest audited evidence score (%)"
                >
                  Evidence
                </SortChip>
                <SortChip
                  active={sort === "conviction"}
                  onClick={() => handleSelectSort("conviction")}
                  testId="list-sort-conviction"
                  title="Sort by highest mean desk conviction (X/5)"
                >
                  Conviction
                </SortChip>
                <SortChip
                  active={sort === "ticker"}
                  onClick={() => handleSelectSort("ticker")}
                  testId="list-sort-ticker"
                >
                  A–Z
                </SortChip>
              </span>
              <button
                type="button"
                data-testid="list-open-allocator-btn"
                aria-pressed={allocatorOpen}
                data-active={allocatorOpen ? "true" : "false"}
                onClick={() => setAllocatorOpen((prev) => !prev)}
                disabled={allocatorRows.length === 0}
                title={
                  allocatorRows.length === 0
                    ? "Scan stocks first to size setups"
                    : "Size multiple covered setups within your 5% Sleep-Well heat cap"
                }
                className={cn(
                  "al-chip-btn shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  "disabled:cursor-not-allowed disabled:opacity-50",
                )}
              >
                <Calculator className="size-3 shrink-0" aria-hidden />
                <span>Size Top Setups</span>
              </button>
              {journalEntries.length > 0 ? (
                <Link
                  href="/profile#trade-journal"
                  data-testid="list-journal-link"
                  title={`Open personal trade journal (${journalEntries.length} ${journalEntries.length === 1 ? "plan" : "plans"})`}
                  className="al-chip-btn max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  <BookOpen
                    className="size-3 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>{`Journal (${journalEntries.length})`}</span>
                </Link>
              ) : null}
              <button
                type="button"
                data-testid="list-export-packet-btn"
                onClick={handleExportWatchlistPacket}
                disabled={visible.length === 0}
                title={
                  visible.length === 0
                    ? "No visible stocks to export"
                    : `Export ${visible.length} visible ${visible.length === 1 ? "stock" : "stocks"} as Markdown packet`
                }
                className={cn(
                  "al-chip-btn shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  "disabled:cursor-not-allowed disabled:opacity-50",
                )}
                style={
                  exportedPacket
                    ? {
                        borderColor: "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {exportedPacket ? (
                  <span>✓ Exported</span>
                ) : (
                  <>
                    <Download className="size-3 shrink-0" aria-hidden />
                    <span>Export (.md)</span>
                  </>
                )}
              </button>
              <button
                type="button"
                data-testid="list-copy-shortlist-btn"
                data-copied={copiedShortlist ? "true" : "false"}
                onClick={() => void handleCopyShortlist()}
                disabled={visible.length === 0}
                title={
                  visible.length === 0
                    ? "No visible stocks to copy"
                    : `Copy ${visible.length} visible ${visible.length === 1 ? "stock" : "stocks"} as Markdown shortlist`
                }
                className={cn(
                  "al-chip-btn al-print-hide min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 print:hidden",
                  "disabled:cursor-not-allowed disabled:opacity-50",
                )}
                style={
                  copiedShortlist
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {copiedShortlist ? (
                  <>
                    <Check className="size-3 shrink-0" aria-hidden="true" />
                    <span>Copied shortlist</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3 shrink-0" aria-hidden="true" />
                    <span>Copy Shortlist</span>
                  </>
                )}
              </button>
              <button
                type="button"
                data-testid="list-copy-tv-btn"
                onClick={() => void handleCopyTradingView()}
                disabled={visible.length === 0 || !tradingViewWatchlist.text}
                title={
                  tradingViewWatchlist.count === 0
                    ? "No visible stocks to copy for TradingView"
                    : `Copy ${tradingViewWatchlist.count} ${tradingViewWatchlist.count === 1 ? "ticker" : "tickers"} for TradingView (${tradingViewWatchlist.preview})`
                }
                className={cn(
                  "al-chip-btn al-print-hide min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 print:hidden",
                  "disabled:cursor-not-allowed disabled:opacity-50",
                )}
                style={
                  copiedTvCount != null
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {copiedTvCount != null ? (
                  <span>{`✓ Copied TV (${copiedTvCount})`}</span>
                ) : (
                  <>
                    <Copy className="size-3 shrink-0" aria-hidden="true" />
                    <span>TradingView</span>
                  </>
                )}
              </button>
              <button
                type="button"
                data-testid="list-print-sheet-btn"
                onClick={handlePrintSheet}
                title="Print or save Watchlist & Universe Sheet as PDF"
                className="al-chip-btn al-print-hide shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 print:hidden"
              >
                <Printer className="size-3 shrink-0" aria-hidden="true" />
                <span>Print Sheet</span>
              </button>
            </div>
          </div>
        </div>

        {/* Investor Lens Strip */}
        <div
          data-testid="investor-lens-strip"
          className="min-w-0 max-w-full space-y-2 border-t border-[var(--al-outline)]/70 pt-2.5"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="al-eyebrow mr-0.5 shrink-0">Investor Lens</span>
            <div
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Investor lens"
            >
              {INVESTOR_LENS_OPTIONS.map((option) => {
                const active = investorLens === option.id;
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      playDeskSound("tick");
                      setInvestorLens(option.id);
                    }}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    data-lens={option.id}
                    title={option.tooltip}
                    className={cn(
                      "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-150",
                      "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                      active
                        ? "border-[var(--al-gold)] bg-[var(--al-gold-container)]/55 text-[var(--al-on-surface)]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    {Icon ? (
                      <Icon
                        className="size-3 shrink-0"
                        style={{
                          color: active ? "var(--al-gold)" : "var(--al-on-surface-muted)",
                        }}
                        aria-hidden
                      />
                    ) : null}
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeLensMeta ? (
            <div
              data-testid="investor-lens-caption"
              className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs"
              style={{
                borderColor: "color-mix(in srgb, var(--al-gold) 36%, var(--al-outline))",
                backgroundColor:
                  "color-mix(in srgb, var(--al-gold) 8%, var(--al-surface-elevated))",
                color: "var(--al-on-surface)",
              }}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                {activeLensMeta.icon ? (
                  <activeLensMeta.icon
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                ) : null}
                <span className="min-w-0 leading-snug">
                  <span className="font-semibold">{activeLensMeta.captionLead}</span>
                  <span style={{ color: "var(--al-on-surface-muted)" }}>
                    {" "}
                    · {activeLensMeta.captionDetail}
                  </span>
                </span>
              </span>
              <button
                type="button"
                data-testid="investor-lens-reset"
                onClick={() => {
                  playDeskSound("tick");
                  setInvestorLens("all");
                }}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface)]",
                  "transition-all duration-150 hover:border-[var(--al-gold)]/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                )}
              >
                <X className="size-3" aria-hidden />
                Reset
              </button>
            </div>
          ) : null}
        </div>

        {/* Quick Intuition Filter Chips */}
        <div
          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 sm:gap-2"
          role="group"
          aria-label="Quick desk intuition filters"
        >
          <FilterChip
            active={
              effectiveQuickFilter === "all" &&
              !effectiveInBookOnly &&
              !effectiveNotedOnly &&
              !effectiveUnreviewedOnly
            }
            onClick={() => {
              setQuickFilter("all");
              setInBookOnly(false);
              setNotedOnlyState({ market, active: false });
              setUnreviewedOnlyState({ market, active: false });
            }}
          >
            All
            {showCounts ? <span className="tabular-nums opacity-80">({quickCounts.all})</span> : null}
          </FilterChip>
          <FilterChip active={effectiveQuickFilter === "covered"} onClick={() => setQuickFilter("covered")}>
            <span
              aria-hidden
              className="size-1.5 rounded-full"
              style={{
                backgroundColor:
                  effectiveQuickFilter === "covered" ? "currentColor" : "var(--al-gold)",
              }}
            />
            Covered
            {showCounts ? <span className="tabular-nums opacity-80">({quickCounts.covered})</span> : null}
          </FilterChip>
          <FilterChip active={effectiveQuickFilter === "bullish"} onClick={() => setQuickFilter("bullish")}>
            <span
              aria-hidden
              className="size-1.5 rounded-full"
              style={{
                backgroundColor:
                  effectiveQuickFilter === "bullish" ? "currentColor" : "var(--al-bullish)",
              }}
            />
            Bullish
            {showCounts ? <span className="tabular-nums opacity-80">({quickCounts.bullish})</span> : null}
          </FilterChip>
          <FilterChip active={effectiveQuickFilter === "bearish"} onClick={() => setQuickFilter("bearish")}>
            <span
              aria-hidden
              className="size-1.5 rounded-full"
              style={{
                backgroundColor:
                  effectiveQuickFilter === "bearish" ? "currentColor" : "var(--al-bearish)",
              }}
            />
            Bearish
            {showCounts ? <span className="tabular-nums opacity-80">({quickCounts.bearish})</span> : null}
          </FilterChip>
          <FilterChip active={effectiveQuickFilter === "favourites"} onClick={() => setQuickFilter("favourites")}>
            <Heart
              className="size-3"
              fill={effectiveQuickFilter === "favourites" ? "currentColor" : "none"}
              aria-hidden
            />
            Favourites
            {showCounts ? <span className="tabular-nums opacity-80">({quickCounts.favourites})</span> : null}
          </FilterChip>
          <span className="inline-flex items-center gap-1">
            <FilterChip
              active={effectiveQuickFilter === "setups"}
              onClick={() => {
                playDeskSound("tick");
                setQuickFilter((prev) => (prev === "setups" ? "all" : "setups"));
              }}
              testId="list-setups-only-toggle"
              title="Show only stocks with an active setup cue"
            >
              <Sparkles
                className="size-3"
                style={{
                  color: effectiveQuickFilter === "setups" ? "currentColor" : "var(--al-gold)",
                }}
                aria-hidden
              />
              Setups
              {showCounts ? <span className="tabular-nums opacity-80">({quickCounts.setups})</span> : null}
            </FilterChip>
            <button
              type="button"
              data-testid="list-setup-legend-btn"
              aria-label="Setup cue definitions"
              aria-expanded={legendOpen}
              aria-controls="list-setup-legend-panel"
              title="Setup cue definitions"
              onClick={() => setLegendOpen((prev) => !prev)}
              className={cn(
                "inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all duration-150 active:scale-[0.96]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                legendOpen
                  ? "border-[var(--al-gold)] bg-[var(--al-gold-container)]/45 text-[var(--al-on-surface)]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
              )}
            >
              <Info className="size-3.5" aria-hidden />
            </button>
          </span>
          {gapCount > 0 || effectiveQuickFilter === "gaps" ? (
            <FilterChip
              active={effectiveQuickFilter === "gaps"}
              onClick={() => {
                playDeskSound("tick");
                setQuickFilter((prev) => (prev === "gaps" ? "all" : "gaps"));
              }}
              testId="list-filter-gaps"
              title="Show only stocks with a ≥3.0% single-session move"
            >
              <Zap
                className="size-3 shrink-0"
                style={{
                  color:
                    effectiveQuickFilter === "gaps"
                      ? "currentColor"
                      : "var(--al-amber-bold)",
                }}
                aria-hidden
              />
              <span>Gaps</span>
              {showCounts ? (
                <>
                  {" "}
                  <span className="tabular-nums opacity-80">
                    ({quickCounts.gaps})
                  </span>
                </>
              ) : null}
            </FilterChip>
          ) : null}
          {heldRowCount > 0 ? (
            <FilterChip
              active={effectiveInBookOnly}
              onClick={() => {
                playDeskSound("tick");
                setInBookOnly((prev) => !prev);
              }}
              testId="list-filter-in-book"
              title="Show only stocks held in your Personal Portfolio Co-Pilot"
              className="al-print-hide whitespace-nowrap print:hidden"
            >
              <Briefcase
                className="size-3 shrink-0"
                style={{
                  color: effectiveInBookOnly ? "currentColor" : "var(--al-gold)",
                }}
                aria-hidden
              />
              <span>In Book</span>{" "}
              <span className="tabular-nums opacity-80">({heldRowCount})</span>
            </FilterChip>
          ) : null}
          {pinnedCountInMarket > 0 ? (
            <FilterChip
              active={effectiveQuickFilter === "pinned"}
              onClick={() => {
                playDeskSound("tick");
                setQuickFilter((prev) => (prev === "pinned" ? "all" : "pinned"));
              }}
              testId="list-filter-pinned"
              title="Show only stocks pinned for stalking across Home, Stocks & Cmd+K"
              className="al-print-hide whitespace-nowrap print:hidden"
            >
              <Star
                className={cn(
                  "size-3 shrink-0",
                  effectiveQuickFilter === "pinned" && "fill-current",
                )}
                style={{
                  color:
                    effectiveQuickFilter === "pinned"
                      ? "currentColor"
                      : "var(--al-gold)",
                }}
                fill={effectiveQuickFilter === "pinned" ? "currentColor" : "none"}
                aria-hidden="true"
              />
              <span>Pinned</span>{" "}
              <span className="tabular-nums opacity-80">
                ({pinnedCountInMarket})
              </span>
            </FilterChip>
          ) : null}
          {notedCount > 0 || effectiveNotedOnly ? (
            <button
              type="button"
              data-testid="list-filter-noted"
              data-active={effectiveNotedOnly ? "true" : "false"}
              aria-pressed={effectiveNotedOnly}
              onClick={handleToggleNotedOnly}
              title="Show only stocks with a saved private thesis note"
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-all duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                effectiveNotedOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)]",
              )}
            >
              <NotebookPen
                className="size-3 shrink-0"
                style={{
                  color: effectiveNotedOnly ? "currentColor" : "var(--al-gold)",
                }}
                aria-hidden="true"
              />
              <span>{`Noted (${notedCount})`}</span>
            </button>
          ) : null}
          {(metrics.covered > 0 && unreviewedCoveredCount > 0) ||
          effectiveUnreviewedOnly ? (
            <button
              type="button"
              data-testid="list-filter-unreviewed"
              data-active={effectiveUnreviewedOnly ? "true" : "false"}
              aria-pressed={effectiveUnreviewedOnly}
              onClick={handleToggleUnreviewedOnly}
              title="Show only covered stocks not yet reviewed today"
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-all duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                effectiveUnreviewedOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)]",
              )}
            >
              <Eye
                className="size-3 shrink-0"
                style={{
                  color: effectiveUnreviewedOnly
                    ? "currentColor"
                    : "var(--al-gold)",
                }}
                aria-hidden="true"
              />
              <span>{`Unreviewed (${unreviewedCoveredCount})`}</span>
            </button>
          ) : null}
          {visibleCoveredTickers.length > 0 ? (
            <button
              type="button"
              data-testid="list-blitz-filtered-btn"
              onClick={handleBlitzFiltered}
              title={`Launch 30-second instant brief queue across ${visibleCoveredTickers.length} visible covered ${visibleCoveredTickers.length === 1 ? "stock" : "stocks"}`}
              className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#7c5a00] transition-all duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
            >
              <Zap className="size-3 shrink-0" aria-hidden="true" />
              <span>{`Blitz Filtered (${visibleCoveredTickers.length})`}</span>
            </button>
          ) : null}
          {unreviewedFilteredTickers.length >= 2 ? (
            <button
              type="button"
              data-testid="list-mark-filtered-reviewed-btn"
              onClick={handleMarkFilteredReviewed}
              title={`Mark ${unreviewedFilteredTickers.length} unreviewed visible covered stocks reviewed today`}
              className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold tabular-nums text-emerald-800 transition-all duration-150 hover:bg-emerald-100 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 dark:border-emerald-700/70 dark:bg-[#0f2922] dark:text-emerald-300 dark:hover:bg-[#14372d]"
            >
              <Check className="size-3 shrink-0" aria-hidden="true" />
              <span>{`Mark Filtered Done (${unreviewedFilteredTickers.length})`}</span>
            </button>
          ) : null}
          {effectiveMarkedFilteredCount != null ? (
            <span
              data-testid="list-mark-filtered-done-badge"
              role="status"
              aria-live="polite"
              className="al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold tabular-nums text-emerald-800 dark:border-emerald-700/70 dark:bg-[#0f2922] dark:text-emerald-300"
            >
              <Check className="size-3 shrink-0" aria-hidden="true" />
              <span>{`Marked ${effectiveMarkedFilteredCount} Reviewed`}</span>
            </span>
          ) : null}
          {activeFilterCount >= 2 ? (
            <button
              type="button"
              data-testid="list-active-filters-reset-btn"
              onClick={handleResetAllFilters}
              title={`Reset all ${activeFilterCount} active list filters`}
              className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#7c5a00] transition-all duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
            >
              <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
              <span>{`Reset Filters (${activeFilterCount})`}</span>
            </button>
          ) : null}
        </div>

        {legendOpen ? (
          <div
            id="list-setup-legend-panel"
            data-testid="list-setup-legend"
            role="region"
            aria-label="Setup cue definitions"
            className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3 text-xs shadow-[var(--al-shadow-sm)]"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="al-eyebrow">Setup cue definitions</span>
              <button
                type="button"
                onClick={() => setLegendOpen(false)}
                aria-label="Close setup cue definitions"
                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--al-outline)]/75 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  <th scope="col" className="w-[7.75rem] pb-1.5 pr-3 sm:w-[9rem]">
                    Cue
                  </th>
                  <th scope="col" className="pb-1.5">
                    Rule
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--al-outline)]/55">
                {SETUP_CUE_LEGEND_ITEMS.map((item) => (
                  <tr key={item.kind}>
                    <td className="py-1.5 pr-3 align-middle">
                      <span
                        className="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap"
                        style={setupCueToneStyle(item.kind)}
                      >
                        {item.label}
                      </span>
                    </td>
                    <td className="min-w-0 break-words py-1.5 align-middle leading-snug tabular-nums text-[var(--al-on-surface-muted)]">
                      {item.rule}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {sectors.length > 0 ? (
          <div
            className="al-no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-[var(--al-outline)]/70 pt-2.5 pb-0.5"
            role="group"
            aria-label="Filter by sector"
          >
            <FilterChip active={effectiveSector === "all"} onClick={() => setSector("all")}>
              All sectors
            </FilterChip>
            {sectors.map((name) => (
              <FilterChip key={name} active={effectiveSector === name} onClick={() => setSector(name)}>
                {name}
              </FilterChip>
            ))}
          </div>
        ) : null}
      </section>

      {allocatorOpen ? (
        <PortfolioRiskAllocator
          rows={allocatorRows}
          market={market === "hk" ? "hk" : "us"}
          onClose={() => setAllocatorOpen(false)}
        />
      ) : null}

      {quotes.isError ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold">The list didn’t load.</p>
            <p className="mt-0.5 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
              {quotes.error instanceof Error ? quotes.error.message : "Try refreshing prices again."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="rounded-full px-4 active:scale-[0.985]"
            onClick={() => void quotes.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]">
        <div
          className="hidden items-center gap-3 border-b border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/65 py-2.5 pl-3.5 pr-2.5 text-[11px] font-bold uppercase tracking-wider md:flex"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <span className="w-28 lg:w-36">Ticker</span>
          <span className="min-w-0 flex-1">Sectors · Setup</span>
          <span className="w-[4.75rem] text-right lg:w-20">Price</span>
          <span className="w-[5.75rem] text-right">1D</span>
          <span className="hidden w-16 text-right lg:block">1W</span>
          <span className="hidden w-14 text-right xl:block">Vol</span>
          <span className="w-[11.5rem] text-right lg:w-[14.5rem]">Desk Signal</span>
          <span className="w-[10.5rem] text-right print:hidden lg:w-[15.5rem] xl:w-[17.25rem]">Actions</span>
        </div>
        {quotes.isLoading ? (
          <div className="divide-y divide-[var(--al-outline)] p-3" aria-busy="true">
            <p className="pb-2 text-xs font-medium" style={{ color: "var(--al-on-surface-muted)" }}>
              Scanning the list…
            </p>
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 py-2.5">
                <Skeleton className="size-6 rounded-md" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="hidden h-3.5 flex-1 md:block" />
                <Skeleton className="ml-auto h-4 w-16 md:ml-0" />
                <Skeleton className="h-4 w-12" />
                <Skeleton className="hidden h-5 w-16 rounded-full md:block" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <span
              className="flex size-10 items-center justify-center rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]"
              style={{ color: "var(--al-gold)" }}
            >
              {effectiveInBookOnly ? (
                <Briefcase className="size-5" aria-hidden />
              ) : effectiveNotedOnly ? (
                <NotebookPen className="size-5" aria-hidden />
              ) : effectiveUnreviewedOnly ? (
                <Eye className="size-5" aria-hidden />
              ) : effectiveQuickFilter === "pinned" ? (
                <Star className="size-5" aria-hidden />
              ) : effectiveQuickFilter === "favourites" ? (
                <Heart className="size-5" aria-hidden />
              ) : effectiveQuickFilter === "setups" ? (
                <Sparkles className="size-5" aria-hidden />
              ) : effectiveQuickFilter === "gaps" ? (
                <Zap className="size-5" aria-hidden />
              ) : (
                <Search className="size-5" aria-hidden />
              )}
            </span>
            <div>
              <p className="text-sm font-semibold">
                {effectiveInBookOnly && effectiveSector !== "all"
                  ? `No In Book holdings in ${effectiveSector} right now.`
                  : effectiveInBookOnly
                    ? "No In Book holdings match this filter"
                    : effectiveNotedOnly && effectiveSector !== "all"
                      ? `No noted stocks in ${effectiveSector} right now.`
                      : effectiveNotedOnly
                        ? "No noted stocks match this filter"
                        : effectiveUnreviewedOnly && effectiveSector !== "all"
                          ? `No unreviewed covered stocks in ${effectiveSector} right now.`
                          : effectiveUnreviewedOnly
                            ? "No unreviewed covered stocks match this filter"
                            : effectiveQuickFilter === "pinned" && effectiveSector !== "all"
                      ? `No pinned stocks in ${effectiveSector} right now.`
                      : effectiveQuickFilter === "pinned"
                        ? "No pinned stocks match this filter"
                        : effectiveQuickFilter === "favourites"
                          ? "No favourites in this market yet"
                          : effectiveQuickFilter === "setups" && effectiveSector !== "all"
                            ? `No active setups in ${effectiveSector} right now.`
                            : effectiveQuickFilter === "setups"
                              ? "No active setup cues right now"
                              : effectiveQuickFilter === "gaps" && effectiveSector !== "all"
                                ? `No ≥3% gaps in ${effectiveSector} right now.`
                                : effectiveQuickFilter === "gaps"
                                  ? "No ≥3% gaps match this filter"
                                  : "No tickers match this filter"}
              </p>
              <p className="mt-1 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                {effectiveInBookOnly && effectiveSector !== "all"
                  ? `${heldRowCount} held in other sectors.`
                  : effectiveInBookOnly
                    ? `${heldRowCount} held in this market.`
                    : effectiveNotedOnly && effectiveSector !== "all"
                      ? `${notedCount} noted in other sectors.`
                      : effectiveNotedOnly
                        ? `${notedCount} noted in this market.`
                        : effectiveUnreviewedOnly && effectiveSector !== "all"
                          ? `${unreviewedCoveredCount} unreviewed in other sectors.`
                          : effectiveUnreviewedOnly
                            ? `${unreviewedCoveredCount} unreviewed in this market.`
                            : effectiveQuickFilter === "pinned" && effectiveSector !== "all"
                              ? `${pinnedCountInMarket} pinned in other sectors.`
                              : effectiveQuickFilter === "pinned"
                                ? `${pinnedCountInMarket} pinned in this market.`
                                : effectiveQuickFilter === "favourites"
                                  ? "Tap a heart to save favourites."
                                  : effectiveQuickFilter === "setups" && effectiveSector !== "all"
                                    ? metrics.setups > 0
                                      ? `${metrics.setups} active ${metrics.setups === 1 ? "setup" : "setups"} in other sectors.`
                                      : "Triggered by pullbacks, trends, bounces, or splits."
                                    : effectiveQuickFilter === "setups"
                                      ? "Triggered by pullbacks, trends, bounces, or splits."
                                      : effectiveQuickFilter === "gaps" && effectiveSector !== "all"
                                        ? gapCount > 0
                                          ? `${gapCount} ≥3% ${gapCount === 1 ? "gap" : "gaps"} in other sectors.`
                                          : "Triggered on ±3.0% single-session moves."
                                        : effectiveQuickFilter === "gaps"
                                          ? "Triggered on ±3.0% single-session moves."
                                          : "Clear search or reset active filters."}
              </p>
            </div>
            {effectiveInBookOnly && effectiveSector !== "all" ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="list-clear-sector-btn"
                  data-active="true"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={() => setSector("all")}
                >
                  Clear sector filter
                </button>
                <button
                  type="button"
                  data-testid="list-clear-in-book-btn"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={() => setInBookOnly(false)}
                >
                  Clear In Book filter
                </button>
                {effectiveUnreviewedOnly ? (
                  <button
                    type="button"
                    data-testid="list-clear-unreviewed-btn"
                    className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    onClick={() => setUnreviewedOnlyState({ market, active: false })}
                  >
                    Clear Unreviewed filter
                  </button>
                ) : null}
                {effectiveQuickFilter === "pinned" ? (
                  <button
                    type="button"
                    data-testid="list-clear-pinned-btn"
                    className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    onClick={() => setQuickFilter("all")}
                  >
                    Clear Pinned filter
                  </button>
                ) : null}
                <button
                  type="button"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={resetAllFilters}
                >
                  Show all stocks
                </button>
              </div>
            ) : effectiveInBookOnly ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="list-clear-in-book-btn"
                  data-active="true"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={() => setInBookOnly(false)}
                >
                  Clear In Book filter
                </button>
                {effectiveUnreviewedOnly ? (
                  <button
                    type="button"
                    data-testid="list-clear-unreviewed-btn"
                    className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    onClick={() => setUnreviewedOnlyState({ market, active: false })}
                  >
                    Clear Unreviewed filter
                  </button>
                ) : null}
                {effectiveQuickFilter === "pinned" ? (
                  <button
                    type="button"
                    data-testid="list-clear-pinned-btn"
                    className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    onClick={() => setQuickFilter("all")}
                  >
                    Clear Pinned filter
                  </button>
                ) : null}
                <button
                  type="button"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={resetAllFilters}
                >
                  Reset filters
                </button>
              </div>
            ) : effectiveNotedOnly ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {effectiveSector !== "all" ? (
                  <button
                    type="button"
                    data-testid="list-clear-sector-btn"
                    data-active="true"
                    className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    onClick={() => setSector("all")}
                  >
                    Clear sector filter
                  </button>
                ) : null}
                <button
                  type="button"
                  data-testid="list-clear-noted-btn"
                  data-active={effectiveSector === "all" ? "true" : undefined}
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={() => setNotedOnlyState({ market, active: false })}
                >
                  Clear Noted filter
                </button>
                {effectiveUnreviewedOnly ? (
                  <button
                    type="button"
                    data-testid="list-clear-unreviewed-btn"
                    className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    onClick={() => setUnreviewedOnlyState({ market, active: false })}
                  >
                    Clear Unreviewed filter
                  </button>
                ) : null}
                <button
                  type="button"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={resetAllFilters}
                >
                  Reset filters
                </button>
              </div>
            ) : effectiveUnreviewedOnly ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {effectiveSector !== "all" ? (
                  <button
                    type="button"
                    data-testid="list-clear-sector-btn"
                    data-active="true"
                    className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    onClick={() => setSector("all")}
                  >
                    Clear sector filter
                  </button>
                ) : null}
                <button
                  type="button"
                  data-testid="list-clear-unreviewed-btn"
                  data-active={effectiveSector === "all" ? "true" : undefined}
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={() => setUnreviewedOnlyState({ market, active: false })}
                >
                  Clear Unreviewed filter
                </button>
                {effectiveQuickFilter === "pinned" ? (
                  <button
                    type="button"
                    data-testid="list-clear-pinned-btn"
                    className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    onClick={() => setQuickFilter("all")}
                  >
                    Clear Pinned filter
                  </button>
                ) : null}
                <button
                  type="button"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={resetAllFilters}
                >
                  Reset filters
                </button>
              </div>
            ) : effectiveQuickFilter === "pinned" && effectiveSector !== "all" ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="list-clear-sector-btn"
                  data-active="true"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={() => setSector("all")}
                >
                  Clear sector filter
                </button>
                <button
                  type="button"
                  data-testid="list-clear-pinned-btn"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={() => setQuickFilter("all")}
                >
                  Clear Pinned filter
                </button>
                <button
                  type="button"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={resetAllFilters}
                >
                  Show all stocks
                </button>
              </div>
            ) : effectiveQuickFilter === "pinned" ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="list-clear-pinned-btn"
                  data-active="true"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={() => setQuickFilter("all")}
                >
                  Clear Pinned filter
                </button>
                <button
                  type="button"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={resetAllFilters}
                >
                  Reset filters
                </button>
              </div>
            ) : (effectiveQuickFilter === "setups" || effectiveQuickFilter === "gaps") && effectiveSector !== "all" ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="list-clear-sector-btn"
                  data-active="true"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={() => setSector("all")}
                >
                  Clear sector filter
                </button>
                <button
                  type="button"
                  className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  onClick={resetAllFilters}
                >
                  Show all stocks
                </button>
              </div>
            ) : hasActiveFilters ? (
              <button
                type="button"
                className="al-chip-btn active:scale-[0.985]"
                onClick={resetAllFilters}
              >
                Reset filters
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <ul
              key={`${market}:${investorLens}:${effectiveQuickFilter}:${effectiveInBookOnly ? "book" : "all"}:${effectiveNotedOnly ? "noted" : "all"}:${effectiveUnreviewedOnly ? "unreviewed" : "all"}:${effectiveQuickFilter === "setups" ? "setups" : "all"}:${effectiveSector}:${sort}`}
            >
              {visibleListRows.map((row, idx) => {
                const tickerKey = row.ticker.trim().toUpperCase();
                const desk = deskByTicker.get(tickerKey);
                const setup = setupByTicker.get(tickerKey);
                const setupCue = setupCueByTicker.get(tickerKey) ?? null;
                const catalystPill = catalystPillByTicker.get(tickerKey) ?? null;
                const holding =
                  holdingsByTicker.get(normalizePortfolioTicker(row.ticker)) ??
                  null;
                const savedNote = getSavedNoteForTicker(row.ticker, tickerNotes);
                return (
                  <QuoteLine
                    key={row.ticker}
                    row={row}
                    maxAbs1d={maxAbs1d}
                    batchStatus={batchStatusFor(batch.data, row.ticker)}
                    desk={desk}
                    setup={setup}
                    setupCue={setupCue}
                    catalystPill={catalystPill}
                    holding={holding}
                    savedNote={savedNote}
                    outcome={outcomes.data?.latest?.[row.ticker] ?? outcomes.data?.latest?.[tickerKey]}
                    pinned={pinnedSet.has(normalizePinnedTicker(row.ticker))}
                    favourite={favourites.has(tickerKey)}
                    reviewed={reviewedTickers.has(tickerKey)}
                    compareSelected={selectedCompareTickers.includes(tickerKey)}
                    onToggleCompare={() => toggleCompareTicker(tickerKey)}
                    onTogglePin={() => handleTogglePin(row.ticker)}
                    onToggleFavourite={() => toggleFavourite.mutate(row.ticker)}
                    scanning={
                      batchStatusFor(batch.data, row.ticker) === "running" ||
                      Boolean(scanning[row.ticker]) ||
                      queueTicker === row.ticker ||
                      (scanOne.isPending && scanOne.variables === row.ticker)
                    }
                    onScan={() => scanOne.mutate(row.ticker)}
                    onOpenQuickBrief={() => {
                      setQuickBriefQueueOverride(null);
                      setQuickBriefTicker(tickerKey);
                    }}
                    onOpenBuyCheck={() => {
                      playDeskSound("tick");
                      setBuyCheckTicker(tickerKey);
                    }}
                    keyboardFocused={clampedFocusedIndex === idx}
                    staggerIdx={Math.min(idx, 8)}
                    rowRef={(el) => setRowNodeRef(tickerKey, el)}
                  />
                );
              })}
            </ul>
            {visible.length > DEFAULT_VISIBLE_LIST_ROWS ? (
              <div
                data-testid="list-rows-pagination-bar"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] bg-white px-3.5 py-2.5 dark:bg-[#161e2e]"
              >
                <span
                  className="text-xs font-medium tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {`Showing ${visibleListRows.length} of ${visible.length} stocks`}
                </span>
                <button
                  type="button"
                  data-testid="list-rows-toggle-all"
                  aria-expanded={showAllRows}
                  onClick={handleToggleShowAllRows}
                  className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#7c5a00] transition-all duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
                >
                  <span>
                    {showAllRows
                      ? `Show top ${DEFAULT_VISIBLE_LIST_ROWS}`
                      : `Show all ${visible.length}`}
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 shrink-0 transition-transform duration-150",
                      showAllRows && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* 100% Solid Opaque Floating Quick-Compare Action Bar */}
      {selectedCompareTickers.length > 0 ? (
        <div
          data-testid="list-compare-floating-bar"
          role="region"
          aria-label="Quick compare selection"
          className="fixed bottom-16 left-1/2 z-40 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-white px-3.5 py-2 shadow-xl dark:bg-[#161e2e] print:hidden sm:bottom-5 sm:gap-2"
        >
          {selectedCompareTickers.length === 1 ? (
            <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-[var(--al-on-surface)]">
              <Scale
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
              <span className="truncate">
                Compare{" "}
                <span className="font-mono font-bold">{selectedCompareTickers[0]}</span>{" "}
                <span style={{ color: "var(--al-on-surface-muted)" }}>
                  · pick 1 more stock
                </span>
              </span>
            </span>
          ) : (
            <>
              <Link
                data-testid="list-compare-launch-link"
                href={`/tickers?ticker=${encodeURIComponent(selectedCompareTickers[0])}&compare=${encodeURIComponent(selectedCompareTickers[1])}`}
                className="al-gold-gradient inline-flex min-w-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap text-[var(--al-gold-on)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <Scale className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate font-mono">
                  Compare {selectedCompareTickers[0]} vs {selectedCompareTickers[1]} →
                </span>
              </Link>
              <button
                type="button"
                data-testid="list-compare-swap-btn"
                onClick={swapCompareTickers}
                aria-label={`Swap ${selectedCompareTickers[0]} and ${selectedCompareTickers[1]}`}
                title="Swap comparison order"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:bg-slate-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
              >
                <ArrowLeftRight className="size-3.5 shrink-0" aria-hidden />
                <span>Swap</span>
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="list-compare-clear-btn"
            onClick={clearCompareTickers}
            aria-label="Clear compare selection"
            title="Clear compare selection (Esc)"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:bg-slate-100 hover:text-[var(--al-on-surface)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
          >
            <X className="size-3.5 shrink-0" aria-hidden />
            <span>Clear</span>
          </button>
        </div>
      ) : null}

      {/* 30-Second Instant Brief Slide-Over Drawer (0ms cached specialist desk read) */}
      <InstantThesisPulseModal
        ticker={quickBriefTicker}
        companyName={
          quickBriefTicker ? (TICKER_COMPANY_NAMES[quickBriefTicker] ?? null) : null
        }
        cards={quickBriefTicker ? (cardsByTicker.get(quickBriefTicker) ?? []) : []}
        agentNames={agentNameById.size > 0 ? agentNameById : undefined}
        tickerQueue={quickBriefQueueOverride ?? visibleCoveredTickers}
        reviewedTickers={reviewedTickers}
        onToggleReviewed={toggleReviewed}
        onNavigateTicker={handleNavigateBriefTicker}
        onClose={() => {
          setQuickBriefTicker(null);
          setQuickBriefQueueOverride(null);
        }}
      />

      {/* In-Place "Should I Buy Now?" Anti-FOMO Decision Gate Modal */}
      <BuyRealityCheckModal
        open={buyCheckTicker != null}
        onClose={() => setBuyCheckTicker(null)}
        ticker={buyCheckTicker ?? ""}
        companyName={
          buyCheckTicker ? (TICKER_COMPANY_NAMES[buyCheckTicker] ?? null) : null
        }
        spot={buyCheckLevels.spot}
        sma20={buyCheckLevels.sma20}
        sma50={buyCheckLevels.sma50}
        stop={buyCheckLevels.stop}
        target={buyCheckLevels.target}
        consensusSignal={buyCheckDesk?.consensus ?? "NEUTRAL"}
        evidencePct={buyCheckDesk?.avgEvidencePct ?? null}
        daysToEarnings={buyCheckDaysToEarnings}
      />
    </div>
  );
}

function WatchlistSummaryTile({
  label,
  value,
  sub,
  adornment,
  magneticProps,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  adornment?: ReactNode;
  magneticProps: ReturnType<typeof useMagneticPointerProps<HTMLDivElement>>;
}) {
  return (
    <div
      {...magneticProps}
      className="al-magnetic-card al-print-block flex min-w-0 flex-col gap-1 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-4 shadow-[var(--al-shadow-premium)]"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="al-eyebrow">{label}</span>
        {adornment ? <div className="shrink-0">{adornment}</div> : null}
      </div>
      <div
        className="font-heading text-2xl font-extrabold tracking-tight tabular-nums"
        style={{ color: "var(--al-on-surface)" }}
      >
        {value}
      </div>
      {sub ? (
        <div className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
          {sub}
        </div>
      ) : null}
    </div>
  );
}

function compareRows(
  a: QuoteRow,
  b: QuoteRow,
  sort: SortKey,
  deskByTicker?: Map<string, TickerDeskSummary>,
): number {
  if (sort === "ticker") return a.ticker.localeCompare(b.ticker);
  if (sort === "evidence") {
    const deskA = deskByTicker?.get(a.ticker.trim().toUpperCase());
    const deskB = deskByTicker?.get(b.ticker.trim().toUpperCase());
    const evA = safeFinite(deskA?.avgEvidencePct, -1);
    const evB = safeFinite(deskB?.avgEvidencePct, -1);
    if (evB !== evA) return evB - evA;
    return a.ticker.localeCompare(b.ticker);
  }
  if (sort === "conviction") {
    const deskA = deskByTicker?.get(a.ticker.trim().toUpperCase());
    const deskB = deskByTicker?.get(b.ticker.trim().toUpperCase());
    const convA = safeFinite(deskA?.avgConviction, -1);
    const convB = safeFinite(deskB?.avgConviction, -1);
    if (convB !== convA) return convB - convA;
    const evA = safeFinite(deskA?.avgEvidencePct, -1);
    const evB = safeFinite(deskB?.avgEvidencePct, -1);
    if (evB !== evA) return evB - evA;
    return a.ticker.localeCompare(b.ticker);
  }
  const key = sort === "1w" ? "change_1w_pct" : "change_1d_pct";
  const av = a[key];
  const bv = b[key];
  if (av == null && bv == null) return a.ticker.localeCompare(b.ticker);
  if (av == null) return 1;
  if (bv == null) return -1;
  return bv - av;
}

function safeFinite(value: number | null | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function compareTuplesDesc(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i += 1) {
    if (b[i] !== a[i]) return b[i] - a[i];
  }
  return 0;
}

function commuterRank(
  desk: TickerDeskSummary | undefined,
  setup: TacticalSetup | undefined,
): [number, number, number, number] {
  if (!desk) return [0, -1, -1, 0];
  const evidence = safeFinite(desk.avgEvidencePct, -1);
  const conv = safeFinite(desk.avgConviction, -1);
  const isClearDirectional =
    desk.consensus === "BULLISH" || desk.consensus === "BEARISH";
  const isHighEvidence = evidence >= 75;

  let tier = 1;
  if (isHighEvidence && isClearDirectional) tier = 4;
  else if (isHighEvidence) tier = 3;
  else if (isClearDirectional) tier = 2;

  return [tier, evidence, conv, setup ? 1 : 0];
}

function swingRank(
  row: QuoteRow,
  desk: TickerDeskSummary | undefined,
  setup: TacticalSetup | undefined,
): [number, number, number, number] {
  const has1d = row.change_1d_pct != null && Number.isFinite(row.change_1d_pct);
  const has1w = row.change_1w_pct != null && Number.isFinite(row.change_1w_pct);
  const abs1d = has1d ? Math.abs(row.change_1d_pct as number) : 0;
  const abs1w = has1w ? Math.abs(row.change_1w_pct as number) : 0;
  const momentumMag = abs1d * 1.5 + abs1w;

  if (!desk) {
    return [has1d || has1w ? 1 : 0, momentumMag, -1, -1];
  }

  const shortStance = desk.horizons?.short?.stance?.toUpperCase();
  const hasShortDirectional = shortStance === "BUY" || shortStance === "AVOID";
  const hasDeskDirectional =
    desk.consensus === "BULLISH" || desk.consensus === "BEARISH";
  const isDirectional = hasShortDirectional || hasDeskDirectional;

  const hasCatalyst = Boolean(desk.latestCard.key_catalyst?.trim());
  const swingScore =
    momentumMag +
    (setup ? 2 : 0) +
    (hasShortDirectional ? 1.5 : 0) +
    (hasCatalyst ? 0.5 : 0);

  return [
    isDirectional ? 3 : 2,
    swingScore,
    safeFinite(desk.avgConviction, -1),
    safeFinite(desk.avgEvidencePct, -1),
  ];
}

function compounderRank(
  row: QuoteRow,
  desk: TickerDeskSummary | undefined,
): [number, number, number, number] {
  if (!desk) return [0, -100, -1, -1];

  const longCall = desk.horizons?.long;
  const longStance = longCall?.stance?.toUpperCase();
  let tier = 2;
  if (longStance === "BUY") tier = 5;
  else if (longStance === "HOLD") tier = 4;
  else if (longStance === "AVOID") tier = 1;
  else if (desk.consensus === "BULLISH") tier = 3;
  else if (desk.consensus === "BEARISH") tier = 1;

  const evidence = safeFinite(desk.avgEvidencePct, 50);
  const conv = safeFinite(desk.avgConviction, 3);
  const longConv = safeFinite(longCall?.conviction, 0);
  const abs1d = Math.abs(safeFinite(row.change_1d_pct, 0));
  const volPenalty = Math.min(15, abs1d * 1.5);
  const qualityScore = evidence + conv * 6 + longConv * 3 - volPenalty;

  return [
    tier,
    qualityScore,
    safeFinite(desk.avgEvidencePct, -1),
    -abs1d,
  ];
}

function compareRowsByLens(
  a: QuoteRow,
  b: QuoteRow,
  lens: Exclude<InvestorLens, "all">,
  fallbackSort: SortKey,
  deskByTicker: Map<string, TickerDeskSummary>,
  setupByTicker: Map<string, TacticalSetup>,
): number {
  const keyA = a.ticker.trim().toUpperCase();
  const keyB = b.ticker.trim().toUpperCase();
  const deskA = deskByTicker.get(keyA);
  const deskB = deskByTicker.get(keyB);
  const setupA = setupByTicker.get(keyA);
  const setupB = setupByTicker.get(keyB);

  const rankA =
    lens === "commuter"
      ? commuterRank(deskA, setupA)
      : lens === "swing"
        ? swingRank(a, deskA, setupA)
        : compounderRank(a, deskA);
  const rankB =
    lens === "commuter"
      ? commuterRank(deskB, setupB)
      : lens === "swing"
        ? swingRank(b, deskB, setupB)
        : compounderRank(b, deskB);

  const diff = compareTuplesDesc(rankA, rankB);
  if (diff !== 0) return diff;
  return compareRows(a, b, fallbackSort, deskByTicker);
}

function FilterChip({
  active,
  onClick,
  testId,
  title,
  className,
  children,
}: {
  active: boolean;
  onClick: () => void;
  testId?: string;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      data-active={active ? "true" : "false"}
      aria-pressed={active}
      title={title}
      className={cn(
        "al-chip-btn max-w-full shrink-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
        className,
      )}
    >
      {children}
    </button>
  );
}

function SortChip({
  active,
  onClick,
  testId,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  testId?: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      data-active={active ? "true" : "false"}
      aria-pressed={active}
      title={title}
      className="al-chip-btn shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
    >
      {children}
    </button>
  );
}

const logoMemory = new Map<string, string | null>();
const logoLoads = new Map<string, Promise<string | null>>();

function loadLogo(ticker: string): Promise<string | null> {
  if (logoMemory.has(ticker)) return Promise.resolve(logoMemory.get(ticker) ?? null);
  const pending = logoLoads.get(ticker);
  if (pending) return pending;
  const next = fetch(api.logoUrl(ticker))
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => {
      const url = blob && blob.size > 0 ? URL.createObjectURL(blob) : null;
      logoMemory.set(ticker, url);
      return url;
    })
    .catch(() => {
      logoMemory.set(ticker, null);
      return null;
    })
    .finally(() => logoLoads.delete(ticker));
  logoLoads.set(ticker, next);
  return next;
}

function CompanyLogo({ ticker }: { ticker: string }) {
  const cached = logoMemory.get(ticker);
  const [src, setSrc] = useState<string | null>(cached ?? null);
  useEffect(() => {
    let gone = false;
    void loadLogo(ticker).then((url) => {
      if (!gone) setSrc(url);
    });
    return () => {
      gone = true;
    };
  }, [ticker]);
  if (!src) {
    return (
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] font-mono text-[10px] font-bold text-[var(--al-on-surface)]"
      >
        {ticker.slice(0, 1)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className="size-6 shrink-0 rounded-md border border-[var(--al-outline)] bg-white object-contain p-0.5"
    />
  );
}

function OutcomeMark({ outcome }: { outcome?: OutcomeBadge }) {
  if (!outcome) return null;
  const variant: PillVariant =
    outcome.status === "hit" ? "green" : outcome.status === "miss" ? "red" : "gray";
  const move =
    outcome.return_pct == null
      ? outcome.status
      : `${outcome.return_pct > 0 ? "+" : ""}${outcome.return_pct.toFixed(1)}%`;
  return <Pill variant={variant}>{outcome.status === "pending" ? "pending" : move}</Pill>;
}

function voteDotStyle(signal: Signal): CSSProperties {
  if (signal === "BULLISH") {
    return {
      backgroundColor: "var(--al-bullish)",
    };
  }
  if (signal === "BEARISH") {
    return {
      backgroundColor: "var(--al-bearish)",
    };
  }
  return {
    backgroundColor: "var(--al-neutral)",
  };
}

function SpecialistVoteDots({ desk }: { desk?: TickerDeskSummary }) {
  if (!desk || desk.votes.length === 0) return null;
  return (
    <span
      title={desk.tooltip}
      aria-label={`Specialist votes: ${desk.tooltip}`}
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--al-outline)]/85 bg-[var(--al-surface-elevated)]/85 px-1.5 py-1"
    >
      {desk.votes.map((vote) => (
        <span
          key={vote.key}
          aria-hidden
          className="block size-2 rounded-full"
          style={voteDotStyle(vote.signal)}
        />
      ))}
    </span>
  );
}

function AvgConvictionBadge({ desk }: { desk?: TickerDeskSummary }) {
  if (!desk || desk.avgConviction == null) return null;
  const formatted = `${desk.avgConviction.toFixed(1)}/5`;
  return (
    <span
      title={`Average stated desk conviction: ${formatted}`}
      aria-label={`Average conviction ${formatted}`}
      className="inline-flex shrink-0 items-center rounded-full border border-[var(--al-outline)]/85 bg-[var(--al-surface-elevated)]/85 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-tight tabular-nums text-[var(--al-on-surface)]"
    >
      {formatted}
    </span>
  );
}

function ConsensusMark({ desk }: { desk?: TickerDeskSummary }) {
  if (!desk) {
    return <span className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>—</span>;
  }
  return <Pill variant={CONSENSUS_VARIANT[desk.consensus]}>{desk.consensus}</Pill>;
}

function setupCueToneStyle(kind: WeeklySetupCueKind): CSSProperties {
  if (kind === "pullback-entry") {
    return {
      backgroundColor: "var(--al-green-bg)",
      borderColor: "color-mix(in srgb, var(--al-bullish) 26%, var(--al-outline))",
      color: "var(--al-green-fg)",
    };
  }
  if (kind === "high-evid-trend") {
    return {
      backgroundColor:
        "color-mix(in srgb, var(--al-green-bg) 55%, var(--al-surface-elevated))",
      borderColor: "color-mix(in srgb, var(--al-bullish) 20%, var(--al-outline))",
      color: "var(--al-green-fg)",
    };
  }
  if (kind === "extended-1w") {
    return {
      backgroundColor: "var(--al-amber-bg)",
      borderColor: "color-mix(in srgb, var(--al-amber-bold) 28%, var(--al-outline))",
      color: "var(--al-amber-fg)",
    };
  }
  if (kind === "bounce-into-risk") {
    return {
      backgroundColor: "var(--al-red-bg)",
      borderColor: "color-mix(in srgb, var(--al-bearish) 24%, var(--al-outline))",
      color: "var(--al-red-fg)",
    };
  }
  return {
    backgroundColor: "var(--al-surface-elevated)",
    borderColor: "var(--al-outline)",
    color: "var(--al-on-surface-muted)",
  };
}

function SetupMicroCue({ cue }: { cue: WeeklySetupCue | null }) {
  if (!cue) return null;

  return (
    <span
      data-testid="list-setup-cue"
      data-cue-kind={cue.kind}
      title={cue.title}
      className="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap"
      style={setupCueToneStyle(cue.kind)}
    >
      {cue.label}
    </span>
  );
}

function TacticalSetupBadge({ setup }: { setup?: TacticalSetup }) {
  if (!setup) return null;

  return (
    <span
      title={setup.tooltip}
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap text-[var(--al-on-surface-muted)]"
    >
      {setup.kind === "pullback" ? (
        <Sparkles className="size-2.5 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
      ) : setup.kind === "breakout" ? (
        <TrendingUp className="size-2.5 shrink-0" style={{ color: "var(--al-on-surface-muted)" }} aria-hidden />
      ) : setup.kind === "bounce" ? (
        <AlertTriangle className="size-2.5 shrink-0" style={{ color: "var(--al-amber-bold)" }} aria-hidden />
      ) : (
        <Scale className="size-2.5 shrink-0" style={{ color: "var(--al-on-surface-muted)" }} aria-hidden />
      )}
      {setup.label}
    </span>
  );
}

function RelativeStrengthBar({
  value,
  maxAbs,
}: {
  value: number | null;
  maxAbs: number;
}) {
  const valid = value != null && Number.isFinite(value);
  const nonZero = valid && value !== 0;
  const halfPct = nonZero ? Math.min(50, Math.max(4, (Math.abs(value) / maxAbs) * 50)) : 0;
  const isPositive = valid && value > 0;

  return (
    <span
      aria-hidden
      title={
        valid
          ? `1D relative move: ${pctText(value)} (scaled to ${maxAbs.toFixed(1)}% max visible move)`
          : "No 1D change recorded"
      }
      className={cn(
        "relative mt-1 block h-1.5 w-12 overflow-hidden rounded-full bg-[var(--al-bar-track)] sm:w-14",
        !valid && "opacity-45",
      )}
    >
      <span
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--al-on-surface-muted)]/35"
      />
      {nonZero ? (
        <span
          className={cn(
            "al-bar-fill-smooth absolute inset-y-0",
            isPositive ? "left-1/2 rounded-r-full" : "right-1/2 rounded-l-full",
          )}
          style={{
            width: `${halfPct.toFixed(1)}%`,
            backgroundColor: isPositive ? "var(--al-bullish)" : "var(--al-bearish)",
          }}
        />
      ) : null}
    </span>
  );
}

function WeeklyMomentumBar({ value }: { value: number | null }) {
  const valid = value != null && Number.isFinite(value);
  const clamped = valid ? Math.max(-10, Math.min(10, value)) : 0;
  const nonZero = valid && clamped !== 0;
  const halfPct = nonZero ? Math.min(50, Math.max(4, (Math.abs(clamped) / 10) * 50)) : 0;
  const isPositive = valid && clamped > 0;

  return (
    <span
      aria-hidden
      data-testid="list-1w-momentum-bar"
      title={
        valid
          ? `1W momentum: ${pctText(value)} (clamped ±10%)`
          : "No 1W change recorded"
      }
      className={cn(
        "relative mt-1 block h-1.5 w-14 overflow-hidden rounded-full bg-[var(--al-outline)]/60",
        !valid && "opacity-45",
      )}
    >
      <span
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--al-on-surface-muted)]/40"
      />
      {nonZero ? (
        <span
          data-direction={isPositive ? "positive" : "negative"}
          className={cn(
            "al-bar-fill-smooth absolute inset-y-0",
            isPositive ? "left-1/2 rounded-r-full" : "right-1/2 rounded-l-full",
          )}
          style={{
            width: `${halfPct.toFixed(1)}%`,
            backgroundColor: isPositive ? "var(--al-bullish)" : "var(--al-bearish)",
          }}
        />
      ) : null}
    </span>
  );
}

function RowActions({
  ticker,
  covered,
  onOpenQuickBrief,
  onOpenBuyCheck,
  compareSelected,
  onToggleCompare,
  pinned,
  onTogglePin,
  favourite,
  onToggleFavourite,
  scanning,
  onScan,
}: {
  ticker: string;
  covered: boolean;
  onOpenQuickBrief?: () => void;
  onOpenBuyCheck?: () => void;
  compareSelected: boolean;
  onToggleCompare: () => void;
  pinned: boolean;
  onTogglePin: () => void;
  favourite: boolean;
  onToggleFavourite: () => void;
  scanning: boolean;
  onScan: () => void;
}) {
  const tickerKey = ticker.trim().toUpperCase();

  return (
    <span className="flex w-[6.5rem] shrink-0 flex-wrap items-center justify-end gap-0.5 print:hidden sm:w-[10.5rem] lg:w-[15.5rem] lg:flex-nowrap xl:w-[17.25rem] xl:gap-1">
      {covered && onOpenQuickBrief ? (
        <button
          type="button"
          data-testid="list-row-30s-btn"
          onClick={(event) => {
            event.stopPropagation();
            onOpenQuickBrief();
          }}
          aria-label={`Open 30s brief for ${ticker}`}
          title={`Open 30-second instant brief for ${ticker} (I)`}
          className={cn(
            "inline-flex h-6 shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-full border px-1.5 font-mono text-[10px] font-bold sm:h-7 sm:gap-1 xl:px-2 xl:text-[11px]",
            "border-[var(--al-gold)]/45 bg-[var(--al-gold-container)]/35 text-[var(--al-on-surface)]",
            "transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]/65 active:scale-[0.98]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
          )}
        >
          <Zap
            className="size-2.5 shrink-0 sm:size-3"
            style={{ color: "var(--al-gold)" }}
            aria-hidden
          />
          <span>30s</span>
        </button>
      ) : null}
      {covered && onOpenBuyCheck ? (
        <button
          type="button"
          data-testid={`list-row-buy-check-${tickerKey}`}
          onClick={(event) => {
            event.stopPropagation();
            onOpenBuyCheck();
          }}
          aria-label={`Should I Buy ${tickerKey} Now?`}
          title="Should I Buy Now? — 5-check Anti-FOMO Reality Gate"
          className={cn(
            "inline-flex h-6 shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-full border px-1.5 font-mono text-[10px] font-bold print:hidden sm:h-7 sm:gap-1 xl:px-2 xl:text-[11px]",
            "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
            "transition-all duration-150 hover:border-[var(--al-gold)]/70 hover:bg-[var(--al-gold-container)]/35 active:scale-[0.98]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
          )}
        >
          <ShieldCheck
            className="size-2.5 shrink-0 sm:size-3"
            style={{ color: "var(--al-gold)" }}
            aria-hidden
          />
          <span>Check</span>
        </button>
      ) : null}
      {covered ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            window.dispatchEvent(
              new CustomEvent("marketpulse-open-chat", {
                detail: { ticker },
              }),
            );
          }}
          aria-label={`Ask Evidence Chat about ${ticker}`}
          title={`Ask Evidence Chat about ${ticker}`}
          className={cn(
            "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent sm:size-7 xl:size-7",
            "text-[var(--al-on-surface-muted)] transition-all duration-150 active:scale-[0.985]",
            "hover:border-[var(--al-gold)]/45 hover:bg-[var(--al-gold-container)]/60 hover:text-[var(--al-gold)]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
          )}
        >
          <MessageSquareText className="size-3.5 xl:size-4" aria-hidden />
        </button>
      ) : null}
      <button
        type="button"
        data-testid={`list-compare-select-${tickerKey}`}
        onClick={(event) => {
          event.stopPropagation();
          onToggleCompare();
        }}
        aria-pressed={compareSelected}
        aria-label={`Select ${tickerKey} to compare`}
        title={
          compareSelected
            ? `Remove ${tickerKey} from comparison`
            : `Select ${tickerKey} to compare`
        }
        className={cn(
          "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all duration-150 active:scale-[0.985] sm:size-7 xl:size-7",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
          compareSelected
            ? "border-[var(--al-gold)] bg-[var(--al-gold-container)] text-[var(--al-gold)]"
            : "border-transparent text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:bg-[var(--al-surface-elevated)] hover:text-[var(--al-on-surface)]",
        )}
      >
        <Scale className="size-3.5 xl:size-4" aria-hidden />
      </button>
      <button
        type="button"
        data-testid={`list-row-pin-${tickerKey}`}
        onClick={(event) => {
          event.stopPropagation();
          onTogglePin();
        }}
        aria-pressed={pinned}
        aria-label={pinned ? `Unpin ${tickerKey}` : `Pin ${tickerKey}`}
        title={
          pinned
            ? `Unpin ${tickerKey} from Pinned Ideas`
            : `Pin ${tickerKey} for quick stalking across MarketPulse`
        }
        className={cn(
          "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all duration-150 active:scale-[0.985] print:hidden sm:size-7 xl:size-7",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
          pinned
            ? "border-[var(--al-gold)] bg-[var(--al-gold-container)] text-[var(--al-gold)]"
            : "border-transparent text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:bg-[var(--al-surface-elevated)] hover:text-[var(--al-gold)]",
        )}
      >
        <Star
          className={cn(
            "size-3.5 transition-transform duration-150 xl:size-4",
            pinned && "fill-current",
          )}
          style={{ color: pinned ? "var(--al-gold)" : "currentColor" }}
          fill={pinned ? "currentColor" : "none"}
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        onClick={onToggleFavourite}
        aria-pressed={favourite}
        aria-label={favourite ? `Remove ${ticker} from favourites` : `Add ${ticker} to favourites`}
        title={favourite ? "Remove from favourites" : "Add to favourites"}
        className={cn(
          "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent sm:size-7 xl:size-7",
          "transition-all duration-150 active:scale-[0.985]",
          "hover:border-[var(--al-outline)] hover:bg-[var(--al-surface-elevated)]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
        )}
      >
        <Heart
          className="size-3.5 transition-transform duration-150 xl:size-4"
          style={{ color: favourite ? "#e11d48" : "var(--al-on-surface-muted)" }}
          fill={favourite ? "#e11d48" : "none"}
          aria-hidden
        />
      </button>
      <button
        type="button"
        onClick={onScan}
        disabled={scanning}
        aria-label={scanning ? `Scanning ${ticker}` : `Scan ${ticker}`}
        title={scanning ? "Scanning…" : "Scan this stock"}
        className={cn(
          "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent sm:size-7 xl:size-7",
          "transition-all duration-150 active:scale-[0.985] disabled:cursor-default disabled:opacity-60",
          "hover:border-[var(--al-gold)]/45 hover:bg-[var(--al-gold-container)]/60",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
        )}
        style={{ color: "var(--al-gold)" }}
      >
        {scanning ? (
          <LoaderCircle className="size-3.5 animate-spin xl:size-4" aria-hidden />
        ) : (
          <ScanSearch className="size-3.5 xl:size-4" aria-hidden />
        )}
      </button>
    </span>
  );
}

function listCatalystPillStyle(tone: ListCatalystPillTone): CSSProperties {
  if (tone === "amber") {
    return {
      borderColor:
        "color-mix(in srgb, var(--al-amber-bold) 40%, var(--al-outline))",
      backgroundColor: "var(--al-amber-bg)",
      color: "var(--al-amber-fg)",
    };
  }
  if (tone === "gold") {
    return {
      borderColor:
        "color-mix(in srgb, var(--al-gold) 52%, var(--al-outline))",
      backgroundColor:
        "color-mix(in srgb, var(--al-gold) 14%, var(--al-surface-elevated))",
      color: "var(--al-on-surface)",
    };
  }
  return {
    borderColor: "var(--al-outline)",
    backgroundColor: "var(--al-surface-elevated)",
    color: "var(--al-on-surface-muted)",
  };
}

function formatDeskSummary(desk?: TickerDeskSummary): string | null {
  if (!desk || desk.votes.length === 0) return null;
  const parts: string[] = [];
  if (desk.bullish > 0) parts.push(`${desk.bullish} Bull`);
  if (desk.neutral > 0) parts.push(`${desk.neutral} Hold`);
  if (desk.bearish > 0) parts.push(`${desk.bearish} Bear`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function QuoteLine({
  row,
  maxAbs1d,
  batchStatus,
  desk,
  setup,
  setupCue,
  catalystPill = null,
  holding = null,
  savedNote = null,
  outcome,
  pinned = false,
  favourite,
  reviewed = false,
  compareSelected = false,
  onToggleCompare,
  onTogglePin,
  onToggleFavourite,
  scanning,
  onScan,
  onOpenQuickBrief,
  onOpenBuyCheck,
  keyboardFocused = false,
  staggerIdx = 0,
  rowRef,
}: {
  row: QuoteRow;
  maxAbs1d: number;
  batchStatus: string | null;
  desk?: TickerDeskSummary;
  setup?: TacticalSetup;
  setupCue?: WeeklySetupCue | null;
  catalystPill?: ListCatalystPill | null;
  holding?: PortfolioHolding | null;
  savedNote?: TickerNoteEntry | null;
  outcome?: OutcomeBadge;
  pinned?: boolean;
  favourite: boolean;
  reviewed?: boolean;
  compareSelected?: boolean;
  onToggleCompare: () => void;
  onTogglePin: () => void;
  onToggleFavourite: () => void;
  scanning: boolean;
  onScan: () => void;
  onOpenQuickBrief?: () => void;
  onOpenBuyCheck?: () => void;
  keyboardFocused?: boolean;
  staggerIdx?: number;
  rowRef?: (el: HTMLLIElement | null) => void;
}) {
  const tickerKey = row.ticker.trim().toUpperCase();
  const resolvedSetupCue =
    setupCue !== undefined ? setupCue : deriveWeeklySetupCue(row.change_1w_pct, desk);
  const gapBadge = deriveListGapBadge(row.change_1d_pct);
  const cappedStaggerIdx = Math.min(Math.max(0, staggerIdx), 8);

  return (
    <li
      ref={rowRef}
      data-testid="list-quote-row"
      data-ticker={row.ticker}
      data-keyboard-focused={keyboardFocused ? "true" : undefined}
      style={{ "--stagger-idx": cappedStaggerIdx } as CSSProperties}
      className={cn(
        "al-row-interactive al-print-block al-stagger-in flex min-w-0 items-center border-b border-[var(--al-outline)] pr-2 last:border-b-0 sm:pr-2.5",
        keyboardFocused &&
          "relative z-10 ring-2 ring-[var(--al-gold)]/70 ring-inset bg-[var(--al-gold-container)]/15",
      )}
    >
      <TickerHoverPeek
        ticker={row.ticker}
        displayName={TICKER_COMPANY_NAMES[tickerKey] ?? null}
        market={marketForTicker(row.ticker)}
        signal={desk?.consensus ?? null}
        conviction={desk?.avgConviction ?? null}
        evidenceScore={desk?.avgEvidencePct ?? null}
        spotPrice={row.price}
        changePct={row.change_1d_pct}
        thesis={
          sanitizeThesisPreview(
            desk?.latestCard?.one_line,
            desk?.latestCard?.key_catalyst,
          ) || null
        }
        deskSummary={formatDeskSummary(desk)}
        className="block min-w-0 flex-1"
      >
        <Link
          href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
          className="group block min-w-0 flex-1 py-2.5 pl-3 pr-1 sm:pl-3.5 md:pr-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--al-gold)]/50"
        >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 md:flex-nowrap md:gap-3">
          <span className="order-1 flex min-w-0 flex-1 items-center gap-1.5 md:order-1 md:w-28 md:flex-none md:shrink-0 md:gap-2 lg:w-36">
            <CompanyLogo ticker={row.ticker} />
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="max-w-full truncate font-mono text-sm font-bold tracking-tight text-[var(--al-on-surface)] transition-colors duration-150 group-hover:text-[var(--al-gold)]">
                {row.ticker}
              </span>
              {reviewed ? (
                <span
                  data-testid="list-reviewed-check"
                  title="Reviewed today"
                  aria-label={`${row.ticker} reviewed today`}
                  className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] text-[10px] font-bold leading-none text-[var(--al-on-surface-muted)]"
                >
                  ✓
                </span>
              ) : null}
              {batchStatus === "running" || batchStatus === "queued" ? (
                <span
                  className="shrink-0 rounded-full border border-[var(--al-gold)]/40 bg-[var(--al-gold-container)]/60 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                  style={{ color: "var(--al-gold)" }}
                >
                  {batchStatus}
                </span>
              ) : null}
              {catalystPill ? (
                <span
                  data-testid={`list-catalyst-pill-${tickerKey}`}
                  data-tone={catalystPill.tone}
                  title={catalystPill.title}
                  className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold leading-none tabular-nums"
                  style={listCatalystPillStyle(catalystPill.tone)}
                >
                  {catalystPill.label}
                </span>
              ) : null}
            </span>
          </span>
          <span className="order-4 flex min-w-0 max-w-full basis-full flex-wrap items-center gap-x-2 gap-y-1 pl-8 md:order-2 md:basis-0 md:flex-1 md:pl-0">
            <span
              className="min-w-0 truncate text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {row.sectors.join(" · ") || "—"}
            </span>
            {holding && Number.isFinite(holding.shares) && holding.shares > 0 ? (
              <span
                data-testid={`list-row-in-book-${tickerKey}`}
                title="Held in Personal Portfolio Co-Pilot"
                className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none tabular-nums"
                style={{
                  borderColor:
                    "color-mix(in srgb, var(--al-gold) 55%, var(--al-outline))",
                  backgroundColor:
                    "color-mix(in srgb, var(--al-gold) 16%, var(--al-surface-elevated))",
                  color: "var(--al-amber-fg)",
                }}
              >
                {`In Book · ${holding.shares.toLocaleString("en-US")} sh`}
              </span>
            ) : null}
            {savedNote ? (
              <span
                data-testid={`list-row-note-${tickerKey}`}
                title={savedNote.note}
                aria-label={`Private note: ${savedNote.note}`}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold leading-none"
                style={{
                  borderColor:
                    "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                  backgroundColor: "var(--al-gold-container)",
                  color: "var(--al-gold)",
                }}
              >
                <NotebookPen className="size-2.5 shrink-0" aria-hidden />
                <span>Note</span>
              </span>
            ) : null}
            {resolvedSetupCue ? (
              <SetupMicroCue cue={resolvedSetupCue} />
            ) : (
              <TacticalSetupBadge setup={setup} />
            )}
          </span>
          <span className="order-2 shrink-0 text-right font-mono text-sm font-semibold tabular-nums text-[var(--al-on-surface)] sm:w-[4.5rem] md:order-3 md:w-[4.75rem] lg:w-20">
            {priceText(row.price)}
          </span>
          <span className="order-3 flex min-w-[3.25rem] shrink-0 flex-col items-end sm:min-w-14 md:order-4 md:w-[5.75rem]">
            <span className="inline-flex max-w-full items-center justify-end gap-1">
              {gapBadge ? (
                <span
                  data-testid={`list-gap-badge-${row.ticker}`}
                  data-gap-tone={gapBadge.tone}
                  title={gapBadge.title}
                  className={cn(
                    "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none tabular-nums",
                    gapBadge.tone === "green"
                      ? "border-[var(--al-green-bold)]/40"
                      : "border-[var(--al-red-bold)]/40",
                  )}
                  style={
                    gapBadge.tone === "green"
                      ? {
                          backgroundColor: "var(--al-green-bg)",
                          color: "var(--al-green-fg)",
                        }
                      : {
                          backgroundColor: "var(--al-red-bg)",
                          color: "var(--al-red-fg)",
                        }
                  }
                >
                  Gap
                </span>
              ) : null}
              <span
                className="font-mono text-sm font-semibold leading-tight whitespace-nowrap tabular-nums"
                style={{ color: pctColor(row.change_1d_pct) }}
              >
                {pctText(row.change_1d_pct)}
              </span>
            </span>
            <RelativeStrengthBar value={row.change_1d_pct} maxAbs={maxAbs1d} />
          </span>
          <span className="hidden w-16 shrink-0 flex-col items-end lg:order-5 lg:flex">
            <span
              className="font-mono text-sm font-medium leading-tight tabular-nums"
              style={{ color: pctColor(row.change_1w_pct) }}
            >
              {pctText(row.change_1w_pct)}
            </span>
            <WeeklyMomentumBar value={row.change_1w_pct} />
          </span>
          <span
            className="hidden w-14 shrink-0 text-right font-mono text-xs tabular-nums xl:order-6 xl:block"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {volumeText(row.volume)}
          </span>
          <span
            className={cn(
              "order-5 min-w-0 max-w-full basis-full flex-wrap items-center justify-start gap-1.5 pl-8 md:order-7 md:w-[11.5rem] md:basis-auto md:shrink-0 md:justify-end md:pl-0 lg:w-[14.5rem]",
              desk || outcome ? "flex" : "hidden md:flex",
            )}
          >
            <OutcomeMark outcome={outcome} />
            <HorizonBadges horizons={desk?.horizons} />
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <SpecialistVoteDots desk={desk} />
              <AvgConvictionBadge desk={desk} />
              <ConsensusMark desk={desk} />
            </span>
          </span>
        </div>
        </Link>
      </TickerHoverPeek>
      <RowActions
        ticker={row.ticker}
        covered={Boolean(desk)}
        onOpenQuickBrief={onOpenQuickBrief}
        onOpenBuyCheck={onOpenBuyCheck}
        compareSelected={compareSelected}
        onToggleCompare={onToggleCompare}
        pinned={pinned}
        onTogglePin={onTogglePin}
        favourite={favourite}
        onToggleFavourite={onToggleFavourite}
        scanning={scanning}
        onScan={onScan}
      />
    </li>
  );
}
