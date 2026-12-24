"use client";

import Link from "next/link";
import type * as React from "react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  BookmarkCheck,
  Briefcase,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Flame,
  ImageDown,
  NotebookText,
  Printer,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import {
  computeDisciplineStreak,
  getDisciplineHktDateKey,
  useDisciplineHistory,
  type DisciplineStreakSummary,
} from "@/lib/discipline-streak-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  usePortfolioState,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  usePersonalRiskProfile,
  type PersonalRiskProfile,
  type PreferredBroker,
} from "@/lib/risk-profile-store";
import {
  buildWeeklyReviewShareCardSvg,
  downloadShareCardPng,
  shareCardFilename,
} from "@/lib/share-card-export";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  computeJournalDisciplineStats,
  useTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";

export type WeeklyReviewGrade = "A" | "B" | "C" | "D";

export type WeeklyReviewPillarKey =
  | "discipline"
  | "riskRules"
  | "journal"
  | "portfolio";

export type WeeklyPillarSortMode = "default" | "weakest" | "strongest";

export interface WeeklyPillarInspectorDetail {
  key: WeeklyReviewPillarKey;
  label: string;
  score: number;
  max: number;
  pct: number;
  pointsAvailable: number;
  statusLabel: string;
  detail: string;
  ctaLabel: string;
  ctaHref: string;
}

export interface LowestProcessPillarTip {
  pillar: WeeklyReviewPillarKey | null;
  title: string;
  tip: string;
}

export interface WeakestPillarAction {
  href: string;
  label: string;
}

export const WEEKLY_REVIEW_HISTORY_STORAGE_KEY =
  "marketpulse-weekly-review-snapshots-v1";

export interface WeeklyReviewSnapshotRecord {
  weekKey: string;
  dateStamp: string;
  processScore: number;
  grade: WeeklyReviewGrade;
}

export interface WeeklyReviewScoreDelta {
  previousWeekKey: string;
  previousScore: number;
  previousGrade: WeeklyReviewGrade;
  deltaPoints: number;
  direction: "up" | "down" | "flat";
  label: string;
}

export interface WeeklySnapshotComparison {
  weekKey: string;
  dateStamp: string;
  snapshotScore: number;
  snapshotGrade: WeeklyReviewGrade;
  currentScore: number;
  deltaPoints: number;
  direction: "up" | "down" | "flat";
  isCurrentWeek: boolean;
  label: string;
}

export interface BuildWeeklyReviewMarkdownOptions {
  /** When true, masks US/HKEX account balances, max-loss dollar amounts, and idle cash with `••••`. */
  maskBalances?: boolean;
  /** Optional Week-over-Week score delta vs the most recent prior ISO week. */
  scoreDelta?: WeeklyReviewScoreDelta | null;
}

export const WEEKLY_REVIEW_PILLAR_MAX: Readonly<
  Record<WeeklyReviewPillarKey, number>
> = {
  discipline: 30,
  riskRules: 20,
  journal: 30,
  portfolio: 20,
};

export interface ComputeWeeklyReviewSummaryInput {
  riskProfile: PersonalRiskProfile;
  streakSummary: DisciplineStreakSummary;
  journalEntries: readonly TradeJournalEntry[];
  portfolioState: PortfolioState;
}

export interface WeeklyReviewRiskRulesSummary {
  usAccountUsd: number;
  hkAccountHkd: number;
  defaultRiskPct: number;
  maxSingleNameCapPct: number;
  preferredBroker: PreferredBroker;
  customized: boolean;
  usMaxLossPerTrade: number;
  hkMaxLossPerTrade: number;
}

export interface WeeklyReviewDisciplineSummary {
  todayKey: string;
  currentStreakDays: number;
  bestStreakDays: number;
  completedLast7Days: number;
  completedLast30Days: number;
  consistency30dPct: number;
  todayCompleted: boolean;
}

export interface WeeklyReviewJournalSummary {
  total: number;
  openCount: number;
  closedCount: number;
  hitTargetCount: number;
  stoppedCount: number;
  winRatePct: number | null;
  expectancyR: number | null;
  netR: number | null;
  withDefinedStopPct: number | null;
  avgRiskPct: number | null;
  avgPlannedRr: number | null;
  withinRiskCapPct: number | null;
}

export interface WeeklyReviewPortfolioSummary {
  holdingsCount: number;
  hkexHoldingsCount: number;
  usHoldingsCount: number;
  stopProtectedHoldingsCount: number;
  idleCashUsd: number;
  idleCashHkd: number;
}

export interface WeeklyReviewScoreBreakdown {
  discipline: number;
  riskRules: number;
  journal: number;
  portfolio: number;
}

export interface WeeklyReviewSummary {
  processScore: number;
  grade: WeeklyReviewGrade;
  gradeLabel: string;
  breakdown: WeeklyReviewScoreBreakdown;
  riskRules: WeeklyReviewRiskRulesSummary;
  discipline: WeeklyReviewDisciplineSummary;
  journal: WeeklyReviewJournalSummary;
  portfolio: WeeklyReviewPortfolioSummary;
}

export interface WeeklyReviewPacketCardProps {
  /** Optional fixed HKT date key (`YYYY-MM-DD`) for deterministic rendering/tests. */
  todayHktKey?: string;
  /** Optional fixed Date override for deterministic Markdown & filename stamping. */
  now?: Date;
}

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const WEEK_KEY_PATTERN = /^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/;
const WEEKLY_REVIEW_HISTORY_EVENT = "mp-weekly-review-history-change";
const MAX_WEEKLY_REVIEW_SNAPSHOTS = 8;
const VALID_WEEKLY_REVIEW_GRADES = new Set<WeeklyReviewGrade>([
  "A",
  "B",
  "C",
  "D",
]);
const EMPTY_WEEKLY_REVIEW_HISTORY: WeeklyReviewSnapshotRecord[] = [];
const MASKED_BALANCE = "••••";

let cachedWeeklyReviewHistoryRaw: string | null | undefined = undefined;
let cachedWeeklyReviewHistory: WeeklyReviewSnapshotRecord[] =
  EMPTY_WEEKLY_REVIEW_HISTORY;

const GRADE_LABELS: Readonly<Record<WeeklyReviewGrade, string>> = {
  A: "Institutional Discipline",
  B: "Consistent Process",
  C: "Building Habits",
  D: "Needs Structure",
};

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function normalizeTicker(ticker: string): string {
  return ticker.trim().toUpperCase();
}

function isHkHolding(ticker: string, currency: string): boolean {
  return currency === "HKD" || normalizeTicker(ticker).endsWith(".HK");
}

function hasValidDirectionalStop(entry: TradeJournalEntry): boolean {
  if (
    !Number.isFinite(entry.stopPrice) ||
    entry.stopPrice <= 0 ||
    !Number.isFinite(entry.entryPrice) ||
    entry.entryPrice <= 0
  ) {
    return false;
  }
  return entry.direction === "SHORT"
    ? entry.stopPrice > entry.entryPrice
    : entry.stopPrice < entry.entryPrice;
}

function fmtCash(value: number, prefix: "$" | "HK$"): string {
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

function fmtSignedR2(value: number): string {
  if (!Number.isFinite(value)) return "0.00R";
  const rounded = round2(value);
  if (rounded === 0) return "0.00R";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(2)}R`;
}

function escapeMarkdownTableCell(text: string): string {
  return text
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replaceAll("|", "\\|");
}

function resolveDateStamp(
  nowOrDateStamp?: Date | string,
  fallbackDateKey?: string,
): string {
  if (
    typeof nowOrDateStamp === "string" &&
    DATE_KEY_PATTERN.test(nowOrDateStamp)
  ) {
    return nowOrDateStamp;
  }
  if (
    nowOrDateStamp instanceof Date &&
    !Number.isNaN(nowOrDateStamp.getTime())
  ) {
    return nowOrDateStamp.toISOString().slice(0, 10);
  }
  if (fallbackDateKey && DATE_KEY_PATTERN.test(fallbackDateKey)) {
    return fallbackDateKey;
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Generates the standardized Weekly Review Markdown filename.
 */
export function weeklyReviewFilename(dateStamp: string): string {
  const safeStamp = DATE_KEY_PATTERN.test(dateStamp)
    ? dateStamp
    : new Date().toISOString().slice(0, 10);
  return `marketpulse-weekly-review-${safeStamp}.md`;
}

function resolveGrade(score: number): WeeklyReviewGrade {
  if (score >= 85) return "A";
  if (score >= 65) return "B";
  if (score >= 40) return "C";
  return "D";
}

function parseUtcDateStamp(
  dateStamp: string,
): { year: number; month: number; day: number } | null {
  if (typeof dateStamp !== "string") return null;
  const trimmed = dateStamp.trim();
  if (!DATE_KEY_PATTERN.test(trimmed)) return null;
  const [yStr, mStr, dStr] = trimmed.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatIsoWeekFromUtcParts(
  year: number,
  month: number,
  day: number,
): string {
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = utcDate.getUTCDay() || 7; // ISO-8601: Monday = 1 .. Sunday = 7
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayOfWeek);
  const isoYear = utcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const dayOfIsoYear =
    Math.floor((utcDate.getTime() - yearStart.getTime()) / 86_400_000) + 1;
  const weekNo = Math.ceil(dayOfIsoYear / 7);
  return `${String(isoYear).padStart(4, "0")}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * Deterministic UTC ISO-8601 week key calculator (e.g. `"2026-12-24"` -> `"2026-W52"`).
 * Gracefully falls back to the current UTC ISO week when `dateStamp` is invalid.
 */
export function getIsoWeekKey(dateStamp: string): string {
  const parsed = parseUtcDateStamp(dateStamp);
  if (parsed) {
    return formatIsoWeekFromUtcParts(parsed.year, parsed.month, parsed.day);
  }
  const fallback = new Date();
  return formatIsoWeekFromUtcParts(
    fallback.getUTCFullYear(),
    fallback.getUTCMonth() + 1,
    fallback.getUTCDate(),
  );
}

function sanitizeWeeklyReviewSnapshot(
  value: unknown,
): WeeklyReviewSnapshotRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const rec = value as Record<string, unknown>;
  if (
    typeof rec.processScore !== "number" ||
    !Number.isFinite(rec.processScore)
  ) {
    return null;
  }

  const rawDateStamp =
    typeof rec.dateStamp === "string" ? rec.dateStamp.trim() : "";
  const hasValidDateStamp = parseUtcDateStamp(rawDateStamp) !== null;
  const rawWeekKey =
    typeof rec.weekKey === "string" ? rec.weekKey.trim() : "";
  const hasValidWeekKey = WEEK_KEY_PATTERN.test(rawWeekKey);

  if (!hasValidWeekKey && !hasValidDateStamp) {
    return null;
  }

  const dateStamp = hasValidDateStamp
    ? rawDateStamp
    : resolveDateStamp(undefined);
  const weekKey = hasValidWeekKey ? rawWeekKey : getIsoWeekKey(dateStamp);
  const processScore = Math.max(0, Math.min(100, Math.round(rec.processScore)));
  const grade: WeeklyReviewGrade =
    typeof rec.grade === "string" &&
    VALID_WEEKLY_REVIEW_GRADES.has(rec.grade as WeeklyReviewGrade)
      ? (rec.grade as WeeklyReviewGrade)
      : resolveGrade(processScore);

  return {
    weekKey,
    dateStamp,
    processScore,
    grade,
  };
}

