"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  BellRing,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  ImageDown,
  MessageSquareText,
  NotebookPen,
  Receipt,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Pill } from "@/components/primitives";
import { ScaledEntryTrancheCard } from "@/components/ScaledEntryTrancheCard";
import { WhatIfPriceSimulator } from "@/components/WhatIfPriceSimulator";
import * as api from "@/lib/api";
import type { MarketCatalystItem, MarketRegimeLabel } from "@/lib/api";
import {
  computeFeeAdjustedPlan,
  computeTradeFeeEstimate,
  getBrokerFeeProfileLabel,
  PLANNER_INCLUDE_FEES_STORAGE_KEY,
  resolveBrokerFeeProfile,
  type BrokerFeeProfileId,
  type FeeAdjustedPlanMetrics,
  type TradeFeeEstimate,
} from "@/lib/broker-fees";
import {
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import {
  formatHkexTickSize,
  getHkexTickSize,
  isValidHkexTick,
  roundToHkexTick,
} from "@/lib/hkex-ticks";
import {
  armTickerPlanAlerts,
  removeLevelAlert,
  removeTickerAlerts,
  upsertSingleLevelAlert,
  useLevelAlerts,
  type LevelAlertDirection,
} from "@/lib/level-alerts-store";
import {
  savePersonalRiskProfile,
  usePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  buildTradePlanShareCardSvg,
  downloadShareCardPng,
  shareCardFilename,
} from "@/lib/share-card-export";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  useTradeJournal,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";

export type TradeConsensusSignal = "BULLISH" | "BEARISH" | "NEUTRAL" | "MIXED";
export type TradeEntryAnchor = "spot" | "sma20" | "sma50";
export type TradeRiskPct = number;
export type GuardrailStatus = "pass" | "caution" | "flag";
export type FlightCheckStatus = "pass" | "caution" | "neutral";
export type FlightCheckId = "stop" | "rr" | "earnings" | "regime" | "lot";

export interface FlightCheckItem {
  id: FlightCheckId;
  status: FlightCheckStatus;
  label: string;
}

export interface PreTradeFlightCheckInput {
  hasValidStop: boolean;
  stopDistancePct: number | null;
  rr: number | null;
  daysToEarnings: number | null;
  regime: MarketRegimeLabel | null;
  vixLevel: number | null;
  isBelowOneLot?: boolean;
}

export interface PreTradeFlightCheckResult {
  checks: FlightCheckItem[];
  passedCount: number;
  totalCount: number;
  cautionCount: number;
  verdict: "clear" | "caution";
}

export interface TradeDisciplinePlannerProps {
  ticker: string;
  currencyPrefix: string;
  spot: number | null;
  sma20: number | null;
  sma50: number | null;
  support: number | null;
  resistance: number | null;
  rsi14: number | null;
  consensusSignal: TradeConsensusSignal;
  evidenceScorePct: number | null;
  bullTarget?: number | null;
  direction?: "LONG" | "SHORT";
}

export interface TradeGuardrailCheck {
  id: "evidence" | "rr" | "rsi" | "direction";
  label: string;
  status: GuardrailStatus;
  detail: string;
}

export interface ProfitLadderRung {
  multiple: 1 | 2 | 3;
  label: string;
  role: string;
  targetPrice: number;
  profitAmount: number;
  returnPct: number;
}

export interface ProfitLadderInput {
  entry: number;
  stop: number;
  shares: number;
  direction: "LONG" | "SHORT";
}

export interface LadderRungNetProfitInput {
  entryPrice: number;
  targetPrice: number;
  shares: number;
  brokerProfile: BrokerFeeProfileId;
  isHk: boolean;
  direction?: "LONG" | "SHORT";
}

export interface LadderRungNetProfitResult {
  grossProfit: number;
  roundTripFees: number;
  netProfit: number;
}

export interface BrokerBracketTicketInput {
  ticker: string;
  direction: "LONG" | "SHORT";
  currencyPrefix: string;
  isHk: boolean;
  shares: number;
  boardLots?: number | null;
  entryPrice: number;
  anchorLabel: string;
  stopPrice: number;
  stopPct?: number;
  maxRiskDollars?: number;
  ladderRungs: readonly ProfitLadderRung[];
  includeEstFees?: boolean;
  brokerProfile?: BrokerFeeProfileId;
  rungNetProfits?: readonly LadderRungNetProfitResult[];
}

export interface SingleTradeGapStressInput {
  entryPrice: number;
  stopPrice: number;
  shares: number;
  direction: "LONG" | "SHORT";
  accountSize: number;
}

export interface SingleTradeGapStressResult {
  gap3Price: number;
  loss3: number;
  pct3: number;
  slippage3: number;
  gap5Price: number;
  loss5: number;
  pct5: number;
  slippage5: number;
  plannedLoss: number;
  elevated: boolean;
}

export interface ComputedTradePlan {
  isHk: boolean;
  currencyPrefix: string;
  boardLotSize: number | null;
  boardLots: number | null;
  lotCost: number | null;
  oneLotRisk: number | null;
  isBelowOneLot: boolean;
  accountSize: number;
  riskPct: TradeRiskPct;
  entryAnchor: TradeEntryAnchor;
  anchorLabel: string;
  entryPrice: number;
  stopPrice: number;
  stopBasisLabel: string;
  isEntryInvalid: boolean;
  isCapitalCapped: boolean;
  maxRiskDollars: number;
  riskPerShare: number;
  shares: number;
  positionCost: number;
  allocationPct: number;
  actualMaxLoss: number;
  actualRiskPct: number;
  stopPct: number;
  baseTarget: number;
  baseTargetIsFallback: boolean;
  basePct: number;
  bullExtTarget: number;
  bullPct: number;
  rewardBase: number;
  rrBase: number;
  rewardBull: number;
  rrBull: number;
  guardrails: TradeGuardrailCheck[];
  passedGuardrails: number;
  verdictLabel: string;
  verdictStatus: GuardrailStatus;
}

interface PersistedSizerPrefs {
  accountUsd: number;
  accountHkd: number;
  riskPct: TradeRiskPct;
}

type HkexRecoveryAction =
  | {
      kind: "sma20";
      testId: "hkex-recover-sma20";
      label: string;
    }
  | {
      kind: "risk2";
      testId: "hkex-recover-risk2";
      label: string;
    }
  | {
      kind: "capital";
      testId: "hkex-recover-capital";
      label: string;
      amount: number;
    };

const STORAGE_KEY = "marketpulse-trade-sizer";

const DEFAULT_USD_ACCOUNT = 25_000;
const DEFAULT_HKD_ACCOUNT = 250_000;
const DEFAULT_RISK_PCT: TradeRiskPct = 1;
const PLANNER_MASKED_MONEY = "••••";
const PLANNER_HIDDEN_TICKET_MONEY = "[Hidden]";

const US_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "$10k", value: 10_000 },
  { label: "$25k", value: 25_000 },
  { label: "$50k", value: 50_000 },
  { label: "$100k", value: 100_000 },
];

const HK_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "HK$100k", value: 100_000 },
  { label: "HK$250k", value: 250_000 },
  { label: "HK$500k", value: 500_000 },
  { label: "HK$1M", value: 1_000_000 },
];

const RISK_OPTIONS: ReadonlyArray<{
  value: TradeRiskPct;
  label: string;
  tag: string;
}> = [
  { value: 0.5, label: "0.5%", tag: "Conservative" },
  { value: 1, label: "1.0%", tag: "Standard" },
  { value: 2, label: "2.0%", tag: "Active" },
];

const HKEX_BOARD_LOT_SIZES: Readonly<Record<string, number>> = {
  "0700.HK": 100,
  "9988.HK": 100,
  "3690.HK": 100,
  "0388.HK": 100,
  "9999.HK": 100,
  "1299.HK": 200,
  "1810.HK": 200,
  "2020.HK": 200,
  "0005.HK": 400,
  "0981.HK": 500,
  "1211.HK": 500,
  "0941.HK": 500,
  "2318.HK": 500,
  "9618.HK": 50,
  "9888.HK": 50,
  "1398.HK": 1000,
};

const DEFAULT_HKEX_BOARD_LOT_SIZE = 100;

export function getHkexBoardLotSize(ticker: string): number | null {
  const normalized = ticker.trim().toUpperCase().replace(/\s+/g, "");
  if (!normalized.endsWith(".HK")) return null;
  return HKEX_BOARD_LOT_SIZES[normalized] ?? DEFAULT_HKEX_BOARD_LOT_SIZE;
}

function formatLotsLabel(boardLots: number): string {
  return `${boardLots.toLocaleString("en-US")} ${boardLots === 1 ? "lot" : "lots"}`;
}

function formatAnimatedCash(
  target: number,
  value: number,
  prefix: string,
): string {
  const isWholeTarget = Math.abs(target - Math.round(target)) < 0.005;
  return fmtCash(isWholeTarget ? Math.round(value) : value, prefix);
}

function renderAnimatedPositionSize(plan: ComputedTradePlan): React.ReactNode {
  if (plan.boardLotSize != null && plan.boardLots != null) {
    return (
      <>
        <AnimatedNumber
          value={plan.shares}
          format={(v) => `${Math.round(v).toLocaleString("en-US")} sh`}
        />{" "}
        (
        <AnimatedNumber
          value={plan.boardLots}
          format={(v) => formatLotsLabel(Math.round(v))}
        />
        ) ·{" "}
        <AnimatedNumber
          value={plan.allocationPct}
          format={(v) => `${v.toFixed(1)}%`}
        />
      </>
    );
  }
  return (
    <>
      <AnimatedNumber
        value={plan.shares}
        format={(v) => `${Math.round(v).toLocaleString("en-US")} shares`}
      />{" "}
      (
      <AnimatedNumber
        value={plan.allocationPct}
        format={(v) => `${v.toFixed(1)}%`}
      />
      )
    </>
  );
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export const CUSTOM_RISK_MIN_PCT = 0.25;
export const CUSTOM_RISK_MAX_PCT = 3.0;

export function clampCustomRiskPct(raw: string | number): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    return round2(
      Math.min(CUSTOM_RISK_MAX_PCT, Math.max(CUSTOM_RISK_MIN_PCT, raw)),
    );
  }
  const cleaned = raw.trim().replace(/%$/, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return round2(
    Math.min(CUSTOM_RISK_MAX_PCT, Math.max(CUSTOM_RISK_MIN_PCT, parsed)),
  );
}

function isValidRiskPct(value: unknown): value is TradeRiskPct {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0.25 &&
    value <= 5.0
  );
}

function computeHalvedRiskPct(current: TradeRiskPct): TradeRiskPct {
  if (current === 2) return 1;
  if (current === 1) return 0.5;
  if (current <= 0.5) return 0.25;
  return round2(Math.max(0.25, current / 2));
}

function formatRiskPctText(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  if (Math.abs(value * 10 - Math.round(value * 10)) >= 0.01) {
    return value.toFixed(2);
  }
  return value.toFixed(1);
}

const CATALYST_CACHE_TTL_MS = 5 * 60 * 1000;

interface CatalystCacheEntry {
  item: MarketCatalystItem | null;
  asOf: Date | null;
  fetchedAt: number;
}

const plannerCatalystCache = new Map<string, CatalystCacheEntry>();

export function clearPlannerCatalystCache(): void {
  plannerCatalystCache.clear();
}

const REGIME_CACHE_TTL_MS = 5 * 60 * 1000;

interface PlannerRegimeCacheEntry {
  data: api.MarketRegimeResponse;
  fetchedAt: number;
}

let plannerRegimeCache: PlannerRegimeCacheEntry | null = null;

export function clearPlannerRegimeCache(): void {
  plannerRegimeCache = null;
}

function readFreshPlannerRegimeCache(): api.MarketRegimeResponse | null {
  if (!plannerRegimeCache) return null;
  if (Date.now() - plannerRegimeCache.fetchedAt > REGIME_CACHE_TTL_MS) {
    plannerRegimeCache = null;
    return null;
  }
  return plannerRegimeCache.data;
}

const FX_CACHE_TTL_MS = 10 * 60 * 1000;

interface PlannerFxCacheEntry {
  rate: number;
  fetchedAt: number;
}

let plannerFxCache: PlannerFxCacheEntry | null = null;

export function clearTradePlannerFxCache(): void {
  plannerFxCache = null;
}

function readFreshPlannerFxRate(): number | null {
  if (!plannerFxCache) return null;
  if (Date.now() - plannerFxCache.fetchedAt > FX_CACHE_TTL_MS) {
    plannerFxCache = null;
    return null;
  }
  return plannerFxCache.rate;
}

const PLANNER_REGIME_FALLBACK_LABELS: Record<api.MarketRegimeLabel, string> = {
  risk_on: "Risk-On",
  neutral: "Neutral",
  cautious: "Cautious",
  risk_off: "Risk-Off",
};

function resolveRegimeVix(
  regime: api.MarketRegimeResponse | null,
): number | null {
  if (!regime) return null;
  if (typeof regime.vix_level === "number" && Number.isFinite(regime.vix_level)) {
    return regime.vix_level;
  }
  if (Array.isArray(regime.indices)) {
    const vixIdx = regime.indices.find(
      (idx) =>
        idx != null &&
        (idx.market === "vol" ||
          idx.symbol?.trim().toUpperCase() === "^VIX" ||
          idx.label?.trim().toUpperCase() === "VIX"),
    );
    if (vixIdx && typeof vixIdx.last === "number" && Number.isFinite(vixIdx.last)) {
      return vixIdx.last;
    }
  }
  return null;
}

function hasUsableRegimePayload(res: api.MarketRegimeResponse): boolean {
  if (typeof res.regime !== "string" || !res.regime.trim()) return false;
  if (resolveRegimeVix(res) != null) return true;
  if (Array.isArray(res.indices) && res.indices.length > 0) {
    return res.indices.some(
      (idx) =>
        idx != null && typeof idx.last === "number" && Number.isFinite(idx.last),
    );
  }
  return Boolean(res.regime_label?.trim() || PLANNER_REGIME_FALLBACK_LABELS[res.regime]);
}

const PLANNER_GOLD_ACTIVE_PILL =
  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";
const PLANNER_INACTIVE_PILL =
  "border-slate-200 bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-foreground dark:border-slate-700 dark:bg-[#161e2e]";

function plannerRegimePillClasses(regime: api.MarketRegimeLabel): string {
  if (regime === "risk_off") {
    return "border-rose-500/35 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-[#2a1219] dark:text-rose-200";
  }
  if (regime === "cautious") {
    return "border-amber-500/35 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-[#241d0c] dark:text-amber-200";
  }
  if (regime === "risk_on") {
    return "border-emerald-500/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-[#0d241b] dark:text-emerald-300";
  }
  return "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]";
}

function getCachedCatalystEntry(
  ticker: string,
): CatalystCacheEntry | undefined {
  const entry = plannerCatalystCache.get(ticker);
  if (!entry) return undefined;
  if (Date.now() - entry.fetchedAt > CATALYST_CACHE_TTL_MS) {
    plannerCatalystCache.delete(ticker);
    return undefined;
  }
  return entry;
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
  item: MarketCatalystItem,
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

function formatCatalystDate(isoDate: string | null | undefined): string | null {
  if (!isoDate || typeof isoDate !== "string") return null;
  const trimmed = isoDate.trim();
  if (!trimmed) return null;
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isNaN(utcDate.getTime())) {
      return utcDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
    }
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function buildCatalystPillText(
  catalyst: MarketCatalystItem | null,
  currencyPrefix: string,
  isHk: boolean = false,
  now?: Date,
): string | null {
  if (!catalyst) return null;

  const isHkTicker =
    isHk ||
    currencyPrefix === "HK$" ||
    catalyst.ticker.trim().toUpperCase().endsWith(".HK");

  const hasUpcomingEarnings =
    Boolean(catalyst.earnings_date) &&
    (catalyst.days_to_earnings == null ||
      (Number.isFinite(catalyst.days_to_earnings) &&
        catalyst.days_to_earnings >= 0));
  if (hasUpcomingEarnings) {
    const dateLabel = formatCatalystDate(catalyst.earnings_date);
    if (dateLabel) {
      const daysLabel =
        catalyst.days_to_earnings != null &&
        Number.isFinite(catalyst.days_to_earnings)
          ? ` (${catalyst.days_to_earnings}d)`
          : "";
      const epsCurrencyPrefix = isHkTicker ? "" : currencyPrefix;
      const epsLabel =
        typeof catalyst.eps_estimate_avg === "number" &&
        Number.isFinite(catalyst.eps_estimate_avg)
          ? ` · Est. EPS ${catalyst.eps_estimate_avg < 0 ? "-" : ""}${epsCurrencyPrefix}${Math.abs(catalyst.eps_estimate_avg).toFixed(2)}`
          : "";
      return `Next Earnings: ${dateLabel}${daysLabel}${epsLabel}`;
    }
  }

  const hasNegativeDividendDays =
    typeof catalyst.days_to_dividend === "number" &&
    Number.isFinite(catalyst.days_to_dividend) &&
    catalyst.days_to_dividend < 0;
  if (!hasNegativeDividendDays) {
    const resolvedDiv = resolveUpcomingDividendDate(catalyst, now);
    if (resolvedDiv) {
      const divDateLabel = formatCatalystDate(resolvedDiv.date);
      if (divDateLabel) {
        const daysLabel =
          catalyst.days_to_dividend != null &&
          Number.isFinite(catalyst.days_to_dividend)
            ? ` (${catalyst.days_to_dividend}d)`
            : "";
        const prefix =
          resolvedDiv.label === "Ex-Div" ? "Ex-Dividend" : "Dividend";
        return `${prefix}: ${divDateLabel}${daysLabel}`;
      }
    }
  }

  return null;
}

function readLegacySizerPrefs(): PersistedSizerPrefs | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSizerPrefs> & {
      accountSize?: number;
    };
    const accountUsd = isPositiveFinite(parsed.accountUsd)
      ? parsed.accountUsd
      : isPositiveFinite(parsed.accountSize)
        ? parsed.accountSize
        : DEFAULT_USD_ACCOUNT;
    const accountHkd = isPositiveFinite(parsed.accountHkd)
      ? parsed.accountHkd
      : DEFAULT_HKD_ACCOUNT;
    const riskPct = isValidRiskPct(parsed.riskPct)
      ? parsed.riskPct
      : DEFAULT_RISK_PCT;
    return { accountUsd, accountHkd, riskPct };
  } catch {
    return null;
  }
}

function writePersistedPrefs(prefs: PersistedSizerPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore storage quota / privacy mode failures */
  }
}

function readIncludeFeesPref(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(PLANNER_INCLUDE_FEES_STORAGE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

function writeIncludeFeesPref(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PLANNER_INCLUDE_FEES_STORAGE_KEY,
      enabled ? "1" : "0",
    );
  } catch {
    /* ignore storage quota / privacy mode failures */
  }
}

function fmtPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtHkexOrderPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const decimals = Math.round(value * 1000) % 10 !== 0 ? 3 : 2;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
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

