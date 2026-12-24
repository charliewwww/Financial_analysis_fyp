"use client";

import Link from "next/link";
import * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  Check,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  Flame,
  ImageDown,
  NotebookPen,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Pill, type PillVariant } from "@/components/primitives";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import * as api from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import {
  LEVEL_ALERTS_CHANGE_EVENT,
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  useLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  normalizePortfolioTicker,
  usePortfolioState,
} from "@/lib/portfolio-store";
import {
  savePersonalRiskProfile,
  usePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  buildJournalScorecardShareCardSvg,
  downloadShareCardPng,
  shareCardFilename,
} from "@/lib/share-card-export";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  TICKER_NOTE_MAX_LENGTH,
  sanitizeTickerNoteText,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  buildTradeJournalCsv,
  clearTradeJournal,
  computeAggregatedOpenPnl,
  computeEntryRealizedR,
  computeJournalDisciplineStats,
  computeOpenUnrealizedPnl,
  isTradeJournalStatus,
  removeTradeJournalEntry,
  updateTradeJournalLesson,
  updateTradeJournalStatus,
  useTradeJournal,
  type OpenUnrealizedPnl,
  type TradeJournalCurrencyPrefix,
  type TradeJournalDirection,
  type TradeJournalEntry,
  type TradeJournalStatus,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";

export type JournalFilter = "all" | "active" | "closed" | "skipped";
export type JournalCurrencyFilter = "all" | "usd" | "hkd";
export type JournalOutcomeFilter = "all" | "wins" | "losses" | "oversized";
export type JournalSortMode = "newest" | "best_r" | "worst_r" | "risk_pct";
type JournalUnifiedCurrency = "hkd" | "usd";

const JOURNAL_SORT_OPTIONS: ReadonlyArray<{
  id: JournalSortMode;
  label: string;
}> = [
  { id: "newest", label: "Newest" },
  { id: "best_r", label: "Best +R" },
  { id: "worst_r", label: "Worst -R" },
  { id: "risk_pct", label: "Risk %" },
];

export const JOURNAL_QUICK_LESSON_PRESETS = [
  {
    id: "pullback",
    label: "Waited for pullback",
    text: "Waited for pullback to key support before entry.",
  },
  {
    id: "honored_stop",
    label: "Honored hard stop",
    text: "Honored hard stop without moving risk.",
  },
  {
    id: "scaled_2r",
    label: "Scaled out at 2R",
    text: "Scaled partial profits into strength at 2R.",
  },
  {
    id: "earnings_size",
    label: "Sized for earnings",
    text: "Halved position size ahead of binary earnings.",
  },
  {
    id: "fomo_chase",
    label: "Chased — FOMO",
    text: "Chased extended breakout — wait for retest next time.",
  },
] as const;

export function hasJournalLesson(
  entry: Pick<TradeJournalEntry, "lesson">,
): boolean {
  return typeof entry.lesson === "string" && entry.lesson.trim().length > 0;
}

export interface JournalStreakStats {
  closedCount: number;
  currentStreakType: "win" | "loss" | null;
  currentStreakCount: number;
  bestWinStreak: number;
  disciplinedCount: number;
  oversizedCount: number;
  totalCount: number;
  adherencePct: number;
}

export type JournalRCurvePointStatus = "baseline" | "hit_target" | "stopped";

export interface JournalRCurvePoint {
  index: number;
  ticker: string;
  deltaR: number;
  cumulativeR: number;
  status: JournalRCurvePointStatus;
}

export interface JournalRCurveSummary {
  points: JournalRCurvePoint[];
  closedCount: number;
  netR: number;
  peakR: number;
  maxDrawdownR: number;
}

export type EdgeAutopsyKind = "strength" | "leak" | "rule";

export interface EdgeAutopsyInsight {
  id: string;
  kind: EdgeAutopsyKind;
  title: string;
  metric: string;
  prescription: string;
}

export interface JournalEdgeAutopsySummary {
  closedCount: number;
  insights: EdgeAutopsyInsight[];
  edgeGrade: "A" | "B" | "C" | "D";
  expectancyR?: number | null;
  winRatePct?: number | null;
}

export interface ManualTradeRawInput {
  ticker: string;
  direction?: TradeJournalDirection;
  shares: string | number;
  entryPrice: string | number;
  stopPrice: string | number;
  targetPrice: string | number;
  status?: TradeJournalStatus;
  lesson?: string;
  accountSize?: string | number | null;
}

export interface NormalizedManualTradeResult {
  valid: boolean;
  errors: string[];
  error: string | null;
  ticker: string;
  currencyPrefix: TradeJournalCurrencyPrefix;
  isHk: boolean;
  direction: TradeJournalDirection;
  status: TradeJournalStatus;
  shares: number | null;
  entryPrice: number | null;
  stopPrice: number | null;
  targetPrice: number | null;
  notional: number | null;
  riskPerShare: number | null;
  rewardPerShare: number | null;
  maxLoss: number | null;
  rewardTarget: number | null;
  rrRatio: number | null;
  accountSize: number | null;
  actualRiskPct: number | null;
  exceededRiskCap: boolean;
  lotSize: number | null;
  lots: number | null;
  lesson: string;
}

const MANUAL_LESSON_MAX_CHARS = 160;
const MANUAL_RISK_CAP_PCT = 1.5;

function normalizeManualTicker(raw: string): {
  ticker: string;
  currencyPrefix: TradeJournalCurrencyPrefix;
  isHk: boolean;
} | null {
  const cleaned = raw.trim().replace(/^\$/, "").toUpperCase();
  if (!cleaned) return null;

  if (/\s/.test(cleaned)) {
    const compact = cleaned.replace(/\s+/g, "");
    if (
      !/^(?:HKEX|SEHK|HKG|HK|NASDAQ|NYSE|AMEX|ARCA|BATS|US)[:.]/.test(
        compact,
      ) &&
      !/^\d{1,5}\.HKG?$/.test(compact)
    ) {
      return null;
    }
  }

  let sym = cleaned.replace(/\s+/g, "");
  let forcedHk = false;
  let forcedUs = false;

  const hkPrefixMatch = sym.match(/^(?:HKEX|SEHK|HKG|HK)[:.](.+)$/);
  if (hkPrefixMatch) {
    sym = hkPrefixMatch[1];
    forcedHk = true;
    forcedUs = false;
  }

  const usPrefixMatch = sym.match(
    /^(?:NASDAQ|NYSE|AMEX|ARCA|BATS|NMS|NYQ|US)[:.](.+)$/,
  );
  if (usPrefixMatch) {
    sym = usPrefixMatch[1];
    forcedUs = true;
    forcedHk = false;
  }

  if (sym.endsWith(".HK") || sym.endsWith(".HKG")) {
    sym = sym.replace(/\.HKG?$/, "");
    forcedHk = true;
    forcedUs = false;
  }

  if (/^\d{1,5}$/.test(sym)) {
    const num = Number.parseInt(sym, 10);
    if (!Number.isFinite(num) || num <= 0 || num > 99999) {
      return null;
    }
    const code = num > 9999 ? String(num) : String(num).padStart(4, "0");
    return {
      ticker: `${code}.HK`,
      currencyPrefix: "HK$",
      isHk: true,
    };
  }

  if (!/^[A-Z][A-Z0-9.-]{0,11}$/.test(sym)) {
    return null;
  }

  if (forcedHk && !forcedUs) {
    return {
      ticker: sym.endsWith(".HK") ? sym : `${sym}.HK`,
      currencyPrefix: "HK$",
      isHk: true,
    };
  }

  return {
    ticker: sym,
    currencyPrefix: "$",
    isHk: false,
  };
}

