"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  AlertTriangle,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  Calculator,
  Calendar,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  LoaderCircle,
  NotebookPen,
  Receipt,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Pill, type PillVariant } from "@/components/primitives";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import {
  OVERNIGHT_HEAT_RISK_PRESETS,
  OVERNIGHT_HEAT_RISK_STORAGE_KEY,
} from "@/components/WatchlistRiskGuard";
import * as api from "@/lib/api";
import {
  computeTradeFeeEstimate,
  getBrokerFeeProfileLabel,
  resolveBrokerFeeProfile,
  type BrokerFeeProfileId,
} from "@/lib/broker-fees";
import { playDeskSound } from "@/lib/desk-audio";
import {
  formatHkexTickSize,
  getHkexTickSize,
  roundToHkexTick,
} from "@/lib/hkex-ticks";
import {
  LEVEL_ALERTS_CHANGE_EVENT,
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  useLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
} from "@/lib/portfolio-store";
import { extractPriceLevels } from "@/lib/price-levels";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  TICKER_NOTE_MAX_LENGTH,
  sanitizeTickerNoteText,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  useTradeJournal,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";
import type { SignalCard } from "@/types/api";

export const MAX_PORTFOLIO_HEAT_PCT = 5;
export const ALLOCATOR_HYDRATION_CAP = 8;
export const OVERNIGHT_GAP_STRESS_PRESETS = [0, 3, 5] as const;

const NEWER_RUN_THRESHOLD_MS = 10 * 60 * 1000;
const SESSION_COMPAT_WINDOW_MS = 6 * 60 * 60 * 1000;
const SNAPSHOT_COMPAT_SPOT_DRIFT = 0.03;
const QUOTE_SPOT_COHERENCE_DRIFT = 0.05;

const TRADE_SIZER_STORAGE_KEY = "marketpulse-trade-sizer";
const TRADE_SIZER_EVENT = "mp-trade-sizer-change";
const OVERNIGHT_HEAT_RISK_EVENT = "mp-watchlist-heat-risk-change";

const DEFAULT_USD_ACCOUNT = 25_000;
const DEFAULT_HKD_ACCOUNT = 250_000;
const DEFAULT_RISK_PCT: AllocatorRiskPct = 1;
const MONEY_MASK = "••••";
const REPORT_HIDDEN_MONEY = "[Hidden]";

const US_ACCOUNT_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "$10k", value: 10_000 },
  { label: "$25k", value: 25_000 },
  { label: "$50k", value: 50_000 },
  { label: "$100k", value: 100_000 },
];

const HK_ACCOUNT_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "HK$100k", value: 100_000 },
  { label: "HK$250k", value: 250_000 },
  { label: "HK$500k", value: 500_000 },
  { label: "HK$1M", value: 1_000_000 },
];

export type AllocatorSignal = "BULLISH" | "BEARISH" | "NEUTRAL" | "MIXED";
export type AllocatorRiskPct = (typeof OVERNIGHT_HEAT_RISK_PRESETS)[number];
export type AllocatorGapShockPct = (typeof OVERNIGHT_GAP_STRESS_PRESETS)[number];
export type AllocatorSide = "LONG" | "SHORT";
export type AllocatorRowStatus =
  | "sized"
  | "below_one_lot"
  | "capital_exhausted"
  | "missing_levels";

export interface StressedPositionMetrics {
  ticker: string;
  plannedMaxLoss: number;
  gapSlippage: number;
  stressedLoss: number;
  stressedRiskPctOfAccount: number;
}

export interface PortfolioStressSummary {
  gapPct: AllocatorGapShockPct;
  isStressed: boolean;
  plannedLossDollars: number;
  plannedHeatPct: number;
  totalGapSlippageDollars: number;
  slippageHeatDeltaPct: number;
  stressedLossDollars: number;
  stressedHeatPct: number;
  heatCapPct: number;
  breachesCeiling: boolean;
  severity: "normal" | "within_cap" | "amber" | "crimson";
  byTicker: Record<string, StressedPositionMetrics>;
}

export interface AllocatorWatchlistRow {
  ticker: string;
  name: string;
  signal: AllocatorSignal;
  conviction: number | null;
  confidencePct: number | null;
  leadCardId: number | null;
  cards: SignalCard[];
  /** Optional live quote price used only if signal cards omit price_snapshot. */
  quotePrice?: number | null;
}

export interface PortfolioRiskAllocatorProps {
  rows: AllocatorWatchlistRow[];
  market: "us" | "hk";
  onClose?: () => void;
}

export interface AllocationCandidateInput {
  ticker: string;
  name?: string;
  signal: AllocatorSignal;
  conviction?: number | null;
  confidencePct?: number | null;
  spot: number | null;
  stop: number | null;
  stopBasis?: string | null;
  target?: number | null;
}

export interface PortfolioAllocationInput {
  candidates: AllocationCandidateInput[];
  accountSize: number;
  riskPerTradePct: number;
  market: "us" | "hk";
  maxPortfolioHeatPct?: number;
  /** Optional tickers whose target per-trade risk budget is halved (0.5×) before sizing. */
  halveRiskTickers?: ReadonlySet<string>;
}

export interface AllocatedPositionRow {
  ticker: string;
  name: string;
  signal: AllocatorSignal;
  side: AllocatorSide;
  conviction: number | null;
  confidencePct: number | null;
  spot: number | null;
  stop: number | null;
  target?: number | null;
  plannedRr?: number | null;
  stopBasis: string | null;
  stopDistancePct: number | null;
  riskPerShare: number | null;
  boardLotSize: number | null;
  lots: number | null;
  shares: number;
  notional: number;
  weightPct: number;
  maxRisk: number;
  riskPctOfAccount: number;
  oneLotCost: number | null;
  oneLotRisk: number | null;
  isCapitalCapped: boolean;
  earningsHaircutApplied: boolean;
  status: AllocatorRowStatus;
}

export type AllocatorRowResult = AllocatedPositionRow;

export interface PortfolioAllocationSummary {
  market: "us" | "hk";
  currencyPrefix: "$" | "HK$";
  accountSize: number;
  requestedRiskPerTradePct: number;
  effectiveRiskPerTradePct: number;
  heatCapPct: number;
  rawCombinedHeatPct: number;
  wasHeatScaled: boolean;
  eligibleCount: number;
  sizedCount: number;
  belowOneLotCount: number;
  missingLevelsCount: number;
  totalDeployed: number;
  deployedPct: number;
  remainingCash: number;
  combinedRiskDollars: number;
  combinedHeatPct: number;
  rows: AllocatedPositionRow[];
}

interface ExtractedRowLevels {
  spot: number | null;
  stop: number | null;
  target?: number | null;
  plannedRr?: number | null;
  stopBasis: string | null;
}