function fmtWholeCash(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

function formatPlannerFxEquiv(
  plan: ComputedTradePlan,
  fxRate: number | null,
  maskedMoneyText?: string | null,
): string | null {
  if (
    fxRate == null ||
    !isPositiveFinite(fxRate) ||
    plan.isEntryInvalid ||
    !isPositiveFinite(plan.positionCost)
  ) {
    return null;
  }
  if (plan.currencyPrefix === "$") {
    if (maskedMoneyText) {
      return `HKD Equiv ≈ ${maskedMoneyText} position · ${maskedMoneyText} max loss (@ ${fxRate.toFixed(2)} USD/HKD)`;
    }
    const posHkd = plan.positionCost * fxRate;
    const lossHkd = plan.actualMaxLoss * fxRate;
    return `HKD Equiv ≈ ${fmtWholeCash(posHkd, "HK$")} position · ${fmtWholeCash(lossHkd, "HK$")} max loss (@ ${fxRate.toFixed(2)} USD/HKD)`;
  }
  if (plan.currencyPrefix === "HK$") {
    if (maskedMoneyText) {
      return `USD Equiv ≈ ${maskedMoneyText} position · ${maskedMoneyText} max loss (@ ${fxRate.toFixed(2)} USD/HKD)`;
    }
    const posUsd = plan.positionCost / fxRate;
    const lossUsd = plan.actualMaxLoss / fxRate;
    return `USD Equiv ≈ ${fmtWholeCash(posUsd, "$")} position · ${fmtWholeCash(lossUsd, "$")} max loss (@ ${fxRate.toFixed(2)} USD/HKD)`;
  }
  return null;
}

function anchorDisplayLabel(anchor: TradeEntryAnchor): string {
  if (anchor === "sma20") return "20d SMA";
  if (anchor === "sma50") return "50d SMA";
  return "Spot";
}

function statusSurfaceClasses(status: GuardrailStatus): string {
  if (status === "pass") {
    return "border-emerald-500/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-[#0d241b] dark:text-emerald-300";
  }
  if (status === "caution") {
    return "border-amber-500/35 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-[#241d0c] dark:text-amber-200";
  }
  return "border-rose-500/35 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-[#2a1219] dark:text-rose-200";
}

function statusBadgeLabel(status: GuardrailStatus): string {
  if (status === "pass") return "Pass";
  if (status === "caution") return "Caution";
  return "Flag";
}

function flightCheckChipClasses(status: FlightCheckStatus): string {
  if (status === "pass") {
    return "border-emerald-500/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-[#0d241b] dark:text-emerald-300";
  }
  if (status === "caution") {
    return "border-amber-500/35 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-[#241d0c] dark:text-amber-200";
  }
  return "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]";
}

export function evaluatePreTradeFlightCheck(
  input: PreTradeFlightCheckInput,
): PreTradeFlightCheckResult {
  const checks: FlightCheckItem[] = [];

  // 1. Hard Stop
  if (input.hasValidStop) {
    const hasFiniteStopPct =
      typeof input.stopDistancePct === "number" &&
      Number.isFinite(input.stopDistancePct);
    checks.push({
      id: "stop",
      status: "pass",
      label: hasFiniteStopPct
        ? `Stop set (-${Math.abs(input.stopDistancePct as number).toFixed(1)}%)`
        : "Stop set",
    });
  } else {
    checks.push({
      id: "stop",
      status: "caution",
      label: "Set hard stop",
    });
  }

  // 2. R:R Edge
  const hasFiniteRr = typeof input.rr === "number" && Number.isFinite(input.rr);
  if (!hasFiniteRr) {
    checks.push({
      id: "rr",
      status: "neutral",
      label: "Target pending",
    });
  } else if ((input.rr as number) >= 1.5) {
    checks.push({
      id: "rr",
      status: "pass",
      label: `R:R ${(input.rr as number).toFixed(1)}:1`,
    });
  } else {
    checks.push({
      id: "rr",
      status: "caution",
      label: `Tight R:R ${(input.rr as number).toFixed(1)}:1`,
    });
  }

  // 3. Event Risk (included when upcoming daysToEarnings != null)
  if (
    typeof input.daysToEarnings === "number" &&
    Number.isFinite(input.daysToEarnings) &&
    input.daysToEarnings >= 0
  ) {
    if (input.daysToEarnings > 14) {
      checks.push({
        id: "earnings",
        status: "pass",
        label: "Earnings >14d",
      });
    } else {
      checks.push({
        id: "earnings",
        status: "caution",
        label: `Earnings in ${Math.round(input.daysToEarnings)}d`,
      });
    }
  }

  // 4. Macro Tape (included when regime != null)
  if (input.regime != null) {
    if (input.regime === "risk_on" || input.regime === "neutral") {
      checks.push({
        id: "regime",
        status: "pass",
        label: PLANNER_REGIME_FALLBACK_LABELS[input.regime],
      });
    } else {
      const regimeTitle = PLANNER_REGIME_FALLBACK_LABELS[input.regime];
      const hasFiniteVix =
        typeof input.vixLevel === "number" && Number.isFinite(input.vixLevel);
      checks.push({
        id: "regime",
        status: "caution",
        label: hasFiniteVix
          ? `${regimeTitle} · VIX ${(input.vixLevel as number).toFixed(1)}`
          : regimeTitle,
      });
    }
  }

  // 5. HKEX 1-lot floor guard
  if (input.isBelowOneLot) {
    checks.push({
      id: "lot",
      status: "caution",
      label: "Below 1 HKEX lot",
    });
  }

  const passedCount = checks.filter((c) => c.status === "pass").length;
  const cautionCount = checks.filter((c) => c.status === "caution").length;
  const totalCount = checks.length;
  const verdict: "clear" | "caution" = cautionCount === 0 ? "clear" : "caution";

  return {
    checks,
    passedCount,
    totalCount,
    cautionCount,
    verdict,
  };
}

export function computeTradePlan(input: {
  ticker: string;
  currencyPrefix: string;
  spot: number;
  sma20: number | null;
  sma50: number | null;
  support: number | null;
  resistance: number | null;
  rsi14: number | null;
  consensusSignal: TradeConsensusSignal;
  evidenceScorePct: number | null;
  bullTarget?: number | null;
  accountSize: number;
  riskPct: TradeRiskPct;
  entryAnchor: TradeEntryAnchor;
}): ComputedTradePlan {
  const boardLotSize = getHkexBoardLotSize(input.ticker);
  const isHk =
    input.currencyPrefix === "HK$" || boardLotSize != null;
  const prefix = isHk ? "HK$" : input.currencyPrefix || "$";

  const hasSma20 = isPositiveFinite(input.sma20);
  const hasSma50 = isPositiveFinite(input.sma50);
  const hasSupport = isPositiveFinite(input.support);

  const effectiveAnchor: TradeEntryAnchor =
    input.entryAnchor === "sma20" && hasSma20
      ? "sma20"
      : input.entryAnchor === "sma50" && hasSma50
        ? "sma50"
        : "spot";

  const entryPrice = round2(
    effectiveAnchor === "sma20"
      ? (input.sma20 as number)
      : effectiveAnchor === "sma50"
        ? (input.sma50 as number)
        : input.spot,
  );

  let stopPrice: number;
  let stopBasisLabel: string;
  if (hasSma50 && hasSupport) {
    stopPrice = round2(Math.min(input.sma50 as number, input.support as number));
    stopBasisLabel =
      (input.sma50 as number) <= (input.support as number)
        ? "50d SMA floor"
        : "Technical support";
  } else if (hasSupport) {
    stopPrice = round2(input.support as number);
    stopBasisLabel = "Technical support";
  } else if (hasSma50) {
    stopPrice = round2(input.sma50 as number);
    stopBasisLabel = "50d SMA floor";
  } else {
    stopPrice = round2(input.spot * 0.94);
    stopBasisLabel = "6% structural buffer";
  }

  const safeAccountSize =
    Number.isFinite(input.accountSize) && input.accountSize > 0
      ? input.accountSize
      : 0;
  const maxRiskDollars = round2(safeAccountSize * (input.riskPct / 100));
  const riskPerShare = round2(entryPrice - stopPrice);
  const isEntryInvalid = !(riskPerShare > 0);

  const rawShares =
    !isEntryInvalid && safeAccountSize > 0
      ? Math.floor(maxRiskDollars / riskPerShare)
      : 0;
  const maxAffordableShares =
    safeAccountSize > 0 && entryPrice > 0
      ? Math.floor(safeAccountSize / entryPrice)
      : 0;

  let shares: number;
  let boardLots: number | null;
  let isCapitalCapped: boolean;
  let lotCost: number | null;
  let oneLotRisk: number | null;
  let isBelowOneLot: boolean;

  if (boardLotSize != null) {
    const riskLots = Math.floor(rawShares / boardLotSize);
    const maxAffordableLots = Math.floor(maxAffordableShares / boardLotSize);
    boardLots = Math.max(0, Math.min(riskLots, maxAffordableLots));
    shares = boardLots * boardLotSize;
    isCapitalCapped =
      !isEntryInvalid && riskLots > maxAffordableLots && maxAffordableLots > 0;
    lotCost = round2(entryPrice * boardLotSize);
    oneLotRisk = !isEntryInvalid ? round2(riskPerShare * boardLotSize) : 0;
    isBelowOneLot = shares === 0 && !isEntryInvalid;
  } else {
    boardLots = null;
    shares = Math.max(0, Math.min(rawShares, maxAffordableShares));
    isCapitalCapped =
      !isEntryInvalid && rawShares > maxAffordableShares && maxAffordableShares > 0;
    lotCost = null;
    oneLotRisk = null;
    isBelowOneLot = false;
  }

  const positionCost = round2(shares * entryPrice);
  const allocationPct =
    safeAccountSize > 0 ? (positionCost / safeAccountSize) * 100 : 0;
  const actualMaxLoss = !isEntryInvalid ? round2(shares * riskPerShare) : 0;
  const actualRiskPct =
    safeAccountSize > 0 ? (actualMaxLoss / safeAccountSize) * 100 : 0;
  const stopPct =
    entryPrice > 0 && !isEntryInvalid
      ? ((entryPrice - stopPrice) / entryPrice) * 100
      : 0;

  const hasValidResistance =
    isPositiveFinite(input.resistance) && input.resistance > entryPrice;
  const baseTarget = hasValidResistance
    ? round2(input.resistance as number)
    : round2(entryPrice * 1.06);
  const bullExtTarget =
    isPositiveFinite(input.bullTarget) && input.bullTarget > baseTarget
      ? round2(input.bullTarget)
      : round2(baseTarget * 1.075);

  const basePct =
    entryPrice > 0 ? ((baseTarget - entryPrice) / entryPrice) * 100 : 0;
  const bullPct =
    entryPrice > 0 ? ((bullExtTarget - entryPrice) / entryPrice) * 100 : 0;

  const rewardBase = !isEntryInvalid
    ? round2(shares * (baseTarget - entryPrice))
    : 0;
  const rrBase =
    !isEntryInvalid && riskPerShare > 0
      ? (baseTarget - entryPrice) / riskPerShare
      : 0;
  const rewardBull = !isEntryInvalid
    ? round2(shares * (bullExtTarget - entryPrice))
    : 0;
  const rrBull =
    !isEntryInvalid && riskPerShare > 0
      ? (bullExtTarget - entryPrice) / riskPerShare
      : 0;

  // 4-Point Anti-FOMO Pre-Trade Guardrails
  const hasEvidence =
    typeof input.evidenceScorePct === "number" &&
    Number.isFinite(input.evidenceScorePct);
  const evidenceRounded = hasEvidence
    ? Math.max(0, Math.min(100, Math.round(input.evidenceScorePct as number)))
    : null;
  const evidenceStatus: GuardrailStatus =
    evidenceRounded != null && evidenceRounded >= 75 ? "pass" : "caution";

  const rrStatus: GuardrailStatus =
    isEntryInvalid || rrBase < 1.2
      ? "flag"
      : rrBase >= 1.8
        ? "pass"
        : "caution";

  const hasRsi = typeof input.rsi14 === "number" && Number.isFinite(input.rsi14);
  const rsiOverbought = hasRsi && (input.rsi14 as number) >= 70;
  const rsiStatus: GuardrailStatus = rsiOverbought ? "caution" : "pass";

  const directionStatus: GuardrailStatus =
    input.consensusSignal === "BULLISH"
      ? "pass"
      : input.consensusSignal === "BEARISH"
        ? "flag"
        : "caution";

  const guardrails: TradeGuardrailCheck[] = [
    {
      id: "evidence",
      label: "Evidence Backing",
      status: evidenceStatus,
      detail: evidenceRounded != null ? `${evidenceRounded}%` : "Unscored",
    },
    {
      id: "rr",
      label: "Reward-to-Risk",
      status: rrStatus,
      detail: isEntryInvalid ? "0.0:1" : `${rrBase.toFixed(1)}:1`,
    },
    {
      id: "rsi",
      label: "RSI Stretch Guard",
      status: rsiStatus,
      detail: rsiOverbought
        ? `RSI ${(input.rsi14 as number).toFixed(1)} · Overbought FOMO risk`
        : hasRsi
          ? `RSI ${(input.rsi14 as number).toFixed(1)} · Calm`
          : "No stretch flag",
    },
    {
      id: "direction",
      label: "Desk Direction",
      status: directionStatus,
      detail:
        input.consensusSignal === "BULLISH"
          ? "Bullish consensus"
          : input.consensusSignal === "BEARISH"
            ? "Avoid Long · Wait / Defensive"
            : "Split / Defensive",
    },
  ];

  const passedGuardrails = guardrails.filter((g) => g.status === "pass").length;

  let verdictLabel: string;
  let verdictStatus: GuardrailStatus;
  if (
    isEntryInvalid ||
    passedGuardrails <= 2 ||
    input.consensusSignal === "BEARISH"
  ) {
    verdictLabel = "Hold Off — Low Edge";
    verdictStatus = "flag";
  } else if (passedGuardrails === 4) {
    verdictLabel = "4/4 Ready to Stage";
    verdictStatus = "pass";
  } else {
    verdictLabel = "3/4 Review Caution";
    verdictStatus = "caution";
  }

  return {
    isHk,
    currencyPrefix: prefix,
    boardLotSize,
    boardLots,
    lotCost,
    oneLotRisk,
    isBelowOneLot,
    accountSize: safeAccountSize,
    riskPct: input.riskPct,
    entryAnchor: effectiveAnchor,
    anchorLabel: anchorDisplayLabel(effectiveAnchor),
    entryPrice,
    stopPrice,
    stopBasisLabel,
    isEntryInvalid,
    isCapitalCapped,
    maxRiskDollars,
    riskPerShare,
    shares,
    positionCost,
    allocationPct,
    actualMaxLoss,
    actualRiskPct,
    stopPct,
    baseTarget,
    baseTargetIsFallback: !hasValidResistance,
    basePct,
    bullExtTarget,
    bullPct,
    rewardBase,
    rrBase,
    rewardBull,
    rrBull,
    guardrails,
    passedGuardrails,
    verdictLabel,
    verdictStatus,
  };
}

export function buildBrokerOrderPlanText(
  ticker: string,
  consensusSignal: TradeConsensusSignal,
  plan: ComputedTradePlan,
): string {
  const symbol = ticker.trim().toUpperCase() || "TICKER";
  const p = plan.currencyPrefix;
  const riskBudgetStr = `${formatRiskPctText(plan.riskPct)}% (${fmtCash(plan.maxRiskDollars, p)})`;
  const guardrailSummary = plan.guardrails
    .map((g) => `${g.label}: ${g.detail} [${g.status.toUpperCase()}]`)
    .join(" | ");

  const lines: string[] = [
    `MARKETPULSE SLEEP-WELL TRADE PLAN — ${symbol}`,
    `Posture: ${consensusSignal} | Verdict: ${plan.verdictLabel} | Account: ${fmtCash(plan.accountSize, p)} | Max Risk: ${riskBudgetStr}`,
  ];

  if (plan.boardLotSize != null && plan.boardLots != null) {
    lines.push(
      `HKEX Board Lot: ${plan.boardLotSize} sh/lot (${formatLotsLabel(plan.boardLots)})`,
    );
  }

  lines.push("------------------------------------------------------------");

  if (plan.isEntryInvalid) {
    lines.push(
      `WARNING: Entry (${fmtPrice(plan.entryPrice, p)}) is at or below stop (${fmtPrice(plan.stopPrice, p)}) — pick a higher anchor or wait for structure.`,
    );
  } else {
    const entrySizeText =
      plan.boardLotSize != null && plan.boardLots != null
        ? `${plan.shares.toLocaleString("en-US")} sh (${formatLotsLabel(plan.boardLots)})`
        : `${plan.shares.toLocaleString("en-US")} shares`;
    lines.push(
      `1. LIMIT ENTRY      ${fmtPrice(plan.entryPrice, p)} | ${entrySizeText} (${plan.allocationPct.toFixed(1)}%, ${fmtCash(plan.positionCost, p)}) | Anchor: ${plan.anchorLabel}`,
      `2. HARD STOP-LOSS   ${fmtPrice(plan.stopPrice, p)} (-${plan.stopPct.toFixed(1)}%) | 100% exit | Max Loss: -${fmtCash(plan.actualMaxLoss, p)} (-${plan.actualRiskPct.toFixed(1)}%)`,
      `3. TARGET 1 (BASE)  ${fmtPrice(plan.baseTarget, p)} (+${plan.basePct.toFixed(1)}%) | Trim 50% / Move stop to BE | +${fmtCash(plan.rewardBase, p)} (${plan.rrBase.toFixed(1)}:1 R)`,
      `4. TARGET 2 (BULL)  ${fmtPrice(plan.bullExtTarget, p)} (+${plan.bullPct.toFixed(1)}%) | Exit remaining 50% | +${fmtCash(plan.rewardBull, p)} (${plan.rrBull.toFixed(1)}:1 R)`,
    );
    if (plan.isBelowOneLot && plan.boardLotSize != null && plan.oneLotRisk != null) {
      lines.push(
        `NOTE: 1-lot minimum (${plan.boardLotSize} sh) risks ${fmtCash(plan.oneLotRisk, p)} — exceeds ${plan.riskPct}% budget on this account; increase capital or wait for a tighter entry.`,
      );
    }
  }

  lines.push(
    "------------------------------------------------------------",
    `Guardrails: ${guardrailSummary}`,
    "Disclaimer: Math-only sizing helper — not financial advice.",
  );

  return lines.join("\n");
}

const PROFIT_LADDER_MULTIPLES: readonly (1 | 2 | 3)[] = [1, 2, 3];

const PROFIT_LADDER_ROLES: Readonly<Record<1 | 2 | 3, string>> = {
  1: "Move stop to BE",
  2: "Core trim",
  3: "Runner",
};

export function computeProfitLadder(
  input: ProfitLadderInput,
): ProfitLadderRung[] {
  const { entry, stop, shares, direction } = input;
  if (
    !isPositiveFinite(entry) ||
    !isPositiveFinite(stop) ||
    !isPositiveFinite(shares)
  ) {
    return [];
  }

  if (direction === "LONG" && !(stop < entry)) return [];
  if (direction === "SHORT" && !(stop > entry)) return [];

  const riskPerShare = Math.abs(entry - stop);
  if (!Number.isFinite(riskPerShare) || !(riskPerShare > 0)) {
    return [];
  }

  const rungs: ProfitLadderRung[] = [];
  for (const multiple of PROFIT_LADDER_MULTIPLES) {
    const rawTarget =
      direction === "SHORT"
        ? entry - multiple * riskPerShare
        : entry + multiple * riskPerShare;
    const targetPrice = round2(rawTarget);
    if (!(rawTarget > 0) || !(targetPrice > 0)) continue;

    const profitAmount = round2(multiple * riskPerShare * shares);
    const returnPct = (Math.abs(targetPrice - entry) / entry) * 100;

    rungs.push({
      multiple,
      label: `${multiple}R`,
      role: PROFIT_LADDER_ROLES[multiple],
      targetPrice,
      profitAmount,
      returnPct,
    });
  }

  return rungs;
}

export function computeLadderRungNetProfit(
  params: LadderRungNetProfitInput,
): LadderRungNetProfitResult {
  const {
    entryPrice,
    targetPrice,
    shares,
    brokerProfile,
    isHk,
    direction = "LONG",
  } = params;

  if (
    !isPositiveFinite(entryPrice) ||
    !isPositiveFinite(targetPrice) ||
    !isPositiveFinite(shares)
  ) {
    return { grossProfit: 0, roundTripFees: 0, netProfit: 0 };
  }

  const market: "HKEX" | "US" = isHk ? "HKEX" : "US";
  const entryFee = computeTradeFeeEstimate({
    market,
    notional: entryPrice * shares,
    shares,
    broker: brokerProfile,
    sideCount: 1,
  });
  const exitFee = computeTradeFeeEstimate({
    market,
    notional: targetPrice * shares,
    shares,
    broker: brokerProfile,
    sideCount: 1,
  });

  const grossProfit = round2(
    (direction === "SHORT"
      ? entryPrice - targetPrice
      : targetPrice - entryPrice) * shares,
  );
  const roundTripFees = round2(entryFee.oneWayCost + exitFee.oneWayCost);
  const netProfit = round2(grossProfit - roundTripFees);

  return {
    grossProfit,
    roundTripFees,
    netProfit,
  };
}

function formatSignedWholeCash(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `+${prefix}0`;
  const rounded = Math.round(value);
  if (rounded === 0) {
    return value < 0 ? `-${prefix}0` : `+${prefix}0`;
  }
  return `${rounded < 0 ? "-" : "+"}${prefix}${Math.abs(rounded).toLocaleString("en-US")}`;
}

export function buildBrokerBracketTicket(
  params: BrokerBracketTicketInput,
): string {
  const {
    ticker,
    direction,
    currencyPrefix,
    isHk,
    shares,
    boardLots,
    entryPrice,
    anchorLabel,
    stopPrice,
    stopPct,
    maxRiskDollars,
    ladderRungs,
    includeEstFees = false,
    brokerProfile,
    rungNetProfits,
  } = params;

  const symbol = ticker.trim().toUpperCase() || "TICKER";
  const prefix = isHk ? "HK$" : currencyPrefix || "$";
  const verb = direction === "SHORT" ? "SHORT" : "BUY";
  const safeShares = isPositiveFinite(shares) ? Math.round(shares) : 0;
  const formatTicketPrice = (val: number) =>
    isHk ? fmtHkexOrderPrice(val, prefix) : fmtPrice(val, prefix);

  const safeEntryRaw = isPositiveFinite(entryPrice) ? entryPrice : 0;
  const safeStopRaw = isPositiveFinite(stopPrice) ? stopPrice : 0;

  const snappedEntry =
    isHk && safeEntryRaw > 0
      ? isValidHkexTick(safeEntryRaw)
        ? safeEntryRaw
        : roundToHkexTick(safeEntryRaw, "nearest")
      : round2(safeEntryRaw);

  const snappedStop =
    isHk && safeStopRaw > 0
      ? isValidHkexTick(safeStopRaw)
        ? safeStopRaw
        : roundToHkexTick(safeStopRaw, direction === "SHORT" ? "up" : "down")
      : round2(safeStopRaw);

  const entryWasSnapped = Math.abs(snappedEntry - safeEntryRaw) > 1e-6;
  const stopWasSnapped = Math.abs(snappedStop - safeStopRaw) > 1e-6;
  const pricesSnapped = entryWasSnapped || stopWasSnapped;

  const qtyText =
    boardLots != null && Number.isFinite(boardLots) && boardLots > 0
      ? `${safeShares.toLocaleString("en-US")} sh (${formatLotsLabel(Math.round(boardLots))})`
      : `${safeShares.toLocaleString("en-US")} sh`;

  const entryContext =
    isHk && snappedEntry > 0
      ? `${anchorLabel} · HKEX tick ${formatHkexTickSize(getHkexTickSize(snappedEntry))}`
      : anchorLabel;

  const line1 = `${verb} ${symbol} · ${qtyText} @ ${formatTicketPrice(snappedEntry)} (${entryContext})`;

  const resolvedStopPct =
    !pricesSnapped && typeof stopPct === "number" && Number.isFinite(stopPct)
      ? Math.abs(stopPct)
      : snappedEntry > 0
        ? (Math.abs(snappedEntry - snappedStop) / snappedEntry) * 100
        : 0;

  const resolvedMaxRisk =
    !pricesSnapped &&
    typeof maxRiskDollars === "number" &&
    Number.isFinite(maxRiskDollars)
      ? Math.abs(maxRiskDollars)
      : round2(Math.abs(snappedEntry - snappedStop) * safeShares);

  const stopSign = direction === "SHORT" ? "+" : "-";
  const line2 = `STOP LOSS: ${formatTicketPrice(snappedStop)} (${stopSign}${resolvedStopPct.toFixed(1)}% · Max Risk -${prefix}${Math.round(resolvedMaxRisk).toLocaleString("en-US")})`;

  const formattedRungs = ladderRungs.map((rung) => {
    const snappedTarget =
      isHk && isPositiveFinite(rung.targetPrice)
        ? isValidHkexTick(rung.targetPrice)
          ? rung.targetPrice
          : roundToHkexTick(rung.targetPrice, "nearest")
        : round2(rung.targetPrice);
    const targetWasSnapped = Math.abs(snappedTarget - rung.targetPrice) > 1e-6;
    const grossProfit =
      entryWasSnapped || targetWasSnapped
        ? round2(
            (direction === "SHORT"
              ? snappedEntry - snappedTarget
              : snappedTarget - snappedEntry) * safeShares,
          )
        : rung.profitAmount;
    return {
      rung,
      snappedTarget,
      text: `${rung.label} ${formatTicketPrice(snappedTarget)} (${formatSignedWholeCash(grossProfit, prefix)})`,
    };
  });

  const resolvedNetProfits: readonly LadderRungNetProfitResult[] | null =
    includeEstFees && formattedRungs.length > 0
      ? rungNetProfits && rungNetProfits.length === formattedRungs.length
        ? rungNetProfits
        : brokerProfile
          ? formattedRungs.map(({ snappedTarget }) =>
              computeLadderRungNetProfit({
                entryPrice: snappedEntry,
                targetPrice: snappedTarget,
                shares: safeShares,
                brokerProfile,
                isHk,
                direction,
              }),
            )
          : null
      : null;

  const netSuffix =
    resolvedNetProfits && resolvedNetProfits.length > 0
      ? ` [Net after fees: ${formattedRungs
          .map(
            ({ rung }, idx) =>
              `${rung.label} ${formatSignedWholeCash(resolvedNetProfits[idx].netProfit, prefix)}`,
          )
          .join(" · ")}]`
      : "";

  const line3 =
    formattedRungs.length > 0
      ? `TAKE PROFIT: ${formattedRungs.map((item) => item.text).join(" · ")}${netSuffix}`
      : "TAKE PROFIT: —";

  return [line1, line2, line3].join("\n");
}

export function computeSingleTradeGapStress(
  input: SingleTradeGapStressInput,
): SingleTradeGapStressResult | null {
  const { entryPrice, stopPrice, shares, direction, accountSize } = input;
  if (
    !isPositiveFinite(entryPrice) ||
    !isPositiveFinite(stopPrice) ||
    !isPositiveFinite(shares) ||
    !isPositiveFinite(accountSize) ||
    entryPrice === stopPrice
  ) {
    return null;
  }

  if (direction === "LONG" && !(stopPrice < entryPrice)) return null;
  if (direction === "SHORT" && !(stopPrice > entryPrice)) return null;

  const rawGap3Price =
    direction === "SHORT" ? stopPrice * 1.03 : stopPrice * 0.97;
  const rawGap5Price =
    direction === "SHORT" ? stopPrice * 1.05 : stopPrice * 0.95;

  const rawPlannedLoss = Math.abs(entryPrice - stopPrice) * shares;
  const rawLoss3 =
    direction === "SHORT"
      ? Math.max(0, (rawGap3Price - entryPrice) * shares)
      : Math.max(0, (entryPrice - rawGap3Price) * shares);
  const rawLoss5 =
    direction === "SHORT"
      ? Math.max(0, (rawGap5Price - entryPrice) * shares)
      : Math.max(0, (entryPrice - rawGap5Price) * shares);

  const gap3Price = round2(rawGap3Price);
  const gap5Price = round2(rawGap5Price);
  const plannedLoss = round2(rawPlannedLoss);
  const loss3 = round2(rawLoss3);
  const loss5 = round2(rawLoss5);
  const pct3 = (loss3 / accountSize) * 100;
  const pct5 = (loss5 / accountSize) * 100;
  const slippage3 = round2(Math.max(0, loss3 - plannedLoss));
  const slippage5 = round2(Math.max(0, loss5 - plannedLoss));
  const elevated = pct5 > 2.5;

  return {
    gap3Price,
    loss3,
    pct3,
    slippage3,
    gap5Price,
    loss5,
    pct5,
    slippage5,
    plannedLoss,
    elevated,
  };
}

export interface TradePlanNoteSummaryInput {
  ticker: string;
  direction: "LONG" | "SHORT";
  currencyPrefix: string;
  anchorLabel: string;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  rrBase: number;
  shares: number;
  boardLots?: number | null;
  isEntryInvalid?: boolean;
}

export function buildTradePlanNoteSummary(
  params: TradePlanNoteSummaryInput,
): string {
  const symbol = params.ticker.trim().toUpperCase() || "TICKER";
  const direction: "LONG" | "SHORT" =
    params.direction === "SHORT" ? "SHORT" : "LONG";
  const isHk = params.currencyPrefix === "HK$" || symbol.endsWith(".HK");
  const prefix = params.currencyPrefix.trim() || (isHk ? "HK$" : "$");
  const anchor =
    params.anchorLabel.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim() ||
    "Spot";
  const safeShares =
    Number.isFinite(params.shares) && params.shares > 0
      ? Math.round(params.shares)
      : 0;
  const sizeText =
    params.boardLots != null &&
    Number.isFinite(params.boardLots) &&
    params.boardLots >= 0
      ? `${safeShares.toLocaleString("en-US")} sh (${formatLotsLabel(Math.round(params.boardLots))})`
      : `${safeShares.toLocaleString("en-US")} sh`;
  const entryStr = fmtPrice(params.entryPrice, prefix);
  const stopStr = fmtPrice(params.stopPrice, prefix);
  const targetStr = fmtPrice(params.targetPrice, prefix);
  const rrSegment =
    Number.isFinite(params.rrBase) && params.rrBase >= 0
      ? ` (${params.rrBase.toFixed(1)}:1 R)`
      : "";

  const raw = params.isEntryInvalid
    ? `[Trade Plan · ${direction}] ${symbol} · Entry ${entryStr} (${anchor}) ≤ Stop ${stopStr} · Wait for structure`
    : `[Trade Plan · ${direction}] ${symbol} · ${sizeText} @ ${entryStr} (${anchor}) · Stop ${stopStr} · Base ${targetStr}${rrSegment}`;

  const normalized = raw.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  if (normalized.length <= TICKER_NOTE_MAX_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, TICKER_NOTE_MAX_LENGTH - 1).trimEnd()}…`;
}

export interface SingleTradeTicketInput {
  ticker: string;
  consensusSignal: TradeConsensusSignal;
  direction?: "LONG" | "SHORT";
  plan: ComputedTradePlan;
  flightCheck: PreTradeFlightCheckResult;
  fxRate?: number | null;
  profitLadder?: readonly ProfitLadderRung[];
  gapStress?: SingleTradeGapStressResult | null;
  feeSummary?: {
    brokerLabel: string;
    estimate: TradeFeeEstimate;
    adjusted: FeeAdjustedPlanMetrics;
  } | null;
  /** When true, masks personal dollar sizing, account balance, risk $, reward $, gap stress $, and fee $ with `[Hidden]`. */
  hideMoney?: boolean;
}

function formatStanceTitle(signal: TradeConsensusSignal): string {
  if (signal === "BULLISH") return "Bullish";
  if (signal === "BEARISH") return "Bearish";
  if (signal === "MIXED") return "Mixed";
  return "Neutral";
}

export function buildSingleTradeTicketMarkdown(
  input: SingleTradeTicketInput,
): string {
  const { plan, flightCheck } = input;
  const maskMoney = Boolean(input.hideMoney);
  const symbol = input.ticker.trim().toUpperCase() || "TICKER";
  const side: "LONG" | "SHORT" =
    input.direction ?? (input.consensusSignal === "BEARISH" ? "SHORT" : "LONG");
  const stance = formatStanceTitle(input.consensusSignal);
  const p = plan.currencyPrefix;

  const entryText = `${fmtPrice(plan.entryPrice, p)} (${plan.anchorLabel})`;
  const stopText = plan.isEntryInvalid
    ? `${fmtPrice(plan.stopPrice, p)} (Entry ≤ Stop · ${plan.stopBasisLabel})`
    : `${fmtPrice(plan.stopPrice, p)} (-${plan.stopPct.toFixed(1)}% · ${plan.stopBasisLabel})`;
  const target1Text = plan.isEntryInvalid
    ? `${fmtPrice(plan.baseTarget, p)} (+${plan.basePct.toFixed(1)}%)`
    : `${fmtPrice(plan.baseTarget, p)} (+${plan.basePct.toFixed(1)}% · ${plan.rrBase.toFixed(1)}:1 R:R)`;
  const sizeText =
    plan.boardLotSize != null && plan.boardLots != null
      ? `${plan.shares.toLocaleString("en-US")} shares (${formatLotsLabel(plan.boardLots)} · ${plan.boardLotSize.toLocaleString("en-US")} sh/lot)`
      : `${plan.shares.toLocaleString("en-US")} shares`;
  const notionalText = maskMoney
    ? `${PLANNER_HIDDEN_TICKET_MONEY} (${plan.allocationPct.toFixed(1)}% of ${PLANNER_HIDDEN_TICKET_MONEY})`
    : `${fmtCash(plan.positionCost, p)} (${plan.allocationPct.toFixed(1)}% of ${fmtCash(plan.accountSize, p)})`;
  const riskText = maskMoney
    ? `${PLANNER_HIDDEN_TICKET_MONEY} (${plan.actualRiskPct.toFixed(1)}% of account · ${formatRiskPctText(plan.riskPct)}% cap)`
    : `-${fmtCash(plan.actualMaxLoss, p)} (${plan.actualRiskPct.toFixed(1)}% of account · ${formatRiskPctText(plan.riskPct)}% cap)`;

  const flightBase =
    flightCheck.verdict === "clear"
      ? `${flightCheck.passedCount}/${flightCheck.totalCount} Clear`
      : `${flightCheck.passedCount}/${flightCheck.totalCount} · ${flightCheck.cautionCount} Caution`;
  const cautionLabels = flightCheck.checks
    .filter((check) => check.status === "caution")
    .map((check) => check.label);
  const flightSummary =
    cautionLabels.length > 0
      ? `${flightBase} (${cautionLabels.join(", ")})`
      : flightBase;

  const lines: string[] = [
    `# MarketPulse Trade Ticket — ${symbol} (${side} · ${stance})`,
    "",
    "| Field | Value |",
    "| --- | --- |",
    `| Entry Price | ${entryText} |`,
    `| Hard Stop | ${stopText} |`,
    `| Target 1 | ${target1Text} |`,
  ];

  if (input.profitLadder && input.profitLadder.length > 0) {
    const ladderSummary = input.profitLadder
      .map((rung) =>
        maskMoney
          ? `${rung.label}: ${p}${rung.targetPrice.toFixed(2)} (${PLANNER_HIDDEN_TICKET_MONEY})`
          : `${rung.label}: ${p}${rung.targetPrice.toFixed(2)} (+${p}${Math.round(rung.profitAmount).toLocaleString("en-US")})`,
      )
      .join(" · ");
    lines.push(`| Scale-Out Ladder | ${ladderSummary} |`);
  }

  const resolvedGapStress =
    input.gapStress !== undefined
      ? input.gapStress
      : !plan.isEntryInvalid && plan.shares > 0
        ? computeSingleTradeGapStress({
            entryPrice: plan.entryPrice,
            stopPrice:
              side === "SHORT"
                ? round2(plan.entryPrice + plan.riskPerShare)
                : plan.stopPrice,
            shares: plan.shares,
            direction: side,
            accountSize: plan.accountSize,
          })
        : null;

  lines.push(
    `| Position Size | ${sizeText} |`,
    `| Position Notional | ${notionalText} |`,
    `| Max Risk | ${riskText} |`,
  );

  if (resolvedGapStress != null) {
    lines.push(
      maskMoney
        ? `| Overnight Gap Stress | -3% Gap: ${PLANNER_HIDDEN_TICKET_MONEY} (-${resolvedGapStress.pct3.toFixed(1)}%) · -5% Gap: ${PLANNER_HIDDEN_TICKET_MONEY} (-${resolvedGapStress.pct5.toFixed(1)}%) |`
        : `| Overnight Gap Stress | -3% Gap: -${fmtCash(resolvedGapStress.loss3, p)} (-${resolvedGapStress.pct3.toFixed(1)}%) · -5% Gap: -${fmtCash(resolvedGapStress.loss5, p)} (-${resolvedGapStress.pct5.toFixed(1)}%) |`,
    );
  }

  lines.push(`| Pre-Trade Flight Check | ${flightSummary} |`);

  const fxRate = input.fxRate ?? null;
  const fxEquivText = formatPlannerFxEquiv(
    plan,
    fxRate,
    maskMoney ? PLANNER_HIDDEN_TICKET_MONEY : null,
  );
  if (fxEquivText) {
    lines.push(`| FX Reference | ${fxEquivText} |`);
  } else if (fxRate != null && isPositiveFinite(fxRate)) {
    lines.push(`| FX Reference | 1 USD = ${fxRate.toFixed(2)} HKD (USD/HKD) |`);
  }

  let emittedBulletSection = false;

  if (
    isPositiveFinite(plan.shares) &&
    isPositiveFinite(plan.entryPrice) &&
    isPositiveFinite(plan.stopPrice)
  ) {
    const bracketStopPrice =
      side === "SHORT" &&
      plan.stopPrice < plan.entryPrice &&
      isPositiveFinite(plan.riskPerShare)
        ? round2(plan.entryPrice + plan.riskPerShare)
        : plan.stopPrice;

    if (isPositiveFinite(bracketStopPrice)) {
      const orderVerb = side === "SHORT" ? "LIMIT SELL" : "LIMIT BUY";
      const bracketQty =
        plan.boardLotSize != null && plan.boardLots != null
          ? `${plan.shares.toLocaleString("en-US")} sh (${formatLotsLabel(plan.boardLots)})`
          : `${plan.shares.toLocaleString("en-US")} sh`;
      const scaleOutLabels =
        input.profitLadder && input.profitLadder.length > 0
          ? input.profitLadder.map((rung) => rung.label).join("/")
          : "1R/2R/3R";
      const bracketEntryOut =
        plan.isHk && !isValidHkexTick(plan.entryPrice)
          ? roundToHkexTick(plan.entryPrice, "nearest")
          : plan.entryPrice;
      const bracketStopOut =
        plan.isHk && !isValidHkexTick(bracketStopPrice)
          ? roundToHkexTick(
              bracketStopPrice,
              side === "SHORT" ? "up" : "down",
            )
          : bracketStopPrice;
      const entryFmt = plan.isHk
        ? fmtHkexOrderPrice(bracketEntryOut, p)
        : fmtPrice(bracketEntryOut, p);
      const stopFmt = plan.isHk
        ? fmtHkexOrderPrice(bracketStopOut, p)
        : fmtPrice(bracketStopOut, p);
      lines.push(
        "",
        `- **Broker Bracket (GTC):** ${orderVerb} ${bracketQty} @ ${entryFmt} · STOP ${stopFmt} · Scale-Out ${scaleOutLabels}`,
      );
      emittedBulletSection = true;
    }
  }

  if (plan.isHk && isPositiveFinite(plan.entryPrice)) {
    const tick = getHkexTickSize(plan.entryPrice);
    const effectiveStopPrice =
      side === "SHORT" &&
      plan.stopPrice < plan.entryPrice &&
      isPositiveFinite(plan.riskPerShare)
        ? round2(plan.entryPrice + plan.riskPerShare)
        : plan.stopPrice;
    const effectiveTargetPrice =
      side === "SHORT" && isPositiveFinite(plan.baseTarget)
        ? round2(
            Math.max(
              0.01,
              plan.entryPrice - (plan.baseTarget - plan.entryPrice),
            ),
          )
        : plan.baseTarget;

    const snappedEntryVal = isValidHkexTick(plan.entryPrice)
      ? plan.entryPrice
      : roundToHkexTick(plan.entryPrice, "nearest");
    const snappedStopVal = isPositiveFinite(effectiveStopPrice)
      ? isValidHkexTick(effectiveStopPrice)
        ? effectiveStopPrice
        : roundToHkexTick(
            effectiveStopPrice,
            side === "SHORT" ? "up" : "down",
          )
      : null;
    const snappedTargetVal = isPositiveFinite(effectiveTargetPrice)
      ? isValidHkexTick(effectiveTargetPrice)
        ? effectiveTargetPrice
        : roundToHkexTick(effectiveTargetPrice, "nearest")
      : null;

    if (snappedStopVal != null) {
      const snappedEntry = fmtHkexOrderPrice(snappedEntryVal, p);
      const snappedStop = fmtHkexOrderPrice(snappedStopVal, p);
      const snappedTarget =
        snappedTargetVal != null
          ? fmtHkexOrderPrice(snappedTargetVal, p)
          : null;
      if (!emittedBulletSection) {
        lines.push("");
        emittedBulletSection = true;
      }
      lines.push(
        `- HKEX Tick Precision: ${formatHkexTickSize(tick)} (Entry ${snappedEntry} · Stop ${snappedStop}${snappedTarget ? ` · Target ${snappedTarget}` : ""})`,
      );
    }
  }

  if (input.feeSummary) {
    const { brokerLabel, estimate, adjusted } = input.feeSummary;
    const netRrSegment =
      adjusted.netRr != null ? ` | Net R:R: ${adjusted.netRr.toFixed(2)}:1` : "";
    if (!emittedBulletSection) {
      lines.push("");
      emittedBulletSection = true;
    }
    lines.push(
      maskMoney
        ? `- Est. Fees (${brokerLabel}): ${PLANNER_HIDDEN_TICKET_MONEY} (${estimate.roundTripPct.toFixed(2)}% round-trip) | True Break-Even: ${fmtPrice(adjusted.trueBreakEvenPrice, p)} | Net Max Loss: ${PLANNER_HIDDEN_TICKET_MONEY}${netRrSegment}`
        : `- Est. Fees (${brokerLabel}): ${fmtPrice(estimate.roundTripCost, p)} (${estimate.roundTripPct.toFixed(2)}% round-trip) | True Break-Even: ${fmtPrice(adjusted.trueBreakEvenPrice, p)} | Net Max Loss: -${fmtPrice(adjusted.netMaxLoss, p)}${netRrSegment}`,
    );
  }

  lines.push(
    "",
    "> Generated by MarketPulse · Set limit & stop orders before market open · Not financial advice.",
  );

  return lines.join("\n");
}

