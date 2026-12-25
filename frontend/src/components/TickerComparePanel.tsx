"use client";

import Link from "next/link";
import type { FormEvent, MouseEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeftRight,
  Bell,
  BellRing,
  BookmarkPlus,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ImageDown,
  MessageSquareText,
  Minus,
  NotebookPen,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";

import * as api from "@/lib/api";
import { sortAgents } from "@/lib/agent-catalog";
import {
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  sanitizeThesisPreview,
  stripCitationTags,
  stripInlineMarkupAndSourceTags,
} from "@/lib/citations";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  removeLevelAlert,
  useLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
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
import { downloadCompareShareCardPng } from "@/lib/share-card-export";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  TICKER_NOTE_MAX_LENGTH,
  normalizeNoteTicker,
  saveTickerNote,
  useTickerNotes,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  useTradeJournal,
} from "@/lib/trade-journal-store";
import {
  buildTickerTrustSummary,
  consensusLabel,
  isMeaningfulText,
  normalizeConfidenceToPct,
  type ConsensusSignal,
} from "@/lib/trust";
import {
  BuyRealityCheckModal,
  type BuyCheckConsensusSignal,
} from "@/components/BuyRealityCheckModal";
import { HorizonBadges, hasHorizonCall } from "@/components/HorizonCalls";
import {
  computePulseTradePlanDraft,
  readPulseTradeSizerPrefs,
} from "@/components/InstantThesisPulseModal";
import { SignalCompassGauge } from "@/components/IntuitionSignals";
import { Pill, type PillVariant } from "@/components/primitives";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { AgentSummary, HorizonMap, Signal, SignalCard } from "@/types/api";

export interface TickerComparePanelProps {
  primaryTicker: string;
  primaryCards: SignalCard[];
  primaryLoading?: boolean;
  agents: AgentSummary[];
  initialPeerTicker?: string;
  onPeerChange?: (peerTicker: string) => void;
  onSwapPrimary: (peerTicker: string) => void;
  onSelectPrimary?: (nextTicker: string) => void;
  onClose: () => void;
}

const COVERED_COMPARE_PEERS = [
  "NVDA",
  "MSFT",
  "LLY",
  "0700.HK",
  "9988.HK",
  "1299.HK",
] as const;

const TICKER_SUBTITLES: Record<string, string> = {
  NVDA: "NVIDIA",
  MSFT: "Microsoft",
  LLY: "Eli Lilly",
  AAPL: "Apple",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  META: "Meta Platforms",
  TSLA: "Tesla",
  AMD: "AMD",
  TSM: "TSMC",
  AVGO: "Broadcom",
  ASML: "ASML",
  "0700.HK": "Tencent 騰訊",
  "9988.HK": "Alibaba 阿里巴巴",
  "1299.HK": "AIA 友邦",
  "0005.HK": "HSBC 滙豐",
  "3690.HK": "Meituan 美團",
  "1810.HK": "Xiaomi 小米",
  "9618.HK": "JD.com 京東",
  "0981.HK": "SMIC 中芯國際",
  "1211.HK": "BYD 比亞迪",
  "9888.HK": "Baidu 百度",
  "0388.HK": "HKEX 港交所",
  "0941.HK": "China Mobile 中移動",
  "2318.HK": "Ping An 中國平安",
  "9999.HK": "NetEase 網易",
  "2020.HK": "ANTA 安踏",
  "1398.HK": "ICBC 工商銀行",
};

const CANONICAL_DESKS = [
  "Supply Chain",
  "Momentum",
  "Value",
  "Risk",
] as const;

type CanonicalDesk = (typeof CANONICAL_DESKS)[number];

const POSTURE_VARIANT: Record<ConsensusSignal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
  MIXED: "amber",
  NONE: "gray",
};

export interface SpecialistVoteSlot {
  key: string;
  label: string;
  signal: Signal | null;
  conviction: number | null;
}

export interface CompareDeskDivergenceSummary {
  divergentDeskKeys: string[];
  alignedDeskKeys: string[];
  comparedCount: number;
  divergenceCount: number;
  allAligned: boolean;
}