interface DetailedRowLevels extends ExtractedRowLevels {
  target: number | null;
  fromSnapshot: boolean;
  anchorCardId: number | null;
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

interface ParsedTradeSizerPrefs {
  accountUsd: number;
  accountHkd: number;
  riskPct: AllocatorRiskPct;
}

const allocatorCardCache = new Map<string, SignalCard>();
const allocatorCatalystCache = new Map<string, api.MarketCatalystItem>();
const ALLOCATOR_FX_CACHE_TTL_MS = 10 * 60 * 1000;
interface AllocatorFxCacheEntry {
  rate: number;
  fetchedAt: number;
}
let allocatorFxCache: AllocatorFxCacheEntry | null = null;
const IMMINENT_EARNINGS_DAYS = 14;
const IMMINENT_DIVIDEND_DAYS = 7;
let memoryRiskPct: AllocatorRiskPct = DEFAULT_RISK_PCT;

/** Clear the in-memory lead-card, catalyst & FX hydration caches (primarily for isolated tests). */
export function clearPortfolioAllocatorCache(): void {
  allocatorCardCache.clear();
  allocatorCatalystCache.clear();
  allocatorFxCache = null;
}

function readFreshAllocatorFxRate(): number | null {
  if (!allocatorFxCache) return null;
  if (Date.now() - allocatorFxCache.fetchedAt > ALLOCATOR_FX_CACHE_TTL_MS) {
    allocatorFxCache = null;
    return null;
  }
  return allocatorFxCache.rate;
}

interface ImminentEarningsInfo {
  days: number;
  label: string;
  title: string;
}

interface ImminentDividendInfo {
  days: number;
  label: string;
  title: string;
}

type AllocatorCatalystWithUpcoming = api.MarketCatalystItem & {
  upcoming_dividend_date?: string | null;
};

function extractAllocatorIsoDateKey(
  isoDate: string | null | undefined,
): string | null {
  if (!isoDate || typeof isoDate !== "string") return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function resolveAllocatorUpcomingDividendDate(
  item: AllocatorCatalystWithUpcoming,
  now?: Date,
): { label: "Ex-Dividend" | "Dividend"; date: string } | null {
  const refDate = now && !Number.isNaN(now.getTime()) ? now : new Date();
  const todayIso = refDate.toISOString().slice(0, 10);

  const explicitUpcoming = extractAllocatorIsoDateKey(
    item.upcoming_dividend_date,
  );
  const exDivIso = extractAllocatorIsoDateKey(item.ex_dividend_date);
  const divIso = extractAllocatorIsoDateKey(item.dividend_date);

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

function getImminentEarningsDays(
  catalyst: api.MarketCatalystItem | undefined,
): number | null {
  if (!catalyst) return null;
  const rawDays = catalyst.days_to_earnings;
  if (
    typeof rawDays !== "number" ||
    !Number.isFinite(rawDays) ||
    rawDays < 0 ||
    rawDays > IMMINENT_EARNINGS_DAYS
  ) {
    return null;
  }
  return Math.round(rawDays);
}

function getImminentEarningsInfo(
  row: AllocatedPositionRow,
  catalyst: api.MarketCatalystItem | undefined,
): ImminentEarningsInfo | null {
  if (row.status !== "sized") return null;
  const days = getImminentEarningsDays(catalyst);
  if (days == null) return null;
  const label = days === 0 ? "Earnings today" : `Earnings in ${days}d`;
  const dateText = catalyst?.earnings_date?.trim();
  const title = dateText
    ? `Earnings on ${dateText} — consider smaller size for overnight gap risk`
    : "Earnings within 14d — consider smaller size for overnight gap risk";
  return { days, label, title };
}

function getImminentDividendInfo(
  row: AllocatedPositionRow,
  catalyst: api.MarketCatalystItem | undefined,
): ImminentDividendInfo | null {
  if (row.status !== "sized" || !catalyst) return null;
  if (getImminentEarningsInfo(row, catalyst) != null) return null;
  const rawDays = catalyst.days_to_dividend;
  if (
    typeof rawDays !== "number" ||
    !Number.isFinite(rawDays) ||
    rawDays < 0 ||
    rawDays > IMMINENT_DIVIDEND_DAYS
  ) {
    return null;
  }
  const days = Math.round(rawDays);
  const label = days === 0 ? "Div today" : `Div in ${days}d`;
  const upcoming = resolveAllocatorUpcomingDividendDate(catalyst);
  const eventLabel = upcoming?.label ?? "Dividend";
  const dateText = upcoming?.date ?? catalyst.dividend_date?.trim() ?? null;
  const title = dateText
    ? `${eventLabel} on ${dateText} (${days}d)`
    : days === 0
      ? `${eventLabel} today`
      : `${eventLabel} in ${days}d`;
  return { days, label, title };
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function normalizeTicker(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function canonicalPortfolioSymbol(raw: string): string {
  const normalized = normalizePortfolioTicker(raw);
  if (!normalized) return "";
  const hkMatch = /^0*(\d{1,5})\.HK$/.exec(normalized);
  if (hkMatch) {
    const digits = hkMatch[1];
    return `${digits.length <= 4 ? digits.padStart(4, "0") : digits}.HK`;
  }
  return normalized;
}

function parseRiskPct(raw: string | null): AllocatorRiskPct | null {
  if (raw == null) return null;
  const parsed = Number(raw.trim());
  if (parsed === 0.5 || parsed === 1 || parsed === 2) {
    return parsed;
  }
  return null;
}

function sanitizeRiskPct(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_RISK_PCT;
  if (value === 0.5 || value === 1 || value === 2) return value;
  const clamped = Math.min(5, Math.max(0.25, value));
  return Math.round((clamped + Number.EPSILON) * 100) / 100;
}

function subscribeHeatRisk(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === OVERNIGHT_HEAT_RISK_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(OVERNIGHT_HEAT_RISK_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(OVERNIGHT_HEAT_RISK_EVENT, handleCustom);
  };
}

function getHeatRiskSnapshot(): AllocatorRiskPct {
  if (typeof window === "undefined") return DEFAULT_RISK_PCT;
  try {
    return (
      parseRiskPct(window.localStorage.getItem(OVERNIGHT_HEAT_RISK_STORAGE_KEY)) ??
      DEFAULT_RISK_PCT
    );
  } catch {
    return memoryRiskPct;
  }
}

function getServerHeatRiskSnapshot(): AllocatorRiskPct {
  return DEFAULT_RISK_PCT;
}

function writeHeatRisk(next: AllocatorRiskPct): void {
  memoryRiskPct = next;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OVERNIGHT_HEAT_RISK_STORAGE_KEY, String(next));
  } catch {
    /* ignore storage quota / private mode failures */
  }
  window.dispatchEvent(new Event(OVERNIGHT_HEAT_RISK_EVENT));
}

function subscribeTradeSizer(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === TRADE_SIZER_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(TRADE_SIZER_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(TRADE_SIZER_EVENT, handleCustom);
  };
}

function getTradeSizerRawSnapshot(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(TRADE_SIZER_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function getServerTradeSizerRawSnapshot(): string {
  return "";
}

function parseTradeSizerPrefs(raw: string): ParsedTradeSizerPrefs {
  const defaults: ParsedTradeSizerPrefs = {
    accountUsd: DEFAULT_USD_ACCOUNT,
    accountHkd: DEFAULT_HKD_ACCOUNT,
    riskPct: DEFAULT_RISK_PCT,
  };
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<ParsedTradeSizerPrefs> & {
      accountSize?: number;
    };
    const accountUsd = isPositiveFinite(parsed.accountUsd)
      ? parsed.accountUsd
      : isPositiveFinite(parsed.accountSize)
        ? parsed.accountSize
        : defaults.accountUsd;
    const accountHkd = isPositiveFinite(parsed.accountHkd)
      ? parsed.accountHkd
      : defaults.accountHkd;
    const riskPct =
      parsed.riskPct === 0.5 || parsed.riskPct === 1 || parsed.riskPct === 2
        ? parsed.riskPct
        : defaults.riskPct;
    return { accountUsd, accountHkd, riskPct };
  } catch {
    return defaults;
  }
}

function writeAccountSizeNonDestructively(
  market: "us" | "hk",
  nextAmount: number,
): void {
  if (typeof window === "undefined") return;
  const clamped =
    Number.isFinite(nextAmount) && nextAmount >= 0 ? Math.round(nextAmount) : 0;
  try {
    const raw = window.localStorage.getItem(TRADE_SIZER_STORAGE_KEY);
    const existing =
      raw && raw.trim()
        ? (JSON.parse(raw) as Record<string, unknown>)
        : ({} as Record<string, unknown>);
    const base = parseTradeSizerPrefs(raw ?? "");
    const merged: Record<string, unknown> = {
      ...existing,
      accountUsd: market === "us" ? clamped : base.accountUsd,
      accountHkd: market === "hk" ? clamped : base.accountHkd,
      riskPct: base.riskPct,
    };
    window.localStorage.setItem(TRADE_SIZER_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    /* ignore storage quota / private mode failures */
  }
  window.dispatchEvent(new Event(TRADE_SIZER_EVENT));
}

function fmtPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtCash(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const abs = round2(Math.abs(value));
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  return `${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatAnimatedCash(
  target: number,
  value: number,
  prefix: string,
): string {
  const isWholeTarget = Math.abs(target - Math.round(target)) < 0.005;
  return fmtCash(isWholeTarget ? Math.round(value) : value, prefix);
}

function formatLotsLabel(lots: number): string {
  return `${lots.toLocaleString("en-US")} ${lots === 1 ? "lot" : "lots"}`;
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

function isSameRunWindow(
  anchorMs: number,
  candidateMs: number,
  anchorCreatedAt: string,
  candidateCreatedAt: string,
): boolean {
  if (Number.isFinite(anchorMs) && Number.isFinite(candidateMs)) {
    return Math.abs(anchorMs - candidateMs) <= NEWER_RUN_THRESHOLD_MS;
  }
  return anchorCreatedAt === candidateCreatedAt;
}

function isCompatibleCardTime(anchorMs: number, candidateMs: number): boolean {
  if (!Number.isFinite(anchorMs) || !Number.isFinite(candidateMs)) return true;
  return Math.abs(anchorMs - candidateMs) <= SESSION_COMPAT_WINDOW_MS;
}

function isCompatibleSpot(
  anchorSpot: number,
  candidateSpot: number,
  tolerance: number = SNAPSHOT_COMPAT_SPOT_DRIFT,
): boolean {
  return Math.abs(candidateSpot - anchorSpot) / anchorSpot <= tolerance;
}

/**
 * Select the card ID to lazily hydrate for a watchlist row, applying the same
 * 10-minute newer-run rule used by TickerBoard and TickerComparePanel so an
 * older high-conviction card never blocks hydration of a newer snapshot run.
 */
export function selectAllocatorHydrationCardId(
  row: AllocatorWatchlistRow,
): number | null {
  if (row.cards.length === 0) {
    return row.leadCardId ?? null;
  }

  const newestCard = [...row.cards].sort(compareCardsNewestFirst)[0];
  const leadCard =
    row.leadCardId != null
      ? (row.cards.find((card) => card.id === row.leadCardId) ?? null)
      : null;

  if (!leadCard) {
    return newestCard.id;
  }

  const newestMs = Date.parse(newestCard.created_at);
  const leadMs = Date.parse(leadCard.created_at);
  if (newestCard.id !== leadCard.id) {
    const isNewerRun =
      Number.isFinite(newestMs) && Number.isFinite(leadMs)
        ? newestMs - leadMs > NEWER_RUN_THRESHOLD_MS
        : newestCard.created_at > leadCard.created_at;
    if (isNewerRun) {
      return newestCard.id;
    }
  }

  return leadCard.id;
}

function buildCacheTarget(
  row: AllocatorWatchlistRow,
): { cacheKey: string; targetCardId: number } | null {
  const targetCardId = selectAllocatorHydrationCardId(row);
  if (targetCardId == null) return null;
  const ticker = normalizeTicker(row.ticker);
  const targetCard =
    row.cards.find((c) => c.id === targetCardId) ?? row.cards[0] ?? null;
  const stamp = targetCard?.created_at ?? "";
  return {
    cacheKey: `${ticker}:${targetCardId}:${stamp}`,
    targetCardId,
  };
}

function pickDirectionalStop(
  signal: AllocatorSignal,
  spot: number,
  levels: {
    support: number | null;
    resistance: number | null;
    invalidation: number | null;
    sma50: number | null;
  },
): { stop: number | null; stopBasis: string | null } {
  const roundedSpot = round2(spot);
  if (signal === "BEARISH") {
    if (isPositiveFinite(levels.resistance) && levels.resistance > roundedSpot) {
      return { stop: round2(levels.resistance), stopBasis: "Resistance" };
    }
    if (
      isPositiveFinite(levels.invalidation) &&
      levels.invalidation > roundedSpot
    ) {
      return { stop: round2(levels.invalidation), stopBasis: "Invalidation" };
    }
    if (isPositiveFinite(levels.sma50) && levels.sma50 > roundedSpot) {
      return { stop: round2(levels.sma50), stopBasis: "50d SMA" };
    }
    return { stop: null, stopBasis: null };
  }

  if (isPositiveFinite(levels.support) && levels.support < roundedSpot) {
    return { stop: round2(levels.support), stopBasis: "Support" };
  }
  if (
    isPositiveFinite(levels.invalidation) &&
    levels.invalidation < roundedSpot
  ) {
    return { stop: round2(levels.invalidation), stopBasis: "Invalidation" };
  }
  if (isPositiveFinite(levels.sma50) && levels.sma50 < roundedSpot) {
    return { stop: round2(levels.sma50), stopBasis: "50d SMA" };
  }
  return { stop: null, stopBasis: null };
}

function pickDirectionalTarget(
  signal: AllocatorSignal,
  spot: number,
  levels: {
    support: number | null;
    resistance: number | null;
  },
): number | null {
  const roundedSpot = round2(spot);
  if (signal === "BEARISH") {
    if (isPositiveFinite(levels.support) && levels.support < roundedSpot) {
      return round2(levels.support);
    }
    return null;
  }
  if (isPositiveFinite(levels.resistance) && levels.resistance > roundedSpot) {
    return round2(levels.resistance);
  }
  return null;
}

function extractAllocatorRowLevelsDetailed(
  row: AllocatorWatchlistRow,
  hydratedCard?: SignalCard | null,
): DetailedRowLevels {
  const ticker = normalizeTicker(row.ticker);
  const normalizedHydrated = hydratedCard
    ? normalizeCardTelemetry(hydratedCard)
    : null;
  const hydratedMatchesTicker =
    normalizedHydrated != null &&
    (!normalizedHydrated.ticker ||
      normalizeTicker(normalizedHydrated.ticker) === ticker);

  const byId = new Map<number, SignalCard>();
  for (const rawCard of row.cards) {
    const normalized = normalizeCardTelemetry(rawCard);
    const existing = byId.get(normalized.id);
    if (
      !existing ||
      telemetryRichnessScore(normalized) > telemetryRichnessScore(existing)
    ) {
      byId.set(normalized.id, normalized);
    }
  }

  if (normalizedHydrated && hydratedMatchesTicker) {
    const existing = byId.get(normalizedHydrated.id);
    if (existing) {
      byId.set(normalizedHydrated.id, {
        ...existing,
        ...normalizedHydrated,
        price_snapshot: normalizedHydrated.price_snapshot?.length
          ? normalizedHydrated.price_snapshot
          : existing.price_snapshot,
        technical_snapshot: normalizedHydrated.technical_snapshot?.length
          ? normalizedHydrated.technical_snapshot
          : existing.technical_snapshot,
        key_risk: normalizedHydrated.key_risk || existing.key_risk,
        horizons: normalizedHydrated.horizons ?? existing.horizons,
        numerical_claims: normalizedHydrated.numerical_claims?.length
          ? normalizedHydrated.numerical_claims
          : existing.numerical_claims,
      });
    } else {
      byId.set(normalizedHydrated.id, normalizedHydrated);
    }
  }

  const entries = Array.from(byId.values()).map((card) => ({
    card,
    score: telemetryRichnessScore(card),
    createdAtMs: Date.parse(card.created_at),
    isAligned: card.signal === row.signal,
    isHydrated:
      normalizedHydrated != null &&
      hydratedMatchesTicker &&
      card.id === normalizedHydrated.id,
    levels: extractPriceLevels(card),
  }));

  let currency: "USD" | "HKD" = ticker.endsWith(".HK") ? "HKD" : "USD";
  let spot: number | null = null;
  let support: number | null = null;
  let resistance: number | null = null;
  let invalidation: number | null = null;
  let sma50: number | null = null;

  const snapshotEntries = entries.filter((entry) => entry.score > 0);
  if (snapshotEntries.length > 0) {
    // Select the newest snapshot-bearing run (created_at / id descending) so an
    // older seeded run can never contaminate a newer live snapshot.
    const newestSnapshots = [...snapshotEntries].sort((a, b) =>
      compareCardsNewestFirst(a.card, b.card),
    );
    const freshestSnapshot = newestSnapshots[0];
    const freshCohort = newestSnapshots
      .filter((entry) =>
        isSameRunWindow(
          freshestSnapshot.createdAtMs,
          entry.createdAtMs,
          freshestSnapshot.card.created_at,
          entry.card.created_at,
        ),
      )
      .sort((a, b) => {
        const spotDiff =
          (isPositiveFinite(b.levels.spotPrice) ? 1 : 0) -
          (isPositiveFinite(a.levels.spotPrice) ? 1 : 0);
        if (spotDiff !== 0) return spotDiff;
        if (b.score !== a.score) return b.score - a.score;
        const hydratedDiff = (b.isHydrated ? 1 : 0) - (a.isHydrated ? 1 : 0);
        if (hydratedDiff !== 0) return hydratedDiff;
        const alignedDiff = (b.isAligned ? 1 : 0) - (a.isAligned ? 1 : 0);
        if (alignedDiff !== 0) return alignedDiff;
        return compareCardsNewestFirst(a.card, b.card);
      });

    const anchor = freshCohort[0];
    const anchorSpot = isPositiveFinite(anchor.levels.spotPrice)
      ? anchor.levels.spotPrice
      : null;

    const sameRunNonSnapshots = entries
      .filter(
        (entry) =>
          entry.score === 0 &&
          isSameRunWindow(
            anchor.createdAtMs,
            entry.createdAtMs,
            anchor.card.created_at,
            entry.card.created_at,
          ) &&
          isCompatibleCardTime(anchor.createdAtMs, entry.createdAtMs),
      )
      .sort((a, b) => {
        const alignedDiff = (b.isAligned ? 1 : 0) - (a.isAligned ? 1 : 0);
        if (alignedDiff !== 0) return alignedDiff;
        return compareCardsNewestFirst(a.card, b.card);
      });

    const mergePool = [...freshCohort, ...sameRunNonSnapshots];
    for (const entry of mergePool) {
      const { levels } = entry;
      if (
        anchorSpot != null &&
        entry !== anchor &&
        isPositiveFinite(levels.spotPrice) &&
        !isCompatibleSpot(anchorSpot, levels.spotPrice)
      ) {
        continue;
      }
      if (levels.currency === "HKD") currency = "HKD";
      if (spot == null && isPositiveFinite(levels.spotPrice)) {
        spot = levels.spotPrice;
      }
      if (support == null && isPositiveFinite(levels.supportPrice)) {
        support = levels.supportPrice;
      }
      if (resistance == null && isPositiveFinite(levels.resistancePrice)) {
        resistance = levels.resistancePrice;
      }
      if (invalidation == null && isPositiveFinite(levels.invalidationPrice)) {
        invalidation = levels.invalidationPrice;
      }
      if (sma50 == null && isPositiveFinite(levels.sma50)) {
        sma50 = levels.sma50;
      }
    }

    // Secondary pass strictly within the same fresh run when spot came from a sibling card.
    if (
      spot != null &&
      (support == null ||
        resistance == null ||
        invalidation == null ||
        sma50 == null)
    ) {
      for (const entry of mergePool) {
        if (entry.levels.spotPrice != null) continue;
        const supplemented = extractPriceLevels({
          ...entry.card,
          price_snapshot: [
            { ticker: entry.card.ticker || ticker, price: spot, currency },
          ],
        });
        if (support == null && isPositiveFinite(supplemented.supportPrice)) {
          support = supplemented.supportPrice;
        }
        if (
          resistance == null &&
          isPositiveFinite(supplemented.resistancePrice)
        ) {
          resistance = supplemented.resistancePrice;
        }
        if (
          invalidation == null &&
          isPositiveFinite(supplemented.invalidationPrice)
        ) {
          invalidation = supplemented.invalidationPrice;
        }
        if (sma50 == null && isPositiveFinite(supplemented.sma50)) {
          sma50 = supplemented.sma50;
        }
      }
    }

    // CRITICAL COHERENCE RULE: when a snapshot card supplies spot + directional stop,
    // ALWAYS preserve the snapshot card's own coherent spot rather than overriding it
    // with an older/divergent watchlist quotePrice. Only fall back to quotePrice when
    // cards omit spotPrice, or when quotePrice is within ±5% of snapshot spot and
    // strictly on the valid side of stop.
    if (isPositiveFinite(spot)) {
      const snapshotPicked = pickDirectionalStop(row.signal, spot, {
        support,
        resistance,
        invalidation,
        sma50,
      });
      if (snapshotPicked.stop != null) {
        return {
          spot: round2(spot),
          stop: snapshotPicked.stop,
          stopBasis: snapshotPicked.stopBasis,
          target: pickDirectionalTarget(row.signal, spot, {
            support,
            resistance,
          }),
          fromSnapshot: true,
          anchorCardId: anchor.card.id,
        };
      }

      if (
        isPositiveFinite(row.quotePrice) &&
        isCompatibleSpot(spot, row.quotePrice, QUOTE_SPOT_COHERENCE_DRIFT)
      ) {
        const quotePicked = pickDirectionalStop(row.signal, row.quotePrice, {
          support,
          resistance,
          invalidation,
          sma50,
        });
        if (quotePicked.stop != null) {
          return {
            spot: round2(row.quotePrice),
            stop: quotePicked.stop,
            stopBasis: quotePicked.stopBasis,
            target: pickDirectionalTarget(row.signal, row.quotePrice, {
              support,
              resistance,
            }),
            fromSnapshot: true,
            anchorCardId: anchor.card.id,
          };
        }
      }

      return {
        spot: round2(spot),
        stop: null,
        stopBasis: null,
        target: pickDirectionalTarget(row.signal, spot, {
          support,
          resistance,
        }),
        fromSnapshot: true,
        anchorCardId: anchor.card.id,
      };
    }

    if (isPositiveFinite(row.quotePrice)) {
      const quotePicked = pickDirectionalStop(row.signal, row.quotePrice, {
        support,
        resistance,
        invalidation,
        sma50,
      });
      return {
        spot: round2(row.quotePrice),
        stop: quotePicked.stop,
        stopBasis: quotePicked.stopBasis,
        target: pickDirectionalTarget(row.signal, row.quotePrice, {
          support,
          resistance,
        }),
        fromSnapshot: true,
        anchorCardId: anchor.card.id,
      };
    }

    return {
      spot: null,
      stop: null,
      stopBasis: null,
      target: null,
      fromSnapshot: true,
      anchorCardId: anchor.card.id,
    };
  }

  // Fallback path when no card carries an embedded snapshot yet: restrict to the
  // newest run cohort (10m rule) so older claims never mix with newer cards.
  const newestEntries = [...entries].sort((a, b) =>
    compareCardsNewestFirst(a.card, b.card),
  );
  const freshestEntry = newestEntries[0] ?? null;
  const freshCohort = freshestEntry
    ? newestEntries
        .filter((entry) =>
          isSameRunWindow(
            freshestEntry.createdAtMs,
            entry.createdAtMs,
            freshestEntry.card.created_at,
            entry.card.created_at,
          ),
        )
        .sort((a, b) => {
          const hydratedDiff = (b.isHydrated ? 1 : 0) - (a.isHydrated ? 1 : 0);
          if (hydratedDiff !== 0) return hydratedDiff;
          const alignedDiff = (b.isAligned ? 1 : 0) - (a.isAligned ? 1 : 0);
          if (alignedDiff !== 0) return alignedDiff;
          return compareCardsNewestFirst(a.card, b.card);
        })
    : [];

  for (const { levels } of freshCohort) {
    if (levels.currency === "HKD") currency = "HKD";
    if (spot == null && isPositiveFinite(levels.spotPrice)) {
      spot = levels.spotPrice;
    }
    if (support == null && isPositiveFinite(levels.supportPrice)) {
      support = levels.supportPrice;
    }
    if (resistance == null && isPositiveFinite(levels.resistancePrice)) {
      resistance = levels.resistancePrice;
    }
    if (invalidation == null && isPositiveFinite(levels.invalidationPrice)) {
      invalidation = levels.invalidationPrice;
    }
    if (sma50 == null && isPositiveFinite(levels.sma50)) {
      sma50 = levels.sma50;
    }
  }

  const cardSpot = spot;
  if (spot == null && isPositiveFinite(row.quotePrice)) {
    spot = row.quotePrice;
  }

  // Secondary pass strictly within the fresh cohort when spot came from quote or sibling.
  if (
    spot != null &&
    (support == null ||
      resistance == null ||
      invalidation == null ||
      sma50 == null)
  ) {
    for (const { card, levels } of freshCohort) {
      if (levels.spotPrice != null) continue;
      const supplemented = extractPriceLevels({
        ...card,
        price_snapshot: [{ ticker: card.ticker || ticker, price: spot, currency }],
      });
      if (support == null && isPositiveFinite(supplemented.supportPrice)) {
        support = supplemented.supportPrice;
      }
      if (
        resistance == null &&
        isPositiveFinite(supplemented.resistancePrice)
      ) {
        resistance = supplemented.resistancePrice;
      }
      if (
        invalidation == null &&
        isPositiveFinite(supplemented.invalidationPrice)
      ) {
        invalidation = supplemented.invalidationPrice;
      }
      if (sma50 == null && isPositiveFinite(supplemented.sma50)) {
        sma50 = supplemented.sma50;
      }
    }
  }

  if (!isPositiveFinite(spot)) {
    return {
      spot: null,
      stop: null,
      stopBasis: null,
      target: null,
      fromSnapshot: false,
      anchorCardId: freshestEntry?.card.id ?? null,
    };
  }

  const picked = pickDirectionalStop(row.signal, spot, {
    support,
    resistance,
    invalidation,
    sma50,
  });

  if (
    picked.stop == null &&
    cardSpot != null &&
    isPositiveFinite(row.quotePrice) &&
    isCompatibleSpot(cardSpot, row.quotePrice, QUOTE_SPOT_COHERENCE_DRIFT)
  ) {
    const quotePicked = pickDirectionalStop(row.signal, row.quotePrice, {
      support,
      resistance,
      invalidation,
      sma50,
    });
    if (quotePicked.stop != null) {
      return {
        spot: round2(row.quotePrice),
        stop: quotePicked.stop,
        stopBasis: quotePicked.stopBasis,
        target: pickDirectionalTarget(row.signal, row.quotePrice, {
          support,
          resistance,
        }),
        fromSnapshot: false,
        anchorCardId: freshestEntry?.card.id ?? null,
      };
    }
  }

  return {
    spot: round2(spot),
    stop: picked.stop,
    stopBasis: picked.stopBasis,
    target: pickDirectionalTarget(row.signal, spot, {
      support,
      resistance,
    }),
    fromSnapshot: false,
    anchorCardId: freshestEntry?.card.id ?? null,
  };
}

/**
 * Extract honest, real technical levels from a watchlist row's cards (+ optional
 * hydrated lead card). Never invents synthetic price or stop levels.
 */
export function extractAllocatorRowLevels(
  row: AllocatorWatchlistRow,
  hydratedCard?: SignalCard | null,
): ExtractedRowLevels {
  const detailed = extractAllocatorRowLevelsDetailed(row, hydratedCard);
  return {
    spot: detailed.spot,
    stop: detailed.stop,
    stopBasis: detailed.stopBasis,
  };
}

/**
 * Pure deterministic multi-stock portfolio position sizing with strict 5.0%
 * Sleep-Well Portfolio Heat Cap, HKEX board-lot flooring, and fair cash capping.
 */
export function computePortfolioAllocation(
  input: PortfolioAllocationInput,
  halveRiskTickers?: ReadonlySet<string>,
): PortfolioAllocationSummary {
  const safeAccount = isPositiveFinite(input.accountSize) ? input.accountSize : 0;
  const safeRiskPct = sanitizeRiskPct(input.riskPerTradePct);
  const heatCapPct = isPositiveFinite(input.maxPortfolioHeatPct)
    ? input.maxPortfolioHeatPct
    : MAX_PORTFOLIO_HEAT_PCT;
  const currencyPrefix: "$" | "HK$" = input.market === "hk" ? "HK$" : "$";

  const normalizedHalveSet = new Set<string>();
  const collectHalveTickers = (source?: ReadonlySet<string>) => {
    if (!source) return;
    for (const rawTicker of source) {
      const sym = normalizeTicker(rawTicker);
      if (sym) normalizedHalveSet.add(sym);
    }
  };
  collectHalveTickers(input.halveRiskTickers);
  collectHalveTickers(halveRiskTickers);

  // Deduplicate by normalized ticker while preserving order.
  const seen = new Set<string>();
  const deduped: AllocationCandidateInput[] = [];
  for (const item of input.candidates) {
    const ticker = normalizeTicker(item.ticker);
    if (!ticker || seen.has(ticker)) continue;
    seen.add(ticker);
    deduped.push({ ...item, ticker });
  }

  interface WorkingItem {
    candidate: AllocationCandidateInput;
    side: AllocatorSide;
    spot: number | null;
    stop: number | null;
    target: number | null;
    plannedRr: number | null;
    stopBasis: string | null;
    stopDistancePct: number | null;
    riskPerShare: number | null;
    boardLotSize: number | null;
    oneLotCost: number | null;
    oneLotRisk: number | null;
    eligible: boolean;
    earningsHaircutApplied: boolean;
    riskShares: number;
    desiredNotional: number;
    finalShares: number;
    isCapitalCapped: boolean;
  }

  const working: WorkingItem[] = deduped.map((candidate) => {
    const side: AllocatorSide = candidate.signal === "BEARISH" ? "SHORT" : "LONG";
    const boardLotSize = getHkexBoardLotSize(candidate.ticker);
    const spot = isPositiveFinite(candidate.spot) ? round2(candidate.spot) : null;
    const stop = isPositiveFinite(candidate.stop) ? round2(candidate.stop) : null;

    let riskPerShare: number | null = null;
    let stopDistancePct: number | null = null;
    if (spot != null && stop != null) {
      const diff = side === "SHORT" ? round2(stop - spot) : round2(spot - stop);
      if (diff > 0) {
        riskPerShare = diff;
        stopDistancePct = round2((diff / spot) * 100);
      }
    }

    const eligible = spot != null && stop != null && riskPerShare != null && riskPerShare > 0;
    const rawTarget = isPositiveFinite(candidate.target)
      ? round2(candidate.target)
      : null;
    let target: number | null = null;
    let plannedRr: number | null = null;
    if (
      eligible &&
      spot != null &&
      rawTarget != null &&
      riskPerShare != null &&
      riskPerShare > 0
    ) {
      const rewardPerShare =
        side === "SHORT" ? round2(spot - rawTarget) : round2(rawTarget - spot);
      if (rewardPerShare > 0) {
        target = rawTarget;
        plannedRr = round2(rewardPerShare / riskPerShare);
      }
    }
    const earningsHaircutApplied =
      eligible && normalizedHalveSet.has(candidate.ticker);
    const oneLotCost =
      boardLotSize != null && spot != null ? round2(spot * boardLotSize) : null;
    const oneLotRisk =
      boardLotSize != null && riskPerShare != null
        ? round2(riskPerShare * boardLotSize)
        : null;

    return {
      candidate,
      side,
      spot,
      stop: eligible ? stop : null,
      target: eligible ? target : null,
      plannedRr: eligible ? plannedRr : null,
      stopBasis: eligible ? (candidate.stopBasis ?? null) : null,
      stopDistancePct,
      riskPerShare,
      boardLotSize,
      oneLotCost,
      oneLotRisk,
      eligible,
      earningsHaircutApplied,
      riskShares: 0,
      desiredNotional: 0,
      finalShares: 0,
      isCapitalCapped: false,
    };
  });

  const eligibleItems = working.filter((item) => item.eligible);
  const eligibleCount = eligibleItems.length;
  const rawCombinedHeatPct = round2(eligibleCount * safeRiskPct);
  const wasHeatScaled =
    eligibleCount > 0 && rawCombinedHeatPct > heatCapPct + 1e-9;
  const effectiveRiskPerTradePct =
    eligibleCount > 0
      ? wasHeatScaled
        ? heatCapPct / eligibleCount
        : safeRiskPct
      : safeRiskPct;
  const positionRiskBudget =
    safeAccount > 0 ? safeAccount * (effectiveRiskPerTradePct / 100) : 0;

  // Pass 1: Risk-based sizing (applying 0.5× per-ticker earnings haircut before
  // computing shares and snapping .HK tickers down to authentic whole board lots).
  for (const item of eligibleItems) {
    const rps = item.riskPerShare as number;
    const spot = item.spot as number;
    const itemRiskBudget = item.earningsHaircutApplied
      ? positionRiskBudget * 0.5
      : positionRiskBudget;
    const rawQty =
      itemRiskBudget > 0 ? Math.floor(itemRiskBudget / rps) : 0;
    if (item.boardLotSize != null) {
      const lots = Math.floor(rawQty / item.boardLotSize);
      item.riskShares = Math.max(0, lots) * item.boardLotSize;
    } else {
      item.riskShares = Math.max(0, rawQty);
    }
    item.desiredNotional = round2(item.riskShares * spot);
    item.finalShares = item.riskShares;
  }

  // Pass 2: Fair water-filling cash cap so total deployed never exceeds 100% of cash
  // and no single tight-stop position starves other setups.
  const totalDesiredNotional = eligibleItems.reduce(
    (sum, item) => sum + item.desiredNotional,
    0,
  );

  if (safeAccount > 0 && totalDesiredNotional > safeAccount + 1e-9) {
    let poolCash = safeAccount;
    let remaining = eligibleItems.filter((item) => item.desiredNotional > 0);
    let settled = false;

    while (!settled && remaining.length > 0) {
      const equalSlice = poolCash / remaining.length;
      const underCap = remaining.filter(
        (item) => item.desiredNotional <= equalSlice + 1e-9,
      );
      if (underCap.length === 0) {
        settled = true;
      } else {
        for (const item of underCap) {
          poolCash = Math.max(0, poolCash - item.desiredNotional);
        }
        remaining = remaining.filter(
          (item) => item.desiredNotional > equalSlice + 1e-9,
        );
      }
    }

    if (remaining.length > 0) {
      const cashSlice = poolCash / remaining.length;
      for (const item of remaining) {
        const spot = item.spot as number;
        const maxSharesByCash = Math.floor(cashSlice / spot);
        let cappedShares: number;
        if (item.boardLotSize != null) {
          const lots = Math.floor(maxSharesByCash / item.boardLotSize);
          cappedShares = Math.max(0, lots) * item.boardLotSize;
        } else {
          cappedShares = Math.max(0, maxSharesByCash);
        }
        if (cappedShares < item.riskShares) {
          item.finalShares = cappedShares;
          item.isCapitalCapped = true;
        }
      }
    }
  }

  // Build final rows and aggregate KPIs.
  let totalDeployed = 0;
  let combinedRiskDollars = 0;
  let sizedCount = 0;
  let belowOneLotCount = 0;
  let missingLevelsCount = 0;

  const rows: AllocatedPositionRow[] = working.map((item) => {
    let status: AllocatorRowStatus;
    if (!item.eligible) {
      status = "missing_levels";
      missingLevelsCount += 1;
    } else if (item.finalShares > 0) {
      status = "sized";
      sizedCount += 1;
    } else if (item.boardLotSize != null) {
      status = "below_one_lot";
      belowOneLotCount += 1;
    } else {
      status = "capital_exhausted";
    }

    const shares = status === "sized" ? item.finalShares : 0;
    const lots =
      item.boardLotSize != null ? Math.floor(shares / item.boardLotSize) : null;
    const notional =
      status === "sized" && item.spot != null ? round2(shares * item.spot) : 0;
    const maxRisk =
      status === "sized" && item.riskPerShare != null
        ? round2(shares * item.riskPerShare)
        : 0;
    const weightPct =
      safeAccount > 0 && notional > 0
        ? round2((notional / safeAccount) * 100)
        : 0;
    const riskPctOfAccount =
      safeAccount > 0 && maxRisk > 0
        ? round2((maxRisk / safeAccount) * 100)
        : 0;

    totalDeployed = round2(totalDeployed + notional);
    combinedRiskDollars = round2(combinedRiskDollars + maxRisk);

    return {
      ticker: item.candidate.ticker,
      name: item.candidate.name?.trim() || item.candidate.ticker,
      signal: item.candidate.signal,
      side: item.side,
      conviction:
        typeof item.candidate.conviction === "number" &&
        Number.isFinite(item.candidate.conviction)
          ? item.candidate.conviction
          : null,
      confidencePct:
        typeof item.candidate.confidencePct === "number" &&
        Number.isFinite(item.candidate.confidencePct)
          ? Math.round(item.candidate.confidencePct)
          : null,
      spot: item.spot,
      stop: item.stop,
      target: item.target,
      plannedRr: item.plannedRr,
      stopBasis: item.stopBasis,
      stopDistancePct: item.stopDistancePct,
      riskPerShare: item.riskPerShare,
      boardLotSize: item.boardLotSize,
      lots,
      shares,
      notional,
      weightPct,
      maxRisk,
      riskPctOfAccount,
      oneLotCost: item.oneLotCost,
      oneLotRisk: item.oneLotRisk,
      isCapitalCapped: item.isCapitalCapped,
      earningsHaircutApplied: item.earningsHaircutApplied,
      status,
    };
  });

  const deployedPct =
    safeAccount > 0 ? round2((totalDeployed / safeAccount) * 100) : 0;
  const remainingCash = round2(Math.max(0, safeAccount - totalDeployed));
  const combinedHeatPct =
    safeAccount > 0 ? round2((combinedRiskDollars / safeAccount) * 100) : 0;

  return {
    market: input.market,
    currencyPrefix,
    accountSize: safeAccount,
    requestedRiskPerTradePct: safeRiskPct,
    effectiveRiskPerTradePct: round2(effectiveRiskPerTradePct),
    heatCapPct,
    rawCombinedHeatPct,
    wasHeatScaled,
    eligibleCount,
    sizedCount,
    belowOneLotCount,
    missingLevelsCount,
    totalDeployed,
    deployedPct,
    remainingCash,
    combinedRiskDollars,
    combinedHeatPct,
    rows,
  };
}

export type AllocatorTableSortMode = "default" | "notional" | "risk" | "alpha";
export type AllocatorTableSideFilter = "all" | "long" | "short";

export interface FilterAndSortAllocatorRowsOptions {
  sizedOnly?: boolean;
  sortBy?: AllocatorTableSortMode;
  side?: AllocatorTableSideFilter;
  query?: string;
}

const ALLOCATOR_TABLE_SORT_OPTIONS: ReadonlyArray<{
  mode: AllocatorTableSortMode;
  label: string;
}> = [
  { mode: "default", label: "Priority" },
  { mode: "notional", label: "Largest" },
  { mode: "risk", label: "Risk %" },
  { mode: "alpha", label: "A–Z" },
];

const ALLOCATOR_SIDE_FILTER_OPTIONS: ReadonlyArray<{
  side: AllocatorTableSideFilter;
  label: string;
}> = [
  { side: "all", label: "All" },
  { side: "long", label: "Long" },
  { side: "short", label: "Short" },
];

function safeFiniteMetric(value: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function normalizeAllocatorHkexQuery(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return null;
  const match = /^(?:HKEX:)?0*([1-9]\d{0,4})(?:\.HK)?$/.exec(cleaned);
  if (!match) return null;
  const digits = match[1];
  const padded = digits.length <= 4 ? digits.padStart(4, "0") : digits;
  return `${padded}.HK`;
}

function canonicalizeHkexTickerForSearch(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  const match = /^0*([1-9]\d{0,4})\.HK$/.exec(cleaned);
  if (!match) return null;
  const digits = match[1];
  const padded = digits.length <= 4 ? digits.padStart(4, "0") : digits;
  return `${padded}.HK`;
}

/**
 * Pure non-mutating filter (status, side, ticker/name/HKEX-shorthand search) &
 * 4-lens sort helper for allocated candidate rows.
 * Preserves canonical engine order under `"default"` and always returns a fresh array.
 */
export function filterAndSortAllocatedRows(
  rows: readonly AllocatedPositionRow[],
  options: FilterAndSortAllocatorRowsOptions = {},
): AllocatedPositionRow[] {
  const {
    sizedOnly = false,
    sortBy = "default",
    side = "all",
    query = "",
  } = options;

  const trimmedQuery = typeof query === "string" ? query.trim() : "";
  const upperQuery = trimmedQuery.toUpperCase();
  const hkexCanonicalQuery = upperQuery
    ? normalizeAllocatorHkexQuery(upperQuery)
    : null;

  const filtered = rows.filter((row) => {
    if (sizedOnly && row.status !== "sized") return false;
    if (side === "long" && row.side !== "LONG") return false;
    if (side === "short" && row.side !== "SHORT") return false;
    if (upperQuery) {
      const tickerUpper = (row.ticker ?? "").trim().toUpperCase();
      const nameUpper = (row.name ?? "").trim().toUpperCase();
      const directMatch =
        tickerUpper.includes(upperQuery) || nameUpper.includes(upperQuery);
      if (!directMatch) {
        if (!hkexCanonicalQuery) return false;
        const rowCanonicalHkex = canonicalizeHkexTickerForSearch(tickerUpper);
        if (rowCanonicalHkex !== hkexCanonicalQuery) return false;
      }
    }
    return true;
  });

  if (sortBy === "default") {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    if (sortBy === "alpha") {
      return a.ticker.localeCompare(b.ticker);
    }

    const notionalA = safeFiniteMetric(a.notional);
    const notionalB = safeFiniteMetric(b.notional);
    const riskA = safeFiniteMetric(a.riskPctOfAccount);
    const riskB = safeFiniteMetric(b.riskPctOfAccount);

    if (sortBy === "notional") {
      const notionalDiff = notionalB - notionalA;
      if (Math.abs(notionalDiff) > 1e-9) return notionalDiff;
      const riskDiff = riskB - riskA;
      if (Math.abs(riskDiff) > 1e-9) return riskDiff;
      return a.ticker.localeCompare(b.ticker);
    }

    // sortBy === "risk"
    const riskDiff = riskB - riskA;
    if (Math.abs(riskDiff) > 1e-9) return riskDiff;
    const notionalDiff = notionalB - notionalA;
    if (Math.abs(notionalDiff) > 1e-9) return notionalDiff;
    return a.ticker.localeCompare(b.ticker);
  });
}

function sanitizeGapShockPct(value: number): AllocatorGapShockPct {
  if (value === 3 || value === 5) return value;
  return 0;
}

/**
 * Pure deterministic Overnight Gap Stress Test math:
 * adds adverse overnight gap slippage (`shares * spot * gapPct / 100`) beyond each
 * sized position's planned hard stop to reveal true worst-case portfolio drawdown.
 */
export function computePortfolioStressMetrics(
  allocation: PortfolioAllocationSummary,
  gapPctInput: number,
): PortfolioStressSummary {
  const gapPct = sanitizeGapShockPct(gapPctInput);
  const isStressed = gapPct > 0;
  const byTicker: Record<string, StressedPositionMetrics> = {};
  let totalGapSlippageDollars = 0;

  for (const row of allocation.rows) {
    const isSized =
      row.status === "sized" && row.shares > 0 && isPositiveFinite(row.spot);
    const plannedMaxLoss = isSized ? row.maxRisk : 0;
    const gapSlippage =
      isSized && isStressed && row.spot != null
        ? round2(row.shares * row.spot * (gapPct / 100))
        : 0;
    const stressedLoss = round2(plannedMaxLoss + gapSlippage);
    const stressedRiskPctOfAccount =
      allocation.accountSize > 0 && stressedLoss > 0
        ? round2((stressedLoss / allocation.accountSize) * 100)
        : 0;

    totalGapSlippageDollars = round2(totalGapSlippageDollars + gapSlippage);
    byTicker[row.ticker] = {
      ticker: row.ticker,
      plannedMaxLoss,
      gapSlippage,
      stressedLoss,
      stressedRiskPctOfAccount,
    };
  }

  const plannedLossDollars = allocation.combinedRiskDollars;
  const plannedHeatPct = allocation.combinedHeatPct;
  const stressedLossDollars = round2(plannedLossDollars + totalGapSlippageDollars);
  const stressedHeatPct =
    allocation.accountSize > 0
      ? round2((stressedLossDollars / allocation.accountSize) * 100)
      : 0;
  const slippageHeatDeltaPct = round2(
    Math.max(0, stressedHeatPct - plannedHeatPct),
  );
  const breachesCeiling =
    isStressed && stressedHeatPct > allocation.heatCapPct + 1e-9;

  let severity: PortfolioStressSummary["severity"] = "normal";
  if (isStressed) {
    if (!breachesCeiling) {
      severity = "within_cap";
    } else if (stressedHeatPct >= allocation.heatCapPct * 1.5 - 1e-9) {
      severity = "crimson";
    } else {
      severity = "amber";
    }
  }

  return {
    gapPct,
    isStressed,
    plannedLossDollars,
    plannedHeatPct,
    totalGapSlippageDollars,
    slippageHeatDeltaPct,
    stressedLossDollars,
    stressedHeatPct,
    heatCapPct: allocation.heatCapPct,
    breachesCeiling,
    severity,
    byTicker,
  };
}

function fmtWholeCurrency(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

function formatAllocatorFxEquiv(
  allocation: PortfolioAllocationSummary,
  fxRate: number,
  riskDollars: number = allocation.combinedRiskDollars,
  moneyMask?: string,
): string | null {
  if (
    !isPositiveFinite(fxRate) ||
    !isPositiveFinite(allocation.totalDeployed)
  ) {
    return null;
  }
  if (moneyMask) {
    return `≈ ${moneyMask} deployed · ${moneyMask} max risk (@ ${fxRate.toFixed(2)})`;
  }
  const targetPrefix: "$" | "HK$" = allocation.market === "us" ? "HK$" : "$";
  const convertedDeployed =
    allocation.market === "us"
      ? allocation.totalDeployed * fxRate
      : allocation.totalDeployed / fxRate;
  const convertedRisk =
    allocation.market === "us"
      ? riskDollars * fxRate
      : riskDollars / fxRate;
  return `≈ ${fmtWholeCurrency(convertedDeployed, targetPrefix)} deployed · ${fmtWholeCurrency(convertedRisk, targetPrefix)} max risk (@ ${fxRate.toFixed(2)})`;
}

export interface BasketFeeSummary {
  brokerLabel: string;
  sizedCount: number;
  totalOneWayFees: number;
  totalRoundTripFees: number;
  totalStampDutyOneWay: number;
  roundTripDragPct: number;
  netMaxLossWithFees: number;
}

export function computeBasketFeeSummary(
  sizedRows: readonly {
    ticker: string;
    shares: number;
    entryPrice: number;
    maxLoss: number;
  }[],
  isHk: boolean,
  broker: BrokerFeeProfileId,
): BasketFeeSummary {
  const brokerLabel = getBrokerFeeProfileLabel(broker);
  let sizedCount = 0;
  let totalNotional = 0;
  let totalGrossLoss = 0;
  let totalOneWayFees = 0;
  let totalRoundTripFees = 0;
  let totalStampDutyOneWay = 0;

  for (const row of sizedRows) {
    if (!isPositiveFinite(row.shares) || !isPositiveFinite(row.entryPrice)) {
      continue;
    }
    const notional = row.shares * row.entryPrice;
    if (!Number.isFinite(notional) || notional <= 0) {
      continue;
    }
    const estimate = computeTradeFeeEstimate({
      market: isHk ? "HKEX" : "US",
      notional,
      shares: row.shares,
      broker,
      sideCount: 2,
    });
    sizedCount += 1;
    totalNotional += notional;
    if (Number.isFinite(row.maxLoss) && row.maxLoss > 0) {
      totalGrossLoss += row.maxLoss;
    }
    totalOneWayFees += estimate.oneWayCost;
    totalRoundTripFees += estimate.roundTripCost;
    totalStampDutyOneWay += estimate.stampDutyOneWay;
  }

  const roundedOneWay = round2(totalOneWayFees);
  const roundedRoundTrip = round2(totalRoundTripFees);
  const roundedStampDuty = round2(totalStampDutyOneWay);
  const roundTripDragPct =
    totalNotional > 0 ? round2((roundedRoundTrip / totalNotional) * 100) : 0;
  const netMaxLossWithFees = round2(totalGrossLoss + roundedRoundTrip);

  return {
    brokerLabel,
    sizedCount,
    totalOneWayFees: roundedOneWay,
    totalRoundTripFees: roundedRoundTrip,
    totalStampDutyOneWay: roundedStampDuty,
    roundTripDragPct,
    netMaxLossWithFees,
  };
}

function fmtHkexOrderPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const decimals = Math.round(value * 1000) % 10 !== 0 ? 3 : 2;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/** Build a broker-ready (Futu / IBKR) multi-stock order sheet for clipboard export. */
export function buildPortfolioOrderTicketText(
  allocation: PortfolioAllocationSummary,
  generatedAt: Date = new Date(),
  gapShockPct: AllocatorGapShockPct = 0,
  fxRate?: number | null,
  feeSummary?: BasketFeeSummary | null,
  hideMoney: boolean = false,
): string {
  const isHk = allocation.market === "hk";
  const marketLabel = isHk ? "HKEX" : "US";
  const p = allocation.currencyPrefix;
  const dateStamp = Number.isNaN(generatedAt.getTime())
    ? new Date().toISOString().slice(0, 10)
    : generatedAt.toISOString().slice(0, 10);

  const riskNote = allocation.wasHeatScaled
    ? `Auto-scaled ${allocation.requestedRiskPerTradePct.toFixed(1)}% -> ${allocation.effectiveRiskPerTradePct.toFixed(2)}%/trade (${allocation.heatCapPct.toFixed(1)}% cap)`
    : `${allocation.requestedRiskPerTradePct.toFixed(1)}%/trade`;

  const accountText = hideMoney
    ? REPORT_HIDDEN_MONEY
    : fmtCash(allocation.accountSize, p);
  const deployedText = hideMoney
    ? REPORT_HIDDEN_MONEY
    : fmtCash(allocation.totalDeployed, p);

  const lines: string[] = [
    `MARKETPULSE PORTFOLIO ORDER TICKET — ${marketLabel} (${dateStamp})`,
    `Account: ${accountText} | Risk: ${riskNote} | Combined Heat: ${allocation.combinedHeatPct.toFixed(2)}% / ${allocation.heatCapPct.toFixed(1)}% Cap | Deployed: ${deployedText} (${allocation.deployedPct.toFixed(1)}%)`,
  ];

  const haircutRows = allocation.rows.filter(
    (r) => r.status === "sized" && r.earningsHaircutApplied,
  );
  if (haircutRows.length > 0) {
    lines.push(
      `Earnings Risk Haircut (0.5×): ${haircutRows.map((r) => r.ticker).join(", ")}`,
    );
  }

  const stress = computePortfolioStressMetrics(allocation, gapShockPct);
  if (stress.isStressed) {
    const shockLabel =
      stress.gapPct === 5 ? "-5% Tail Shock" : `-${stress.gapPct}% Gap Shock`;
    const ceilingNote = stress.breachesCeiling
      ? `BREACHES ${allocation.heatCapPct.toFixed(1)}% Sleep-Well cap`
      : `within ${allocation.heatCapPct.toFixed(1)}% Sleep-Well cap`;
    const stressedLossText = hideMoney
      ? REPORT_HIDDEN_MONEY
      : `-${fmtCash(stress.stressedLossDollars, p)}`;
    const gapSlippageText = hideMoney
      ? REPORT_HIDDEN_MONEY
      : `+${fmtCash(stress.totalGapSlippageDollars, p)}`;
    lines.push(
      `Overnight Stress (${shockLabel}): Stressed Heat ${stress.stressedHeatPct.toFixed(2)}% (${stressedLossText} worst-case | +${stress.slippageHeatDeltaPct.toFixed(2)}% / ${gapSlippageText} gap slippage vs planned · ${ceilingNote})`,
    );
  }

  lines.push(
    "",
    "| Ticker | Side | Spot | Hard Stop | Size | Notional | Max Risk | Broker GTC |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  );

  const sizedRows = allocation.rows.filter((r) => r.status === "sized");
  const hkexTickNotes: string[] = [];
  for (const row of sizedRows) {
    const sizeText =
      row.boardLotSize != null && row.lots != null
        ? `${row.shares.toLocaleString("en-US")} sh (${formatLotsLabel(row.lots)})`
        : `${row.shares.toLocaleString("en-US")} sh`;
    const displaySpot =
      row.spot != null
        ? isHk
          ? roundToHkexTick(row.spot, "nearest")
          : row.spot
        : null;
    const displayStop =
      row.stop != null
        ? isHk
          ? roundToHkexTick(row.stop, row.side === "SHORT" ? "up" : "down")
          : row.stop
        : null;
    const spotText =
      displaySpot != null
        ? isHk
          ? fmtHkexOrderPrice(displaySpot, p)
          : fmtPrice(displaySpot, p)
        : "—";
    const stopText =
      displayStop != null
        ? `${isHk ? fmtHkexOrderPrice(displayStop, p) : fmtPrice(displayStop, p)}${row.stopBasis ? ` (${row.stopBasis})` : ""}`
        : "—";
    if (isHk && displaySpot != null && displayStop != null) {
      const tickLabel = formatHkexTickSize(getHkexTickSize(displaySpot));
      hkexTickNotes.push(
        `${row.ticker}: Entry ${fmtHkexOrderPrice(displaySpot, p)} / Stop ${fmtHkexOrderPrice(displayStop, p)} (${tickLabel} tick)`,
      );
    }
    const brokerGtcText =
      row.side === "SHORT" ? "LIMIT SELL · GTC" : "LIMIT BUY · GTC";
    const notionalText = hideMoney
      ? REPORT_HIDDEN_MONEY
      : fmtCash(row.notional, p);
    const maxRiskText = hideMoney
      ? REPORT_HIDDEN_MONEY
      : `-${fmtCash(row.maxRisk, p)}`;
    lines.push(
      `| ${row.ticker} | ${row.side} | ${spotText} | ${stopText} | ${sizeText} | ${notionalText} (${row.weightPct.toFixed(1)}%) | ${maxRiskText} (${row.riskPctOfAccount.toFixed(2)}%) | ${brokerGtcText} |`,
    );
  }

  const belowOneLotRows = allocation.rows.filter((r) => r.status === "below_one_lot");
  if (belowOneLotRows.length > 0) {
    lines.push("");
    lines.push(
      `Skipped (below 1 HKEX board lot): ${belowOneLotRows
        .map(
          (r) =>
            `${r.ticker} (min ${r.oneLotCost != null ? (hideMoney ? REPORT_HIDDEN_MONEY : fmtCash(r.oneLotCost, p)) : "1 lot"}/lot)`,
        )
        .join(", ")}`,
    );
  }

  const missingRows = allocation.rows.filter((r) => r.status === "missing_levels");
  if (missingRows.length > 0) {
    lines.push("");
    lines.push(
      `Needs technical stop (run desk): ${missingRows.map((r) => r.ticker).join(", ")}`,
    );
  }

  const hasFeeNote = feeSummary != null && feeSummary.sizedCount > 0;
  if (hkexTickNotes.length > 0 || hasFeeNote) {
    lines.push("");
    if (hkexTickNotes.length > 0) {
      lines.push(
        `- HKEX Rule 501 Tick Precision: ${hkexTickNotes.join(" · ")}`,
      );
    }
    if (hasFeeNote) {
      const oneWayText = hideMoney
        ? REPORT_HIDDEN_MONEY
        : fmtPrice(feeSummary.totalOneWayFees, p);
      const stampDutySegment =
        isHk && feeSummary.totalStampDutyOneWay > 0
          ? hideMoney
            ? ` (incl. ${REPORT_HIDDEN_MONEY} stamp duty)`
            : ` (incl. ${fmtCash(feeSummary.totalStampDutyOneWay, "HK$")} stamp duty)`
          : "";
      const roundTripText = hideMoney
        ? REPORT_HIDDEN_MONEY
        : fmtPrice(feeSummary.totalRoundTripFees, p);
      const netMaxLossText = hideMoney
        ? REPORT_HIDDEN_MONEY
        : `-${fmtPrice(feeSummary.netMaxLossWithFees, p)}`;
      lines.push(
        `- Est. Basket Fees (${feeSummary.brokerLabel}): 1-Way ${oneWayText}${stampDutySegment} | Round-Trip ${roundTripText} (${feeSummary.roundTripDragPct.toFixed(2)}%) | Net Max Loss: ${netMaxLossText}`,
      );
    }
  }

  const fxEquivLine =
    fxRate != null
      ? formatAllocatorFxEquiv(
          allocation,
          fxRate,
          stress.isStressed
            ? stress.stressedLossDollars
            : allocation.combinedRiskDollars,
          hideMoney ? REPORT_HIDDEN_MONEY : undefined,
        )
      : null;
  if (fxEquivLine) {
    lines.push("");
    lines.push(
      `FX Reference (${allocation.market === "us" ? "HKD Equiv" : "USD Equiv"}): ${fxEquivLine}`,
    );
  }

  lines.push("");
  lines.push(
    "Disclaimer: Math-only position sizing helper based on latest MarketPulse technical stops — not financial advice. Verify live quotes, board lots, and broker order rules before placing trades.",
  );

  return lines.join("\n");
}

const ALLOCATOR_BASKET_CSV_HEADERS = [
  "Ticker",
  "Name",
  "Market",
  "Side",
  "OrderType",
  "TimeInForce",
  "Shares",
  "BoardLots",
  "Currency",
  "Entry",
  "Stop",
  "Target",
  "PlannedRR",
  "PlannedRisk",
  "RiskPct",
  "Notional",
] as const;

/**
 * Neutralize spreadsheet formula triggers (=, +, -, @, tab, CR) on text fields
 * and quote per RFC-4180 (matching buildTradeJournalCsv in trade-journal-store.ts).
 */
function escapeAllocatorCsvTextCell(value: string | null | undefined): string {
  if (value == null) return "";
  let text = String(value);
  if (text.length > 0) {
    // Neutralize leading spreadsheet formula characters (including after leading spaces/tabs)
    if (/^[=+\-@\t\r]/.test(text) || /^[\s]+[=+\-@]/.test(text)) {
      text = `'${text}`;
    }
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

function formatAllocatorCsvNumericCell(
  value: number | null | undefined,
  decimals?: number,
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  return decimals != null ? value.toFixed(decimals) : String(value);
}

/** Build the dated CSV download filename for an allocator order basket. */
export function allocatorBasketCsvFilename(
  market: "us" | "hk",
  now: Date = new Date(),
): string {
  const safeDate =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const dateStamp = safeDate.toISOString().slice(0, 10);
  const safeMarket: "us" | "hk" = market === "hk" ? "hk" : "us";
  return `marketpulse-basket-${safeMarket}-${dateStamp}.csv`;
}

/**
 * Build a strict RFC-4180 CSV order basket for Excel / Google Sheets / Futu
 * containing ONLY active included `sized` rows (never below_one_lot, missing_levels,
 * capital_exhausted, or excluded tickers) with formula-injection protection on text fields.
 */
export function buildAllocatorBasketCsv(
  allocation: PortfolioAllocationSummary,
  excludedTickers?: ReadonlySet<string> | readonly string[],
): string {
  const excludedSet = new Set<string>();
  if (excludedTickers) {
    for (const rawTicker of excludedTickers) {
      const sym = normalizeTicker(rawTicker);
      if (sym) excludedSet.add(sym);
    }
  }

  const lines: string[] = [
    ALLOCATOR_BASKET_CSV_HEADERS.map(escapeAllocatorCsvTextCell).join(","),
  ];

  for (const row of allocation.rows) {
    const sym = normalizeTicker(row.ticker);
    if (row.status !== "sized" || row.shares <= 0 || excludedSet.has(sym)) {
      continue;
    }

    const isHkRow =
      allocation.market === "hk" ||
      sym.endsWith(".HK") ||
      row.boardLotSize != null;
    const marketCode = isHkRow ? "HKEX" : "US";
    const currencyCode = isHkRow ? "HKD" : "USD";
    const boardLots =
      isHkRow && row.lots != null && Number.isFinite(row.lots) && row.lots > 0
        ? Math.floor(row.lots)
        : isHkRow &&
            row.boardLotSize != null &&
            row.boardLotSize > 0 &&
            row.shares > 0
          ? Math.floor(row.shares / row.boardLotSize)
          : null;

    const resolvedTarget =
      isPositiveFinite(row.target) &&
      row.spot != null &&
      (row.side === "SHORT" ? row.target < row.spot : row.target > row.spot)
        ? round2(row.target)
        : null;
    const resolvedPlannedRr = isPositiveFinite(row.plannedRr)
      ? round2(row.plannedRr)
      : resolvedTarget != null &&
          row.spot != null &&
          isPositiveFinite(row.riskPerShare)
        ? round2(Math.abs(resolvedTarget - row.spot) / row.riskPerShare)
        : null;

    const cells: string[] = [
      escapeAllocatorCsvTextCell(row.ticker),
      escapeAllocatorCsvTextCell(row.name),
      escapeAllocatorCsvTextCell(marketCode),
      escapeAllocatorCsvTextCell(row.side),
      escapeAllocatorCsvTextCell("LIMIT"),
      escapeAllocatorCsvTextCell("GTC"),
      formatAllocatorCsvNumericCell(Math.round(row.shares)),
      boardLots != null ? formatAllocatorCsvNumericCell(boardLots) : "",
      escapeAllocatorCsvTextCell(currencyCode),
      formatAllocatorCsvNumericCell(row.spot, 2),
      formatAllocatorCsvNumericCell(row.stop, 2),
      formatAllocatorCsvNumericCell(resolvedTarget, 2),
      formatAllocatorCsvNumericCell(resolvedPlannedRr, 2),
      formatAllocatorCsvNumericCell(row.maxRisk, 2),
      formatAllocatorCsvNumericCell(row.riskPctOfAccount, 2),
      formatAllocatorCsvNumericCell(row.notional, 2),
    ];

    lines.push(cells.join(","));
  }

  return lines.join("\r\n");
}

export interface BuildRiskAllocatorNoteSummaryInput {
  topRow: AllocatedPositionRow;
  market: "us" | "hk";
  riskPct: number;
  hideMoney?: boolean;
}

/**
 * Pure 1-line note builder for saving the top sized risk-allocator setup into
 * the private per-ticker notebook (`ticker-notes-store`). Strictly capped at
 * `TICKER_NOTE_MAX_LENGTH` (200 chars) with clean `…` truncation, and omits
 * raw notional & max-loss dollar totals when `hideMoney` is active while
 * keeping Entry/Stop/Target unit prices and risk % readable.
 */
export function buildRiskAllocatorNoteSummary({
  topRow,
  market,
  riskPct,
  hideMoney = false,
}: BuildRiskAllocatorNoteSummaryInput): string {
  const ticker =
    typeof topRow.ticker === "string"
      ? topRow.ticker
          .replace(/[\r\n]+/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .toUpperCase()
      : "";
  const isHk =
    market === "hk" || ticker.endsWith(".HK") || topRow.boardLotSize != null;
  const prefix: "$" | "HK$" = isHk ? "HK$" : "$";
  const side: AllocatorSide = topRow.side === "SHORT" ? "SHORT" : "LONG";

  const shares =
    typeof topRow.shares === "number" &&
    Number.isFinite(topRow.shares) &&
    topRow.shares > 0
      ? Math.round(topRow.shares)
      : 0;
  const lots =
    typeof topRow.lots === "number" &&
    Number.isFinite(topRow.lots) &&
    topRow.lots > 0
      ? Math.floor(topRow.lots)
      : typeof topRow.boardLotSize === "number" &&
          Number.isFinite(topRow.boardLotSize) &&
          topRow.boardLotSize > 0 &&
          shares > 0
        ? Math.floor(shares / topRow.boardLotSize)
        : null;
  const sizeText =
    lots != null && lots > 0
      ? `${shares.toLocaleString("en-US")} sh (${formatLotsLabel(lots)})`
      : `${shares.toLocaleString("en-US")} sh`;

  const leadSegment = [side, ticker, sizeText].filter(Boolean).join(" ");
  const segments: string[] = [`[Risk Allocator] ${leadSegment}`];

  if (isPositiveFinite(topRow.spot)) {
    segments.push(`Entry ${fmtPrice(topRow.spot, prefix)}`);
  }
  if (isPositiveFinite(topRow.stop)) {
    segments.push(`Stop ${fmtPrice(topRow.stop, prefix)}`);
  }

  const validTarget =
    isPositiveFinite(topRow.target) &&
    (topRow.spot == null ||
      (side === "SHORT"
        ? topRow.target < topRow.spot
        : topRow.target > topRow.spot))
      ? round2(topRow.target)
      : null;
  const riskPerShare = isPositiveFinite(topRow.riskPerShare)
    ? topRow.riskPerShare
    : isPositiveFinite(topRow.spot) && isPositiveFinite(topRow.stop)
      ? round2(Math.abs(topRow.spot - topRow.stop))
      : null;
  const resolvedRr = isPositiveFinite(topRow.plannedRr)
    ? round2(topRow.plannedRr)
    : validTarget != null &&
        isPositiveFinite(topRow.spot) &&
        isPositiveFinite(riskPerShare)
      ? round2(Math.abs(validTarget - topRow.spot) / riskPerShare)
      : null;

  if (validTarget != null) {
    const rrSuffix =
      resolvedRr != null ? ` (${resolvedRr.toFixed(1)}:1 R:R)` : "";
    segments.push(`Tgt ${fmtPrice(validTarget, prefix)}${rrSuffix}`);
  } else if (resolvedRr != null) {
    segments.push(`R:R ${resolvedRr.toFixed(1)}:1`);
  }

  const safeRiskPct =
    typeof riskPct === "number" && Number.isFinite(riskPct) && riskPct > 0
      ? round2(riskPct)
      : isPositiveFinite(topRow.riskPctOfAccount)
        ? round2(topRow.riskPctOfAccount)
        : DEFAULT_RISK_PCT;
  const riskPctText = `${Number(safeRiskPct.toFixed(2))}%`;

  if (hideMoney) {
    segments.push(`Risk ${riskPctText}`);
    segments.push(`Size ${REPORT_HIDDEN_MONEY}`);
  } else {
    const notionalVal = isPositiveFinite(topRow.notional)
      ? topRow.notional
      : isPositiveFinite(topRow.spot) && shares > 0
        ? round2(topRow.spot * shares)
        : null;
    const maxRiskVal = isPositiveFinite(topRow.maxRisk)
      ? topRow.maxRisk
      : isPositiveFinite(riskPerShare) && shares > 0
        ? round2(riskPerShare * shares)
        : null;

    segments.push(
      maxRiskVal != null
        ? `Risk ${riskPctText} (-${fmtCash(maxRiskVal, prefix)})`
        : `Risk ${riskPctText}`,
    );
    if (notionalVal != null) {
      segments.push(`Size ${fmtCash(notionalVal, prefix)}`);
    }
  }

  const raw = segments
    .join(" · ")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (raw.length <= TICKER_NOTE_MAX_LENGTH) {
    return sanitizeTickerNoteText(raw);
  }
  return sanitizeTickerNoteText(
    `${raw.slice(0, TICKER_NOTE_MAX_LENGTH - 1).trimEnd()}…`,
  );
}

function signalPillVariant(signal: AllocatorSignal): PillVariant {
  if (signal === "BULLISH") return "green";
  if (signal === "BEARISH") return "red";
  return "gray";
}

function buildExcludedPositionRow(
  candidate: AllocationCandidateInput,
): AllocatedPositionRow {
  const ticker = normalizeTicker(candidate.ticker);
  const side: AllocatorSide = candidate.signal === "BEARISH" ? "SHORT" : "LONG";
  const boardLotSize = getHkexBoardLotSize(ticker);
  const spot = isPositiveFinite(candidate.spot) ? round2(candidate.spot) : null;
  const rawStop = isPositiveFinite(candidate.stop) ? round2(candidate.stop) : null;

  let stop: number | null = null;
  let stopBasis: string | null = null;
  let riskPerShare: number | null = null;
  let stopDistancePct: number | null = null;
  if (spot != null && rawStop != null) {
    const diff =
      side === "SHORT" ? round2(rawStop - spot) : round2(spot - rawStop);
    if (diff > 0) {
      stop = rawStop;
      stopBasis = candidate.stopBasis ?? null;
      riskPerShare = diff;
      stopDistancePct = round2((diff / spot) * 100);
    }
  }

  return {
    ticker,
    name: candidate.name?.trim() || ticker,
    signal: candidate.signal,
    side,
    conviction:
      typeof candidate.conviction === "number" &&
      Number.isFinite(candidate.conviction)
        ? candidate.conviction
        : null,
    confidencePct:
      typeof candidate.confidencePct === "number" &&
      Number.isFinite(candidate.confidencePct)
        ? Math.round(candidate.confidencePct)
        : null,
    spot,
    stop,
    target: null,
    plannedRr: null,
    stopBasis,
    stopDistancePct,
    riskPerShare,
    boardLotSize,
    lots: null,
    shares: 0,
    notional: 0,
    weightPct: 0,
    maxRisk: 0,
    riskPctOfAccount: 0,
    oneLotCost:
      boardLotSize != null && spot != null ? round2(spot * boardLotSize) : null,
    oneLotRisk:
      boardLotSize != null && riskPerShare != null
        ? round2(riskPerShare * boardLotSize)
        : null,
    isCapitalCapped: false,
    earningsHaircutApplied: false,
    status: "missing_levels",
  };
}

function stopDistanceLabel(row: AllocatedPositionRow): string {
  if (row.stopDistancePct == null) return "";
  const sign = row.side === "SHORT" ? "+" : "-";
  return `${sign}${row.stopDistancePct.toFixed(1)}%`;
}

function isRowStopArmed(
  row: AllocatedPositionRow,
  alerts: readonly LevelAlertRule[],
): boolean {
  if (row.stop == null) return false;
  const sym = normalizeTicker(row.ticker);
  const expectedPrice = round2(row.stop);
  const expectedDirection =
    row.side === "SHORT" || (row.spot != null && row.stop > row.spot)
      ? "above"
      : "below";
  return alerts.some(
    (rule) =>
      normalizeTicker(rule.ticker) === sym &&
      rule.kind === "stop" &&
      rule.direction === expectedDirection &&
      Math.abs(rule.price - expectedPrice) < 0.005,
  );
}

/**
 * Upserts a directional-above hard-stop alert for BEARISH / SHORT setups into
 * the shared level-alerts store so short stops (stop > spot) never trigger a
 * false "below" alarm while staying 100% synced with AppNav & MobileNav.
 */
function upsertShortStopAlert(params: {
  ticker: string;
  currencyPrefix: string;
  stopPrice: number;
  armedSpot: number;
  stopBasis?: string | null;
}): void {
  if (typeof window === "undefined") return;
  const sym = normalizeTicker(params.ticker);
  if (!sym || !isPositiveFinite(params.stopPrice)) return;

  const roundedStop = round2(params.stopPrice);
  const roundedSpot = isPositiveFinite(params.armedSpot)
    ? round2(params.armedSpot)
    : undefined;
  const prefix =
    params.currencyPrefix.trim() || (sym.endsWith(".HK") ? "HK$" : "$");
  const shortStopRule: LevelAlertRule = {
    id: `${sym}:stop`,
    ticker: sym,
    kind: "stop",
    label: params.stopBasis ? `Short Stop (${params.stopBasis})` : "Short Stop",
    price: roundedStop,
    direction: "above",
    currencyPrefix: prefix,
    createdAt: new Date().toISOString(),
    ...(roundedSpot != null ? { armedSpot: roundedSpot } : {}),
  };

  let existing: LevelAlertRule[] = [];
  try {
    const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      existing = parsed as LevelAlertRule[];
    }
  } catch {
    existing = [];
  }

  const remaining = existing.filter(
    (rule) =>
      !(
        rule &&
        typeof rule === "object" &&
        ((typeof rule.id === "string" && rule.id === `${sym}:stop`) ||
          (typeof rule.ticker === "string" &&
            normalizeTicker(rule.ticker) === sym &&
            rule.kind === "stop"))
      ),
  );

  try {
    window.localStorage.setItem(
      LEVEL_ALERTS_STORAGE_KEY,
      JSON.stringify([shortStopRule, ...remaining]),
    );
    window.dispatchEvent(new Event(LEVEL_ALERTS_CHANGE_EVENT));
  } catch {
    /* ignore storage quota / private mode failures */
  }
}

export function PortfolioRiskAllocator({
  rows,
  market,
  onClose,
}: PortfolioRiskAllocatorProps) {
  const isHk = market === "hk";
  const presets = isHk ? HK_ACCOUNT_PRESETS : US_ACCOUNT_PRESETS;
  const currencyPrefix: "$" | "HK$" = isHk ? "HK$" : "$";

  const storedRiskPerTradePct = useSyncExternalStore(
    subscribeHeatRisk,
    getHeatRiskSnapshot,
    getServerHeatRiskSnapshot,
  );
  const rawTradeSizer = useSyncExternalStore(
    subscribeTradeSizer,
    getTradeSizerRawSnapshot,
    getServerTradeSizerRawSnapshot,
  );
  const tradeSizerPrefs = useMemo(
    () => parseTradeSizerPrefs(rawTradeSizer),
    [rawTradeSizer],
  );
  const riskProfile = usePersonalRiskProfile();
  const brokerProfile = resolveBrokerFeeProfile(riskProfile.preferredBroker);
  const brokerLabel = getBrokerFeeProfileLabel(brokerProfile);
  const profileSyncKey = `${riskProfile.usAccountUsd}|${riskProfile.hkAccountHkd}|${riskProfile.defaultRiskPct}|${riskProfile.customized ? 1 : 0}`;
  const [localOverride, setLocalOverride] = useState<{
    syncKey: string;
    accountUsd?: number;
    accountHkd?: number;
    riskPct?: AllocatorRiskPct;
  } | null>(null);
  const activeOverride =
    localOverride != null && localOverride.syncKey === profileSyncKey
      ? localOverride
      : null;

  const activeAccountSize = isHk
    ? activeOverride?.accountHkd ??
      (riskProfile.customized
        ? riskProfile.hkAccountHkd
        : tradeSizerPrefs.accountHkd)
    : activeOverride?.accountUsd ??
      (riskProfile.customized
        ? riskProfile.usAccountUsd
        : tradeSizerPrefs.accountUsd);

  const riskPerTradePct =
    activeOverride?.riskPct ??
    (riskProfile.customized
      ? riskProfile.defaultRiskPct
      : storedRiskPerTradePct);

  const [includeNeutral, setIncludeNeutral] = useState(false);
  const [excludedTickers, setExcludedTickers] = useState<Set<string>>(
    () => new Set(),
  );
  const [trackedMarket, setTrackedMarket] = useState<"us" | "hk">(market);
  if (trackedMarket !== market) {
    setTrackedMarket(market);
    if (excludedTickers.size > 0) {
      setExcludedTickers(new Set());
    }
  }
  const [gapShockPct, setGapShockPct] = useState<AllocatorGapShockPct>(0);
  const [halveEarningsRisk, setHalveEarningsRisk] = useState(false);
  const [includeBasketFees, setIncludeBasketFees] = useState(false);
  const [skipInBook, setSkipInBook] = useState(false);
  const [hideMoney, setHideMoney] = useState(false);
  const [sizedOnly, setSizedOnly] = useState(false);
  const [tableSortBy, setTableSortBy] =
    useState<AllocatorTableSortMode>("default");
  const [sideFilterState, setSideFilterState] = useState<{
    market: "us" | "hk";
    side: AllocatorTableSideFilter;
  }>({ market, side: "all" });
  const sideFilter: AllocatorTableSideFilter =
    sideFilterState.market === market ? sideFilterState.side : "all";
  const [searchQueryState, setSearchQueryState] = useState<{
    market: "us" | "hk";
    query: string;
  }>({ market, query: "" });
  const searchQuery =
    searchQueryState.market === market ? searchQueryState.query : "";
  const [customDraft, setCustomDraft] = useState<{
    market: "us" | "hk";
    value: string;
  } | null>(null);
  const [hydratedByKey, setHydratedByKey] = useState<
    Record<string, SignalCard | null>
  >({});
  const [catalystsByTicker, setCatalystsByTicker] = useState<
    Record<string, api.MarketCatalystItem>
  >(() => Object.fromEntries(allocatorCatalystCache.entries()));
  const [fxRate, setFxRate] = useState<number | null>(() =>
    readFreshAllocatorFxRate(),
  );
  const [copiedTicket, setCopiedTicket] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedCsv, setSavedCsv] = useState(false);
  const saveCsvTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedNoteScopeKey, setSavedNoteScopeKey] = useState<string | null>(
    null,
  );
  const saveNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const [armStopsStatus, setArmStopsStatus] = useState<string | null>(null);
  const armStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loggedPlansCount, setLoggedPlansCount] = useState<number | null>(null);
  const logJournalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const levelAlerts = useLevelAlerts();
  const journal = useTradeJournal();
  const portfolioState = usePortfolioState();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (saveCsvTimerRef.current) clearTimeout(saveCsvTimerRef.current);
      if (saveNoteTimerRef.current) {
        clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
      if (armStatusTimerRef.current) clearTimeout(armStatusTimerRef.current);
      if (logJournalTimerRef.current) clearTimeout(logJournalTimerRef.current);
    };
  }, []);