function normalizeWeeklyReviewHistoryList(
  records: readonly unknown[],
): WeeklyReviewSnapshotRecord[] {
  const byWeek = new Map<string, WeeklyReviewSnapshotRecord>();
  for (const item of records) {
    const sanitized = sanitizeWeeklyReviewSnapshot(item);
    if (!sanitized) continue;
    byWeek.set(sanitized.weekKey, sanitized);
  }
  if (byWeek.size === 0) return EMPTY_WEEKLY_REVIEW_HISTORY;
  return Array.from(byWeek.values())
    .sort((a, b) =>
      a.weekKey < b.weekKey ? -1 : a.weekKey > b.weekKey ? 1 : 0,
    )
    .slice(-MAX_WEEKLY_REVIEW_SNAPSHOTS);
}

function parseWeeklyReviewHistory(raw: string): WeeklyReviewSnapshotRecord[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_WEEKLY_REVIEW_HISTORY;
    return normalizeWeeklyReviewHistoryList(parsed);
  } catch {
    return EMPTY_WEEKLY_REVIEW_HISTORY;
  }
}

function dispatchWeeklyReviewHistoryEvent(): void {
  if (typeof window === "undefined") return;
  try {
    const evt =
      typeof CustomEvent === "function"
        ? new CustomEvent(WEEKLY_REVIEW_HISTORY_EVENT)
        : new Event(WEEKLY_REVIEW_HISTORY_EVENT);
    window.dispatchEvent(evt);
  } catch {
    /* ignore event dispatch errors */
  }
}

/**
 * Reads persisted ISO-week Process Score snapshots from localStorage with
 * serialized-value caching for referential stability in `useSyncExternalStore`.
 */
export function readWeeklyReviewHistory(): WeeklyReviewSnapshotRecord[] {
  if (typeof window === "undefined") return EMPTY_WEEKLY_REVIEW_HISTORY;
  try {
    const raw = window.localStorage.getItem(WEEKLY_REVIEW_HISTORY_STORAGE_KEY);
    if (raw === cachedWeeklyReviewHistoryRaw) {
      return cachedWeeklyReviewHistory;
    }
    cachedWeeklyReviewHistoryRaw = raw;
    cachedWeeklyReviewHistory = raw
      ? parseWeeklyReviewHistory(raw)
      : EMPTY_WEEKLY_REVIEW_HISTORY;
    return cachedWeeklyReviewHistory;
  } catch {
    return EMPTY_WEEKLY_REVIEW_HISTORY;
  }
}

/**
 * Upserts a Weekly Review snapshot by `weekKey`, sorts chronologically ascending,
 * caps retention to the latest 8 weeks, persists to `localStorage`, and dispatches
 * `"mp-weekly-review-history-change"`.
 */
export function saveWeeklyReviewSnapshot(
  record: WeeklyReviewSnapshotRecord,
): WeeklyReviewSnapshotRecord[] {
  const existing = readWeeklyReviewHistory();
  const sanitized = sanitizeWeeklyReviewSnapshot(record);
  if (!sanitized) return existing;

  const next = normalizeWeeklyReviewHistoryList([...existing, sanitized]);

  if (typeof window === "undefined") {
    return next;
  }

  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(WEEKLY_REVIEW_HISTORY_STORAGE_KEY, serialized);
    cachedWeeklyReviewHistoryRaw = serialized;
    cachedWeeklyReviewHistory = next;
    dispatchWeeklyReviewHistoryEvent();
  } catch {
    /* ignore storage quota / private browsing failures */
  }

  return next;
}

/**
 * Clears all persisted Weekly Review Process Score snapshots from `localStorage`.
 */
export function clearWeeklyReviewHistory(): void {
  cachedWeeklyReviewHistoryRaw = null;
  cachedWeeklyReviewHistory = EMPTY_WEEKLY_REVIEW_HISTORY;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(WEEKLY_REVIEW_HISTORY_STORAGE_KEY);
    dispatchWeeklyReviewHistoryEvent();
  } catch {
    /* ignore storage quota / private browsing failures */
  }
}

function subscribeWeeklyReviewHistory(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === WEEKLY_REVIEW_HISTORY_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(WEEKLY_REVIEW_HISTORY_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(WEEKLY_REVIEW_HISTORY_EVENT, handleCustom);
  };
}

function getServerWeeklyReviewHistorySnapshot(): WeeklyReviewSnapshotRecord[] {
  return EMPTY_WEEKLY_REVIEW_HISTORY;
}

/**
 * Computes the Week-over-Week Process Score delta against the most recent
 * snapshot from a strictly prior ISO week (`weekKey < currentWeekKey`).
 */
export function computeWeeklyReviewScoreDelta(
  currentScore: number,
  history: readonly WeeklyReviewSnapshotRecord[],
  currentWeekKey: string,
): WeeklyReviewScoreDelta | null {
  if (!WEEK_KEY_PATTERN.test(currentWeekKey) || history.length === 0) {
    return null;
  }

  let prev: WeeklyReviewSnapshotRecord | null = null;
  for (const record of history) {
    if (!record || !WEEK_KEY_PATTERN.test(record.weekKey)) continue;
    if (record.weekKey >= currentWeekKey) continue;
    if (!prev || record.weekKey > prev.weekKey) {
      prev = record;
    }
  }

  if (!prev) return null;

  const safeCurrent = Number.isFinite(currentScore) ? currentScore : 0;
  const previousScore = Number.isFinite(prev.processScore)
    ? Math.max(0, Math.min(100, Math.round(prev.processScore)))
    : 0;
  const deltaPoints = Math.round(safeCurrent - previousScore);
  const direction: WeeklyReviewScoreDelta["direction"] =
    deltaPoints > 0 ? "up" : deltaPoints < 0 ? "down" : "flat";
  const shortWeek = prev.weekKey.split("-")[1] ?? prev.weekKey;
  const label =
    direction === "up"
      ? `+${deltaPoints} pts vs ${shortWeek}`
      : direction === "down"
        ? `-${Math.abs(deltaPoints)} pts vs ${shortWeek}`
        : `Steady vs ${shortWeek}`;

  return {
    previousWeekKey: prev.weekKey,
    previousScore,
    previousGrade: prev.grade,
    deltaPoints,
    direction,
    label,
  };
}

function clampProcessScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Pure comparison helper comparing any persisted Weekly Review snapshot
 * against the live current Process Score and ISO week key.
 */
export function computeSnapshotComparisonVsCurrent(
  snapshot: WeeklyReviewSnapshotRecord,
  currentScore: number,
  currentWeekKey: string,
): WeeklySnapshotComparison {
  const safeSnap = clampProcessScore(snapshot.processScore);
  const safeCurrent = clampProcessScore(currentScore);
  const deltaPoints = safeCurrent - safeSnap;
  const direction: WeeklySnapshotComparison["direction"] =
    deltaPoints > 0 ? "up" : deltaPoints < 0 ? "down" : "flat";
  const isCurrentWeek = snapshot.weekKey === currentWeekKey;
  const weekSegment = snapshot.weekKey.split("-")[1];
  const shortWeek = weekSegment ? weekSegment : snapshot.weekKey;

  let label: string;
  if (isCurrentWeek && deltaPoints === 0) {
    label = "Current week baseline";
  } else if (deltaPoints > 0) {
    label = `+${deltaPoints} pts vs ${shortWeek}`;
  } else if (deltaPoints < 0) {
    label = `${deltaPoints} pts vs ${shortWeek}`;
  } else {
    label = `Same score as ${shortWeek}`;
  }

  return {
    weekKey: snapshot.weekKey,
    dateStamp: snapshot.dateStamp,
    snapshotScore: safeSnap,
    snapshotGrade: snapshot.grade,
    currentScore: safeCurrent,
    deltaPoints,
    direction,
    isCurrentWeek,
    label,
  };
}

/**
 * Pure computation combining all 4 personal trading pillars (Personal Risk Rules,
 * Sleep-Well Discipline Streak, Trade Journal Execution, and Portfolio Book)
 * into a deterministic Weekly Process Score (0–100) and Grade (A–D).
 */