function normalizeDeskMatchLabel(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/**
 * Compare specialist desk votes across Primary and Peer legs and partition
 * covered desks into divergent vs aligned sets without mutating inputs.
 */
export function computeCompareDeskDivergences(
  primaryVotes: readonly SpecialistVoteSlot[],
  peerVotes: readonly SpecialistVoteSlot[],
): CompareDeskDivergenceSummary {
  const divergentDeskKeys: string[] = [];
  const alignedDeskKeys: string[] = [];
  const matchedPeerIndices = new Set<number>();

  const findMatchingPeerIndex = (slot: SpecialistVoteSlot): number => {
    const slotKey = slot.key.trim();
    if (slotKey) {
      for (let i = 0; i < peerVotes.length; i += 1) {
        if (matchedPeerIndices.has(i)) continue;
        if (peerVotes[i].key.trim() === slotKey) {
          return i;
        }
      }
    }
    const slotLabel = normalizeDeskMatchLabel(slot.label);
    if (slotLabel) {
      for (let i = 0; i < peerVotes.length; i += 1) {
        if (matchedPeerIndices.has(i)) continue;
        if (normalizeDeskMatchLabel(peerVotes[i].label) === slotLabel) {
          return i;
        }
      }
    }
    return -1;
  };

  const evaluatePair = (
    deskKey: string,
    primarySlot: SpecialistVoteSlot | null,
    peerSlot: SpecialistVoteSlot | null,
  ) => {
    const primarySignal = primarySlot?.signal ?? null;
    const peerSignal = peerSlot?.signal ?? null;

    if (primarySignal == null && peerSignal == null) {
      return;
    }

    const primaryConv = primarySlot?.conviction;
    const peerConv = peerSlot?.conviction;
    const bothFiniteConviction =
      typeof primaryConv === "number" &&
      Number.isFinite(primaryConv) &&
      typeof peerConv === "number" &&
      Number.isFinite(peerConv);

    const isDivergent =
      primarySignal !== peerSignal ||
      (bothFiniteConviction && Math.abs(primaryConv - peerConv) >= 2);

    if (isDivergent) {
      divergentDeskKeys.push(deskKey);
    } else {
      alignedDeskKeys.push(deskKey);
    }
  };

  for (const primarySlot of primaryVotes) {
    const peerIdx = findMatchingPeerIndex(primarySlot);
    let peerSlot: SpecialistVoteSlot | null = null;
    if (peerIdx >= 0) {
      matchedPeerIndices.add(peerIdx);
      peerSlot = peerVotes[peerIdx];
    }
    const deskKey = primarySlot.key || primarySlot.label;
    evaluatePair(deskKey, primarySlot, peerSlot);
  }

  for (let i = 0; i < peerVotes.length; i += 1) {
    if (matchedPeerIndices.has(i)) continue;
    const peerSlot = peerVotes[i];
    const deskKey = peerSlot.key || peerSlot.label;
    evaluatePair(deskKey, null, peerSlot);
  }

  const divergenceCount = divergentDeskKeys.length;
  const comparedCount = divergenceCount + alignedDeskKeys.length;
  const allAligned = comparedCount > 0 && divergenceCount === 0;

  return {
    divergentDeskKeys,
    alignedDeskKeys,
    comparedCount,
    divergenceCount,
    allAligned,
  };
}

export interface ColumnMetrics {
  ticker: string;
  subtitle: string;
  cards: SignalCard[];
  leadCard: SignalCard | null;
  posture: ConsensusSignal;
  avgConviction: number | null;
  avgEvidenceScore: number | null;
  bullishCount: number;
  bearishCount: number;
  neutralCount: number;
  specialistVotes: SpecialistVoteSlot[];
  leadHorizons: HorizonMap | null;
  topCatalyst: string | null;
  invalidationRisk: string | null;
  spot?: number | null;
  sma20?: number | null;
  sma50?: number | null;
  support?: number | null;
  resistance?: number | null;
  spotRr?: number | null;
  currencyPrefix?: "$" | "HK$";
  anchorCardId?: number | null;
}

export interface HeadToHeadEdgeSummary {
  winnerTicker: string | null;
  headline: string;
  edgeTag: string;
}

const COMPARE_CATALYST_CACHE_TTL_MS = 10 * 60 * 1000;
const COMPARE_IMMINENT_EARNINGS_DAYS = 14;
const COMPARE_IMMINENT_DIVIDEND_DAYS = 14;
const COMPARE_UPCOMING_EARNINGS_DAYS = 90;

const COMPARE_SHORT_MONTHS = [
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

type CompareCatalystItem = api.MarketCatalystItem & {
  upcoming_dividend_date?: string | null;
  upcoming_dividend_label?: string | null;
};

interface CompareCatalystCacheEntry {
  item: CompareCatalystItem | null;
  asOf: Date | null;
  fetchedAt: number;
}

const compareCatalystCache = new Map<string, CompareCatalystCacheEntry>();

export function clearCompareCatalystCache(): void {
  compareCatalystCache.clear();
}

function getFreshCompareCatalystEntry(
  ticker: string,
  nowMs: number = Date.now(),
): CompareCatalystCacheEntry | undefined {
  const key = normalizeTicker(ticker);
  if (!key) return undefined;
  const entry = compareCatalystCache.get(key);
  if (!entry) return undefined;
  if (nowMs - entry.fetchedAt > COMPARE_CATALYST_CACHE_TTL_MS) {
    compareCatalystCache.delete(key);
    return undefined;
  }
  return entry;
}

function readFreshCompareCatalystsSnapshot(
  nowMs: number = Date.now(),
): Record<string, CompareCatalystCacheEntry> {
  const snapshot: Record<string, CompareCatalystCacheEntry> = {};
  for (const [ticker, entry] of compareCatalystCache.entries()) {
    if (nowMs - entry.fetchedAt > COMPARE_CATALYST_CACHE_TTL_MS) {
      compareCatalystCache.delete(ticker);
    } else {
      snapshot[ticker] = entry;
    }
  }
  return snapshot;
}

function parseCompareCatalystAsOf(raw: string | null | undefined): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function extractIsoDateKey(isoDate: string | null | undefined): string | null {
  if (!isoDate || typeof isoDate !== "string") return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function formatCompareShortDate(isoDate: string | null | undefined): string | null {
  const key = extractIsoDateKey(isoDate);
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
  return `${COMPARE_SHORT_MONTHS[monthIdx]} ${day}`;
}

function diffIsoDays(targetIso: string, todayIso: string): number | null {
  const targetMs = Date.parse(`${targetIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(targetMs) || !Number.isFinite(todayMs)) return null;
  return Math.round((targetMs - todayMs) / (24 * 60 * 60 * 1000));
}

function isExDividendLabel(label: string | null | undefined): boolean {
  const normalized = label?.trim().toLowerCase() ?? "";
  return (
    normalized === "ex-dividend" ||
    normalized === "ex-div" ||
    normalized.includes("ex-div")
  );
}

export type CompareCatalystTone = "imminent" | "dividend" | "upcoming";

export interface CompareCatalystPill {
  kind: "earnings" | "dividend";
  tone: CompareCatalystTone;
  days: number;
  dateIso: string;
  label: string;
  title: string;
}

function resolveCompareUpcomingEarnings(
  item: CompareCatalystItem,
  todayIso: string,
): { days: number; dateIso: string } | null {
  const earningsIso = extractIsoDateKey(item.earnings_date);
  if (!earningsIso || earningsIso < todayIso) return null;

  if (
    typeof item.days_to_earnings === "number" &&
    Number.isFinite(item.days_to_earnings)
  ) {
    if (item.days_to_earnings < 0) return null;
    return { days: Math.round(item.days_to_earnings), dateIso: earningsIso };
  }

  const computedDays = diffIsoDays(earningsIso, todayIso);
  if (computedDays == null || computedDays < 0) return null;
  return { days: computedDays, dateIso: earningsIso };
}

function resolveCompareUpcomingDividend(
  item: CompareCatalystItem,
  todayIso: string,
): { prefix: "Ex-Div" | "Div"; days: number; dateIso: string } | null {
  const explicitUpcomingIso = extractIsoDateKey(item.upcoming_dividend_date);
  const exDivIso = extractIsoDateKey(item.ex_dividend_date);
  const divIso = extractIsoDateKey(item.dividend_date);

  let chosenDateIso: string | null = null;
  let chosenPrefix: "Ex-Div" | "Div" = "Div";

  if (explicitUpcomingIso && explicitUpcomingIso >= todayIso) {
    chosenDateIso = explicitUpcomingIso;
    const rawLabel = item.upcoming_dividend_label?.trim().toLowerCase() ?? "";
    if (isExDividendLabel(rawLabel)) {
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
        chosenPrefix = isExDividendLabel(item.upcoming_dividend_label)
          ? "Ex-Div"
          : "Div";
      }
    } else if (divUpcoming) {
      chosenDateIso = divIso;
      chosenPrefix = isExDividendLabel(item.upcoming_dividend_label)
        ? "Ex-Div"
        : "Div";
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

  const computedDays = diffIsoDays(chosenDateIso, todayIso);
  if (computedDays == null || computedDays < 0) return null;
  return {
    prefix: chosenPrefix,
    days: computedDays,
    dateIso: chosenDateIso,
  };
}

export function buildCompareCatalystPill(
  item: CompareCatalystItem | null | undefined,
  now?: Date,
): CompareCatalystPill | null {
  if (!item) return null;
  const refDate = now && !Number.isNaN(now.getTime()) ? now : new Date();
  const todayIso = refDate.toISOString().slice(0, 10);

  const earnings = resolveCompareUpcomingEarnings(item, todayIso);
  const dividend = resolveCompareUpcomingDividend(item, todayIso);

  // Priority 1: Imminent Earnings (0 <= days <= 14)
  if (
    earnings &&
    earnings.days >= 0 &&
    earnings.days <= COMPARE_IMMINENT_EARNINGS_DAYS
  ) {
    const shortDate = formatCompareShortDate(earnings.dateIso);
    const label =
      earnings.days === 0
        ? "Earnings Today"
        : shortDate
          ? `Earnings in ${earnings.days}d · ${shortDate}`
          : `Earnings in ${earnings.days}d`;
    const title =
      earnings.days === 0
        ? `Earnings scheduled today (${earnings.dateIso})`
        : `Earnings on ${earnings.dateIso} (in ${earnings.days}d)`;
    return {
      kind: "earnings",
      tone: "imminent",
      days: earnings.days,
      dateIso: earnings.dateIso,
      label,
      title,
    };
  }

  // Priority 2: Upcoming Dividend (0 <= days <= 14)
  if (
    dividend &&
    dividend.days >= 0 &&
    dividend.days <= COMPARE_IMMINENT_DIVIDEND_DAYS
  ) {
    const shortDate = formatCompareShortDate(dividend.dateIso);
    const label =
      dividend.days === 0
        ? shortDate
          ? `${dividend.prefix} ${shortDate} · Today`
          : `${dividend.prefix} Today`
        : shortDate
          ? `${dividend.prefix} ${shortDate} · ${dividend.days}d`
          : `${dividend.prefix} in ${dividend.days}d`;
    const eventName = dividend.prefix === "Ex-Div" ? "Ex-Dividend" : "Dividend";
    const title =
      dividend.days === 0
        ? `${eventName} today (${dividend.dateIso})`
        : `${eventName} on ${dividend.dateIso} (in ${dividend.days}d)`;
    return {
      kind: "dividend",
      tone: "dividend",
      days: dividend.days,
      dateIso: dividend.dateIso,
      label,
      title,
    };
  }

  // Priority 3: Upcoming Earnings (15 <= days <= 90)
  if (
    earnings &&
    earnings.days > COMPARE_IMMINENT_EARNINGS_DAYS &&
    earnings.days <= COMPARE_UPCOMING_EARNINGS_DAYS
  ) {
    const shortDate = formatCompareShortDate(earnings.dateIso);
    const label = shortDate
      ? `Earnings ${shortDate} · ${earnings.days}d`
      : `Earnings in ${earnings.days}d`;
    return {
      kind: "earnings",
      tone: "upcoming",
      days: earnings.days,
      dateIso: earnings.dateIso,
      label,
      title: `Upcoming earnings on ${earnings.dateIso} (in ${earnings.days}d)`,
    };
  }

  return null;
}

const COMPARE_QUOTE_CACHE_TTL_MS = 2 * 60 * 1000;
const COMPARE_GAP_THRESHOLD_PCT = 3.0;
const COMPARE_LOG_CONFIRM_MS = 2500;

interface CompareQuoteCacheEntry {
  quotesByTicker: Map<string, number | null>;
  fetchedAt: number;
}

const compareQuoteCache = new Map<string, CompareQuoteCacheEntry>();

export function clearCompareQuoteCache(): void {
  compareQuoteCache.clear();
}

function getFreshCompareQuoteEntry(
  marketId: string,
  nowMs: number = Date.now(),
): CompareQuoteCacheEntry | undefined {
  const key = marketId.trim().toLowerCase();
  if (!key) return undefined;
  const entry = compareQuoteCache.get(key);
  if (!entry) return undefined;
  if (nowMs - entry.fetchedAt > COMPARE_QUOTE_CACHE_TTL_MS) {
    compareQuoteCache.delete(key);
    return undefined;
  }
  return entry;
}

function readFreshCompareQuotesSnapshot(
  nowMs: number = Date.now(),
): Record<string, CompareQuoteCacheEntry> {
  const snapshot: Record<string, CompareQuoteCacheEntry> = {};
  for (const [marketId, entry] of compareQuoteCache.entries()) {
    if (nowMs - entry.fetchedAt > COMPARE_QUOTE_CACHE_TTL_MS) {
      compareQuoteCache.delete(marketId);
    } else {
      snapshot[marketId] = entry;
    }
  }
  return snapshot;
}

export type CompareMove1dTone = "gap" | "up" | "down" | "flat";

export interface CompareMove1dPill {
  roundedPct: number;
  isGap: boolean;
  tone: CompareMove1dTone;
  label: string;
  title: string;
}

export function buildCompareMove1dPill(
  change1dPct: number | null | undefined,
): CompareMove1dPill | null {
  if (change1dPct == null || !Number.isFinite(change1dPct)) return null;
  const rounded1 =
    (Math.sign(change1dPct) *
      Math.round((Math.abs(change1dPct) + Number.EPSILON) * 10)) /
    10;
  const normalized = Math.abs(rounded1) < 0.05 ? 0 : rounded1;
  const sign = normalized > 0 ? "+" : normalized < 0 ? "-" : "";
  const absFixed = Math.abs(normalized).toFixed(1);
  const isGap = Math.abs(normalized) >= COMPARE_GAP_THRESHOLD_PCT;
  const tone: CompareMove1dTone = isGap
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

function compareCardsNewestFirst(a: SignalCard, b: SignalCard): number {
  const tA = Date.parse(a.created_at);
  const tB = Date.parse(b.created_at);
  if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
    return tB - tA;
  }
  if (a.created_at !== b.created_at) {
    return a.created_at < b.created_at ? 1 : -1;
  }
  return b.id - a.id;
}

function extractLegFallbackChange1dPct(
  cards: readonly SignalCard[],
  ticker: string,
): number | null {
  const target = normalizeTicker(ticker);
  if (!target || cards.length === 0) return null;
  const matchingCards = cards
    .filter((card) => !card.ticker || normalizeTicker(card.ticker) === target)
    .sort(compareCardsNewestFirst);
  for (const rawCard of matchingCards) {
    const card = normalizeCardTelemetry(rawCard);
    const rows = card.price_snapshot;
    if (!Array.isArray(rows) || rows.length === 0) continue;
    const exactRow = rows.find((row) => {
      if (!row || typeof row !== "object") return false;
      const rawSym =
        typeof row.ticker === "string"
          ? row.ticker
          : typeof row.symbol === "string"
            ? row.symbol
            : "";
      return normalizeTicker(rawSym) === target;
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
        const firstTicker = normalizeTicker(rawSym);
        return !firstTicker || firstTicker === target ? first : null;
      })();
    if (candidateRow) {
      return parseFiniteNumber(candidateRow.change_1d_pct);
    }
  }
  return null;
}

export function formatCompareMinTicket(
  ticker: string,
  spot: number | null | undefined,
  currencyPrefix: "$" | "HK$",
): string | null {
  if (!isPositiveFinite(spot)) return null;
  if (currencyPrefix === "HK$") {
    const lotSize = getHkexBoardLotSize(ticker) ?? 100;
    const minLotCost = Math.round(spot * lotSize);
    return `Min 1 lot (${lotSize} sh): HK$${minLotCost.toLocaleString("en-US")}`;
  }
  return `1 share: $${spot.toFixed(2)}`;
}

function normalizeTicker(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

function tickerSubtitle(symbol: string): string {
  const normalized = normalizeTicker(symbol);
  if (TICKER_SUBTITLES[normalized]) return TICKER_SUBTITLES[normalized];
  return marketForTicker(normalized) === "hk" ? "HKEX Equity" : "US Equity";
}

function isNewerCard(candidate: SignalCard, current: SignalCard): boolean {
  if (candidate.created_at !== current.created_at) {
    return candidate.created_at > current.created_at;
  }
  return candidate.id > current.id;
}

function deduplicateLatestCards(cards: SignalCard[], targetTicker: string): SignalCard[] {
  const target = normalizeTicker(targetTicker);
  const perSlot = new Map<string, SignalCard>();

  for (const card of cards) {
    const cardTicker = normalizeTicker(card.ticker);
    if (target && cardTicker && cardTicker !== target) continue;
    const key = card.agent_id != null ? `agent:${card.agent_id}` : `card:${card.id}`;
    const existing = perSlot.get(key);
    if (!existing || isNewerCard(card, existing)) {
      perSlot.set(key, card);
    }
  }

  return Array.from(perSlot.values());
}

function compareLeadCards(a: SignalCard, b: SignalCard): number {
  const convA =
    a.conviction_stated !== false && typeof a.conviction === "number" && Number.isFinite(a.conviction)
      ? a.conviction
      : -1;
  const convB =
    b.conviction_stated !== false && typeof b.conviction === "number" && Number.isFinite(b.conviction)
      ? b.conviction
      : -1;
  if (convA !== convB) return convB - convA;

  const confA = normalizeConfidenceToPct(a.confidence) ?? -1;
  const confB = normalizeConfidenceToPct(b.confidence) ?? -1;
  if (confA !== confB) return confB - confA;

  const tA = Date.parse(a.created_at);
  const tB = Date.parse(b.created_at);
  if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) return tB - tA;
  return b.id - a.id;
}

function prioritizeCards(cards: SignalCard[], posture: ConsensusSignal): SignalCard[] {
  if (!cards.length) return [];
  const directional = posture === "BULLISH" || posture === "BEARISH" || posture === "NEUTRAL";
  if (!directional) return [...cards].sort(compareLeadCards);
  const matching = cards.filter((c) => c.signal === posture).sort(compareLeadCards);
  const others = cards.filter((c) => c.signal !== posture).sort(compareLeadCards);
  return [...matching, ...others];
}

function classifyCanonicalDesk(
  agentName: string | undefined,
  signalType: string | null | undefined,
): CanonicalDesk | null {
  const name = (agentName ?? "").toLowerCase();
  if (name.includes("supply")) return "Supply Chain";
  if (name.includes("momentum")) return "Momentum";
  if (name.includes("value")) return "Value";
  if (name.includes("risk")) return "Risk";

  const type = (signalType ?? "").toLowerCase();
  if (type.includes("supply")) return "Supply Chain";
  if (type.includes("momentum")) return "Momentum";
  if (type.includes("value")) return "Value";
  if (type.includes("risk")) return "Risk";
  return null;
}

type SnapshotRow = Record<string, unknown>;

type SignalCardWithTelemetryAliases = SignalCard & {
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
  raw: SignalCardWithTelemetryAliases["raw_pipeline_state"],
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
const PRICE_REGIME_TOLERANCE = 0.25;
const QUOTED_PRICE_RE =
  /(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|thousand|bn|mn)\b)|[KMBTkmbt])/gi;

function normalizeCardTelemetry(card: SignalCard): SignalCard {
  const extended = card as SignalCardWithTelemetryAliases;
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
  cards: readonly SignalCard[],
  leadCard: SignalCard | null,
): number | null {
  if (!leadCard) return null;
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
    return newestCard.id;
  }

  return leadCard.id;
}

function telemetryRichnessScore(card: SignalCard): number {
  const normalized = normalizeCardTelemetry(
    card,
  ) as SignalCardWithTelemetryAliases;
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

const COMPARE_METADATA_FIELD_PATTERN =
  "(?:ticker|symbol|company|stock|signal|verdict|action|posture|conviction|horizon|price|date|analyst|author|source|report|sector|role|objective|rating|confidence|market|exchange|currency)";

const COMPARE_LEADING_FIELD_PREFIX_RE = new RegExp(
  `^${COMPARE_METADATA_FIELD_PATTERN}\\s*[:=]\\s*[^—–|;·\\n]{1,40}?(?:\\s*[—–|;·]\\s*|\\s+-\\s+|:\\s+)`,
  "i",
);

const COMPARE_LEADING_SECTION_PREFIX_RE =
  /^(?:analysis|thesis|summary|overview|headline|one[- ]line|takeaway|conclusion|rationale)\s*(?:[:=–—]\s*|\s+-\s+)/i;

const COMPARE_EXTRA_METADATA_STUB_RE =
  /^(?:action|analysis)\s*(?:[:=–—]\s*|\s+-\s+|\s*-\s+)(?:(?:[^.!?\n]|\.(?=\S)){0,40}\.?)$/i;

const COMPARE_BARE_EXTRA_LABEL_RE =
  /^(?:action|analysis|overview|headline|one[- ]line|takeaway|conclusion|rationale)\s*[:=\-–—]?$/i;

function unwrapCompareMarkdown(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/|#)[^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s*(?<!\[)\[S?\d{1,2}\](?!\()/gi, "");
}

function sanitizeComparePreviewLine(line: string): string {
  let current = stripInlineMarkupAndSourceTags(unwrapCompareMarkdown(line))
    .replace(/^\s*(?:#{1,6}\s+|>\s+|[-*•–—]\s+)+/, "")
    .trim();

  for (let pass = 0; pass < 4 && current; pass += 1) {
    const afterField = current
      .replace(COMPARE_LEADING_FIELD_PREFIX_RE, "")
      .trim();
    if (afterField !== current) {
      current = afterField.replace(/^(?:\s*[—–|;·:]\s*|\s*-\s+)+/, "").trim();
      continue;
    }
    const afterSection = current
      .replace(COMPARE_LEADING_SECTION_PREFIX_RE, "")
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
    COMPARE_EXTRA_METADATA_STUB_RE.test(current) ||
    COMPARE_BARE_EXTRA_LABEL_RE.test(current)
  ) {
    return "";
  }
  return sanitizeThesisPreview(current);
}

/**
 * Sanitize catalyst, invalidation-risk, and thesis text for side-by-side compare
 * cards and exports via `sanitizeThesisPreview`, stripping raw metadata stubs
 * (`Ticker:** NVDA`, `**Verdict:** BUY`, `Action:** HOLD`, `Signal: BULLISH`)
 * and inline citation markers cleanly.
 */
export function sanitizeComparePreview(
  raw: string | null | undefined,
): string {
  if (!raw) return "";
  const cleanedLines = raw
    .split(/\r?\n/)
    .map((line) => sanitizeComparePreviewLine(line))
    .filter(Boolean);
  if (cleanedLines.length === 0) return "";
  return sanitizeThesisPreview(cleanedLines.join(" "));
}

function mergeHydratedCard(
  cards: SignalCard[],
  hydrated: SignalCard | null,
): SignalCard[] {
  if (!hydrated) return cards;
  const normalizedHydrated = normalizeCardTelemetry(hydrated);
  let replaced = false;
  const merged = cards.map((card) => {
    if (card.id === normalizedHydrated.id) {
      replaced = true;
      return {
        ...card,
        price_snapshot: card.price_snapshot?.length
          ? card.price_snapshot
          : normalizedHydrated.price_snapshot,
        technical_snapshot: card.technical_snapshot?.length
          ? card.technical_snapshot
          : normalizedHydrated.technical_snapshot,
        key_risk: sanitizeComparePreview(card.key_risk)
          ? card.key_risk
          : normalizedHydrated.key_risk,
        key_catalyst: sanitizeComparePreview(card.key_catalyst)
          ? card.key_catalyst
          : normalizedHydrated.key_catalyst,
        horizons: card.horizons ?? normalizedHydrated.horizons,
      };
    }
    return card;
  });
  return replaced ? merged : cards;
}

function extractLegPriceLevels(
  prioritizedCards: SignalCard[],
  normalizedTicker: string,
): {
  spot: number | null;
  sma20: number | null;
  sma50: number | null;
  support: number | null;
  resistance: number | null;
  spotRr: number | null;
  currencyPrefix: "$" | "HK$";
  anchorCard: SignalCard | null;
} {
  const defaultPrefix: "$" | "HK$" = normalizedTicker.endsWith(".HK")
    ? "HK$"
    : "$";
  if (!prioritizedCards.length) {
    return {
      spot: null,
      sma20: null,
      sma50: null,
      support: null,
      resistance: null,
      spotRr: null,
      currencyPrefix: defaultPrefix,
      anchorCard: null,
    };
  }

  // Prioritize cards with embedded price/technical snapshots first; identify the
  // freshest snapshot run (>10m threshold) so older cards never overwrite a fresh
  // live snapshot regardless of conviction or richness (parity with InstantThesisPulseModal).
  interface LegTelemetryEntry {
    card: SignalCard;
    score: number;
    createdAtMs: number;
    index: number;
    levels: ExtractedPriceLevels;
  }

  const snapshotEntries: LegTelemetryEntry[] = [];
  const otherEntries: LegTelemetryEntry[] = [];

  for (let index = 0; index < prioritizedCards.length; index += 1) {
    const card = normalizeCardTelemetry(prioritizedCards[index]);
    const score = telemetryRichnessScore(card);
    const createdAtMs = Date.parse(card.created_at);
    const levels = extractPriceLevels(card);
    const entry: LegTelemetryEntry = {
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
    const isInFreshestRun = (entry: LegTelemetryEntry): boolean => {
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

  const entries = [...snapshotEntries, ...otherEntries];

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

  const snapshotAnchor =
    entries.find(
      (entry) => entry.score > 0 && isPositiveFinite(entry.levels.spotPrice),
    ) ?? null;

  let anchorCard: SignalCard | null = snapshotAnchor?.card ?? null;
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
        !isCompatibleCardTime(anchorMs, entry.createdAtMs)
      ) {
        continue;
      }
    }

    if (levels.currency === "HKD") merged.currency = "HKD";
    if (merged.spotPrice == null && isPositiveFinite(levels.spotPrice)) {
      merged.spotPrice = levels.spotPrice;
      anchorCard = entry.card;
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
  }

  const currencyPrefix: "$" | "HK$" =
    merged.currency === "HKD" || normalizedTicker.endsWith(".HK")
      ? "HK$"
      : "$";
  const spot = isPositiveFinite(merged.spotPrice) ? merged.spotPrice : null;
  const sma20 = isPositiveFinite(merged.sma20) ? merged.sma20 : null;
  const sma50 = isPositiveFinite(merged.sma50) ? merged.sma50 : null;
  if (spot == null) {
    return {
      spot: null,
      sma20,
      sma50,
      support: isPositiveFinite(merged.supportPrice)
        ? merged.supportPrice
        : null,
      resistance: isPositiveFinite(merged.resistancePrice)
        ? merged.resistancePrice
        : null,
      spotRr: null,
      currencyPrefix,
      anchorCard: null,
    };
  }

  const support =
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
    (isPositiveFinite(merged.supportPrice) ? merged.supportPrice : null);

  const resistance =
    (isPositiveFinite(merged.resistancePrice) && merged.resistancePrice > spot
      ? merged.resistancePrice
      : null) ??
    (isPositiveFinite(merged.resistancePrice) ? merged.resistancePrice : null);

  let spotRr: number | null = null;
  if (
    support != null &&
    resistance != null &&
    spot > support &&
    resistance > spot
  ) {
    const risk = spot - support;
    const reward = resistance - spot;
    const ratio = risk > 0 ? reward / risk : NaN;
    if (Number.isFinite(ratio) && ratio > 0) {
      spotRr = ratio;
    }
  }

  return {
    spot,
    sma20,
    sma50,
    support,
    resistance,
    spotRr,
    currencyPrefix,
    anchorCard,
  };
}

function resolveCurrencyPrefix(leg: ColumnMetrics): "$" | "HK$" {
  if (leg.currencyPrefix === "HK$" || leg.currencyPrefix === "$") {
    return leg.currencyPrefix;
  }
  return normalizeTicker(leg.ticker).endsWith(".HK") ? "HK$" : "$";
}

function formatComparePrice(
  value: number | null | undefined,
  prefix: "$" | "HK$",
): string {
  if (!isPositiveFinite(value)) return "—";
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function resolveLegSpotRr(leg: ColumnMetrics): number | null {
  if (isPositiveFinite(leg.spotRr)) return leg.spotRr;
  if (
    leg.spotRr === undefined &&
    isPositiveFinite(leg.spot) &&
    isPositiveFinite(leg.support) &&
    isPositiveFinite(leg.resistance) &&
    leg.spot > leg.support &&
    leg.resistance > leg.spot
  ) {
    const ratio = (leg.resistance - leg.spot) / (leg.spot - leg.support);
    return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
  }
  return null;
}

function extractQuotedPrices(text: string): number[] {
  const cleaned = stripCitationTags(text);
  if (!cleaned) return [];
  const prices: number[] = [];
  for (const match of cleaned.matchAll(QUOTED_PRICE_RE)) {
    const raw = match[1]?.replaceAll(",", "");
    if (!raw) continue;
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0) {
      prices.push(value);
    }
  }
  return prices;
}

function isTextPriceRegimeCoherent(
  text: string | null | undefined,
  spot: number | null,
): boolean {
  if (!text || !isPositiveFinite(spot)) return true;
  const quoted = extractQuotedPrices(text);
  if (quoted.length === 0) return true;
  return quoted.every(
    (price) => Math.abs(price - spot) / spot <= PRICE_REGIME_TOLERANCE,
  );
}

function buildAnchorRunCards(
  prioritized: SignalCard[],
  anchorCard: SignalCard | null,
  spot: number | null,
): SignalCard[] {
  if (!anchorCard) return [];
  const anchorMs = Date.parse(anchorCard.created_at);
  const siblings: SignalCard[] = [];

  for (const card of prioritized) {
    if (card.id === anchorCard.id) continue;
    const cardMs = Date.parse(card.created_at);
    const sameRunTime =
      Number.isFinite(anchorMs) && Number.isFinite(cardMs)
        ? Math.abs(anchorMs - cardMs) <= NEWER_RUN_THRESHOLD_MS
        : card.created_at === anchorCard.created_at;
    if (!sameRunTime) continue;

    if (isPositiveFinite(spot)) {
      const levels = extractPriceLevels(normalizeCardTelemetry(card));
      if (
        isPositiveFinite(levels.spotPrice) &&
        !isCompatibleSpot(spot, levels.spotPrice)
      ) {
        continue;
      }
    }
    siblings.push(card);
  }

  return [anchorCard, ...siblings];
}

function pickCoherentTextFromCards(
  cards: SignalCard[],
  pickers: Array<(card: SignalCard) => string | null | undefined>,
  spot: number | null,
  requireMeaningful: boolean,
): string | null {
  for (const card of cards) {
    for (const pick of pickers) {
      const raw = pick(card);
      const cleaned = sanitizeComparePreview(raw);
      if (!cleaned) continue;
      if (requireMeaningful && !isMeaningfulText(cleaned)) continue;
      if (isTextPriceRegimeCoherent(cleaned, spot)) {
        return cleaned;
      }
    }
  }
  return null;
}

function pickCoherentInvalidationRisk(
  prioritized: SignalCard[],
  anchorCard: SignalCard | null,
  spot: number | null,
): string | null {
  const riskPickers: Array<(card: SignalCard) => string | null | undefined> = [
    (card) => card.key_risk,
    (card) => card.horizons?.short?.invalidated_if,
  ];

  const anchorRun = buildAnchorRunCards(prioritized, anchorCard, spot);
  const anchorRunIds = new Set(anchorRun.map((card) => card.id));
  const otherCards = prioritized.filter((card) => !anchorRunIds.has(card.id));

  if (anchorCard) {
    const fromAnchor = pickCoherentTextFromCards(
      [anchorCard],
      riskPickers,
      spot,
      true,
    );
    if (fromAnchor) return fromAnchor;
  }

  const anchorSiblings = anchorRun.slice(1);
  if (anchorSiblings.length > 0) {
    const fromSiblings = pickCoherentTextFromCards(
      anchorSiblings,
      riskPickers,
      spot,
      true,
    );
    if (fromSiblings) return fromSiblings;
  }

  const fromCoherentOthers = pickCoherentTextFromCards(
    otherCards,
    riskPickers,
    spot,
    true,
  );
  if (fromCoherentOthers) return fromCoherentOthers;

  const fromCoherentFallback =
    pickCoherentTextFromCards(anchorRun, riskPickers, spot, false) ??
    pickCoherentTextFromCards(otherCards, riskPickers, spot, false);
  if (fromCoherentFallback) return fromCoherentFallback;

  return (
    pickFirstText(prioritized, (card) => card.key_risk) ??
    pickFirstText(prioritized, (card) => card.horizons?.short?.invalidated_if)
  );
}

function pickCoherentCatalyst(
  prioritized: SignalCard[],
  anchorCard: SignalCard | null,
  spot: number | null,
): string | null {
  const catalystPicker: Array<(card: SignalCard) => string | null | undefined> =
    [(card) => card.key_catalyst];

  const anchorRun = buildAnchorRunCards(prioritized, anchorCard, spot);
  if (anchorRun.length > 0) {
    const anchorRunIds = new Set(anchorRun.map((card) => card.id));
    const anchorRunPrioritized = prioritized.filter((card) =>
      anchorRunIds.has(card.id),
    );
    const otherCards = prioritized.filter((card) => !anchorRunIds.has(card.id));

    const fromAnchorRun = pickCoherentTextFromCards(
      anchorRunPrioritized,
      catalystPicker,
      spot,
      true,
    );
    if (fromAnchorRun) return fromAnchorRun;

    const fromCoherentOthers = pickCoherentTextFromCards(
      otherCards,
      catalystPicker,
      spot,
      true,
    );
    if (fromCoherentOthers) return fromCoherentOthers;
  } else {
    const fromCoherent = pickCoherentTextFromCards(
      prioritized,
      catalystPicker,
      spot,
      true,
    );
    if (fromCoherent) return fromCoherent;
  }

  return pickFirstText(prioritized, (card) => card.key_catalyst);
}

function legNeedsHydration(
  metrics: ColumnMetrics,
  hydrationCardId: number | null,
): boolean {
  if (hydrationCardId == null) return false;
  if (
    !isPositiveFinite(metrics.spot) ||
    !isPositiveFinite(metrics.support) ||
    !isPositiveFinite(metrics.resistance)
  ) {
    return true;
  }
  const hydrationCard = metrics.cards.find(
    (card) => card.id === hydrationCardId,
  );
  if (!hydrationCard || telemetryRichnessScore(hydrationCard) > 0) {
    return false;
  }
  const anchorCard =
    metrics.anchorCardId != null
      ? metrics.cards.find((card) => card.id === metrics.anchorCardId) ?? null
      : null;
  if (!anchorCard) return true;
  const hydrationMs = Date.parse(hydrationCard.created_at);
  const anchorMs = Date.parse(anchorCard.created_at);
  return (
    Number.isFinite(hydrationMs) &&
    Number.isFinite(anchorMs) &&
    hydrationMs - anchorMs > NEWER_RUN_THRESHOLD_MS
  );
}

function pickFirstText(
  cards: SignalCard[],
  pick: (card: SignalCard) => string | null | undefined,
): string | null {
  for (const card of cards) {
    const cleaned = sanitizeComparePreview(pick(card));
    if (cleaned && isMeaningfulText(cleaned)) return cleaned;
  }
  for (const card of cards) {
    const cleaned = sanitizeComparePreview(pick(card));
    if (cleaned) return cleaned;
  }
  return null;
}

function buildColumnMetrics(
  ticker: string,
  rawCards: SignalCard[],
  agents: AgentSummary[],
): ColumnMetrics {
  const normalized = normalizeTicker(ticker);
  const sortedAgents = sortAgents(agents);
  const agentById = new Map<number, AgentSummary>(
    sortedAgents.map((agent) => [agent.id, agent]),
  );

  const cards = deduplicateLatestCards(rawCards, normalized);
  const totalAnalysts = sortedAgents.length || Math.max(cards.length, 4);
  const trust = buildTickerTrustSummary(cards, totalAnalysts);
  const prioritized = prioritizeCards(cards, trust.posture);
  const leadCard = prioritized[0] ?? null;

  const statedConvictions = cards
    .filter(
      (card) =>
        card.conviction_stated !== false &&
        typeof card.conviction === "number" &&
        Number.isFinite(card.conviction),
    )
    .map((card) => card.conviction as number);
  const avgConviction = statedConvictions.length
    ? Number(
        (
          statedConvictions.reduce((sum, val) => sum + val, 0) /
          statedConvictions.length
        ).toFixed(1),
      )
    : null;

  const confidenceValues = cards
    .map((card) => normalizeConfidenceToPct(card.confidence))
    .filter((pct): pct is number => pct != null);
  const avgEvidenceScore = confidenceValues.length
    ? Math.round(
        confidenceValues.reduce((sum, val) => sum + val, 0) /
          confidenceValues.length,
      )
    : cards.length > 0
      ? trust.evidenceScore
      : null;

  let bullishCount = 0;
  let bearishCount = 0;
  let neutralCount = 0;
  const byCanonicalDesk = new Map<CanonicalDesk, SignalCard>();
  const customDeskSlots: SpecialistVoteSlot[] = [];

  for (const card of cards) {
    if (card.signal === "BULLISH") bullishCount += 1;
    else if (card.signal === "BEARISH") bearishCount += 1;
    else neutralCount += 1;

    const agent = card.agent_id != null ? agentById.get(card.agent_id) : undefined;
    const desk = classifyCanonicalDesk(agent?.name, card.signal_type);
    if (desk) {
      const existing = byCanonicalDesk.get(desk);
      if (!existing || isNewerCard(card, existing)) {
        byCanonicalDesk.set(desk, card);
      }
    } else if (agent) {
      customDeskSlots.push({
        key: `agent:${agent.id}`,
        label: agent.name.replace(/\s+analyst$/i, "").trim() || agent.name,
        signal: card.signal,
        conviction:
          card.conviction_stated !== false &&
          typeof card.conviction === "number" &&
          Number.isFinite(card.conviction)
            ? Math.round(card.conviction)
            : null,
      });
    }
  }

  const specialistVotes: SpecialistVoteSlot[] = [
    ...CANONICAL_DESKS.map((desk) => {
      const card = byCanonicalDesk.get(desk);
      return {
        key: desk,
        label: desk,
        signal: card?.signal ?? null,
        conviction:
          card &&
          card.conviction_stated !== false &&
          typeof card.conviction === "number" &&
          Number.isFinite(card.conviction)
            ? Math.round(card.conviction)
            : null,
      };
    }),
    ...customDeskSlots,
  ];

  const leadHorizons =
    (hasHorizonCall(leadCard?.horizons) ? leadCard?.horizons : null) ??
    prioritized.find((card) => hasHorizonCall(card.horizons))?.horizons ??
    null;

  const priceLevels = extractLegPriceLevels(prioritized, normalized);

  return {
    ticker: normalized,
    subtitle: tickerSubtitle(normalized),
    cards,
    leadCard,
    posture: trust.posture,
    avgConviction,
    avgEvidenceScore,
    bullishCount,
    bearishCount,
    neutralCount,
    specialistVotes,
    leadHorizons,
    topCatalyst: pickCoherentCatalyst(
      prioritized,
      priceLevels.anchorCard,
      priceLevels.spot,
    ),
    invalidationRisk: pickCoherentInvalidationRisk(
      prioritized,
      priceLevels.anchorCard,
      priceLevels.spot,
    ),
    spot: priceLevels.spot,
    sma20: priceLevels.sma20,
    sma50: priceLevels.sma50,
    support: priceLevels.support,
    resistance: priceLevels.resistance,
    spotRr: priceLevels.spotRr,
    currencyPrefix: priceLevels.currencyPrefix,
    anchorCardId: priceLevels.anchorCard?.id ?? null,
  };
}

function formatEdgeList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} & ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, & ${items[items.length - 1]}`;
}

function buildRelativeEdge(
  primary: ColumnMetrics,
  peer: ColumnMetrics,
): {
  tone: "gold" | "green" | "amber" | "gray";
  badge: string;
  summary: string;
} {
  const primaryEdges: string[] = [];
  const peerEdges: string[] = [];

  if (primary.bullishCount > peer.bullishCount) {
    primaryEdges.push(
      `bullish breadth (${primary.bullishCount} vs ${peer.bullishCount} desks)`,
    );
  } else if (peer.bullishCount > primary.bullishCount) {
    peerEdges.push(
      `bullish breadth (${peer.bullishCount} vs ${primary.bullishCount} desks)`,
    );
  }

  if (primary.avgConviction != null && peer.avgConviction != null) {
    if (primary.avgConviction - peer.avgConviction >= 0.05) {
      primaryEdges.push(
        `conviction (${primary.avgConviction.toFixed(1)}/5 vs ${peer.avgConviction.toFixed(1)}/5)`,
      );
    } else if (peer.avgConviction - primary.avgConviction >= 0.05) {
      peerEdges.push(
        `conviction (${peer.avgConviction.toFixed(1)}/5 vs ${primary.avgConviction.toFixed(1)}/5)`,
      );
    }
  }

  if (primary.avgEvidenceScore != null && peer.avgEvidenceScore != null) {
    if (primary.avgEvidenceScore > peer.avgEvidenceScore) {
      primaryEdges.push(
        `evidence (${primary.avgEvidenceScore}% vs ${peer.avgEvidenceScore}%)`,
      );
    } else if (peer.avgEvidenceScore > primary.avgEvidenceScore) {
      peerEdges.push(
        `evidence (${peer.avgEvidenceScore}% vs ${primary.avgEvidenceScore}%)`,
      );
    }
  }

  if (primaryEdges.length > 0 && peerEdges.length === 0) {
    return {
      tone: "green",
      badge: `${primary.ticker} leads`,
      summary: `${primary.ticker} leads ${peer.ticker} on ${formatEdgeList(primaryEdges)}.`,
    };
  }
  if (peerEdges.length > 0 && primaryEdges.length === 0) {
    return {
      tone: "gold",
      badge: `${peer.ticker} leads`,
      summary: `${peer.ticker} leads ${primary.ticker} on ${formatEdgeList(peerEdges)}.`,
    };
  }
  if (primaryEdges.length > 0 && peerEdges.length > 0) {
    return {
      tone: "amber",
      badge: "Split edge",
      summary: `${primary.ticker} leads ${formatEdgeList(primaryEdges)}; ${peer.ticker} leads ${formatEdgeList(peerEdges)}.`,
    };
  }

  const tiedMetrics: string[] = [
    `${primary.bullishCount} bullish ${primary.bullishCount === 1 ? "desk" : "desks"}`,
  ];
  if (primary.avgConviction != null) {
    tiedMetrics.push(`${primary.avgConviction.toFixed(1)}/5 conviction`);
  }
  if (primary.avgEvidenceScore != null) {
    tiedMetrics.push(`${primary.avgEvidenceScore}% evidence`);
  }
  return {
    tone: "gray",
    badge: "Even match",
    summary: `${primary.ticker} and ${peer.ticker} are evenly matched (${tiedMetrics.join(", ")}).`,
  };
}

type EdgePillar = "alignment" | "conviction" | "evidence";

function formatLegLabel(leg: ColumnMetrics): string {
  const sub = leg.subtitle.trim();
  if (
    sub &&
    sub !== "US Equity" &&
    sub !== "HKEX Equity" &&
    sub.toUpperCase() !== leg.ticker.toUpperCase()
  ) {
    return `${leg.ticker} (${sub})`;
  }
  return leg.ticker;
}

function compareDeskAlignment(a: ColumnMetrics, b: ColumnMetrics): number {
  const aBullConsensus = a.posture === "BULLISH" ? 1 : 0;
  const bBullConsensus = b.posture === "BULLISH" ? 1 : 0;
  if (aBullConsensus !== bBullConsensus) return aBullConsensus - bBullConsensus;

  if (a.bullishCount !== b.bullishCount) return a.bullishCount - b.bullishCount;

  const aNet = a.bullishCount - a.bearishCount;
  const bNet = b.bullishCount - b.bearishCount;
  if (aNet !== bNet) return aNet - bNet;

  return 0;
}

function formatSummaryList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} & ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} & ${items[items.length - 1]}`;
}

function formatWinnerReasonList(
  winner: ColumnMetrics,
  loser: ColumnMetrics,
  pillars: EdgePillar[],
): string {
  if (pillars.length === 1) {
    const only = pillars[0];
    if (only === "alignment") {
      if (winner.bullishCount !== loser.bullishCount) {
        return `higher desk alignment (${winner.bullishCount} vs ${loser.bullishCount} bullish desks)`;
      }
      return `cleaner desk alignment (${winner.bullishCount}B · ${winner.bearishCount}S vs ${loser.bullishCount}B · ${loser.bearishCount}S)`;
    }
    if (only === "conviction" && winner.avgConviction != null) {
      return loser.avgConviction != null
        ? `higher conviction (${winner.avgConviction.toFixed(1)}/5 vs ${loser.avgConviction.toFixed(1)}/5)`
        : `higher conviction (${winner.avgConviction.toFixed(1)}/5)`;
    }
    if (only === "evidence" && winner.avgEvidenceScore != null) {
      return loser.avgEvidenceScore != null
        ? `${winner.avgEvidenceScore}% evidence backing (vs ${loser.avgEvidenceScore}%)`
        : `${winner.avgEvidenceScore}% evidence backing`;
    }
  }

  const phrases: string[] = [];
  if (pillars.includes("alignment")) {
    phrases.push("higher desk alignment");
  }
  if (pillars.includes("conviction") && winner.avgConviction != null) {
    phrases.push(`${winner.avgConviction.toFixed(1)}/5 conviction`);
  }
  if (pillars.includes("evidence") && winner.avgEvidenceScore != null) {
    phrases.push(`${winner.avgEvidenceScore}% evidence backing`);
  }
  return formatSummaryList(phrases);
}

function formatSplitReasonList(leg: ColumnMetrics, pillars: EdgePillar[]): string {
  const phrases: string[] = [];
  if (pillars.includes("alignment")) {
    phrases.push("desk alignment");
  }
  if (pillars.includes("conviction") && leg.avgConviction != null) {
    phrases.push(`conviction (${leg.avgConviction.toFixed(1)}/5)`);
  }
  if (pillars.includes("evidence") && leg.avgEvidenceScore != null) {
    phrases.push(`evidence backing (${leg.avgEvidenceScore}%)`);
  }
  return formatSummaryList(phrases);
}

/**
 * Compute a deterministic executive decision summary comparing Primary vs Peer.
 * Returns null only when neither leg has active specialist cards.
 */
export function summarizeHeadToHeadEdge(
  primary: ColumnMetrics,
  peer: ColumnMetrics,
): HeadToHeadEdgeSummary | null {
  const primaryHasCards = primary.cards.length > 0;
  const peerHasCards = peer.cards.length > 0;

  if (!primaryHasCards && !peerHasCards) {
    return null;
  }

  if (primaryHasCards && !peerHasCards) {
    return {
      winnerTicker: null,
      edgeTag: "Awaiting Peer",
      headline: `Only ${formatLegLabel(primary)} has live desk coverage — run the board on ${peer.ticker} to compare head-to-head`,
    };
  }

  if (!primaryHasCards && peerHasCards) {
    return {
      winnerTicker: null,
      edgeTag: "Awaiting Primary",
      headline: `Only ${formatLegLabel(peer)} has live desk coverage — run the board on ${primary.ticker} to compare head-to-head`,
    };
  }

  const primaryWins: EdgePillar[] = [];
  const peerWins: EdgePillar[] = [];

  const alignmentDelta = compareDeskAlignment(primary, peer);
  if (alignmentDelta > 0) {
    primaryWins.push("alignment");
  } else if (alignmentDelta < 0) {
    peerWins.push("alignment");
  }

  if (primary.avgConviction != null && peer.avgConviction != null) {
    if (primary.avgConviction - peer.avgConviction >= 0.05) {
      primaryWins.push("conviction");
    } else if (peer.avgConviction - primary.avgConviction >= 0.05) {
      peerWins.push("conviction");
    }
  }

  if (primary.avgEvidenceScore != null && peer.avgEvidenceScore != null) {
    if (primary.avgEvidenceScore > peer.avgEvidenceScore) {
      primaryWins.push("evidence");
    } else if (peer.avgEvidenceScore > primary.avgEvidenceScore) {
      peerWins.push("evidence");
    }
  }

  if (primaryWins.length > 0 && peerWins.length === 0) {
    return {
      winnerTicker: primary.ticker,
      edgeTag: `Edge · ${primary.ticker}`,
      headline: `Stronger setup: ${formatLegLabel(primary)} — ${formatWinnerReasonList(primary, peer, primaryWins)}`,
    };
  }

  if (peerWins.length > 0 && primaryWins.length === 0) {
    return {
      winnerTicker: peer.ticker,
      edgeTag: `Edge · ${peer.ticker}`,
      headline: `Stronger setup: ${formatLegLabel(peer)} — ${formatWinnerReasonList(peer, primary, peerWins)}`,
    };
  }

  if (primaryWins.length > 0 && peerWins.length > 0) {
    return {
      winnerTicker: null,
      edgeTag: "Split Decision",
      headline: `Split decision — ${primary.ticker} leads on ${formatSplitReasonList(primary, primaryWins)}, ${peer.ticker} leads on ${formatSplitReasonList(peer, peerWins)}`,
    };
  }

  return {
    winnerTicker: null,
    edgeTag: "Evenly Matched",
    headline:
      "Evenly matched — compare invalidation stops and position sizing on each Decision Desk",
  };
}

/**
 * Build a clean single-line private notebook summary for a head-to-head edge
 * comparison, strictly capped at `TICKER_NOTE_MAX_LENGTH` (200 chars) with `…` truncation.
 */
export function buildCompareEdgeNoteSummary(
  primaryTicker: string,
  peerTicker: string,
  edgeSummary: {
    winnerTicker: string | null;
    edgeTag: string;
    headline: string;
  },
): string {
  const primary = normalizeTicker(primaryTicker);
  const peer = normalizeTicker(peerTicker);
  const pairLabel =
    primary && peer
      ? `${primary} vs ${peer}`
      : primary || peer || "Head-to-Head";
  const cleanTag = edgeSummary.edgeTag.replace(/\s+/g, " ").trim();
  const prefixParts = ["Compare", pairLabel];
  if (cleanTag) {
    prefixParts.push(cleanTag);
  }
  const prefix = `[${prefixParts.join(" · ")}]`;
  const cleanHeadline = stripCitationTags(edgeSummary.headline)
    .replace(/\s+/g, " ")
    .trim();
  const full = cleanHeadline ? `${prefix} ${cleanHeadline}` : prefix;
  if (full.length <= TICKER_NOTE_MAX_LENGTH) {
    return full;
  }
  const budget = Math.max(1, TICKER_NOTE_MAX_LENGTH - 1);
  return `${full.slice(0, budget).trimEnd()}…`;
}

export interface CompareAskChatPromptInput {
  primaryTicker: string;
  peerTicker: string;
  primaryPosture?: ConsensusSignal | string | null;
  peerPosture?: ConsensusSignal | string | null;
  primaryConviction?: number | null;
  peerConviction?: number | null;
  primaryEvidence?: number | null;
  peerEvidence?: number | null;
  winnerTicker?: string | null;
  edgeTag?: string | null;
  divergentDesks?: readonly string[] | null;
}

const COMPARE_PROMPT_CURRENCY_RE =
  /(?:(?:HK|US)\s*\$\s*[\d,.]+(?:\s*[KMBTkmbt])?|\$\s*[\d,.]+(?:\s*[KMBTkmbt])?|\b(?:USD|HKD|CNY|RMB|EUR|GBP)\s*[\d,.]+(?:\s*[KMBTkmbt])?|\b\d[\d,.]*(?:\s*[KMBTkmbt])?\s*(?:USD|HKD|CNY|RMB|EUR|GBP)\b)/gi;
const COMPARE_PROMPT_SHARES_RE =
  /\b\d[\d,.]*\s*(?:shares?|sh\.?)(?=\b|$)/gi;

function sanitizeComparePromptText(raw: string | null | undefined): string {
  const withoutCitations = stripCitationTags(raw);
  if (!withoutCitations) return "";
  return withoutCitations
    .replace(COMPARE_PROMPT_CURRENCY_RE, "")
    .replace(COMPARE_PROMPT_SHARES_RE, "")
    .replace(/\$/g, "")
    .replace(/\(\s*[/·•,\-:;]*\s*\)/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s·•\-:;,/]+|[\s·•\-:;,/]+$/g, "")
    .trim();
}

function sanitizeComparePromptTicker(raw: string | null | undefined): string {
  const cleaned = (raw ?? "")
    .replace(COMPARE_PROMPT_CURRENCY_RE, "")
    .replace(COMPARE_PROMPT_SHARES_RE, "")
    .replace(/\$/g, "");
  return normalizeTicker(cleaned);
}

function formatComparePromptPosture(
  posture: ConsensusSignal | string | null | undefined,
): string {
  const cleaned = sanitizeComparePromptText(posture).toUpperCase();
  if (!cleaned || cleaned === "NONE") return "UNRATED";
  return cleaned;
}

function formatComparePromptConviction(
  value: number | null | undefined,
): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const clamped = Math.max(0, Math.min(5, value));
  return `${clamped.toFixed(1)}/5`;
}

function formatComparePromptEvidence(
  value: number | null | undefined,
): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const pct =
    value > 0 && value < 1
      ? Math.round(value * 100)
      : Math.round(Math.max(0, Math.min(100, value)));
  return `${pct}%`;
}

function formatComparePromptLeg(
  ticker: string,
  posture: ConsensusSignal | string | null | undefined,
  conviction: number | null | undefined,
  evidence: number | null | undefined,
): string {
  const parts: string[] = [formatComparePromptPosture(posture)];
  const convText = formatComparePromptConviction(conviction);
  if (convText) parts.push(`${convText} conviction`);
  const evText = formatComparePromptEvidence(evidence);
  if (evText) parts.push(`${evText} evidence`);
  return `${ticker} (${parts.join(", ")})`;
}

/**
 * Pure helper building a concise, strictly privacy-safe interrogation prompt for
 * FloatingEvidenceChat to settle a head-to-head comparison between Primary and Peer.
 * Defensively strips any accidental currency balances or share counts and never mutates inputs.
 */
export function buildCompareAskChatPrompt(
  input: CompareAskChatPromptInput,
): string {
  const primary = sanitizeComparePromptTicker(input.primaryTicker) || "Primary";
  const peer = sanitizeComparePromptTicker(input.peerTicker) || "Peer";
  const primaryLeg = formatComparePromptLeg(
    primary,
    input.primaryPosture,
    input.primaryConviction,
    input.primaryEvidence,
  );
  const peerLeg = formatComparePromptLeg(
    peer,
    input.peerPosture,
    input.peerConviction,
    input.peerEvidence,
  );

  const cleanWinner = sanitizeComparePromptTicker(input.winnerTicker);
  const cleanEdgeTag = sanitizeComparePromptText(input.edgeTag);
  let edgeSentence: string;
  if (cleanWinner && cleanEdgeTag) {
    edgeSentence = cleanEdgeTag.toUpperCase().includes(cleanWinner)
      ? `Deterministic edge: ${cleanEdgeTag}.`
      : `Deterministic edge: ${cleanWinner} (${cleanEdgeTag}).`;
  } else if (cleanWinner) {
    edgeSentence = `Deterministic edge: ${cleanWinner}.`;
  } else if (cleanEdgeTag) {
    edgeSentence = `Deterministic edge: ${cleanEdgeTag} (tie).`;
  } else {
    edgeSentence = "Deterministic edge: Evenly matched (tie).";
  }

  const cleanDesks: string[] = [];
  const seenDesks = new Set<string>();
  if (Array.isArray(input.divergentDesks)) {
    for (const rawDesk of input.divergentDesks) {
      if (typeof rawDesk !== "string") continue;
      const cleaned = sanitizeComparePromptText(rawDesk);
      if (!cleaned) continue;
      const dedupeKey = cleaned.toLowerCase();
      if (seenDesks.has(dedupeKey)) continue;
      seenDesks.add(dedupeKey);
      cleanDesks.push(cleaned);
    }
  }

  const divergenceSentence =
    cleanDesks.length > 0
      ? `Divergent specialist desks: ${cleanDesks.join(", ")}.`
      : "All specialist desks aligned.";

  const question =
    cleanDesks.length > 0
      ? `Settle the head-to-head decision between ${primary} and ${peer}: explain what resolves the ${cleanDesks.join(", ")} divergence and cite the deciding catalyst and invalidation risk.`
      : `Settle the head-to-head decision between ${primary} and ${peer}: identify which setup offers the stronger risk-adjusted edge and cite the deciding catalyst and invalidation risk.`;

  return [
    `Compare ${primaryLeg} vs ${peerLeg}.`,
    edgeSentence,
    divergenceSentence,
    question,
  ]
    .join(" ")
    .replace(/\$/g, "");
}

function cleanBriefTableCell(
  value: string | null | undefined,
  fallback = "—",
): string {
  const stripped = stripCitationTags(value);
  if (!stripped) return fallback;
  const collapsed = stripped.replace(/\s+/g, " ").trim();
  if (!collapsed) return fallback;
  return collapsed.replaceAll("|", "\\|");
}

function cleanBriefThesisTableCell(
  value: string | null | undefined,
  fallback = "—",
): string {
  const sanitized = sanitizeComparePreview(value);
  if (!sanitized) return fallback;
  const collapsed = sanitized.replace(/\s+/g, " ").trim();
  if (!collapsed) return fallback;
  return collapsed.replaceAll("|", "\\|");
}

function formatBriefPosture(leg: ColumnMetrics): string {
  if (leg.cards.length === 0 || leg.posture === "NONE") return "No coverage";
  if (leg.posture === "MIXED") return "Mixed";
  return leg.posture;
}

function formatBriefDeskSplit(leg: ColumnMetrics): string {
  if (leg.cards.length === 0) return "—";
  return `${leg.bullishCount}B · ${leg.neutralCount}N · ${leg.bearishCount}S`;
}

function formatBriefPriceLevelsCell(leg: ColumnMetrics): string {
  if (!isPositiveFinite(leg.spot)) return "—";
  const prefix = resolveCurrencyPrefix(leg);
  const parts: string[] = [`Spot ${formatComparePrice(leg.spot, prefix)}`];
  if (isPositiveFinite(leg.support)) {
    parts.push(`Support ${formatComparePrice(leg.support, prefix)}`);
  }
  if (isPositiveFinite(leg.resistance)) {
    parts.push(`Resistance ${formatComparePrice(leg.resistance, prefix)}`);
  }
  const spotRr = resolveLegSpotRr(leg);
  if (spotRr != null) {
    parts.push(`R:R ${spotRr.toFixed(2)}:1`);
  }
  return parts.join(" · ");
}

export interface CompareBriefOptions {
  primaryCatalyst?: CompareCatalystPill | string | null;
  peerCatalyst?: CompareCatalystPill | string | null;
}

/**
 * Build a crisp, zero-prose Markdown side-by-side comparison brief for clipboard sharing.
 */
export function buildCompareBriefMarkdown(
  primary: ColumnMetrics,
  peer: ColumnMetrics,
  edgeSummary?: HeadToHeadEdgeSummary | null,
  options?: CompareBriefOptions,
): string {
  const resolvedEdge =
    edgeSummary === undefined
      ? summarizeHeadToHeadEdge(primary, peer)
      : edgeSummary;
  const primaryCol = cleanBriefTableCell(primary.ticker, "PRIMARY");
  const peerCol = cleanBriefTableCell(peer.ticker, "PEER");

  const lines: string[] = [
    `# MarketPulse Head-to-Head: ${primaryCol} vs ${peerCol}`,
  ];

  if (resolvedEdge) {
    lines.push("");
    lines.push(`**${resolvedEdge.edgeTag}:** ${resolvedEdge.headline}`);
  }

  lines.push("");
  lines.push(`| Metric | ${primaryCol} | ${peerCol} |`);
  lines.push("| --- | --- | --- |");
  lines.push(
    `| Posture | ${formatBriefPosture(primary)} | ${formatBriefPosture(peer)} |`,
  );
  lines.push(
    `| Mean Conviction | ${primary.avgConviction != null ? `${primary.avgConviction.toFixed(1)}/5` : "—"} | ${peer.avgConviction != null ? `${peer.avgConviction.toFixed(1)}/5` : "—"} |`,
  );
  lines.push(
    `| Evidence Backing | ${primary.avgEvidenceScore != null ? `${primary.avgEvidenceScore}%` : "—"} | ${peer.avgEvidenceScore != null ? `${peer.avgEvidenceScore}%` : "—"} |`,
  );
  lines.push(
    `| Desk Split | ${formatBriefDeskSplit(primary)} | ${formatBriefDeskSplit(peer)} |`,
  );
  if (isPositiveFinite(primary.spot) || isPositiveFinite(peer.spot)) {
    lines.push(
      `| Price & Spot R:R | ${formatBriefPriceLevelsCell(primary)} | ${formatBriefPriceLevelsCell(peer)} |`,
    );
  }
  lines.push(
    `| Key Catalyst | ${cleanBriefThesisTableCell(primary.topCatalyst)} | ${cleanBriefThesisTableCell(peer.topCatalyst)} |`,
  );
  lines.push(
    `| Primary Risk | ${cleanBriefThesisTableCell(primary.invalidationRisk)} | ${cleanBriefThesisTableCell(peer.invalidationRisk)} |`,
  );

  const primaryMinTicket = formatCompareMinTicket(
    primary.ticker,
    primary.spot,
    resolveCurrencyPrefix(primary),
  );
  const peerMinTicket = formatCompareMinTicket(
    peer.ticker,
    peer.spot,
    resolveCurrencyPrefix(peer),
  );
  if (primaryMinTicket || peerMinTicket) {
    lines.push(
      `| Min Ticket | ${primaryMinTicket ?? "—"} | ${peerMinTicket ?? "—"} |`,
    );
  }

  const primaryEventRisk =
    typeof options?.primaryCatalyst === "string"
      ? options.primaryCatalyst
      : options?.primaryCatalyst?.label ?? null;
  const peerEventRisk =
    typeof options?.peerCatalyst === "string"
      ? options.peerCatalyst
      : options?.peerCatalyst?.label ?? null;
  if (primaryEventRisk || peerEventRisk) {
    lines.push(
      `| Event Risk | ${cleanBriefTableCell(primaryEventRisk)} | ${cleanBriefTableCell(peerEventRisk)} |`,
    );
  }

  return lines.join("\n");
}