function parsePositiveManualNumber(
  raw: string | number | null | undefined,
): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw === "string") {
    const cleaned = raw.trim().replaceAll(",", "");
    if (!cleaned) return null;
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

/**
 * Pure smart-normalizer & risk-sizing validator for quick manual trade entries.
 * Normalizes HKEX numeric codes (`700` / `00700` / `0700.hk` -> `0700.HK`, `HK$`)
 * and US tickers (`nvda` / `US.AAPL` -> `NVDA` / `AAPL`, `$`), computes exact
 * live sizing & R-multiple metrics, and validates directional stop/target geometry.
 */
export function normalizeManualTradeInput(
  raw: ManualTradeRawInput,
): NormalizedManualTradeResult {
  const direction: TradeJournalDirection =
    raw.direction === "SHORT" ? "SHORT" : "LONG";
  const status: TradeJournalStatus = isTradeJournalStatus(raw.status)
    ? raw.status
    : "planned";
  const lesson =
    typeof raw.lesson === "string"
      ? raw.lesson.trim().slice(0, MANUAL_LESSON_MAX_CHARS).trim()
      : "";

  const normalizedTicker = normalizeManualTicker(
    typeof raw.ticker === "string" ? raw.ticker : "",
  );
  const ticker = normalizedTicker?.ticker ?? "";
  const currencyPrefix: TradeJournalCurrencyPrefix =
    normalizedTicker?.currencyPrefix ?? "$";
  const isHk = normalizedTicker?.isHk ?? false;

  const shares = parsePositiveManualNumber(raw.shares);
  const entryPrice = parsePositiveManualNumber(raw.entryPrice);
  const stopPrice = parsePositiveManualNumber(raw.stopPrice);
  const targetPrice = parsePositiveManualNumber(raw.targetPrice);
  const accountSize = parsePositiveManualNumber(raw.accountSize);

  const errors: string[] = [];

  if (!normalizedTicker) {
    errors.push(
      "Enter a valid ticker symbol (e.g. 0700.HK, 700, or NVDA).",
    );
  }
  if (shares == null) {
    errors.push("Shares must be greater than 0.");
  }
  if (entryPrice == null) {
    errors.push("Entry price must be greater than 0.");
  }
  if (stopPrice == null) {
    errors.push("Stop loss must be greater than 0.");
  }
  if (targetPrice == null) {
    errors.push("Target price must be greater than 0.");
  }

  let rawRiskPerShare: number | null = null;
  let rawRewardPerShare: number | null = null;

  if (entryPrice != null && stopPrice != null) {
    const diff =
      direction === "SHORT"
        ? stopPrice - entryPrice
        : entryPrice - stopPrice;
    if (diff > 0) {
      rawRiskPerShare = diff;
    } else if (direction === "SHORT") {
      errors.push("For SHORT trades, stop loss must be above entry price.");
    } else {
      errors.push("For LONG trades, stop loss must be below entry price.");
    }
  }

  if (entryPrice != null && targetPrice != null) {
    const diff =
      direction === "SHORT"
        ? entryPrice - targetPrice
        : targetPrice - entryPrice;
    if (diff > 0) {
      rawRewardPerShare = diff;
    } else if (direction === "SHORT") {
      errors.push("For SHORT trades, target price must be below entry price.");
    } else {
      errors.push("For LONG trades, target price must be above entry price.");
    }
  }

  const notional =
    entryPrice != null && shares != null ? round2(entryPrice * shares) : null;
  const riskPerShare =
    rawRiskPerShare != null ? round2(rawRiskPerShare) : null;
  const rewardPerShare =
    rawRewardPerShare != null ? round2(rawRewardPerShare) : null;
  const maxLoss =
    rawRiskPerShare != null && shares != null
      ? round2(rawRiskPerShare * shares)
      : null;
  const rewardTarget =
    rawRewardPerShare != null && shares != null
      ? round2(rawRewardPerShare * shares)
      : null;
  const rrRatio =
    rawRiskPerShare != null && rawRewardPerShare != null
      ? round2(rawRewardPerShare / rawRiskPerShare)
      : null;

  const actualRiskPct =
    accountSize != null && maxLoss != null
      ? round2((maxLoss / accountSize) * 100)
      : null;
  const exceededRiskCap =
    actualRiskPct != null && actualRiskPct > MANUAL_RISK_CAP_PCT;

  const lotSize = isHk && ticker ? getHkexBoardLotSize(ticker) : null;
  const lots =
    lotSize != null &&
    shares != null &&
    Number.isInteger(shares) &&
    shares >= lotSize &&
    shares % lotSize === 0
      ? shares / lotSize
      : null;

  return {
    valid: errors.length === 0,
    errors,
    error: errors[0] ?? null,
    ticker,
    currencyPrefix,
    isHk,
    direction,
    status,
    shares,
    entryPrice: entryPrice != null ? round2(entryPrice) : null,
    stopPrice: stopPrice != null ? round2(stopPrice) : null,
    targetPrice: targetPrice != null ? round2(targetPrice) : null,
    notional,
    riskPerShare,
    rewardPerShare,
    maxLoss,
    rewardTarget,
    rrRatio,
    accountSize,
    actualRiskPct,
    exceededRiskCap,
    lotSize,
    lots,
    lesson,
  };
}

export interface TradeJournalBriefOptions {
  /** All entries in the active currency scope (used for discipline KPIs; defaults to `entries`). */
  currencyScopedEntries?: readonly TradeJournalEntry[];
  /** Active currency scope filter (defaults to `"all"`). */
  currencyFilter?: JournalCurrencyFilter;
  /** Active status filter (defaults to `"all"`). */
  statusFilter?: JournalFilter;
  /** Optional live quotes map/record to enrich Open rows with unrealized P&L & live R-Multiple. */
  livePricesByTicker?:
    | ReadonlyMap<string, number>
    | Readonly<Record<string, number>>;
  /** Optional date override for deterministic ISO YYYY-MM-DD stamping (defaults to `new Date()`). */
  now?: Date;
  /** When true, masks dollar Notional, Max Risk, and Open P&L values with `[Hidden]` while preserving prices, shares, R-multiples, % metrics, and lessons. */
  hideMoney?: boolean;
}

const CURRENCY_SCOPE_LABELS: Record<JournalCurrencyFilter, string> = {
  all: "All Currencies",
  usd: "USD ($)",
  hkd: "HKD (HK$)",
};

const STATUS_FILTER_LABELS: Record<JournalFilter, string> = {
  all: "All",
  active: "Active (Planned/Open)",
  closed: "Closed",
  skipped: "Skipped",
};

const STATUS_DISPLAY_LABELS: Record<TradeJournalStatus, string> = {
  planned: "Planned",
  open: "Open",
  hit_target: "Hit Target",
  stopped: "Stopped",
  skipped: "Skipped",
};

const JOURNAL_FX_CACHE_TTL_MS = 10 * 60 * 1000;

interface JournalFxCacheEntry {
  rate: number;
  fetchedAt: number;
}

let journalFxCache: JournalFxCacheEntry | null = null;

/** Clear the in-memory USD/HKD FX rate cache (primarily for isolated tests). */
export function clearTradeJournalFxCache(): void {
  journalFxCache = null;
}

function readFreshJournalFxRate(): number | null {
  if (!journalFxCache) return null;
  if (Date.now() - journalFxCache.fetchedAt > JOURNAL_FX_CACHE_TTL_MS) {
    journalFxCache = null;
    return null;
  }
  return journalFxCache.rate;
}

function isHkdEntry(entry: TradeJournalEntry): boolean {
  return (
    entry.currencyPrefix === "HK$" ||
    entry.ticker.trim().toUpperCase().endsWith(".HK")
  );
}

function matchesCurrencyFilter(
  entry: TradeJournalEntry,
  currencyFilter: JournalCurrencyFilter,
): boolean {
  if (currencyFilter === "all") return true;
  if (currencyFilter === "hkd") return isHkdEntry(entry);
  return !isHkdEntry(entry);
}

const STATUS_OPTIONS: ReadonlyArray<{
  value: TradeJournalStatus;
  label: string;
}> = [
  { value: "planned", label: "Planned" },
  { value: "open", label: "Open" },
  { value: "hit_target", label: "Hit Target" },
  { value: "stopped", label: "Stopped" },
  { value: "skipped", label: "Skipped" },
];

function fmtPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtCash(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const abs = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  return `${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function fmtRiskPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  if (Math.abs(value * 10 - Math.round(value * 10)) >= 0.01) {
    return value.toFixed(2);
  }
  return value.toFixed(1);
}

function fmtPct(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function fmtSignedMoney(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  if (rounded === 0) return `${prefix}0.00`;
  const sign = rounded > 0 ? "+" : "-";
  const abs = Math.abs(rounded).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${prefix}${abs}`;
}

function fmtSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function fmtSignedR(value: number): string {
  if (!Number.isFinite(value)) return "0.0R";
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  if (rounded === 0) return "0.0R";
  const sign = rounded > 0 ? "+" : "-";
  const abs = Math.abs(rounded);
  const formatted =
    Math.abs(abs * 10 - Math.round(abs * 10)) >= 0.01
      ? abs.toFixed(2)
      : abs.toFixed(1);
  return `${sign}${formatted}R`;
}

function fmtSignedR2(value: number): string {
  if (!Number.isFinite(value)) return "0.00R";
  const rounded = round2(value);
  if (rounded === 0) return "0.00R";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(2)}R`;
}

function livePnlPillStyle(pnlAmount: number): React.CSSProperties {
  if (pnlAmount > 0) {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
      borderColor: "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
    };
  }
  if (pnlAmount < 0) {
    return {
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
      borderColor: "color-mix(in srgb, var(--al-bearish) 30%, transparent)",
    };
  }
  return {
    backgroundColor: "var(--al-surface-card)",
    color: "var(--al-on-surface-muted)",
    borderColor: "var(--al-outline)",
  };
}

function pnlValueColor(pnlAmount: number): string {
  if (pnlAmount > 0) return "var(--al-green-fg)";
  if (pnlAmount < 0) return "var(--al-red-fg)";
  return "var(--al-on-surface-muted)";
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function compareAscii(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function getEntryChronoTimestamp(entry: TradeJournalEntry): string {
  const maybeUpdated = (
    entry as TradeJournalEntry & { updatedAt?: string | null }
  ).updatedAt;
  if (typeof maybeUpdated === "string" && maybeUpdated.trim()) {
    return maybeUpdated;
  }
  return entry.createdAt;
}

function compareClosedEntriesChronologically(
  a: TradeJournalEntry,
  b: TradeJournalEntry,
): number {
  const stampA = getEntryChronoTimestamp(a);
  const stampB = getEntryChronoTimestamp(b);
  const timeA = stampA ? Date.parse(stampA) : Number.NaN;
  const timeB = stampB ? Date.parse(stampB) : Number.NaN;
  const hasTimeA = Number.isFinite(timeA);
  const hasTimeB = Number.isFinite(timeB);
  if (hasTimeA && hasTimeB) {
    if (timeA !== timeB) return timeA - timeB;
    return compareAscii(a.id, b.id);
  }
  if (hasTimeA !== hasTimeB) {
    return hasTimeA ? -1 : 1;
  }
  const stampCmp = compareAscii(stampA, stampB);
  if (stampCmp !== 0) return stampCmp;
  return compareAscii(a.id, b.id);
}

/**
 * Pure computation of closed outcome streaks (current win/loss streak + best win streak)
 * and per-trade risk sizing rule adherence (<= 1.5% risk vs oversized > 1.5% risk).
 * Orders closed entries chronologically oldest-to-newest consistently with the R-Curve.
 */
export function computeJournalStreakStats(
  entries: readonly TradeJournalEntry[],
): JournalStreakStats {
  const totalCount = entries.length;
  let disciplinedCount = 0;
  let oversizedCount = 0;
  const closed: TradeJournalEntry[] = [];

  for (const entry of entries) {
    if (Number.isFinite(entry.riskPct) && entry.riskPct > 1.5) {
      oversizedCount += 1;
    } else {
      disciplinedCount += 1;
    }
    if (entry.status === "hit_target" || entry.status === "stopped") {
      closed.push(entry);
    }
  }

  closed.sort(compareClosedEntriesChronologically);

  let bestWinStreak = 0;
  let runningWins = 0;
  for (const entry of closed) {
    if (entry.status === "hit_target") {
      runningWins += 1;
      if (runningWins > bestWinStreak) {
        bestWinStreak = runningWins;
      }
    } else {
      runningWins = 0;
    }
  }

  let currentStreakType: "win" | "loss" | null = null;
  let currentStreakCount = 0;
  if (closed.length > 0) {
    const latestStatus = closed[closed.length - 1].status;
    currentStreakType = latestStatus === "hit_target" ? "win" : "loss";
    for (let i = closed.length - 1; i >= 0; i -= 1) {
      if (closed[i].status === latestStatus) {
        currentStreakCount += 1;
      } else {
        break;
      }
    }
  }

  const adherencePct =
    totalCount > 0 ? Math.round((disciplinedCount / totalCount) * 100) : 100;

  return {
    closedCount: closed.length,
    currentStreakType,
    currentStreakCount,
    bestWinStreak,
    disciplinedCount,
    oversizedCount,
    totalCount,
    adherencePct,
  };
}

/**
 * Pure computation of the chronological cumulative realized R-multiple equity curve
 * across closed trades (`hit_target` + `stopped`).
 */
export function buildJournalCumulativeRSeries(
  entries: readonly TradeJournalEntry[],
): JournalRCurveSummary {
  const closedWithR: Array<{
    entry: TradeJournalEntry & { status: "hit_target" | "stopped" };
    realizedR: number;
  }> = [];

  for (const entry of entries) {
    if (entry.status !== "hit_target" && entry.status !== "stopped") continue;
    const realizedR = computeEntryRealizedR(entry);
    if (realizedR == null || !Number.isFinite(realizedR)) continue;
    closedWithR.push({
      entry: entry as TradeJournalEntry & { status: "hit_target" | "stopped" },
      realizedR: round2(realizedR),
    });
  }

  closedWithR.sort((a, b) =>
    compareClosedEntriesChronologically(a.entry, b.entry),
  );

  const points: JournalRCurvePoint[] = [
    {
      index: 0,
      ticker: "Start",
      deltaR: 0,
      cumulativeR: 0,
      status: "baseline",
    },
  ];

  let runningR = 0;
  let peakR = 0;
  let maxDrawdownR = 0;

  for (let i = 0; i < closedWithR.length; i += 1) {
    const { entry, realizedR } = closedWithR[i];
    runningR = round2(runningR + realizedR);
    if (runningR > peakR) {
      peakR = runningR;
    }
    const drawdown = round2(runningR - peakR);
    if (drawdown < maxDrawdownR) {
      maxDrawdownR = drawdown;
    }
    points.push({
      index: i + 1,
      ticker: entry.ticker,
      deltaR: realizedR,
      cumulativeR: runningR,
      status: entry.status,
    });
  }

  return {
    points,
    closedCount: closedWithR.length,
    netR: runningR,
    peakR,
    maxDrawdownR,
  };
}

interface ClosedBucketStats {
  count: number;
  wins: number;
  winRatePct: number;
  avgR: number;
  netR: number;
}

function summarizeClosedBucket(
  bucket: ReadonlyArray<{ entry: TradeJournalEntry; realizedR: number }>,
): ClosedBucketStats {
  const count = bucket.length;
  if (count === 0) {
    return { count: 0, wins: 0, winRatePct: 0, avgR: 0, netR: 0 };
  }
  let wins = 0;
  let rSum = 0;
  for (const item of bucket) {
    if (item.entry.status === "hit_target") wins += 1;
    rSum += item.realizedR;
  }
  const winRatePct =
    Math.round(((wins / count) * 100 + Number.EPSILON) * 10) / 10;
  return {
    count,
    wins,
    winRatePct,
    avgR: round2(rSum / count),
    netR: round2(rSum),
  };
}

const EDGE_AUTOPSY_TAG_LABELS: Record<EdgeAutopsyKind, string> = {
  strength: "EDGE",
  leak: "LEAK",
  rule: "RULE",
};

/**
 * Pure personal coaching engine that diagnoses where the trader builds edge vs
 * leaks R across closed journal trades (`hit_target` / `stopped`) and returns
 * up to 3 high-signal Weekly Edge Prescriptions plus a Discipline Grade (A-D).
 * Returns `null` when fewer than 2 closed trades have realized R.
 */
export function computeJournalEdgeAutopsy(
  entries: readonly TradeJournalEntry[],
): JournalEdgeAutopsySummary | null {
  const closed: Array<{ entry: TradeJournalEntry; realizedR: number }> = [];
  for (const entry of entries) {
    if (entry.status !== "hit_target" && entry.status !== "stopped") continue;
    const realizedR = computeEntryRealizedR(entry);
    if (realizedR == null || !Number.isFinite(realizedR)) continue;
    closed.push({ entry, realizedR: round2(realizedR) });
  }

  if (closed.length < 2) return null;

  const stats = computeJournalDisciplineStats(entries);
  const expectancyR = stats.expectancyR ?? 0;
  const withDefinedStopPct = stats.withDefinedStopPct ?? 0;
  const avgPlannedRr = stats.avgPlannedRr;

  let edgeGrade: "A" | "B" | "C" | "D";
  if (expectancyR >= 0.8 && withDefinedStopPct === 100) {
    edgeGrade = "A";
  } else if (expectancyR >= 0.25) {
    edgeGrade = "B";
  } else if (expectancyR >= 0) {
    edgeGrade = "C";
  } else {
    edgeGrade = "D";
  }

  const candidates: Array<{ priority: number; insight: EdgeAutopsyInsight }> = [];

  // 1. Market Edge (HKEX vs US)
  const hkClosed = closed.filter((item) => isHkdEntry(item.entry));
  const usClosed = closed.filter((item) => !isHkdEntry(item.entry));
  if (hkClosed.length > 0 && usClosed.length > 0) {
    const hk = summarizeClosedBucket(hkClosed);
    const us = summarizeClosedBucket(usClosed);

    if (hk.avgR > 0 && us.avgR < 0) {
      candidates.push({
        priority: 95,
        insight: {
          id: "market-edge",
          kind: "leak",
          title: "US Market Leak",
          metric: `HKEX ${fmtSignedR(hk.avgR)} (${fmtPct(hk.winRatePct)}%) vs US ${fmtSignedR(us.avgR)} (${fmtPct(us.winRatePct)}%)`,
          prescription: "Cut US size by 50% and focus on HKEX A-setups.",
        },
      });
    } else if (us.avgR > 0 && hk.avgR < 0) {
      candidates.push({
        priority: 95,
        insight: {
          id: "market-edge",
          kind: "leak",
          title: "HKEX Market Leak",
          metric: `US ${fmtSignedR(us.avgR)} (${fmtPct(us.winRatePct)}%) vs HKEX ${fmtSignedR(hk.avgR)} (${fmtPct(hk.winRatePct)}%)`,
          prescription: "Cut HKEX size by 50% and lean into your US edge.",
        },
      });
    } else if (hk.avgR < 0 && us.avgR === 0) {
      candidates.push({
        priority: 95,
        insight: {
          id: "market-edge",
          kind: "leak",
          title: "HKEX Market Leak",
          metric: `HKEX ${fmtSignedR(hk.avgR)} (${fmtPct(hk.winRatePct)}%) vs US ${fmtSignedR(us.avgR)} (${fmtPct(us.winRatePct)}%)`,
          prescription: "Cut HKEX size by 50% until stops stabilize.",
        },
      });
    } else if (us.avgR < 0 && hk.avgR === 0) {
      candidates.push({
        priority: 95,
        insight: {
          id: "market-edge",
          kind: "leak",
          title: "US Market Leak",
          metric: `US ${fmtSignedR(us.avgR)} (${fmtPct(us.winRatePct)}%) vs HKEX ${fmtSignedR(hk.avgR)} (${fmtPct(hk.winRatePct)}%)`,
          prescription: "Cut US size by 50% until stops stabilize.",
        },
      });
    } else if (hk.avgR < 0 && us.avgR < 0) {
      candidates.push({
        priority: 95,
        insight: {
          id: "market-edge",
          kind: "leak",
          title: "Dual-Market Drawdown",
          metric: `US ${fmtSignedR(us.avgR)} (${fmtPct(us.winRatePct)}%) · HKEX ${fmtSignedR(hk.avgR)} (${fmtPct(hk.winRatePct)}%)`,
          prescription:
            "Halve risk to 0.5% across US and HKEX until expectancy recovers.",
        },
      });
    } else if (
      hk.avgR > us.avgR ||
      (hk.avgR === us.avgR && hk.winRatePct > us.winRatePct)
    ) {
      if (hk.avgR > 0) {
        candidates.push({
          priority: 55,
          insight: {
            id: "market-edge",
            kind: "strength",
            title: "HKEX Edge",
            metric: `HKEX ${fmtSignedR(hk.avgR)} (${fmtPct(hk.winRatePct)}%) vs US ${fmtSignedR(us.avgR)} (${fmtPct(us.winRatePct)}%)`,
            prescription:
              "Press HKEX setups as primary edge while refining US entries.",
          },
        });
      }
    } else if (
      us.avgR > hk.avgR ||
      (us.avgR === hk.avgR && us.winRatePct > hk.winRatePct)
    ) {
      if (us.avgR > 0) {
        candidates.push({
          priority: 55,
          insight: {
            id: "market-edge",
            kind: "strength",
            title: "US Edge",
            metric: `US ${fmtSignedR(us.avgR)} (${fmtPct(us.winRatePct)}%) vs HKEX ${fmtSignedR(hk.avgR)} (${fmtPct(hk.winRatePct)}%)`,
            prescription:
              "Prioritize US A-setups and stay selective on HKEX board lots.",
          },
        });
      }
    } else if (us.avgR > 0) {
      candidates.push({
        priority: 55,
        insight: {
          id: "market-edge",
          kind: "strength",
          title: "Dual-Market Edge",
          metric: `US ${fmtSignedR(us.avgR)} · HKEX ${fmtSignedR(hk.avgR)} (${fmtPct(us.winRatePct)}% win)`,
          prescription:
            "Keep steady risk sizing across both US and HKEX playbooks.",
        },
      });
    }
  }

  // 2. Direction Edge (LONG vs SHORT)
  const longClosed = closed.filter((item) => item.entry.direction === "LONG");
  const shortClosed = closed.filter((item) => item.entry.direction === "SHORT");
  if (longClosed.length > 0 && shortClosed.length > 0) {
    const lng = summarizeClosedBucket(longClosed);
    const sht = summarizeClosedBucket(shortClosed);

    if (lng.avgR > 0 && sht.avgR < 0) {
      candidates.push({
        priority: 85,
        insight: {
          id: "direction-edge",
          kind: "leak",
          title: "Short-Side Leak",
          metric: `LONG ${fmtSignedR(lng.avgR)} (${fmtPct(lng.winRatePct)}%) vs SHORT ${fmtSignedR(sht.avgR)} (${fmtPct(sht.winRatePct)}%)`,
          prescription:
            "Halve SHORT risk or require ≥2.5:1 R:R on bearish setups.",
        },
      });
    } else if (sht.avgR > 0 && lng.avgR < 0) {
      candidates.push({
        priority: 85,
        insight: {
          id: "direction-edge",
          kind: "leak",
          title: "Long-Side Leak",
          metric: `SHORT ${fmtSignedR(sht.avgR)} (${fmtPct(sht.winRatePct)}%) vs LONG ${fmtSignedR(lng.avgR)} (${fmtPct(lng.winRatePct)}%)`,
          prescription:
            "Halve LONG risk until uptrend entries stop getting stopped out.",
        },
      });
    } else if (sht.avgR < 0 && lng.avgR === 0) {
      candidates.push({
        priority: 85,
        insight: {
          id: "direction-edge",
          kind: "leak",
          title: "Short-Side Leak",
          metric: `LONG ${fmtSignedR(lng.avgR)} (${fmtPct(lng.winRatePct)}%) vs SHORT ${fmtSignedR(sht.avgR)} (${fmtPct(sht.winRatePct)}%)`,
          prescription:
            "Cut SHORT sizing in half until bearish edge turns positive.",
        },
      });
    } else if (lng.avgR < 0 && sht.avgR === 0) {
      candidates.push({
        priority: 85,
        insight: {
          id: "direction-edge",
          kind: "leak",
          title: "Long-Side Leak",
          metric: `SHORT ${fmtSignedR(sht.avgR)} (${fmtPct(sht.winRatePct)}%) vs LONG ${fmtSignedR(lng.avgR)} (${fmtPct(lng.winRatePct)}%)`,
          prescription:
            "Cut LONG sizing in half until bullish edge turns positive.",
        },
      });
    } else if (lng.avgR < 0 && sht.avgR < 0) {
      candidates.push({
        priority: 85,
        insight: {
          id: "direction-edge",
          kind: "leak",
          title: "Two-Way Chop Leak",
          metric: `LONG ${fmtSignedR(lng.avgR)} · SHORT ${fmtSignedR(sht.avgR)}`,
          prescription:
            "Pause counter-trend setups and trade one primary trend direction.",
        },
      });
    } else {
      const rGap = Math.abs(round2(lng.avgR - sht.avgR));
      const winGap = Math.abs(lng.winRatePct - sht.winRatePct);
      if (rGap >= 0.25 || winGap >= 15) {
        if (
          lng.avgR > sht.avgR ||
          (lng.avgR === sht.avgR && lng.winRatePct > sht.winRatePct)
        ) {
          if (lng.avgR > 0) {
            candidates.push({
              priority: 45,
              insight: {
                id: "direction-edge",
                kind: "strength",
                title: "Long-Side Edge",
                metric: `LONG ${fmtSignedR(lng.avgR)} (${fmtPct(lng.winRatePct)}%) vs SHORT ${fmtSignedR(sht.avgR)} (${fmtPct(sht.winRatePct)}%)`,
                prescription:
                  "Favor LONG continuation setups and keep SHORT entries selective.",
              },
            });
          }
        } else if (sht.avgR > 0) {
          candidates.push({
            priority: 45,
            insight: {
              id: "direction-edge",
              kind: "strength",
              title: "Short-Side Edge",
              metric: `SHORT ${fmtSignedR(sht.avgR)} (${fmtPct(sht.winRatePct)}%) vs LONG ${fmtSignedR(lng.avgR)} (${fmtPct(lng.winRatePct)}%)`,
              prescription:
                "Favor SHORT breakdown setups and raise the bar on LONG entries.",
            },
          });
        }
      }
    }
  }

  // 3. Risk Sizing Discipline (<= 1.0% vs > 1.5% risk)
  const disciplined = closed.filter(
    (item) => item.entry.riskPct > 0 && item.entry.riskPct <= 1.0,
  );
  const oversized = closed.filter((item) => item.entry.riskPct > 1.5);
  if (oversized.length > 0) {
    const overStats = summarizeClosedBucket(oversized);
    const discStats =
      disciplined.length > 0 ? summarizeClosedBucket(disciplined) : null;
    if (
      overStats.avgR < 0 ||
      (discStats != null && overStats.avgR < discStats.avgR)
    ) {
      candidates.push({
        priority: 100,
        insight: {
          id: "risk-sizing",
          kind: "leak",
          title: "Oversized Risk Leak",
          metric:
            discStats != null
              ? `>1.5% risk ${fmtSignedR(overStats.avgR)} vs ≤1.0% ${fmtSignedR(discStats.avgR)}`
              : `${overStats.count} ${overStats.count === 1 ? "trade" : "trades"} >1.5% risk · avg ${fmtSignedR(overStats.avgR)}`,
          prescription: `Trades risking >1.5% avg ${fmtSignedR(overStats.avgR)} — cap per-trade risk at 1.0%.`,
        },
      });
    } else {
      candidates.push({
        priority: 65,
        insight: {
          id: "risk-sizing",
          kind: "rule",
          title: "Cap Oversized Risk",
          metric: `${overStats.count} ${overStats.count === 1 ? "trade" : "trades"} >1.5% risk · avg ${fmtSignedR(overStats.avgR)}`,
          prescription:
            "Trim position risk back to ≤1.0% before a losing streak compounds.",
        },
      });
    }
  } else if (disciplined.length === closed.length) {
    const discStats = summarizeClosedBucket(disciplined);
    if (discStats.avgR > 0) {
      candidates.push({
        priority: 40,
        insight: {
          id: "risk-sizing",
          kind: "strength",
          title: "Sleep-Well Sizing",
          metric: `100% closed ≤1.0% risk · avg ${fmtSignedR(discStats.avgR)}`,
          prescription:
            "Keep per-trade risk capped at ≤1.0% to protect smooth compounding.",
        },
      });
    }
  }

  // 4. Asymmetry & Stop Discipline (Rule / Strength)
  if (withDefinedStopPct < 100) {
    candidates.push({
      priority: 75,
      insight: {
        id: "asymmetry-discipline",
        kind: "rule",
        title: "Enforce Hard Stops",
        metric: `${fmtPct(withDefinedStopPct)}% stops defined · Exp ${fmtSignedR(expectancyR)}`,
        prescription:
          "Set a directional hard stop on 100% of plans before taking entry.",
      },
    });
  } else if (avgPlannedRr == null) {
    candidates.push({
      priority: 75,
      insight: {
        id: "asymmetry-discipline",
        kind: "rule",
        title: "Set Explicit Targets",
        metric: `No planned R:R · Exp ${fmtSignedR(expectancyR)}`,
        prescription:
          "Define a target price (≥2.0:1 R:R) on every plan before entry.",
      },
    });
  } else if (avgPlannedRr < 2.0) {
    candidates.push({
      priority: 75,
      insight: {
        id: "asymmetry-discipline",
        kind: "rule",
        title: "Raise Minimum R:R Floor",
        metric: `Avg planned R:R ${avgPlannedRr.toFixed(1)}:1 · Exp ${fmtSignedR(expectancyR)}`,
        prescription: `Avg planned R:R ${avgPlannedRr.toFixed(1)}:1 — require ≥2.0:1 setups before entry.`,
      },
    });
  } else if (expectancyR > 0) {
    candidates.push({
      priority: 50,
      insight: {
        id: "asymmetry-discipline",
        kind: "strength",
        title: "Strong Asymmetric Edge",
        metric: `Exp ${fmtSignedR(expectancyR)} · 100% stops defined`,
        prescription: `Avg ${avgPlannedRr.toFixed(1)}:1 R:R is compounding — stay selective for ≥2.0:1 setups.`,
      },
    });
  } else {
    candidates.push({
      priority: 75,
      insight: {
        id: "asymmetry-discipline",
        kind: "rule",
        title: "Tighten Entry Trigger",
        metric: `Exp ${fmtSignedR(expectancyR)} · ${fmtPct(stats.winRatePct ?? 0)}% win · ${avgPlannedRr.toFixed(1)}:1 R:R`,
        prescription:
          "Stops & R:R are disciplined — wait for support pullback confirmation.",
      },
    });
  }

  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return compareAscii(a.insight.id, b.insight.id);
  });

  return {
    closedCount: closed.length,
    insights: candidates.slice(0, 3).map((item) => item.insight),
    edgeGrade,
    expectancyR: stats.expectancyR,
    winRatePct: stats.winRatePct,
  };
}

function canonicalizeJournalTicker(raw: string): string {
  const compact = normalizePortfolioTicker(raw).replace(/^\$/, "");
  if (!compact) return "";
  const hkMatch = compact.match(/^(\d{1,5})(?:\.HKG?)?$/);
  if (hkMatch) {
    const num = Number.parseInt(hkMatch[1], 10);
    if (!Number.isFinite(num) || num <= 0 || num > 99999) {
      return "";
    }
    const code = num > 9999 ? String(num) : String(num).padStart(4, "0");
    return `${code}.HK`;
  }
  return compact;
}

function stripAutopsyDollarAmounts(text: string): string {
  if (typeof text !== "string") return "";
  return text
    .replace(/[\r\n]+/g, " ")
    .replace(/[+-]?\s*(?:HK|US)?\$\s*\d[\d,]*(?:\.\d+)?(?:\s*[KMB])?/gi, "")
    .replace(/(?:HK|US)?\$/gi, "")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Generates a concise, privacy-safe single-line coaching lesson from a
 * `JournalEdgeAutopsySummary` for personal ticker note storage.
 * Guarantees zero raw `$`/`HK$` dollar amounts, prioritizes `"leak"` insights
 * first (falling back to the first insight), and caps output cleanly at
 * `TICKER_NOTE_MAX_LENGTH` (200 chars) with `…` truncation via `sanitizeTickerNoteText`.
 */
export function buildJournalAutopsyNoteSummary(input: {
  summary: JournalEdgeAutopsySummary;
  ticker: string;
}): string {
  const { summary } = input;
  const canonicalTicker = stripAutopsyDollarAmounts(
    canonicalizeJournalTicker(input.ticker),
  );
  const safeClosedCount =
    Number.isFinite(summary.closedCount) && summary.closedCount >= 0
      ? Math.round(summary.closedCount)
      : 0;

  const segments: string[] = [];
  if (canonicalTicker) {
    segments.push(canonicalTicker);
  }
  segments.push(`Grade ${summary.edgeGrade}`);
  segments.push(`${safeClosedCount} closed`);

  if (
    typeof summary.expectancyR === "number" &&
    Number.isFinite(summary.expectancyR)
  ) {
    segments.push(`Exp ${fmtSignedR2(summary.expectancyR)}`);
  }

  if (
    typeof summary.winRatePct === "number" &&
    Number.isFinite(summary.winRatePct)
  ) {
    const clampedWinRate = Math.max(0, Math.min(100, summary.winRatePct));
    segments.push(`${fmtPct(clampedWinRate)}% win`);
  }

  const leadInsight =
    summary.insights.find((item) => item.kind === "leak") ??
    summary.insights[0] ??
    null;

  if (leadInsight) {
    const cleanTitle = stripAutopsyDollarAmounts(leadInsight.title);
    const cleanDetail = stripAutopsyDollarAmounts(
      leadInsight.prescription || leadInsight.metric,
    );
    if (cleanTitle && cleanDetail) {
      segments.push(`${cleanTitle}: ${cleanDetail}`);
    } else if (cleanTitle) {
      segments.push(cleanTitle);
    } else if (cleanDetail) {
      segments.push(cleanDetail);
    }
  }

  const raw = `[Journal Autopsy] ${segments.join(" · ")}`
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (raw.length <= TICKER_NOTE_MAX_LENGTH) {
    return sanitizeTickerNoteText(raw);
  }

  const budget = Math.max(1, TICKER_NOTE_MAX_LENGTH - 1);
  const clipped = raw
    .slice(0, budget)
    .replace(/[\s·—:,-]+$/u, "")
    .trimEnd();
  return sanitizeTickerNoteText(`${clipped}…`);
}

/**
 * Formats a clean Markdown coaching brief from a `JournalEdgeAutopsySummary`
 * suitable for 1-click clipboard copy or weekly review notes.
 */
export function buildJournalEdgeAutopsyMarkdown(
  summary: JournalEdgeAutopsySummary,
  scopeLabel?: string,
): string {
  const trimmedScope =
    typeof scopeLabel === "string" ? scopeLabel.trim() : "";
  const heading = trimmedScope
    ? `# Personal Edge & Mistake Autopsy Coach — Grade ${summary.edgeGrade} (${trimmedScope})`
    : `# Personal Edge & Mistake Autopsy Coach — Grade ${summary.edgeGrade}`;

  const lines: string[] = [
    heading,
    "",
    `Based on ${summary.closedCount} closed trades`,
  ];

  if (summary.insights.length > 0) {
    lines.push("");
    for (const insight of summary.insights) {
      const kindLabel = EDGE_AUTOPSY_TAG_LABELS[insight.kind];
      lines.push(
        `- **[${kindLabel}] ${insight.title}** (${insight.metric}) — Prescription: ${insight.prescription}`,
      );
    }
  }

  return lines.join("\n");
}