export interface TradePlanAskChatPromptInput {
  ticker: string;
  direction?: "LONG" | "SHORT";
  consensusSignal: TradeConsensusSignal;
  plan: ComputedTradePlan;
  flightCheck: PreTradeFlightCheckResult;
  gapStress?: SingleTradeGapStressResult | null;
}

/**
 * Pure, non-mutating filter for Pre-Trade Flight Check items.
 * Returns a shallow copy of all checks when `cautionsOnly` is false,
 * or strictly `status !== "pass"` items in original order when true.
 */
export function filterFlightCheckItems<
  T extends { status: FlightCheckStatus | GuardrailStatus },
>(checks: readonly T[], cautionsOnly: boolean): T[] {
  if (!cautionsOnly) {
    return [...checks];
  }
  return checks.filter((check) => check.status !== "pass");
}

function sanitizePlanPromptFragment(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\r\n]+/g, " ")
    .replace(
      /[+-]?\s*(?:HK|US|SG|AU|CA|NT)?\$\s*\d[\d,.]*(?:\s*[kmb])?\b/gi,
      "",
    )
    .replace(
      /[+-]?\s*\b(?:USD|HKD|SGD|AUD|CAD)\s*\d[\d,.]*(?:\s*[kmb])?\b/gi,
      "",
    )
    .replace(
      /[+-]?\s*\b\d[\d,.]*(?:\s*[kmb])?\s*(?:USD|HKD|SGD|AUD|CAD)\b/gi,
      "",
    )
    .replace(/\b\d[\d,.]*\s*(?:shares?|shs?|board\s+lots?|lots?)\b/gi, "")
    .replace(/(?:HK|US|SG|AU|CA|NT)?\$/gi, "")
    .replace(/\(\s*[·,;:+/-]*\s*\)/g, "")
    .replace(/(?:\s*·\s*){2,}/g, " · ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:)])/g, "$1")
    .replace(/^[·,;:\s-]+|[·,;:\s-]+$/g, "")
    .trim();
}