function PostureIcon({
  posture,
  className,
}: {
  posture: ConsensusSignal;
  className?: string;
}) {
  if (posture === "BULLISH") return <TrendingUp className={className} aria-hidden />;
  if (posture === "BEARISH") return <TrendingDown className={className} aria-hidden />;
  if (posture === "NEUTRAL") return <Minus className={className} aria-hidden />;
  return <Activity className={className} aria-hidden />;
}

function voteSlotVisuals(signal: Signal | null): {
  dot: string;
  bg: string;
  fg: string;
  border: string;
  shortTag: string;
} {
  if (signal === "BULLISH") {
    return {
      dot: "var(--al-bullish)",
      bg: "color-mix(in srgb, var(--al-green-bg) 68%, transparent)",
      fg: "var(--al-green-fg)",
      border: "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
      shortTag: "Bull",
    };
  }
  if (signal === "BEARISH") {
    return {
      dot: "var(--al-bearish)",
      bg: "color-mix(in srgb, var(--al-red-bg) 68%, transparent)",
      fg: "var(--al-red-fg)",
      border: "color-mix(in srgb, var(--al-bearish) 30%, transparent)",
      shortTag: "Bear",
    };
  }
  if (signal === "NEUTRAL") {
    return {
      dot: "var(--al-amber-bold)",
      bg: "color-mix(in srgb, var(--al-amber-bg) 68%, transparent)",
      fg: "var(--al-amber-fg)",
      border: "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
      shortTag: "Neut",
    };
  }
  return {
    dot: "var(--al-outline)",
    bg: "color-mix(in srgb, var(--al-gray-bg) 75%, transparent)",
    fg: "var(--al-on-surface-muted)",
    border: "var(--al-outline)",
    shortTag: "—",
  };
}