function normalizeTicker(ticker: string): string {
  return ticker.trim().toUpperCase();
}

function canArmJournalStop(entry: TradeJournalEntry): boolean {
  return (
    (entry.status === "planned" || entry.status === "open") &&
    Number.isFinite(entry.stopPrice) &&
    entry.stopPrice > 0
  );
}

function isShortStopEntry(entry: TradeJournalEntry): boolean {
  return (
    entry.direction === "SHORT" ||
    (Number.isFinite(entry.entryPrice) &&
      entry.entryPrice > 0 &&
      entry.stopPrice > entry.entryPrice)
  );
}

function isEntryStopArmed(
  entry: TradeJournalEntry,
  alerts: readonly LevelAlertRule[],
): boolean {
  if (!Number.isFinite(entry.stopPrice) || entry.stopPrice <= 0) return false;
  const sym = normalizeTicker(entry.ticker);
  const expectedPrice = round2(entry.stopPrice);
  const expectedDirection = isShortStopEntry(entry) ? "above" : "below";
  return alerts.some(
    (rule) =>
      normalizeTicker(rule.ticker) === sym &&
      rule.kind === "stop" &&
      rule.direction === expectedDirection &&
      Math.abs(rule.price - expectedPrice) < 0.005,
  );
}

/**
 * Upserts a directional-above hard-stop alert for BEARISH / SHORT journal plans into
 * the shared level-alerts store so short stops (stop > entry) sync live with AppNav & MobileNav.
 */
function upsertShortStopAlert(params: {
  ticker: string;
  currencyPrefix: string;
  stopPrice: number;
  armedSpot: number;
}): void {
  if (typeof window === "undefined") return;
  const sym = normalizeTicker(params.ticker);
  if (!sym || !Number.isFinite(params.stopPrice) || params.stopPrice <= 0) {
    return;
  }

  const roundedStop = round2(params.stopPrice);
  const roundedSpot =
    Number.isFinite(params.armedSpot) && params.armedSpot > 0
      ? round2(params.armedSpot)
      : undefined;
  const prefix =
    params.currencyPrefix.trim() || (sym.endsWith(".HK") ? "HK$" : "$");
  const shortStopRule: LevelAlertRule = {
    id: `${sym}:stop`,
    ticker: sym,
    kind: "stop",
    label: "Short Stop",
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

function fmtLoggedDate(iso: string): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function formatSizeLabel(entry: TradeJournalEntry): string {
  if (entry.lotSize != null && entry.lots != null) {
    const lotWord = entry.lots === 1 ? "lot" : "lots";
    return `${entry.shares.toLocaleString("en-US")} sh (${entry.lots.toLocaleString("en-US")} ${lotWord})`;
  }
  return `${entry.shares.toLocaleString("en-US")} ${entry.shares === 1 ? "share" : "shares"}`;
}

function stancePillVariant(stance: string): PillVariant {
  const norm = stance.trim().toUpperCase();
  if (norm === "BULLISH") return "green";
  if (norm === "BEARISH") return "red";
  if (norm === "MIXED" || norm === "NEUTRAL") return "amber";
  return "gray";
}

function statusSelectStyle(status: TradeJournalStatus): React.CSSProperties {
  if (status === "hit_target") {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
      borderColor: "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
    };
  }
  if (status === "stopped") {
    return {
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
      borderColor: "color-mix(in srgb, var(--al-bearish) 30%, transparent)",
    };
  }
  if (status === "open") {
    return {
      backgroundColor:
        "color-mix(in srgb, var(--al-gold) 14%, var(--al-surface-card))",
      color: "var(--al-gold)",
      borderColor: "color-mix(in srgb, var(--al-gold) 42%, transparent)",
    };
  }
  if (status === "skipped") {
    return {
      backgroundColor: "var(--al-surface-card)",
      color: "var(--al-on-surface-muted)",
      borderColor: "var(--al-outline)",
    };
  }
  return {
    backgroundColor: "var(--al-surface-card)",
    color: "var(--al-on-surface)",
    borderColor: "var(--al-outline)",
  };
}

function matchesFilter(
  entry: TradeJournalEntry,
  filter: JournalFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "active") {
    return entry.status === "planned" || entry.status === "open";
  }
  if (filter === "closed") {
    return entry.status === "hit_target" || entry.status === "stopped";
  }
  return entry.status === "skipped";
}

function matchesOutcomeFilter(
  entry: TradeJournalEntry,
  outcomeFilter: JournalOutcomeFilter,
): boolean {
  if (outcomeFilter === "all") return true;
  if (outcomeFilter === "wins") return entry.status === "hit_target";
  if (outcomeFilter === "losses") return entry.status === "stopped";
  return Number.isFinite(entry.riskPct) && entry.riskPct > 1.5;
}

function matchesSearchQuery(
  entry: TradeJournalEntry,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true;
  const maybeAnchorLabel = (
    entry as TradeJournalEntry & { anchorLabel?: string | null }
  ).anchorLabel;
  const haystack = [
    entry.ticker,
    entry.lesson ?? "",
    entry.note,
    typeof maybeAnchorLabel === "string" ? maybeAnchorLabel : "",
    entry.direction,
    entry.status,
    STATUS_DISPLAY_LABELS[entry.status],
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalizedQuery);
}

function triggerCsvDownload(csv: string, filename: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return;
  }
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  }, 1000);
}

function escapeMarkdownTableCell(text: string): string {
  return text
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replaceAll("|", "\\|");
}

function lookupLivePrice(
  livePricesByTicker:
    | ReadonlyMap<string, number>
    | Readonly<Record<string, number>>
    | undefined,
  ticker: string,
): number | undefined {
  if (!livePricesByTicker) return undefined;
  const sym = normalizeTicker(ticker);
  if (livePricesByTicker instanceof Map) {
    const direct = livePricesByTicker.get(sym);
    if (typeof direct === "number" && Number.isFinite(direct)) return direct;
    for (const [k, v] of livePricesByTicker.entries()) {
      if (normalizeTicker(k) === sym && Number.isFinite(v)) return v;
    }
    return undefined;
  }
  const record = livePricesByTicker as Readonly<Record<string, number>>;
  if (typeof record[sym] === "number" && Number.isFinite(record[sym])) {
    return record[sym];
  }
  for (const [k, v] of Object.entries(record)) {
    if (normalizeTicker(k) === sym && Number.isFinite(v)) return v;
  }
  return undefined;
}

function resolveJournalEntryRMultiple(
  entry: TradeJournalEntry,
  livePricesByTicker: ReadonlyMap<string, number>,
): number | null {
  const realizedR = computeEntryRealizedR(entry);
  if (realizedR != null && Number.isFinite(realizedR)) {
    return realizedR;
  }
  if (entry.status === "open") {
    const livePrice = lookupLivePrice(livePricesByTicker, entry.ticker);
    const livePnl = computeOpenUnrealizedPnl(entry, livePrice);
    if (livePnl?.rMultiple != null && Number.isFinite(livePnl.rMultiple)) {
      return livePnl.rMultiple;
    }
  }
  return null;
}

/**
 * Pure, non-mutating sort helper for TradeJournalPanel entries.
 * - "newest": preserves original newest-first order.
 * - "best_r": descending finite R-multiple; null/non-finite R sink to bottom.
 * - "worst_r": ascending finite R-multiple; null/non-finite R sink to bottom.
 * - "risk_pct": descending finite riskPct; non-finite risk sink to bottom.
 * All ties preserve original newest-first order.
 */
export function sortTradeJournalEntries(
  entries: readonly TradeJournalEntry[],
  mode: JournalSortMode,
  resolveRMultiple: (entry: TradeJournalEntry) => number | null,
): TradeJournalEntry[] {
  if (mode === "newest" || entries.length <= 1) {
    return [...entries];
  }

  const indexed = entries.map((entry, index) => {
    const rawR =
      mode === "best_r" || mode === "worst_r"
        ? resolveRMultiple(entry)
        : null;
    const finiteR =
      typeof rawR === "number" && Number.isFinite(rawR) ? rawR : null;
    const finiteRisk =
      typeof entry.riskPct === "number" && Number.isFinite(entry.riskPct)
        ? entry.riskPct
        : null;
    return { entry, index, finiteR, finiteRisk };
  });

  indexed.sort((a, b) => {
    if (mode === "best_r") {
      if (a.finiteR === null && b.finiteR === null) return a.index - b.index;
      if (a.finiteR === null) return 1;
      if (b.finiteR === null) return -1;
      if (b.finiteR !== a.finiteR) return b.finiteR - a.finiteR;
      return a.index - b.index;
    }

    if (mode === "worst_r") {
      if (a.finiteR === null && b.finiteR === null) return a.index - b.index;
      if (a.finiteR === null) return 1;
      if (b.finiteR === null) return -1;
      if (a.finiteR !== b.finiteR) return a.finiteR - b.finiteR;
      return a.index - b.index;
    }

    if (a.finiteRisk === null && b.finiteRisk === null) {
      return a.index - b.index;
    }
    if (a.finiteRisk === null) return 1;
    if (b.finiteRisk === null) return -1;
    if (b.finiteRisk !== a.finiteRisk) return b.finiteRisk - a.finiteRisk;
    return a.index - b.index;
  });

  return indexed.map((item) => item.entry);
}

function formatEntryOutcomeCell(
  entry: TradeJournalEntry,
  livePricesByTicker?:
    | ReadonlyMap<string, number>
    | Readonly<Record<string, number>>,
  hideMoney = false,
): string {
  const realizedR = computeEntryRealizedR(entry);
  if (realizedR != null) {
    return fmtSignedR(realizedR);
  }

  if (entry.status === "open") {
    const livePrice = lookupLivePrice(livePricesByTicker, entry.ticker);
    const livePnl = computeOpenUnrealizedPnl(entry, livePrice);
    if (livePnl) {
      const pnlDisplay = hideMoney
        ? "[Hidden]"
        : fmtSignedMoney(livePnl.pnlAmount, entry.currencyPrefix);
      const parts: string[] = [
        `Live ${pnlDisplay} (${fmtSignedPct(livePnl.pnlPct)})`,
      ];
      if (livePnl.rMultiple != null) {
        parts.push(fmtSignedR(livePnl.rMultiple));
      }
      if (livePnl.nearStop) {
        parts.push("Near stop");
      } else if (livePnl.nearTarget) {
        parts.push("Near target");
      }
      return parts.join(" · ");
    }
  }

  return entry.plannedRr != null ? `${entry.plannedRr.toFixed(1)}:1 planned` : "—";
}

/**
 * Build an institutional Markdown Trade Discipline Ledger summary reflecting
 * the active currency scope, status filter, discipline KPIs, and visible entries.
 * Pure & deterministic: performs no network I/O and escapes Markdown table delimiters.
 */