  // Deduplicate incoming rows and order directional setups first.
  const { directionalRows, neutralRows, activeCandidates, totalScopeCount } =
    useMemo(() => {
      const seen = new Set<string>();
      const directional: AllocatorWatchlistRow[] = [];
      const neutral: AllocatorWatchlistRow[] = [];
      for (const row of rows) {
        const key = normalizeTicker(row.ticker);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const normalizedRow = { ...row, ticker: key };
        if (row.signal === "BULLISH" || row.signal === "BEARISH") {
          directional.push(normalizedRow);
        } else {
          neutral.push(normalizedRow);
        }
      }
      const pool = includeNeutral ? [...directional, ...neutral] : directional;
      return {
        directionalRows: directional,
        neutralRows: neutral,
        activeCandidates: pool.slice(0, ALLOCATOR_HYDRATION_CAP),
        totalScopeCount: pool.length,
      };
    }, [rows, includeNeutral]);

  // Identify top-8 rows that still need lazy hydration of their newest run card
  // so snapshot spot/stop levels stay coherent (never mixing quotePrice with stale SMA50).
  const pendingHydrationTargets = useMemo(() => {
    if (typeof api.fetchSignalCard !== "function") return [];
    const targets: Array<{ cacheKey: string; targetCardId: number }> = [];
    for (const row of activeCandidates) {
      const target = buildCacheTarget(row);
      if (!target) continue;
      const { cacheKey, targetCardId } = target;
      if (allocatorCardCache.has(cacheKey)) continue;
      if (Object.prototype.hasOwnProperty.call(hydratedByKey, cacheKey)) continue;

      const baseLevels = extractAllocatorRowLevelsDetailed(row, null);
      const targetCard =
        row.cards.find((card) => card.id === targetCardId) ?? null;
      const anchorCard =
        baseLevels.anchorCardId != null
          ? (row.cards.find((card) => card.id === baseLevels.anchorCardId) ??
            null)
          : null;
      const targetIsNewerRunThanAnchor =
        targetCard != null &&
        telemetryRichnessScore(targetCard) === 0 &&
        anchorCard != null &&
        targetCard.id !== anchorCard.id &&
        (() => {
          const targetMs = Date.parse(targetCard.created_at);
          const anchorMs = Date.parse(anchorCard.created_at);
          return Number.isFinite(targetMs) && Number.isFinite(anchorMs)
            ? targetMs - anchorMs > NEWER_RUN_THRESHOLD_MS
            : targetCard.created_at > anchorCard.created_at;
        })();

      const targetHasFullTelemetry =
        targetCard != null && telemetryRichnessScore(targetCard) >= 4;

      if (
        (baseLevels.fromSnapshot &&
          baseLevels.spot != null &&
          baseLevels.stop != null &&
          !targetIsNewerRunThanAnchor) ||
        (targetHasFullTelemetry && !targetIsNewerRunThanAnchor)
      ) {
        continue;
      }

      targets.push({ cacheKey, targetCardId });
    }
    return targets;
  }, [activeCandidates, hydratedByKey]);