interface LegAlertPlan {
  entryPrice: number;
  entryLabel: string;
  stopPrice: number;
  targetPrice: number;
  armedSpot?: number;
  currencyPrefix: "$" | "HK$";
}

function buildLegAlertPlan(metrics: ColumnMetrics): LegAlertPlan | null {
  const spot = isPositiveFinite(metrics.spot) ? metrics.spot : null;
  const sma20 = isPositiveFinite(metrics.sma20) ? metrics.sma20 : null;
  const stopPrice = isPositiveFinite(metrics.support) ? metrics.support : 0;
  const targetPrice = isPositiveFinite(metrics.resistance)
    ? metrics.resistance
    : 0;

  let entryPrice = 0;
  let entryLabel = "Limit Entry";
  if (spot != null) {
    if (sma20 != null && sma20 < spot) {
      entryPrice = sma20;
      entryLabel = "20d SMA";
    } else {
      entryPrice = round2(spot * 0.99);
      entryLabel = "Pullback -1%";
    }
  } else if (sma20 != null) {
    entryPrice = sma20;
    entryLabel = "20d SMA";
  }

  if (entryPrice <= 0 && stopPrice <= 0 && targetPrice <= 0) {
    return null;
  }

  return {
    entryPrice,
    entryLabel,
    stopPrice,
    targetPrice,
    ...(spot != null ? { armedSpot: spot } : {}),
    currencyPrefix: resolveCurrencyPrefix(metrics),
  };
}

function resolveLegJournalStance(metrics: ColumnMetrics): Signal {
  if (
    metrics.posture === "BULLISH" ||
    metrics.posture === "BEARISH" ||
    metrics.posture === "NEUTRAL"
  ) {
    return metrics.posture;
  }
  if (
    metrics.bullishCount > metrics.bearishCount &&
    metrics.bullishCount >= metrics.neutralCount
  ) {
    return "BULLISH";
  }
  if (
    metrics.bearishCount > metrics.bullishCount &&
    metrics.bearishCount >= metrics.neutralCount
  ) {
    return "BEARISH";
  }
  return "NEUTRAL";
}