export function buildTradeJournalBriefMarkdown(
  entries: readonly TradeJournalEntry[],
  options?: TradeJournalBriefOptions,
): string {
  const currencyFilter: JournalCurrencyFilter = options?.currencyFilter ?? "all";
  const statusFilter: JournalFilter = options?.statusFilter ?? "all";
  const hideMoney = options?.hideMoney === true;
  const currencyScopeLabel = CURRENCY_SCOPE_LABELS[currencyFilter];
  const statusFilterLabel = STATUS_FILTER_LABELS[statusFilter];
  const stampDate =
    options?.now instanceof Date && !Number.isNaN(options.now.getTime())
      ? options.now
      : new Date();
  const isoDate = stampDate.toISOString().slice(0, 10);

  const kpiEntries = options?.currencyScopedEntries ?? entries;
  const stats = computeJournalDisciplineStats(kpiEntries);
  const hitTargetCount = kpiEntries.filter(
    (entry) => entry.status === "hit_target",
  ).length;

  const loggedPlansValue =
    entries.length !== stats.total
      ? `${stats.total} (${stats.openCount} active · ${stats.closedCount} closed · ${entries.length} shown)`
      : `${stats.total} (${stats.openCount} active · ${stats.closedCount} closed)`;
  const definedStopValue =
    stats.withDefinedStopPct != null
      ? `${fmtPct(stats.withDefinedStopPct)}%${
          stats.avgRiskPct != null
            ? ` (Avg ${fmtRiskPct(stats.avgRiskPct)}% risk/trade)`
            : ""
        }`
      : "—";
  const avgRrValue =
    stats.avgPlannedRr != null ? `${stats.avgPlannedRr.toFixed(1)}:1` : "—";
  const winRateValue =
    stats.winRatePct != null && stats.closedCount > 0
      ? `${fmtPct(stats.winRatePct)}% (${hitTargetCount}/${stats.closedCount} hit target)`
      : "—";

  const lines: string[] = [
    `# MarketPulse Personal Trade Journal (${currencyScopeLabel} · ${statusFilterLabel} · ${isoDate})`,
    "",
    "## Discipline KPIs",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Logged Plans | ${escapeMarkdownTableCell(loggedPlansValue)} |`,
    `| Defined Stop % | ${escapeMarkdownTableCell(definedStopValue)} |`,
    `| Avg Planned R:R | ${escapeMarkdownTableCell(avgRrValue)} |`,
    `| Closed Win Rate | ${escapeMarkdownTableCell(winRateValue)} |`,
  ];

  if (
    stats.closedCount > 0 &&
    stats.expectancyR != null &&
    stats.totalRealizedR != null
  ) {
    lines.push(
      `| Realized Expectancy | ${escapeMarkdownTableCell(`${fmtSignedR(stats.expectancyR)} avg (${fmtSignedR(stats.totalRealizedR)} net)`)} |`,
    );
  }

  if (hideMoney) {
    lines.push(
      `| Dollar Sizing & P&L | [Hidden] (Privacy Mask Active) |`,
    );
  }

  const edgeAutopsy = computeJournalEdgeAutopsy(kpiEntries);
  if (edgeAutopsy) {
    lines.push(
      "",
      "### Personal Edge & Mistake Autopsy",
      "",
      `- **Discipline Grade ${edgeAutopsy.edgeGrade}** (${edgeAutopsy.closedCount} closed trades)`,
    );
    for (const insight of edgeAutopsy.insights) {
      const tag = EDGE_AUTOPSY_TAG_LABELS[insight.kind];
      lines.push(
        `- **[${tag}] ${insight.title}** (${insight.metric}) — ${insight.prescription}`,
      );
    }
  }

  lines.push("", "## Trade Entries", "");

  if (entries.length === 0) {
    lines.push("_No trade entries in current view._");
  } else {
    lines.push(
      "| Ticker | Side | Entry | Stop | Target | Size | Status | R / Outcome | Lesson |",
    );
    lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");

    for (const entry of entries) {
      const tickerCell = escapeMarkdownTableCell(entry.ticker);
      const sideCell = escapeMarkdownTableCell(entry.direction);
      const entryCell = fmtPrice(entry.entryPrice, entry.currencyPrefix);
      const stopCell = fmtPrice(entry.stopPrice, entry.currencyPrefix);
      const targetCell =
        entry.targetPrice != null
          ? fmtPrice(entry.targetPrice, entry.currencyPrefix)
          : "—";
      const sizeDisplay = hideMoney
        ? `${formatSizeLabel(entry)} · Notional [Hidden] · Risk [Hidden] (${fmtRiskPct(entry.riskPct)}%)`
        : formatSizeLabel(entry);
      const sizeCell = escapeMarkdownTableCell(sizeDisplay);
      const statusCell = STATUS_DISPLAY_LABELS[entry.status];
      const outcomeCell = escapeMarkdownTableCell(
        formatEntryOutcomeCell(entry, options?.livePricesByTicker, hideMoney),
      );
      const rawLesson =
        (typeof entry.lesson === "string" && entry.lesson.trim()) ||
        (typeof entry.note === "string" && entry.note.trim()) ||
        "";
      const lessonCell = rawLesson ? escapeMarkdownTableCell(rawLesson) : "—";

      lines.push(
        `| ${tickerCell} | ${sideCell} | ${entryCell} | ${stopCell} | ${targetCell} | ${sizeCell} | ${statusCell} | ${outcomeCell} | ${lessonCell} |`,
      );
    }
  }

  lines.push(
    "",
    "> Generated by MarketPulse · Personal Trade Plan & Discipline Ledger · Not financial advice.",
  );

  return lines.join("\n");
}

function copyWithFocusedTextareaFallback(text: string): boolean {
  if (typeof document === "undefined" || !text) return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function"
      ? document.execCommand("copy")
      : false;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

function LivePnlBadge({
  entry,
  livePrice,
  livePnl,
  hideMoney = false,
  testId,
}: {
  entry: TradeJournalEntry;
  livePrice: number;
  livePnl: OpenUnrealizedPnl;
  hideMoney?: boolean;
  testId: string;
}) {
  return (
    <span
      data-testid={testId}
      title={`Live quote ${fmtPrice(livePrice, entry.currencyPrefix)} · after-hours quotes may match entry spot`}
      className="inline-flex max-w-full flex-wrap items-center gap-x-1 gap-y-0.5 whitespace-normal rounded-xl border px-2 py-0.5 font-mono text-[10px] font-bold leading-tight tabular-nums"
      style={livePnlPillStyle(livePnl.pnlAmount)}
    >
      <span>
        Live{" "}
        {hideMoney
          ? "••••"
          : fmtSignedMoney(livePnl.pnlAmount, entry.currencyPrefix)}{" "}
        ({fmtSignedPct(livePnl.pnlPct)})
      </span>
      {livePnl.rMultiple != null ? (
        <>
          {" "}
          <span aria-hidden="true" className="opacity-60">
            ·
          </span>{" "}
          <span className="whitespace-nowrap">
            {fmtSignedR(livePnl.rMultiple)}
          </span>
        </>
      ) : null}
      {livePnl.nearStop ? (
        <>
          {" "}
          <span aria-hidden="true" className="opacity-60">
            ·
          </span>{" "}
          <span
            className="whitespace-nowrap rounded-full border px-1.5 py-px text-[9px] font-extrabold uppercase tracking-wide"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--al-bearish) 16%, var(--al-surface-card))",
              borderColor:
                "color-mix(in srgb, var(--al-bearish) 42%, transparent)",
              color: "var(--al-red-fg)",
            }}
          >
            Near stop
          </span>
        </>
      ) : livePnl.nearTarget ? (
        <>
          {" "}
          <span aria-hidden="true" className="opacity-60">
            ·
          </span>{" "}
          <span
            className="whitespace-nowrap rounded-full border px-1.5 py-px text-[9px] font-extrabold uppercase tracking-wide"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--al-bullish) 14%, var(--al-surface-card))",
              borderColor:
                "color-mix(in srgb, var(--al-bullish) 38%, transparent)",
              color: "var(--al-green-fg)",
            }}
          >
            Near target
          </span>
        </>
      ) : null}
    </span>
  );
}

function RealizedRBadge({
  realizedR,
  status,
  testId,
}: {
  realizedR: number;
  status: TradeJournalStatus;
  testId: string;
}) {
  const formatted = fmtSignedR(realizedR);
  const tooltip =
    status === "stopped"
      ? `Realized outcome: ${formatted} (hard stop honored)`
      : `Realized outcome: ${formatted} (target reached)`;

  return (
    <span
      data-testid={testId}
      title={tooltip}
      aria-label={`Realized ${formatted}`}
      className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold leading-tight tabular-nums"
      style={livePnlPillStyle(realizedR)}
    >
      {formatted}
    </span>
  );
}

function JournalArmStopButton({
  entry,
  isArmed,
  testId,
  onArm,
}: {
  entry: TradeJournalEntry;
  isArmed: boolean;
  testId: string;
  onArm: () => void;
}) {
  const directionLabel = isShortStopEntry(entry) ? "above" : "below";
  const formattedStop = fmtPrice(entry.stopPrice, entry.currencyPrefix);

  return (
    <button
      type="button"
      data-testid={testId}
      data-armed={isArmed ? "true" : "false"}
      aria-pressed={isArmed}
      onClick={onArm}
      title={
        isArmed
          ? `Hard stop alert armed at ${formattedStop} (${directionLabel})`
          : `Arm hard stop alert at ${formattedStop} (${directionLabel})`
      }
      className="al-chip-btn h-7 max-w-full shrink-0 whitespace-nowrap px-2 py-0 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
      style={
        isArmed
          ? {
              borderColor: "var(--al-gold)",
              backgroundColor:
                "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
              color: "var(--al-gold)",
            }
          : undefined
      }
    >
      {isArmed ? (
        <>
          <BellRing className="size-3 shrink-0" aria-hidden="true" />
          <span>Stop Armed</span>
        </>
      ) : (
        <>
          <Bell className="size-3 shrink-0" aria-hidden="true" />
          <span>Arm Stop</span>
        </>
      )}
    </button>
  );
}

interface JournalStatusUndoState {
  entryId: string;
  ticker: string;
  fromStatus: TradeJournalStatus;
  toStatus: TradeJournalStatus;
}

function formatQuickHitLabel(entry: TradeJournalEntry): string {
  if (
    entry.plannedRr != null &&
    Number.isFinite(entry.plannedRr) &&
    entry.plannedRr > 0
  ) {
    return `Hit +${entry.plannedRr.toFixed(1)}R`;
  }
  return "Hit Target";
}

function JournalQuickLifecycleButtons({
  entry,
  variant,
  onQuickTransition,
}: {
  entry: TradeJournalEntry;
  variant: "desktop" | "mobile";
  onQuickTransition: (
    entry: TradeJournalEntry,
    nextStatus: TradeJournalStatus,
  ) => void;
}) {
  const prefix = variant === "mobile" ? "journal-mobile" : "journal";

  if (entry.status === "planned") {
    return (
      <div
        className={cn(
          "al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1",
          variant === "mobile" && "justify-end",
        )}
      >
        <button
          type="button"
          data-testid={`${prefix}-quick-open-${entry.id}`}
          onClick={() => onQuickTransition(entry, "open")}
          title={`Mark ${entry.ticker} filled and open`}
          style={{ color: "var(--al-gold)" }}
          className="al-chip-btn al-print-hide print:hidden h-6 max-w-full shrink-0 whitespace-nowrap border-[var(--al-gold)]/45 px-1.5 py-0 text-[10px] font-semibold hover:border-[var(--al-gold)] hover:bg-[var(--al-gold)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
        >
          Fill → Open
        </button>
      </div>
    );
  }

  if (entry.status === "open") {
    const hitLabel = formatQuickHitLabel(entry);
    return (
      <div
        className={cn(
          "al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1",
          variant === "mobile" && "justify-end",
        )}
      >
        <button
          type="button"
          data-testid={`${prefix}-quick-hit-${entry.id}`}
          onClick={() => onQuickTransition(entry, "hit_target")}
          title={`Mark ${entry.ticker} as Hit Target`}
          style={{ color: "var(--al-green-fg)" }}
          className="al-chip-btn al-print-hide print:hidden h-6 max-w-full shrink-0 whitespace-nowrap px-1.5 py-0 text-[10px] font-semibold tabular-nums hover:border-[var(--al-bullish)]/45 hover:bg-[var(--al-green-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
        >
          {hitLabel}
        </button>
        <button
          type="button"
          data-testid={`${prefix}-quick-stop-${entry.id}`}
          onClick={() => onQuickTransition(entry, "stopped")}
          title={`Mark ${entry.ticker} as Stopped (-1R)`}
          style={{ color: "var(--al-red-fg)" }}
          className="al-chip-btn al-print-hide print:hidden h-6 max-w-full shrink-0 whitespace-nowrap px-1.5 py-0 text-[10px] font-semibold tabular-nums hover:border-[var(--al-bearish)]/45 hover:bg-[var(--al-red-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
        >
          Stopped -1R
        </button>
      </div>
    );
  }

  return null;
}

function JournalLessonInput({
  entryId,
  initialLesson,
  testId,
  ariaLabel,
  className,
}: {
  entryId: string;
  initialLesson: string;
  testId: string;
  ariaLabel: string;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const skipBlurRef = useRef(false);
  const value = draft ?? initialLesson;

  function commit(nextValue: string) {
    updateTradeJournalLesson(entryId, nextValue);
    setDraft(null);
  }

  return (
    <div
      className={cn(
        "flex min-w-0 max-w-full items-center gap-1.5",
        className,
      )}
    >
      <NotebookPen
        className="size-3 shrink-0 opacity-65"
        style={{ color: "var(--al-gold)" }}
        aria-hidden="true"
      />
      <input
        type="text"
        maxLength={240}
        data-testid={testId}
        aria-label={ariaLabel}
        value={value}
        placeholder="Add quick lesson (e.g. waited for 20d SMA pullback)..."
        onFocus={() => {
          skipBlurRef.current = false;
        }}
        onChange={(event) => {
          skipBlurRef.current = false;
          setDraft(event.target.value);
        }}
        onBlur={(event) => {
          if (skipBlurRef.current) {
            skipBlurRef.current = false;
            return;
          }
          if (draft !== null) {
            commit(event.currentTarget.value);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            skipBlurRef.current = true;
            commit(event.currentTarget.value);
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            skipBlurRef.current = true;
            setDraft(null);
            event.currentTarget.blur();
          }
        }}
        className="h-7 min-w-0 flex-1 rounded-lg border border-transparent bg-[var(--al-surface-card)]/60 px-2 text-[11px] text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]/75 transition-colors hover:border-[var(--al-outline)] focus:border-[var(--al-gold)]/55 focus:bg-[var(--al-surface-card)] focus:outline-none focus:ring-1 focus:ring-[var(--al-gold)]/35"
      />
    </div>
  );
}

const R_CURVE_VIEW_W = 360;
const R_CURVE_VIEW_H = 68;
const R_CURVE_PAD_X = 8;
const R_CURVE_PAD_Y = 8;

function JournalRCurveStrip({ summary }: { summary: JournalRCurveSummary }) {
  if (summary.closedCount < 2) return null;

  const plotW = R_CURVE_VIEW_W - R_CURVE_PAD_X * 2;
  const plotH = R_CURVE_VIEW_H - R_CURVE_PAD_Y * 2;
  const values = summary.points.map((pt) => pt.cumulativeR);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const isFlat = rawMax - rawMin < 1e-6;
  const yMin = isFlat ? rawMin - 1 : rawMin;
  const yMax = isFlat ? rawMax + 1 : rawMax;
  const ySpan = yMax - yMin;
  const xDenom = Math.max(1, summary.points.length - 1);

  const toX = (index: number) =>
    round2(R_CURVE_PAD_X + (index / xDenom) * plotW);
  const toY = (val: number) =>
    round2(R_CURVE_PAD_Y + ((yMax - val) / ySpan) * plotH);

  const zeroY = toY(0);
  const plottedPoints = summary.points.map((pt) => ({
    ...pt,
    x: toX(pt.index),
    y: toY(pt.cumulativeR),
  }));
  const polylinePoints = plottedPoints
    .map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`)
    .join(" ");

  return (
    <div
      data-testid="journal-r-curve"
      className="al-print-block min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-2.5"
    >
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="al-eyebrow">Cumulative R-Curve</span>
          <span
            data-testid="journal-r-curve-net"
            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold leading-tight tabular-nums"
            style={livePnlPillStyle(summary.netR)}
          >
            {fmtSignedR2(summary.netR)}
          </span>
        </div>
        <div
          data-testid="journal-r-curve-meta"
          className="min-w-0 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]"
        >
          {summary.closedCount} closed · Peak {fmtSignedR(summary.peakR)} · Max DD{" "}
          {fmtSignedR(summary.maxDrawdownR)}
        </div>
      </div>

      <svg
        role="img"
        aria-label="Cumulative realized R-multiple equity curve"
        viewBox={`0 0 ${R_CURVE_VIEW_W} ${R_CURVE_VIEW_H}`}
        className="mt-2 h-[68px] w-full overflow-visible"
      >
        <line
          x1={R_CURVE_PAD_X}
          y1={zeroY}
          x2={R_CURVE_VIEW_W - R_CURVE_PAD_X}
          y2={zeroY}
          stroke="var(--al-outline)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <polyline
          points={polylinePoints}
          fill="none"
          stroke="var(--al-gold)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {plottedPoints.slice(1).map((pt) => (
          <circle
            key={`r-curve-node-${pt.index}-${pt.ticker}`}
            cx={pt.x}
            cy={pt.y}
            r="3.2"
            fill={
              pt.status === "hit_target"
                ? "var(--al-green-fg)"
                : "var(--al-red-fg)"
            }
            stroke="var(--al-surface-elevated)"
            strokeWidth="1.25"
          >
            <title>
              {`${pt.ticker}: ${fmtSignedR2(pt.deltaR)} (Cum ${fmtSignedR2(pt.cumulativeR)})`}
            </title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

function edgeAutopsyTagStyle(kind: EdgeAutopsyKind): React.CSSProperties {
  if (kind === "strength") {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
      borderColor: "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
    };
  }
  if (kind === "leak") {
    return {
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
      borderColor: "color-mix(in srgb, var(--al-bearish) 32%, transparent)",
    };
  }
  return {
    backgroundColor: "var(--al-amber-bg)",
    color: "var(--al-amber-fg)",
    borderColor: "color-mix(in srgb, var(--al-gold) 38%, transparent)",
  };
}

function edgeGradeBadgeStyle(
  grade: JournalEdgeAutopsySummary["edgeGrade"],
): React.CSSProperties {
  if (grade === "A") {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
      borderColor: "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
    };
  }
  if (grade === "B") {
    return {
      backgroundColor: "var(--al-amber-bg)",
      color: "var(--al-amber-fg)",
      borderColor: "color-mix(in srgb, var(--al-gold) 38%, transparent)",
    };
  }
  if (grade === "D") {
    return {
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
      borderColor: "color-mix(in srgb, var(--al-bearish) 32%, transparent)",
    };
  }
  return {
    backgroundColor: "var(--al-surface-card)",
    color: "var(--al-on-surface-muted)",
    borderColor: "var(--al-outline)",
  };
}