export function computeWeeklyReviewSummary({
  riskProfile,
  streakSummary,
  journalEntries,
  portfolioState,
}: ComputeWeeklyReviewSummaryInput): WeeklyReviewSummary {
  // 1. Personal Risk Rules
  const usAccountUsd = Number.isFinite(riskProfile.usAccountUsd)
    ? riskProfile.usAccountUsd
    : 0;
  const hkAccountHkd = Number.isFinite(riskProfile.hkAccountHkd)
    ? riskProfile.hkAccountHkd
    : 0;
  const defaultRiskPct = Number.isFinite(riskProfile.defaultRiskPct)
    ? riskProfile.defaultRiskPct
    : 1;
  const maxSingleNameCapPct = Number.isFinite(riskProfile.maxSingleNameCapPct)
    ? riskProfile.maxSingleNameCapPct
    : 30;
  const usMaxLossPerTrade = round2(usAccountUsd * (defaultRiskPct / 100));
  const hkMaxLossPerTrade = round2(hkAccountHkd * (defaultRiskPct / 100));

  const riskRules: WeeklyReviewRiskRulesSummary = {
    usAccountUsd,
    hkAccountHkd,
    defaultRiskPct,
    maxSingleNameCapPct,
    preferredBroker: riskProfile.preferredBroker,
    customized: Boolean(riskProfile.customized),
    usMaxLossPerTrade,
    hkMaxLossPerTrade,
  };

  // 2. Sleep-Well Discipline
  const completedLast7Days = streakSummary.cells
    .slice(-7)
    .filter((cell) => cell.completed).length;

  const discipline: WeeklyReviewDisciplineSummary = {
    todayKey: streakSummary.todayKey,
    currentStreakDays: Math.max(0, streakSummary.currentStreakDays),
    bestStreakDays: Math.max(0, streakSummary.bestStreakDays),
    completedLast7Days,
    completedLast30Days: Math.max(0, streakSummary.completedLast30Days),
    consistency30dPct: Math.max(
      0,
      Math.min(100, Math.round(streakSummary.consistencyPct)),
    ),
    todayCompleted: Boolean(streakSummary.todayCompleted),
  };

  // 3. Trade Journal Execution
  const journalStats = computeJournalDisciplineStats(journalEntries);
  let hitTargetCount = 0;
  let stoppedCount = 0;
  let withinRiskCapCount = 0;
  const stopProtectedTickers = new Set<string>();

  for (const entry of journalEntries) {
    if (entry.status === "hit_target") hitTargetCount += 1;
    else if (entry.status === "stopped") stoppedCount += 1;

    if (
      Number.isFinite(entry.riskPct) &&
      entry.riskPct > 0 &&
      entry.riskPct <= defaultRiskPct + 0.001
    ) {
      withinRiskCapCount += 1;
    }

    if (hasValidDirectionalStop(entry)) {
      stopProtectedTickers.add(normalizeTicker(entry.ticker));
    }
  }

  const withinRiskCapPct =
    journalStats.total > 0
      ? round1((withinRiskCapCount / journalStats.total) * 100)
      : null;

  const journal: WeeklyReviewJournalSummary = {
    total: journalStats.total,
    openCount: journalStats.openCount,
    closedCount: journalStats.closedCount,
    hitTargetCount,
    stoppedCount,
    winRatePct: journalStats.winRatePct,
    expectancyR: journalStats.expectancyR,
    netR: journalStats.totalRealizedR,
    withDefinedStopPct: journalStats.withDefinedStopPct,
    avgRiskPct: journalStats.avgRiskPct,
    avgPlannedRr: journalStats.avgPlannedRr,
    withinRiskCapPct,
  };

  // 4. Portfolio Book
  const holdings = portfolioState.holdings ?? [];
  let hkexHoldingsCount = 0;
  let usHoldingsCount = 0;
  let stopProtectedHoldingsCount = 0;

  for (const holding of holdings) {
    if (isHkHolding(holding.ticker, holding.currency)) {
      hkexHoldingsCount += 1;
    } else {
      usHoldingsCount += 1;
    }
    if (stopProtectedTickers.has(normalizeTicker(holding.ticker))) {
      stopProtectedHoldingsCount += 1;
    }
  }

  const idleCashUsd = Number.isFinite(portfolioState.idleCashUsd)
    ? Math.max(0, round2(portfolioState.idleCashUsd))
    : 0;
  const idleCashHkd = Number.isFinite(portfolioState.idleCashHkd)
    ? Math.max(0, round2(portfolioState.idleCashHkd))
    : 0;

  const portfolio: WeeklyReviewPortfolioSummary = {
    holdingsCount: holdings.length,
    hkexHoldingsCount,
    usHoldingsCount,
    stopProtectedHoldingsCount,
    idleCashUsd,
    idleCashHkd,
  };

  // Deterministic Weekly Process Score (0–100) across 4 disciplined habit pillars
  // Pillar 1: Sleep-Well Discipline (0–30 pts)
  const discipline7dPts = Math.round((completedLast7Days / 7) * 20);
  const disciplineStreakPts =
    discipline.currentStreakDays >= 7
      ? 6
      : discipline.currentStreakDays >= 3
        ? 4
        : discipline.currentStreakDays >= 1
          ? 2
          : 0;
  const discipline30dPts =
    discipline.consistency30dPct >= 70
      ? 4
      : discipline.consistency30dPct >= 40
        ? 2
        : discipline.consistency30dPct >= 15
          ? 1
          : 0;
  const disciplineScore = Math.min(
    30,
    discipline7dPts + disciplineStreakPts + discipline30dPts,
  );

  // Pillar 2: Personal Risk Rules (0–20 pts)
  const riskCustomizedPts = riskRules.customized ? 10 : 0;
  const riskCapPts =
    defaultRiskPct <= 1.5 ? 5 : defaultRiskPct <= 2.0 ? 3 : 0;
  const singleNameCapPts =
    maxSingleNameCapPct <= 35 ? 5 : maxSingleNameCapPct <= 45 ? 3 : 0;
  const riskRulesScore = Math.min(
    20,
    riskCustomizedPts + riskCapPts + singleNameCapPts,
  );

  // Pillar 3: Trade Journal Execution (0–30 pts)
  const loggedPts = journal.total >= 3 ? 6 : journal.total >= 1 ? 3 : 0;
  const closedPts =
    journal.closedCount >= 2 ? 8 : journal.closedCount === 1 ? 4 : 0;
  const definedStopsPts =
    journal.total > 0 && journal.withDefinedStopPct != null
      ? Math.round((journal.withDefinedStopPct / 100) * 8)
      : 0;
  const withinCapPts =
    journal.total > 0
      ? Math.round((withinRiskCapCount / journal.total) * 8)
      : 0;
  const journalScore = Math.min(
    30,
    loggedPts + closedPts + definedStopsPts + withinCapPts,
  );

  // Pillar 4: Portfolio Book & Stop Protection (0–20 pts)
  const hasIdleCash = idleCashUsd > 0 || idleCashHkd > 0;
  const holdingsTrackedPts =
    portfolio.holdingsCount >= 2
      ? 8
      : portfolio.holdingsCount === 1
        ? 5
        : hasIdleCash
          ? 2
          : 0;
  const diversificationPts =
    (hkexHoldingsCount > 0 && usHoldingsCount > 0) ||
    portfolio.holdingsCount >= 3
      ? 4
      : portfolio.holdingsCount === 2
        ? 2
        : 0;
  const stopProtectionPts =
    portfolio.holdingsCount === 0
      ? 0
      : stopProtectedHoldingsCount > 0
        ? Math.round(
            (stopProtectedHoldingsCount / portfolio.holdingsCount) * 8,
          )
        : journal.total > 0 && journal.withDefinedStopPct === 100
          ? 4
          : 0;
  const portfolioScore = Math.min(
    20,
    holdingsTrackedPts + diversificationPts + stopProtectionPts,
  );

  const processScore = Math.max(
    0,
    Math.min(
      100,
      disciplineScore + riskRulesScore + journalScore + portfolioScore,
    ),
  );
  const grade = resolveGrade(processScore);

  return {
    processScore,
    grade,
    gradeLabel: GRADE_LABELS[grade],
    breakdown: {
      discipline: disciplineScore,
      riskRules: riskRulesScore,
      journal: journalScore,
      portfolio: portfolioScore,
    },
    riskRules,
    discipline,
    journal,
    portfolio,
  };
}

/**
 * Pure Markdown builder producing a Notion / Obsidian / Apple Notes-ready
 * Weekly Execution & Discipline Review packet with structured tables and a
 * 3-point Sunday Pre-Market Checklist.
 *
 * When `options?.maskBalances` is true, US/HKEX account balances, max-loss
 * dollar amounts, and idle cash dollar amounts are replaced with `••••` while
 * preserving `%` risk rules, process scores, R-multiples, streaks, and counts.
 */