function formatShares(shares: number): string {
  if (!Number.isFinite(shares) || shares <= 0) return "0";
  return Number.isInteger(shares)
    ? shares.toLocaleString("en-US")
    : shares.toLocaleString("en-US", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
}

function extractHkexNumericCode(rawTicker: string): number | null {
  const compact = normalizePortfolioTicker(rawTicker);
  if (!compact) return null;
  const match = compact.match(/^(\d{1,5})(?:\.HK)?$/);
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  if (!Number.isFinite(num) || num <= 0 || num > 99999) return null;
  return num;
}

function formatCanonicalHkexCode(num: number): string {
  const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
  return `${padded}.HK`;
}

const MAX_PERSONAL_COMPARE_PEERS = 6;

interface PersonalPeerCandidate {
  ticker: string;
  source: "book" | "pin";
}

function canonicalCompareTicker(raw: string): string {
  const normalized = normalizeTicker(raw);
  if (!normalized) return "";
  const hkShortMatch = /^(\d{1,3})\.HK$/.exec(normalized);
  if (hkShortMatch) {
    return `${hkShortMatch[1].padStart(4, "0")}.HK`;
  }
  return normalized;
}

function canonicalizeCompareTriageTicker(
  raw: string | null | undefined,
): string {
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

function toBuyCheckConsensus(posture: ConsensusSignal): BuyCheckConsensusSignal {
  if (
    posture === "BULLISH" ||
    posture === "BEARISH" ||
    posture === "NEUTRAL" ||
    posture === "MIXED"
  ) {
    return posture;
  }
  return "NEUTRAL";
}

function lookupHoldingByTicker(
  holdingByTicker: ReadonlyMap<string, PortfolioHolding>,
  ticker: string,
): PortfolioHolding | null {
  const normalized = normalizePortfolioTicker(ticker);
  if (!normalized) return null;
  const exact = holdingByTicker.get(normalized);
  if (exact) return exact;
  const hkNum = extractHkexNumericCode(normalized);
  if (hkNum != null) {
    return (
      holdingByTicker.get(formatCanonicalHkexCode(hkNum)) ??
      holdingByTicker.get(`${hkNum}.HK`) ??
      null
    );
  }
  return null;
}

function CompareColumnCard({
  role,
  metrics,
  legAlerts,
  activeJournalCount = 0,
  catalystPill = null,
  move1dPill = null,
  ownedHolding = null,
  isPinned = false,
  savedNote = null,
  divergentDeskKeySet,
  differencesOnly = false,
  loading = false,
  onSelectPrimary,
  onOpenTradePlan,
}: {
  role: "primary" | "peer";
  metrics: ColumnMetrics;
  legAlerts: readonly LevelAlertRule[];
  activeJournalCount?: number;
  catalystPill?: CompareCatalystPill | null;
  move1dPill?: CompareMove1dPill | null;
  ownedHolding?: PortfolioHolding | null;
  isPinned?: boolean;
  savedNote?: TickerNoteEntry | null;
  divergentDeskKeySet?: ReadonlySet<string>;
  differencesOnly?: boolean;
  loading?: boolean;
  onSelectPrimary?: (ticker: string) => void;
  onOpenTradePlan: (
    ticker: string,
    event: MouseEvent<HTMLAnchorElement>,
  ) => void;
}) {
  const isPrimary = role === "primary";
  const hasCards = metrics.cards.length > 0;
  const isSlotDivergent = (slot: SpecialistVoteSlot): boolean =>
    Boolean(
      divergentDeskKeySet &&
        (divergentDeskKeySet.has(slot.key) ||
          divergentDeskKeySet.has(slot.label)),
    );
  const visibleSpecialistVotes = differencesOnly
    ? metrics.specialistVotes.filter(isSlotDivergent)
    : metrics.specialistVotes;
  const currencyPrefix = resolveCurrencyPrefix(metrics);
  const spotRr = resolveLegSpotRr(metrics);
  const minTicketLabel = formatCompareMinTicket(
    metrics.ticker,
    metrics.spot,
    currencyPrefix,
  );
  const tradePlanHref = `/tickers?ticker=${encodeURIComponent(metrics.ticker)}#trade-discipline-planner`;
  const alertPlan = buildLegAlertPlan(metrics);
  const isArmed = legAlerts.length > 0;
  const showArmAlerts = !loading && (alertPlan != null || isArmed);

  const [loggedTicker, setLoggedTicker] = useState<string | null>(null);
  const logTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (logTimerRef.current != null) {
        clearTimeout(logTimerRef.current);
        logTimerRef.current = null;
      }
    };
  }, []);

  const legCompanyName =
    metrics.subtitle &&
    metrics.subtitle !== "US Equity" &&
    metrics.subtitle !== "HKEX Equity"
      ? metrics.subtitle
      : null;

  const legJournalStance = resolveLegJournalStance(metrics);

  const tradePlanDraft = useMemo(() => {
    if (loading || !hasCards || !metrics.ticker) return null;
    const savedPrefs = readPulseTradeSizerPrefs();
    return computePulseTradePlanDraft({
      ticker: metrics.ticker,
      companyName: legCompanyName,
      consensusSignal: legJournalStance,
      priceLevels: {
        spot: metrics.spot,
        stop: metrics.support,
        resistance: metrics.resistance,
        spotRR: spotRr,
        currency: currencyPrefix === "HK$" ? "HKD" : "USD",
      },
      savedPrefs,
    });
  }, [
    loading,
    hasCards,
    metrics.ticker,
    legCompanyName,
    legJournalStance,
    metrics.spot,
    metrics.support,
    metrics.resistance,
    spotRr,
    currencyPrefix,
  ]);

  const isJustLogged = loggedTicker === metrics.ticker;
  const hasActiveJournalPlan = activeJournalCount > 0;
  const showLogPlan = !loading && hasCards && tradePlanDraft != null;

  function handleToggleLegPin() {
    const sym = normalizePinnedTicker(metrics.ticker);
    if (!sym) return;
    togglePinnedTicker(sym);
    playDeskSound("tick");
  }

  function handleToggleLegAlerts() {
    if (!metrics.ticker) return;
    if (isArmed) {
      for (const alert of legAlerts) {
        removeLevelAlert(alert.id);
      }
      return;
    }
    if (!alertPlan) return;
    armTickerPlanAlerts({
      ticker: metrics.ticker,
      currencyPrefix: alertPlan.currencyPrefix,
      entryPrice: alertPlan.entryPrice,
      entryLabel: alertPlan.entryLabel,
      stopPrice: alertPlan.stopPrice,
      targetPrice: alertPlan.targetPrice,
      armedSpot: alertPlan.armedSpot,
    });
  }

  function handleLogLegPlan() {
    if (!metrics.ticker || !tradePlanDraft || isJustLogged) return;
    const targetTicker = metrics.ticker;
    const freshDraft =
      computePulseTradePlanDraft({
        ticker: targetTicker,
        companyName: legCompanyName,
        consensusSignal: legJournalStance,
        priceLevels: {
          spot: metrics.spot,
          stop: metrics.support,
          resistance: metrics.resistance,
          spotRR: spotRr,
          currency: currencyPrefix === "HK$" ? "HKD" : "USD",
        },
        savedPrefs: readPulseTradeSizerPrefs(),
      }) ?? tradePlanDraft;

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
      note: freshDraft.note.replace(/^30s Brief\b/, "Head-to-Head Compare"),
      status: "planned",
    });

    setLoggedTicker(targetTicker);
    if (logTimerRef.current != null) {
      clearTimeout(logTimerRef.current);
    }
    logTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setLoggedTicker((current) =>
          current === targetTicker ? null : current,
        );
      }
      logTimerRef.current = null;
    }, COMPARE_LOG_CONFIRM_MS);
  }

  const logPlanEntryLabel = tradePlanDraft
    ? formatComparePrice(tradePlanDraft.entryPrice, tradePlanDraft.currencyPrefix)
    : null;
  const logPlanStopLabel = tradePlanDraft
    ? formatComparePrice(tradePlanDraft.stopPrice, tradePlanDraft.currencyPrefix)
    : null;
  const logPlanTooltip =
    tradePlanDraft && logPlanEntryLabel && logPlanStopLabel
      ? isJustLogged
        ? `Logged ${tradePlanDraft.sizeLabel} · Entry ${logPlanEntryLabel} · Stop ${logPlanStopLabel} to Trade Journal`
        : hasActiveJournalPlan
          ? `In Journal (${activeJournalCount} active) · Click to log ${tradePlanDraft.sizeLabel} · Entry ${logPlanEntryLabel} · Stop ${logPlanStopLabel}`
          : `Log ${tradePlanDraft.sizeLabel} · Entry ${logPlanEntryLabel} · Stop ${logPlanStopLabel} to Trade Journal`
      : undefined;

  return (
    <article
      {...magneticCardProps}
      data-testid={`compare-col-${role}`}
      className={cn(
        "al-magnetic-card relative flex min-w-0 flex-col gap-3.5 overflow-hidden rounded-2xl border bg-[var(--al-surface-elevated)] p-4",
        isPrimary
          ? "border-[var(--al-gold)]/45"
          : "border-[var(--al-outline)]",
      )}
    >
      {/* Subtle top identity bar */}
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-[2px]"
        style={{
          background: isPrimary
            ? "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)"
            : "var(--al-outline)",
        }}
      />

      {/* Column Header: Ticker + Role + In Book + Subtitle + Pin + Arm Alerts + Log Plan + Ask Chat */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-[120px] max-w-full flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-mono text-lg font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-xl">
                {metrics.ticker}
              </h3>
              <Pill
                variant={isPrimary ? "gold" : "gray"}
                className="shrink-0 whitespace-nowrap normal-case"
              >
                {isPrimary ? "Primary" : "Peer"}
              </Pill>
              {ownedHolding ? (
                <Link
                  href="/portfolio"
                  data-testid={`compare-in-book-${metrics.ticker}`}
                  title={`${metrics.ticker} in Personal Portfolio (${formatShares(ownedHolding.shares)} sh) — Open Portfolio`}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-600/40 bg-[#fef9eb] px-2 py-0.5 text-[11px] font-semibold leading-tight text-slate-900 transition-colors hover:border-amber-600/75 hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:border-[#d4af37]/45 dark:bg-[#241d0c] dark:text-slate-100 dark:hover:border-[#d4af37]/75 dark:hover:bg-[#2d240f]"
                >
                  <Briefcase
                    className="size-3 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">
                    {`In Book · ${formatShares(ownedHolding.shares)} sh`}
                  </span>
                </Link>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-xs text-[var(--al-on-surface-muted)]">
              {metrics.subtitle}
            </p>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            {metrics.ticker ? (
              <button
                type="button"
                data-testid={`compare-pin-btn-${metrics.ticker}`}
                aria-pressed={isPinned}
                aria-label={
                  isPinned
                    ? `Unpin ${metrics.ticker} from Pinned Ideas`
                    : `Pin ${metrics.ticker} to Pinned Ideas`
                }
                onClick={handleToggleLegPin}
                title={
                  isPinned
                    ? `Unpin ${metrics.ticker}`
                    : `Pin ${metrics.ticker} to Pinned Ideas`
                }
                style={isPinned ? { color: "var(--al-gold)" } : undefined}
                className={cn(
                  "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  isPinned
                    ? "border-[var(--al-gold)]/65 bg-[#fef9eb] hover:border-[var(--al-gold)] dark:border-[#d4af37]/60 dark:bg-[#241d0c]"
                    : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                )}
              >
                <Star
                  className={cn("size-3 shrink-0", isPinned && "fill-current")}
                  fill={isPinned ? "currentColor" : "none"}
                  style={isPinned ? { color: "var(--al-gold)" } : undefined}
                  aria-hidden="true"
                />
                <span>{isPinned ? "Pinned" : "Pin"}</span>
              </button>
            ) : null}

            {showArmAlerts ? (
            <button
              type="button"
              data-testid={`compare-arm-alerts-${role}`}
              aria-pressed={isArmed}
              data-armed={isArmed ? "true" : "false"}
              onClick={handleToggleLegAlerts}
              title={
                isArmed
                  ? `Disarm ${legAlerts.length} armed price ${legAlerts.length === 1 ? "alert" : "alerts"} for ${metrics.ticker}`
                  : `Arm Entry, Stop & Target price alerts for ${metrics.ticker}`
              }
              className="al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 print:hidden"
              style={
                isArmed
                  ? {
                      borderColor: "var(--al-gold)",
                      backgroundColor: "var(--al-gold-container)",
                      color: "var(--al-gold)",
                    }
                  : undefined
              }
            >
              {isArmed ? (
                <>
                  <BellRing className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{`✓ Armed (${legAlerts.length})`}</span>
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

          {showLogPlan && tradePlanDraft ? (
            <button
              type="button"
              data-testid={`compare-log-plan-${role}`}
              data-logged={isJustLogged ? "true" : "false"}
              data-in-journal={
                isJustLogged || hasActiveJournalPlan ? "true" : "false"
              }
              disabled={isJustLogged}
              onClick={handleLogLegPlan}
              title={logPlanTooltip}
              aria-label={
                isJustLogged
                  ? `Logged ${metrics.ticker} trade plan to journal`
                  : hasActiveJournalPlan
                    ? `Log another ${metrics.ticker} plan (${tradePlanDraft.sizeLabel}, ${activeJournalCount} active in journal)`
                    : `Log ${metrics.ticker} trade plan (${tradePlanDraft.sizeLabel}) to journal`
              }
              className="al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 disabled:cursor-default disabled:opacity-100 print:hidden"
              style={
                isJustLogged
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                    }
                  : hasActiveJournalPlan
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                        backgroundColor: "var(--al-gold-container)",
                        color: "var(--al-on-surface)",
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

          <button
            type="button"
            onClick={() => openEvidenceChat({ ticker: metrics.ticker })}
            aria-label={`Ask Chat about ${metrics.ticker}`}
            title={`Open Evidence Chat for ${metrics.ticker}`}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all duration-150 active:scale-[0.97]",
              "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
              "hover:bg-[#fdf3d7] dark:hover:bg-[#2d240f]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            )}
          >
            <MessageSquareText
              className="size-3.5 shrink-0 text-[var(--al-gold)]"
              aria-hidden
            />
            <span>Ask Chat</span>
          </button>
        </div>
        </div>

        {/* Saved Private Thesis Note Snippet (hidden when absent) */}
        {savedNote ? (
          <div
            data-testid={`compare-note-${metrics.ticker}`}
            title={savedNote.note}
            className="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-amber-600/35 bg-[#fef9eb] px-2.5 py-1.5 text-[11.5px] leading-snug text-slate-900 dark:border-[#d4af37]/40 dark:bg-[#241d0c] dark:text-slate-100"
          >
            <NotebookPen
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 line-clamp-1 break-words">
              <span className="font-semibold">My note:</span>{" "}
              <span className="text-[var(--al-on-surface-muted)]">
                {savedNote.note}
              </span>
            </span>
          </div>
        ) : null}
      </div>

      {loading ? (
        <div className="space-y-3" aria-label={`Loading ${metrics.ticker} comparison`}>
          <div className="flex items-center gap-3">
            <Skeleton className="h-24 w-32 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-28" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Skeleton className="h-8 rounded-lg" />
            <Skeleton className="h-8 rounded-lg" />
            <Skeleton className="h-8 rounded-lg" />
            <Skeleton className="h-8 rounded-lg" />
          </div>
          <Skeleton className="h-12 rounded-xl" />
        </div>
      ) : !hasCards ? (
        <div className="flex flex-1 flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--al-on-surface)]">
              No specialist runs for {metrics.ticker} yet
            </p>
            <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
              Run the multi-analyst board on {metrics.ticker} to compare consensus posture,
              specialist votes, horizons, and catalyst vs risk head-to-head.
            </p>
          </div>
          {!isPrimary ? (
            <Link
              href={`/tickers?ticker=${encodeURIComponent(metrics.ticker)}`}
              onClick={() => onSelectPrimary?.(metrics.ticker)}
              className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
              style={{ color: "var(--al-gold)" }}
            >
              Open full desk →
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          {/* Compact Gauge + Posture + Conviction + Evidence */}
          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <SignalCompassGauge
              signal={metrics.posture}
              conviction={metrics.avgConviction}
              confidencePct={metrics.avgEvidenceScore}
              label={
                metrics.posture === "MIXED" || metrics.posture === "NONE"
                  ? consensusLabel(metrics.posture)
                  : undefined
              }
              compact
              className="shrink-0 self-center sm:self-auto"
            />

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Pill variant={POSTURE_VARIANT[metrics.posture]}>
                  <PostureIcon posture={metrics.posture} className="size-3" />
                  {consensusLabel(metrics.posture)}
                </Pill>
                <span className="tabular-nums text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                  {metrics.cards.length}{" "}
                  {metrics.cards.length === 1 ? "desk" : "desks"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                    Conviction
                  </div>
                  <div className="tabular-nums mt-0.5 font-mono text-sm font-extrabold text-[var(--al-on-surface)]">
                    {metrics.avgConviction != null
                      ? `${metrics.avgConviction.toFixed(1)}/5`
                      : "—/5"}
                  </div>
                </div>
                <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                    Evidence
                  </div>
                  <div className="tabular-nums mt-0.5 font-mono text-sm font-extrabold text-[var(--al-on-surface)]">
                    {metrics.avgEvidenceScore != null
                      ? `${metrics.avgEvidenceScore}%`
                      : "—"}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Live Price & Risk/Reward Strip (omitted cleanly when no levels exist) */}
          {isPositiveFinite(metrics.spot) ? (
            <div
              data-testid={`compare-levels-${metrics.ticker}`}
              aria-label={`${metrics.ticker} live price and risk/reward levels`}
              className="grid min-w-0 grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-outline)]/70 sm:grid-cols-4 md:grid-cols-2 xl:grid-cols-4"
            >
              <div className="min-w-0 bg-[var(--al-surface-card)] px-2.5 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  Spot
                </div>
                <div className="mt-0.5 truncate font-mono text-xs font-extrabold tabular-nums text-[var(--al-on-surface)]">
                  {formatComparePrice(metrics.spot, currencyPrefix)}
                </div>
              </div>

              <div className="min-w-0 bg-[var(--al-surface-card)] px-2.5 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  Stop / Support
                </div>
                <div
                  className={cn(
                    "mt-0.5 truncate font-mono text-xs font-bold tabular-nums",
                    isPositiveFinite(metrics.support)
                      ? "text-[var(--al-on-surface)]"
                      : "text-[var(--al-on-surface-muted)]",
                  )}
                >
                  {formatComparePrice(metrics.support, currencyPrefix)}
                </div>
              </div>

              <div className="min-w-0 bg-[var(--al-surface-card)] px-2.5 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  Resistance
                </div>
                <div
                  className={cn(
                    "mt-0.5 truncate font-mono text-xs font-bold tabular-nums",
                    isPositiveFinite(metrics.resistance)
                      ? "text-[var(--al-on-surface)]"
                      : "text-[var(--al-on-surface-muted)]",
                  )}
                >
                  {formatComparePrice(metrics.resistance, currencyPrefix)}
                </div>
              </div>

              <div className="min-w-0 bg-[var(--al-surface-card)] px-2.5 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  Spot R:R
                </div>
                <div
                  data-rr-tier={
                    spotRr != null
                      ? spotRr >= 2.0
                        ? "favorable"
                        : "neutral"
                      : "none"
                  }
                  className={cn(
                    "mt-0.5 truncate font-mono text-xs font-extrabold tabular-nums",
                    spotRr != null
                      ? spotRr >= 2.0
                        ? ""
                        : "text-[var(--al-on-surface)]"
                      : "text-[var(--al-on-surface-muted)]",
                  )}
                  style={
                    spotRr != null && spotRr >= 2.0
                      ? { color: "var(--al-green-fg)" }
                      : undefined
                  }
                >
                  {spotRr != null ? `${spotRr.toFixed(2)}:1` : "—"}
                </div>
              </div>
            </div>
          ) : null}

          {/* Live Event-Risk Countdown, 1D/Gap Move & Min Ticket / HKEX Board-Lot Readout */}
          {catalystPill || move1dPill || minTicketLabel ? (
            <div
              data-testid={`compare-decision-signals-${metrics.ticker}`}
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {catalystPill ? (
                <span
                  data-testid={`compare-catalyst-${metrics.ticker}`}
                  data-catalyst-kind={catalystPill.kind}
                  data-catalyst-tone={catalystPill.tone}
                  title={catalystPill.title}
                  className={cn(
                    "inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight tabular-nums",
                    catalystPill.tone === "imminent"
                      ? "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                      : catalystPill.tone === "dividend"
                        ? "border-[var(--al-gold)]/35 bg-[var(--al-surface-card)] text-[var(--al-on-surface)]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                  )}
                >
                  <Calendar
                    className="size-3 shrink-0"
                    style={
                      catalystPill.tone === "dividend"
                        ? { color: "var(--al-gold)" }
                        : undefined
                    }
                    aria-hidden
                  />
                  <span className="truncate">{catalystPill.label}</span>
                </span>
              ) : null}

              {move1dPill ? (
                <span
                  data-testid={`compare-move-1d-${role}`}
                  data-move-tone={move1dPill.tone}
                  data-gap={move1dPill.isGap ? "true" : "false"}
                  title={move1dPill.title}
                  className={cn(
                    "inline-flex min-w-0 max-w-full shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight tabular-nums",
                    move1dPill.tone === "gap"
                      ? "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                      : move1dPill.tone === "up"
                        ? "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-green-fg)]"
                        : move1dPill.tone === "down"
                          ? "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-red-fg)]"
                          : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                  )}
                  style={
                    move1dPill.tone === "up"
                      ? { color: "var(--al-green-fg)" }
                      : move1dPill.tone === "down"
                        ? { color: "var(--al-red-fg)" }
                        : move1dPill.tone === "flat"
                          ? { color: "var(--al-on-surface-muted)" }
                          : undefined
                  }
                >
                  {move1dPill.label}
                </span>
              ) : null}

              {minTicketLabel ? (
                <span
                  data-testid={`compare-min-ticket-${metrics.ticker}`}
                  title={
                    currencyPrefix === "HK$"
                      ? "HKEX minimum 1 board lot entry cost at current spot"
                      : "US single-share entry cost at current spot"
                  }
                  className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums text-[var(--al-on-surface-muted)]"
                >
                  <span className="truncate">{minTicketLabel}</span>
                </span>
              ) : null}
            </div>
          ) : null}

          {/* 4-Specialist Vote Alignment Row */}
          <div className="space-y-1.5">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
              <div className="al-eyebrow">Specialist alignment</div>
              {differencesOnly ? (
                <span className="tabular-nums text-[10px] font-semibold uppercase tracking-wider text-[var(--al-gold)]">
                  Divergent only
                </span>
              ) : null}
            </div>
            <div
              role="list"
              aria-label={`${metrics.ticker} specialist alignment`}
              className="grid grid-cols-2 gap-1.5"
            >
              {visibleSpecialistVotes.map((slot) => {
                const vis = voteSlotVisuals(slot.signal);
                const isDivergent = isSlotDivergent(slot);
                return (
                  <div
                    key={slot.key}
                    role="listitem"
                    data-desk={slot.label}
                    data-desk-key={slot.key}
                    data-signal={slot.signal ?? "NONE"}
                    data-divergent={isDivergent ? "true" : "false"}
                    title={
                      slot.signal
                        ? `${slot.label}: ${slot.signal}${slot.conviction != null ? ` ${slot.conviction}/5` : ""}${isDivergent ? " (diverges vs peer)" : ""}`
                        : `${slot.label}: no card${isDivergent ? " (diverges vs peer)" : ""}`
                    }
                    className={cn(
                      "flex min-w-0 items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[11px]",
                      isDivergent && "ring-1 ring-[var(--al-gold)]/45",
                    )}
                    style={{
                      backgroundColor: vis.bg,
                      borderColor: isDivergent ? "var(--al-gold)" : vis.border,
                      color: vis.fg,
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: vis.dot }}
                      />
                      <span className="truncate">{slot.label}</span>
                    </span>
                    <span className="tabular-nums shrink-0 font-mono text-[10px] font-bold">
                      {slot.signal
                        ? `${vis.shortTag}${slot.conviction != null ? ` ${slot.conviction}/5` : ""}`
                        : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3-Horizon S/M/L Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-2">
            <span className="al-eyebrow">Horizons (S / M / L)</span>
            {hasHorizonCall(metrics.leadHorizons) ? (
              <HorizonBadges horizons={metrics.leadHorizons} />
            ) : (
              <span className="text-[11px] italic text-[var(--al-on-surface-muted)]">
                No horizon calls
              </span>
            )}
          </div>

          {/* Top Catalyst & Invalidation Risk 1-line callouts */}
          {(() => {
            const safeTopCatalyst =
              sanitizeComparePreview(metrics.topCatalyst) || null;
            const safeInvalidationRisk =
              sanitizeComparePreview(metrics.invalidationRisk) || null;
            return (
              <div className="space-y-1.5">
                <div
                  className="flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                  style={{
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 28%, var(--al-outline))",
                    backgroundColor:
                      "color-mix(in srgb, var(--al-green-bg) 48%, transparent)",
                  }}
                  title={safeTopCatalyst ?? "No primary catalyst stated."}
                >
                  <TrendingUp
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-bullish)" }}
                    aria-hidden
                  />
                  <span
                    className="shrink-0 text-[10px] font-extrabold uppercase tracking-wider"
                    style={{ color: "var(--al-green-fg)" }}
                  >
                    Top Catalyst
                  </span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      safeTopCatalyst
                        ? "text-[var(--al-on-surface)]"
                        : "italic text-[var(--al-on-surface-muted)]",
                    )}
                  >
                    {safeTopCatalyst ?? "No primary catalyst stated."}
                  </span>
                </div>

                <div
                  className="flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                  style={{
                    borderColor:
                      "color-mix(in srgb, var(--al-bearish) 28%, var(--al-outline))",
                    backgroundColor:
                      "color-mix(in srgb, var(--al-red-bg) 48%, transparent)",
                  }}
                  title={
                    safeInvalidationRisk ?? "No invalidation risk stated."
                  }
                >
                  <ShieldAlert
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-bearish)" }}
                    aria-hidden
                  />
                  <span
                    className="shrink-0 text-[10px] font-extrabold uppercase tracking-wider"
                    style={{ color: "var(--al-red-fg)" }}
                  >
                    Invalidation Risk
                  </span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      safeInvalidationRisk
                        ? "text-[var(--al-on-surface)]"
                        : "italic text-[var(--al-on-surface-muted)]",
                    )}
                  >
                    {safeInvalidationRisk ?? "No invalidation risk stated."}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Column Footer Link + 1-Click Trade Plan Execution Bridge */}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-2.5 text-xs">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              {isPrimary ? (
                metrics.leadCard ? (
                  <Link
                    href={`/signals/${metrics.leadCard.id}`}
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                    style={{ color: "var(--al-gold)" }}
                  >
                    Lead memo #{metrics.leadCard.id} ↗
                  </Link>
                ) : (
                  <span className="text-[var(--al-on-surface-muted)]">Active desk</span>
                )
              ) : (
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(metrics.ticker)}`}
                  onClick={() => onSelectPrimary?.(metrics.ticker)}
                  className="inline-flex items-center gap-1 font-semibold hover:underline"
                  style={{ color: "var(--al-gold)" }}
                >
                  Open full desk →
                </Link>
              )}

              <Link
                href={tradePlanHref}
                data-testid={`compare-trade-plan-${metrics.ticker}`}
                onClick={(event) => onOpenTradePlan(metrics.ticker, event)}
                title={`Size ${metrics.ticker} in Trade Discipline Planner`}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all duration-150 active:scale-[0.98]",
                  "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)]",
                  "hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                )}
              >
                <ShieldCheck
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span>Trade Plan →</span>
              </Link>
            </div>

            <span className="tabular-nums shrink-0 text-[11px] text-[var(--al-on-surface-muted)]">
              {metrics.bullishCount}B · {metrics.neutralCount}N · {metrics.bearishCount}S
            </span>
          </div>
        </>
      )}
    </article>
  );
}

export function TickerComparePanel({
  primaryTicker,
  primaryCards,
  primaryLoading = false,
  agents,
  initialPeerTicker,
  onPeerChange,
  onSwapPrimary,
  onSelectPrimary,
  onClose,
}: TickerComparePanelProps) {
  const normalizedPrimary = normalizeTicker(primaryTicker);
  const normalizedInitialPeer = initialPeerTicker
    ? normalizeTicker(initialPeerTicker)
    : "";

  const peerChips = useMemo(
    () => COVERED_COMPARE_PEERS.filter((symbol) => symbol !== normalizedPrimary),
    [normalizedPrimary],
  );

  const defaultPeer = useMemo(() => {
    if (normalizedInitialPeer && normalizedInitialPeer !== normalizedPrimary) {
      return normalizedInitialPeer;
    }
    return peerChips[0] ?? (normalizedPrimary === "NVDA" ? "MSFT" : "NVDA");
  }, [normalizedInitialPeer, normalizedPrimary, peerChips]);

  const selectionSeed = `${normalizedPrimary}:${normalizedInitialPeer}`;
  const [manualPeerState, setManualPeerState] = useState<{
    seed: string;
    peer: string;
  } | null>(null);
  const [customPeerDraft, setCustomPeerDraft] = useState("");
  const [differencesOnly, setDifferencesOnly] = useState<boolean>(false);

  const peerTicker = useMemo(() => {
    const chosen =
      manualPeerState && manualPeerState.seed === selectionSeed
        ? manualPeerState.peer
        : defaultPeer;
    return chosen && chosen !== normalizedPrimary ? chosen : defaultPeer;
  }, [manualPeerState, selectionSeed, defaultPeer, normalizedPrimary]);

  function selectPeer(raw: string) {
    const next = normalizeTicker(raw);
    if (!next || next === normalizedPrimary) return;
    if (next !== peerTicker) {
      playDeskSound("tick");
    }
    setManualPeerState({ seed: selectionSeed, peer: next });
    setCustomPeerDraft("");
    setBuyCheckTarget(null);
    onPeerChange?.(next);
  }

  function handleCustomPeerSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    selectPeer(customPeerDraft);
  }

  const peerSignalsQuery = useQuery({
    queryKey: ["signals", "compare", peerTicker],
    queryFn: () =>
      api.fetchSignals({ ticker: peerTicker, page: 1, page_size: 20 }),
    enabled: peerTicker.length > 0,
    retry: false,
    staleTime: 30_000,
  });

  const primaryBaseMetrics = useMemo(
    () => buildColumnMetrics(normalizedPrimary, primaryCards, agents),
    [normalizedPrimary, primaryCards, agents],
  );

  const peerRawCards = useMemo(
    () => peerSignalsQuery.data?.items ?? [],
    [peerSignalsQuery.data?.items],
  );

  const peerBaseMetrics = useMemo(
    () => buildColumnMetrics(peerTicker, peerRawCards, agents),
    [peerTicker, peerRawCards, agents],
  );

  const primaryLeadId = selectHydrationCardId(
    primaryBaseMetrics.cards,
    primaryBaseMetrics.leadCard,
  );
  const peerLeadId = selectHydrationCardId(
    peerBaseMetrics.cards,
    peerBaseMetrics.leadCard,
  );
  const primaryNeedsHydration =
    !primaryLoading && legNeedsHydration(primaryBaseMetrics, primaryLeadId);
  const peerNeedsHydration =
    !peerSignalsQuery.isLoading &&
    legNeedsHydration(peerBaseMetrics, peerLeadId);

  // Hydrate full price/technical snapshots when list payloads omitted raw_pipeline_state;
  // shares queryKey with TickerBoard's leadDetail for instant cache hits on the primary leg.
  const primaryDetailQuery = useQuery({
    queryKey: ["signal-detail-levels", primaryLeadId],
    queryFn: async () => {
      if (typeof api.fetchSignalCard !== "function" || primaryLeadId == null) {
        return null;
      }
      try {
        return (await api.fetchSignalCard(primaryLeadId)) ?? null;
      } catch {
        return null;
      }
    },
    enabled:
      primaryNeedsHydration && typeof api.fetchSignalCard === "function",
    retry: false,
    staleTime: 60_000,
  });

  const peerDetailQuery = useQuery({
    queryKey: ["signal-detail-levels", peerLeadId],
    queryFn: async () => {
      if (typeof api.fetchSignalCard !== "function" || peerLeadId == null) {
        return null;
      }
      try {
        return (await api.fetchSignalCard(peerLeadId)) ?? null;
      } catch {
        return null;
      }
    },
    enabled: peerNeedsHydration && typeof api.fetchSignalCard === "function",
    retry: false,
    staleTime: 60_000,
  });

  const primaryMetrics = useMemo(() => {
    const hydrated =
      primaryDetailQuery.data &&
      primaryDetailQuery.data.id === primaryLeadId &&
      normalizeTicker(primaryDetailQuery.data.ticker) === normalizedPrimary
        ? primaryDetailQuery.data
        : null;
    if (!hydrated) return primaryBaseMetrics;
    return buildColumnMetrics(
      normalizedPrimary,
      mergeHydratedCard(primaryCards, hydrated),
      agents,
    );
  }, [
    primaryDetailQuery.data,
    primaryLeadId,
    normalizedPrimary,
    primaryBaseMetrics,
    primaryCards,
    agents,
  ]);

  const peerMetrics = useMemo(() => {
    const hydrated =
      peerDetailQuery.data &&
      peerDetailQuery.data.id === peerLeadId &&
      normalizeTicker(peerDetailQuery.data.ticker) === peerTicker
        ? peerDetailQuery.data
        : null;
    if (!hydrated) return peerBaseMetrics;
    return buildColumnMetrics(
      peerTicker,
      mergeHydratedCard(peerRawCards, hydrated),
      agents,
    );
  }, [
    peerDetailQuery.data,
    peerLeadId,
    peerTicker,
    peerBaseMetrics,
    peerRawCards,
    agents,
  ]);

  const [catalystsByTicker, setCatalystsByTicker] = useState<
    Record<string, CompareCatalystCacheEntry>
  >(() => readFreshCompareCatalystsSnapshot());

  const catalystTargetKey = useMemo(() => {
    const targets = Array.from(
      new Set([normalizedPrimary, peerTicker].filter((t) => t.length > 0)),
    );
    return targets.join(",");
  }, [normalizedPrimary, peerTicker]);

  useEffect(() => {
    if (!catalystTargetKey) return;
    const targets = catalystTargetKey.split(",").filter(Boolean);
    const nowMs = Date.now();
    const cachedUpdates: Record<string, CompareCatalystCacheEntry> = {};
    const missing: string[] = [];

    for (const sym of targets) {
      const cached = getFreshCompareCatalystEntry(sym, nowMs);
      if (cached !== undefined) {
        cachedUpdates[sym] = cached;
      } else {
        missing.push(sym);
      }
    }

    let cancelled = false;

    if (Object.keys(cachedUpdates).length > 0) {
      void Promise.resolve(cachedUpdates).then((entries) => {
        if (cancelled) return;
        setCatalystsByTicker((prev) => {
          let changed = false;
          for (const [key, entry] of Object.entries(entries)) {
            if (prev[key] !== entry) {
              changed = true;
              break;
            }
          }
          return changed ? { ...prev, ...entries } : prev;
        });
      });
    }

    if (missing.length === 0) {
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
      return () => {
        cancelled = true;
      };
    }
    if (!fetcher) {
      return () => {
        cancelled = true;
      };
    }

    let request: Promise<api.MarketCatalystsResponse> | undefined;
    try {
      request = fetcher(missing);
    } catch {
      return () => {
        cancelled = true;
      };
    }
    if (!request || typeof request.then !== "function") {
      return () => {
        cancelled = true;
      };
    }

    void Promise.resolve(request)
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.items)) return;
        const asOf = parseCompareCatalystAsOf(res.as_of);
        const fetchedAt = Date.now();
        const returnedSet = new Set<string>();
        const updates: Record<string, CompareCatalystCacheEntry> = {};

        for (const item of res.items) {
          const sym = normalizeTicker(item?.ticker ?? "");
          if (!sym) continue;
          returnedSet.add(sym);
          const entry: CompareCatalystCacheEntry = {
            item: item as CompareCatalystItem,
            asOf,
            fetchedAt,
          };
          compareCatalystCache.set(sym, entry);
          updates[sym] = entry;
        }
        for (const sym of missing) {
          if (!returnedSet.has(sym)) {
            const emptyEntry: CompareCatalystCacheEntry = {
              item: null,
              asOf,
              fetchedAt,
            };
            compareCatalystCache.set(sym, emptyEntry);
            updates[sym] = emptyEntry;
          }
        }
        if (Object.keys(updates).length > 0) {
          setCatalystsByTicker((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {
        /* fail silently — omit catalyst pill cleanly when unavailable */
      });

    return () => {
      cancelled = true;
    };
  }, [catalystTargetKey]);

  const [quotesByMarket, setQuotesByMarket] = useState<
    Record<string, CompareQuoteCacheEntry>
  >(() => readFreshCompareQuotesSnapshot());

  const quoteMarketsKey = useMemo(() => {
    const markets = Array.from(
      new Set(
        [normalizedPrimary, peerTicker]
          .filter((t) => t.length > 0)
          .map((t) => marketForTicker(t)),
      ),
    );
    return markets.join(",");
  }, [normalizedPrimary, peerTicker]);

  useEffect(() => {
    if (!quoteMarketsKey) return;
    const markets = quoteMarketsKey.split(",").filter(Boolean);
    const nowMs = Date.now();
    const cachedUpdates: Record<string, CompareQuoteCacheEntry> = {};
    const missingMarkets: string[] = [];

    for (const mkt of markets) {
      const cached = getFreshCompareQuoteEntry(mkt, nowMs);
      if (cached !== undefined) {
        cachedUpdates[mkt] = cached;
      } else {
        missingMarkets.push(mkt);
      }
    }

    let cancelled = false;

    if (Object.keys(cachedUpdates).length > 0) {
      void Promise.resolve(cachedUpdates).then((entries) => {
        if (cancelled) return;
        setQuotesByMarket((prev) => {
          let changed = false;
          for (const [key, entry] of Object.entries(entries)) {
            if (prev[key] !== entry) {
              changed = true;
              break;
            }
          }
          return changed ? { ...prev, ...entries } : prev;
        });
      });
    }

    if (missingMarkets.length === 0) {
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
      return () => {
        cancelled = true;
      };
    }
    if (!fetcher) {
      return () => {
        cancelled = true;
      };
    }

    for (const mkt of missingMarkets) {
      let request: Promise<api.MarketQuotesResponse> | undefined;
      try {
        request = fetcher(mkt);
      } catch {
        continue;
      }
      if (!request || typeof request.then !== "function") continue;

      void Promise.resolve(request)
        .then((res) => {
          if (cancelled || !res || !Array.isArray(res.rows)) return;
          const quotesByTicker = new Map<string, number | null>();
          for (const row of res.rows) {
            if (!row || typeof row.ticker !== "string") continue;
            const sym = normalizeTicker(row.ticker);
            if (!sym) continue;
            const pct =
              typeof row.change_1d_pct === "number" &&
              Number.isFinite(row.change_1d_pct)
                ? row.change_1d_pct
                : null;
            quotesByTicker.set(sym, pct);
          }
          const entry: CompareQuoteCacheEntry = {
            quotesByTicker,
            fetchedAt: Date.now(),
          };
          compareQuoteCache.set(mkt, entry);
          setQuotesByMarket((prev) => ({ ...prev, [mkt]: entry }));
        })
        .catch(() => {
          /* fail silently — fall back to card snapshot or omit move pill cleanly */
        });
    }

    return () => {
      cancelled = true;
    };
  }, [quoteMarketsKey]);

  const allLevelAlerts = useLevelAlerts();
  const primaryAlerts = useMemo(
    () =>
      normalizedPrimary
        ? allLevelAlerts.filter(
            (alert) => alert.ticker.trim().toUpperCase() === normalizedPrimary,
          )
        : [],
    [allLevelAlerts, normalizedPrimary],
  );
  const peerAlerts = useMemo(
    () =>
      peerTicker
        ? allLevelAlerts.filter(
            (alert) => alert.ticker.trim().toUpperCase() === peerTicker,
          )
        : [],
    [allLevelAlerts, peerTicker],
  );

  const journalEntries = useTradeJournal();
  const portfolioState = usePortfolioState();
  const holdingByTicker = useMemo(() => {
    const map = new Map<string, PortfolioHolding>();
    for (const holding of portfolioState.holdings) {
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const normalized = normalizePortfolioTicker(holding.ticker);
      if (!normalized) continue;
      map.set(normalized, holding);
      const hkNum = extractHkexNumericCode(normalized);
      if (hkNum != null) {
        const paddedKey = formatCanonicalHkexCode(hkNum);
        const shortKey = `${hkNum}.HK`;
        if (!map.has(paddedKey)) map.set(paddedKey, holding);
        if (!map.has(shortKey)) map.set(shortKey, holding);
      }
    }
    return map;
  }, [portfolioState.holdings]);

  const primaryHolding = useMemo(
    () => lookupHoldingByTicker(holdingByTicker, normalizedPrimary),
    [holdingByTicker, normalizedPrimary],
  );
  const peerHolding = useMemo(
    () => lookupHoldingByTicker(holdingByTicker, peerTicker),
    [holdingByTicker, peerTicker],
  );

  const pinnedTickers = usePinnedTickers();
  const pinnedSet = useMemo(() => {
    const set = new Set<string>();
    for (const sym of pinnedTickers) {
      const normalized = normalizePinnedTicker(sym);
      if (normalized) set.add(normalized);
    }
    return set;
  }, [pinnedTickers]);

  const primaryPinned = Boolean(
    normalizedPrimary && pinnedSet.has(normalizePinnedTicker(normalizedPrimary)),
  );
  const peerPinned = Boolean(
    peerTicker && pinnedSet.has(normalizePinnedTicker(peerTicker)),
  );

  const personalPeerCandidates = useMemo<PersonalPeerCandidate[]>(() => {
    const primaryCanonical = canonicalCompareTicker(normalizedPrimary);
    const seen = new Set<string>();
    const candidates: PersonalPeerCandidate[] = [];

    for (const holding of portfolioState.holdings) {
      if (candidates.length >= MAX_PERSONAL_COMPARE_PEERS) break;
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const sym = canonicalCompareTicker(holding.ticker);
      if (!sym || sym === primaryCanonical || seen.has(sym)) continue;
      seen.add(sym);
      candidates.push({ ticker: sym, source: "book" });
    }

    for (const rawPinned of pinnedTickers) {
      if (candidates.length >= MAX_PERSONAL_COMPARE_PEERS) break;
      const sym = canonicalCompareTicker(normalizePinnedTicker(rawPinned));
      if (!sym || sym === primaryCanonical || seen.has(sym)) continue;
      seen.add(sym);
      candidates.push({ ticker: sym, source: "pin" });
    }

    return candidates;
  }, [portfolioState.holdings, pinnedTickers, normalizedPrimary]);

  const tickerNotes = useTickerNotes();
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const primaryTriageTicker = useMemo(
    () => canonicalizeCompareTriageTicker(normalizedPrimary),
    [normalizedPrimary],
  );
  const peerTriageTicker = useMemo(
    () => canonicalizeCompareTriageTicker(peerTicker),
    [peerTicker],
  );
  const primaryReviewedKeys = useMemo(() => {
    if (!primaryTriageTicker) return [] as string[];
    const matches: string[] = [];
    for (const raw of reviewedTickers) {
      if (canonicalizeCompareTriageTicker(raw) === primaryTriageTicker) {
        matches.push(raw);
      }
    }
    return matches;
  }, [reviewedTickers, primaryTriageTicker]);
  const peerReviewedKeys = useMemo(() => {
    if (!peerTriageTicker) return [] as string[];
    const matches: string[] = [];
    for (const raw of reviewedTickers) {
      if (canonicalizeCompareTriageTicker(raw) === peerTriageTicker) {
        matches.push(raw);
      }
    }
    return matches;
  }, [reviewedTickers, peerTriageTicker]);
  const primaryReviewed = primaryReviewedKeys.length > 0;
  const peerReviewed = peerReviewedKeys.length > 0;
  const bothReviewed = Boolean(
    primaryTriageTicker && peerTriageTicker && primaryReviewed && peerReviewed,
  );
  const unreviewedLegTicker =
    !primaryReviewed && peerReviewed
      ? normalizedPrimary
      : primaryReviewed && !peerReviewed
        ? peerTicker
        : null;
  const primarySavedNote = useMemo<TickerNoteEntry | null>(() => {
    const key = normalizeNoteTicker(normalizedPrimary);
    return key ? (tickerNotes[key] ?? null) : null;
  }, [tickerNotes, normalizedPrimary]);
  const peerSavedNote = useMemo<TickerNoteEntry | null>(() => {
    const key = normalizeNoteTicker(peerTicker);
    return key ? (tickerNotes[key] ?? null) : null;
  }, [tickerNotes, peerTicker]);
  const primaryActiveJournalCount = useMemo(() => {
    if (!normalizedPrimary) return 0;
    let count = 0;
    for (const entry of journalEntries) {
      if (
        normalizeTicker(entry.ticker) === normalizedPrimary &&
        (entry.status === "planned" || entry.status === "open")
      ) {
        count += 1;
      }
    }
    return count;
  }, [journalEntries, normalizedPrimary]);

  const peerActiveJournalCount = useMemo(() => {
    if (!peerTicker) return 0;
    let count = 0;
    for (const entry of journalEntries) {
      if (
        normalizeTicker(entry.ticker) === peerTicker &&
        (entry.status === "planned" || entry.status === "open")
      ) {
        count += 1;
      }
    }
    return count;
  }, [journalEntries, peerTicker]);

  const primaryMove1dPill = useMemo(() => {
    if (!normalizedPrimary) return null;
    const mkt = marketForTicker(normalizedPrimary);
    const liveQuotes = quotesByMarket[mkt]?.quotesByTicker;
    if (liveQuotes && liveQuotes.has(normalizedPrimary)) {
      return buildCompareMove1dPill(liveQuotes.get(normalizedPrimary));
    }
    const fallbackPct = extractLegFallbackChange1dPct(
      primaryMetrics.cards,
      normalizedPrimary,
    );
    return buildCompareMove1dPill(fallbackPct);
  }, [normalizedPrimary, quotesByMarket, primaryMetrics.cards]);

  const peerMove1dPill = useMemo(() => {
    if (!peerTicker) return null;
    const mkt = marketForTicker(peerTicker);
    const liveQuotes = quotesByMarket[mkt]?.quotesByTicker;
    if (liveQuotes && liveQuotes.has(peerTicker)) {
      return buildCompareMove1dPill(liveQuotes.get(peerTicker));
    }
    const fallbackPct = extractLegFallbackChange1dPct(
      peerMetrics.cards,
      peerTicker,
    );
    return buildCompareMove1dPill(fallbackPct);
  }, [peerTicker, quotesByMarket, peerMetrics.cards]);

  const primaryCatalystPill = useMemo(() => {
    const entry = catalystsByTicker[normalizedPrimary];
    if (!entry?.item) return null;
    return buildCompareCatalystPill(entry.item, entry.asOf ?? undefined);
  }, [catalystsByTicker, normalizedPrimary]);

  const peerCatalystPill = useMemo(() => {
    const entry = catalystsByTicker[peerTicker];
    if (!entry?.item) return null;
    return buildCompareCatalystPill(entry.item, entry.asOf ?? undefined);
  }, [catalystsByTicker, peerTicker]);

  function handleOpenTradePlan(
    targetTicker: string,
    event: MouseEvent<HTMLAnchorElement>,
  ) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    const normalizedTarget = normalizeTicker(targetTicker);
    if (!normalizedTarget) return;

    if (normalizedTarget === normalizedPrimary) {
      const plannerEl =
        typeof document !== "undefined"
          ? document.getElementById("trade-discipline-planner")
          : null;
      if (plannerEl && typeof plannerEl.scrollIntoView === "function") {
        event.preventDefault();
        onClose();
        plannerEl.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      onClose();
      return;
    }

    onSelectPrimary?.(normalizedTarget);
  }

  const relativeEdge = useMemo(() => {
    if (primaryLoading || peerSignalsQuery.isLoading) return null;
    if (primaryMetrics.cards.length === 0 || peerMetrics.cards.length === 0) {
      return null;
    }
    return buildRelativeEdge(primaryMetrics, peerMetrics);
  }, [primaryLoading, peerSignalsQuery.isLoading, primaryMetrics, peerMetrics]);

  const edgeSummary = useMemo(() => {
    if (primaryLoading || peerSignalsQuery.isLoading) return null;
    return summarizeHeadToHeadEdge(primaryMetrics, peerMetrics);
  }, [primaryLoading, peerSignalsQuery.isLoading, primaryMetrics, peerMetrics]);

  const deskDivergence = useMemo(
    () =>
      computeCompareDeskDivergences(
        primaryMetrics.specialistVotes,
        peerMetrics.specialistVotes,
      ),
    [primaryMetrics.specialistVotes, peerMetrics.specialistVotes],
  );
  const bothLegsHaveCoverage =
    !primaryLoading &&
    !peerSignalsQuery.isLoading &&
    primaryMetrics.cards.length > 0 &&
    peerMetrics.cards.length > 0;
  const showDeskDivergenceBar =
    bothLegsHaveCoverage && deskDivergence.comparedCount > 0;
  const canFilterDifferences =
    showDeskDivergenceBar &&
    deskDivergence.divergenceCount > 0 &&
    deskDivergence.alignedDeskKeys.length > 0;
  const effectiveDifferencesOnly = differencesOnly && canFilterDifferences;
  const divergentDeskKeySet = useMemo(
    () =>
      new Set<string>(
        showDeskDivergenceBar ? deskDivergence.divergentDeskKeys : [],
      ),
    [showDeskDivergenceBar, deskDivergence.divergentDeskKeys],
  );
  const divergentDeskLabels = useMemo(() => {
    if (!showDeskDivergenceBar || deskDivergence.divergentDeskKeys.length === 0) {
      return [] as string[];
    }
    const labelByKey = new Map<string, string>();
    for (const slot of [
      ...primaryMetrics.specialistVotes,
      ...peerMetrics.specialistVotes,
    ]) {
      const key = slot.key || slot.label;
      if (key && slot.label && !labelByKey.has(key)) {
        labelByKey.set(key, slot.label);
      }
    }
    return deskDivergence.divergentDeskKeys.map(
      (key) => labelByKey.get(key) ?? key,
    );
  }, [
    showDeskDivergenceBar,
    deskDivergence.divergentDeskKeys,
    primaryMetrics.specialistVotes,
    peerMetrics.specialistVotes,
  ]);

  const winnerTicker = edgeSummary?.winnerTicker ?? null;
  const winnerPinned = Boolean(
    winnerTicker && pinnedSet.has(normalizePinnedTicker(winnerTicker)),
  );
  const winnerMetrics =
    winnerTicker === primaryMetrics.ticker
      ? primaryMetrics
      : winnerTicker === peerMetrics.ticker
        ? peerMetrics
        : null;
  const winnerCatalystPill =
    winnerMetrics == null
      ? null
      : winnerMetrics.ticker === primaryMetrics.ticker
        ? primaryCatalystPill
        : winnerMetrics.ticker === peerMetrics.ticker
          ? peerCatalystPill
          : null;
  const winnerDaysToEarnings =
    winnerCatalystPill?.kind === "earnings" ? winnerCatalystPill.days : null;
  const winnerCompanyName =
    winnerMetrics?.subtitle &&
    winnerMetrics.subtitle !== "US Equity" &&
    winnerMetrics.subtitle !== "HKEX Equity"
      ? winnerMetrics.subtitle
      : null;
  const canBuyCheckWinner = Boolean(
    winnerTicker && winnerMetrics && isPositiveFinite(winnerMetrics.spot),
  );

  const pairKey = `${normalizedPrimary}:${peerTicker}`;
  const [buyCheckTarget, setBuyCheckTarget] = useState<{
    pairKey: string;
    ticker: string;
  } | null>(null);
  const buyCheckOpen = Boolean(
    canBuyCheckWinner &&
      winnerMetrics &&
      buyCheckTarget !== null &&
      buyCheckTarget.pairKey === pairKey &&
      buyCheckTarget.ticker === winnerMetrics.ticker,
  );
  const [copiedPairKey, setCopiedPairKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sharedPairKey, setSharedPairKey] = useState<string | null>(null);
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedEdgeNotePairKey, setSavedEdgeNotePairKey] = useState<string | null>(
    null,
  );
  const saveEdgeNoteTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const briefCopied = copiedPairKey === pairKey;
  const compareCardSaved = sharedPairKey === pairKey;
  const edgeNoteSaved = savedEdgeNotePairKey === pairKey;
  const canShareCompare =
    !primaryLoading &&
    !peerSignalsQuery.isLoading &&
    primaryMetrics.cards.length > 0 &&
    peerMetrics.cards.length > 0;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (shareTimerRef.current) {
        clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
      }
      if (saveEdgeNoteTimerRef.current != null) {
        window.clearTimeout(saveEdgeNoteTimerRef.current);
        saveEdgeNoteTimerRef.current = null;
      }
    };
  }, []);

  function handleSaveEdgeNote() {
    if (!edgeSummary) return;
    const targetTicker = edgeSummary.winnerTicker ?? normalizedPrimary;
    if (!targetTicker) return;
    const noteSummary = buildCompareEdgeNoteSummary(
      normalizedPrimary,
      peerTicker,
      edgeSummary,
    );
    const saved = saveTickerNote(targetTicker, noteSummary);
    if (!saved) return;
    playDeskSound("complete");
    const targetPairKey = pairKey;
    setSavedEdgeNotePairKey(targetPairKey);
    if (saveEdgeNoteTimerRef.current != null) {
      window.clearTimeout(saveEdgeNoteTimerRef.current);
    }
    saveEdgeNoteTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) {
        setSavedEdgeNotePairKey((current) =>
          current === targetPairKey ? null : current,
        );
      }
      saveEdgeNoteTimerRef.current = null;
    }, 1800);
  }

  function handleToggleWinnerPin() {
    if (!winnerTicker) return;
    togglePinnedTicker(winnerTicker);
    playDeskSound("tick");
  }

  function handleOpenBuyCheckWinner() {
    if (!canBuyCheckWinner || !winnerMetrics) return;
    playDeskSound("tick");
    setBuyCheckTarget({ pairKey, ticker: winnerMetrics.ticker });
  }

  function handleAskChatCompare() {
    if (!bothLegsHaveCoverage || !normalizedPrimary || !peerTicker) return;
    const prompt = buildCompareAskChatPrompt({
      primaryTicker: normalizedPrimary,
      peerTicker,
      primaryPosture: primaryMetrics.posture,
      peerPosture: peerMetrics.posture,
      primaryConviction: primaryMetrics.avgConviction,
      peerConviction: peerMetrics.avgConviction,
      primaryEvidence: primaryMetrics.avgEvidenceScore,
      peerEvidence: peerMetrics.avgEvidenceScore,
      winnerTicker: edgeSummary?.winnerTicker ?? null,
      edgeTag: edgeSummary?.edgeTag ?? null,
      divergentDesks: divergentDeskLabels,
    });
    const chatDetail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: normalizedPrimary,
      prompt,
    };
    openEvidenceChat(chatDetail);
    playDeskSound("tick");
  }

  function handleToggleBothReviewed() {
    if (!bothLegsHaveCoverage || !primaryTriageTicker || !peerTriageTicker) {
      return;
    }
    if (bothReviewed) {
      const keysToUnmark = new Set<string>([
        ...primaryReviewedKeys,
        ...peerReviewedKeys,
      ]);
      for (const key of keysToUnmark) {
        toggleReviewed(key);
      }
      playDeskSound("tick");
      return;
    }
    if (!primaryReviewed) {
      toggleReviewed(primaryTriageTicker);
    }
    if (!peerReviewed && peerTriageTicker !== primaryTriageTicker) {
      toggleReviewed(peerTriageTicker);
    }
    playDeskSound("complete");
  }

  async function handleCopyBrief() {
    const markdown = buildCompareBriefMarkdown(
      primaryMetrics,
      peerMetrics,
      edgeSummary,
      {
        primaryCatalyst: primaryCatalystPill,
        peerCatalyst: peerCatalystPill,
      },
    );
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current) return;
    setCopiedPairKey(pairKey);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedPairKey(null);
      copyTimerRef.current = null;
    }, 2000);
  }

  async function handleShareCompareCard() {
    if (!canShareCompare) return;
    playDeskSound("tick");
    const targetPairKey = pairKey;
    const ok = await downloadCompareShareCardPng({
      legA: {
        ticker: primaryMetrics.ticker,
        companyName: primaryMetrics.subtitle,
        market: marketForTicker(primaryMetrics.ticker) === "hk" ? "HKEX" : "US",
        currencyPrefix: resolveCurrencyPrefix(primaryMetrics),
        signal: primaryMetrics.posture,
        spot: primaryMetrics.spot,
        change1dPct: primaryMove1dPill?.roundedPct ?? null,
        move1dLabel: primaryMove1dPill?.label ?? null,
        isGap: primaryMove1dPill?.isGap ?? false,
        conviction: primaryMetrics.avgConviction,
        evidencePct: primaryMetrics.avgEvidenceScore,
        bullishCount: primaryMetrics.bullishCount,
        neutralCount: primaryMetrics.neutralCount,
        bearishCount: primaryMetrics.bearishCount,
        keyCatalyst: sanitizeComparePreview(primaryMetrics.topCatalyst) || null,
        spotRr: resolveLegSpotRr(primaryMetrics),
        isWinner: edgeSummary?.winnerTicker === primaryMetrics.ticker,
      },
      legB: {
        ticker: peerMetrics.ticker,
        companyName: peerMetrics.subtitle,
        market: marketForTicker(peerMetrics.ticker) === "hk" ? "HKEX" : "US",
        currencyPrefix: resolveCurrencyPrefix(peerMetrics),
        signal: peerMetrics.posture,
        spot: peerMetrics.spot,
        change1dPct: peerMove1dPill?.roundedPct ?? null,
        move1dLabel: peerMove1dPill?.label ?? null,
        isGap: peerMove1dPill?.isGap ?? false,
        conviction: peerMetrics.avgConviction,
        evidencePct: peerMetrics.avgEvidenceScore,
        bullishCount: peerMetrics.bullishCount,
        neutralCount: peerMetrics.neutralCount,
        bearishCount: peerMetrics.bearishCount,
        keyCatalyst: sanitizeComparePreview(peerMetrics.topCatalyst) || null,
        spotRr: resolveLegSpotRr(peerMetrics),
        isWinner: edgeSummary?.winnerTicker === peerMetrics.ticker,
      },
      winnerTicker: edgeSummary?.winnerTicker ?? null,
      edgeTag: edgeSummary?.edgeTag ?? null,
      edgeHeadline: edgeSummary?.headline ?? null,
    });
    if (!ok || !isMountedRef.current) return;
    setSharedPairKey(targetPairKey);
    if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
    shareTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setSharedPairKey((current) =>
          current === targetPairKey ? null : current,
        );
      }
      shareTimerRef.current = null;
    }, 2000);
  }

  return (
    <section
      aria-label={`Head-to-head comparison: ${normalizedPrimary} vs ${peerTicker}`}
      data-testid="ticker-compare-panel"
      className="relative min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border bg-[var(--al-surface)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-4"
      style={{
        borderColor: "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
      }}
    >
      {/* Signature 2px warm-gold top hairline */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[2px]"
        style={{
          background:
            "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
        }}
      />

      {/* Header bar: Eyebrow + Title + Copy Brief + Swap + Close */}
      <div
        data-testid="compare-panel-header"
        className="flex min-w-0 flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 sm:flex-1">
          <div
            className="al-eyebrow inline-flex max-w-full flex-wrap items-center gap-1.5"
            style={{ color: "var(--al-gold)" }}
          >
            <Scale className="size-3.5 shrink-0" aria-hidden />
            <span>Head-to-Head Compare</span>
          </div>
          <h2 className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-2 text-lg font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-xl">
            <span className="font-mono">{normalizedPrimary}</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
              vs
            </span>
            <span className="font-mono">{peerTicker}</span>
          </h2>
        </div>

        <div
          data-testid="compare-header-actions"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end"
        >
          <button
            type="button"
            data-testid="compare-copy-brief-btn"
            onClick={handleCopyBrief}
            disabled={
              primaryLoading ||
              peerSignalsQuery.isLoading ||
              (primaryMetrics.cards.length === 0 && peerMetrics.cards.length === 0)
            }
            title={`Copy ${normalizedPrimary} vs ${peerTicker} comparison brief as Markdown`}
            className="al-chip-btn max-w-full disabled:cursor-not-allowed disabled:opacity-50"
            style={
              briefCopied
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : undefined
            }
          >
            {briefCopied ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden />
                <span>Brief copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden />
                <span>Copy Compare Brief</span>
              </>
            )}
          </button>
          {canShareCompare ? (
            <button
              type="button"
              data-testid="compare-share-card-btn"
              onClick={() => void handleShareCompareCard()}
              title={`Download 1200×630 ${normalizedPrimary} vs ${peerTicker} comparison PNG card`}
              className="al-chip-btn al-print-hide max-w-full print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={
                compareCardSaved
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {compareCardSaved ? (
                <span>✓ Saved PNG</span>
              ) : (
                <>
                  <ImageDown
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Share Compare</span>
                </>
              )}
            </button>
          ) : null}
          {bothLegsHaveCoverage ? (
            <button
              type="button"
              data-testid="compare-mark-both-reviewed-btn"
              aria-pressed={bothReviewed}
              data-reviewed={bothReviewed ? "true" : "false"}
              onClick={handleToggleBothReviewed}
              aria-label={
                bothReviewed
                  ? `Unmark ${normalizedPrimary} and ${peerTicker} reviewed today`
                  : unreviewedLegTicker
                    ? `Mark ${unreviewedLegTicker} reviewed today`
                    : `Mark both ${normalizedPrimary} and ${peerTicker} reviewed today`
              }
              title={
                bothReviewed
                  ? `${normalizedPrimary} and ${peerTicker} marked reviewed today (HKT) — click to unmark both`
                  : unreviewedLegTicker
                    ? `Mark ${unreviewedLegTicker} reviewed in today's HKT daily triage`
                    : `Mark both ${normalizedPrimary} and ${peerTicker} reviewed in today's HKT daily triage`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2",
                bothReviewed
                  ? "border-emerald-600/45 bg-emerald-50 text-emerald-800 hover:border-emerald-600/70 hover:bg-emerald-100 focus-visible:ring-emerald-500/55 dark:border-emerald-500/45 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:border-emerald-400/70 dark:hover:bg-[#133528]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:ring-[var(--al-gold)]/55 dark:hover:border-[#d4af37]/60 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
              )}
            >
              {bothReviewed ? (
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
              )}
              <span>
                {bothReviewed
                  ? "Both Reviewed"
                  : unreviewedLegTicker
                    ? `Mark ${unreviewedLegTicker} Reviewed`
                    : "Mark Both Reviewed"}
              </span>
            </button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              playDeskSound("tick");
              setBuyCheckTarget(null);
              onSwapPrimary(peerTicker);
            }}
            disabled={!peerTicker || peerTicker === normalizedPrimary}
            className="rounded-full px-3"
            title={`Make ${peerTicker} the primary desk ticker`}
          >
            <ArrowLeftRight data-icon="inline-start" className="size-3.5" aria-hidden />
            Swap
          </Button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close head-to-head compare"
            title="Close compare mode"
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* Peer selector chips + compact custom peer ticker input */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
          Peer:
        </span>
        <div
          role="group"
          aria-label="Select peer ticker"
          className="flex flex-wrap items-center gap-1.5"
        >
          {peerChips.map((chip) => {
            const active = peerTicker === chip;
            return (
              <button
                key={chip}
                type="button"
                aria-pressed={active}
                data-active={active}
                onClick={() => selectPeer(chip)}
                className={cn(
                  "al-chip-btn font-mono",
                  active &&
                    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                )}
              >
                {chip}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={handleCustomPeerSubmit}
          className="ml-auto flex min-w-0 max-w-full items-center gap-1.5"
        >
          <input
            value={customPeerDraft}
            onChange={(event) => setCustomPeerDraft(event.target.value)}
            placeholder="Custom peer…"
            aria-label="Custom peer ticker"
            className={cn(
              "h-8 w-28 min-w-0 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 font-mono text-xs font-semibold uppercase",
              "text-[var(--al-on-surface)] placeholder:normal-case placeholder:font-sans placeholder:font-normal placeholder:text-[var(--al-on-surface-muted)]",
              "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25 sm:w-32",
            )}
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="h-8 rounded-full px-3 text-xs"
            disabled={!normalizeTicker(customPeerDraft)}
          >
            Go
          </Button>
        </form>
      </div>

      {/* Live Personal Peer Quick-Chips (held In Book + Pinned tickers distinct from primary) */}
      {personalPeerCandidates.length > 0 ? (
        <div
          data-testid="compare-personal-peers"
          className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
        >
          <span className="shrink-0 text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            Your Book &amp; Pins:
          </span>
          <div
            role="group"
            aria-label="Select personal peer ticker"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            {personalPeerCandidates.map((item) => {
              const active =
                peerTicker === item.ticker ||
                canonicalCompareTicker(peerTicker) === item.ticker;
              const sourceLabel = item.source === "book" ? "In Book" : "Pinned";
              return (
                <button
                  key={item.ticker}
                  type="button"
                  data-testid={`compare-personal-peer-${item.ticker}`}
                  data-source={item.source}
                  data-active={active ? "true" : "false"}
                  aria-pressed={active}
                  aria-label={`Compare with ${item.ticker} (${sourceLabel})`}
                  title={`Compare ${normalizedPrimary} vs ${item.ticker} (${sourceLabel})`}
                  onClick={() => selectPeer(item.ticker)}
                  className={cn(
                    "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55",
                  )}
                >
                  {item.source === "book" ? (
                    <Briefcase
                      className="size-3 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                  ) : (
                    <Star
                      className="size-3 shrink-0 fill-current"
                      fill="currentColor"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{item.ticker}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Deterministic Head-to-Head Edge Summary Banner */}
      {edgeSummary ? (
        <div
          data-testid="compare-edge-summary"
          data-winner={edgeSummary.winnerTicker ?? "NONE"}
          aria-label="Head-to-head edge summary"
          className="relative flex min-w-0 max-w-full flex-col gap-2 overflow-hidden rounded-xl border bg-[var(--al-surface-elevated)] py-2.5 pl-4 pr-3.5 lg:flex-row lg:items-center lg:gap-3"
          style={{
            borderColor:
              "color-mix(in srgb, var(--al-gold) 36%, var(--al-outline))",
          }}
        >
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 w-[2.5px]"
            style={{
              background:
                "linear-gradient(180deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
            }}
          />
          <Pill
            variant={edgeSummary.winnerTicker ? "gold" : "gray"}
            className="normal-case shrink-0 self-start lg:self-auto"
          >
            <Sparkles className="size-3 shrink-0" aria-hidden />
            {edgeSummary.edgeTag}
          </Pill>
          <p className="min-w-0 flex-1 break-words text-xs font-medium leading-5 text-[var(--al-on-surface)]">
            {edgeSummary.headline}
          </p>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 self-start lg:shrink-0 lg:self-auto print:hidden">
            {edgeSummary.winnerTicker ? (
              <button
                type="button"
                data-testid="compare-pin-winner-btn"
                aria-pressed={winnerPinned}
                aria-label={
                  winnerPinned
                    ? `Unpin ${edgeSummary.winnerTicker} from Pinned Ideas`
                    : `Pin ${edgeSummary.winnerTicker} to Pinned Ideas`
                }
                title={
                  winnerPinned
                    ? `Unpin ${edgeSummary.winnerTicker} from Pinned Ideas`
                    : `Pin ${edgeSummary.winnerTicker} to Pinned Ideas`
                }
                onClick={handleToggleWinnerPin}
                className={cn(
                  "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  winnerPinned
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                )}
              >
                <Star
                  className={cn("size-3 shrink-0", winnerPinned && "fill-current")}
                  fill={winnerPinned ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                <span>
                  {winnerPinned
                    ? "Pinned"
                    : `Pin ${edgeSummary.winnerTicker}`}
                </span>
              </button>
            ) : null}

            <button
              type="button"
              data-testid="compare-save-note-btn"
              data-saved={edgeNoteSaved ? "true" : "false"}
              onClick={handleSaveEdgeNote}
              title={`Save head-to-head edge summary to ${edgeSummary.winnerTicker ?? normalizedPrimary} private notebook`}
              className={cn(
                "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                edgeNoteSaved
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
              )}
            >
              {edgeNoteSaved ? (
                <Check className="size-3 shrink-0" aria-hidden="true" />
              ) : (
                <NotebookPen
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
              )}
              <span>{edgeNoteSaved ? "Saved" : "Save Edge to Note"}</span>
            </button>

            {bothLegsHaveCoverage ? (
              <button
                type="button"
                data-testid="compare-ask-chat-btn"
                onClick={handleAskChatCompare}
                aria-label={`Ask Evidence Chat to compare ${normalizedPrimary} vs ${peerTicker}`}
                title={`Ask Evidence Chat to compare ${normalizedPrimary} vs ${peerTicker}`}
                className={cn(
                  "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:border-[#d4af37]/60 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                )}
              >
                <MessageSquareText
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Ask Chat</span>
              </button>
            ) : null}

            {canBuyCheckWinner && winnerMetrics ? (
              <button
                type="button"
                data-testid="compare-buy-check-winner-btn"
                onClick={handleOpenBuyCheckWinner}
                title={`Run Anti-FOMO Buy Reality Check on ${winnerMetrics.ticker}`}
                className={cn(
                  "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  "border-[var(--al-gold)]/55 bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fdf3d7] dark:border-[#d4af37]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:border-[#d4af37] dark:hover:bg-[#2d240f]",
                )}
              >
                <ShieldCheck
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Buy Check {winnerMetrics.ticker}</span>
              </button>
            ) : null}

            {edgeSummary.winnerTicker ? (
              <Link
                href={`/tickers?ticker=${encodeURIComponent(edgeSummary.winnerTicker)}#trade-discipline-planner`}
                data-testid="compare-size-winner-link"
                onClick={(event) =>
                  handleOpenTradePlan(edgeSummary.winnerTicker!, event)
                }
                className={cn(
                  "inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all duration-150 active:scale-[0.98]",
                  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                  "hover:bg-[#fdf3d7] dark:hover:bg-[#2d240f]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                )}
              >
                <ShieldCheck
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span className="truncate">
                  Size {edgeSummary.winnerTicker} in Trade Plan →
                </span>
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Specialist Desk Divergence Spotlight & Differences Only Filter */}
      {showDeskDivergenceBar ? (
        <div
          data-testid="compare-desk-divergence-bar"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-2"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <span className="al-eyebrow shrink-0">Specialist Desks</span>
            <span
              data-testid="compare-divergence-summary"
              data-all-aligned={deskDivergence.allAligned ? "true" : "false"}
              data-divergence-count={String(deskDivergence.divergenceCount)}
              data-compared-count={String(deskDivergence.comparedCount)}
              className={cn(
                "inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight tabular-nums",
                deskDivergence.allAligned
                  ? "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-green-fg)]"
                  : "border-[var(--al-gold)]/55 bg-[#fef9eb] text-[#7c5a00] dark:border-[#d4af37]/50 dark:bg-[#241d0c] dark:text-[#f5d57a]",
              )}
            >
              {deskDivergence.allAligned ? (
                <Check className="size-3 shrink-0" aria-hidden="true" />
              ) : (
                <Scale className="size-3 shrink-0" aria-hidden="true" />
              )}
              <span>
                {deskDivergence.allAligned
                  ? `All ${deskDivergence.comparedCount} desks aligned`
                  : `${deskDivergence.divergenceCount}/${deskDivergence.comparedCount} desks diverge`}
              </span>
            </span>
          </div>

          {canFilterDifferences ? (
            <button
              type="button"
              data-testid="compare-differences-only-toggle"
              aria-pressed={effectiveDifferencesOnly}
              data-active={effectiveDifferencesOnly ? "true" : "false"}
              onClick={() => {
                playDeskSound("tick");
                setDifferencesOnly((prev) => !prev);
              }}
              title={
                effectiveDifferencesOnly
                  ? "Show all specialist desks on both legs"
                  : `Filter both legs to the ${deskDivergence.divergenceCount} divergent specialist ${deskDivergence.divergenceCount === 1 ? "desk" : "desks"}`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                effectiveDifferencesOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
              )}
            >
              <span>{`Differences Only (${deskDivergence.divergenceCount})`}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* 2-Column Side-by-Side Comparison Grid */}
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
        <CompareColumnCard
          role="primary"
          metrics={primaryMetrics}
          legAlerts={primaryAlerts}
          activeJournalCount={primaryActiveJournalCount}
          catalystPill={primaryCatalystPill}
          move1dPill={primaryMove1dPill}
          ownedHolding={primaryHolding}
          isPinned={primaryPinned}
          savedNote={primarySavedNote}
          divergentDeskKeySet={divergentDeskKeySet}
          differencesOnly={effectiveDifferencesOnly}
          loading={primaryLoading}
          onSelectPrimary={onSelectPrimary}
          onOpenTradePlan={handleOpenTradePlan}
        />
        <CompareColumnCard
          role="peer"
          metrics={peerMetrics}
          legAlerts={peerAlerts}
          activeJournalCount={peerActiveJournalCount}
          catalystPill={peerCatalystPill}
          move1dPill={peerMove1dPill}
          ownedHolding={peerHolding}
          isPinned={peerPinned}
          savedNote={peerSavedNote}
          divergentDeskKeySet={divergentDeskKeySet}
          differencesOnly={effectiveDifferencesOnly}
          loading={peerSignalsQuery.isLoading}
          onSelectPrimary={onSelectPrimary}
          onOpenTradePlan={handleOpenTradePlan}
        />
      </div>

      {/* Relative Edge Strip (footer banner) */}
      <div
        data-testid="compare-relative-edge"
        className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2.5 text-xs"
      >
        {primaryLoading || peerSignalsQuery.isLoading ? (
          <div className="flex items-center gap-2 text-[var(--al-on-surface-muted)]">
            <Sparkles className="size-3.5 shrink-0 text-[var(--al-gold)]" aria-hidden />
            <span>
              Loading{" "}
              {primaryLoading && peerSignalsQuery.isLoading
                ? `${normalizedPrimary} & ${peerTicker}`
                : primaryLoading
                  ? normalizedPrimary
                  : peerTicker}{" "}
              specialist coverage for relative edge…
            </span>
          </div>
        ) : peerMetrics.cards.length === 0 ? (
          <>
            <div className="flex min-w-0 flex-1 items-center gap-2 text-[var(--al-on-surface-muted)]">
              <Sparkles className="size-3.5 shrink-0 text-[var(--al-gold)]" aria-hidden />
              <span className="min-w-0">
                No specialist board runs for{" "}
                <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                  {peerTicker}
                </span>{" "}
                yet — run the board to compare relative edge against {normalizedPrimary}.
              </span>
            </div>
            <Link
              href={`/tickers?ticker=${encodeURIComponent(peerTicker)}`}
              onClick={() => onSelectPrimary?.(peerTicker)}
              className="al-gold-gradient inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-bold"
              style={{ color: "var(--al-gold-on)" }}
            >
              Run board on {peerTicker} →
            </Link>
          </>
        ) : primaryMetrics.cards.length === 0 ? (
          <div className="flex items-center gap-2 text-[var(--al-on-surface-muted)]">
            <Sparkles className="size-3.5 shrink-0 text-[var(--al-gold)]" aria-hidden />
            <span>
              Run the analyst board on{" "}
              <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                {normalizedPrimary}
              </span>{" "}
              to compute head-to-head edge versus {peerTicker}.
            </span>
          </div>
        ) : relativeEdge ? (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <Pill variant={relativeEdge.tone} className="normal-case shrink-0">
              <Sparkles className="size-3" aria-hidden />
              {relativeEdge.badge}
            </Pill>
            <span className="min-w-0 font-medium text-[var(--al-on-surface)]">
              {relativeEdge.summary}
            </span>
          </div>
        ) : null}
      </div>

      {canBuyCheckWinner && winnerMetrics ? (
        <BuyRealityCheckModal
          open={buyCheckOpen}
          onClose={() => setBuyCheckTarget(null)}
          ticker={winnerMetrics.ticker}
          companyName={winnerCompanyName}
          spot={winnerMetrics.spot ?? null}
          sma20={winnerMetrics.sma20 ?? null}
          sma50={winnerMetrics.sma50 ?? null}
          stop={winnerMetrics.support ?? null}
          target={winnerMetrics.resistance ?? null}
          consensusSignal={toBuyCheckConsensus(winnerMetrics.posture)}
          evidencePct={winnerMetrics.avgEvidenceScore ?? null}
          daysToEarnings={winnerDaysToEarnings}
        />
      ) : null}
    </section>
  );
}