/**
 * Builds a concise, strictly privacy-safe Evidence Chat interrogation prompt
 * citing public trade-plan levels, risk-cap %, optional -5% overnight gap
 * equity impact %, and active Pre-Trade Flight Check cautions.
 * Never includes personal account balance, position notional, share/lot counts,
 * or dollar P&L figures.
 */
export function buildTradePlanAskChatPrompt(
  input: TradePlanAskChatPromptInput,
): string {
  const { plan, flightCheck, gapStress } = input;
  const symbol =
    input.ticker
      .replace(/[\r\n]+/g, "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "") || "TICKER";
  const side: "LONG" | "SHORT" =
    input.direction ?? (input.consensusSignal === "BEARISH" ? "SHORT" : "LONG");
  const stance = formatStanceTitle(input.consensusSignal);
  const rawPrefix =
    typeof plan.currencyPrefix === "string"
      ? plan.currencyPrefix.replace(/[\r\n]+/g, "").trim()
      : "";
  const p = rawPrefix || (plan.isHk || symbol.endsWith(".HK") ? "HK$" : "$");

  const cleanAnchor = sanitizePlanPromptFragment(plan.anchorLabel) || "Spot";
  const cleanStopBasis = sanitizePlanPromptFragment(plan.stopBasisLabel);

  const entryClause = `Entry ${fmtPrice(plan.entryPrice, p)} (${cleanAnchor})`;

  let stopClause: string;
  if (plan.isEntryInvalid) {
    stopClause = cleanStopBasis
      ? `Stop ${fmtPrice(plan.stopPrice, p)} (Entry ≤ Stop, ${cleanStopBasis})`
      : `Stop ${fmtPrice(plan.stopPrice, p)} (Entry ≤ Stop)`;
  } else {
    const stopParts: string[] = [];
    if (Number.isFinite(plan.stopPct) && plan.stopPct > 0) {
      stopParts.push(`-${Math.abs(plan.stopPct).toFixed(1)}%`);
    }
    if (cleanStopBasis) {
      stopParts.push(cleanStopBasis);
    }
    stopClause =
      stopParts.length > 0
        ? `Stop ${fmtPrice(plan.stopPrice, p)} (${stopParts.join(", ")})`
        : `Stop ${fmtPrice(plan.stopPrice, p)}`;
  }

  const targetClause =
    !plan.isEntryInvalid && Number.isFinite(plan.rrBase) && plan.rrBase > 0
      ? `Base ${fmtPrice(plan.baseTarget, p)} · ${plan.rrBase.toFixed(1)}:1 R:R`
      : `Base ${fmtPrice(plan.baseTarget, p)}`;

  const segments: string[] = [entryClause, stopClause, targetClause];

  if (Number.isFinite(plan.riskPct) && plan.riskPct > 0) {
    segments.push(`${formatRiskPctText(plan.riskPct)}% risk cap`);
  }

  if (
    gapStress != null &&
    Number.isFinite(gapStress.pct5) &&
    gapStress.pct5 > 0
  ) {
    segments.push(
      `Overnight -5% gap equity impact -${Math.abs(gapStress.pct5).toFixed(1)}%`,
    );
  }

  const cautionLabels = filterFlightCheckItems(flightCheck.checks, true)
    .map((check) => sanitizePlanPromptFragment(check.label))
    .filter((label) => label.length > 0);
  segments.push(
    cautionLabels.length > 0
      ? `Flight cautions: ${cautionLabels.join(", ")}`
      : "All flight checks clear",
  );

  return `Review my ${symbol} ${side} plan (${stance}): ${segments.join("; ")}. Stress-test the stop placement, thesis invalidation, and cautions before execution.`
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveArmedEntryAlert(
  plan: ComputedTradePlan,
  sma20: number | null,
): { price: number; label: string } {
  if (plan.entryAnchor !== "spot") {
    return {
      price: plan.entryPrice,
      label:
        plan.entryAnchor === "sma20" ? "Entry (20d SMA)" : "Entry (50d SMA)",
    };
  }

  if (isPositiveFinite(sma20)) {
    const roundedSma20 = round2(sma20);
    if (roundedSma20 > plan.stopPrice && roundedSma20 < plan.entryPrice) {
      return { price: roundedSma20, label: "Entry (20d SMA)" };
    }
  }

  const pullback = round2(plan.entryPrice * 0.99);
  if (pullback > plan.stopPrice && pullback < plan.entryPrice) {
    return { price: pullback, label: "Entry (-1% pullback)" };
  }

  if (plan.entryPrice > plan.stopPrice) {
    const midpoint = round2((plan.entryPrice + plan.stopPrice) / 2);
    if (midpoint > plan.stopPrice && midpoint < plan.entryPrice) {
      return { price: midpoint, label: "Entry (pullback)" };
    }
  }

  return {
    price:
      pullback > 0 && pullback < plan.entryPrice ? pullback : plan.entryPrice,
    label: "Entry (-1% pullback)",
  };
}

function GuardrailIcon({ status }: { status: GuardrailStatus }) {
  if (status === "pass") {
    return (
      <CheckCircle2
        className="size-3.5 shrink-0"
        style={{ color: "var(--al-bullish)" }}
        aria-hidden="true"
      />
    );
  }
  if (status === "caution") {
    return (
      <AlertTriangle
        className="size-3.5 shrink-0"
        style={{ color: "var(--al-amber-bold)" }}
        aria-hidden="true"
      />
    );
  }
  return (
    <ShieldAlert
      className="size-3.5 shrink-0"
      style={{ color: "var(--al-bearish)" }}
      aria-hidden="true"
    />
  );
}

export function TradeDisciplinePlanner({
  ticker,
  currencyPrefix,
  spot,
  sma20,
  sma50,
  support,
  resistance,
  rsi14,
  consensusSignal,
  evidenceScorePct,
  bullTarget,
  direction,
}: TradeDisciplinePlannerProps) {
  const isHk =
    currencyPrefix === "HK$" || ticker.trim().toUpperCase().endsWith(".HK");
  const effectivePrefix = isHk ? "HK$" : currencyPrefix || "$";
  const presets = isHk ? HK_PRESETS : US_PRESETS;
  const currencyKey = isHk ? "HKD" : "USD";

  const riskProfile = usePersonalRiskProfile();
  const brokerFeeProfile = resolveBrokerFeeProfile(riskProfile.preferredBroker);
  const brokerFeeLabel = getBrokerFeeProfileLabel(brokerFeeProfile);
  const profileSyncKey = `${riskProfile.usAccountUsd}|${riskProfile.hkAccountHkd}|${riskProfile.defaultRiskPct}|${riskProfile.customized ? 1 : 0}`;

  const [expanded, setExpanded] = useState(true);
  const [hideMoney, setHideMoney] = useState(false);
  const [includeEstFees, setIncludeEstFees] = useState<boolean>(() =>
    readIncludeFeesPref(),
  );
  const [localOverride, setLocalOverride] = useState<{
    syncKey: string;
    prefs: PersistedSizerPrefs;
  } | null>(() => {
    if (riskProfile.customized) return null;
    const legacy = readLegacySizerPrefs();
    return legacy ? { syncKey: profileSyncKey, prefs: legacy } : null;
  });
  const prefs: PersistedSizerPrefs =
    localOverride != null && localOverride.syncKey === profileSyncKey
      ? localOverride.prefs
      : {
          accountUsd: riskProfile.usAccountUsd,
          accountHkd: riskProfile.hkAccountHkd,
          riskPct: riskProfile.defaultRiskPct,
        };
  const [customDraft, setCustomDraft] = useState<{
    currencyKey: string;
    value: string;
  } | null>(null);
  const [riskDraft, setRiskDraft] = useState<{
    syncKey: string;
    value: string;
  } | null>(null);
  const [anchorSelection, setAnchorSelection] = useState<{
    ticker: string;
    anchor: TradeEntryAnchor;
  }>({ ticker, anchor: "spot" });
  const [flightCautionsState, setFlightCautionsState] = useState<{
    ticker: string;
    enabled: boolean;
  }>(() => ({ ticker: ticker.trim().toUpperCase(), enabled: false }));
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copiedTicket, setCopiedTicket] = useState(false);
  const copyTicketTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copiedBracket, setCopiedBracket] = useState(false);
  const copyBracketTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedShareCard, setSavedShareCard] = useState(false);
  const shareCardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loggedToJournal, setLoggedToJournal] = useState(false);
  const journalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedAsDefault, setSavedAsDefault] = useState(false);
  const saveDefaultTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedToNote, setSavedToNote] = useState(false);
  const saveNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const [catalystState, setCatalystState] = useState<{
    ticker: string;
    item: MarketCatalystItem | null;
    asOf: Date | null;
  } | null>(null);
  const [regimeData, setRegimeData] = useState<api.MarketRegimeResponse | null>(
    () => readFreshPlannerRegimeCache(),
  );
  const [fxRate, setFxRate] = useState<number | null>(() =>
    readFreshPlannerFxRate(),
  );
  const allAlerts = useLevelAlerts();
  const alertsById = useMemo(
    () => new Map(allAlerts.map((rule) => [rule.id, rule])),
    [allAlerts],
  );
  const journalEntries = useTradeJournal();
  const normalizedTicker = ticker.trim().toUpperCase();
  const flightCautionsOnly =
    flightCautionsState.ticker === normalizedTicker &&
    flightCautionsState.enabled;
  const effectiveDirection: "LONG" | "SHORT" =
    direction ?? (consensusSignal === "BEARISH" ? "SHORT" : "LONG");
  const tickerAlerts = useMemo(
    () =>
      allAlerts.filter(
        (rule) => rule.ticker.trim().toUpperCase() === normalizedTicker,
      ),
    [allAlerts, normalizedTicker],
  );
  const hasArmedAlerts = tickerAlerts.length > 0;
  const hasValidSpot = isPositiveFinite(spot);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (copyTicketTimerRef.current) clearTimeout(copyTicketTimerRef.current);
      if (copyBracketTimerRef.current) clearTimeout(copyBracketTimerRef.current);
      if (journalTimerRef.current) clearTimeout(journalTimerRef.current);
      if (shareCardTimerRef.current) clearTimeout(shareCardTimerRef.current);
      if (saveDefaultTimerRef.current) clearTimeout(saveDefaultTimerRef.current);
      if (saveNoteTimerRef.current) clearTimeout(saveNoteTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!normalizedTicker || !hasValidSpot) return;
    if (getCachedCatalystEntry(normalizedTicker) !== undefined) return;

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

    request
      .then((res) => {
        if (cancelled) return;
        if (!res || !Array.isArray(res.items)) return;
        const parsedAsOf = parseCatalystAsOf(res.as_of);
        const match =
          res.items.find(
            (item) => item.ticker.trim().toUpperCase() === normalizedTicker,
          ) ??
          res.items[0] ??
          null;
        plannerCatalystCache.set(normalizedTicker, {
          item: match,
          asOf: parsedAsOf,
          fetchedAt: Date.now(),
        });
        if (match !== null) {
          setCatalystState({
            ticker: normalizedTicker,
            item: match,
            asOf: parsedAsOf,
          });
        }
      })
      .catch(() => {
        /* fail silently — planner stays math-ready offline */
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedTicker, hasValidSpot]);

  useEffect(() => {
    if (!hasValidSpot) return;
    const cached = readFreshPlannerRegimeCache();
    if (cached) {
      let cancelled = false;
      void Promise.resolve(cached).then((data) => {
        if (!cancelled) {
          setRegimeData((prev) => (prev === data ? prev : data));
        }
      });
      return () => {
        cancelled = true;
      };
    }

    let fetcher: typeof api.fetchMarketRegime | undefined;
    try {
      if (
        "fetchMarketRegime" in api &&
        typeof api.fetchMarketRegime === "function"
      ) {
        fetcher = api.fetchMarketRegime;
      }
    } catch {
      return;
    }
    if (!fetcher) return;

    let cancelled = false;
    let request: Promise<api.MarketRegimeResponse> | undefined;
    try {
      request = fetcher();
    } catch {
      return;
    }
    if (!request || typeof request.then !== "function") return;

    void Promise.resolve(request)
      .then((res) => {
        if (cancelled || !res || !hasUsableRegimePayload(res)) return;
        plannerRegimeCache = { data: res, fetchedAt: Date.now() };
        setRegimeData(res);
      })
      .catch(() => {
        /* fail silently — planner stays math-ready offline */
      });

    return () => {
      cancelled = true;
    };
  }, [hasValidSpot]);

  const isDefensiveRegime =
    regimeData != null &&
    (regimeData.regime === "cautious" || regimeData.regime === "risk_off");
  const regimeLabel = regimeData
    ? regimeData.regime_label?.trim() ||
      PLANNER_REGIME_FALLBACK_LABELS[regimeData.regime] ||
      regimeData.regime
    : "";
  const regimeVix = resolveRegimeVix(regimeData);
  const regimePillText = regimeData
    ? regimeVix != null
      ? `${regimeLabel} · VIX ${regimeVix.toFixed(1)}`
      : regimeLabel
    : null;

  const cachedCatalystEntry = getCachedCatalystEntry(normalizedTicker);
  const catalyst: MarketCatalystItem | null =
    cachedCatalystEntry !== undefined
      ? cachedCatalystEntry.item
      : catalystState?.ticker === normalizedTicker
        ? catalystState.item
        : null;
  const catalystAsOf: Date | null =
    cachedCatalystEntry !== undefined
      ? cachedCatalystEntry.asOf
      : catalystState?.ticker === normalizedTicker
        ? catalystState.asOf
        : null;
  const catalystPillText = buildCatalystPillText(
    catalyst,
    effectivePrefix,
    isHk,
    catalystAsOf ?? undefined,
  );
  const earningsDateLabel = formatCatalystDate(catalyst?.earnings_date);
  const hasEarningsGapRisk =
    catalyst != null &&
    catalyst.days_to_earnings !== null &&
    Number.isFinite(catalyst.days_to_earnings) &&
    catalyst.days_to_earnings >= 0 &&
    catalyst.days_to_earnings <= 14;
  const halvedRiskPct = computeHalvedRiskPct(prefs.riskPct);
  const isAtRiskFloor = prefs.riskPct <= 0.25;

  const activeAccountSize = isHk ? prefs.accountHkd : prefs.accountUsd;
  const activeAnchor: TradeEntryAnchor =
    anchorSelection.ticker === ticker ? anchorSelection.anchor : "spot";

  const plan = useMemo(() => {
    if (!isPositiveFinite(spot)) return null;
    return computeTradePlan({
      ticker,
      currencyPrefix: effectivePrefix,
      spot,
      sma20,
      sma50,
      support,
      resistance,
      rsi14,
      consensusSignal,
      evidenceScorePct,
      bullTarget,
      accountSize: activeAccountSize,
      riskPct: prefs.riskPct,
      entryAnchor: activeAnchor,
    });
  }, [
    ticker,
    effectivePrefix,
    spot,
    sma20,
    sma50,
    support,
    resistance,
    rsi14,
    consensusSignal,
    evidenceScorePct,
    bullTarget,
    activeAccountSize,
    prefs.riskPct,
    activeAnchor,
  ]);

  const hasSizedPosition =
    plan != null && !plan.isEntryInvalid && plan.positionCost > 0;

  useEffect(() => {
    if (!hasSizedPosition) return;
    const cached = readFreshPlannerFxRate();
    if (cached != null) {
      let cancelled = false;
      void Promise.resolve(cached).then((rate) => {
        if (!cancelled) {
          setFxRate((prev) => (prev === rate ? prev : rate));
        }
      });
      return () => {
        cancelled = true;
      };
    }

    let fetcher: typeof api.fetchMarketFx | undefined;
    try {
      if ("fetchMarketFx" in api && typeof api.fetchMarketFx === "function") {
        fetcher = api.fetchMarketFx;
      }
    } catch {
      return;
    }
    if (!fetcher) return;

    let cancelled = false;
    let request: Promise<api.MarketFxResponse> | undefined;
    try {
      request = fetcher();
    } catch {
      return;
    }
    if (!request || typeof request.then !== "function") return;

    void Promise.resolve(request)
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
        plannerFxCache = { rate: res.rate, fetchedAt: Date.now() };
        setFxRate(res.rate);
      })
      .catch(() => {
        /* fail silently — omit FX caption when endpoint is unavailable */
      });

    return () => {
      cancelled = true;
    };
  }, [hasSizedPosition]);

  const hkexRecoveryActions = useMemo<HkexRecoveryAction[]>(() => {
    if (!plan || !plan.isBelowOneLot || !isPositiveFinite(spot)) {
      return [];
    }

    const baseInput = {
      ticker,
      currencyPrefix: effectivePrefix,
      spot,
      sma20,
      sma50,
      support,
      resistance,
      rsi14,
      consensusSignal,
      evidenceScorePct,
      bullTarget,
      accountSize: activeAccountSize,
      riskPct: prefs.riskPct,
      entryAnchor: activeAnchor,
    };

    const actions: HkexRecoveryAction[] = [];

    if (plan.entryAnchor !== "sma20" && isPositiveFinite(sma20)) {
      const smaPlan = computeTradePlan({
        ...baseInput,
        entryAnchor: "sma20",
      });
      if (
        !smaPlan.isEntryInvalid &&
        smaPlan.boardLots != null &&
        smaPlan.boardLots >= 1
      ) {
        actions.push({
          kind: "sma20",
          testId: "hkex-recover-sma20",
          label: `Use 20d SMA (${formatLotsLabel(smaPlan.boardLots)})`,
        });
      }
    }

    if (plan.riskPct < 2) {
      const risk2Plan = computeTradePlan({
        ...baseInput,
        riskPct: 2,
      });
      if (
        !risk2Plan.isEntryInvalid &&
        risk2Plan.boardLots != null &&
        risk2Plan.boardLots >= 1
      ) {
        actions.push({
          kind: "risk2",
          testId: "hkex-recover-risk2",
          label: `Use 2.0% Risk (${formatLotsLabel(risk2Plan.boardLots)})`,
        });
      }
    }

    for (const preset of HK_PRESETS) {
      if (preset.value <= plan.accountSize) continue;
      const tierPlan = computeTradePlan({
        ...baseInput,
        accountSize: preset.value,
      });
      if (
        !tierPlan.isEntryInvalid &&
        tierPlan.boardLots != null &&
        tierPlan.boardLots >= 1
      ) {
        actions.push({
          kind: "capital",
          testId: "hkex-recover-capital",
          label: `Switch to ${preset.label} (${formatLotsLabel(tierPlan.boardLots)})`,
          amount: preset.value,
        });
        break;
      }
    }

    return actions;
  }, [
    plan,
    ticker,
    effectivePrefix,
    spot,
    sma20,
    sma50,
    support,
    resistance,
    rsi14,
    consensusSignal,
    evidenceScorePct,
    bullTarget,
    activeAccountSize,
    prefs.riskPct,
    activeAnchor,
  ]);

  const upcomingDaysToEarnings =
    catalyst != null &&
    typeof catalyst.days_to_earnings === "number" &&
    Number.isFinite(catalyst.days_to_earnings) &&
    catalyst.days_to_earnings >= 0
      ? catalyst.days_to_earnings
      : null;

  const flightCheck = useMemo(() => {
    if (!plan) return null;
    const hasValidStop = !plan.isEntryInvalid && plan.stopPct > 0;
    return evaluatePreTradeFlightCheck({
      hasValidStop,
      stopDistancePct: hasValidStop ? plan.stopPct : null,
      rr:
        !plan.isEntryInvalid && Number.isFinite(plan.rrBase)
          ? plan.rrBase
          : null,
      daysToEarnings: upcomingDaysToEarnings,
      regime: regimeData?.regime ?? null,
      vixLevel: regimeVix,
      isBelowOneLot: plan.isBelowOneLot,
    });
  }, [plan, upcomingDaysToEarnings, regimeData?.regime, regimeVix]);

  const ladderRungs = useMemo<ProfitLadderRung[]>(() => {
    if (!plan || plan.isEntryInvalid || plan.shares <= 0) return [];
    const ladderStop =
      effectiveDirection === "SHORT"
        ? round2(plan.entryPrice + plan.riskPerShare)
        : plan.stopPrice;
    return computeProfitLadder({
      entry: plan.entryPrice,
      stop: ladderStop,
      shares: plan.shares,
      direction: effectiveDirection,
    });
  }, [plan, effectiveDirection]);

  const gapStress = useMemo<SingleTradeGapStressResult | null>(() => {
    if (!plan || plan.isEntryInvalid || plan.shares <= 0) return null;
    const effectiveStop =
      effectiveDirection === "SHORT"
        ? round2(plan.entryPrice + plan.riskPerShare)
        : plan.stopPrice;
    return computeSingleTradeGapStress({
      entryPrice: plan.entryPrice,
      stopPrice: effectiveStop,
      shares: plan.shares,
      direction: effectiveDirection,
      accountSize: plan.accountSize,
    });
  }, [plan, effectiveDirection]);

  const feeEstimate = useMemo<TradeFeeEstimate | null>(() => {
    if (!plan || plan.shares <= 0 || plan.isEntryInvalid || plan.isBelowOneLot) {
      return null;
    }
    return computeTradeFeeEstimate({
      market: plan.isHk ? "HKEX" : "US",
      notional: plan.positionCost,
      shares: plan.shares,
      broker: brokerFeeProfile,
      sideCount: 2,
    });
  }, [plan, brokerFeeProfile]);

  const feeAdjustedMetrics = useMemo<FeeAdjustedPlanMetrics | null>(() => {
    if (
      !plan ||
      !feeEstimate ||
      plan.shares <= 0 ||
      plan.isEntryInvalid ||
      plan.isBelowOneLot
    ) {
      return null;
    }
    const effectiveStop =
      effectiveDirection === "SHORT"
        ? round2(plan.entryPrice + plan.riskPerShare)
        : plan.stopPrice;
    const effectiveTarget =
      effectiveDirection === "SHORT"
        ? round2(
            Math.max(
              0.01,
              plan.entryPrice - (plan.baseTarget - plan.entryPrice),
            ),
          )
        : plan.baseTarget;
    return computeFeeAdjustedPlan({
      entryPrice: plan.entryPrice,
      stopPrice: effectiveStop,
      targetPrice: effectiveTarget,
      shares: plan.shares,
      direction: effectiveDirection,
      roundTripCost: feeEstimate.roundTripCost,
    });
  }, [plan, feeEstimate, effectiveDirection]);

  if (!plan || !flightCheck) return null;

  const flaggedFlightCount = flightCheck.checks.filter(
    (check) => check.status !== "pass",
  ).length;
  const hasMixedFlightChecks =
    flaggedFlightCount > 0 && flightCheck.passedCount > 0;
  const effectiveCautionsOnly = hasMixedFlightChecks && flightCautionsOnly;
  const visibleFlightChecks = filterFlightCheckItems(
    flightCheck.checks,
    effectiveCautionsOnly,
  );

  const hkexTickSize =
    plan.isHk && plan.entryPrice > 0 ? getHkexTickSize(plan.entryPrice) : null;

  const fxEquivCaption = formatPlannerFxEquiv(
    plan,
    fxRate,
    hideMoney ? PLANNER_MASKED_MONEY : null,
  );
  const ladderAlertDirection: LevelAlertDirection =
    effectiveDirection === "SHORT" ? "below" : "above";
  const ladderRungStates = ladderRungs.map((rung) => {
    const alertId = `${normalizedTicker}:target-${rung.multiple}r`;
    const existingRule = alertsById.get(alertId);
    const isArmed = Boolean(
      existingRule &&
        Math.abs(existingRule.price - round2(rung.targetPrice)) < 0.005 &&
        existingRule.direction === ladderAlertDirection,
    );
    const netProfitInfo =
      includeEstFees && plan.shares > 0
        ? computeLadderRungNetProfit({
            entryPrice: plan.entryPrice,
            targetPrice: rung.targetPrice,
            shares: plan.shares,
            brokerProfile: brokerFeeProfile,
            isHk: plan.isHk,
            direction: effectiveDirection,
          })
        : null;
    return {
      rung,
      alertId,
      isArmed,
      priceText: `${plan.currencyPrefix}${rung.targetPrice.toFixed(2)}`,
      netProfitInfo,
    };
  });
  const allLadderRungsArmed =
    ladderRungStates.length > 0 &&
    ladderRungStates.every((item) => item.isArmed);
  const hasSma20 = isPositiveFinite(sma20);
  const hasSma50 = isPositiveFinite(sma50);
  const inputDisplayValue =
    customDraft && customDraft.currencyKey === currencyKey
      ? customDraft.value
      : String(activeAccountSize);
  const activeRiskDraft =
    riskDraft && riskDraft.syncKey === profileSyncKey ? riskDraft.value : null;
  const riskInputDisplayValue =
    activeRiskDraft !== null
      ? activeRiskDraft
      : formatRiskPctText(prefs.riskPct);

  const savedAccountForMarket = isHk
    ? riskProfile.hkAccountHkd
    : riskProfile.usAccountUsd;
  const differsFromProfile =
    activeAccountSize !== savedAccountForMarket ||
    Math.abs(prefs.riskPct - riskProfile.defaultRiskPct) > 0.001;
  const matchesSavedProfile = !differsFromProfile;
  const isCustomRiskPill =
    prefs.riskPct !== 0.25 &&
    !RISK_OPTIONS.some((opt) => Math.abs(opt.value - prefs.riskPct) < 0.001);

  function clearSavedDefaultFlash() {
    if (savedAsDefault) {
      setSavedAsDefault(false);
    }
    if (saveDefaultTimerRef.current) {
      clearTimeout(saveDefaultTimerRef.current);
      saveDefaultTimerRef.current = null;
    }
  }

  function updateAccountSize(nextAmount: number) {
    const clamped =
      Number.isFinite(nextAmount) && nextAmount >= 0 ? Math.round(nextAmount) : 0;
    const nextPrefs: PersistedSizerPrefs = isHk
      ? { ...prefs, accountHkd: clamped }
      : { ...prefs, accountUsd: clamped };
    clearSavedDefaultFlash();
    setLocalOverride({ syncKey: profileSyncKey, prefs: nextPrefs });
    writePersistedPrefs(nextPrefs);
  }

  function handlePresetSelect(amount: number) {
    setCustomDraft(null);
    updateAccountSize(amount);
    playDeskSound("tick");
  }

  function handleCustomAccountChange(raw: string) {
    setCustomDraft({ currencyKey, value: raw });
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) {
      updateAccountSize(0);
      return;
    }
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) {
      updateAccountSize(parsed);
    }
  }

  function handleCustomAccountBlur() {
    setCustomDraft(null);
  }

  function commitRiskPct(nextRisk: TradeRiskPct) {
    const nextPrefs: PersistedSizerPrefs = { ...prefs, riskPct: nextRisk };
    clearSavedDefaultFlash();
    setLocalOverride({ syncKey: profileSyncKey, prefs: nextPrefs });
    writePersistedPrefs(nextPrefs);
    playDeskSound("tick");
  }

  function handleRiskChange(nextRisk: TradeRiskPct) {
    setRiskDraft(null);
    commitRiskPct(nextRisk);
  }

  function handleCustomRiskChange(raw: string) {
    setRiskDraft({ syncKey: profileSyncKey, value: raw });
    const cleaned = raw.trim().replace(/%$/, "").trim();
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (
      Number.isFinite(parsed) &&
      parsed >= CUSTOM_RISK_MIN_PCT &&
      parsed <= CUSTOM_RISK_MAX_PCT
    ) {
      const normalized = clampCustomRiskPct(parsed);
      if (
        normalized !== null &&
        Math.abs(normalized - prefs.riskPct) >= 0.001
      ) {
        commitRiskPct(normalized);
      }
    }
  }

  function handleCustomRiskBlur() {
    if (activeRiskDraft !== null) {
      const clamped = clampCustomRiskPct(activeRiskDraft);
      if (clamped !== null && Math.abs(clamped - prefs.riskPct) >= 0.001) {
        commitRiskPct(clamped);
      }
    }
    setRiskDraft(null);
  }

  function handleSaveAsDefault() {
    const saved = savePersonalRiskProfile(
      isHk
        ? { hkAccountHkd: activeAccountSize, defaultRiskPct: prefs.riskPct }
        : { usAccountUsd: activeAccountSize, defaultRiskPct: prefs.riskPct },
    );
    writePersistedPrefs({
      accountUsd: saved.usAccountUsd,
      accountHkd: saved.hkAccountHkd,
      riskPct: saved.defaultRiskPct,
    });
    setCustomDraft(null);
    setRiskDraft(null);
    setLocalOverride(null);
    playDeskSound("complete");
    setSavedAsDefault(true);
    if (saveDefaultTimerRef.current) {
      clearTimeout(saveDefaultTimerRef.current);
    }
    saveDefaultTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedAsDefault(false);
      }
      saveDefaultTimerRef.current = null;
    }, 2000);
  }

  function handleAnchorSelect(nextAnchor: TradeEntryAnchor) {
    setAnchorSelection({ ticker, anchor: nextAnchor });
    playDeskSound("tick");
  }

  function handleToggleEstFees() {
    setIncludeEstFees((prev) => {
      const next = !prev;
      writeIncludeFeesPref(next);
      return next;
    });
    playDeskSound("tick");
  }

  function handleToggleHideMoney() {
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleLevelAlerts() {
    if (!plan) return;
    if (hasArmedAlerts) {
      removeTickerAlerts(ticker);
      return;
    }
    const entryAlert = resolveArmedEntryAlert(plan, sma20);
    armTickerPlanAlerts({
      ticker,
      currencyPrefix: plan.currencyPrefix,
      entryPrice: entryAlert.price,
      entryLabel: entryAlert.label,
      stopPrice: plan.stopPrice,
      targetPrice: plan.baseTarget,
      armedSpot: spot,
    });
    playDeskSound("arm");
  }

  function handleToggleAllLadderAlerts() {
    if (!plan || ladderRungStates.length === 0) return;
    if (allLadderRungsArmed) {
      for (const item of ladderRungStates) {
        removeLevelAlert(item.alertId);
      }
      return;
    }
    for (const item of [...ladderRungStates].reverse()) {
      upsertSingleLevelAlert({
        id: item.alertId,
        ticker: normalizedTicker,
        kind: "target",
        label: `${item.rung.label} ${item.rung.role}`,
        price: item.rung.targetPrice,
        direction: ladderAlertDirection,
        currencyPrefix: plan.currencyPrefix,
        armedSpot: plan.entryPrice,
      });
    }
    playDeskSound("arm");
  }

  async function handleCopyPlan() {
    if (!plan) return;
    const text = buildBrokerOrderPlanText(ticker, consensusSignal, plan);
    const ok = await copyTextToClipboard(text);
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
    }, 2000);
  }

  async function handleCopyTradeTicket() {
    if (!plan || !flightCheck) return;
    const text = buildSingleTradeTicketMarkdown({
      ticker,
      consensusSignal,
      direction: effectiveDirection,
      plan,
      flightCheck,
      fxRate,
      profitLadder: ladderRungs,
      gapStress,
      feeSummary:
        includeEstFees && feeEstimate && feeAdjustedMetrics
          ? {
              brokerLabel: brokerFeeLabel,
              estimate: feeEstimate,
              adjusted: feeAdjustedMetrics,
            }
          : null,
      hideMoney,
    });
    const ok = await copyTextToClipboard(text);
    if (!ok || !mountedRef.current) return;
    setCopiedTicket(true);
    if (copyTicketTimerRef.current) clearTimeout(copyTicketTimerRef.current);
    copyTicketTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedTicket(false);
      }
      copyTicketTimerRef.current = null;
    }, 2000);
  }

  async function handleCopyBracket() {
    if (!plan || plan.isEntryInvalid || plan.shares <= 0) return;
    const effectiveStop =
      effectiveDirection === "SHORT"
        ? round2(plan.entryPrice + plan.riskPerShare)
        : plan.stopPrice;
    const text = buildBrokerBracketTicket({
      ticker,
      direction: effectiveDirection,
      currencyPrefix: plan.currencyPrefix,
      isHk: plan.isHk,
      shares: plan.shares,
      boardLots: plan.boardLots,
      entryPrice: plan.entryPrice,
      anchorLabel: plan.anchorLabel,
      stopPrice: effectiveStop,
      stopPct: plan.stopPct,
      maxRiskDollars: plan.actualMaxLoss,
      ladderRungs,
      includeEstFees,
      brokerProfile: brokerFeeProfile,
    });
    const ok = await copyTextToClipboard(text);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedBracket(true);
    if (copyBracketTimerRef.current) clearTimeout(copyBracketTimerRef.current);
    copyBracketTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedBracket(false);
      }
      copyBracketTimerRef.current = null;
    }, 2000);
  }

  async function handleShareCard() {
    if (!plan || plan.isEntryInvalid || plan.shares <= 0) return;
    const effectiveStop =
      effectiveDirection === "SHORT"
        ? round2(plan.entryPrice + plan.riskPerShare)
        : plan.stopPrice;
    const svg = buildTradePlanShareCardSvg({
      ticker: normalizedTicker || ticker,
      direction: effectiveDirection,
      marketLabel: plan.isHk ? "HKEX · HKD" : "US · USD",
      currencyPrefix: plan.currencyPrefix,
      consensusSignal,
      verdictLabel: plan.verdictLabel,
      verdictStatus: plan.verdictStatus,
      shares: plan.shares,
      boardLots: plan.boardLots,
      boardLotSize: plan.boardLotSize,
      positionCost: plan.positionCost,
      allocationPct: plan.allocationPct,
      entryPrice: plan.entryPrice,
      anchorLabel: plan.anchorLabel,
      stopPrice: effectiveStop,
      stopPct: plan.stopPct,
      stopBasisLabel: plan.stopBasisLabel,
      actualMaxLoss: plan.actualMaxLoss,
      actualRiskPct: plan.actualRiskPct,
      baseTarget: plan.baseTarget,
      basePct: plan.basePct,
      rrBase: plan.rrBase,
      rewardBase: plan.rewardBase,
      ladderRungs,
      gapStress,
    });
    const filename = shareCardFilename("plan", normalizedTicker || ticker);
    const ok = await downloadShareCardPng(svg, filename);
    if (!ok || !mountedRef.current) return;
    setSavedShareCard(true);
    if (shareCardTimerRef.current) clearTimeout(shareCardTimerRef.current);
    shareCardTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedShareCard(false);
      }
      shareCardTimerRef.current = null;
    }, 2000);
  }

  function handleLogToJournal() {
    if (!plan) return;
    const earningsTag =
      hasEarningsGapRisk && catalyst?.days_to_earnings != null
        ? ` · Earnings in ${catalyst.days_to_earnings}d${earningsDateLabel ? ` (${earningsDateLabel})` : ""}`
        : "";
    const note = `${plan.anchorLabel} entry · Stop ${plan.stopBasisLabel} (${fmtPrice(plan.stopPrice, plan.currencyPrefix)}) · ${plan.verdictLabel}${earningsTag}`;

    addTradeJournalEntry({
      ticker: normalizedTicker,
      currencyPrefix: plan.isHk ? "HK$" : "$",
      direction: "LONG",
      stance: consensusSignal,
      entryPrice: plan.entryPrice,
      stopPrice: plan.stopPrice,
      targetPrice: plan.baseTarget,
      plannedRr: plan.isEntryInvalid ? null : round2(plan.rrBase),
      shares: plan.shares,
      lots: plan.boardLots,
      lotSize: plan.boardLotSize,
      notional: plan.positionCost,
      riskAmount: plan.actualMaxLoss,
      riskPct: plan.riskPct,
      note,
      status: "planned",
    });

    playDeskSound("complete");
    setLoggedToJournal(true);
    if (journalTimerRef.current) clearTimeout(journalTimerRef.current);
    journalTimerRef.current = setTimeout(() => {
      setLoggedToJournal(false);
    }, 2500);
  }

  function handleSavePlanToNote() {
    if (!plan || plan.isEntryInvalid) return;
    const effectiveStop =
      effectiveDirection === "SHORT"
        ? round2(plan.entryPrice + plan.riskPerShare)
        : plan.stopPrice;
    const effectiveTarget =
      effectiveDirection === "SHORT"
        ? round2(
            Math.max(
              0.01,
              plan.entryPrice - (plan.baseTarget - plan.entryPrice),
            ),
          )
        : plan.baseTarget;
    const summary = buildTradePlanNoteSummary({
      ticker: normalizedTicker || ticker,
      direction: effectiveDirection,
      currencyPrefix: plan.currencyPrefix,
      anchorLabel: plan.anchorLabel,
      entryPrice: plan.entryPrice,
      stopPrice: effectiveStop,
      targetPrice: effectiveTarget,
      rrBase: plan.rrBase,
      shares: plan.shares,
      boardLots: plan.boardLots,
      isEntryInvalid: plan.isEntryInvalid,
    });
    const saved = saveTickerNote(normalizedTicker || ticker, summary);
    if (!saved) return;
    playDeskSound("complete");
    setSavedToNote(true);
    if (saveNoteTimerRef.current) {
      clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedToNote(false);
      }
      saveNoteTimerRef.current = null;
    }, 2000);
  }

  function handleToggleFlightCautionsOnly() {
    if (!hasMixedFlightChecks) return;
    setFlightCautionsState({
      ticker: normalizedTicker,
      enabled: !flightCautionsOnly,
    });
    playDeskSound("tick");
  }

  function handleAskChatOnPlan() {
    if (!plan || !flightCheck || !normalizedTicker) return;
    const prompt = buildTradePlanAskChatPrompt({
      ticker: normalizedTicker,
      direction: effectiveDirection,
      consensusSignal,
      plan,
      flightCheck,
      gapStress,
    });
    if (!prompt) return;
    openEvidenceChat({
      ticker: normalizedTicker,
      prompt,
    } as OpenEvidenceChatDetail & { prompt: string });
    playDeskSound("tick");
  }

  return (
    <section
      id="trade-discipline-planner"
      data-testid="trade-discipline-planner"
      aria-label={`Sleep-Well Trade Plan & Position Sizer for ${ticker}`}
      className="scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-4 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] md:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow flex items-center gap-1.5">
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Sleep-Well Execution Plan · {ticker}</span>
          </div>
          <h2 className="mt-1 text-base font-bold tracking-tight text-foreground md:text-lg">
            Sleep-Well Trade Plan &amp; Position Sizer
          </h2>
          <p
            data-testid="trade-planner-subtitle"
            className="mt-0.5 text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Limit entry, hard stop, and sizing math.
          </p>
          {(plan.boardLotSize != null && plan.lotCost != null) ||
          hkexTickSize != null ||
          catalystPillText != null ? (
            <div className="mt-2 flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              {plan.boardLotSize != null && plan.lotCost != null ? (
                <span
                  data-testid="trade-planner-hkex-lot-pill"
                  className="inline-flex max-w-full flex-wrap items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-foreground dark:bg-[#0f172a]"
                >
                  {`HKEX Board Lot · ${plan.boardLotSize.toLocaleString("en-US")} sh/lot · ~${fmtCash(plan.lotCost, plan.currencyPrefix)}/lot`}
                </span>
              ) : null}
              {hkexTickSize != null ? (
                <span
                  data-testid="planner-hkex-tick-badge"
                  title="Official HKEX Rule 501 spread table minimum price step — broker order tickets auto-snap to valid ticks"
                  className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-foreground dark:bg-[#0f172a]"
                >
                  {`HKEX Tick: ${formatHkexTickSize(hkexTickSize)}`}
                </span>
              ) : null}
              {catalystPillText != null ? (
                <span
                  data-testid="planner-catalyst-pill"
                  className={cn(
                    "inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                    hasEarningsGapRisk
                      ? statusSurfaceClasses("caution")
                      : "border-[var(--al-outline)] bg-slate-50 text-foreground dark:bg-[#0f172a]",
                  )}
                >
                  <CalendarClock
                    className="size-3 shrink-0"
                    style={
                      hasEarningsGapRisk
                        ? undefined
                        : { color: "var(--al-gold)" }
                    }
                    aria-hidden="true"
                  />
                  <span>{catalystPillText}</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="planner-privacy-toggle-btn"
            aria-pressed={hideMoney}
            data-hidden={hideMoney ? "true" : "false"}
            aria-label={
              hideMoney
                ? "Show personal dollar amounts"
                : "Mask personal dollar amounts"
            }
            onClick={handleToggleHideMoney}
            title={
              hideMoney
                ? "Show personal dollar amounts"
                : "Mask personal dollar amounts"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              hideMoney
                ? PLANNER_GOLD_ACTIVE_PILL
                : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-foreground",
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

          <button
            type="button"
            data-testid="planner-fee-toggle"
            aria-pressed={includeEstFees}
            data-active={includeEstFees}
            onClick={handleToggleEstFees}
            title={
              includeEstFees
                ? `Hide estimated execution fees (${brokerFeeLabel})`
                : `Include estimated ${plan.isHk ? "HKEX stamp duty & " : ""}${brokerFeeLabel} fees`
            }
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              includeEstFees
                ? PLANNER_GOLD_ACTIVE_PILL
                : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-foreground",
            )}
          >
            <Receipt className="size-3 shrink-0" aria-hidden="true" />
            <span>
              {includeEstFees ? `Est. Fees · ${brokerFeeLabel}` : "Est. Fees"}
            </span>
          </button>

          <span
            data-testid="trade-planner-verdict"
            data-verdict-status={plan.verdictStatus}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold",
              statusSurfaceClasses(plan.verdictStatus),
            )}
          >
            <GuardrailIcon status={plan.verdictStatus} />
            <span>{plan.verdictLabel}</span>
          </span>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="al-chip-btn al-print-hide print:hidden px-2.5 py-1 text-[11px]"
          >
            {expanded ? (
              <>
                <ChevronUp className="size-3.5" aria-hidden="true" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <ChevronDown className="size-3.5" aria-hidden="true" />
                <span>Expand</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact summary ribbon when collapsed */}
      {!expanded ? (
        <div
          data-testid="trade-planner-collapsed-summary"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 font-mono text-xs tabular-nums dark:bg-[#0f172a]"
        >
          <span className="font-semibold text-foreground">
            {plan.isEntryInvalid
              ? plan.boardLotSize != null
                ? "0 sh (0 lots) · Entry ≤ Stop"
                : "0 shares · Entry ≤ Stop"
              : plan.boardLotSize != null && plan.boardLots != null
                ? plan.isBelowOneLot
                  ? "0 sh (0 lots) · Below 1-lot min"
                  : `${plan.shares.toLocaleString("en-US")} sh (${formatLotsLabel(plan.boardLots)}) @ ${fmtPrice(plan.entryPrice, plan.currencyPrefix)} (${plan.anchorLabel})`
                : `${plan.shares.toLocaleString("en-US")} shares @ ${fmtPrice(plan.entryPrice, plan.currencyPrefix)} (${plan.anchorLabel})`}
          </span>
          <span style={{ color: "var(--al-on-surface-muted)" }}>
            Stop {fmtPrice(plan.stopPrice, plan.currencyPrefix)} · Base{" "}
            {plan.isEntryInvalid ? "—" : `${plan.rrBase.toFixed(1)}:1 R`} · Max Loss{" "}
            <span style={{ color: "var(--al-red-fg)" }}>
              {hideMoney
                ? PLANNER_MASKED_MONEY
                : `-${fmtCash(plan.actualMaxLoss, plan.currencyPrefix)}`}
            </span>
          </span>
        </div>
      ) : (
        <>
          {/* Interactive Controls Bar */}
          <div className="grid min-w-0 max-w-full gap-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a] lg:grid-cols-[1.35fr_1fr_0.95fr]">
            {/* Account Size */}
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="al-eyebrow">Account Size ({plan.currencyPrefix})</span>
                <span
                  data-testid="planner-account-size-readout"
                  className="font-mono text-[11px] font-semibold tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {hideMoney ? (
                    PLANNER_MASKED_MONEY
                  ) : (
                    <AnimatedNumber
                      value={plan.accountSize}
                      format={(v) =>
                        formatAnimatedCash(plan.accountSize, v, plan.currencyPrefix)
                      }
                    />
                  )}
                </span>
              </div>
              <div
                role="group"
                aria-label="Account size presets"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                {presets.map((preset) => {
                  const active = activeAccountSize === preset.value;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={active}
                      data-active={active}
                      onClick={() => handlePresetSelect(preset.value)}
                      className={cn(
                        "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                        active ? PLANNER_GOLD_ACTIVE_PILL : PLANNER_INACTIVE_PILL,
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                {hideMoney ? (
                  <span
                    data-testid="planner-custom-account-masked"
                    aria-label="Custom account size hidden"
                    className="inline-flex h-7 min-w-0 items-center justify-center rounded-full border border-[var(--al-outline)] bg-white px-3 font-mono text-[11px] font-bold tracking-widest text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]"
                  >
                    {PLANNER_MASKED_MONEY}
                  </span>
                ) : (
                  <div className="relative inline-flex items-center">
                    <span
                      className="pointer-events-none absolute left-2.5 font-mono text-[11px] font-semibold"
                      style={{ color: "var(--al-on-surface-muted)" }}
                      aria-hidden="true"
                    >
                      {plan.currencyPrefix}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="1000"
                      aria-label="Custom account size"
                      value={inputDisplayValue}
                      onChange={(event) => handleCustomAccountChange(event.target.value)}
                      onBlur={handleCustomAccountBlur}
                      className={cn(
                        "h-7 min-w-0 rounded-full border border-[var(--al-outline)] bg-white pr-2.5 font-mono text-[11px] font-bold tabular-nums text-[var(--al-on-surface)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25 dark:bg-[#161e2e]",
                        isHk ? "w-32 pl-10" : "w-28 pl-6",
                      )}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Max Risk / Trade */}
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="al-eyebrow">Max Risk / Trade</span>
                <span
                  data-testid="planner-max-risk-readout"
                  className="font-mono text-[11px] font-semibold tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {prefs.riskPct === 0.25
                    ? "0.25% · "
                    : isCustomRiskPill
                      ? `${formatRiskPctText(prefs.riskPct)}% · `
                      : ""}
                  {hideMoney ? (
                    PLANNER_MASKED_MONEY
                  ) : (
                    <AnimatedNumber
                      value={plan.maxRiskDollars}
                      format={(v) =>
                        formatAnimatedCash(
                          plan.maxRiskDollars,
                          v,
                          plan.currencyPrefix,
                        )
                      }
                    />
                  )}{" "}
                  cap
                </span>
              </div>
              <div
                role="group"
                aria-label="Max risk per trade"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                {prefs.riskPct === 0.25 ? (
                  <button
                    type="button"
                    aria-pressed={true}
                    data-active={true}
                    onClick={() => handleRiskChange(0.25)}
                    className={cn(
                      "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      PLANNER_GOLD_ACTIVE_PILL,
                    )}
                  >
                    <span className="font-mono">0.25%</span>
                    <span className="font-normal opacity-80">Event Cap</span>
                  </button>
                ) : null}
                {isCustomRiskPill ? (
                  <button
                    type="button"
                    aria-pressed={true}
                    data-active={true}
                    onClick={() => handleRiskChange(prefs.riskPct)}
                    className={cn(
                      "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      PLANNER_GOLD_ACTIVE_PILL,
                    )}
                  >
                    <span className="font-mono">
                      {formatRiskPctText(prefs.riskPct)}%
                    </span>
                    <span className="font-normal opacity-80">
                      {Math.abs(prefs.riskPct - 1.5) < 0.001
                        ? "Moderate"
                        : Math.abs(prefs.riskPct - riskProfile.defaultRiskPct) <
                            0.001
                          ? "Profile"
                          : "Custom"}
                    </span>
                  </button>
                ) : null}
                {RISK_OPTIONS.map((opt) => {
                  const active = prefs.riskPct === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      aria-pressed={active}
                      data-active={active}
                      onClick={() => handleRiskChange(opt.value)}
                      className={cn(
                        "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                        active ? PLANNER_GOLD_ACTIVE_PILL : PLANNER_INACTIVE_PILL,
                      )}
                    >
                      <span className="font-mono">{opt.label}</span>
                      <span className="font-normal opacity-80">{opt.tag}</span>
                    </button>
                  );
                })}
                <div className="relative inline-flex min-w-0 max-w-full items-center">
                  <input
                    type="number"
                    inputMode="decimal"
                    min={CUSTOM_RISK_MIN_PCT}
                    max={CUSTOM_RISK_MAX_PCT}
                    step="0.25"
                    data-testid="planner-custom-risk-input"
                    aria-label="Custom max risk per trade percent"
                    value={riskInputDisplayValue}
                    onChange={(event) =>
                      handleCustomRiskChange(event.target.value)
                    }
                    onBlur={handleCustomRiskBlur}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        handleCustomRiskBlur();
                      }
                    }}
                    className="h-7 w-20 min-w-0 max-w-full rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] pl-2.5 pr-6 font-mono text-[11px] font-bold tabular-nums text-[var(--al-on-surface)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
                  />
                  <span
                    className="pointer-events-none absolute right-2.5 font-mono text-[11px] font-semibold"
                    style={{ color: "var(--al-on-surface-muted)" }}
                    aria-hidden="true"
                  >
                    %
                  </span>
                </div>
              </div>
              {regimeData && regimePillText ? (
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 pt-0.5">
                  <span
                    data-testid="planner-regime-pill"
                    data-regime={regimeData.regime}
                    title={regimeData.regime_note || undefined}
                    className={cn(
                      "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold leading-4 tabular-nums",
                      plannerRegimePillClasses(regimeData.regime),
                    )}
                  >
                    <Activity className="size-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{regimePillText}</span>
                  </span>
                  {isDefensiveRegime && prefs.riskPct > 0.5 ? (
                    <button
                      type="button"
                      data-testid="planner-regime-defensive-btn"
                      onClick={() => handleRiskChange(0.5)}
                      title="Switch max risk per trade to 0.5%"
                      className="al-chip-btn al-print-hide print:hidden shrink-0 px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    >
                      Set 0.5%
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Entry Anchor */}
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="al-eyebrow">Entry Anchor</span>
                <span
                  className="font-mono text-[11px] font-semibold tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <AnimatedNumber
                    value={plan.entryPrice}
                    format={(v) => fmtPrice(v, plan.currencyPrefix)}
                  />
                </span>
              </div>
              <div
                role="group"
                aria-label="Entry anchor"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  aria-pressed={plan.entryAnchor === "spot"}
                  data-active={plan.entryAnchor === "spot"}
                  onClick={() => handleAnchorSelect("spot")}
                  className={cn(
                    "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    plan.entryAnchor === "spot"
                      ? PLANNER_GOLD_ACTIVE_PILL
                      : PLANNER_INACTIVE_PILL,
                  )}
                >
                  Spot
                </button>
                {hasSma20 ? (
                  <button
                    type="button"
                    aria-pressed={plan.entryAnchor === "sma20"}
                    data-active={plan.entryAnchor === "sma20"}
                    onClick={() => handleAnchorSelect("sma20")}
                    className={cn(
                      "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      plan.entryAnchor === "sma20"
                        ? PLANNER_GOLD_ACTIVE_PILL
                        : PLANNER_INACTIVE_PILL,
                    )}
                  >
                    20d SMA
                  </button>
                ) : null}
                {hasSma50 ? (
                  <button
                    type="button"
                    aria-pressed={plan.entryAnchor === "sma50"}
                    data-active={plan.entryAnchor === "sma50"}
                    onClick={() => handleAnchorSelect("sma50")}
                    className={cn(
                      "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      plan.entryAnchor === "sma50"
                        ? PLANNER_GOLD_ACTIVE_PILL
                        : PLANNER_INACTIVE_PILL,
                    )}
                  >
                    50d SMA
                  </button>
                ) : null}
              </div>
            </div>

            {savedAsDefault ||
            differsFromProfile ||
            (riskProfile.customized && matchesSavedProfile) ? (
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/65 pt-2 lg:col-span-3">
                {savedAsDefault || differsFromProfile ? (
                  <>
                    <span
                      className="min-w-0 break-words text-[11px] tabular-nums"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {savedAsDefault
                        ? `Default updated for ${isHk ? "HKEX" : "US"} · ${riskProfile.preferredBroker}`
                        : `Saved default: ${hideMoney ? PLANNER_MASKED_MONEY : fmtCash(savedAccountForMarket, plan.currencyPrefix)} · ${formatRiskPctText(riskProfile.defaultRiskPct)}%`}
                    </span>
                    <button
                      type="button"
                      data-testid="planner-save-default-btn"
                      onClick={handleSaveAsDefault}
                      className="al-chip-btn al-print-hide print:hidden max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                      style={
                        savedAsDefault
                          ? {
                              backgroundColor: "var(--al-green-bg)",
                              color: "var(--al-green-fg)",
                              borderColor:
                                "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                            }
                          : undefined
                      }
                    >
                      {savedAsDefault ? (
                        <span>✓ Saved Default</span>
                      ) : (
                        <span>Save as Default</span>
                      )}
                    </button>
                  </>
                ) : (
                  <span
                    data-testid="planner-profile-synced-pill"
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]"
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
                )}
              </div>
            ) : null}
          </div>

          {/* Earnings Gap Risk Guard (<= 14 days to earnings) */}
          {hasEarningsGapRisk && catalyst?.days_to_earnings != null ? (
            <div
              role="status"
              data-testid="planner-earnings-guard"
              className={cn(
                "flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-5",
                statusSurfaceClasses("caution"),
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  {`Earnings in ${catalyst.days_to_earnings}d${earningsDateLabel ? ` (${earningsDateLabel})` : ""} — overnight gap risk elevated. Consider halving risk or waiting for print.`}
                </span>
              </div>
              <button
                type="button"
                data-testid="planner-halve-risk-btn"
                disabled={isAtRiskFloor}
                onClick={() => handleRiskChange(halvedRiskPct)}
                className={cn(
                  "al-chip-btn al-print-hide print:hidden shrink-0 px-2.5 py-1 font-mono text-[11px] font-bold",
                  isAtRiskFloor && "cursor-not-allowed opacity-60",
                )}
              >
                {isAtRiskFloor
                  ? "Risk Floor (0.25%)"
                  : `Halve Risk (${halvedRiskPct}%)`}
              </button>
            </div>
          ) : null}

          {/* Entry <= Stop Warning */}
          {plan.isEntryInvalid ? (
            <div
              role="alert"
              data-testid="trade-planner-stop-warning"
              className={cn(
                "flex min-w-0 max-w-full flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
                statusSurfaceClasses("flag"),
              )}
            >
              <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
              <span>
                Entry is at or below stop level — pick a higher anchor or wait for structure.
              </span>
            </div>
          ) : null}

          {/* HKEX 1-Lot Minimum Ticket Guardrail */}
          {plan.isBelowOneLot && plan.boardLotSize != null && plan.oneLotRisk != null ? (
            <div
              role="status"
              data-testid="trade-planner-hkex-min-lot-warning"
              className={cn(
                "flex min-w-0 max-w-full items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-5",
                statusSurfaceClasses("caution"),
              )}
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="min-w-0">
                  {plan.oneLotRisk > plan.maxRiskDollars
                    ? `1-lot minimum (${plan.boardLotSize.toLocaleString("en-US")} sh) risks ${hideMoney ? PLANNER_MASKED_MONEY : fmtCash(plan.oneLotRisk, plan.currencyPrefix)} — exceeds ${plan.riskPct}% budget on this account; increase capital or wait for a tighter entry.`
                    : `1-lot minimum (${plan.boardLotSize.toLocaleString("en-US")} sh, ${hideMoney ? PLANNER_MASKED_MONEY : fmtCash(plan.lotCost ?? 0, plan.currencyPrefix)}) exceeds available capital on this account — increase capital or wait for a tighter entry.`}
                </p>
                {hkexRecoveryActions.length > 0 ? (
                  <div
                    role="group"
                    aria-label="1-click HKEX board-lot recovery"
                    className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                  >
                    {hkexRecoveryActions.map((action) => (
                      <button
                        key={action.testId}
                        type="button"
                        data-testid={action.testId}
                        onClick={() => {
                          if (action.kind === "sma20") {
                            handleAnchorSelect("sma20");
                          } else if (action.kind === "risk2") {
                            handleRiskChange(2);
                          } else {
                            handlePresetSelect(action.amount);
                          }
                        }}
                        className="al-chip-btn max-w-full min-w-0 px-2.5 py-1 text-[11px]"
                      >
                        <span className="truncate">{action.label}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* 4-Point Anti-FOMO Pre-Trade Guardrail Strip */}
          <div
            data-testid="trade-planner-guardrails"
            className="grid min-w-0 max-w-full gap-2 sm:grid-cols-2 lg:grid-cols-4"
          >
            {plan.guardrails.map((check) => (
              <div
                key={check.id}
                data-testid={`guardrail-${check.id}`}
                data-status={check.status}
                className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="truncate text-[11px] font-semibold"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {check.label}
                  </span>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                      statusSurfaceClasses(check.status),
                    )}
                  >
                    <GuardrailIcon status={check.status} />
                    <span>{statusBadgeLabel(check.status)}</span>
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-xs font-bold tabular-nums text-foreground">
                  {check.detail}
                </div>
              </div>
            ))}
          </div>

          {/* Structured Set-and-Forget Order Ticket Table */}
          <div className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#0f172a]">
            <div
              className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
              style={{ borderColor: "var(--al-outline)" }}
            >
              <div>
                <div className="al-eyebrow">Set-and-Forget Order Ticket</div>
                <h3 className="mt-0.5 text-sm font-bold text-foreground">
                  {consensusSignal === "BEARISH"
                    ? "Defensive Reference Math (Avoid Long Until Turn)"
                    : "Limit Entry, Hard Stop & Scaled Profit Targets"}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                <span style={{ color: "var(--al-on-surface-muted)" }}>
                  Risk / Share:
                </span>
                <span className="font-mono font-bold text-foreground">
                  {plan.isEntryInvalid
                    ? "—"
                    : fmtPrice(plan.riskPerShare, plan.currencyPrefix)}
                </span>
                {plan.isCapitalCapped ? (
                  <Pill variant="gray">100% cash cap</Pill>
                ) : null}
              </div>
            </div>

            {/* Mobile Stacked Order Leg Cards (< sm) */}
            <div
              data-testid="trade-planner-mobile-cards"
              className="divide-y sm:hidden"
              style={{ borderColor: "var(--al-outline)" }}
            >
              {/* 1. Limit Entry */}
              <div
                data-testid="mobile-order-leg-entry"
                className="space-y-1.5 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <Pill variant="gray">Limit Entry</Pill>
                  <span className="font-mono font-bold tabular-nums text-foreground">
                    <AnimatedNumber
                      value={plan.entryPrice}
                      format={(v) => fmtPrice(v, plan.currencyPrefix)}
                    />
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono font-semibold tabular-nums text-foreground">
                  <span>{renderAnimatedPositionSize(plan)}</span>
                  <span>
                    Capital:{" "}
                    {hideMoney ? (
                      PLANNER_MASKED_MONEY
                    ) : (
                      <AnimatedNumber
                        value={plan.positionCost}
                        format={(v) =>
                          formatAnimatedCash(
                            plan.positionCost,
                            v,
                            plan.currencyPrefix,
                          )
                        }
                      />
                    )}
                  </span>
                </div>
                <div
                  className="text-[11px] leading-4"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Selected anchor ({plan.anchorLabel})
                </div>
              </div>

              {/* 2. Hard Stop-Loss */}
              <div
                data-testid="mobile-order-leg-stop"
                className="space-y-1.5 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <Pill variant="red">Hard Stop-Loss</Pill>
                  <span className="font-mono font-bold tabular-nums text-foreground">
                    {fmtPrice(plan.stopPrice, plan.currencyPrefix)}{" "}
                    {!plan.isEntryInvalid ? (
                      <span
                        className="font-semibold"
                        style={{ color: "var(--al-red-fg)" }}
                      >
                        (-{plan.stopPct.toFixed(1)}%)
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-foreground">100% exit</span>
                  <span
                    className="font-mono font-bold tabular-nums"
                    style={{ color: "var(--al-red-fg)" }}
                  >
                    Max Loss:{" "}
                    {hideMoney ? (
                      PLANNER_MASKED_MONEY
                    ) : (
                      <>
                        -
                        <AnimatedNumber
                          value={plan.actualMaxLoss}
                          format={(v) =>
                            formatAnimatedCash(
                              plan.actualMaxLoss,
                              v,
                              plan.currencyPrefix,
                            )
                          }
                        />
                      </>
                    )}{" "}
                    (-
                    <AnimatedNumber
                      value={plan.actualRiskPct}
                      format={(v) => `${v.toFixed(1)}%`}
                    />
                    )
                  </span>
                </div>
                <div
                  className="text-[11px] leading-4"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Sleep-safe thesis invalidation · {plan.stopBasisLabel}
                </div>
              </div>

              {/* 3. Target 1 (Base) */}
              <div
                data-testid="mobile-order-leg-target1"
                className="space-y-1.5 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <Pill variant="green">Target 1 (Base)</Pill>
                  <span className="font-mono font-bold tabular-nums text-foreground">
                    {fmtPrice(plan.baseTarget, plan.currencyPrefix)}{" "}
                    <span
                      className="font-semibold"
                      style={{ color: "var(--al-green-fg)" }}
                    >
                      (+{plan.basePct.toFixed(1)}%)
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-foreground">
                    Trim 50% / Move stop to BE
                  </span>
                  <span
                    className="font-mono font-bold tabular-nums"
                    style={{
                      color: plan.isEntryInvalid
                        ? "var(--al-on-surface-muted)"
                        : "var(--al-green-fg)",
                    }}
                  >
                    {plan.isEntryInvalid ? (
                      "—"
                    ) : (
                      <>
                        {hideMoney ? (
                          PLANNER_MASKED_MONEY
                        ) : (
                          <>
                            +
                            <AnimatedNumber
                              value={plan.rewardBase}
                              format={(v) =>
                                formatAnimatedCash(
                                  plan.rewardBase,
                                  v,
                                  plan.currencyPrefix,
                                )
                              }
                            />
                          </>
                        )}{" "}
                        (
                        <AnimatedNumber
                          value={plan.rrBase}
                          format={(v) => `${v.toFixed(1)}:1 R`}
                        />
                        )
                      </>
                    )}
                  </span>
                </div>
                <div
                  className="text-[11px] leading-4"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Key technical resistance
                </div>
              </div>

              {/* 4. Target 2 (Bull) */}
              <div
                data-testid="mobile-order-leg-target2"
                className="space-y-1.5 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <Pill variant="green">Target 2 (Bull)</Pill>
                  <span className="font-mono font-bold tabular-nums text-foreground">
                    {fmtPrice(plan.bullExtTarget, plan.currencyPrefix)}{" "}
                    <span
                      className="font-semibold"
                      style={{ color: "var(--al-green-fg)" }}
                    >
                      (+{plan.bullPct.toFixed(1)}%)
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-foreground">Exit remaining 50%</span>
                  <span
                    className="font-mono font-bold tabular-nums"
                    style={{
                      color: plan.isEntryInvalid
                        ? "var(--al-on-surface-muted)"
                        : "var(--al-green-fg)",
                    }}
                  >
                    {plan.isEntryInvalid ? (
                      "—"
                    ) : (
                      <>
                        {hideMoney ? (
                          PLANNER_MASKED_MONEY
                        ) : (
                          <>
                            +
                            <AnimatedNumber
                              value={plan.rewardBull}
                              format={(v) =>
                                formatAnimatedCash(
                                  plan.rewardBull,
                                  v,
                                  plan.currencyPrefix,
                                )
                              }
                            />
                          </>
                        )}{" "}
                        (
                        <AnimatedNumber
                          value={plan.rrBull}
                          format={(v) => `${v.toFixed(1)}:1 R`}
                        />
                        )
                      </>
                    )}
                  </span>
                </div>
                <div
                  className="text-[11px] leading-4"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Breakout upside extension
                </div>
              </div>
            </div>

            {/* Desktop Order Ticket Table (>= sm) */}
            <div className="hidden overflow-x-auto sm:block">
              <table
                data-testid="trade-planner-order-table"
                className="w-full min-w-[600px] border-collapse text-left text-xs"
              >
                <thead>
                  <tr
                    className="border-b text-[11px] uppercase tracking-wider"
                    style={{
                      borderColor: "var(--al-outline)",
                      color: "var(--al-on-surface-muted)",
                    }}
                  >
                    <th className="px-4 py-2.5 font-semibold">Order Leg</th>
                    <th className="px-3 py-2.5 font-semibold">Price</th>
                    <th className="px-3 py-2.5 font-semibold">Size / Allocation</th>
                    <th className="px-3 py-2.5 font-semibold">Risk / Reward Impact</th>
                    <th className="px-4 py-2.5 font-semibold">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
                  {/* 1. Limit Entry */}
                  <tr data-testid="order-leg-entry" className="align-middle">
                    <td className="px-4 py-3">
                      <Pill variant="gray">Limit Entry</Pill>
                    </td>
                    <td className="px-3 py-3 font-mono font-bold tabular-nums text-foreground">
                      <AnimatedNumber
                        value={plan.entryPrice}
                        format={(v) => fmtPrice(v, plan.currencyPrefix)}
                      />
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums text-foreground">
                      {renderAnimatedPositionSize(plan)}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums text-foreground">
                      Capital:{" "}
                      {hideMoney ? (
                        PLANNER_MASKED_MONEY
                      ) : (
                        <AnimatedNumber
                          value={plan.positionCost}
                          format={(v) =>
                            formatAnimatedCash(
                              plan.positionCost,
                              v,
                              plan.currencyPrefix,
                            )
                          }
                        />
                      )}
                    </td>
                    <td
                      className="px-4 py-3 leading-5"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Selected anchor ({plan.anchorLabel})
                    </td>
                  </tr>

                  {/* 2. Hard Stop-Loss */}
                  <tr data-testid="order-leg-stop" className="align-middle">
                    <td className="px-4 py-3">
                      <Pill variant="red">Hard Stop-Loss</Pill>
                    </td>
                    <td className="px-3 py-3 font-mono font-bold tabular-nums text-foreground">
                      {fmtPrice(plan.stopPrice, plan.currencyPrefix)}{" "}
                      {!plan.isEntryInvalid ? (
                        <span
                          className="font-semibold"
                          style={{ color: "var(--al-red-fg)" }}
                        >
                          (-{plan.stopPct.toFixed(1)}%)
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 font-medium text-foreground">
                      100% exit
                    </td>
                    <td
                      className="px-3 py-3 font-mono font-bold tabular-nums"
                      style={{ color: "var(--al-red-fg)" }}
                    >
                      Max Loss:{" "}
                      {hideMoney ? (
                        PLANNER_MASKED_MONEY
                      ) : (
                        <>
                          -
                          <AnimatedNumber
                            value={plan.actualMaxLoss}
                            format={(v) =>
                              formatAnimatedCash(
                                plan.actualMaxLoss,
                                v,
                                plan.currencyPrefix,
                              )
                            }
                          />
                        </>
                      )}{" "}
                      (-
                      <AnimatedNumber
                        value={plan.actualRiskPct}
                        format={(v) => `${v.toFixed(1)}%`}
                      />
                      )
                    </td>
                    <td
                      className="px-4 py-3 leading-5"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Sleep-safe thesis invalidation · {plan.stopBasisLabel}
                    </td>
                  </tr>

                  {/* 3. Target 1 (Base) */}
                  <tr data-testid="order-leg-target1" className="align-middle">
                    <td className="px-4 py-3">
                      <Pill variant="green">Target 1 (Base)</Pill>
                    </td>
                    <td className="px-3 py-3 font-mono font-bold tabular-nums text-foreground">
                      {fmtPrice(plan.baseTarget, plan.currencyPrefix)}{" "}
                      <span
                        className="font-semibold"
                        style={{ color: "var(--al-green-fg)" }}
                      >
                        (+{plan.basePct.toFixed(1)}%)
                      </span>
                    </td>
                    <td className="px-3 py-3 font-medium text-foreground">
                      Trim 50% / Move stop to BE
                    </td>
                    <td
                      className="px-3 py-3 font-mono font-bold tabular-nums"
                      style={{
                        color: plan.isEntryInvalid
                          ? "var(--al-on-surface-muted)"
                          : "var(--al-green-fg)",
                      }}
                    >
                      {plan.isEntryInvalid ? (
                        "—"
                      ) : (
                        <>
                          {hideMoney ? (
                            PLANNER_MASKED_MONEY
                          ) : (
                            <>
                              +
                              <AnimatedNumber
                                value={plan.rewardBase}
                                format={(v) =>
                                  formatAnimatedCash(
                                    plan.rewardBase,
                                    v,
                                    plan.currencyPrefix,
                                  )
                                }
                              />
                            </>
                          )}{" "}
                          (
                          <AnimatedNumber
                            value={plan.rrBase}
                            format={(v) => `${v.toFixed(1)}:1 R`}
                          />
                          )
                        </>
                      )}
                    </td>
                    <td
                      className="px-4 py-3 leading-5"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Key technical resistance
                    </td>
                  </tr>

                  {/* 4. Target 2 (Bull) */}
                  <tr data-testid="order-leg-target2" className="align-middle">
                    <td className="px-4 py-3">
                      <Pill variant="green">Target 2 (Bull)</Pill>
                    </td>
                    <td className="px-3 py-3 font-mono font-bold tabular-nums text-foreground">
                      {fmtPrice(plan.bullExtTarget, plan.currencyPrefix)}{" "}
                      <span
                        className="font-semibold"
                        style={{ color: "var(--al-green-fg)" }}
                      >
                        (+{plan.bullPct.toFixed(1)}%)
                      </span>
                    </td>
                    <td className="px-3 py-3 font-medium text-foreground">
                      Exit remaining 50%
                    </td>
                    <td
                      className="px-3 py-3 font-mono font-bold tabular-nums"
                      style={{
                        color: plan.isEntryInvalid
                          ? "var(--al-on-surface-muted)"
                          : "var(--al-green-fg)",
                      }}
                    >
                      {plan.isEntryInvalid ? (
                        "—"
                      ) : (
                        <>
                          {hideMoney ? (
                            PLANNER_MASKED_MONEY
                          ) : (
                            <>
                              +
                              <AnimatedNumber
                                value={plan.rewardBull}
                                format={(v) =>
                                  formatAnimatedCash(
                                    plan.rewardBull,
                                    v,
                                    plan.currencyPrefix,
                                  )
                                }
                              />
                            </>
                          )}{" "}
                          (
                          <AnimatedNumber
                            value={plan.rrBull}
                            format={(v) => `${v.toFixed(1)}:1 R`}
                          />
                          )
                        </>
                      )}
                    </td>
                    <td
                      className="px-4 py-3 leading-5"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Breakout upside extension
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {fxEquivCaption ? (
              <div
                data-testid="planner-fx-equiv"
                className="min-w-0 max-w-full border-t px-3.5 py-2 font-mono text-[11px] leading-snug tabular-nums sm:px-4"
                style={{
                  borderColor: "var(--al-outline)",
                  color: "var(--al-on-surface-muted)",
                }}
              >
                <span className="block min-w-0 whitespace-normal break-words">
                  {fxEquivCaption}
                </span>
              </div>
            ) : null}
          </div>

          {/* HKEX Stamp Duty & US/HK Broker Fee Reality Strip */}
          {includeEstFees &&
          !plan.isEntryInvalid &&
          !plan.isBelowOneLot &&
          plan.shares > 0 &&
          feeEstimate &&
          feeAdjustedMetrics ? (
            <div
              data-testid="planner-fee-reality-strip"
              data-broker={brokerFeeProfile}
              data-market={plan.isHk ? "HKEX" : "US"}
              aria-label="Estimated execution fee reality"
              className="min-w-0 max-w-full space-y-2.5 rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-3.5 sm:p-4"
            >
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Receipt
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span className="al-eyebrow">
                    {plan.isHk
                      ? `HKEX Stamp Duty & Fee Reality · ${brokerFeeLabel}`
                      : `Execution Fee Reality · ${brokerFeeLabel}`}
                  </span>
                </div>
                <span
                  data-testid="planner-fee-caption"
                  className="min-w-0 break-words font-mono text-[11px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {plan.isHk
                    ? `Incl. 0.10% HK Stamp Duty + levies + ${brokerFeeLabel}`
                    : `${brokerFeeLabel} est. 2-way fee`}
                </span>
              </div>

              <div className="grid min-w-0 max-w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div
                  data-testid="planner-fee-roundtrip"
                  className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
                >
                  <div
                    className="text-[11px] font-semibold"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Round-Trip Fees
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
                    {hideMoney ? (
                      PLANNER_MASKED_MONEY
                    ) : (
                      <AnimatedNumber
                        value={feeEstimate.roundTripCost}
                        format={(v) => fmtPrice(v, plan.currencyPrefix)}
                      />
                    )}
                  </div>
                  <div
                    className="mt-0.5 truncate font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {`(${feeEstimate.roundTripPct.toFixed(2)}% drag)`}
                  </div>
                </div>

                <div
                  data-testid="planner-fee-breakeven"
                  className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
                >
                  <div
                    className="text-[11px] font-semibold"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    True Break-Even
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
                    <AnimatedNumber
                      value={feeAdjustedMetrics.trueBreakEvenPrice}
                      format={(v) => fmtPrice(v, plan.currencyPrefix)}
                    />
                  </div>
                  <div
                    className="mt-0.5 truncate font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {`${effectiveDirection === "SHORT" ? "-" : "+"}${fmtPrice(feeAdjustedMetrics.costPerShare, plan.currencyPrefix)}/sh vs entry`}
                  </div>
                </div>

                <div
                  data-testid="planner-fee-net-loss"
                  className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
                >
                  <div
                    className="text-[11px] font-semibold"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Net Max Loss
                  </div>
                  <div
                    className="mt-1 font-mono text-sm font-bold tabular-nums"
                    style={{ color: "var(--al-red-fg)" }}
                  >
                    {hideMoney ? (
                      PLANNER_MASKED_MONEY
                    ) : (
                      <AnimatedNumber
                        value={feeAdjustedMetrics.netMaxLoss}
                        format={(v) => `-${fmtPrice(v, plan.currencyPrefix)}`}
                      />
                    )}
                  </div>
                  <div
                    className="mt-0.5 truncate font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {hideMoney
                      ? `${PLANNER_MASKED_MONEY} fee (+${feeAdjustedMetrics.feeDragPctOfRisk.toFixed(1)}% vs planned risk)`
                      : `+${fmtPrice(feeEstimate.roundTripCost, plan.currencyPrefix)} fee (+${feeAdjustedMetrics.feeDragPctOfRisk.toFixed(1)}% vs planned risk)`}
                  </div>
                </div>

                <div
                  data-testid="planner-fee-net-rr"
                  className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
                >
                  <div
                    className="text-[11px] font-semibold"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Net R:R (Target)
                  </div>
                  <div
                    className="mt-1 font-mono text-sm font-bold tabular-nums"
                    style={{
                      color:
                        feeAdjustedMetrics.netRr != null &&
                        feeAdjustedMetrics.netRr >= 1.5
                          ? "var(--al-green-fg)"
                          : "var(--al-on-surface)",
                    }}
                  >
                    {feeAdjustedMetrics.netRr != null ? (
                      <AnimatedNumber
                        value={feeAdjustedMetrics.netRr}
                        format={(v) => `${v.toFixed(2)}:1`}
                      />
                    ) : (
                      "—"
                    )}
                  </div>
                  <div
                    className="mt-0.5 truncate font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {feeAdjustedMetrics.netProfitAtTarget != null
                      ? hideMoney
                        ? `Net ${PLANNER_MASKED_MONEY} at Target 1`
                        : `Net ${feeAdjustedMetrics.netProfitAtTarget >= 0 ? "+" : "-"}${fmtPrice(Math.abs(feeAdjustedMetrics.netProfitAtTarget), plan.currencyPrefix)} at Target 1`
                      : "After 2-way fee drag"}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Scale-Out Profit Ladder (1R / 2R / 3R) */}
          {!plan.isEntryInvalid && plan.shares > 0 && ladderRungStates.length > 0 ? (
            <div
              data-testid="planner-r-ladder"
              aria-label="Scale-out profit ladder"
              className="min-w-0 max-w-full space-y-2"
            >
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                <div className="al-eyebrow min-w-0">
                  Scale-out profit ladder (partial trims)
                </div>
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="planner-copy-bracket-btn"
                    title="Copy compact 3-line Futu / IBKR broker bracket order"
                    onClick={() => void handleCopyBracket()}
                    className="al-chip-btn al-print-hide print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-0.5 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                    style={
                      copiedBracket
                        ? {
                            backgroundColor: "var(--al-green-bg)",
                            color: "var(--al-green-fg)",
                            borderColor:
                              "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                          }
                        : undefined
                    }
                  >
                    {copiedBracket ? (
                      <>
                        <Check className="size-3 shrink-0" aria-hidden="true" />
                        <span>Bracket Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3 shrink-0" aria-hidden="true" />
                        <span>Copy Bracket</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="planner-r-ladder-arm-all-btn"
                    aria-pressed={allLadderRungsArmed}
                    data-armed={allLadderRungsArmed ? "true" : "false"}
                    title={
                      allLadderRungsArmed
                        ? "Remove all 1R–3R scale-out alerts"
                        : "Arm all 1R, 2R, and 3R scale-out alerts"
                    }
                    onClick={handleToggleAllLadderAlerts}
                    className="al-chip-btn al-print-hide print:hidden min-w-0 max-w-full shrink-0 whitespace-nowrap px-2.5 py-0.5 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                    style={
                      allLadderRungsArmed
                        ? {
                            borderColor: "var(--al-gold)",
                            backgroundColor: "var(--al-gold-container)",
                            color: "var(--al-gold)",
                          }
                        : undefined
                    }
                  >
                    {allLadderRungsArmed ? (
                      <>
                        <BellRing
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span>✓ 1R–3R Armed</span>
                      </>
                    ) : (
                      <>
                        <Bell
                          className="size-3 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden="true"
                        />
                        <span>Arm All (1R–3R)</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 min-w-0 max-w-full">
                {ladderRungStates.map(({ rung, alertId: rungAlertId, isArmed: isRungArmed, priceText: rungPriceText, netProfitInfo }) => {
                  return (
                    <div
                      key={rung.multiple}
                      data-testid={`planner-r-ladder-${rung.multiple}r`}
                      className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
                    >
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="shrink-0 font-mono text-xs font-bold text-[var(--al-gold)]">
                            {rung.label}
                          </span>
                          <span
                            className="min-w-0 truncate text-[11px] font-medium"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {rung.role}
                          </span>
                        </div>
                        <button
                          type="button"
                          data-testid={`planner-r-ladder-arm-${rung.multiple}r`}
                          aria-pressed={isRungArmed}
                          data-armed={isRungArmed ? "true" : "false"}
                          aria-label={
                            isRungArmed
                              ? `Remove ${rung.label} scale-out alert at ${rungPriceText}`
                              : `Arm ${rung.label} scale-out alert at ${rungPriceText}`
                          }
                          onClick={() => {
                            if (isRungArmed) {
                              removeLevelAlert(rungAlertId);
                            } else {
                              upsertSingleLevelAlert({
                                id: rungAlertId,
                                ticker: normalizedTicker,
                                kind: "target",
                                label: `${rung.label} ${rung.role}`,
                                price: rung.targetPrice,
                                direction: ladderAlertDirection,
                                currencyPrefix: plan.currencyPrefix,
                                armedSpot: plan.entryPrice,
                              });
                              playDeskSound("arm");
                            }
                          }}
                          className={cn(
                            "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                            !isRungArmed &&
                              "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-foreground",
                          )}
                          style={
                            isRungArmed
                              ? {
                                  backgroundColor: "var(--al-gold-container)",
                                  color: "var(--al-gold)",
                                  borderColor:
                                    "color-mix(in srgb, var(--al-gold) 40%, transparent)",
                                }
                              : undefined
                          }
                        >
                          {isRungArmed ? (
                            <span>✓ Armed</span>
                          ) : (
                            <>
                              <Bell
                                className="size-2.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>Arm</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="mt-1 flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 font-mono text-xs tabular-nums">
                        <span className="font-bold text-foreground">
                          {rungPriceText}
                        </span>
                        <span
                          className="shrink-0 font-bold"
                          style={{ color: "var(--al-green-fg)" }}
                        >
                          {hideMoney
                            ? PLANNER_MASKED_MONEY
                            : `+${plan.currencyPrefix}${Math.round(rung.profitAmount).toLocaleString("en-US")}`}
                        </span>
                      </div>
                      {netProfitInfo != null ? (
                        <div
                          data-testid={`planner-r-ladder-net-${rung.multiple}r`}
                          data-net-status={
                            netProfitInfo.netProfit <= 0 ? "wiped" : "positive"
                          }
                          className={cn(
                            "mt-1 min-w-0 break-words font-mono text-[11px] leading-4 tabular-nums",
                            netProfitInfo.netProfit <= 0
                              ? "font-semibold"
                              : "font-medium",
                          )}
                          style={{
                            color:
                              netProfitInfo.netProfit < 0
                                ? "var(--al-red-fg)"
                                : netProfitInfo.netProfit === 0
                                  ? "var(--al-amber-fg)"
                                  : "var(--al-on-surface-muted)",
                          }}
                        >
                          {hideMoney
                            ? `Net ${PLANNER_MASKED_MONEY} (fees ${PLANNER_MASKED_MONEY})`
                            : `Net ${netProfitInfo.netProfit > 0 ? "+" : netProfitInfo.netProfit < 0 ? "-" : ""}${fmtCash(netProfitInfo.netProfit, plan.currencyPrefix)} (${netProfitInfo.roundTripFees > 0 ? `fees -${fmtCash(netProfitInfo.roundTripFees, plan.currencyPrefix)}` : `fees ${plan.currencyPrefix}0`})`}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Interactive What-If Price & Scenario Simulator */}
          {!plan.isEntryInvalid && plan.shares > 0 ? (
            <WhatIfPriceSimulator
              ticker={ticker}
              currencyPrefix={plan.currencyPrefix}
              entryPrice={plan.entryPrice}
              stopPrice={
                effectiveDirection === "SHORT"
                  ? round2(plan.entryPrice + plan.riskPerShare)
                  : plan.stopPrice
              }
              shares={plan.shares}
              direction={effectiveDirection}
              accountSize={plan.accountSize}
              boardLotSize={plan.boardLotSize}
              boardLots={plan.boardLots}
            />
          ) : null}

          {/* Risk-Capped 3-Tranche Scaled Entry Planner */}
          {!plan.isEntryInvalid &&
          isPositiveFinite(plan.entryPrice) &&
          isPositiveFinite(plan.stopPrice) &&
          isPositiveFinite(plan.baseTarget) &&
          plan.maxRiskDollars > 0 &&
          plan.accountSize > 0 ? (
            <ScaledEntryTrancheCard
              ticker={ticker}
              currencyPrefix={plan.currencyPrefix}
              entryPrice={plan.entryPrice}
              stopPrice={
                effectiveDirection === "SHORT"
                  ? round2(plan.entryPrice + plan.riskPerShare)
                  : plan.stopPrice
              }
              targetPrice={
                effectiveDirection === "SHORT"
                  ? round2(
                      Math.max(
                        0.01,
                        plan.entryPrice - (plan.baseTarget - plan.entryPrice),
                      ),
                    )
                  : plan.baseTarget
              }
              maxRiskDollars={plan.maxRiskDollars}
              maxPositionDollars={plan.accountSize}
              isHkex={plan.isHk}
              boardLot={plan.boardLotSize}
              direction={effectiveDirection}
              preferredBroker={riskProfile.preferredBroker}
            />
          ) : null}

          {/* Overnight Gap-Through-Stop Stress Check (-3% / -5%) */}
          {gapStress != null ? (
            <div
              data-testid="planner-gap-stress-strip"
              data-elevated={gapStress.elevated ? "true" : "false"}
              aria-label="Overnight gap stress through stop"
              className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 text-[11px] dark:bg-[#0f172a]"
            >
              <span
                className="al-eyebrow min-w-0"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Overnight Gap Stress (through stop)
              </span>
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1 font-mono font-semibold tabular-nums">
                <span
                  data-testid="planner-gap-stress-3pct"
                  title={`Gap fill ~${fmtPrice(gapStress.gap3Price, plan.currencyPrefix)} (+${hideMoney ? PLANNER_MASKED_MONEY : fmtCash(gapStress.slippage3, plan.currencyPrefix)} slippage beyond stop)`}
                  className="min-w-0 break-words"
                  style={{ color: "var(--al-on-surface)" }}
                >
                  {hideMoney
                    ? `-3% Gap: ${PLANNER_MASKED_MONEY} (-${gapStress.pct3.toFixed(1)}%)`
                    : `-3% Gap: -${fmtCash(gapStress.loss3, plan.currencyPrefix)} (-${gapStress.pct3.toFixed(1)}%)`}
                </span>
                <span
                  data-testid="planner-gap-stress-5pct"
                  data-elevated={gapStress.elevated ? "true" : "false"}
                  title={`Gap fill ~${fmtPrice(gapStress.gap5Price, plan.currencyPrefix)} (+${hideMoney ? PLANNER_MASKED_MONEY : fmtCash(gapStress.slippage5, plan.currencyPrefix)} slippage beyond stop)`}
                  className="min-w-0 break-words"
                  style={{
                    color: gapStress.elevated
                      ? "var(--al-amber-fg)"
                      : "var(--al-on-surface)",
                  }}
                >
                  {hideMoney
                    ? `-5% Gap: ${PLANNER_MASKED_MONEY} (-${gapStress.pct5.toFixed(1)}%)`
                    : `-5% Gap: -${fmtCash(gapStress.loss5, plan.currencyPrefix)} (-${gapStress.pct5.toFixed(1)}%)`}
                </span>
              </div>
            </div>
          ) : null}

          {/* 4-Point Pre-Trade Flight Check Strip */}
          <div
            data-testid="planner-flight-check"
            data-verdict={flightCheck.verdict}
            aria-label="Pre-Trade Flight Check"
            className={cn(
              "flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2",
              flightCheck.verdict === "clear"
                ? "border-emerald-500/30 bg-emerald-50 dark:border-emerald-500/35 dark:bg-[#0d241b]"
                : "border-amber-500/35 bg-amber-50 dark:border-amber-500/40 dark:bg-[#241d0c]",
            )}
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              <span
                data-testid="planner-flight-check-verdict"
                data-verdict={flightCheck.verdict}
                className={cn(
                  "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums",
                  statusSurfaceClasses(
                    flightCheck.verdict === "clear" ? "pass" : "caution",
                  ),
                )}
              >
                {flightCheck.verdict === "clear" ? (
                  <CheckCircle2 className="size-3 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">
                  {flightCheck.verdict === "clear"
                    ? `Flight Check: ${flightCheck.passedCount}/${flightCheck.totalCount} Clear`
                    : `Flight Check: ${flightCheck.passedCount}/${flightCheck.totalCount} · ${flightCheck.cautionCount} Caution`}
                </span>
              </span>

              {hasMixedFlightChecks ? (
                <button
                  type="button"
                  data-testid="planner-flight-cautions-btn"
                  aria-pressed={effectiveCautionsOnly}
                  data-active={effectiveCautionsOnly ? "true" : "false"}
                  onClick={handleToggleFlightCautionsOnly}
                  title={
                    effectiveCautionsOnly
                      ? "Show all Flight Check items"
                      : `Show ${flaggedFlightCount} flagged ${flaggedFlightCount === 1 ? "item" : "items"} only`
                  }
                  className={cn(
                    "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    effectiveCautionsOnly
                      ? PLANNER_GOLD_ACTIVE_PILL
                      : "border-slate-300 bg-white text-slate-700 hover:border-[var(--al-gold)]/60 hover:text-slate-900 dark:border-slate-600 dark:bg-[#161e2e] dark:text-slate-200",
                  )}
                >
                  <span>{`Cautions Only (${flaggedFlightCount})`}</span>
                </button>
              ) : null}
            </div>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              {visibleFlightChecks.map((check) => {
                const prefix =
                  check.status === "pass"
                    ? "✓"
                    : check.status === "caution"
                      ? "!"
                      : "·";
                return (
                  <span
                    key={check.id}
                    data-testid={`planner-flight-check-${check.id}`}
                    data-status={check.status}
                    className={cn(
                      "inline-flex max-w-full items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold leading-4 tabular-nums",
                      flightCheckChipClasses(check.status),
                    )}
                  >
                    <span className="truncate">{`${prefix} ${check.label}`}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 pt-0.5">
            <span
              className="text-[11px]"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Math-only sizing helper — not financial advice.
            </span>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 al-print-hide print:hidden">
              <button
                type="button"
                data-testid="planner-log-journal-btn"
                onClick={handleLogToJournal}
                className="al-chip-btn al-print-hide print:hidden max-w-full px-3 py-1.5 text-xs"
                style={
                  loggedToJournal
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                      }
                    : undefined
                }
              >
                {loggedToJournal ? (
                  <span>✓ Logged to Journal</span>
                ) : (
                  <>
                    <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Log to Journal</span>
                  </>
                )}
              </button>

              {loggedToJournal || journalEntries.length > 0 ? (
                <Link
                  href="/profile#trade-journal"
                  data-testid="planner-journal-link"
                  className="inline-flex shrink-0 items-center text-xs font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  style={{ color: "var(--al-gold)" }}
                >
                  {`Journal (${journalEntries.length}) →`}
                </Link>
              ) : null}

              <button
                type="button"
                data-testid="trade-planner-arm-alerts-btn"
                aria-pressed={hasArmedAlerts}
                data-armed={hasArmedAlerts ? "true" : "false"}
                onClick={handleToggleLevelAlerts}
                className={cn(
                  "al-print-hide print:hidden inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  hasArmedAlerts
                    ? PLANNER_GOLD_ACTIVE_PILL
                    : PLANNER_INACTIVE_PILL,
                )}
              >
                {hasArmedAlerts ? (
                  <>
                    <BellRing className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{`Alerts Armed (${tickerAlerts.length})`}</span>
                  </>
                ) : (
                  <>
                    <Bell className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Arm Level Alerts</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="planner-save-note-btn"
                data-saved={savedToNote ? "true" : "false"}
                disabled={plan.isEntryInvalid}
                onClick={handleSavePlanToNote}
                title={
                  plan.isEntryInvalid
                    ? "Pick a valid entry above stop to save plan summary"
                    : `Save ${normalizedTicker || ticker} trade plan summary to private ticker note`
                }
                className={cn(
                  "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  plan.isEntryInvalid && "cursor-not-allowed opacity-50",
                )}
                style={
                  savedToNote
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                      }
                    : undefined
                }
              >
                {savedToNote ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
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

              <button
                type="button"
                data-testid="planner-ask-chat-btn"
                onClick={handleAskChatOnPlan}
                title={`Interrogate ${normalizedTicker || ticker} trade plan levels & flight checks in Evidence Chat (privacy-safe)`}
                className="al-chip-btn al-print-hide print:hidden min-w-0 max-w-full whitespace-nowrap px-3 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              >
                <MessageSquareText
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Ask Chat on Plan</span>
              </button>

              <button
                type="button"
                data-testid="planner-copy-ticket-btn"
                onClick={() => void handleCopyTradeTicket()}
                className="al-chip-btn al-print-hide print:hidden max-w-full px-3 py-1.5 text-xs"
                style={
                  copiedTicket
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                      }
                    : undefined
                }
              >
                {copiedTicket ? (
                  <span>✓ Copied ticket</span>
                ) : (
                  <>
                    <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Copy Ticket</span>
                  </>
                )}
              </button>

              {plan.shares > 0 ? (
                <button
                  type="button"
                  data-testid="planner-share-card-btn"
                  onClick={() => void handleShareCard()}
                  title="Download 1200×630 institutional PNG share card"
                  className="al-chip-btn al-print-hide print:hidden max-w-full px-3 py-1.5 text-xs"
                  style={
                    savedShareCard
                      ? {
                          backgroundColor: "var(--al-green-bg)",
                          color: "var(--al-green-fg)",
                          borderColor:
                            "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                        }
                      : undefined
                  }
                >
                  {savedShareCard ? (
                    <span>✓ Saved PNG</span>
                  ) : (
                    <>
                      <ImageDown
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span>Share Card</span>
                    </>
                  )}
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleCopyPlan}
                className="al-chip-btn max-w-full px-3 py-1.5 text-xs"
                style={
                  copied
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                      }
                    : undefined
                }
              >
                {copied ? (
                  <>
                    <Check className="size-3.5" aria-hidden="true" />
                    <span>Copied plan</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" aria-hidden="true" />
                    <span>Copy Broker Order Plan</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