function JournalEdgeAutopsyCard({
  summary,
  latestAnalyzedTicker,
}: {
  summary: JournalEdgeAutopsySummary;
  latestAnalyzedTicker: string | null;
}) {
  const riskProfile = usePersonalRiskProfile();
  const [copiedAutopsy, setCopiedAutopsy] = useState(false);
  const [savedLessonScopeKey, setSavedLessonScopeKey] = useState<string | null>(
    null,
  );
  const copyAutopsyTimerRef = useRef<number | null>(null);
  const saveLessonTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyAutopsyTimerRef.current !== null) {
        window.clearTimeout(copyAutopsyTimerRef.current);
        copyAutopsyTimerRef.current = null;
      }
      if (saveLessonTimerRef.current !== null) {
        window.clearTimeout(saveLessonTimerRef.current);
        saveLessonTimerRef.current = null;
      }
    };
  }, []);

  const hasLeak = summary.insights.some((insight) => insight.kind === "leak");
  const defensiveCapActive = riskProfile.defaultRiskPct <= 0.5;
  const currentSaveLessonKey =
    latestAnalyzedTicker != null
      ? `${latestAnalyzedTicker}:${summary.closedCount}:${summary.edgeGrade}`
      : null;
  const isLessonSaved =
    currentSaveLessonKey !== null &&
    savedLessonScopeKey === currentSaveLessonKey;

  async function handleCopyAutopsy() {
    const markdown = buildJournalEdgeAutopsyMarkdown(summary);
    if (!markdown) return;

    playDeskSound("tick");

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!mountedRef.current) return;
    setCopiedAutopsy(true);
    if (copyAutopsyTimerRef.current !== null) {
      window.clearTimeout(copyAutopsyTimerRef.current);
    }
    copyAutopsyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedAutopsy(false);
      }
      copyAutopsyTimerRef.current = null;
    }, 1800);
  }

  function handleSaveAutopsyLesson() {
    if (!latestAnalyzedTicker || !currentSaveLessonKey) return;
    const noteText = buildJournalAutopsyNoteSummary({
      summary,
      ticker: latestAnalyzedTicker,
    });
    if (!noteText) return;

    const saved = saveTickerNote(latestAnalyzedTicker, noteText);
    if (!saved) return;

    playDeskSound("complete");
    if (!mountedRef.current) return;

    const targetKey = currentSaveLessonKey;
    setSavedLessonScopeKey(targetKey);
    if (saveLessonTimerRef.current !== null) {
      window.clearTimeout(saveLessonTimerRef.current);
    }
    saveLessonTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedLessonScopeKey((prev) => (prev === targetKey ? null : prev));
      }
      saveLessonTimerRef.current = null;
    }, 2000);
  }

  function handleApplyDefensiveCap() {
    savePersonalRiskProfile({
      ...riskProfile,
      defaultRiskPct: 0.5,
      customized: true,
    });
    playDeskSound("complete");
  }

  return (
    <div
      data-testid="journal-edge-autopsy"
      className="al-print-block min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-3"
    >
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="al-eyebrow">
            Personal Edge &amp; Mistake Autopsy
          </span>
          <span
            data-testid="journal-edge-grade"
            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold leading-tight tabular-nums"
            style={edgeGradeBadgeStyle(summary.edgeGrade)}
          >
            Discipline Grade {summary.edgeGrade}
          </span>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span className="min-w-0 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
            {summary.closedCount} closed analyzed
          </span>

          {hasLeak ? (
            defensiveCapActive ? (
              <span
                data-testid="journal-defensive-cap-active"
                className="inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight"
                style={{
                  backgroundColor: "var(--al-green-bg)",
                  color: "var(--al-green-fg)",
                  borderColor:
                    "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                }}
              >
                <ShieldCheck className="size-3 shrink-0" aria-hidden="true" />
                <span>0.5% Defensive Cap Active</span>
              </span>
            ) : (
              <button
                type="button"
                data-testid="journal-apply-defensive-risk-btn"
                onClick={handleApplyDefensiveCap}
                title="Tighten personal default risk per trade to 0.5% across sizing tools"
                className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-[11px] font-bold leading-tight text-[#7c5a00] transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                <ShieldCheck className="size-3 shrink-0" aria-hidden="true" />
                <span>Apply 0.5% Defensive Cap</span>
              </button>
            )
          ) : null}

          {latestAnalyzedTicker != null ? (
            <button
              type="button"
              data-testid="journal-save-autopsy-note-btn"
              onClick={handleSaveAutopsyLesson}
              title={`Save privacy-safe Edge Autopsy lesson to ${latestAnalyzedTicker} Private Notebook`}
              className="al-chip-btn al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={
                isLessonSaved
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                    }
                  : undefined
              }
            >
              {isLessonSaved ? (
                <>
                  <Check className="size-3 shrink-0" aria-hidden="true" />
                  <span>Saved {latestAnalyzedTicker}</span>
                </>
              ) : (
                <>
                  <NotebookPen
                    className="size-3 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Save Lesson</span>
                </>
              )}
            </button>
          ) : null}

          <button
            type="button"
            data-testid="journal-copy-autopsy-btn"
            onClick={() => void handleCopyAutopsy()}
            title="Copy Personal Edge & Mistake Autopsy coaching brief as Markdown"
            className="al-chip-btn al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={
              copiedAutopsy
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : undefined
            }
          >
            {copiedAutopsy ? (
              <>
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3 shrink-0" aria-hidden="true" />
                <span>Copy Autopsy</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mt-2.5 grid min-w-0 max-w-full grid-cols-1 gap-2 md:grid-cols-3">
        {summary.insights.map((insight) => (
          <div
            key={insight.id}
            data-testid={`journal-autopsy-insight-${insight.id}`}
            className="flex min-w-0 max-w-full flex-col gap-1 rounded-lg border border-[var(--al-outline)]/80 bg-[var(--al-surface-card)]/75 px-3 py-2.5"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              <span
                data-testid={`journal-autopsy-tag-${insight.id}`}
                className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-px font-mono text-[9px] font-extrabold uppercase tracking-wider leading-tight"
                style={edgeAutopsyTagStyle(insight.kind)}
              >
                {EDGE_AUTOPSY_TAG_LABELS[insight.kind]}
              </span>
              <span className="min-w-0 break-words text-xs font-bold leading-snug text-[var(--al-on-surface)]">
                {insight.title}
              </span>
            </div>
            <div className="min-w-0 break-words font-mono text-[11px] font-semibold leading-snug tabular-nums text-[var(--al-on-surface)]">
              {insight.metric}
            </div>
            <p
              className="min-w-0 break-words text-[11px] leading-snug"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {insight.prescription}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function JournalStreakStrip({
  stats,
  outcomeFilter,
  onToggleOversized,
}: {
  stats: JournalStreakStats;
  outcomeFilter: JournalOutcomeFilter;
  onToggleOversized: () => void;
}) {
  if (stats.totalCount === 0) return null;
  if (stats.closedCount === 0 && stats.oversizedCount === 0) return null;

  const isOversizedActive = outcomeFilter === "oversized";

  return (
    <div
      data-testid="journal-streak-strip"
      className="al-print-block flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2.5 text-xs"
    >
      {stats.closedCount > 0 && stats.currentStreakType ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span
            data-testid="journal-current-streak"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold leading-tight tabular-nums"
            style={
              stats.currentStreakType === "win"
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : {
                    backgroundColor: "var(--al-amber-bg)",
                    color: "var(--al-amber-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 36%, transparent)",
                  }
            }
          >
            <Flame className="size-3 shrink-0" aria-hidden="true" />
            <span>
              {stats.currentStreakCount}
              {stats.currentStreakType === "win" ? "W" : "L"} Streak
            </span>
          </span>
          <span
            data-testid="journal-best-streak"
            className="inline-flex shrink-0 items-center whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Best:{" "}
            <AnimatedNumber
              value={stats.bestWinStreak}
              format={(v) => `${Math.round(v)}W`}
              className="ml-0.5 font-bold text-[var(--al-on-surface)]"
            />
          </span>
        </div>
      ) : null}

      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
        <span
          data-testid="journal-size-discipline"
          className="inline-flex min-w-0 flex-wrap items-center gap-1 font-mono text-[11px] tabular-nums"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <ShieldCheck
            className="size-3.5 shrink-0"
            style={{
              color:
                stats.oversizedCount === 0
                  ? "var(--al-green-fg)"
                  : "var(--al-amber-fg)",
            }}
            aria-hidden="true"
          />
          <span className="font-sans font-semibold text-[var(--al-on-surface)]">
            Size Discipline:
          </span>{" "}
          <span
            className="font-semibold"
            style={{
              color:
                stats.oversizedCount === 0
                  ? "var(--al-green-fg)"
                  : "var(--al-on-surface)",
            }}
          >
            {stats.disciplinedCount}/{stats.totalCount} sized ≤1.5% (
            {stats.adherencePct}%)
          </span>
        </span>

        {stats.oversizedCount > 0 ? (
          <button
            type="button"
            data-testid="journal-streak-oversized-btn"
            aria-pressed={isOversizedActive}
            data-active={isOversizedActive ? "true" : "false"}
            onClick={onToggleOversized}
            title={
              isOversizedActive
                ? "Clear oversized risk filter"
                : "Filter to oversized trades risking >1.5%"
            }
            className="al-chip-btn al-print-hide print:hidden h-6 max-w-full shrink-0 whitespace-nowrap px-2 py-0 font-mono text-[10px] font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={
              isOversizedActive
                ? {
                    backgroundColor: "var(--al-amber-bg)",
                    color: "var(--al-amber-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 45%, transparent)",
                  }
                : {
                    color: "var(--al-amber-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 32%, var(--al-outline))",
                  }
            }
          >
            {stats.oversizedCount} oversized (&gt;1.5%)
          </button>
        ) : null}
      </div>
    </div>
  );
}

interface ManualTradeFormState {
  ticker: string;
  direction: TradeJournalDirection;
  shares: string;
  entryPrice: string;
  stopPrice: string;
  targetPrice: string;
  status: TradeJournalStatus;
  lesson: string;
}

const INITIAL_MANUAL_TRADE_FORM: ManualTradeFormState = {
  ticker: "",
  direction: "LONG",
  shares: "",
  entryPrice: "",
  stopPrice: "",
  targetPrice: "",
  status: "planned",
  lesson: "",
};

const MANUAL_STATUS_OPTIONS: ReadonlyArray<{
  value: TradeJournalStatus;
  label: string;
}> = [
  { value: "planned", label: "Planned" },
  { value: "open", label: "Open" },
  { value: "hit_target", label: "Hit Target (+R)" },
  { value: "stopped", label: "Stopped (-1R)" },
];

function fmtManualRr(rr: number): string {
  if (!Number.isFinite(rr)) return "—";
  if (Math.abs(rr * 10 - Math.round(rr * 10)) >= 0.01) {
    return `${rr.toFixed(2)}:1`;
  }
  return `${rr.toFixed(1)}:1`;
}

function ManualTradeEntryModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (entry: TradeJournalEntry) => void;
}) {
  const riskProfile = usePersonalRiskProfile();
  const [form, setForm] = useState<ManualTradeFormState>(
    INITIAL_MANUAL_TRADE_FORM,
  );
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const tickerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    tickerInputRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const detectedTicker = useMemo(
    () => normalizeManualTicker(form.ticker),
    [form.ticker],
  );

  const activeAccountSize = detectedTicker?.isHk
    ? riskProfile.hkAccountHkd
    : riskProfile.usAccountUsd;

  const normalized = useMemo(
    () =>
      normalizeManualTradeInput({
        ticker: form.ticker,
        direction: form.direction,
        shares: form.shares,
        entryPrice: form.entryPrice,
        stopPrice: form.stopPrice,
        targetPrice: form.targetPrice,
        status: form.status,
        lesson: form.lesson,
        accountSize: activeAccountSize,
      }),
    [form, activeAccountSize],
  );

  const visibleError = useMemo(() => {
    if (form.ticker.trim().length > 0 && !normalized.ticker) {
      return "Enter a valid ticker symbol (e.g. 0700.HK, 700, or NVDA).";
    }
    if (form.shares.trim().length > 0 && normalized.shares == null) {
      return "Shares must be greater than 0.";
    }
    if (form.entryPrice.trim().length > 0 && normalized.entryPrice == null) {
      return "Entry price must be greater than 0.";
    }
    if (form.stopPrice.trim().length > 0 && normalized.stopPrice == null) {
      return "Stop loss must be greater than 0.";
    }
    if (form.targetPrice.trim().length > 0 && normalized.targetPrice == null) {
      return "Target price must be greater than 0.";
    }
    if (normalized.entryPrice != null && normalized.stopPrice != null) {
      if (
        normalized.direction === "LONG" &&
        normalized.stopPrice >= normalized.entryPrice
      ) {
        return "For LONG trades, stop loss must be below entry price.";
      }
      if (
        normalized.direction === "SHORT" &&
        normalized.stopPrice <= normalized.entryPrice
      ) {
        return "For SHORT trades, stop loss must be above entry price.";
      }
    }
    if (normalized.entryPrice != null && normalized.targetPrice != null) {
      if (
        normalized.direction === "LONG" &&
        normalized.targetPrice <= normalized.entryPrice
      ) {
        return "For LONG trades, target price must be above entry price.";
      }
      if (
        normalized.direction === "SHORT" &&
        normalized.targetPrice >= normalized.entryPrice
      ) {
        return "For SHORT trades, target price must be below entry price.";
      }
    }
    if (submittedAttempt && normalized.error) {
      return normalized.error;
    }
    return null;
  }, [form, normalized, submittedAttempt]);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !normalized.valid ||
      normalized.entryPrice == null ||
      normalized.stopPrice == null ||
      normalized.targetPrice == null ||
      normalized.shares == null ||
      normalized.notional == null ||
      normalized.maxLoss == null
    ) {
      setSubmittedAttempt(true);
      playDeskSound("tick");
      return;
    }

    const created = addTradeJournalEntry({
      ticker: normalized.ticker,
      currencyPrefix: normalized.currencyPrefix,
      direction: normalized.direction,
      stance: normalized.direction === "SHORT" ? "BEARISH" : "BULLISH",
      entryPrice: normalized.entryPrice,
      stopPrice: normalized.stopPrice,
      targetPrice: normalized.targetPrice,
      plannedRr: normalized.rrRatio,
      shares: Math.max(1, Math.round(normalized.shares)),
      lots: normalized.lots,
      lotSize: normalized.lotSize,
      notional: normalized.notional,
      riskAmount: normalized.maxLoss,
      riskPct: normalized.actualRiskPct ?? 0,
      note:
        normalized.lots != null
          ? `Manual log · ${normalized.lots} HKEX ${normalized.lots === 1 ? "lot" : "lots"}`
          : "Manual trade log",
      lesson: normalized.lesson || null,
      status: normalized.status,
    });

    if (normalized.lesson && created.lesson !== normalized.lesson) {
      updateTradeJournalLesson(created.id, normalized.lesson);
    }

    playDeskSound("complete");
    onSaved(created);
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[75] flex items-center justify-center overflow-x-hidden p-3 sm:p-4">
      {/* Solid translucent scrim — ZERO backdrop-blur */}
      <button
        type="button"
        aria-label="Close manual trade entry modal backdrop"
        data-testid="journal-manual-log-backdrop"
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-black/55 dark:bg-black/70"
      />

      {/* 100% solid opaque institutional modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="journal-manual-log-title"
        data-testid="journal-manual-log-modal"
        className="relative z-10 max-h-[90vh] w-[calc(100vw-24px)] max-w-lg min-w-0 overflow-x-hidden overflow-y-auto rounded-2xl border border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] shadow-2xl dark:bg-[#161e2e]"
        style={{ isolation: "isolate" }}
      >
        {/* Brushed-gold top hairline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
          }}
        />

        {/* Header */}
        <div className="flex min-w-0 items-start justify-between gap-3 border-b border-[var(--al-outline)] bg-white px-4 pb-3 pt-4 dark:bg-[#161e2e] sm:px-5">
          <div className="min-w-0">
            <div className="al-eyebrow">Quick Manual Fill Entry</div>
            <h3
              id="journal-manual-log-title"
              className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]"
            >
              Log Trade to Journal
            </h3>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Record any Futu, MooMoo, IBKR, or planned US / HKEX setup with live risk math.
            </p>
          </div>
          <button
            type="button"
            data-testid="journal-manual-close-btn"
            aria-label="Close log trade modal"
            onClick={onClose}
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#0f172a]"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="min-w-0 space-y-4 px-4 py-4 sm:px-5"
        >
          {/* Ticker + Direction */}
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="min-w-0 sm:col-span-7">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <label
                  htmlFor="journal-manual-ticker"
                  className="text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]"
                >
                  Ticker
                </label>
                {normalized.ticker ? (
                  <span
                    data-testid="journal-manual-detected-ticker"
                    className="inline-flex shrink-0 items-center rounded-md border border-[var(--al-outline)] bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--al-on-surface)] dark:bg-[#0f172a]"
                  >
                    {normalized.ticker} · {normalized.currencyPrefix}
                  </span>
                ) : null}
              </div>
              <input
                ref={tickerInputRef}
                id="journal-manual-ticker"
                data-testid="journal-manual-ticker"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. 0700.HK, 700, or NVDA"
                value={form.ticker}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, ticker: event.target.value }))
                }
                className="mt-1.5 h-9 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-slate-50 px-3 font-mono text-xs font-semibold text-[var(--al-on-surface)] placeholder:font-sans placeholder:font-normal placeholder:text-[var(--al-on-surface-muted)]/80 focus:border-[var(--al-gold)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30 dark:bg-[#0f172a] dark:focus:bg-[#0f172a]"
              />
            </div>

            <div className="min-w-0 sm:col-span-5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                Direction
              </span>
              <div
                role="group"
                aria-label="Trade direction"
                className="mt-1.5 grid min-w-0 grid-cols-2 gap-1.5"
              >
                {(["LONG", "SHORT"] as const).map((dir) => {
                  const active = form.direction === dir;
                  return (
                    <button
                      key={dir}
                      type="button"
                      data-testid={`journal-manual-direction-${dir.toLowerCase()}`}
                      aria-pressed={active}
                      onClick={() => {
                        playDeskSound("tick");
                        setForm((prev) => ({ ...prev, direction: dir }));
                      }}
                      className={cn(
                        "inline-flex h-9 min-w-0 cursor-pointer items-center justify-center rounded-lg border px-2.5 text-xs tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                        active
                          ? "border-[var(--al-gold)] bg-[#fef9eb] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 font-semibold text-slate-600 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a] dark:text-slate-300",
                      )}
                    >
                      {dir}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Shares & Entry Price */}
          <div className="grid min-w-0 grid-cols-2 gap-3">
            <div className="min-w-0">
              <label
                htmlFor="journal-manual-shares"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]"
              >
                Shares
              </label>
              <input
                id="journal-manual-shares"
                data-testid="journal-manual-shares"
                type="number"
                inputMode="decimal"
                min="1"
                step="any"
                placeholder={normalized.isHk ? "e.g. 100" : "e.g. 25"}
                value={form.shares}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, shares: event.target.value }))
                }
                className="mt-1.5 h-9 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-slate-50 px-3 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] placeholder:font-sans placeholder:font-normal placeholder:text-[var(--al-on-surface-muted)]/80 focus:border-[var(--al-gold)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30 dark:bg-[#0f172a] dark:focus:bg-[#0f172a]"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="journal-manual-entry"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]"
              >
                Entry Price
              </label>
              <div className="mt-1.5 flex h-9 w-full min-w-0 items-center rounded-lg border border-[var(--al-outline)] bg-slate-50 transition-colors focus-within:border-[var(--al-gold)] focus-within:bg-white focus-within:ring-2 focus-within:ring-[var(--al-gold)]/30 dark:bg-[#0f172a] dark:focus-within:bg-[#0f172a]">
                <span className="shrink-0 pl-2.5 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                  {normalized.currencyPrefix}
                </span>
                <input
                  id="journal-manual-entry"
                  data-testid="journal-manual-entry"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={form.entryPrice}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      entryPrice: event.target.value,
                    }))
                  }
                  className="h-full w-full min-w-0 flex-1 bg-transparent px-2 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]/80 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Stop Loss & Target Price */}
          <div className="grid min-w-0 grid-cols-2 gap-3">
            <div className="min-w-0">
              <label
                htmlFor="journal-manual-stop"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]"
              >
                Stop Loss
              </label>
              <div className="mt-1.5 flex h-9 w-full min-w-0 items-center rounded-lg border border-[var(--al-outline)] bg-slate-50 transition-colors focus-within:border-[var(--al-gold)] focus-within:bg-white focus-within:ring-2 focus-within:ring-[var(--al-gold)]/30 dark:bg-[#0f172a] dark:focus-within:bg-[#0f172a]">
                <span className="shrink-0 pl-2.5 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                  {normalized.currencyPrefix}
                </span>
                <input
                  id="journal-manual-stop"
                  data-testid="journal-manual-stop"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={form.stopPrice}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      stopPrice: event.target.value,
                    }))
                  }
                  className="h-full w-full min-w-0 flex-1 bg-transparent px-2 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]/80 focus:outline-none"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="journal-manual-target"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]"
              >
                Target Price
              </label>
              <div className="mt-1.5 flex h-9 w-full min-w-0 items-center rounded-lg border border-[var(--al-outline)] bg-slate-50 transition-colors focus-within:border-[var(--al-gold)] focus-within:bg-white focus-within:ring-2 focus-within:ring-[var(--al-gold)]/30 dark:bg-[#0f172a] dark:focus-within:bg-[#0f172a]">
                <span className="shrink-0 pl-2.5 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                  {normalized.currencyPrefix}
                </span>
                <input
                  id="journal-manual-target"
                  data-testid="journal-manual-target"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={form.targetPrice}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      targetPrice: event.target.value,
                    }))
                  }
                  className="h-full w-full min-w-0 flex-1 bg-transparent px-2 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]/80 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Status Selector */}
          <div className="min-w-0">
            <label
              htmlFor="journal-manual-status"
              className="block text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]"
            >
              Status
            </label>
            <select
              id="journal-manual-status"
              data-testid="journal-manual-status"
              value={form.status}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  status: event.target.value as TradeJournalStatus,
                }))
              }
              className="mt-1.5 h-9 w-full min-w-0 cursor-pointer rounded-lg border border-[var(--al-outline)] bg-slate-50 px-3 text-xs font-semibold text-[var(--al-on-surface)] focus:border-[var(--al-gold)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30 dark:bg-[#0f172a] dark:focus:bg-[#0f172a]"
            >
              {MANUAL_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Optional Lesson / Note */}
          <div className="min-w-0">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <label
                htmlFor="journal-manual-lesson"
                className="text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]"
              >
                Lesson / Note{" "}
                <span className="font-normal normal-case tracking-normal opacity-75">
                  (optional)
                </span>
              </label>
              <span className="font-mono text-[10px] tabular-nums text-[var(--al-on-surface-muted)]">
                {form.lesson.length}/{MANUAL_LESSON_MAX_CHARS}
              </span>
            </div>
            <input
              id="journal-manual-lesson"
              data-testid="journal-manual-lesson"
              type="text"
              maxLength={MANUAL_LESSON_MAX_CHARS}
              placeholder="e.g. Filled on Futu after 20d SMA pullback; hard stop armed"
              value={form.lesson}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  lesson: event.target.value.slice(0, MANUAL_LESSON_MAX_CHARS),
                }))
              }
              className="mt-1.5 h-9 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-slate-50 px-3 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]/80 focus:border-[var(--al-gold)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30 dark:bg-[#0f172a] dark:focus:bg-[#0f172a]"
            />
            <div
              data-testid="journal-manual-lesson-presets"
              role="group"
              aria-label="Quick post-trade lesson starters"
              className="mt-2 flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {JOURNAL_QUICK_LESSON_PRESETS.map((preset) => {
                const active = form.lesson.trim() === preset.text;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`journal-manual-lesson-preset-${preset.id}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    title={preset.text}
                    onClick={() => {
                      playDeskSound("tick");
                      setForm((prev) => ({
                        ...prev,
                        lesson:
                          prev.lesson.trim() === preset.text ? "" : preset.text,
                      }));
                    }}
                    className={cn(
                      "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      active
                        ? "border-[var(--al-gold)] bg-[#fef9eb] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] font-semibold text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Risk & R-Multiple Preview Strip */}
          <div
            data-testid="journal-manual-preview"
            className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
              <span className="al-eyebrow">Live Risk &amp; R-Multiple</span>
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                <span>
                  {normalized.isHk ? "HKEX · HK$" : "US · $"}
                </span>
                {normalized.lots != null && normalized.lotSize != null ? (
                  <span>
                    · {normalized.lots}{" "}
                    {normalized.lots === 1 ? "lot" : "lots"} ×{" "}
                    {normalized.lotSize}
                  </span>
                ) : null}
                {normalized.exceededRiskCap ? (
                  <span
                    data-testid="journal-manual-risk-cap-warning"
                    className="inline-flex items-center rounded-full border px-1.5 py-px text-[9px] font-bold uppercase tracking-wide"
                    style={{
                      backgroundColor: "var(--al-amber-bg)",
                      color: "var(--al-amber-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 42%, transparent)",
                    }}
                  >
                    &gt;1.5% cap
                  </span>
                ) : null}
              </div>
            </div>

            <div className="mt-2 grid min-w-0 grid-cols-3 gap-2">
              <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-white px-2.5 py-2 dark:bg-[#161e2e]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--al-on-surface-muted)]">
                  Max Risk
                </div>
                <div
                  className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
                  style={{
                    color:
                      normalized.maxLoss != null
                        ? "var(--al-red-fg)"
                        : "var(--al-on-surface-muted)",
                  }}
                >
                  {normalized.maxLoss != null
                    ? `-${fmtCash(normalized.maxLoss, normalized.currencyPrefix)}`
                    : "—"}
                </div>
                <div
                  className="mt-0.5 truncate font-mono text-[10px] tabular-nums"
                  style={{
                    color: normalized.exceededRiskCap
                      ? "var(--al-amber-fg)"
                      : "var(--al-on-surface-muted)",
                  }}
                >
                  {normalized.actualRiskPct != null
                    ? `${fmtRiskPct(normalized.actualRiskPct)}% acct`
                    : "Risk / trade"}
                </div>
              </div>

              <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-white px-2.5 py-2 dark:bg-[#161e2e]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--al-on-surface-muted)]">
                  Target Reward
                </div>
                <div
                  className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
                  style={{
                    color:
                      normalized.rewardTarget != null
                        ? "var(--al-green-fg)"
                        : "var(--al-on-surface-muted)",
                  }}
                >
                  {normalized.rewardTarget != null
                    ? `+${fmtCash(normalized.rewardTarget, normalized.currencyPrefix)}`
                    : "—"}
                </div>
                <div
                  className="mt-0.5 truncate font-mono text-[10px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {normalized.notional != null
                    ? fmtCash(normalized.notional, normalized.currencyPrefix)
                    : "Position size"}
                </div>
              </div>

              <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-white px-2.5 py-2 dark:bg-[#161e2e]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--al-on-surface-muted)]">
                  R:R
                </div>
                <div
                  className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
                  style={{
                    color:
                      normalized.rrRatio != null
                        ? normalized.rrRatio >= 2
                          ? "var(--al-green-fg)"
                          : "var(--al-on-surface)"
                        : "var(--al-on-surface-muted)",
                  }}
                >
                  {normalized.rrRatio != null
                    ? fmtManualRr(normalized.rrRatio)
                    : "—"}
                </div>
                <div
                  className="mt-0.5 truncate font-mono text-[10px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {normalized.riskPerShare != null
                    ? `${fmtPrice(normalized.riskPerShare, normalized.currencyPrefix)}/sh`
                    : "Per share risk"}
                </div>
              </div>
            </div>

            {visibleError ? (
              <div
                role="alert"
                data-testid="journal-manual-error"
                className="mt-2.5 flex min-w-0 items-start gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium"
                style={{
                  backgroundColor: "var(--al-red-bg)",
                  color: "var(--al-red-fg)",
                  borderColor:
                    "color-mix(in srgb, var(--al-bearish) 30%, transparent)",
                }}
              >
                <AlertTriangle
                  className="mt-0.5 size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0 break-words">{visibleError}</span>
              </div>
            ) : null}
          </div>

          {/* Actions */}
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              data-testid="journal-manual-cancel-btn"
              onClick={onClose}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-full border border-[var(--al-outline)] bg-white px-4 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e] dark:hover:bg-[#1e293b]"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="journal-manual-submit-btn"
              className="al-gold-gradient inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-5 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              style={{ color: "var(--al-gold-on)" }}
            >
              <Plus className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Save to Journal</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export function TradeJournalPanel() {
  const entries = useTradeJournal();
  const levelAlerts = useLevelAlerts();
  const portfolioState = usePortfolioState();
  const magneticKpiProps = useMagneticPointerProps<HTMLDivElement>();
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [hideMoney, setHideMoney] = useState(false);
  const [filter, setFilter] = useState<JournalFilter>("all");
  const [inBookOnly, setInBookOnly] = useState(false);
  const [withLessonOnly, setWithLessonOnly] = useState(false);
  const [currencyFilter, setCurrencyFilter] =
    useState<JournalCurrencyFilter>("all");
  const [outcomeFilter, setOutcomeFilter] =
    useState<JournalOutcomeFilter>("all");
  const [sortMode, setSortMode] = useState<JournalSortMode>("newest");
  const [searchQuery, setSearchQuery] = useState("");
  const [unifiedCurrency, setUnifiedCurrency] =
    useState<JournalUnifiedCurrency>("hkd");
  const [fxRate, setFxRate] = useState<number | null>(() =>
    readFreshJournalFxRate(),
  );
  const [livePricesByTicker, setLivePricesByTicker] = useState<
    ReadonlyMap<string, number>
  >(() => new Map());
  const [copiedBrief, setCopiedBrief] = useState(false);
  const copyBriefTimerRef = useRef<number | null>(null);
  const [savedShareCard, setSavedShareCard] = useState(false);
  const shareCardTimerRef = useRef<number | null>(null);
  const [undoState, setUndoState] = useState<JournalStatusUndoState | null>(
    null,
  );
  const undoTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyBriefTimerRef.current !== null) {
        window.clearTimeout(copyBriefTimerRef.current);
        copyBriefTimerRef.current = null;
      }
      if (shareCardTimerRef.current !== null) {
        window.clearTimeout(shareCardTimerRef.current);
        shareCardTimerRef.current = null;
      }
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
    };
  }, []);

  const openMarketsKey = useMemo(() => {
    let hasUs = false;
    let hasHk = false;
    for (const entry of entries) {
      if (entry.status !== "open") continue;
      if (isHkdEntry(entry)) {
        hasHk = true;
      } else {
        hasUs = true;
      }
    }
    if (hasUs && hasHk) return "us,hk";
    if (hasUs) return "us";
    if (hasHk) return "hk";
    return "";
  }, [entries]);

  // Lazily hydrate live quotes ONLY when at least one journal entry is Open.
  useEffect(() => {
    if (!openMarketsKey) return;
    if (typeof api.fetchMarketQuotes !== "function") return;
    const markets = openMarketsKey.split(",").filter(Boolean);
    if (markets.length === 0) return;

    let cancelled = false;
    Promise.allSettled(
      markets.map((market) =>
        Promise.resolve().then(() => api.fetchMarketQuotes(market)),
      ),
    ).then((results) => {
      if (cancelled) return;
      setLivePricesByTicker((prev) => {
        const next = new Map(prev);
        let updated = false;
        for (const result of results) {
          if (result.status !== "fulfilled" || !result.value?.rows) continue;
          for (const row of result.value.rows) {
            if (
              row &&
              typeof row.ticker === "string" &&
              typeof row.price === "number" &&
              Number.isFinite(row.price) &&
              row.price > 0
            ) {
              const key = row.ticker.trim().toUpperCase();
              if (next.get(key) !== row.price) {
                next.set(key, row.price);
                updated = true;
              }
            }
          }
        }
        return updated ? next : prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [openMarketsKey]);

  const currencyCounts = useMemo(() => {
    let usd = 0;
    let hkd = 0;
    for (const entry of entries) {
      if (isHkdEntry(entry)) {
        hkd += 1;
      } else {
        usd += 1;
      }
    }
    return { all: entries.length, usd, hkd };
  }, [entries]);

  const currencyScopedEntries = useMemo(
    () =>
      entries.filter((entry) => matchesCurrencyFilter(entry, currencyFilter)),
    [entries, currencyFilter],
  );

  const stats = useMemo(
    () => computeJournalDisciplineStats(currencyScopedEntries),
    [currencyScopedEntries],
  );

  const streakStats = useMemo(
    () => computeJournalStreakStats(currencyScopedEntries),
    [currencyScopedEntries],
  );

  const rCurve = useMemo(
    () => buildJournalCumulativeRSeries(currencyScopedEntries),
    [currencyScopedEntries],
  );

  const edgeAutopsy = useMemo(
    () => computeJournalEdgeAutopsy(currencyScopedEntries),
    [currencyScopedEntries],
  );

  const latestAnalyzedTicker = useMemo((): string | null => {
    let bestEntry: TradeJournalEntry | null = null;
    let bestTime = Number.NEGATIVE_INFINITY;

    for (const entry of currencyScopedEntries) {
      if (entry.status !== "hit_target" && entry.status !== "stopped") continue;
      const realizedR = computeEntryRealizedR(entry);
      if (realizedR == null || !Number.isFinite(realizedR)) continue;

      const stamp = getEntryChronoTimestamp(entry);
      const parsedTime = stamp ? Date.parse(stamp) : Number.NaN;
      const time = Number.isFinite(parsedTime)
        ? parsedTime
        : Number.NEGATIVE_INFINITY;

      if (bestEntry === null || time > bestTime) {
        bestEntry = entry;
        bestTime = time;
      }
    }

    if (!bestEntry) return null;
    const normalized = canonicalizeJournalTicker(bestEntry.ticker);
    return normalized || null;
  }, [currencyScopedEntries]);

  const heldTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const holding of portfolioState.holdings) {
      const canonical = canonicalizeJournalTicker(holding.ticker);
      if (canonical) {
        set.add(canonical);
      }
    }
    return set;
  }, [portfolioState.holdings]);

  const inBookJournalCount = useMemo(() => {
    if (heldTickerSet.size === 0) return 0;
    let count = 0;
    for (const entry of currencyScopedEntries) {
      const canonical = canonicalizeJournalTicker(entry.ticker);
      if (canonical && heldTickerSet.has(canonical)) {
        count += 1;
      }
    }
    return count;
  }, [currencyScopedEntries, heldTickerSet]);

  const effectiveInBookOnly = inBookOnly && inBookJournalCount > 0;

  const withLessonCount = useMemo(() => {
    let count = 0;
    for (const entry of currencyScopedEntries) {
      if (hasJournalLesson(entry)) {
        count += 1;
      }
    }
    return count;
  }, [currencyScopedEntries]);

  const effectiveWithLessonOnly = withLessonOnly && withLessonCount > 0;

  const aggregatedOpenPnl = useMemo(
    () => computeAggregatedOpenPnl(currencyScopedEntries, livePricesByTicker),
    [currencyScopedEntries, livePricesByTicker],
  );

  const hasMixedOpenCurrencies =
    currencyFilter === "all" &&
    aggregatedOpenPnl.usdPnl != null &&
    aggregatedOpenPnl.hkdPnl != null;

  // Lazily fetch USD/HKD FX ONLY when Open entries exist in BOTH USD and HKD under "All".
  useEffect(() => {
    if (!hasMixedOpenCurrencies) return;
    const cached = readFreshJournalFxRate();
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
        journalFxCache = { rate: res.rate, fetchedAt: Date.now() };
        setFxRate(res.rate);
      })
      .catch(() => {
        /* non-blocking enhancement: omit unified FX strip if endpoint is unavailable */
      });

    return () => {
      cancelled = true;
    };
  }, [hasMixedOpenCurrencies, fxRate]);

  const unifiedCombinedPnl = useMemo(() => {
    if (
      !hasMixedOpenCurrencies ||
      fxRate == null ||
      !Number.isFinite(fxRate) ||
      fxRate <= 0 ||
      aggregatedOpenPnl.usdPnl == null ||
      aggregatedOpenPnl.hkdPnl == null
    ) {
      return null;
    }
    const raw =
      unifiedCurrency === "hkd"
        ? aggregatedOpenPnl.usdPnl * fxRate + aggregatedOpenPnl.hkdPnl
        : aggregatedOpenPnl.usdPnl + aggregatedOpenPnl.hkdPnl / fxRate;
    return round2(raw);
  }, [
    hasMixedOpenCurrencies,
    fxRate,
    aggregatedOpenPnl.usdPnl,
    aggregatedOpenPnl.hkdPnl,
    unifiedCurrency,
  ]);

  const counts = useMemo(() => {
    let active = 0;
    let closed = 0;
    let skipped = 0;
    let hitTarget = 0;
    let stopped = 0;
    let oversized = 0;
    for (const entry of currencyScopedEntries) {
      if (entry.status === "planned" || entry.status === "open") {
        active += 1;
      } else if (entry.status === "hit_target") {
        closed += 1;
        hitTarget += 1;
      } else if (entry.status === "stopped") {
        closed += 1;
        stopped += 1;
      } else if (entry.status === "skipped") {
        skipped += 1;
      }
      if (Number.isFinite(entry.riskPct) && entry.riskPct > 1.5) {
        oversized += 1;
      }
    }
    return {
      all: currencyScopedEntries.length,
      active,
      closed,
      skipped,
      hitTarget,
      stopped,
      oversized,
    };
  }, [currencyScopedEntries]);

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const hasSearchOrOutcomeFilter =
    normalizedSearchQuery.length > 0 || outcomeFilter !== "all";

  const visibleEntries = useMemo(() => {
    const filtered = currencyScopedEntries.filter(
      (entry) =>
        matchesFilter(entry, filter) &&
        (!effectiveInBookOnly ||
          heldTickerSet.has(canonicalizeJournalTicker(entry.ticker))) &&
        (!effectiveWithLessonOnly || hasJournalLesson(entry)) &&
        matchesOutcomeFilter(entry, outcomeFilter) &&
        matchesSearchQuery(entry, normalizedSearchQuery),
    );
    return sortTradeJournalEntries(filtered, sortMode, (entry) =>
      resolveJournalEntryRMultiple(entry, livePricesByTicker),
    );
  }, [
    currencyScopedEntries,
    filter,
    effectiveInBookOnly,
    effectiveWithLessonOnly,
    heldTickerSet,
    outcomeFilter,
    normalizedSearchQuery,
    sortMode,
    livePricesByTicker,
  ]);

  function handleExportCsv() {
    if (currencyScopedEntries.length === 0) return;
    const csv = buildTradeJournalCsv(currencyScopedEntries);
    const stamp = new Date().toISOString().slice(0, 10);
    const scopeSuffix = currencyFilter === "all" ? "" : `-${currencyFilter}`;
    triggerCsvDownload(
      csv,
      `marketpulse-trade-journal${scopeSuffix}-${stamp}.csv`,
    );
  }

  async function handleCopyBrief() {
    if (visibleEntries.length === 0) return;
    const markdown = buildTradeJournalBriefMarkdown(visibleEntries, {
      currencyScopedEntries,
      currencyFilter,
      statusFilter: filter,
      livePricesByTicker,
      hideMoney,
    });
    if (!markdown) return;

    playDeskSound("tick");

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!mountedRef.current) return;
    setCopiedBrief(true);
    if (copyBriefTimerRef.current !== null) {
      window.clearTimeout(copyBriefTimerRef.current);
    }
    copyBriefTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedBrief(false);
      }
      copyBriefTimerRef.current = null;
    }, 2000);
  }

  function handlePrintJournal() {
    if (visibleEntries.length === 0) return;
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  async function handleShareScorecard() {
    if (rCurve.closedCount < 2) return;
    const svg = buildJournalScorecardShareCardSvg({
      edgeGrade: edgeAutopsy?.edgeGrade ?? "B",
      currencyScopeLabel,
      closedCount: rCurve.closedCount,
      hitTargetCount: counts.hitTarget,
      winRatePct: stats.winRatePct,
      expectancyR: stats.expectancyR,
      netR: rCurve.netR,
      definedStopPct: stats.withDefinedStopPct,
      avgRiskPct: stats.avgRiskPct,
      avgPlannedRr: stats.avgPlannedRr,
      peakR: rCurve.peakR,
      maxDrawdownR: rCurve.maxDrawdownR,
      insights: edgeAutopsy?.insights ?? [],
      curvePoints: rCurve.points,
    });
    const slug = currencyFilter === "all" ? "all" : currencyFilter;
    const filename = shareCardFilename("scorecard", slug);
    const ok = await downloadShareCardPng(svg, filename);
    if (!ok || !mountedRef.current) return;
    setSavedShareCard(true);
    if (shareCardTimerRef.current !== null) {
      window.clearTimeout(shareCardTimerRef.current);
    }
    shareCardTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedShareCard(false);
      }
      shareCardTimerRef.current = null;
    }, 2000);
  }

  function clearUndoBanner() {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);
  }

  function handleStatusChange(id: string, value: string) {
    if (undoState?.entryId === id) {
      clearUndoBanner();
    }
    const nextStatus = value as TradeJournalStatus;
    if (nextStatus === "hit_target") {
      playDeskSound("complete");
    } else if (nextStatus === "stopped") {
      playDeskSound("tick");
    }
    updateTradeJournalStatus(id, nextStatus);
  }

  function handleQuickStatusTransition(
    entry: TradeJournalEntry,
    nextStatus: TradeJournalStatus,
  ) {
    if (entry.status === nextStatus) return;
    if (nextStatus === "hit_target") {
      playDeskSound("complete");
    } else if (nextStatus === "stopped") {
      playDeskSound("tick");
    }
    const fromStatus = entry.status;
    updateTradeJournalStatus(entry.id, nextStatus);
    setUndoState({
      entryId: entry.id,
      ticker: entry.ticker,
      fromStatus,
      toStatus: nextStatus,
    });
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setUndoState(null);
      }
      undoTimerRef.current = null;
    }, 5000);
  }

  function handleUndoStatusTransition() {
    if (!undoState) return;
    playDeskSound("tick");
    const { entryId, fromStatus } = undoState;
    clearUndoBanner();
    updateTradeJournalStatus(entryId, fromStatus);
  }

  function handleRemoveEntry(id: string) {
    if (undoState?.entryId === id) {
      clearUndoBanner();
    }
    removeTradeJournalEntry(id);
  }

  function handleClearJournal() {
    clearUndoBanner();
    setSearchQuery("");
    setOutcomeFilter("all");
    setSortMode("newest");
    setInBookOnly(false);
    setWithLessonOnly(false);
    clearTradeJournal();
  }

  function handleSelectOutcomeFilter(next: JournalOutcomeFilter) {
    playDeskSound("tick");
    setOutcomeFilter(next);
  }

  function handleSelectSortMode(next: JournalSortMode) {
    if (next === sortMode) return;
    playDeskSound("tick");
    setSortMode(next);
  }

  function handleToggleOversizedFromStreak() {
    playDeskSound("tick");
    setOutcomeFilter((prev) => (prev === "oversized" ? "all" : "oversized"));
  }

  function handleResetSearchAndFilters() {
    playDeskSound("tick");
    setSearchQuery("");
    setOutcomeFilter("all");
    setFilter("all");
    setInBookOnly(false);
    setWithLessonOnly(false);
  }

  function handleArmEntryStop(entry: TradeJournalEntry) {
    if (!canArmJournalStop(entry)) return;
    playDeskSound("arm");
    const sym = normalizeTicker(entry.ticker);
    const prefix =
      entry.currencyPrefix.trim() || (sym.endsWith(".HK") ? "HK$" : "$");

    if (isShortStopEntry(entry)) {
      upsertShortStopAlert({
        ticker: sym,
        currencyPrefix: prefix,
        stopPrice: entry.stopPrice,
        armedSpot: entry.entryPrice,
      });
      return;
    }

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
      currencyPrefix: prefix,
      entryPrice: existingEntry?.price ?? 0,
      entryLabel: existingEntry?.label,
      stopPrice: entry.stopPrice,
      targetPrice: existingTarget?.price ?? 0,
      armedSpot: entry.entryPrice,
    });
  }

  const handleCloseManualModal = useCallback(() => {
    setIsManualModalOpen(false);
  }, []);

  const handleManualTradeSaved = useCallback(
    (created: TradeJournalEntry) => {
      setIsManualModalOpen(false);
      if (!matchesCurrencyFilter(created, currencyFilter)) {
        setCurrencyFilter("all");
      }
      if (!matchesFilter(created, filter)) {
        setFilter("all");
      }
      if (
        effectiveInBookOnly &&
        !heldTickerSet.has(canonicalizeJournalTicker(created.ticker))
      ) {
        setInBookOnly(false);
      }
      if (effectiveWithLessonOnly && !hasJournalLesson(created)) {
        setWithLessonOnly(false);
      }
      if (!matchesOutcomeFilter(created, outcomeFilter)) {
        setOutcomeFilter("all");
      }
      const query = searchQuery.trim().toLowerCase();
      if (query && !matchesSearchQuery(created, query)) {
        setSearchQuery("");
      }
    },
    [
      currencyFilter,
      filter,
      effectiveInBookOnly,
      effectiveWithLessonOnly,
      heldTickerSet,
      outcomeFilter,
      searchQuery,
    ],
  );

  const filterOptions: ReadonlyArray<{
    id: JournalFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "active", label: "Active (Planned/Open)", count: counts.active },
    { id: "closed", label: "Closed", count: counts.closed },
    { id: "skipped", label: "Skipped", count: counts.skipped },
  ];

  const currencyOptions: ReadonlyArray<{
    id: JournalCurrencyFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: currencyCounts.all },
    { id: "usd", label: "USD ($)", count: currencyCounts.usd },
    { id: "hkd", label: "HKD (HK$)", count: currencyCounts.hkd },
  ];

  const outcomeOptions: ReadonlyArray<{
    id: JournalOutcomeFilter;
    label: string;
    count: number | null;
  }> = [
    { id: "all", label: "All Outcomes", count: null },
    { id: "wins", label: "Wins (+R)", count: counts.hitTarget },
    { id: "losses", label: "Losses (-R)", count: counts.stopped },
    { id: "oversized", label: "Oversized (>1.5%)", count: counts.oversized },
  ];

  const currencyScopeLabel = CURRENCY_SCOPE_LABELS[currencyFilter];
  const statusFilterLabel = STATUS_FILTER_LABELS[filter];
  const printDateStamp = new Date().toISOString().slice(0, 10);
  const showCopiedBrief = copiedBrief && visibleEntries.length > 0;

  return (
    <section
      id="trade-journal"
      data-testid="trade-journal-panel"
      aria-label="Personal Trade Plan Journal"
      className="scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] sm:p-6 space-y-4"
    >
      {/* Print-Only Institutional Discipline Ledger Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="journal-print-masthead"
        aria-label="Personal trade plan and discipline ledger print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Personal Trade Plan &amp; Discipline Ledger
          </div>
          <span
            suppressHydrationWarning
            className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
          >
            {printDateStamp}
          </span>
        </div>
        <div className="mt-1.5 flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Currency:
            </strong>{" "}
            {currencyScopeLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Status:
            </strong>{" "}
            {statusFilterLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Entries:
            </strong>{" "}
            {visibleEntries.length}{" "}
            {visibleEntries.length === 1 ? "plan" : "plans"}
            {currencyScopedEntries.length !== visibleEntries.length
              ? ` of ${currencyScopedEntries.length}`
              : ""}
          </span>
        </div>
      </section>

      {/* Header Toolbar */}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <BookOpen
            className="mt-0.5 size-4 shrink-0"
            style={{ color: "var(--al-gold)" }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="al-eyebrow">Trade discipline ledger</div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
              Personal Trade Plan Journal
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Track planned entries, live open P&amp;L, hard stops, R:R discipline, and post-trade lessons.
            </p>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            data-testid="journal-manual-log-btn"
            onClick={() => {
              playDeskSound("tick");
              setIsManualModalOpen(true);
            }}
            title="Log a manual US or HKEX trade directly into your journal"
            className="al-gold-gradient al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            style={{ color: "var(--al-gold-on)" }}
          >
            <Plus className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Log Trade</span>
          </button>
          {entries.length > 0 ? (
            <button
              type="button"
              data-testid="journal-privacy-toggle-btn"
              aria-pressed={hideMoney}
              data-hidden={hideMoney ? "true" : "false"}
              onClick={() => {
                playDeskSound("tick");
                setHideMoney((prev) => !prev);
              }}
              title={
                hideMoney
                  ? "Show personal dollar sizing & P&L amounts"
                  : "Hide personal dollar sizing & P&L amounts while keeping R-multiples & % visible"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                hideMoney
                  ? "border-[var(--al-gold)] bg-[#fef9eb] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] font-semibold text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/50",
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
          ) : null}
          <button
            type="button"
            data-testid="journal-copy-brief-btn"
            onClick={() => void handleCopyBrief()}
            disabled={visibleEntries.length === 0}
            title={`Copy ${currencyScopeLabel} trade discipline ledger as Markdown`}
            className={cn(
              "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              visibleEntries.length === 0 && "cursor-not-allowed opacity-45",
            )}
            style={
              showCopiedBrief
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : undefined
            }
          >
            {showCopiedBrief ? (
              <span>✓ Copied brief</span>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Brief</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="journal-print-btn"
            onClick={handlePrintJournal}
            disabled={visibleEntries.length === 0}
            title="Print or save Personal Trade Plan & Discipline Ledger as PDF"
            className={cn(
              "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              visibleEntries.length === 0 && "cursor-not-allowed opacity-45",
            )}
          >
            <Printer className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
          {rCurve.closedCount >= 2 ? (
            <button
              type="button"
              data-testid="journal-share-card-btn"
              onClick={() => void handleShareScorecard()}
              title={`Download ${currencyScopeLabel} Personal Prop-Desk Scorecard as PNG`}
              className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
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
                  <span>Share Scorecard</span>
                </>
              )}
            </button>
          ) : null}
          <button
            type="button"
            data-testid="journal-export-csv-btn"
            onClick={handleExportCsv}
            disabled={currencyScopedEntries.length === 0}
            className={cn(
              "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold",
              currencyScopedEntries.length === 0 &&
                "cursor-not-allowed opacity-45",
            )}
          >
            <Download className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            data-testid="journal-clear-btn"
            onClick={handleClearJournal}
            disabled={entries.length === 0}
            className={cn(
              "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold",
              entries.length === 0 && "cursor-not-allowed opacity-45",
            )}
          >
            <Trash2 className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* 4-Tile Plan Discipline KPI Strip */}
      <div
        data-testid="journal-kpi-strip"
        className="grid min-w-0 grid-cols-2 gap-2.5 lg:grid-cols-4"
      >
        <div
          {...magneticKpiProps}
          data-testid="journal-kpi-total"
          className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-3"
        >
          <div className="al-eyebrow truncate">Logged Plans</div>
          <div className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {stats.total}
          </div>
          <div
            className="mt-0.5 text-[11px] leading-snug tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {stats.openCount} active · {stats.closedCount} closed
          </div>
        </div>

        <div
          {...magneticKpiProps}
          data-testid="journal-kpi-stop-pct"
          className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-3"
        >
          <div className="al-eyebrow truncate">Defined Stop %</div>
          <div className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {stats.withDefinedStopPct != null
              ? `${fmtPct(stats.withDefinedStopPct)}%`
              : "—"}
          </div>
          <div
            title={
              stats.avgRiskPct != null
                ? `Average ${fmtRiskPct(stats.avgRiskPct)}% account risk per trade`
                : "Hard-stop check"
            }
            className="mt-0.5 text-[11px] leading-snug tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {stats.avgRiskPct != null
              ? `Avg ${fmtRiskPct(stats.avgRiskPct)}% risk/trade`
              : "Hard-stop check"}
          </div>
        </div>

        <div
          {...magneticKpiProps}
          data-testid="journal-kpi-avg-rr"
          className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-3"
        >
          <div className="al-eyebrow truncate">Avg Planned R:R</div>
          <div className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {stats.avgPlannedRr != null ? `${stats.avgPlannedRr.toFixed(1)}:1` : "—"}
          </div>
          <div
            title="Base target reward-to-risk asymmetry"
            className="mt-0.5 text-[11px] leading-snug"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Target asymmetry
          </div>
        </div>

        <div
          {...magneticKpiProps}
          data-testid="journal-kpi-win-rate"
          className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-3"
        >
          <div className="al-eyebrow truncate">Closed Win Rate</div>
          <div
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
            style={{
              color:
                stats.winRatePct == null
                  ? "var(--al-on-surface)"
                  : stats.winRatePct >= 50
                    ? "var(--al-green-fg)"
                    : "var(--al-red-fg)",
            }}
          >
            {stats.winRatePct != null ? `${fmtPct(stats.winRatePct)}%` : "—"}
          </div>
          <div
            className="mt-0.5 text-[11px] leading-snug tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {stats.closedCount > 0
              ? `${counts.hitTarget}/${stats.closedCount} hit target`
              : "Mark closed trades"}
          </div>
          {stats.expectancyR != null && stats.totalRealizedR != null ? (
            <div
              data-testid="journal-kpi-expectancy"
              title={`Realized Expectancy: ${fmtSignedR(stats.expectancyR)} avg per closed trade (${fmtSignedR(stats.totalRealizedR)} net)`}
              className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] font-semibold leading-snug tabular-nums"
              style={{ color: pnlValueColor(stats.expectancyR) }}
            >
              <span className="whitespace-nowrap">
                Exp {fmtSignedR(stats.expectancyR)}
              </span>{" "}
              <span aria-hidden="true" className="opacity-60">
                ·
              </span>{" "}
              <span className="whitespace-nowrap">
                {fmtSignedR(stats.totalRealizedR)} net
              </span>
            </div>
          ) : null}
        </div>

        {aggregatedOpenPnl.openWithQuoteCount > 0 ? (
          <div
            data-testid="journal-open-pnl-summary"
            className="col-span-2 flex min-w-0 max-w-full flex-col gap-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-2 text-xs lg:col-span-4"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
                <span
                  className="font-sans text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Open P&amp;L:
                </span>{" "}
                {aggregatedOpenPnl.usdPnl != null ? (
                  <span
                    data-testid="journal-open-pnl-usd"
                    className="font-bold"
                    style={{ color: pnlValueColor(aggregatedOpenPnl.usdPnl) }}
                  >
                    {hideMoney
                      ? "••••"
                      : fmtSignedMoney(aggregatedOpenPnl.usdPnl, "$")}
                  </span>
                ) : null}
                {aggregatedOpenPnl.usdPnl != null &&
                aggregatedOpenPnl.hkdPnl != null ? (
                  <>
                    {" "}
                    <span
                      aria-hidden="true"
                      className="opacity-60"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      ·
                    </span>{" "}
                  </>
                ) : null}
                {aggregatedOpenPnl.hkdPnl != null ? (
                  <span
                    data-testid="journal-open-pnl-hkd"
                    className="font-bold"
                    style={{ color: pnlValueColor(aggregatedOpenPnl.hkdPnl) }}
                  >
                    {hideMoney
                      ? "••••"
                      : fmtSignedMoney(aggregatedOpenPnl.hkdPnl, "HK$")}
                  </span>
                ) : null}
              </div>{" "}
              <span
                className="text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {aggregatedOpenPnl.openWithQuoteCount}{" "}
                {aggregatedOpenPnl.openWithQuoteCount === 1
                  ? "open trade"
                  : "open trades"}{" "}
                · live quotes
              </span>
            </div>

            {hasMixedOpenCurrencies &&
            unifiedCombinedPnl != null &&
            fxRate != null &&
            fxRate > 0 ? (
              <div
                data-testid="journal-unified-pnl"
                className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-[var(--al-outline)]/65 pt-1.5"
              >
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
                  <span
                    className="font-sans text-[11px] font-semibold"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Combined ≈
                  </span>{" "}
                  <span
                    data-testid="journal-unified-pnl-value"
                    className="font-bold"
                    style={{ color: pnlValueColor(unifiedCombinedPnl) }}
                  >
                    {hideMoney
                      ? "••••"
                      : fmtSignedMoney(
                          unifiedCombinedPnl,
                          unifiedCurrency === "hkd" ? "HK$" : "$",
                        )}
                  </span>{" "}
                  <span
                    className="text-[11px]"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    @ {fxRate.toFixed(2)} USD/HKD
                  </span>
                </div>

                <button
                  type="button"
                  data-testid="journal-unified-currency-toggle"
                  aria-pressed={unifiedCurrency === "usd"}
                  onClick={() =>
                    setUnifiedCurrency((prev) =>
                      prev === "hkd" ? "usd" : "hkd",
                    )
                  }
                  title={
                    unifiedCurrency === "hkd"
                      ? "Switch combined open P&L equivalent to USD ($)"
                      : "Switch combined open P&L equivalent to HKD (HK$)"
                  }
                  className="al-chip-btn h-6 max-w-full shrink-0 whitespace-nowrap px-2.5 py-0 font-mono text-[10px] font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  style={{
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
                    color: "var(--al-on-surface)",
                  }}
                >
                  {unifiedCurrency === "hkd" ? "HK$ Equiv" : "US$ Equiv"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Closed Discipline Streak & Rule-Adherence Micro-Strip */}
      {currencyScopedEntries.length > 0 &&
      (streakStats.closedCount > 0 || streakStats.oversizedCount > 0) ? (
        <JournalStreakStrip
          stats={streakStats}
          outcomeFilter={outcomeFilter}
          onToggleOversized={handleToggleOversizedFromStreak}
        />
      ) : null}

      {/* Institutional Inline SVG Cumulative Realized R-Multiple Equity Curve */}
      {rCurve.closedCount >= 2 ? <JournalRCurveStrip summary={rCurve} /> : null}

      {/* Personal Edge & Mistake Autopsy Coach */}
      {edgeAutopsy ? (
        <JournalEdgeAutopsyCard
          summary={edgeAutopsy}
          latestAnalyzedTicker={latestAnalyzedTicker}
        />
      ) : null}

      {/* Filter Toolbar: Status Tabs + Currency Scope Segmented Toggle */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter trade journal"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
        >
          {filterOptions.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`journal-filter-${opt.id}`}
                aria-pressed={active}
                data-active={active ? "true" : "false"}
                onClick={() => setFilter(opt.id)}
                className="al-chip-btn px-3 py-1 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <span>{opt.label}</span>
                <span className="font-mono text-[11px] opacity-75">
                  {opt.count}
                </span>
              </button>
            );
          })}
          {inBookJournalCount > 0 ? (
            <button
              type="button"
              data-testid="journal-filter-in-book"
              aria-pressed={effectiveInBookOnly}
              data-active={effectiveInBookOnly ? "true" : "false"}
              onClick={() => {
                playDeskSound("tick");
                setInBookOnly(!effectiveInBookOnly);
              }}
              title="Filter journal to trades on stocks currently held in your Portfolio Co-Pilot"
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                effectiveInBookOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 font-semibold text-slate-700 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a] dark:text-slate-200",
              )}
            >
              <Briefcase
                className="size-3 shrink-0"
                style={
                  effectiveInBookOnly ? undefined : { color: "var(--al-gold)" }
                }
                aria-hidden="true"
              />
              <span>In Book ({inBookJournalCount})</span>
            </button>
          ) : null}
          {withLessonCount > 0 ? (
            <button
              type="button"
              data-testid="journal-filter-with-lesson"
              aria-pressed={effectiveWithLessonOnly}
              data-active={effectiveWithLessonOnly ? "true" : "false"}
              onClick={() => {
                playDeskSound("tick");
                setWithLessonOnly(!effectiveWithLessonOnly);
              }}
              title="Filter journal to trades with a logged post-trade lesson"
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                effectiveWithLessonOnly
                  ? "border-[var(--al-gold)] bg-[#fef9eb] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] font-semibold text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
              )}
            >
              <NotebookPen
                className="size-3 shrink-0"
                style={
                  effectiveWithLessonOnly
                    ? undefined
                    : { color: "var(--al-gold)" }
                }
                aria-hidden="true"
              />
              <span>With Lesson ({withLessonCount})</span>
            </button>
          ) : null}
        </div>

        <div
          data-testid="journal-currency-filter"
          role="group"
          aria-label="Filter trade journal by currency"
          className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-0.5 sm:rounded-full"
        >
          {currencyOptions.map((opt) => {
            const active = currencyFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`journal-currency-${opt.id}`}
                aria-pressed={active}
                data-active={active ? "true" : "false"}
                onClick={() => {
                  playDeskSound("tick");
                  setCurrencyFilter(opt.id);
                }}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  active
                    ? "font-bold"
                    : "border-transparent font-semibold text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
                )}
                style={
                  active
                    ? {
                        color: "var(--al-gold)",
                        borderColor:
                          "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                        background:
                          "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
                      }
                    : undefined
                }
              >
                <span>{opt.label}</span>
                {entries.length > 0 ? (
                  <>
                    {" "}
                    <span className="font-mono text-[11px] opacity-75">
                      {opt.count}
                    </span>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Instant Search & Outcome/Mistake Filter Bar */}
      {currencyScopedEntries.length > 0 ? (
        <div
          data-testid="journal-search-filter-row"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-2"
        >
          <div className="relative flex min-w-0 flex-1 basis-[210px] max-w-full items-center">
            <Search
              className="pointer-events-none absolute left-2.5 size-3.5 shrink-0"
              style={{ color: "var(--al-on-surface-muted)" }}
              aria-hidden="true"
            />
            <input
              type="text"
              data-testid="journal-search-input"
              aria-label="Search trade journal"
              placeholder="Search ticker, lesson, or anchor..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="al-print-hide print:hidden h-8 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] pl-8 pr-8 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]/80 transition-colors focus:border-[var(--al-gold)]/55 focus:bg-[var(--al-surface-card)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30"
            />
            {searchQuery.length > 0 ? (
              <button
                type="button"
                data-testid="journal-search-clear"
                aria-label="Clear journal search"
                onClick={() => {
                  playDeskSound("tick");
                  setSearchQuery("");
                }}
                className="al-print-hide print:hidden absolute right-1.5 inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-surface-card)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div
            data-testid="journal-outcome-filter-bar"
            role="group"
            aria-label="Filter trade journal by outcome or sizing"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            {outcomeOptions.map((opt) => {
              const active = outcomeFilter === opt.id;
              let activeStyle: React.CSSProperties | undefined;
              if (active) {
                if (opt.id === "wins") {
                  activeStyle = {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  };
                } else if (opt.id === "losses") {
                  activeStyle = {
                    backgroundColor: "var(--al-surface-elevated)",
                    color: "var(--al-on-surface)",
                    borderColor: "var(--al-on-surface-muted)",
                  };
                } else if (opt.id === "oversized" && (opt.count ?? 0) > 0) {
                  activeStyle = {
                    backgroundColor: "var(--al-amber-bg)",
                    color: "var(--al-amber-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 45%, transparent)",
                  };
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`journal-outcome-${opt.id}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleSelectOutcomeFilter(opt.id)}
                  style={activeStyle}
                  className="al-chip-btn al-print-hide print:hidden max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  <span>{opt.label}</span>
                  {opt.count !== null ? (
                    <>
                      {" "}
                      <span className="font-mono text-[11px] opacity-75">
                        {opt.count}
                      </span>
                    </>
                  ) : null}
                </button>
              );
            })}
          </div>

          {currencyScopedEntries.length >= 2 ? (
            <div
              data-testid="journal-sort-bar"
              role="group"
              aria-label="Sort trade journal entries"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                Sort
              </span>
              {JOURNAL_SORT_OPTIONS.map((opt) => {
                const active = sortMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`journal-sort-${opt.id}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => handleSelectSortMode(opt.id)}
                    className={cn(
                      "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      active
                        ? "border-[var(--al-gold)] bg-[#fef9eb] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white font-semibold text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 dark:bg-[#161e2e]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 5-Second Calm Inline Undo Banner */}
      {undoState ? (
        <div
          data-testid="journal-undo-banner"
          role="status"
          aria-live="polite"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
          style={{
            borderColor:
              "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
            backgroundColor:
              "color-mix(in srgb, var(--al-gold) 8%, var(--al-surface-elevated))",
          }}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[var(--al-on-surface)]">
            <span>
              Updated{" "}
              <strong className="font-mono font-bold">
                {undoState.ticker}
              </strong>
              :{" "}
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                {STATUS_DISPLAY_LABELS[undoState.fromStatus]}
              </span>{" "}
              →{" "}
              <strong className="font-semibold">
                {STATUS_DISPLAY_LABELS[undoState.toStatus]}
              </strong>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="journal-undo-btn"
              onClick={handleUndoStatusTransition}
              style={{
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 48%, var(--al-outline))",
                color: "var(--al-gold)",
              }}
              className="al-chip-btn h-6 whitespace-nowrap px-2.5 py-0 text-[11px] font-bold hover:bg-[var(--al-gold)]/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              data-testid="journal-undo-dismiss-btn"
              aria-label="Dismiss status update notice"
              onClick={clearUndoBanner}
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-outline)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Empty State vs Ledger */}
      {entries.length === 0 ? (
        <div
          data-testid="journal-empty-state"
          className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center"
          style={{ borderColor: "var(--al-outline)" }}
        >
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-[var(--al-on-surface)]">
              No trade plans logged yet
            </p>
            <p
              className="text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Size a setup on /tickers and click Log to Journal to track stops, R:R, and outcomes.
            </p>
          </div>
          <Link
            href="/tickers"
            className="al-gold-gradient inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            style={{ color: "var(--al-gold-on)" }}
          >
            <Compass className="size-3.5" aria-hidden="true" />
            Open Trade Sizer →
          </Link>
        </div>
      ) : currencyScopedEntries.length === 0 ? (
        <div
          data-testid="journal-currency-empty"
          className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed px-4 py-3.5 text-xs"
          style={{
            borderColor: "var(--al-outline)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          <span className="min-w-0">
            No {currencyFilter === "hkd" ? "HKD (HK$)" : "USD ($)"} trade plans
            logged yet ({entries.length}{" "}
            {entries.length === 1 ? "plan" : "plans"} in{" "}
            {currencyFilter === "hkd" ? "USD ($)" : "HKD (HK$)"}).
          </span>
          <button
            type="button"
            data-testid="journal-reset-currency-btn"
            onClick={() => {
              playDeskSound("tick");
              setCurrencyFilter("all");
            }}
            className="al-chip-btn shrink-0 px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={{
              borderColor:
                "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
              color: "var(--al-gold)",
            }}
          >
            Show All Currencies
          </button>
        </div>
      ) : visibleEntries.length === 0 ? (
        <div
          data-testid="journal-filter-empty"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed px-4 py-3 text-xs"
          style={{
            borderColor: "var(--al-outline)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          <span className="min-w-0">
            {hasSearchOrOutcomeFilter
              ? "No trade plans match your current search or outcome filter."
              : effectiveInBookOnly && effectiveWithLessonOnly
                ? "No In Book trade plans with a lesson match this status filter yet."
                : effectiveInBookOnly
                  ? "No In Book trade plans match this status filter yet."
                  : effectiveWithLessonOnly
                    ? "No trade plans with a lesson match this status filter yet."
                    : "No plans match this filter yet."}
          </span>
          {hasSearchOrOutcomeFilter ? (
            <button
              type="button"
              data-testid="journal-reset-search-filters"
              onClick={handleResetSearchAndFilters}
              className="al-chip-btn al-print-hide print:hidden shrink-0 px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                color: "var(--al-gold)",
              }}
            >
              Reset search &amp; filters
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setInBookOnly(false);
                setWithLessonOnly(false);
              }}
              className="font-semibold hover:underline"
              style={{ color: "var(--al-gold)" }}
            >
              Show all ({currencyScopedEntries.length})
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Stacked Cards (< md, 0px overflow at 390x844) */}
          <div
            data-testid="journal-mobile-cards"
            className="space-y-2.5 md:hidden"
          >
            {visibleEntries.map((entry) => {
              const livePrice = livePricesByTicker.get(entry.ticker);
              const livePnl = computeOpenUnrealizedPnl(entry, livePrice);
              const realizedR = computeEntryRealizedR(entry);
              const showArmStop = canArmJournalStop(entry);
              const stopArmed = showArmStop
                ? isEntryStopArmed(entry, levelAlerts)
                : false;

              return (
                <article
                  key={entry.id}
                  data-testid={`journal-mobile-card-${entry.id}`}
                  className="min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/90 p-3.5 space-y-2.5"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <Link
                        href={`/tickers?ticker=${encodeURIComponent(entry.ticker)}#trade-discipline-planner`}
                        className="inline-flex items-center gap-1 font-mono text-sm font-bold tracking-tight text-[var(--al-on-surface)] hover:underline"
                      >
                        <span>{entry.ticker}</span>
                        <ArrowUpRight
                          className="size-3.5 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden="true"
                        />
                      </Link>
                      <Pill
                        variant={entry.direction === "LONG" ? "green" : "red"}
                        className="text-[10px]"
                      >
                        {entry.direction}
                      </Pill>
                      <Pill
                        variant={stancePillVariant(entry.stance)}
                        className="text-[10px]"
                      >
                        {entry.stance}
                      </Pill>
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {fmtLoggedDate(entry.createdAt)}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid={`journal-mobile-remove-btn-${entry.id}`}
                      aria-label={`Remove ${entry.ticker} plan`}
                      onClick={() => handleRemoveEntry(entry.id)}
                      className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-outline)] hover:text-[var(--al-on-surface)]"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
                    <span
                      data-testid={`journal-mobile-notional-${entry.id}`}
                      className="font-semibold text-[var(--al-on-surface)]"
                    >
                      {formatSizeLabel(entry)} ·{" "}
                      {hideMoney
                        ? "••••"
                        : fmtCash(entry.notional, entry.currencyPrefix)}
                    </span>
                    <span
                      data-testid={`journal-mobile-risk-${entry.id}`}
                      className="font-bold"
                      style={{ color: "var(--al-red-fg)" }}
                    >
                      {hideMoney
                        ? "••••"
                        : `-${fmtCash(entry.riskAmount, entry.currencyPrefix)}`}{" "}
                      · {fmtRiskPct(entry.riskPct)}%
                    </span>
                  </div>

                  {livePnl && livePrice != null ? (
                    <div className="flex min-w-0 max-w-full flex-wrap items-center">
                      <LivePnlBadge
                        entry={entry}
                        livePrice={livePrice}
                        livePnl={livePnl}
                        hideMoney={hideMoney}
                        testId={`journal-mobile-live-pnl-${entry.ticker}`}
                      />
                    </div>
                  ) : realizedR != null ? (
                    <div className="flex min-w-0 max-w-full flex-wrap items-center">
                      <RealizedRBadge
                        realizedR={realizedR}
                        status={entry.status}
                        testId={`journal-mobile-realized-r-${entry.id}`}
                      />
                    </div>
                  ) : null}

                  <div className="grid min-w-0 grid-cols-3 gap-1.5 rounded-lg border border-[var(--al-outline)]/75 bg-[var(--al-surface-card)]/70 px-2.5 py-2 font-mono text-[11px] tabular-nums">
                    <div className="min-w-0">
                      <div
                        className="text-[10px] uppercase"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Entry
                      </div>
                      <div className="truncate font-bold text-[var(--al-on-surface)]">
                        {fmtPrice(entry.entryPrice, entry.currencyPrefix)}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div
                        className="text-[10px] uppercase"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Stop
                      </div>
                      <div
                        className="truncate font-bold"
                        style={{ color: "var(--al-red-fg)" }}
                      >
                        {fmtPrice(entry.stopPrice, entry.currencyPrefix)}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div
                        className="text-[10px] uppercase"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Target
                      </div>
                      <div
                        className="truncate font-bold"
                        style={{ color: "var(--al-green-fg)" }}
                      >
                        {entry.targetPrice != null
                          ? fmtPrice(entry.targetPrice, entry.currencyPrefix)
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {entry.note ? (
                    <p
                      title={entry.note}
                      className="min-w-0 truncate text-[11px]"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {entry.note}
                    </p>
                  ) : null}

                  <JournalLessonInput
                    entryId={entry.id}
                    initialLesson={entry.lesson ?? ""}
                    testId={`journal-mobile-lesson-input-${entry.id}`}
                    ariaLabel={`Mobile post-trade lesson for ${entry.ticker}`}
                  />

                  <div className="flex min-w-0 max-w-full flex-col gap-1.5 pt-0.5">
                    <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                        {entry.plannedRr != null
                          ? `Planned ${entry.plannedRr.toFixed(1)}:1 R`
                          : "Planned R:R —"}
                      </span>
                      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
                        {showArmStop ? (
                          <JournalArmStopButton
                            entry={entry}
                            isArmed={stopArmed}
                            testId={`journal-mobile-arm-stop-btn-${entry.id}`}
                            onArm={() => handleArmEntryStop(entry)}
                          />
                        ) : null}
                        <select
                          data-testid={`journal-mobile-status-select-${entry.id}`}
                          aria-label={`Mobile status for ${entry.ticker}`}
                          value={entry.status}
                          onChange={(event) =>
                            handleStatusChange(entry.id, event.target.value)
                          }
                          style={statusSelectStyle(entry.status)}
                          className="h-7 cursor-pointer rounded-full border px-2.5 text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/40"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <JournalQuickLifecycleButtons
                      entry={entry}
                      variant="mobile"
                      onQuickTransition={handleQuickStatusTransition}
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Institutional Table (>= md) */}
          <div
            data-testid="journal-desktop-table"
            className="hidden overflow-x-auto rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 md:block"
          >
            <table className="w-full min-w-0 border-collapse text-left text-xs">
              <thead>
                <tr
                  className="border-b text-[11px] uppercase tracking-wider"
                  style={{
                    borderColor: "var(--al-outline)",
                    color: "var(--al-on-surface-muted)",
                  }}
                >
                  <th className="px-3 py-2.5 font-semibold">Ticker</th>
                  <th className="px-2.5 py-2.5 font-semibold">Setup &amp; Lesson</th>
                  <th className="px-2.5 py-2.5 font-semibold">Levels</th>
                  <th className="px-2.5 py-2.5 font-semibold">Risk / P&amp;L</th>
                  <th className="px-2.5 py-2.5 font-semibold">Status</th>
                  <th className="px-2 py-2.5 text-right font-semibold">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody
                className="divide-y"
                style={{ borderColor: "var(--al-outline)" }}
              >
                {visibleEntries.map((entry) => {
                  const livePrice = livePricesByTicker.get(entry.ticker);
                  const livePnl = computeOpenUnrealizedPnl(entry, livePrice);
                  const realizedR = computeEntryRealizedR(entry);
                  const showArmStop = canArmJournalStop(entry);
                  const stopArmed = showArmStop
                    ? isEntryStopArmed(entry, levelAlerts)
                    : false;

                  return (
                    <tr
                      key={entry.id}
                      data-testid={`journal-row-${entry.id}`}
                      className="align-middle transition-colors hover:bg-[var(--al-surface-card)]/55"
                    >
                      {/* Ticker */}
                      <td className="px-3 py-3">
                        <div className="flex flex-col gap-1">
                          <Link
                            href={`/tickers?ticker=${encodeURIComponent(entry.ticker)}#trade-discipline-planner`}
                            className="group inline-flex w-fit items-center gap-1 font-mono text-xs font-bold tracking-tight text-[var(--al-on-surface)] hover:underline"
                          >
                            <span>{entry.ticker}</span>
                            <ArrowUpRight
                              className="size-3 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                              style={{ color: "var(--al-gold)" }}
                              aria-hidden="true"
                            />
                          </Link>
                          <div className="flex flex-wrap items-center gap-1">
                            <Pill
                              variant={stancePillVariant(entry.stance)}
                              className="text-[10px]"
                            >
                              {entry.stance}
                            </Pill>
                            <span
                              className="text-[10px] tabular-nums"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {fmtLoggedDate(entry.createdAt)}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Setup & Lesson */}
                      <td className="px-2.5 py-3">
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-1 font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                            <Pill
                              variant={entry.direction === "LONG" ? "green" : "red"}
                              className="text-[10px]"
                            >
                              {entry.direction}
                            </Pill>
                            <span>{formatSizeLabel(entry)}</span>
                          </div>
                          <div
                            data-testid={`journal-notional-${entry.id}`}
                            className="font-mono text-[11px] tabular-nums"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {hideMoney
                              ? "••••"
                              : fmtCash(entry.notional, entry.currencyPrefix)}
                          </div>
                          {entry.note ? (
                            <div
                              title={entry.note}
                              className="max-w-[210px] truncate text-[11px]"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {entry.note}
                            </div>
                          ) : null}
                          <JournalLessonInput
                            entryId={entry.id}
                            initialLesson={entry.lesson ?? ""}
                            testId={`journal-lesson-input-${entry.id}`}
                            ariaLabel={`Post-trade lesson for ${entry.ticker}`}
                            className="mt-1 w-full min-w-[140px] max-w-[210px]"
                          />
                        </div>
                      </td>

                      {/* Levels */}
                      <td className="px-2.5 py-3 font-mono tabular-nums">
                        <div className="flex flex-col gap-0.5">
                          <div className="text-[11px] text-[var(--al-on-surface)]">
                            <span style={{ color: "var(--al-on-surface-muted)" }}>
                              E{" "}
                            </span>
                            <span className="font-bold">
                              {fmtPrice(entry.entryPrice, entry.currencyPrefix)}
                            </span>
                            <span style={{ color: "var(--al-on-surface-muted)" }}>
                              {" · "}S{" "}
                            </span>
                            <span
                              className="font-bold"
                              style={{ color: "var(--al-red-fg)" }}
                            >
                              {fmtPrice(entry.stopPrice, entry.currencyPrefix)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[11px]">
                            <span style={{ color: "var(--al-on-surface-muted)" }}>
                              T{" "}
                            </span>
                            <span
                              className="font-bold"
                              style={{ color: "var(--al-green-fg)" }}
                            >
                              {entry.targetPrice != null
                                ? fmtPrice(entry.targetPrice, entry.currencyPrefix)
                                : "—"}
                            </span>
                            {entry.plannedRr != null ? (
                              <Pill variant="gold" className="text-[10px]">
                                {entry.plannedRr.toFixed(1)}:1 R
                              </Pill>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      {/* Risk / Live Unrealized P&L */}
                      <td className="px-2.5 py-3 font-mono font-bold tabular-nums">
                        <div className="flex min-w-0 max-w-full flex-col items-start gap-1">
                          <span
                            data-testid={`journal-risk-${entry.id}`}
                            style={{ color: "var(--al-red-fg)" }}
                          >
                            {hideMoney
                              ? "••••"
                              : `-${fmtCash(entry.riskAmount, entry.currencyPrefix)}`}{" "}
                            · {fmtRiskPct(entry.riskPct)}%
                          </span>
                          {livePnl && livePrice != null ? (
                            <LivePnlBadge
                              entry={entry}
                              livePrice={livePrice}
                              livePnl={livePnl}
                              hideMoney={hideMoney}
                              testId={`journal-live-pnl-${entry.ticker}`}
                            />
                          ) : realizedR != null ? (
                            <RealizedRBadge
                              realizedR={realizedR}
                              status={entry.status}
                              testId={`journal-realized-r-${entry.id}`}
                            />
                          ) : null}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-2.5 py-3">
                        <div className="flex min-w-0 max-w-full flex-col items-start gap-1">
                          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                            <select
                              data-testid={`journal-status-select-${entry.id}`}
                              aria-label={`Status for ${entry.ticker}`}
                              value={entry.status}
                              onChange={(event) =>
                                handleStatusChange(entry.id, event.target.value)
                              }
                              style={statusSelectStyle(entry.status)}
                              className="h-7 cursor-pointer rounded-full border px-2 text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/40"
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            {showArmStop ? (
                              <JournalArmStopButton
                                entry={entry}
                                isArmed={stopArmed}
                                testId={`journal-arm-stop-btn-${entry.id}`}
                                onArm={() => handleArmEntryStop(entry)}
                              />
                            ) : null}
                          </div>
                          <JournalQuickLifecycleButtons
                            entry={entry}
                            variant="desktop"
                            onQuickTransition={handleQuickStatusTransition}
                          />
                        </div>
                      </td>

                      {/* Remove */}
                      <td className="px-2 py-3 text-right">
                        <button
                          type="button"
                          data-testid={`journal-remove-btn-${entry.id}`}
                          aria-label={`Remove ${entry.ticker} journal entry`}
                          onClick={() => handleRemoveEntry(entry.id)}
                          className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-transparent text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-outline)] hover:text-[var(--al-on-surface)]"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {isManualModalOpen ? (
        <ManualTradeEntryModal
          onClose={handleCloseManualModal}
          onSaved={handleManualTradeSaved}
        />
      ) : null}
    </section>
  );
}