export function buildWeeklyReviewMarkdown(
  summary: WeeklyReviewSummary,
  nowOrDateStamp?: Date | string,
  options?: BuildWeeklyReviewMarkdownOptions,
): string {
  const dateStamp = resolveDateStamp(nowOrDateStamp, summary.discipline.todayKey);
  const maskBalances = Boolean(options?.maskBalances);
  const { riskRules, discipline, journal, portfolio } = summary;

  const usEquityDisplay = maskBalances
    ? MASKED_BALANCE
    : fmtCash(riskRules.usAccountUsd, "$");
  const hkEquityDisplay = maskBalances
    ? MASKED_BALANCE
    : fmtCash(riskRules.hkAccountHkd, "HK$");
  const usMaxLossDisplay = maskBalances
    ? MASKED_BALANCE
    : fmtCash(riskRules.usMaxLossPerTrade, "$");
  const hkMaxLossDisplay = maskBalances
    ? MASKED_BALANCE
    : fmtCash(riskRules.hkMaxLossPerTrade, "HK$");
  const idleCashUsdDisplay = maskBalances
    ? MASKED_BALANCE
    : fmtCash(portfolio.idleCashUsd, "$");
  const idleCashHkdDisplay = maskBalances
    ? MASKED_BALANCE
    : fmtCash(portfolio.idleCashHkd, "HK$");

  const riskCapValue = `${fmtRiskPct(riskRules.defaultRiskPct)}% (${usMaxLossDisplay} US / ${hkMaxLossDisplay} HKEX max loss)`;

  const loggedPlansValue = `${journal.total} total (${journal.openCount} open · ${journal.closedCount} closed)`;
  const winRateValue =
    journal.winRatePct != null && journal.closedCount > 0
      ? `${fmtPct(journal.winRatePct)}% (${journal.hitTargetCount}/${journal.closedCount} hit target)`
      : "—";
  const expectancyValue =
    journal.expectancyR != null ? fmtSignedR2(journal.expectancyR) : "—";
  const netRValue = journal.netR != null ? fmtSignedR2(journal.netR) : "—";
  const definedStopsValue =
    journal.withDefinedStopPct != null
      ? `${fmtPct(journal.withDefinedStopPct)}%`
      : "—";
  const withinCapValue =
    journal.withinRiskCapPct != null
      ? `${fmtPct(journal.withinRiskCapPct)}% (≤${fmtRiskPct(
          riskRules.defaultRiskPct,
        )}% cap)`
      : "—";

  const stopProtectedValue =
    portfolio.holdingsCount > 0
      ? `${portfolio.stopProtectedHoldingsCount}/${portfolio.holdingsCount} holdings linked to hard stops`
      : "—";

  const scoreDelta = options?.scoreDelta ?? null;

  const lines: string[] = [
    `# MarketPulse — Weekly Execution & Discipline Review (${dateStamp})`,
    "",
    `**Weekly Process Score:** ${summary.processScore}/100 · **Grade ${summary.grade}** (${summary.gradeLabel})`,
    ...(scoreDelta
      ? [
          `- **Week-over-Week Trend:** ${scoreDelta.label} (prev ${scoreDelta.previousScore}/100 · Grade ${scoreDelta.previousGrade})`,
        ]
      : []),
    "",
    "## 1. Personal Risk Rules",
    "",
    "| Rule | Setting |",
    "| --- | --- |",
    `| US Account Equity | ${escapeMarkdownTableCell(usEquityDisplay)} |`,
    `| HKEX Account Equity | ${escapeMarkdownTableCell(hkEquityDisplay)} |`,
    `| Risk per Trade | ${escapeMarkdownTableCell(riskCapValue)} |`,
    `| Max Single-Name Cap | ${riskRules.maxSingleNameCapPct}% |`,
    `| Preferred Broker | ${escapeMarkdownTableCell(riskRules.preferredBroker)} |`,
    `| Profile Status | ${riskRules.customized ? "Customized" : "Platform Default"} |`,
    "",
    "## 2. Sleep-Well Discipline Streak",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Current Streak | ${discipline.currentStreakDays}d |`,
    `| Best Streak | ${discipline.bestStreakDays}d |`,
    `| Last 7d Consistency | ${discipline.completedLast7Days}/7 |`,
    `| 30-Day Completion Rate | ${discipline.consistency30dPct}% (${discipline.completedLast30Days}/30 days) |`,
    `| Today's Ritual (HKT) | ${discipline.todayCompleted ? "Complete" : "Pending"} |`,
    "",
    "## 3. Trade Journal Autopsy",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Logged Plans | ${escapeMarkdownTableCell(loggedPlansValue)} |`,
    `| Closed Win Rate | ${escapeMarkdownTableCell(winRateValue)} |`,
    `| Realized Expectancy | ${escapeMarkdownTableCell(expectancyValue)} |`,
    `| Net Realized R | ${escapeMarkdownTableCell(netRValue)} |`,
    `| Defined Hard Stops | ${escapeMarkdownTableCell(definedStopsValue)} |`,
    `| Within Risk Cap | ${escapeMarkdownTableCell(withinCapValue)} |`,
    "",
    "## 4. Portfolio Snapshot",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Total Holdings | ${portfolio.holdingsCount} |`,
    `| Market Split | HKEX ${portfolio.hkexHoldingsCount} · US ${portfolio.usHoldingsCount} |`,
    `| Stop Protection | ${escapeMarkdownTableCell(stopProtectedValue)} |`,
    `| Idle Cash | ${escapeMarkdownTableCell(`${idleCashUsdDisplay} US · ${idleCashHkdDisplay} HKEX`)} |`,
    "",
    "## 5. Sunday Pre-Market Checklist",
    "",
    `- [ ] **Audit Stops & Risk Cap:** Confirm every open position and GTC stop sits within your ${fmtRiskPct(riskRules.defaultRiskPct)}% risk limit (${usMaxLossDisplay} US / ${hkMaxLossDisplay} HKEX) on ${riskRules.preferredBroker}.`,
    `- [ ] **Check Concentration & Earnings Gaps:** Verify no single holding breaches your ${riskRules.maxSingleNameCapPct}% cap across ${portfolio.holdingsCount} tracked ${portfolio.holdingsCount === 1 ? "holding" : "holdings"} (${portfolio.hkexHoldingsCount} HKEX · ${portfolio.usHoldingsCount} US) and halve size into upcoming earnings.`,
    `- [ ] **Stage Monday HKT & US Plan:** Pre-arm alert levels before HKEX 09:30 HKT / US cash open and pass any setup below 2.0:1 reward-to-risk.`,
    "",
    "> Generated by MarketPulse · Weekly Execution & Discipline Packet · Not financial advice.",
  ];

  return lines.join("\n");
}

function gradeBadgeStyle(grade: WeeklyReviewGrade): React.CSSProperties {
  if (grade === "A") {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
      borderColor: "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
    };
  }
  if (grade === "B") {
    return {
      backgroundColor: "var(--al-amber-bg)",
      color: "var(--al-amber-fg)",
      borderColor: "color-mix(in srgb, var(--al-gold) 42%, transparent)",
    };
  }
  if (grade === "D") {
    return {
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
      borderColor: "color-mix(in srgb, var(--al-bearish) 34%, transparent)",
    };
  }
  return {
    backgroundColor: "var(--al-surface)",
    color: "var(--al-on-surface-muted)",
    borderColor: "var(--al-outline)",
  };
}

function scoreBarFillColor(grade: WeeklyReviewGrade): string {
  if (grade === "A") return "var(--al-bullish)";
  if (grade === "B") return "var(--al-gold)";
  if (grade === "D") return "var(--al-bearish)";
  return "var(--al-on-surface-muted)";
}

function signedRColor(value: number | null): string {
  if (value == null || value === 0) return "var(--al-on-surface-muted)";
  return value > 0 ? "var(--al-green-fg)" : "var(--al-red-fg)";
}

function pillarBarFillColor(pct: number): string {
  if (pct >= 80) return "var(--al-bullish)";
  if (pct >= 50) return "var(--al-gold)";
  if (pct > 0) return "var(--al-amber-fg)";
  return "var(--al-on-surface-muted)";
}

function pillarScoreTextColor(pct: number): string {
  if (pct >= 80) return "var(--al-green-fg)";
  if (pct >= 50) return "var(--al-gold)";
  if (pct > 0) return "var(--al-amber-fg)";
  return "var(--al-on-surface-muted)";
}

const PILLAR_TIE_BREAK_ORDER: readonly WeeklyReviewPillarKey[] = [
  "discipline",
  "riskRules",
  "journal",
  "portfolio",
];

/**
 * Pure coaching helper identifying the lowest-scoring Weekly Process pillar
 * (by completion ratio against each pillar's point cap, with deterministic
 * tie-break order: discipline -> riskRules -> journal -> portfolio) and
 * returning a crisp 1-line prescription to upgrade to the next Grade.
 */
export function getLowestProcessPillarTip(
  summary: WeeklyReviewSummary,
): LowestProcessPillarTip {
  if (summary.processScore >= 95) {
    return {
      pillar: null,
      title: "Grade A Maintained",
      tip: "All 4 pillars operating at institutional discipline.",
    };
  }

  let lowestKey: WeeklyReviewPillarKey = "discipline";
  let lowestRatio = Number.POSITIVE_INFINITY;

  for (const key of PILLAR_TIE_BREAK_ORDER) {
    const max = WEEKLY_REVIEW_PILLAR_MAX[key];
    const score = Math.max(0, Math.min(max, summary.breakdown[key] ?? 0));
    const ratio = score / max;
    if (ratio < lowestRatio) {
      lowestRatio = ratio;
      lowestKey = key;
    }
  }

  const headroom = Math.max(
    0,
    WEEKLY_REVIEW_PILLAR_MAX[lowestKey] - (summary.breakdown[lowestKey] ?? 0),
  );

  if (lowestKey === "discipline") {
    return {
      pillar: "discipline",
      title: "Upgrade Sleep-Well Discipline",
      tip: summary.discipline.todayCompleted
        ? `Extend your ${summary.discipline.currentStreakDays}d streak toward 7/7 nights next week to unlock up to +${headroom} pts.`
        : `Complete tonight's 3-step Sleep-Well check-in and build a 5+/7 night streak to unlock up to +${headroom} pts.`,
    };
  }

  if (lowestKey === "riskRules") {
    return {
      pillar: "riskRules",
      title: "Upgrade Personal Risk Rules",
      tip: !summary.riskRules.customized
        ? `Customize your US/HKEX risk rules above (≤1.5% risk cap & ≤35% single-name cap) to gain +${headroom} pts immediately.`
        : `Tighten risk per trade to ≤1.5% and single-name cap to ≤35% to capture the remaining +${headroom} pts.`,
    };
  }

  if (lowestKey === "journal") {
    const riskCapLabel = `${fmtRiskPct(summary.riskRules.defaultRiskPct)}%`;
    return {
      pillar: "journal",
      title: "Upgrade Trade Journal Execution",
      tip:
        summary.journal.total === 0
          ? `Log your next trade plan with a hard stop within your ${riskCapLabel} risk cap to unlock up to +${headroom} pts.`
          : summary.journal.closedCount < 2
            ? `Close out at least 2 journaled setups with defined hard stops inside your ${riskCapLabel} cap for up to +${headroom} pts.`
            : `Keep 100% of logged trades with hard stops inside your ${riskCapLabel} risk cap to recover +${headroom} pts.`,
    };
  }

  return {
    pillar: "portfolio",
    title: "Upgrade Portfolio Stop Protection",
    tip:
      summary.portfolio.holdingsCount === 0
        ? `Track your core US & HKEX holdings and link hard stops to unlock up to +${headroom} pts.`
        : `Link hard stop-loss plans to all ${summary.portfolio.holdingsCount} tracked holdings (${summary.portfolio.stopProtectedHoldingsCount}/${summary.portfolio.holdingsCount} covered) for +${headroom} pts.`,
  };
}

/**
 * Maps the lowest-scoring Weekly Process pillar to its 1-click destination
 * so busy traders can immediately remediate their weakest habit pillar.
 */
export function getWeakestPillarAction(
  pillar: WeeklyReviewPillarKey | null,
): WeakestPillarAction | null {
  switch (pillar) {
    case "discipline":
      return { href: "#discipline-heatmap", label: "Log Check-In →" };
    case "riskRules":
      return { href: "#risk-defaults", label: "Tune Risk Rules →" };
    case "journal":
      return { href: "#trade-journal", label: "Log Trade Plan →" };
    case "portfolio":
      return { href: "/portfolio", label: "Open Portfolio →" };
    default:
      return null;
  }
}

const PILLAR_SORT_OPTIONS: ReadonlyArray<{
  mode: WeeklyPillarSortMode;
  label: string;
}> = [
  { mode: "default", label: "Default" },
  { mode: "weakest", label: "Weakest First" },
  { mode: "strongest", label: "Strongest First" },
];