  const pendingHydrationKeySet = useMemo(
    () => new Set(pendingHydrationTargets.map((target) => target.cacheKey)),
    [pendingHydrationTargets],
  );
  const hydratingTickerSet = useMemo(() => {
    const tickers = new Set<string>();
    for (const row of activeCandidates) {
      const target = buildCacheTarget(row);
      if (target && pendingHydrationKeySet.has(target.cacheKey)) {
        tickers.add(row.ticker);
      }
    }
    return tickers;
  }, [activeCandidates, pendingHydrationKeySet]);

  // Lazily fetch missing lead/newest cards ONLY when mounted/expanded (capped to top 8).
  useEffect(() => {
    if (pendingHydrationTargets.length === 0) return;
    if (typeof api.fetchSignalCard !== "function") return;
    let cancelled = false;

    void Promise.allSettled(
      pendingHydrationTargets.map(async (target) => {
        try {
          const card = await api.fetchSignalCard(target.targetCardId);
          return { cacheKey: target.cacheKey, card: card ?? null };
        } catch {
          return { cacheKey: target.cacheKey, card: null };
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<string, SignalCard | null> = {};
      for (const result of results) {
        if (result.status === "fulfilled") {
          const { cacheKey, card } = result.value;
          if (card) {
            allocatorCardCache.set(cacheKey, card);
          }
          updates[cacheKey] = card;
        }
      }
      if (Object.keys(updates).length > 0) {
        setHydratedByKey((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pendingHydrationTargets]);

  // Lazily fetch upcoming earnings catalysts for active allocator candidates
  // (guarded, cached in-memory, and cancelled cleanly on unmount).
  const catalystTickerKey = useMemo(
    () => activeCandidates.map((row) => row.ticker).filter(Boolean).join(","),
    [activeCandidates],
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
    const missing = tickers.filter(
      (ticker) => !allocatorCatalystCache.has(ticker),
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
        const updates: Record<string, api.MarketCatalystItem> = {};
        for (const item of res.items) {
          const sym = normalizeTicker(item?.ticker ?? "");
          if (!sym) continue;
          allocatorCatalystCache.set(sym, item);
          updates[sym] = item;
        }
        if (Object.keys(updates).length > 0) {
          setCatalystsByTicker((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {
        /* non-blocking enhancement: omit catalyst badges if endpoint is unavailable */
      });

    return () => {
      cancelled = true;
    };
  }, [catalystTickerKey]);

  const candidateInputs = useMemo<AllocationCandidateInput[]>(
    () =>
      activeCandidates.map((row) => {
        const target = buildCacheTarget(row);
        const cacheKey = target?.cacheKey ?? null;
        const isPendingHydration =
          cacheKey != null && pendingHydrationKeySet.has(cacheKey);
        const hydratedCard = cacheKey
          ? (allocatorCardCache.get(cacheKey) ?? hydratedByKey[cacheKey] ?? null)
          : null;
        const levels = isPendingHydration
          ? { spot: null, stop: null, stopBasis: null, target: null }
          : extractAllocatorRowLevelsDetailed(row, hydratedCard);
        return {
          ticker: row.ticker,
          name: row.name,
          signal: row.signal,
          conviction: row.conviction,
          confidencePct: row.confidencePct,
          spot: levels.spot,
          stop: levels.stop,
          stopBasis: levels.stopBasis,
          target: levels.target,
        };
      }),
    [activeCandidates, hydratedByKey, pendingHydrationKeySet],
  );

  const activeCandidateTickerSet = useMemo(
    () => new Set(activeCandidates.map((row) => row.ticker)),
    [activeCandidates],
  );

  const ownedCanonicalTickers = useMemo(() => {
    const set = new Set<string>();
    for (const holding of portfolioState.holdings) {
      if (typeof holding.shares === "number" && holding.shares <= 0) continue;
      const sym = canonicalPortfolioSymbol(holding.ticker);
      if (sym) set.add(sym);
    }
    return set;
  }, [portfolioState.holdings]);

  const inBookCandidateTickers = useMemo(() => {
    const set = new Set<string>();
    if (ownedCanonicalTickers.size === 0) return set;
    for (const row of activeCandidates) {
      if (ownedCanonicalTickers.has(canonicalPortfolioSymbol(row.ticker))) {
        set.add(row.ticker);
      }
    }
    return set;
  }, [activeCandidates, ownedCanonicalTickers]);
  const inBookCandidateCount = inBookCandidateTickers.size;
  const effectiveSkipInBook = skipInBook && inBookCandidateCount > 0;

  const visibleCandidateInputs = useMemo(
    () =>
      effectiveSkipInBook
        ? candidateInputs.filter(
            (candidate) => !inBookCandidateTickers.has(candidate.ticker),
          )
        : candidateInputs,
    [candidateInputs, effectiveSkipInBook, inBookCandidateTickers],
  );

  const visibleCandidateTickerSet = useMemo(
    () => new Set(visibleCandidateInputs.map((row) => row.ticker)),
    [visibleCandidateInputs],
  );

  const effectiveExcludedTickers = useMemo(() => {
    if (excludedTickers.size === 0) return excludedTickers;
    const filtered = new Set<string>();
    for (const ticker of excludedTickers) {
      if (visibleCandidateTickerSet.has(ticker)) {
        filtered.add(ticker);
      }
    }
    return filtered;
  }, [excludedTickers, visibleCandidateTickerSet]);
  const excludedCount = effectiveExcludedTickers.size;

  const includedCandidateInputs = useMemo(
    () =>
      effectiveExcludedTickers.size === 0
        ? visibleCandidateInputs
        : visibleCandidateInputs.filter(
            (candidate) => !effectiveExcludedTickers.has(candidate.ticker),
          ),
    [visibleCandidateInputs, effectiveExcludedTickers],
  );

  const baseAllocation = useMemo(
    () =>
      computePortfolioAllocation({
        candidates: includedCandidateInputs,
        accountSize: activeAccountSize,
        riskPerTradePct,
        market,
        maxPortfolioHeatPct: MAX_PORTFOLIO_HEAT_PCT,
      }),
    [includedCandidateInputs, activeAccountSize, riskPerTradePct, market],
  );

  const imminentEarningsByTicker = useMemo(() => {
    const map = new Map<string, ImminentEarningsInfo>();
    for (const row of baseAllocation.rows) {
      const catalyst =
        catalystsByTicker[row.ticker] ?? allocatorCatalystCache.get(row.ticker);
      const info = getImminentEarningsInfo(row, catalyst);
      if (info) {
        map.set(row.ticker, info);
      }
    }
    return map;
  }, [baseAllocation.rows, catalystsByTicker]);
  const imminentEarningsCount = imminentEarningsByTicker.size;

  const sizedImminentEarningsTickers = useMemo(
    () => new Set(imminentEarningsByTicker.keys()),
    [imminentEarningsByTicker],
  );

  // All selectable rows in the active basket reporting earnings within 14d
  // (computed independently of excludedTickers so Skip <-> Re-include is symmetric).
  const imminentEarningsTickers = useMemo(() => {
    const tickers: string[] = [];
    for (const candidate of visibleCandidateInputs) {
      const catalyst =
        catalystsByTicker[candidate.ticker] ??
        allocatorCatalystCache.get(candidate.ticker);
      if (getImminentEarningsDays(catalyst) != null) {
        tickers.push(candidate.ticker);
      }
    }
    return tickers;
  }, [visibleCandidateInputs, catalystsByTicker]);

  const allImminentExcluded =
    imminentEarningsTickers.length > 0 &&
    imminentEarningsTickers.every((ticker) =>
      effectiveExcludedTickers.has(ticker),
    );

  const allocation = useMemo(() => {
    if (!halveEarningsRisk || sizedImminentEarningsTickers.size === 0) {
      return baseAllocation;
    }
    return computePortfolioAllocation(
      {
        candidates: includedCandidateInputs,
        accountSize: activeAccountSize,
        riskPerTradePct,
        market,
        maxPortfolioHeatPct: MAX_PORTFOLIO_HEAT_PCT,
      },
      sizedImminentEarningsTickers,
    );
  }, [
    halveEarningsRisk,
    sizedImminentEarningsTickers,
    baseAllocation,
    includedCandidateInputs,
    activeAccountSize,
    riskPerTradePct,
    market,
  ]);

  const displayRows = useMemo(() => {
    const allocationByTicker = new Map<string, AllocatedPositionRow>();
    for (const row of allocation.rows) {
      allocationByTicker.set(row.ticker, row);
    }
    return visibleCandidateInputs.map((candidate) => {
      const allocated = allocationByTicker.get(candidate.ticker);
      if (allocated && !effectiveExcludedTickers.has(candidate.ticker)) {
        return { row: allocated, isExcluded: false };
      }
      return {
        row: buildExcludedPositionRow(candidate),
        isExcluded: true,
      };
    });
  }, [allocation.rows, visibleCandidateInputs, effectiveExcludedTickers]);

  const displayRowList = useMemo(
    () => displayRows.map((entry) => entry.row),
    [displayRows],
  );

  const excludedByTicker = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const entry of displayRows) {
      map.set(entry.row.ticker, entry.isExcluded);
    }
    return map;
  }, [displayRows]);

  const sizedRowCount = useMemo(
    () =>
      displayRowList.reduce(
        (count, row) => (row.status === "sized" ? count + 1 : count),
        0,
      ),
    [displayRowList],
  );
  const hasMixedRowStatuses =
    sizedRowCount > 0 && sizedRowCount < displayRowList.length;
  const effectiveSizedOnly = sizedOnly && hasMixedRowStatuses;

  const { longRowCount, shortRowCount } = useMemo(() => {
    let longCount = 0;
    let shortCount = 0;
    for (const row of displayRowList) {
      if (row.side === "SHORT") {
        shortCount += 1;
      } else {
        longCount += 1;
      }
    }
    return { longRowCount: longCount, shortRowCount: shortCount };
  }, [displayRowList]);
  const hasMixedSides = longRowCount > 0 && shortRowCount > 0;
  const effectiveSideFilter: AllocatorTableSideFilter = hasMixedSides
    ? sideFilter
    : "all";
  const showTableSearch = displayRowList.length >= 3;
  const effectiveSearchQuery = showTableSearch ? searchQuery : "";
  const hasActiveTableFilters =
    effectiveSizedOnly ||
    effectiveSideFilter !== "all" ||
    effectiveSearchQuery.trim().length > 0;

  const visibleAllocatedRows = useMemo(
    () =>
      filterAndSortAllocatedRows(displayRowList, {
        sizedOnly: effectiveSizedOnly,
        sortBy: tableSortBy,
        side: effectiveSideFilter,
        query: effectiveSearchQuery,
      }),
    [
      displayRowList,
      effectiveSizedOnly,
      tableSortBy,
      effectiveSideFilter,
      effectiveSearchQuery,
    ],
  );

  const stress = useMemo(
    () => computePortfolioStressMetrics(allocation, gapShockPct),
    [allocation, gapShockPct],
  );

  // Lazily fetch live USD/HKD FX rate when deployed capital is positive (cached + silent omit).
  const shouldFetchFx = allocation.totalDeployed > 0;
  useEffect(() => {
    if (!shouldFetchFx) return;
    const cached = readFreshAllocatorFxRate();
    if (cached != null) {
      if (fxRate === cached) return;
      let cancelled = false;
      void Promise.resolve(cached).then((rate) => {
        if (!cancelled) setFxRate(rate);
      });
      return () => {
        cancelled = true;
      };
    }
    if (
      !("fetchMarketFx" in api) ||
      typeof api.fetchMarketFx !== "function"
    ) {
      return;
    }

    let cancelled = false;
    let pending: unknown;
    try {
      pending = api.fetchMarketFx();
    } catch {
      return;
    }
    if (
      !pending ||
      typeof (pending as PromiseLike<api.MarketFxResponse>).then !== "function"
    ) {
      return;
    }

    void Promise.resolve(pending as PromiseLike<api.MarketFxResponse>)
      .then((res) => {
        if (
          cancelled ||
          !res ||
          typeof res.rate !== "number" ||
          !Number.isFinite(res.rate) ||
          res.rate <= 0
        ) {
          return;
        }
        allocatorFxCache = { rate: res.rate, fetchedAt: Date.now() };
        setFxRate(res.rate);
      })
      .catch(() => {
        /* non-blocking enhancement: omit FX equivalent pill if endpoint is unavailable */
      });

    return () => {
      cancelled = true;
    };
  }, [shouldFetchFx, fxRate]);

  const imminentDividendByTicker = useMemo(() => {
    const map = new Map<string, ImminentDividendInfo>();
    for (const row of allocation.rows) {
      if (imminentEarningsByTicker.has(row.ticker)) continue;
      const catalyst =
        catalystsByTicker[row.ticker] ?? allocatorCatalystCache.get(row.ticker);
      const info = getImminentDividendInfo(row, catalyst);
      if (info) {
        map.set(row.ticker, info);
      }
    }
    return map;
  }, [allocation.rows, catalystsByTicker, imminentEarningsByTicker]);

  const sizedIncludedRows = useMemo(
    () =>
      allocation.rows.filter(
        (row) =>
          row.status === "sized" &&
          row.shares > 0 &&
          !effectiveExcludedTickers.has(normalizeTicker(row.ticker)),
      ),
    [allocation.rows, effectiveExcludedTickers],
  );

  const topSizedRow = useMemo(
    () =>
      displayRows.find(
        ({ row, isExcluded }) =>
          !isExcluded && row.status === "sized" && row.shares > 0,
      )?.row ?? null,
    [displayRows],
  );
  const noteScopeKey = topSizedRow
    ? `${topSizedRow.ticker}:${topSizedRow.shares}:${riskPerTradePct}:${hideMoney ? "masked" : "open"}`
    : null;
  const isNoteSaved =
    noteScopeKey !== null && savedNoteScopeKey === noteScopeKey;

  const basketFeeSummary = useMemo(
    () =>
      computeBasketFeeSummary(
        sizedIncludedRows
          .filter((row) => isPositiveFinite(row.spot))
          .map((row) => ({
            ticker: row.ticker,
            shares: row.shares,
            entryPrice: row.spot as number,
            maxLoss: stress.isStressed
              ? (stress.byTicker[row.ticker]?.stressedLoss ?? row.maxRisk)
              : row.maxRisk,
          })),
        isHk,
        brokerProfile,
      ),
    [sizedIncludedRows, stress, isHk, brokerProfile],
  );

  const hkexTickBadgeTitle = useMemo(() => {
    if (!isHk || sizedIncludedRows.length === 0) return undefined;
    const ticks = Array.from(
      new Set(
        sizedIncludedRows
          .filter((row) => isPositiveFinite(row.spot))
          .map((row) => formatHkexTickSize(getHkexTickSize(row.spot as number))),
      ),
    );
    return ticks.length > 0
      ? `Official HKEX Rule 501 spread ticks applied to copied order ticket (${ticks.join(" · ")})`
      : "Official HKEX Rule 501 spread ticks applied to copied order ticket";
  }, [isHk, sizedIncludedRows]);

  const eligibleStopRows = useMemo(
    () =>
      allocation.rows.filter(
        (row) =>
          row.status === "sized" &&
          row.shares > 0 &&
          row.spot != null &&
          row.stop != null,
      ),
    [allocation.rows],
  );

  const armedStopCount = useMemo(
    () =>
      eligibleStopRows.reduce(
        (count, row) => count + (isRowStopArmed(row, levelAlerts) ? 1 : 0),
        0,
      ),
    [eligibleStopRows, levelAlerts],
  );
  const allStopsArmed =
    eligibleStopRows.length > 0 && armedStopCount === eligibleStopRows.length;
  const showArmStopsStatus = armStopsStatus != null && allStopsArmed;
  const showLoggedPlans = loggedPlansCount != null && journal.length > 0;

  const inputDisplayValue =
    customDraft && customDraft.market === market
      ? customDraft.value
      : String(activeAccountSize);

  function applyAccountSizeChange(nextAmount: number) {
    const clamped =
      Number.isFinite(nextAmount) && nextAmount >= 0
        ? Math.round(nextAmount)
        : 0;
    if (riskProfile.customized) {
      setLocalOverride((prev) => ({
        ...(prev && prev.syncKey === profileSyncKey
          ? prev
          : { syncKey: profileSyncKey }),
        ...(isHk ? { accountHkd: clamped } : { accountUsd: clamped }),
      }));
    }
    writeAccountSizeNonDestructively(market, clamped);
  }

  function handlePresetSelect(amount: number) {
    setCustomDraft(null);
    applyAccountSizeChange(amount);
    playDeskSound("tick");
  }

  function handleCustomAccountChange(raw: string) {
    setCustomDraft({ market, value: raw });
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) {
      applyAccountSizeChange(0);
      return;
    }
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) {
      applyAccountSizeChange(parsed);
    }
  }

  function handleRiskPresetSelect(preset: AllocatorRiskPct) {
    if (riskProfile.customized) {
      setLocalOverride((prev) => ({
        ...(prev && prev.syncKey === profileSyncKey
          ? prev
          : { syncKey: profileSyncKey }),
        riskPct: preset,
      }));
    }
    writeHeatRisk(preset);
    playDeskSound("tick");
  }

  function handleCustomAccountBlur() {
    setCustomDraft(null);
  }

  function clearBasketActionFeedback() {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    if (saveCsvTimerRef.current) clearTimeout(saveCsvTimerRef.current);
    if (saveNoteTimerRef.current) {
      clearTimeout(saveNoteTimerRef.current);
      saveNoteTimerRef.current = null;
    }
    if (armStatusTimerRef.current) clearTimeout(armStatusTimerRef.current);
    if (logJournalTimerRef.current) clearTimeout(logJournalTimerRef.current);
    setCopiedTicket(false);
    setSavedCsv(false);
    setSavedNoteScopeKey(null);
    setArmStopsStatus(null);
    setLoggedPlansCount(null);
  }

  function handleToggleTicker(rawTicker: string) {
    const ticker = normalizeTicker(rawTicker);
    if (!ticker) return;
    clearBasketActionFeedback();
    setExcludedTickers((prev) => {
      const next = new Set<string>();
      for (const sym of prev) {
        if (activeCandidateTickerSet.has(sym)) {
          next.add(sym);
        }
      }
      if (next.has(ticker)) {
        next.delete(ticker);
      } else {
        next.add(ticker);
      }
      return next;
    });
    playDeskSound("tick");
  }

  function handleSelectAllTickers() {
    clearBasketActionFeedback();
    setExcludedTickers(new Set());
    playDeskSound("tick");
  }

  function handleToggleSkipEarnings() {
    if (imminentEarningsTickers.length === 0) return;
    clearBasketActionFeedback();
    setExcludedTickers((prev) => {
      const next = new Set<string>();
      for (const sym of prev) {
        if (activeCandidateTickerSet.has(sym)) {
          next.add(sym);
        }
      }
      const currentlyAllExcluded = imminentEarningsTickers.every((ticker) =>
        next.has(ticker),
      );
      if (currentlyAllExcluded) {
        for (const ticker of imminentEarningsTickers) {
          next.delete(ticker);
        }
      } else {
        for (const ticker of imminentEarningsTickers) {
          next.add(ticker);
        }
      }
      return next;
    });
    playDeskSound("tick");
  }

  function handleToggleSkipInBook() {
    if (inBookCandidateCount === 0) return;
    clearBasketActionFeedback();
    setSkipInBook((prev) => !prev);
    playDeskSound("tick");
  }

  function handleTogglePrivacyMask() {
    clearBasketActionFeedback();
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleSizedOnly() {
    if (!hasMixedRowStatuses) return;
    setSizedOnly((prev) => !prev);
    playDeskSound("tick");
  }

  function handleSelectSideFilter(nextSide: AllocatorTableSideFilter) {
    if (!hasMixedSides) return;
    if (nextSide === effectiveSideFilter) return;
    setSideFilterState({ market, side: nextSide });
    playDeskSound("tick");
  }

  function handleClearTableSearch() {
    if (effectiveSearchQuery.length === 0) return;
    setSearchQueryState({ market, query: "" });
    playDeskSound("tick");
  }

  function handleResetTableFilters() {
    setSizedOnly(false);
    setSideFilterState({ market, side: "all" });
    setSearchQueryState({ market, query: "" });
    playDeskSound("tick");
  }

  function handleSelectTableSort(mode: AllocatorTableSortMode) {
    if (mode === tableSortBy) return;
    setTableSortBy(mode);
    playDeskSound("tick");
  }

  async function handleCopyOrderTicket() {
    if (allocation.sizedCount === 0) return;
    const text = buildPortfolioOrderTicketText(
      allocation,
      new Date(),
      gapShockPct,
      fxRate,
      includeBasketFees && basketFeeSummary.sizedCount > 0
        ? basketFeeSummary
        : null,
      hideMoney,
    );
    const ok = await copyTextToClipboard(text);
    if (!ok) return;
    setCopiedTicket(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedTicket(false);
    }, 2000);
  }

  function handleSaveTopPickNote() {
    if (!topSizedRow || !noteScopeKey) return;
    const summary = buildRiskAllocatorNoteSummary({
      topRow: topSizedRow,
      market,
      riskPct: allocation.effectiveRiskPerTradePct,
      hideMoney,
    });
    if (!summary) return;

    const saved = saveTickerNote(topSizedRow.ticker, summary);
    if (!saved || !mountedRef.current) return;

    playDeskSound("complete");
    const capturedScopeKey = noteScopeKey;
    setSavedNoteScopeKey(capturedScopeKey);
    if (saveNoteTimerRef.current !== null) {
      clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteScopeKey((prev) =>
          prev === capturedScopeKey ? null : prev,
        );
      }
      saveNoteTimerRef.current = null;
    }, 2000);
  }

  function handleExportBasketCsv() {
    if (sizedIncludedRows.length === 0) return;
    if (
      typeof window === "undefined" ||
      typeof document === "undefined" ||
      typeof URL === "undefined" ||
      typeof URL.createObjectURL !== "function"
    ) {
      return;
    }
    const now = new Date();
    const csv = buildAllocatorBasketCsv(allocation, effectiveExcludedTickers);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = allocatorBasketCsvFilename(market, now);
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
    setSavedCsv(true);
    if (saveCsvTimerRef.current) clearTimeout(saveCsvTimerRef.current);
    saveCsvTimerRef.current = setTimeout(() => {
      setSavedCsv(false);
      saveCsvTimerRef.current = null;
    }, 2000);
  }

  function handleArmSizedStops() {
    if (eligibleStopRows.length === 0) return;
    let newlySyncedCount = 0;

    for (const row of eligibleStopRows) {
      if (row.spot == null || row.stop == null) continue;
      const sym = normalizeTicker(row.ticker);
      const rowPrefix = sym.endsWith(".HK") ? "HK$" : currencyPrefix;
      const isShortStop = row.side === "SHORT" || row.stop > row.spot;

      if (isShortStop) {
        upsertShortStopAlert({
          ticker: sym,
          currencyPrefix: rowPrefix,
          stopPrice: row.stop,
          armedSpot: row.spot,
          stopBasis: row.stopBasis,
        });
      } else {
        const existingForTicker = levelAlerts.filter(
          (rule) => normalizeTicker(rule.ticker) === sym,
        );
        const existingEntry = existingForTicker.find(
          (rule) => rule.kind === "entry",
        );
        const existingTarget = existingForTicker.find(
          (rule) => rule.kind === "target",
        );
        armTickerPlanAlerts({
          ticker: sym,
          currencyPrefix: rowPrefix,
          entryPrice: existingEntry?.price ?? 0,
          entryLabel: existingEntry?.label,
          stopPrice: row.stop,
          targetPrice: existingTarget?.price ?? 0,
          armedSpot: row.spot,
        });
      }
      newlySyncedCount += 1;
    }

    if (newlySyncedCount === 0) return;
    playDeskSound("arm");
    setArmStopsStatus(
      `Armed ${newlySyncedCount} ${newlySyncedCount === 1 ? "stop alert" : "stop alerts"} · synced to bell`,
    );
    if (armStatusTimerRef.current) clearTimeout(armStatusTimerRef.current);
    armStatusTimerRef.current = setTimeout(() => {
      setArmStopsStatus(null);
    }, 2500);
  }

  function handleLogSizedPlans() {
    if (eligibleStopRows.length === 0) return;
    const shockSuffix =
      gapShockPct > 0
        ? ` · ${gapShockPct === 5 ? "-5% Tail Shock" : `-${gapShockPct}% Gap Shock`}`
        : "";

    let loggedCount = 0;
    for (const row of [...eligibleStopRows].reverse()) {
      if (row.shares <= 0 || row.spot == null || row.stop == null) continue;
      const sym = normalizeTicker(row.ticker);
      const rowPrefix: "$" | "HK$" = sym.endsWith(".HK") ? "HK$" : currencyPrefix;
      const direction =
        row.side === "SHORT" || row.stop > row.spot ? "SHORT" : "LONG";
      const stopLabel = row.stopBasis
        ? `${row.stopBasis} stop (${fmtPrice(row.stop, rowPrefix)})`
        : `Hard stop (${fmtPrice(row.stop, rowPrefix)})`;
      const haircutSuffix = row.earningsHaircutApplied
        ? " · ½ Earnings risk"
        : "";

      addTradeJournalEntry({
        ticker: sym,
        currencyPrefix: rowPrefix,
        direction,
        stance: row.signal,
        entryPrice: row.spot,
        stopPrice: row.stop,
        targetPrice: null,
        plannedRr: null,
        shares: row.shares,
        lots: row.boardLotSize != null ? row.lots : null,
        lotSize: row.boardLotSize,
        notional: row.notional,
        riskAmount: row.maxRisk,
        riskPct: row.riskPctOfAccount,
        note: `Portfolio Allocator · ${stopLabel}${shockSuffix}${haircutSuffix}`,
        status: "planned",
      });
      loggedCount += 1;
    }

    if (loggedCount === 0) return;
    playDeskSound("complete");
    setLoggedPlansCount(loggedCount);
    if (logJournalTimerRef.current) clearTimeout(logJournalTimerRef.current);
    logJournalTimerRef.current = setTimeout(() => {
      setLoggedPlansCount(null);
    }, 2500);
  }

  const displayedHeatPct = stress.isStressed
    ? stress.stressedHeatPct
    : allocation.combinedHeatPct;
  const displayedLossDollars = stress.isStressed
    ? stress.stressedLossDollars
    : allocation.combinedRiskDollars;
  const fxEquivSummary = useMemo(
    () =>
      fxRate != null && fxRate > 0 && allocation.totalDeployed > 0
        ? formatAllocatorFxEquiv(
            allocation,
            fxRate,
            displayedLossDollars,
            hideMoney ? MONEY_MASK : undefined,
          )
        : null,
    [allocation, fxRate, displayedLossDollars, hideMoney],
  );
  const heatUtilizationPct = Math.min(
    100,
    Math.round((displayedHeatPct / allocation.heatCapPct) * 100),
  );
  const heatBarColor =
    stress.severity === "crimson"
      ? "var(--al-bearish)"
      : stress.severity === "amber"
        ? "var(--al-amber-bold)"
        : allocation.wasHeatScaled
          ? "var(--al-gold)"
          : "var(--al-bullish)";
  const heatKpiHighlightStyle: CSSProperties | undefined =
    stress.severity === "crimson"
      ? {
          borderColor:
            "color-mix(in srgb, var(--al-bearish) 48%, var(--al-outline))",
          backgroundColor:
            "color-mix(in srgb, var(--al-red-bg) 38%, var(--al-surface-elevated))",
        }
      : stress.severity === "amber"
        ? {
            borderColor:
              "color-mix(in srgb, var(--al-amber-bold) 48%, var(--al-outline))",
            backgroundColor:
              "color-mix(in srgb, var(--al-amber-bg) 38%, var(--al-surface-elevated))",
          }
        : undefined;
  const hydratingCount = pendingHydrationTargets.length;

  const goldBadgeStyle: CSSProperties = {
    borderColor: "color-mix(in srgb, var(--al-gold) 52%, var(--al-outline))",
    backgroundColor:
      "color-mix(in srgb, var(--al-gold) 14%, var(--al-surface-elevated))",
    color: "var(--al-on-surface)",
  };

  return (
    <section
      data-testid="portfolio-risk-allocator"
      aria-label="Portfolio ticket allocator"
      className="min-w-0 max-w-full space-y-4 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      {/* Header */}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="al-eyebrow flex items-center gap-1.5">
            <Calculator
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
            <span>
              PORTFOLIO TICKET ALLOCATOR · {MAX_PORTFOLIO_HEAT_PCT.toFixed(1)}% SLEEP-WELL HEAT CAP
            </span>
          </div>
          <h2 className="mt-1 text-base font-bold tracking-tight text-[var(--al-on-surface)] sm:text-lg">
            Multi-Stock Position Sizing &amp; Order Ticket
          </h2>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {isHk && allocation.sizedCount > 0 ? (
            <span
              data-testid="allocator-hkex-tick-badge"
              title={hkexTickBadgeTitle}
              className="inline-flex min-w-0 max-w-full shrink-0 whitespace-nowrap items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)]"
            >
              HKEX Rule 501 Ticks
            </span>
          ) : null}

          {riskProfile.customized ? (
            <span
              data-testid="allocator-profile-synced-pill"
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--al-on-surface-muted)]"
            >
              <Check
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="truncate">
                {`Profile Default · ${riskProfile.preferredBroker}`}
              </span>
            </span>
          ) : null}

          {excludedCount > 0 ? (
            <button
              type="button"
              data-testid="allocator-select-all-btn"
              onClick={handleSelectAllTickers}
              title={`Restore all ${excludedCount} excluded ${excludedCount === 1 ? "setup" : "setups"} into basket sizing`}
              className="al-chip-btn max-w-full shrink-0 px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              {`Select all (${excludedCount} skipped)`}
            </button>
          ) : null}

          {inBookCandidateCount > 0 ? (
            <button
              type="button"
              data-testid="allocator-skip-inbook-btn"
              aria-pressed={effectiveSkipInBook}
              data-active={effectiveSkipInBook ? "true" : "false"}
              onClick={handleToggleSkipInBook}
              title={
                effectiveSkipInBook
                  ? `Restore ${inBookCandidateCount} ${inBookCandidateCount === 1 ? "setup" : "setups"} already held in your portfolio`
                  : `Exclude ${inBookCandidateCount} ${inBookCandidateCount === 1 ? "setup" : "setups"} already held in your portfolio from basket sizing`
              }
              className={cn(
                "al-print-hide print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                effectiveSkipInBook
                  ? "inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                  : "al-chip-btn",
              )}
            >
              <Briefcase className="size-3 shrink-0" aria-hidden="true" />
              <span>{`Skip In-Book (${inBookCandidateCount})`}</span>
            </button>
          ) : null}

          {imminentEarningsTickers.length > 0 ? (
            <button
              type="button"
              data-testid="allocator-skip-earnings-btn"
              aria-pressed={allImminentExcluded}
              data-skipped={allImminentExcluded ? "true" : "false"}
              onClick={handleToggleSkipEarnings}
              title={
                allImminentExcluded
                  ? `Re-include ${imminentEarningsTickers.length} imminent-earnings ${imminentEarningsTickers.length === 1 ? "setup" : "setups"} (≤14d) into basket sizing`
                  : `Exclude ${imminentEarningsTickers.length} imminent-earnings ${imminentEarningsTickers.length === 1 ? "setup" : "setups"} (≤14d) from basket sizing`
              }
              className={cn(
                "al-chip-btn print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                allImminentExcluded
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                  : "border-amber-500/35 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300",
              )}
            >
              {allImminentExcluded ? (
                <span>{`✓ Earnings Skipped (${imminentEarningsTickers.length})`}</span>
              ) : (
                <>
                  <Calendar className="size-3 shrink-0" aria-hidden="true" />
                  <span>{`Skip Earnings ≤14d (${imminentEarningsTickers.length})`}</span>
                </>
              )}
            </button>
          ) : null}

          {imminentEarningsCount > 0 ? (
            <>
              <span
                data-testid="allocator-earnings-summary-badge"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums"
                style={{
                  borderColor:
                    "color-mix(in srgb, var(--al-amber-bold) 42%, var(--al-outline))",
                  backgroundColor: "var(--al-amber-bg)",
                  color: "var(--al-amber-fg)",
                }}
              >
                <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {imminentEarningsCount}{" "}
                  {imminentEarningsCount === 1
                    ? "setup reports"
                    : "setups report"}{" "}
                  within 14d
                </span>
              </span>

              <button
                type="button"
                data-testid="allocator-halve-earnings-btn"
                aria-pressed={halveEarningsRisk}
                data-active={halveEarningsRisk ? "true" : "false"}
                onClick={() => {
                  setHalveEarningsRisk((prev) => !prev);
                  playDeskSound("tick");
                }}
                title={
                  halveEarningsRisk
                    ? "Restore full risk budget for imminent-earnings setups"
                    : "Halve target risk budget (0.5×) for setups reporting earnings within 14d"
                }
                className="al-chip-btn max-w-full shrink-0 px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                style={
                  halveEarningsRisk
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-gold) 78%, var(--al-amber-bold))",
                        backgroundColor:
                          "color-mix(in srgb, var(--al-amber-bg) 72%, var(--al-surface-elevated))",
                        color: "var(--al-amber-fg)",
                      }
                    : undefined
                }
              >
                {halveEarningsRisk
                  ? `✓ ½ Risk on Earnings (${imminentEarningsCount})`
                  : `Halve Earnings Risk (${imminentEarningsCount})`}
              </button>
            </>
          ) : null}

          {allocation.wasHeatScaled ? (
            <span
              data-testid="allocator-heat-scaled-badge"
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums"
              style={goldBadgeStyle}
            >
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
              <span>
                Auto-scaled to {allocation.heatCapPct.toFixed(1)}% overnight heat cap
              </span>
            </span>
          ) : null}

          <button
            type="button"
            data-testid="allocator-privacy-toggle-btn"
            aria-pressed={hideMoney}
            data-hidden={hideMoney ? "true" : "false"}
            onClick={handleTogglePrivacyMask}
            title={
              hideMoney
                ? "Show personal dollar balances on screen and in copied order tickets"
                : "Mask personal dollar balances with •••• on screen and [Hidden] in copied order tickets"
            }
            className={cn(
              "al-print-hide print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              hideMoney
                ? "inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                : "al-chip-btn",
            )}
          >
            {hideMoney ? (
              <>
                <Eye className="size-3 shrink-0" aria-hidden="true" />
                <span>Show $</span>
              </>
            ) : (
              <>
                <EyeOff className="size-3 shrink-0" aria-hidden="true" />
                <span>Hide $</span>
              </>
            )}
          </button>

          {onClose ? (
            <button
              type="button"
              data-testid="allocator-close-btn"
              onClick={onClose}
              aria-label="Close Portfolio Ticket Allocator"
              className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="min-w-0 space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3">
        <div className="grid min-w-0 gap-3 lg:grid-cols-[1.45fr_0.9fr_0.85fr]">
        {/* Account Size */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="al-eyebrow">Account Size ({currencyPrefix})</span>
            <span
              className="font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {isHk ? "HKEX board lots" : "US shares"}
            </span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {presets.map((preset) => {
              const active = activeAccountSize === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  data-testid={`allocator-account-preset-${preset.value}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handlePresetSelect(preset.value)}
                  className="al-chip-btn shrink-0 px-2.5 py-1 text-[11px] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  {preset.label}
                </button>
              );
            })}
            <label className="relative inline-flex min-w-0 items-center">
              <span className="sr-only">Custom account size</span>
              {!hideMoney ? (
                <span
                  className="pointer-events-none absolute left-2 font-mono text-[11px] font-semibold"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {currencyPrefix}
                </span>
              ) : null}
              <input
                type="text"
                inputMode={hideMoney ? undefined : "numeric"}
                readOnly={hideMoney}
                aria-label="Custom account size"
                data-testid="allocator-account-input"
                value={hideMoney ? MONEY_MASK : inputDisplayValue}
                onChange={(event) => {
                  if (!hideMoney) {
                    handleCustomAccountChange(event.target.value);
                  }
                }}
                onBlur={handleCustomAccountBlur}
                className={cn(
                  "h-7 w-24 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] pr-2.5 font-mono text-xs tabular-nums text-[var(--al-on-surface)]",
                  hideMoney
                    ? "pl-2.5 text-[var(--al-on-surface-muted)]"
                    : isHk
                      ? "pl-8"
                      : "pl-5",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                )}
              />
            </label>
          </div>
        </div>

        {/* Risk per trade */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="al-eyebrow">Risk / Trade</span>
            <span
              className="font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {allocation.wasHeatScaled
                ? `Eff. ${allocation.effectiveRiskPerTradePct.toFixed(2)}%`
                : `Cap ${allocation.heatCapPct.toFixed(1)}%`}
            </span>
          </div>
          <div
            role="group"
            aria-label="Allocator risk per trade"
            className="flex flex-wrap items-center gap-1.5"
          >
            {!OVERNIGHT_HEAT_RISK_PRESETS.includes(
              riskPerTradePct as AllocatorRiskPct,
            ) ? (
              <button
                type="button"
                data-testid={`allocator-risk-pct-${riskPerTradePct}`}
                aria-pressed={true}
                data-active="true"
                onClick={() => playDeskSound("tick")}
                className="al-chip-btn shrink-0 px-2.5 py-1 text-[11px] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                {riskPerTradePct}%
              </button>
            ) : null}
            {OVERNIGHT_HEAT_RISK_PRESETS.map((preset) => {
              const active = Math.abs(riskPerTradePct - preset) < 0.001;
              return (
                <button
                  key={preset}
                  type="button"
                  data-testid={`allocator-risk-pct-${preset}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleRiskPresetSelect(preset)}
                  className="al-chip-btn shrink-0 px-2.5 py-1 text-[11px] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  {preset}%
                </button>
              );
            })}
          </div>
        </div>

        {/* Setup scope */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="al-eyebrow">Candidate Scope</span>
            {totalScopeCount > ALLOCATOR_HYDRATION_CAP ? (
              <span
                className="font-mono text-[10px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Top {ALLOCATOR_HYDRATION_CAP} of {totalScopeCount}
              </span>
            ) : null}
          </div>
          <div
            role="group"
            aria-label="Candidate signal scope"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              data-testid="allocator-scope-directional"
              aria-pressed={!includeNeutral}
              data-active={!includeNeutral ? "true" : "false"}
              onClick={() => {
                setIncludeNeutral(false);
                playDeskSound("tick");
              }}
              className="al-chip-btn shrink-0 px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              Directional only ({directionalRows.length})
            </button>
            <button
              type="button"
              data-testid="allocator-scope-all"
              aria-pressed={includeNeutral}
              data-active={includeNeutral ? "true" : "false"}
              onClick={() => {
                setIncludeNeutral(true);
                playDeskSound("tick");
              }}
              className="al-chip-btn shrink-0 px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              Include neutral ({directionalRows.length + neutralRows.length})
            </button>
          </div>
        </div>
        </div>

        {/* Overnight Gap Stress Test Segmented Toggle */}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="al-eyebrow">Overnight Gap Stress</span>
            <span
              className="text-[11px]"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {stress.isStressed
                ? `Modeling -${stress.gapPct}% adverse gap slippage past all stops`
                : "Test worst-case drawdown if stops slip overnight"}
            </span>
          </div>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <div
              data-testid="allocator-stress-toggle"
              role="group"
              aria-label="Overnight gap stress scenario"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {(
                [
                  { pct: 0 as AllocatorGapShockPct, label: "Normal Stops (0%)" },
                  { pct: 3 as AllocatorGapShockPct, label: "-3% Gap Shock" },
                  { pct: 5 as AllocatorGapShockPct, label: "-5% Tail Shock" },
                ] as const
              ).map((option) => {
                const active = gapShockPct === option.pct;
                return (
                  <button
                    key={option.pct}
                    type="button"
                    data-testid={`allocator-stress-${option.pct}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => {
                      setGapShockPct(option.pct);
                      playDeskSound("tick");
                    }}
                    className="al-chip-btn shrink-0 px-2.5 py-1 text-[11px] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="allocator-fee-toggle"
              aria-pressed={includeBasketFees}
              data-active={includeBasketFees ? "true" : "false"}
              onClick={() => {
                clearBasketActionFeedback();
                setIncludeBasketFees((prev) => !prev);
                playDeskSound("tick");
              }}
              title={
                includeBasketFees
                  ? `Hide estimated basket fees (${brokerLabel})`
                  : `Include estimated ${isHk ? "HKEX stamp duty & " : ""}${brokerLabel} basket fees`
              }
              className={cn(
                "al-print-hide print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                includeBasketFees
                  ? "inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:border-[var(--al-gold)] dark:hover:bg-[#2e2510]"
                  : "al-chip-btn",
              )}
            >
              <Receipt className="size-3 shrink-0" aria-hidden="true" />
              <span>
                {includeBasketFees ? `Est. Fees · ${brokerLabel}` : "Est. Fees"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Top Summary KPI Strip (4 compact tiles) */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div
          data-testid="allocator-kpi-account"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
        >
          <div className="al-eyebrow">Account</div>
          <div className="mt-1 whitespace-normal break-words font-mono text-base font-bold leading-tight tabular-nums text-[var(--al-on-surface)]">
            {hideMoney ? (
              MONEY_MASK
            ) : (
              <AnimatedNumber
                value={allocation.accountSize}
                format={(v) =>
                  formatAnimatedCash(allocation.accountSize, v, currencyPrefix)
                }
              />
            )}
          </div>
          <div
            data-testid="allocator-kpi-account-subtext"
            className="mt-0.5 whitespace-normal break-words text-[11px] leading-snug tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {isHk ? "HKD · Board-lot safe" : "USD · Cash-capped"}
          </div>
        </div>

        <div
          data-testid="allocator-kpi-deployed"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
        >
          <div className="al-eyebrow">Total Deployed</div>
          <div className="mt-1 whitespace-normal break-words font-mono text-base font-bold leading-tight tabular-nums text-[var(--al-on-surface)]">
            {hideMoney ? (
              MONEY_MASK
            ) : (
              <AnimatedNumber
                value={allocation.totalDeployed}
                format={(v) =>
                  formatAnimatedCash(allocation.totalDeployed, v, currencyPrefix)
                }
              />
            )}
          </div>
          <div
            data-testid="allocator-kpi-deployed-subtext"
            className="mt-0.5 whitespace-normal break-words font-mono text-[11px] leading-snug tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <AnimatedNumber
              value={allocation.deployedPct}
              format={(v) => `${v.toFixed(1)}%`}
            />{" "}
            cash ·{" "}
            {hideMoney ? (
              MONEY_MASK
            ) : (
              <AnimatedNumber
                value={allocation.remainingCash}
                format={(v) =>
                  formatAnimatedCash(allocation.remainingCash, v, currencyPrefix)
                }
              />
            )}{" "}
            free
          </div>
        </div>

        <div
          data-testid="allocator-kpi-heat"
          data-stress-pct={stress.gapPct}
          data-stress-breach={stress.breachesCeiling ? "true" : "false"}
          data-stress-severity={stress.severity}
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3 transition-colors"
          style={heatKpiHighlightStyle}
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5">
            <span className="al-eyebrow whitespace-normal leading-snug">
              {stress.isStressed ? "Stressed Heat" : "Combined Heat"}
            </span>
            {stress.breachesCeiling ? (
              <span
                className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider"
                style={{
                  color:
                    stress.severity === "crimson"
                      ? "var(--al-red-fg)"
                      : "var(--al-amber-fg)",
                }}
              >
                Over {allocation.heatCapPct.toFixed(0)}% cap
              </span>
            ) : stress.isStressed ? (
              <span
                className="shrink-0 font-mono text-[10px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                -{stress.gapPct}% gap
              </span>
            ) : null}
          </div>
          <div
            className="mt-1 whitespace-normal break-words font-mono text-base font-bold leading-tight tabular-nums"
            style={{
              color:
                stress.severity === "crimson"
                  ? "var(--al-red-fg)"
                  : stress.severity === "amber"
                    ? "var(--al-amber-fg)"
                    : "var(--al-on-surface)",
            }}
          >
            <AnimatedNumber
              value={displayedHeatPct}
              format={(v) => `${v.toFixed(2)}%`}
            />{" "}
            <span
              className="text-xs font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              / {allocation.heatCapPct.toFixed(1)}% cap
            </span>
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--al-bar-track)]">
              <span
                className="block h-full rounded-full transition-all duration-200"
                style={{
                  width: `${heatUtilizationPct}%`,
                  backgroundColor: heatBarColor,
                }}
              />
            </div>
            <span
              className="shrink-0 font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-red-fg)" }}
            >
              {hideMoney ? (
                MONEY_MASK
              ) : (
                <>
                  -
                  <AnimatedNumber
                    value={displayedLossDollars}
                    format={(v) =>
                      formatAnimatedCash(
                        displayedLossDollars,
                        v,
                        currencyPrefix,
                      )
                    }
                  />
                </>
              )}
            </span>
          </div>
          {stress.isStressed ? (
            <div
              data-testid="allocator-heat-slippage-sublabel"
              className="mt-1 whitespace-normal break-words font-mono text-[10px] leading-snug tabular-nums"
              style={{
                color: stress.breachesCeiling
                  ? stress.severity === "crimson"
                    ? "var(--al-red-fg)"
                    : "var(--al-amber-fg)"
                  : "var(--al-on-surface-muted)",
              }}
            >
              +{stress.slippageHeatDeltaPct.toFixed(2)}% gap slippage vs planned
            </div>
          ) : null}
        </div>

        <div
          data-testid="allocator-kpi-sized"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
        >
          <div className="al-eyebrow">Sized Setups</div>
          <div className="mt-1 whitespace-normal break-words font-mono text-base font-bold leading-tight tabular-nums text-[var(--al-on-surface)]">
            <AnimatedNumber
              value={allocation.sizedCount}
              format={(v) => String(Math.round(v))}
            />{" "}
            <span
              className="text-xs font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              / {displayRows.length} listed
            </span>
          </div>
          <div
            data-testid="allocator-kpi-sized-subtext"
            className="mt-0.5 whitespace-normal break-words text-[11px] leading-snug tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {excludedCount > 0
              ? allocation.belowOneLotCount > 0
                ? `${excludedCount} excluded · ${allocation.belowOneLotCount} below 1 lot`
                : allocation.missingLevelsCount > 0
                  ? `${excludedCount} excluded · ${allocation.missingLevelsCount} awaiting stop`
                  : allocation.eligibleCount > 0
                    ? `${excludedCount} excluded · ${allocation.effectiveRiskPerTradePct.toFixed(2)}%/trade`
                    : `${excludedCount} excluded`
              : allocation.belowOneLotCount > 0
                ? `${allocation.belowOneLotCount} below 1 lot`
                : allocation.missingLevelsCount > 0
                  ? `${allocation.missingLevelsCount} awaiting stop`
                  : `${allocation.effectiveRiskPerTradePct.toFixed(2)}%/trade`}
          </div>
        </div>
      </div>

      {/* Cross-Currency FX Equivalent Strip */}
      {fxEquivSummary ? (
        <div
          data-testid="allocator-fx-equiv"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-[var(--al-outline)]/80 bg-[var(--al-surface-elevated)]/70 px-3 py-1.5 font-mono text-[11px] leading-snug tabular-nums"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <span className="al-eyebrow shrink-0">
            {isHk ? "USD Equiv" : "HKD Equiv"}
          </span>{" "}
          <span className="min-w-0 whitespace-normal break-words text-[var(--al-on-surface)]">
            {fxEquivSummary}
          </span>
        </div>
      ) : null}

      {/* Basket Fee Reality Summary */}
      {includeBasketFees && basketFeeSummary.sizedCount > 0 ? (
        <div
          data-testid="allocator-fee-summary"
          data-broker={brokerProfile}
          data-market={isHk ? "HKEX" : "US"}
          aria-label="Estimated basket execution fees"
          className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-white p-3.5 dark:bg-[#161e2e]"
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Receipt
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow whitespace-normal">
                {isHk
                  ? `HKEX Stamp Duty & Basket Fees · ${basketFeeSummary.brokerLabel}`
                  : `Basket Execution Fees · ${basketFeeSummary.brokerLabel}`}
              </span>
            </div>
            <span
              className="min-w-0 whitespace-normal break-words font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {isHk
                ? `Incl. 0.10% HK stamp duty + levies + ${basketFeeSummary.brokerLabel}`
                : `${basketFeeSummary.brokerLabel} est. commissions`}
            </span>
          </div>

          <div className="grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div
              data-testid="allocator-fee-oneway"
              className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-2.5"
            >
              <div className="al-eyebrow">Est. 1-Way Entry Fees</div>
              <div className="mt-1 whitespace-normal break-words font-mono text-sm font-bold leading-tight tabular-nums text-[var(--al-on-surface)]">
                {hideMoney ? (
                  MONEY_MASK
                ) : (
                  <AnimatedNumber
                    value={basketFeeSummary.totalOneWayFees}
                    format={(v) => fmtPrice(v, currencyPrefix)}
                  />
                )}
              </div>
              <div
                className="mt-0.5 whitespace-normal break-words font-mono text-[11px] leading-snug tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {isHk
                  ? `incl. ${hideMoney ? MONEY_MASK : fmtCash(basketFeeSummary.totalStampDutyOneWay, "HK$")} stamp duty`
                  : `across ${basketFeeSummary.sizedCount} ${basketFeeSummary.sizedCount === 1 ? "order" : "orders"}`}
              </div>
            </div>

            <div
              data-testid="allocator-fee-roundtrip"
              className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-2.5"
            >
              <div className="al-eyebrow">Est. Round-Trip Fees</div>
              <div className="mt-1 whitespace-normal break-words font-mono text-sm font-bold leading-tight tabular-nums text-[var(--al-on-surface)]">
                {hideMoney ? (
                  MONEY_MASK
                ) : (
                  <AnimatedNumber
                    value={basketFeeSummary.totalRoundTripFees}
                    format={(v) => fmtPrice(v, currencyPrefix)}
                  />
                )}
              </div>
              <div
                className="mt-0.5 whitespace-normal break-words font-mono text-[11px] leading-snug tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {`${basketFeeSummary.roundTripDragPct.toFixed(2)}% drag across ${basketFeeSummary.sizedCount} ${basketFeeSummary.sizedCount === 1 ? "order" : "orders"}`}
              </div>
            </div>

            <div
              data-testid="allocator-fee-net-loss"
              className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-2.5"
            >
              <div className="al-eyebrow">Net Basket Max Loss</div>
              <div
                className="mt-1 whitespace-normal break-words font-mono text-sm font-bold leading-tight tabular-nums"
                style={{ color: "var(--al-red-fg)" }}
              >
                {hideMoney ? (
                  MONEY_MASK
                ) : (
                  <>
                    -
                    <AnimatedNumber
                      value={basketFeeSummary.netMaxLossWithFees}
                      format={(v) => fmtPrice(v, currencyPrefix)}
                    />
                  </>
                )}
              </div>
              <div
                className="mt-0.5 whitespace-normal break-words font-mono text-[11px] leading-snug tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                incl. round-trip fees
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Lazy Hydration Progress Indicator */}
      {hydratingCount > 0 ? (
        <div
          data-testid="allocator-hydrating-indicator"
          className="flex items-center gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-2 text-xs"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <LoaderCircle
            className="size-3.5 shrink-0 animate-spin"
            style={{ color: "var(--al-gold)" }}
            aria-hidden
          />
          <span>
            Hydrating technical stops for {hydratingCount}{" "}
            {hydratingCount === 1 ? "setup" : "setups"}…
          </span>
        </div>
      ) : null}

      {/* Empty directional state */}
      {displayRows.length === 0 ? (
        <div
          data-testid="allocator-empty-state"
          className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-8 text-center"
        >
          <p className="text-sm font-semibold text-[var(--al-on-surface)]">
            {effectiveSkipInBook && inBookCandidateCount > 0
              ? "All eligible setups in this view are already held in your portfolio."
              : !includeNeutral && neutralRows.length > 0
                ? "No bullish or bearish setups in this view right now."
                : "No covered setups available to size yet."}
          </p>
          {effectiveSkipInBook && inBookCandidateCount > 0 ? (
            <button
              type="button"
              onClick={handleToggleSkipInBook}
              className="al-chip-btn px-3 py-1 text-xs"
            >
              Show In-Book setups ({inBookCandidateCount})
            </button>
          ) : !includeNeutral && neutralRows.length > 0 ? (
            <button
              type="button"
              onClick={() => setIncludeNeutral(true)}
              className="al-chip-btn px-3 py-1 text-xs"
            >
              Include neutral setups ({neutralRows.length})
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Candidate Table Filter, Search & 4-Lens Sort Strip */}
          {displayRowList.length >= 2 ? (
            <div
              data-testid="allocator-table-controls"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
            >
              {showTableSearch ||
              hasMixedSides ||
              hasMixedRowStatuses ||
              hasActiveTableFilters ? (
                <div className="flex w-full min-w-0 max-w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                  {showTableSearch ? (
                    <div
                      data-testid="allocator-search-wrapper"
                      className="relative w-full min-w-0 max-w-full sm:w-44"
                    >
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        data-testid="allocator-search-input"
                        value={effectiveSearchQuery}
                        onChange={(event) => {
                          setSearchQueryState({
                            market,
                            query: event.target.value,
                          });
                        }}
                        onKeyDown={(event) => {
                          if (
                            event.key === "Escape" &&
                            effectiveSearchQuery.length > 0
                          ) {
                            event.preventDefault();
                            handleClearTableSearch();
                          }
                        }}
                        placeholder={
                          market === "hk"
                            ? "Filter ticker, name, 700…"
                            : "Filter ticker or name…"
                        }
                        aria-label="Filter allocation candidates by ticker or name"
                        autoComplete="off"
                        spellCheck={false}
                        className={cn(
                          "h-8 w-full min-w-0 max-w-full rounded-lg border border-[var(--al-outline)] bg-slate-50 pl-8 text-xs font-medium text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] transition-colors focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/35 dark:bg-[#1e293b]",
                          effectiveSearchQuery.length > 0 ? "pr-7" : "pr-3",
                        )}
                      />
                      {effectiveSearchQuery.length > 0 ? (
                        <button
                          type="button"
                          data-testid="allocator-search-clear"
                          aria-label="Clear candidate search"
                          onClick={handleClearTableSearch}
                          className="absolute right-1.5 top-1/2 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-slate-700"
                        >
                          <X className="size-3 shrink-0" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {hasMixedSides ||
                  hasMixedRowStatuses ||
                  hasActiveTableFilters ? (
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                      {hasMixedSides ? (
                        <div
                          data-testid="allocator-side-filter"
                          role="group"
                          aria-label="Filter allocation candidates by side"
                          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                        >
                          {ALLOCATOR_SIDE_FILTER_OPTIONS.map((option) => {
                            const isActive =
                              effectiveSideFilter === option.side;
                            const count =
                              option.side === "all"
                                ? displayRowList.length
                                : option.side === "long"
                                  ? longRowCount
                                  : shortRowCount;
                            return (
                              <button
                                key={option.side}
                                type="button"
                                data-testid={`allocator-side-${option.side}`}
                                aria-pressed={isActive}
                                data-active={isActive ? "true" : "false"}
                                onClick={() =>
                                  handleSelectSideFilter(option.side)
                                }
                                className={cn(
                                  "inline-flex shrink-0 max-w-full items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                                  isActive
                                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                    : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
                                )}
                              >
                                {`${option.label} (${count})`}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}

                      {hasMixedRowStatuses ? (
                        <button
                          type="button"
                          data-testid="allocator-filter-sized-only"
                          aria-pressed={effectiveSizedOnly}
                          data-active={effectiveSizedOnly ? "true" : "false"}
                          onClick={handleToggleSizedOnly}
                          title={
                            effectiveSizedOnly
                              ? "Show all listed allocation candidates including unsized rows"
                              : `Filter table to only the ${sizedRowCount} sized ${sizedRowCount === 1 ? "setup" : "setups"}`
                          }
                          className={cn(
                            "inline-flex shrink-0 max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                            effectiveSizedOnly
                              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                              : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
                          )}
                        >
                          <span>{`Sized Only (${sizedRowCount})`}</span>
                        </button>
                      ) : null}

                      {hasActiveTableFilters ? (
                        <span
                          data-testid="allocator-table-count"
                          className="font-mono text-[11px] font-medium tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {`Showing ${visibleAllocatedRows.length} of ${displayRowList.length}`}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div
                data-testid="allocator-sort-group"
                role="group"
                aria-label="Sort allocation candidates"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                <span
                  className="al-eyebrow shrink-0"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Sort:
                </span>
                {ALLOCATOR_TABLE_SORT_OPTIONS.map((option) => {
                  const isActive = tableSortBy === option.mode;
                  return (
                    <button
                      key={option.mode}
                      type="button"
                      data-testid={`allocator-sort-${option.mode}`}
                      aria-pressed={isActive}
                      data-active={isActive ? "true" : "false"}
                      onClick={() => handleSelectTableSort(option.mode)}
                      className={cn(
                        "inline-flex shrink-0 max-w-full items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {visibleAllocatedRows.length === 0 ? (
            <div
              data-testid="allocator-table-empty"
              role="status"
              aria-live="polite"
              className="flex min-w-0 max-w-full flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-7 text-center"
            >
              <p className="max-w-full break-words text-sm font-semibold text-[var(--al-on-surface)]">
                {effectiveSearchQuery.trim().length > 0
                  ? `No candidates match “${effectiveSearchQuery.trim()}” under the current filters.`
                  : "No candidates match the active filters."}
              </p>
              <p
                className="max-w-full text-xs leading-snug"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {`Showing 0 of ${displayRowList.length} listed ${displayRowList.length === 1 ? "candidate" : "candidates"}. Full-basket totals and actions remain active.`}
              </p>
              <button
                type="button"
                data-testid="allocator-table-reset-btn"
                onClick={handleResetTableFilters}
                className="inline-flex shrink-0 max-w-full items-center gap-1.5 rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[#7c5a00] transition-colors hover:opacity-90 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Structured Table */}
          <div
            data-testid="allocator-desktop-table"
            className="hidden overflow-x-auto rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] md:block"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr
                  className="border-b border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/80 text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <th scope="col" className="w-10 py-2.5 pl-3 pr-1">
                    <span className="sr-only">Include</span>
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Ticker
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Setup
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Spot
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Stop
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Size (Shares / Lots)
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Notional
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    {stress.isStressed
                      ? `Stressed Risk (-${stress.gapPct}%)`
                      : "Max Risk"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--al-outline)]/75">
                {visibleAllocatedRows.map((row) => {
                  const isExcluded = excludedByTicker.get(row.ticker) ?? false;
                  const isInBook = inBookCandidateTickers.has(row.ticker);
                  const imminentEarnings = isExcluded
                    ? undefined
                    : imminentEarningsByTicker.get(row.ticker);
                  const imminentDividend = isExcluded
                    ? undefined
                    : imminentDividendByTicker.get(row.ticker);
                  return (
                  <tr
                    key={row.ticker}
                    data-testid={`allocator-row-${row.ticker}`}
                    data-row-status={isExcluded ? "excluded" : row.status}
                    data-excluded={isExcluded ? "true" : "false"}
                    className={cn(
                      "transition-colors hover:bg-[var(--al-hover)]/45",
                      isExcluded && "opacity-60",
                    )}
                  >
                    <td className="w-10 py-2.5 pl-3 pr-1 align-middle">
                      <input
                        type="checkbox"
                        checked={!isExcluded}
                        onChange={() => handleToggleTicker(row.ticker)}
                        data-testid={`allocator-toggle-${row.ticker}`}
                        aria-label={`Include ${row.ticker} in basket sizing`}
                        className="size-4 cursor-pointer rounded border-[var(--al-outline)] accent-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--al-surface-card)]"
                      />
                    </td>
                    <td className="px-3 py-2.5 align-middle">
                      <Link
                        href={`/tickers?ticker=${encodeURIComponent(row.ticker)}#trade-discipline-planner`}
                        className="group block min-w-0 focus-visible:outline-none focus-visible:underline"
                      >
                        <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[var(--al-on-surface)] group-hover:text-[var(--al-gold)]">
                            {row.ticker}
                          </span>
                          {isInBook ? (
                            <span
                              data-testid={`allocator-in-book-${row.ticker}`}
                              title="Already held in your personal portfolio"
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            >
                              <Briefcase
                                className="size-2.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>In Book</span>
                            </span>
                          ) : null}
                        </span>
                        <span
                          className="block max-w-[10.5rem] truncate text-[11px]"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {row.name}
                        </span>
                      </Link>
                      {imminentEarnings || imminentDividend || row.earningsHaircutApplied ? (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {imminentEarnings ? (
                            <span
                              data-testid={`allocator-earnings-badge-${row.ticker}`}
                              title={imminentEarnings.title}
                              className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums"
                              style={{
                                borderColor:
                                  "color-mix(in srgb, var(--al-amber-bold) 40%, var(--al-outline))",
                                backgroundColor: "var(--al-amber-bg)",
                                color: "var(--al-amber-fg)",
                              }}
                            >
                              <Calendar
                                className="size-2.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{imminentEarnings.label}</span>
                            </span>
                          ) : imminentDividend ? (
                            <span
                              data-testid={`allocator-dividend-badge-${row.ticker}`}
                              title={imminentDividend.title}
                              className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums"
                              style={goldBadgeStyle}
                            >
                              <Calendar
                                className="size-2.5 shrink-0"
                                style={{ color: "var(--al-gold)" }}
                                aria-hidden="true"
                              />
                              <span>{imminentDividend.label}</span>
                            </span>
                          ) : null}
                          {row.earningsHaircutApplied ? (
                            <span
                              data-testid={`allocator-earnings-haircut-badge-${row.ticker}`}
                              title="Target risk budget halved (0.5×) for imminent earnings risk"
                              className="inline-flex items-center rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums"
                              style={{
                                borderColor:
                                  "color-mix(in srgb, var(--al-gold) 70%, var(--al-outline))",
                                backgroundColor:
                                  "color-mix(in srgb, var(--al-gold) 16%, var(--al-surface-elevated))",
                                color: "var(--al-on-surface)",
                              }}
                            >
                              ½ Earnings
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-3 py-2.5 align-middle">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Pill variant={signalPillVariant(row.signal)}>
                          {row.signal}
                        </Pill>
                        <span
                          className="rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {row.side === "SHORT" ? "Short / Hedge" : "Long"}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-right align-middle font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                      {row.spot != null ? fmtPrice(row.spot, currencyPrefix) : "—"}
                    </td>

                    <td className="px-3 py-2.5 text-right align-middle">
                      {row.stop != null ? (
                        <div>
                          <div className="font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                            {fmtPrice(row.stop, currencyPrefix)}
                          </div>
                          <div
                            className="font-mono text-[10px] tabular-nums"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {row.stopBasis ? `${row.stopBasis} · ` : ""}
                            {stopDistanceLabel(row)}
                          </div>
                        </div>
                      ) : (
                        <span
                          className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 text-[10px] font-medium"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {hydratingTickerSet.has(row.ticker)
                            ? "Hydrating…"
                            : "Run desk for stop"}
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right align-middle">
                      {isExcluded ? (
                        <span
                          data-testid={`allocator-excluded-badge-${row.ticker}`}
                          className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Excluded
                        </span>
                      ) : row.status === "sized" ? (
                        <div>
                          <div className="font-mono font-bold tabular-nums text-[var(--al-on-surface)]">
                            {row.shares.toLocaleString("en-US")} sh
                            {row.boardLotSize != null && row.lots != null ? (
                              <span
                                className="ml-1 font-semibold"
                                style={{ color: "var(--al-gold)" }}
                              >
                                ({formatLotsLabel(row.lots)})
                              </span>
                            ) : null}
                          </div>
                          {row.boardLotSize != null || row.isCapitalCapped ? (
                            <div
                              className="font-mono text-[10px] tabular-nums"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {row.boardLotSize != null
                                ? `${row.boardLotSize}/lot`
                                : ""}
                              {row.boardLotSize != null && row.isCapitalCapped
                                ? " · "
                                : ""}
                              {row.isCapitalCapped ? "Cash-capped" : ""}
                            </div>
                          ) : null}
                        </div>
                      ) : row.status === "below_one_lot" ? (
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <span
                            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                            style={{
                              borderColor:
                                "color-mix(in srgb, var(--al-amber-bold) 35%, var(--al-outline))",
                              backgroundColor: "var(--al-amber-bg)",
                              color: "var(--al-amber-fg)",
                            }}
                          >
                            <AlertTriangle className="size-2.5 shrink-0" aria-hidden />
                            <span>
                              Below 1 lot (min{" "}
                              {row.oneLotCost != null
                                ? hideMoney
                                  ? MONEY_MASK
                                  : fmtCash(row.oneLotCost, currencyPrefix)
                                : "1 lot"}
                              )
                            </span>
                          </span>
                          {row.oneLotRisk != null && row.boardLotSize != null ? (
                            <span
                              className="font-mono text-[10px] tabular-nums"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {row.boardLotSize}/lot · risk{" "}
                              {hideMoney
                                ? MONEY_MASK
                                : fmtCash(row.oneLotRisk, currencyPrefix)}
                            </span>
                          ) : null}
                        </div>
                      ) : row.status === "capital_exhausted" ? (
                        <span
                          className="font-mono text-[11px]"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Below 1 sh
                        </span>
                      ) : (
                        <span style={{ color: "var(--al-on-surface-muted)" }}>—</span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right align-middle">
                      {!isExcluded && row.status === "sized" ? (
                        <div>
                          <div className="font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                            {hideMoney
                              ? MONEY_MASK
                              : fmtCash(row.notional, currencyPrefix)}
                          </div>
                          <div
                            className="font-mono text-[10px] tabular-nums"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {row.weightPct.toFixed(1)}%
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: "var(--al-on-surface-muted)" }}>—</span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right align-middle">
                      {!isExcluded && row.status === "sized" ? (
                        (() => {
                          const rowStress = stress.byTicker[row.ticker];
                          const lossDollars =
                            stress.isStressed && rowStress
                              ? rowStress.stressedLoss
                              : row.maxRisk;
                          const lossPct =
                            stress.isStressed && rowStress
                              ? rowStress.stressedRiskPctOfAccount
                              : row.riskPctOfAccount;
                          return (
                            <div>
                              <div
                                className="font-mono font-semibold tabular-nums"
                                style={{ color: "var(--al-red-fg)" }}
                              >
                                {hideMoney
                                  ? MONEY_MASK
                                  : `-${fmtCash(lossDollars, currencyPrefix)}`}
                              </div>
                              <div
                                className="font-mono text-[10px] tabular-nums"
                                style={{ color: "var(--al-on-surface-muted)" }}
                              >
                                {lossPct.toFixed(2)}%
                                {stress.isStressed &&
                                rowStress &&
                                rowStress.gapSlippage > 0
                                  ? hideMoney
                                    ? ` (+${MONEY_MASK} gap)`
                                    : ` (+${fmtCash(rowStress.gapSlippage, currencyPrefix)} gap)`
                                  : ""}
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        <span style={{ color: "var(--al-on-surface-muted)" }}>—</span>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Compact Stacked Cards (<md, 0px horizontal overflow at 390×844) */}
          <div
            data-testid="allocator-mobile-cards"
            className="space-y-2.5 md:hidden"
          >
            {visibleAllocatedRows.map((row) => {
              const isExcluded = excludedByTicker.get(row.ticker) ?? false;
              const isInBook = inBookCandidateTickers.has(row.ticker);
              const rowStress = isExcluded
                ? undefined
                : stress.byTicker[row.ticker];
              const imminentEarnings = isExcluded
                ? undefined
                : imminentEarningsByTicker.get(row.ticker);
              const imminentDividend = isExcluded
                ? undefined
                : imminentDividendByTicker.get(row.ticker);
              const mobileLossDollars =
                stress.isStressed && rowStress
                  ? rowStress.stressedLoss
                  : row.maxRisk;
              const mobileLossPct =
                stress.isStressed && rowStress
                  ? rowStress.stressedRiskPctOfAccount
                  : row.riskPctOfAccount;

              return (
                <div
                  key={row.ticker}
                  data-testid={`allocator-mobile-row-${row.ticker}`}
                  data-row-status={isExcluded ? "excluded" : row.status}
                  data-excluded={isExcluded ? "true" : "false"}
                  className={cn(
                    "min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3 transition-opacity",
                    isExcluded && "opacity-60",
                  )}
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={!isExcluded}
                        onChange={() => handleToggleTicker(row.ticker)}
                        data-testid={`allocator-mobile-toggle-${row.ticker}`}
                        aria-label={`Include ${row.ticker} in basket sizing`}
                        className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-[var(--al-outline)] accent-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--al-surface-card)]"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/tickers?ticker=${encodeURIComponent(row.ticker)}#trade-discipline-planner`}
                          className="block min-w-0"
                        >
                          <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                            <span className="font-mono text-sm font-bold text-[var(--al-on-surface)]">
                              {row.ticker}
                            </span>
                            {isInBook ? (
                              <span
                                data-testid={`allocator-mobile-in-book-${row.ticker}`}
                                title="Already held in your personal portfolio"
                                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                              >
                                <Briefcase
                                  className="size-2.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>In Book</span>
                              </span>
                            ) : null}
                          </span>
                          <span
                            className="block whitespace-normal break-words text-[11px] leading-snug"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {row.name}
                          </span>
                        </Link>
                        {imminentEarnings || imminentDividend || row.earningsHaircutApplied ? (
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {imminentEarnings ? (
                              <span
                                data-testid={`allocator-mobile-earnings-badge-${row.ticker}`}
                                title={imminentEarnings.title}
                                className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums"
                                style={{
                                  borderColor:
                                    "color-mix(in srgb, var(--al-amber-bold) 40%, var(--al-outline))",
                                  backgroundColor: "var(--al-amber-bg)",
                                  color: "var(--al-amber-fg)",
                                }}
                              >
                                <Calendar
                                  className="size-2.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>{imminentEarnings.label}</span>
                              </span>
                            ) : imminentDividend ? (
                              <span
                                data-testid={`allocator-mobile-dividend-badge-${row.ticker}`}
                                title={imminentDividend.title}
                                className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums"
                                style={goldBadgeStyle}
                              >
                                <Calendar
                                  className="size-2.5 shrink-0"
                                  style={{ color: "var(--al-gold)" }}
                                  aria-hidden="true"
                                />
                                <span>{imminentDividend.label}</span>
                              </span>
                            ) : null}
                            {row.earningsHaircutApplied ? (
                              <span
                                data-testid={`allocator-mobile-earnings-haircut-badge-${row.ticker}`}
                                title="Target risk budget halved (0.5×) for imminent earnings risk"
                                className="inline-flex items-center rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums"
                                style={{
                                  borderColor:
                                    "color-mix(in srgb, var(--al-gold) 70%, var(--al-outline))",
                                  backgroundColor:
                                    "color-mix(in srgb, var(--al-gold) 16%, var(--al-surface-elevated))",
                                  color: "var(--al-on-surface)",
                                }}
                              >
                                ½ Earnings
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                      <Pill variant={signalPillVariant(row.signal)}>
                        {row.signal}
                      </Pill>
                      <span
                        className="rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {row.side === "SHORT" ? "Short / Hedge" : "Long"}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-[var(--al-outline)]/65 pt-2 text-xs">
                    <div className="min-w-0">
                      <div className="al-eyebrow">Spot / Stop</div>
                      <div className="mt-0.5 whitespace-normal break-words font-mono font-semibold leading-snug tabular-nums text-[var(--al-on-surface)]">
                        {row.spot != null ? fmtPrice(row.spot, currencyPrefix) : "—"}
                      </div>
                      <div
                        className="mt-0.5 whitespace-normal break-words font-mono text-[10px] leading-snug tabular-nums"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {row.stop != null
                          ? `Stop ${fmtPrice(row.stop, currencyPrefix)} (${stopDistanceLabel(row)})`
                          : hydratingTickerSet.has(row.ticker)
                            ? "Hydrating…"
                            : "Run desk for stop"}
                      </div>
                    </div>

                    <div className="min-w-0 text-right">
                      <div className="al-eyebrow">Size / Risk</div>
                      {isExcluded ? (
                        <div className="mt-1 flex justify-end">
                          <span
                            data-testid={`allocator-mobile-excluded-badge-${row.ticker}`}
                            className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            Excluded
                          </span>
                        </div>
                      ) : row.status === "sized" ? (
                        <>
                          <div
                            data-testid={`allocator-mobile-size-${row.ticker}`}
                            className="mt-0.5 whitespace-normal break-words font-mono font-bold leading-snug tabular-nums text-[var(--al-on-surface)]"
                          >
                            {row.shares.toLocaleString("en-US")} sh
                            {row.boardLotSize != null && row.lots != null
                              ? ` (${formatLotsLabel(row.lots)})`
                              : ""}
                          </div>
                          <div
                            data-testid={`allocator-mobile-notional-${row.ticker}`}
                            className="mt-0.5 whitespace-normal break-words font-mono text-[10px] leading-snug tabular-nums"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            Notional{" "}
                            {hideMoney
                              ? MONEY_MASK
                              : fmtCash(row.notional, currencyPrefix)}
                          </div>
                          <div
                            data-testid={`allocator-mobile-risk-${row.ticker}`}
                            className="mt-0.5 whitespace-normal break-words font-mono text-[10px] font-semibold leading-snug tabular-nums"
                            style={{ color: "var(--al-red-fg)" }}
                          >
                            {stress.isStressed
                              ? `Stressed ${hideMoney ? MONEY_MASK : `-${fmtCash(mobileLossDollars, currencyPrefix)}`}`
                              : `Risk ${hideMoney ? MONEY_MASK : `-${fmtCash(mobileLossDollars, currencyPrefix)}`}`}{" "}
                            · {mobileLossPct.toFixed(2)}%
                          </div>
                        </>
                      ) : row.status === "below_one_lot" ? (
                        <div
                          className="mt-0.5 whitespace-normal break-words font-mono text-[10px] font-semibold leading-snug tabular-nums"
                          style={{ color: "var(--al-amber-fg)" }}
                        >
                          Below 1 lot (min{" "}
                          {row.oneLotCost != null
                            ? hideMoney
                              ? MONEY_MASK
                              : fmtCash(row.oneLotCost, currencyPrefix)
                            : "1 lot"}
                          )
                        </div>
                      ) : (
                        <div
                          className="mt-0.5 font-mono text-[11px]"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {row.status === "capital_exhausted" ? "Below 1 sh" : "—"}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
            </>
          )}
        </>
      )}

      {/* Footer Actions */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 border-t border-[var(--al-outline)]/75 pt-3">
        <div className="min-w-0 flex-1 basis-52 space-y-1">
          <span
            className="block text-[11px] leading-snug"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Sized strictly from real desk technical stops · never invents levels · math-only helper, not financial advice.
          </span>
          {showArmStopsStatus ? (
            <div
              data-testid="allocator-arm-stops-status"
              role="status"
              aria-live="polite"
              className="inline-flex max-w-full flex-wrap items-center gap-1.5 font-mono text-[11px] font-medium leading-snug"
              style={{ color: "var(--al-gold)" }}
            >
              <BellRing className="size-3 shrink-0" aria-hidden />
              <span className="whitespace-normal break-words">
                {armStopsStatus}
              </span>
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {eligibleStopRows.length > 0 ? (
            <button
              type="button"
              data-testid="allocator-log-journal-btn"
              data-logged={showLoggedPlans ? "true" : "false"}
              onClick={handleLogSizedPlans}
              title={`Log all ${eligibleStopRows.length} sized ${eligibleStopRows.length === 1 ? "plan" : "plans"} to your personal trade journal`}
              className="al-chip-btn max-w-full shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={
                showLoggedPlans
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : undefined
              }
            >
              {showLoggedPlans ? (
                <span>
                  {`✓ Logged ${loggedPlansCount} ${loggedPlansCount === 1 ? "Plan" : "Plans"}`}
                </span>
              ) : (
                <>
                  <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{`Log Sized Plans (${eligibleStopRows.length})`}</span>
                </>
              )}
            </button>
          ) : null}

          {journal.length > 0 ? (
            <Link
              href="/profile#trade-journal"
              data-testid="allocator-journal-link"
              className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap text-xs font-semibold tabular-nums transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={{ color: "var(--al-gold)" }}
            >
              {`Journal (${journal.length}) →`}
            </Link>
          ) : null}

          {eligibleStopRows.length > 0 ? (
            <button
              type="button"
              data-testid="allocator-arm-stops-btn"
              data-armed={allStopsArmed ? "true" : "false"}
              aria-pressed={allStopsArmed}
              onClick={handleArmSizedStops}
              title={
                allStopsArmed
                  ? `All ${armedStopCount} sized hard stops are armed in your alerts bell`
                  : `Arm hard-stop price alerts for all ${eligibleStopRows.length} sized setups`
              }
              className="al-chip-btn max-w-full shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={
                allStopsArmed
                  ? {
                      borderColor: "var(--al-gold)",
                      backgroundColor:
                        "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
                      color: "var(--al-gold)",
                    }
                  : undefined
              }
            >
              {allStopsArmed ? (
                <>
                  <BellRing className="size-3.5 shrink-0" aria-hidden />
                  <span>{`Sized Stops Armed (${armedStopCount})`}</span>
                </>
              ) : (
                <>
                  <Bell className="size-3.5 shrink-0" aria-hidden />
                  <span>{`Arm Sized Stops (${eligibleStopRows.length})`}</span>
                </>
              )}
            </button>
          ) : null}

          <button
            type="button"
            data-testid="allocator-export-csv-btn"
            data-saved={savedCsv ? "true" : "false"}
            onClick={handleExportBasketCsv}
            disabled={sizedIncludedRows.length === 0}
            title={
              sizedIncludedRows.length === 0
                ? "Include at least one sized setup to export CSV"
                : `Download RFC-4180 CSV order basket for ${sizedIncludedRows.length} sized ${sizedIncludedRows.length === 1 ? "setup" : "setups"}`
            }
            className={cn(
              "al-chip-btn al-print-hide print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              "disabled:cursor-not-allowed disabled:opacity-50",
              savedCsv &&
                "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300",
            )}
            style={
              savedCsv
                ? {
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }
                : undefined
            }
          >
            {savedCsv ? (
              <span>✓ Saved CSV</span>
            ) : (
              <>
                <Download className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Export CSV</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="allocator-copy-ticket-btn"
            onClick={() => void handleCopyOrderTicket()}
            disabled={allocation.sizedCount === 0}
            className={cn(
              "al-chip-btn max-w-full shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              "disabled:cursor-not-allowed disabled:opacity-50",
            )}
            style={
              copiedTicket
                ? {
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }
                : undefined
            }
          >
            {copiedTicket ? (
              <span>✓ Copied ticket</span>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden />
                <span>Copy Order Ticket</span>
              </>
            )}
          </button>

          {topSizedRow != null ? (
            <button
              type="button"
              data-testid="allocator-save-note-btn"
              data-saved={isNoteSaved ? "true" : "false"}
              onClick={handleSaveTopPickNote}
              title={
                isNoteSaved
                  ? `Saved ${topSizedRow.ticker} risk allocation note to private ticker notes`
                  : `Save ${topSizedRow.ticker} risk allocation note to private ticker notes`
              }
              aria-label={
                isNoteSaved
                  ? `Saved ${topSizedRow.ticker} risk allocation note`
                  : `Save ${topSizedRow.ticker} risk allocation note`
              }
              className="al-chip-btn al-print-hide print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={
                isNoteSaved
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : undefined
              }
            >
              {isNoteSaved ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{`Saved ${topSizedRow.ticker}`}</span>
                </>
              ) : (
                <>
                  <NotebookPen
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>{`Save ${topSizedRow.ticker} Note`}</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