const PILLAR_ICON_MAP = {
  discipline: Flame,
  riskRules: ShieldCheck,
  journal: NotebookText,
  portfolio: Briefcase,
} as const;

/**
 * Pure non-mutating sorter for the 4 Weekly Process Score pillars.
 * - `"default"`: preserves original order (`discipline`, `riskRules`, `journal`, `portfolio`).
 * - `"weakest"`: sorts by lowest `pct` -> largest point gap (`max - score`) -> original order.
 * - `"strongest"`: sorts by highest `pct` -> highest `score` -> original order.
 */
export function sortWeeklyReviewPillars<
  T extends {
    key: WeeklyReviewPillarKey;
    pct: number;
    score: number;
    max: number;
  },
>(rows: readonly T[], sortBy: WeeklyPillarSortMode = "default"): T[] {
  if (sortBy === "default") {
    return [...rows];
  }

  const indexed = rows.map((row, index) => ({ row, index }));

  indexed.sort((a, b) => {
    const pctA = Number.isFinite(a.row.pct) ? a.row.pct : 0;
    const pctB = Number.isFinite(b.row.pct) ? b.row.pct : 0;

    if (sortBy === "weakest") {
      const pctDiff = pctA - pctB;
      if (pctDiff !== 0) return pctDiff;
      const maxA = Number.isFinite(a.row.max) ? a.row.max : 0;
      const maxB = Number.isFinite(b.row.max) ? b.row.max : 0;
      const scoreA = Number.isFinite(a.row.score) ? a.row.score : 0;
      const scoreB = Number.isFinite(b.row.score) ? b.row.score : 0;
      const gapA = Math.max(0, maxA - scoreA);
      const gapB = Math.max(0, maxB - scoreB);
      const gapDiff = gapB - gapA;
      if (gapDiff !== 0) return gapDiff;
      return a.index - b.index;
    }

    const pctDiff = pctB - pctA;
    if (pctDiff !== 0) return pctDiff;
    const scoreA = Number.isFinite(a.row.score) ? a.row.score : 0;
    const scoreB = Number.isFinite(b.row.score) ? b.row.score : 0;
    const scoreDiff = scoreB - scoreA;
    if (scoreDiff !== 0) return scoreDiff;
    return a.index - b.index;
  });

  return indexed.map((entry) => entry.row);
}

/**
 * Pure inspector-drawer builder returning privacy-safe coaching detail, point
 * upside, and direct navigation CTA for any of the 4 Weekly Process pillars.
 * Never embeds raw account dollar balances or idle cash dollar amounts.
 */
export function buildWeeklyPillarInspectorDetail(
  key: WeeklyReviewPillarKey,
  summary: WeeklyReviewSummary,
): WeeklyPillarInspectorDetail {
  const max = WEEKLY_REVIEW_PILLAR_MAX[key];
  const rawScore = summary.breakdown[key];
  const score = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(max, Math.round(rawScore)))
    : 0;
  const pct = Math.round((score / max) * 100);
  const pointsAvailable = Math.max(0, max - score);
  const statusLabel =
    pointsAvailable === 0
      ? "Maxed"
      : pct >= 80
        ? "Strong"
        : pct >= 50
          ? "Building"
          : "Focus Area";

  const action = getWeakestPillarAction(key)!;
  const { discipline, riskRules, journal, portfolio } = summary;

  if (key === "discipline") {
    const detail =
      pointsAvailable === 0
        ? `${discipline.currentStreakDays}d streak (${discipline.completedLast7Days}/7 last 7d · ${discipline.consistency30dPct}% 30d consistency) — full ${max}/${max} discipline credit locked in.`
        : `${discipline.currentStreakDays}d streak · ${discipline.completedLast7Days}/7 last 7d · ${discipline.consistency30dPct}% 30d rate. ${
            discipline.todayCompleted
              ? "Extend your streak toward 7/7 nights and ≥70% 30d consistency"
              : "Complete tonight's 3-step Sleep-Well check-in and build toward 7/7 nights"
          } to unlock up to +${pointsAvailable} pts.`;

    return {
      key,
      label: "Sleep-Well Discipline",
      score,
      max,
      pct,
      pointsAvailable,
      statusLabel,
      detail,
      ctaLabel: action.label,
      ctaHref: action.href,
    };
  }

  if (key === "riskRules") {
    const riskCapLabel = `${fmtRiskPct(riskRules.defaultRiskPct)}%`;
    const detail =
      pointsAvailable === 0
        ? `Customized ${riskCapLabel} risk cap & ${riskRules.maxSingleNameCapPct}% single-name limit on ${riskRules.preferredBroker} — full ${max}/${max} risk-rule credit locked in.`
        : `Risk cap ${riskCapLabel} · single-name cap ${riskRules.maxSingleNameCapPct}% · ${riskRules.preferredBroker}. ${
            !riskRules.customized
              ? `Customize your US/HKEX risk rules above (≤1.5% risk cap & ≤35% single-name cap) to unlock +${pointsAvailable} pts immediately.`
              : `Tighten risk per trade to ≤1.5% and single-name cap to ≤35% to unlock the remaining +${pointsAvailable} pts.`
          }`;

    return {
      key,
      label: "Personal Risk Rules",
      score,
      max,
      pct,
      pointsAvailable,
      statusLabel,
      detail,
      ctaLabel: action.label,
      ctaHref: action.href,
    };
  }

  if (key === "journal") {
    const riskCapLabel = `${fmtRiskPct(riskRules.defaultRiskPct)}%`;
    let detail: string;
    if (pointsAvailable === 0) {
      const expSuffix =
        journal.expectancyR != null
          ? ` · ${fmtSignedR2(journal.expectancyR)} exp`
          : "";
      detail = `${journal.total} logged plans (${journal.closedCount} closed · 100% hard stops within ${riskCapLabel} cap${expSuffix}) — full ${max}/${max} journal credit locked in.`;
    } else if (journal.total === 0) {
      detail = `0 plans logged so far. Log at least 3 trade plans (2+ closed) with defined hard stops inside your ${riskCapLabel} risk cap to unlock up to +${pointsAvailable} pts.`;
    } else {
      const stopsText =
        journal.withDefinedStopPct != null
          ? `${fmtPct(journal.withDefinedStopPct)}%`
          : "0%";
      const capText =
        journal.withinRiskCapPct != null
          ? `${fmtPct(journal.withinRiskCapPct)}%`
          : "0%";
      const nextStep =
        journal.closedCount < 2
          ? "Close 2+ setups with hard stops inside your risk cap"
          : journal.total < 3
            ? "Log at least 3 setups with hard stops inside your risk cap"
            : "Keep 100% of logged trades with hard stops inside your risk cap";
      detail = `${journal.total} logged (${journal.closedCount} closed · ${stopsText} hard stops · ${capText} within ${riskCapLabel} cap). ${nextStep} to unlock +${pointsAvailable} pts.`;
    }

    return {
      key,
      label: "Trade Journal Execution",
      score,
      max,
      pct,
      pointsAvailable,
      statusLabel,
      detail,
      ctaLabel: action.label,
      ctaHref: action.href,
    };
  }

  const holdingsNoun = portfolio.holdingsCount === 1 ? "holding" : "holdings";
  let detail: string;
  if (pointsAvailable === 0) {
    detail = `${portfolio.holdingsCount} tracked ${holdingsNoun} (HKEX ${portfolio.hkexHoldingsCount} · US ${portfolio.usHoldingsCount}) with ${portfolio.stopProtectedHoldingsCount}/${portfolio.holdingsCount} stop-linked — full ${max}/${max} portfolio credit locked in.`;
  } else if (portfolio.holdingsCount === 0) {
    detail = `0 holdings tracked across HKEX & US. Track 2+ core holdings across both markets and link hard stop-loss plans to unlock up to +${pointsAvailable} pts.`;
  } else {
    const nextStep =
      portfolio.stopProtectedHoldingsCount < portfolio.holdingsCount
        ? "Link hard stop-loss plans to every tracked holding"
        : "Diversify across HKEX & US (or 3+ positions)";
    detail = `${portfolio.holdingsCount} ${holdingsNoun} tracked (HKEX ${portfolio.hkexHoldingsCount} · US ${portfolio.usHoldingsCount} · ${portfolio.stopProtectedHoldingsCount}/${portfolio.holdingsCount} stop-linked). ${nextStep} to unlock +${pointsAvailable} pts.`;
  }

  return {
    key,
    label: "Portfolio Stop Protection",
    score,
    max,
    pct,
    pointsAvailable,
    statusLabel,
    detail,
    ctaLabel: action.label,
    ctaHref: action.href,
  };
}

export function WeeklyReviewPacketCard({
  todayHktKey,
  now,
}: WeeklyReviewPacketCardProps = {}) {
  const riskProfile = usePersonalRiskProfile();
  const disciplineHistory = useDisciplineHistory();
  const journalEntries = useTradeJournal();
  const portfolioState = usePortfolioState();
  const reviewHistory = useSyncExternalStore(
    subscribeWeeklyReviewHistory,
    readWeeklyReviewHistory,
    getServerWeeklyReviewHistorySnapshot,
  );
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  const [hideBalances, setHideBalances] = useState(false);
  const [copiedReview, setCopiedReview] = useState(false);
  const [savedMarkdown, setSavedMarkdown] = useState(false);
  const [savedShareCard, setSavedShareCard] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState(false);
  const [selectedHistoryWeekKey, setSelectedHistoryWeekKey] = useState<
    string | null
  >(null);
  const [pillarSort, setPillarSort] =
    useState<WeeklyPillarSortMode>("default");
  const [inspectedPillarKey, setInspectedPillarKey] =
    useState<WeeklyReviewPillarKey | null>(null);

  const mountedRef = useRef(true);
  const copyTimerRef = useRef<number | null>(null);
  const downloadTimerRef = useRef<number | null>(null);
  const shareCardTimerRef = useRef<number | null>(null);
  const snapshotTimerRef = useRef<number | null>(null);
  const revokeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (typeof window !== "undefined") {
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
          copyTimerRef.current = null;
        }
        if (downloadTimerRef.current !== null) {
          window.clearTimeout(downloadTimerRef.current);
          downloadTimerRef.current = null;
        }
        if (shareCardTimerRef.current !== null) {
          window.clearTimeout(shareCardTimerRef.current);
          shareCardTimerRef.current = null;
        }
        if (snapshotTimerRef.current !== null) {
          window.clearTimeout(snapshotTimerRef.current);
          snapshotTimerRef.current = null;
        }
        if (revokeTimerRef.current !== null) {
          window.clearTimeout(revokeTimerRef.current);
          revokeTimerRef.current = null;
        }
      }
    };
  }, []);

  const resolvedTodayKey = useMemo(() => {
    if (todayHktKey) return todayHktKey;
    return getDisciplineHktDateKey(now);
  }, [todayHktKey, now]);

  const streakSummary = useMemo(
    () => computeDisciplineStreak(disciplineHistory, resolvedTodayKey),
    [disciplineHistory, resolvedTodayKey],
  );

  const summary = useMemo(
    () =>
      computeWeeklyReviewSummary({
        riskProfile,
        streakSummary,
        journalEntries,
        portfolioState,
      }),
    [riskProfile, streakSummary, journalEntries, portfolioState],
  );

  const dateStamp = useMemo(
    () => resolveDateStamp(now, summary.discipline.todayKey),
    [now, summary.discipline.todayKey],
  );

  const currentWeekKey = useMemo(() => getIsoWeekKey(dateStamp), [dateStamp]);
  const currentShortWeek = useMemo(
    () => currentWeekKey.split("-")[1] ?? currentWeekKey,
    [currentWeekKey],
  );

  const currentWeekLogged = useMemo(
    () => reviewHistory.some((rec) => rec.weekKey === currentWeekKey),
    [reviewHistory, currentWeekKey],
  );

  const scoreDelta = useMemo(
    () =>
      computeWeeklyReviewScoreDelta(
        summary.processScore,
        reviewHistory,
        currentWeekKey,
      ),
    [summary.processScore, reviewHistory, currentWeekKey],
  );

  const visibleHistory = useMemo(
    () => reviewHistory.slice(-MAX_WEEKLY_REVIEW_SNAPSHOTS),
    [reviewHistory],
  );

  const inspectedSnapshot = useMemo(
    () =>
      selectedHistoryWeekKey
        ? (visibleHistory.find((s) => s.weekKey === selectedHistoryWeekKey) ??
          null)
        : null,
    [selectedHistoryWeekKey, visibleHistory],
  );

  const inspectedComparison = useMemo(
    () =>
      inspectedSnapshot
        ? computeSnapshotComparisonVsCurrent(
            inspectedSnapshot,
            summary.processScore,
            currentWeekKey,
          )
        : null,
    [inspectedSnapshot, summary.processScore, currentWeekKey],
  );

  const formatScore = useCallback((v: number) => `${Math.round(v)}/100`, []);
  const formatOutOf30 = useCallback((v: number) => `${Math.round(v)}/30`, []);
  const formatOutOf20 = useCallback((v: number) => `${Math.round(v)}/20`, []);

  const lowestPillarTip = useMemo(
    () => getLowestProcessPillarTip(summary),
    [summary],
  );

  const weakestPillarAction = useMemo(
    () => getWeakestPillarAction(lowestPillarTip.pillar),
    [lowestPillarTip.pillar],
  );

  const handleTogglePrivacyMask = useCallback(() => {
    playDeskSound("tick");
    setHideBalances((prev) => !prev);
  }, []);

  const handleSelectHistoryWeek = useCallback((weekKey: string) => {
    playDeskSound("tick");
    setSelectedHistoryWeekKey((prev) => (prev === weekKey ? null : weekKey));
  }, []);

  const handleCloseHistoryInspector = useCallback(() => {
    playDeskSound("tick");
    setSelectedHistoryWeekKey(null);
  }, []);

  const handleSelectPillarSort = useCallback(
    (nextSort: WeeklyPillarSortMode) => {
      if (nextSort === pillarSort) return;
      playDeskSound("tick");
      setPillarSort(nextSort);
    },
    [pillarSort],
  );

  const handleTogglePillarInspector = useCallback(
    (key: WeeklyReviewPillarKey) => {
      playDeskSound("tick");
      setInspectedPillarKey((prev) => (prev === key ? null : key));
    },
    [],
  );

  const handleClosePillarInspector = useCallback(() => {
    playDeskSound("tick");
    setInspectedPillarKey(null);
  }, []);

  const pillarBreakdownRows = useMemo(
    () => [
      {
        key: "discipline" as const,
        label: "Discipline",
        score: summary.breakdown.discipline,
        max: WEEKLY_REVIEW_PILLAR_MAX.discipline,
        pct: Math.round(
          (summary.breakdown.discipline / WEEKLY_REVIEW_PILLAR_MAX.discipline) *
            100,
        ),
        format: formatOutOf30,
        Icon: Flame,
      },
      {
        key: "riskRules" as const,
        label: "Risk Rules",
        score: summary.breakdown.riskRules,
        max: WEEKLY_REVIEW_PILLAR_MAX.riskRules,
        pct: Math.round(
          (summary.breakdown.riskRules / WEEKLY_REVIEW_PILLAR_MAX.riskRules) *
            100,
        ),
        format: formatOutOf20,
        Icon: ShieldCheck,
      },
      {
        key: "journal" as const,
        label: "Journal",
        score: summary.breakdown.journal,
        max: WEEKLY_REVIEW_PILLAR_MAX.journal,
        pct: Math.round(
          (summary.breakdown.journal / WEEKLY_REVIEW_PILLAR_MAX.journal) * 100,
        ),
        format: formatOutOf30,
        Icon: NotebookText,
      },
      {
        key: "portfolio" as const,
        label: "Portfolio",
        score: summary.breakdown.portfolio,
        max: WEEKLY_REVIEW_PILLAR_MAX.portfolio,
        pct: Math.round(
          (summary.breakdown.portfolio / WEEKLY_REVIEW_PILLAR_MAX.portfolio) *
            100,
        ),
        format: formatOutOf20,
        Icon: Briefcase,
      },
    ],
    [summary.breakdown, formatOutOf30, formatOutOf20],
  );

  const sortedPillarRows = useMemo(
    () => sortWeeklyReviewPillars(pillarBreakdownRows, pillarSort),
    [pillarBreakdownRows, pillarSort],
  );

  const inspectedPillarDetail = useMemo(
    () =>
      inspectedPillarKey
        ? buildWeeklyPillarInspectorDetail(inspectedPillarKey, summary)
        : null,
    [inspectedPillarKey, summary],
  );

  const handleCopyWeeklyReview = useCallback(async () => {
    const markdown = buildWeeklyReviewMarkdown(summary, now, {
      maskBalances: hideBalances,
      scoreDelta,
    });
    if (!markdown) return;

    playDeskSound("complete");
    try {
      await copyTextToClipboard(markdown);
    } catch {
      /* copyTextToClipboard handles fallback gracefully */
    }

    if (!mountedRef.current) return;
    setCopiedReview(true);
    if (typeof window !== "undefined") {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedReview(false);
        }
        copyTimerRef.current = null;
      }, 2000);
    }
  }, [summary, now, hideBalances, scoreDelta]);

  const handleDownloadMarkdown = useCallback(() => {
    const markdown = buildWeeklyReviewMarkdown(summary, now, {
      maskBalances: hideBalances,
      scoreDelta,
    });
    if (!markdown) return;
    const filename = weeklyReviewFilename(dateStamp);

    playDeskSound("tick");

    if (
      typeof window !== "undefined" &&
      typeof document !== "undefined" &&
      typeof URL !== "undefined" &&
      typeof URL.createObjectURL === "function"
    ) {
      const blob = new Blob([markdown], {
        type: "text/markdown;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (revokeTimerRef.current !== null) {
        window.clearTimeout(revokeTimerRef.current);
      }
      revokeTimerRef.current = window.setTimeout(() => {
        if (typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(url);
        }
        revokeTimerRef.current = null;
      }, 1000);
    }

    if (!mountedRef.current) return;
    setSavedMarkdown(true);
    if (typeof window !== "undefined") {
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
      }
      downloadTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setSavedMarkdown(false);
        }
        downloadTimerRef.current = null;
      }, 2000);
    }
  }, [summary, now, dateStamp, hideBalances, scoreDelta]);

  const handleShareCard = useCallback(async () => {
    playDeskSound("complete");

    const svg = buildWeeklyReviewShareCardSvg({
      grade: summary.grade,
      gradeLabel: summary.gradeLabel,
      processScore: summary.processScore,
      breakdown: summary.breakdown,
      breakdownMax: WEEKLY_REVIEW_PILLAR_MAX,
      currentStreakDays: summary.discipline.currentStreakDays,
      completedLast7Days: summary.discipline.completedLast7Days,
      winRatePct: summary.journal.winRatePct,
      expectancyR: summary.journal.expectancyR,
      closedTradesCount: summary.journal.closedCount,
      holdingsCount: summary.portfolio.holdingsCount,
      stopProtectedCount: summary.portfolio.stopProtectedHoldingsCount,
      defaultRiskPct: summary.riskRules.defaultRiskPct,
      preferredBroker: summary.riskRules.preferredBroker,
      asOfDate: dateStamp,
      now,
    });
    const filename = shareCardFilename(
      "weekly-review",
      summary.discipline.todayKey,
      now,
    );

    try {
      await downloadShareCardPng(svg, filename);
    } catch {
      /* downloadShareCardPng handles fallback gracefully */
    }

    if (!mountedRef.current) return;
    setSavedShareCard(true);
    if (typeof window !== "undefined") {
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
  }, [summary, dateStamp, now]);

  const handlePrintPdf = useCallback(() => {
    playDeskSound("tick");
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }, []);

  const handleSaveWeeklySnapshot = useCallback(() => {
    saveWeeklyReviewSnapshot({
      weekKey: currentWeekKey,
      dateStamp,
      processScore: summary.processScore,
      grade: summary.grade,
    });
    playDeskSound("complete");

    if (!mountedRef.current) return;
    setSavedSnapshot(true);
    if (typeof window !== "undefined") {
      if (snapshotTimerRef.current !== null) {
        window.clearTimeout(snapshotTimerRef.current);
      }
      snapshotTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setSavedSnapshot(false);
        }
        snapshotTimerRef.current = null;
      }, 2000);
    }
  }, [currentWeekKey, dateStamp, summary.processScore, summary.grade]);

  const { riskRules, discipline, journal, portfolio } = summary;

  return (
    <section
      id="weekly-review-packet"
      data-testid="weekly-review-packet-card"
      aria-label="Weekly Review Executive Packet"
      {...magneticCardProps}
      className="al-magnetic-card al-print-block scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
    >
      {/* Brushed-gold institutional hairline */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      <div className="min-w-0 max-w-full space-y-4 p-4 sm:p-6">
        {/* Header Row: Title, Process Score & Grade Badge */}
        <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="al-eyebrow flex min-w-0 flex-wrap items-center gap-1.5">
              <FileText
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">
                WEEKLY EXECUTION &amp; DISCIPLINE PACKET
              </span>
            </div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)] sm:text-lg">
              1-Click Weekly Review Executive Packet
            </h2>
            <p
              className="text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Combines Risk Rules, Sleep-Well Streak, Trade Journal Autopsy, and
              Portfolio Book for Notion, Obsidian, or Sunday PDF review.
            </p>
          </div>

          {/* Process Score & Grade Readout */}
          <div className="flex min-w-0 max-w-full shrink-0 flex-col items-start gap-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 sm:items-end dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                Process Score
              </span>
              <span
                data-testid="weekly-review-grade-badge"
                className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold leading-tight"
                style={gradeBadgeStyle(summary.grade)}
              >
                Grade {summary.grade}
              </span>
              {scoreDelta ? (
                <span
                  data-testid="weekly-review-delta-pill"
                  data-direction={scoreDelta.direction}
                  className={cn(
                    "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums",
                    scoreDelta.direction === "up"
                      ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-950 dark:text-emerald-300"
                      : scoreDelta.direction === "down"
                        ? "border-rose-500/40 bg-rose-50 text-rose-700 dark:border-rose-400/40 dark:bg-rose-950 dark:text-rose-300"
                        : "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
                  )}
                >
                  {scoreDelta.label}
                </span>
              ) : null}
            </div>
            <div className="flex items-baseline gap-2">
              <AnimatedNumber
                value={summary.processScore}
                format={formatScore}
                testId="weekly-review-process-score"
                className="font-heading text-2xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
              />
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {summary.gradeLabel}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="h-1.5 w-full min-w-[140px] overflow-hidden rounded-full bg-[var(--al-bar-track)]"
            >
              <div
                className="al-bar-fill-smooth h-full rounded-full"
                style={{
                  width: `${summary.processScore}%`,
                  backgroundColor: scoreBarFillColor(summary.grade),
                }}
              />
            </div>
          </div>
        </div>

        {/* Compact 4-Pillar Real-Time Summary Grid */}
        <div
          data-testid="weekly-review-pillars-grid"
          className="grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {/* Pillar 1: Personal Risk Rules */}
          <div
            data-testid="weekly-review-pillar-risk"
            className="flex min-w-0 max-w-full flex-col gap-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow truncate">Personal Risk Rules</span>
            </div>
            <div
              data-testid="weekly-review-pillar-risk-balances"
              data-masked={hideBalances ? "true" : "false"}
              className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]"
            >
              {hideBalances
                ? `${MASKED_BALANCE} · ${MASKED_BALANCE}`
                : `${fmtCash(riskRules.usAccountUsd, "$")} · ${fmtCash(riskRules.hkAccountHkd, "HK$")}`}
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Risk {fmtRiskPct(riskRules.defaultRiskPct)}% · Cap{" "}
              {riskRules.maxSingleNameCapPct}%
            </div>
            <div
              className="truncate text-[11px] font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {riskRules.preferredBroker}
            </div>
          </div>

          {/* Pillar 2: Sleep-Well Discipline */}
          <div
            data-testid="weekly-review-pillar-discipline"
            className="flex min-w-0 max-w-full flex-col gap-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <Flame
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow truncate">Sleep-Well Discipline</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
              {discipline.currentStreakDays}d streak
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Last 7d: {discipline.completedLast7Days}/7 · 30d:{" "}
              {discipline.consistency30dPct}%
            </div>
            <div
              className="truncate text-[11px] font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Best {discipline.bestStreakDays}d ·{" "}
              {discipline.todayCompleted ? "Today complete" : "Today pending"}
            </div>
          </div>

          {/* Pillar 3: Trade Journal Execution */}
          <div
            data-testid="weekly-review-pillar-journal"
            className="flex min-w-0 max-w-full flex-col gap-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <NotebookText
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow truncate">Trade Journal</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
              {journal.total} total · {journal.openCount} open ·{" "}
              {journal.closedCount} closed
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Win{" "}
              {journal.winRatePct != null
                ? `${fmtPct(journal.winRatePct)}%`
                : "—"}{" "}
              · Exp{" "}
              <span
                className="font-semibold"
                style={{ color: signedRColor(journal.expectancyR) }}
              >
                {journal.expectancyR != null
                  ? fmtSignedR2(journal.expectancyR)
                  : "—"}
              </span>
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: signedRColor(journal.netR) }}
            >
              Net {journal.netR != null ? fmtSignedR2(journal.netR) : "—"}
            </div>
          </div>

          {/* Pillar 4: Portfolio Book */}
          <div
            data-testid="weekly-review-pillar-portfolio"
            className="flex min-w-0 max-w-full flex-col gap-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <Briefcase
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow truncate">Portfolio Book</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
              {portfolio.holdingsCount}{" "}
              {portfolio.holdingsCount === 1 ? "holding" : "holdings"}
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              HKEX {portfolio.hkexHoldingsCount} · US{" "}
              {portfolio.usHoldingsCount}
            </div>
            <div
              className="truncate font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {portfolio.holdingsCount > 0
                ? `${portfolio.stopProtectedHoldingsCount}/${portfolio.holdingsCount} stop-linked`
                : "No holdings tracked"}
            </div>
          </div>
        </div>

        {/* Visual 4-Pillar Process Score Breakdown Bars & Next-Grade Coaching */}
        <div
          data-testid="weekly-review-pillar-bars"
          className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 sm:p-4 dark:bg-[#0f172a]"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow">4-Pillar Process Score Breakdown</span>
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <div
                data-testid="weekly-review-pillar-sort"
                role="group"
                aria-label="Sort process pillars"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1"
              >
                {PILLAR_SORT_OPTIONS.map((opt) => {
                  const active = pillarSort === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      data-testid={`weekly-pillar-sort-${opt.mode}`}
                      aria-pressed={active}
                      data-active={active ? "true" : "false"}
                      onClick={() => handleSelectPillarSort(opt.mode)}
                      className={cn(
                        "inline-flex cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                        active
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <span
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Weighted total · {summary.processScore}/100
              </span>
            </div>
          </div>

          <div className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-2">
            {sortedPillarRows.map((row) => {
              const Icon = row.Icon;
              const isLowest = lowestPillarTip.pillar === row.key;
              const isInspected = inspectedPillarKey === row.key;
              return (
                <button
                  key={row.key}
                  type="button"
                  data-testid={`weekly-review-pillar-bar-${row.key}`}
                  aria-pressed={isInspected}
                  aria-expanded={isInspected}
                  data-inspected={isInspected ? "true" : "false"}
                  onClick={() => handleTogglePillarInspector(row.key)}
                  className={cn(
                    "block w-full min-w-0 max-w-full cursor-pointer space-y-1.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    isInspected
                      ? "border-[var(--al-gold)] bg-[#fef9eb] ring-1 ring-[var(--al-gold)] dark:bg-[#241d0c]"
                      : "border-[var(--al-outline)] bg-white hover:border-[var(--al-gold)]/55 dark:bg-[#161e2e]",
                  )}
                >
                  <span className="flex min-w-0 items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Icon
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-xs font-semibold text-[var(--al-on-surface)]">
                        {row.label}
                      </span>
                      {isLowest ? (
                        <span
                          className="inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide"
                          style={{
                            backgroundColor: "var(--al-amber-bg)",
                            color: "var(--al-amber-fg)",
                            borderColor:
                              "color-mix(in srgb, var(--al-gold) 38%, transparent)",
                          }}
                        >
                          Focus
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-baseline gap-1.5 font-mono text-xs tabular-nums">
                      <AnimatedNumber
                        value={row.score}
                        format={row.format}
                        testId={`weekly-review-pillar-score-${row.key}`}
                        className="font-bold"
                        style={{ color: pillarScoreTextColor(row.pct) }}
                      />
                      <span
                        className="text-[10px] font-medium"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        ({row.pct}%)
                      </span>
                    </span>
                  </span>
                  <span
                    role="progressbar"
                    aria-label={`${row.label} process score`}
                    aria-valuenow={row.score}
                    aria-valuemin={0}
                    aria-valuemax={row.max}
                    className="block h-2 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                  >
                    <span
                      data-testid={`weekly-review-pillar-fill-${row.key}`}
                      className="al-bar-fill-smooth block h-full rounded-full"
                      style={{
                        width: `${row.pct}%`,
                        backgroundColor: pillarBarFillColor(row.pct),
                      }}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          {inspectedPillarDetail ? (
            (() => {
              const InspectedIcon = PILLAR_ICON_MAP[inspectedPillarDetail.key];
              const isMaxed = inspectedPillarDetail.pointsAvailable === 0;
              return (
                <div
                  data-testid="weekly-review-pillar-inspector"
                  data-inspected-pillar={inspectedPillarDetail.key}
                  aria-live="polite"
                  className="al-print-hide print:hidden min-w-0 max-w-full space-y-2 rounded-lg border border-[var(--al-gold)]/55 bg-white px-3.5 py-3 text-xs dark:bg-[#161e2e]"
                >
                  <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-[var(--al-on-surface)]">
                        <InspectedIcon
                          className="size-3.5 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 break-words">
                          {inspectedPillarDetail.label}
                        </span>
                      </span>
                      <span
                        data-testid="weekly-review-pillar-inspector-score"
                        className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] dark:bg-[#0f172a]"
                      >
                        {inspectedPillarDetail.score}/
                        {inspectedPillarDetail.max} ·{" "}
                        {inspectedPillarDetail.pct}%
                      </span>
                      <span
                        data-testid="weekly-review-pillar-inspector-upside"
                        data-maxed={isMaxed ? "true" : "false"}
                        className={cn(
                          "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums",
                          isMaxed
                            ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-950 dark:text-emerald-300"
                            : "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                        )}
                      >
                        {isMaxed
                          ? "Maxed"
                          : `+${inspectedPillarDetail.pointsAvailable} pts available`}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="weekly-review-pillar-inspector-close"
                      aria-label="Close pillar inspector"
                      onClick={handleClosePillarInspector}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#0f172a]"
                    >
                      <X className="size-3 shrink-0" aria-hidden="true" />
                      <span>Close</span>
                    </button>
                  </div>

                  <div className="flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p
                      data-testid="weekly-review-pillar-inspector-detail"
                      className="min-w-0 flex-1 break-words text-xs leading-5"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {inspectedPillarDetail.detail}
                    </p>
                    {inspectedPillarDetail.ctaHref.startsWith("/") ? (
                      <Link
                        href={inspectedPillarDetail.ctaHref}
                        data-testid="weekly-review-pillar-inspector-cta"
                        onClick={() => playDeskSound("tick")}
                        className="inline-flex max-w-full shrink-0 items-center justify-center self-start whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 sm:self-center dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
                      >
                        {inspectedPillarDetail.ctaLabel}
                      </Link>
                    ) : (
                      <a
                        href={inspectedPillarDetail.ctaHref}
                        data-testid="weekly-review-pillar-inspector-cta"
                        onClick={() => playDeskSound("tick")}
                        className="inline-flex max-w-full shrink-0 items-center justify-center self-start whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 sm:self-center dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
                      >
                        {inspectedPillarDetail.ctaLabel}
                      </a>
                    )}
                  </div>
                </div>
              );
            })()
          ) : null}

          {/* 1-Line Fastest Upgrade to Next Grade Coaching Callout */}
          <div
            data-testid="weekly-review-next-upgrade"
            className="flex min-w-0 max-w-full flex-col gap-2 rounded-lg border border-[var(--al-outline)] bg-white px-3 py-2 text-xs leading-5 sm:flex-row sm:items-center sm:justify-between dark:bg-[#161e2e]"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <Sparkles
                className="mt-0.5 size-3.5 shrink-0"
                style={{
                  color:
                    lowestPillarTip.pillar === null
                      ? "var(--al-bullish)"
                      : "var(--al-gold)",
                }}
                aria-hidden="true"
              />
              <p className="min-w-0 break-words text-[var(--al-on-surface)]">
                <span
                  className="font-semibold"
                  style={{
                    color:
                      lowestPillarTip.pillar === null
                        ? "var(--al-green-fg)"
                        : "var(--al-gold)",
                  }}
                >
                  {lowestPillarTip.pillar === null
                    ? lowestPillarTip.title
                    : `Fastest Upgrade to Next Grade · ${lowestPillarTip.title}`}
                  :
                </span>{" "}
                <span style={{ color: "var(--al-on-surface-muted)" }}>
                  {lowestPillarTip.tip}
                </span>
              </p>
            </div>

            {weakestPillarAction ? (
              weakestPillarAction.href.startsWith("/") ? (
                <Link
                  href={weakestPillarAction.href}
                  data-testid="weekly-review-fix-pillar-link"
                  onClick={() => playDeskSound("tick")}
                  className="al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center justify-center self-start whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 sm:self-center dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
                >
                  {weakestPillarAction.label}
                </Link>
              ) : (
                <a
                  href={weakestPillarAction.href}
                  data-testid="weekly-review-fix-pillar-link"
                  onClick={() => playDeskSound("tick")}
                  className="al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center justify-center self-start whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 sm:self-center dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
                >
                  {weakestPillarAction.label}
                </a>
              )
            ) : null}
          </div>
        </div>

        {/* Compact Multi-Week Process Snapshot History Strip (zero-clutter: hidden when empty) */}
        {reviewHistory.length >= 1 ? (
          <div
            data-testid="weekly-review-history-strip"
            aria-label="Weekly Process Score History"
            className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 sm:p-4 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
              <span className="al-eyebrow">
                Multi-Week Process Snapshot History
              </span>
              <span
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {reviewHistory.length}{" "}
                {reviewHistory.length === 1 ? "week" : "weeks"} logged · max 8
              </span>
            </div>

            <div className="flex min-w-0 max-w-full flex-wrap items-end gap-2">
              {visibleHistory.map((snap) => {
                const weekSegment = snap.weekKey.split("-")[1];
                const shortWeek = weekSegment ? weekSegment : snap.weekKey;
                const isCurrentWeek = snap.weekKey === currentWeekKey;
                const isSelected = inspectedSnapshot?.weekKey === snap.weekKey;
                const barHeightPct = Math.max(
                  10,
                  Math.min(100, Math.round(snap.processScore)),
                );
                return (
                  <button
                    key={snap.weekKey}
                    type="button"
                    data-testid={`weekly-review-history-item-${snap.weekKey}`}
                    data-current={isCurrentWeek ? "true" : "false"}
                    data-selected={isSelected ? "true" : "false"}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectHistoryWeek(snap.weekKey)}
                    title={`${snap.weekKey} (${snap.dateStamp}) · ${snap.processScore}/100 · Grade ${snap.grade}`}
                    className={cn(
                      "flex min-w-0 max-w-full cursor-pointer flex-col items-center gap-1.5 rounded-lg border px-2.5 py-2 transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      isCurrentWeek
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 dark:bg-[#161e2e]",
                      isSelected && "ring-1 ring-[var(--al-gold)]",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-5 items-end justify-center overflow-hidden rounded bg-[var(--al-bar-track)] p-0.5"
                    >
                      <span
                        data-testid={`weekly-review-history-bar-${snap.weekKey}`}
                        className="block w-full rounded-sm transition-all duration-300"
                        style={{
                          height: `${barHeightPct}%`,
                          backgroundColor: isCurrentWeek
                            ? "var(--al-gold)"
                            : scoreBarFillColor(snap.grade),
                        }}
                      />
                    </span>
                    <span className="whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums leading-tight">
                      {shortWeek} · {snap.processScore} ({snap.grade})
                    </span>
                  </button>
                );
              })}
            </div>

            {inspectedSnapshot && inspectedComparison ? (
              <div
                data-testid="weekly-review-history-inspector"
                aria-live="polite"
                className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--al-outline)] bg-white px-3 py-2 text-xs dark:bg-[#161e2e]"
              >
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                  <span className="min-w-0 break-words font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)]">
                    {inspectedSnapshot.weekKey} · {inspectedSnapshot.dateStamp}{" "}
                    · {inspectedSnapshot.processScore}/100 (Grade{" "}
                    {inspectedSnapshot.grade})
                  </span>
                  <span
                    data-testid="weekly-review-history-inspector-delta"
                    data-direction={inspectedComparison.direction}
                    className={cn(
                      "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums",
                      inspectedComparison.direction === "up"
                        ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-950 dark:text-emerald-300"
                        : inspectedComparison.direction === "down"
                          ? "border-rose-500/40 bg-rose-50 text-rose-700 dark:border-rose-400/40 dark:bg-rose-950 dark:text-rose-300"
                          : "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
                    )}
                  >
                    {inspectedComparison.label}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="weekly-review-history-inspector-close"
                  aria-label="Close snapshot comparison"
                  onClick={handleCloseHistoryInspector}
                  className="al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#0f172a]"
                >
                  <X className="size-3 shrink-0" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Action Controls Bar (hidden in print) */}
        <div
          data-testid="weekly-review-actions"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 border-t border-[var(--al-outline)]/80 pt-3.5"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="weekly-review-privacy-toggle"
              aria-pressed={hideBalances}
              onClick={handleTogglePrivacyMask}
              title={
                hideBalances
                  ? "Privacy mask ON — account balances, max-loss $, and idle cash hidden on screen and in exported Markdown"
                  : "Privacy mask OFF — click to mask dollar amounts with •••• on screen and in exported Markdown"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                hideBalances
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
              )}
            >
              {hideBalances ? (
                <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>Hide $</span>
            </button>

            <button
              type="button"
              data-testid="weekly-review-copy-btn"
              onClick={() => void handleCopyWeeklyReview()}
              title="Copy structured Weekly Execution & Discipline Review Markdown for Notion, Obsidian, or Apple Notes"
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                copiedReview
                  ? ""
                  : "al-gold-gradient border-transparent text-[var(--al-gold-on)]",
              )}
              style={
                copiedReview
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {copiedReview ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copied Review</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Weekly Review</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="weekly-review-download-btn"
              onClick={handleDownloadMarkdown}
              title={`Download ${weeklyReviewFilename(dateStamp)}`}
              className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={
                savedMarkdown
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {savedMarkdown ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Saved .md</span>
                </>
              ) : (
                <>
                  <Download className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Download .md</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="weekly-review-share-card-btn"
              onClick={() => void handleShareCard()}
              title="Download a 1200×630 privacy-safe Weekly Executive Review PNG scorecard (zero account balances)"
              className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={
                savedShareCard
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {savedShareCard ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Card Saved</span>
                </>
              ) : (
                <>
                  <ImageDown className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Share Card</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="weekly-review-print-btn"
              onClick={handlePrintPdf}
              title="Print or save Weekly Review Executive Packet as PDF"
              className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              <Printer className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Print / PDF</span>
            </button>

            <button
              type="button"
              data-testid="weekly-review-save-snapshot-btn"
              aria-pressed={currentWeekLogged}
              onClick={handleSaveWeeklySnapshot}
              title={
                currentWeekLogged
                  ? `Update logged weekly process snapshot for ${currentWeekKey}`
                  : `Log weekly process snapshot for ${currentWeekKey}`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                savedSnapshot
                  ? ""
                  : currentWeekLogged
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
                    : "al-chip-btn",
              )}
              style={
                savedSnapshot
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {savedSnapshot ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Logged {currentShortWeek}</span>
                </>
              ) : currentWeekLogged ? (
                <>
                  <BookmarkCheck
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Logged {currentShortWeek}</span>
                </>
              ) : (
                <>
                  <BookmarkCheck
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Log Week</span>
                </>
              )}
            </button>
          </div>

          <span
            suppressHydrationWarning
            className="font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]"
          >
            Packet date · {dateStamp}
          </span>
        </div>
      </div>
    </section>
  );
}
