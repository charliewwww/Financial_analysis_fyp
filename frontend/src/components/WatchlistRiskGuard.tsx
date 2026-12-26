"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Activity,
  Briefcase,
  Check,
  ChevronDown,
  Copy,
  MessageSquareText,
  Network,
  NotebookPen,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import { Pill } from "@/components/primitives";
import * as api from "@/lib/api";
import {
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import {
  normalizePortfolioTicker,
  usePortfolioState,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  TICKER_NOTE_MAX_LENGTH,
  normalizeNoteTicker,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export type RiskGuardSignal = "BULLISH" | "BEARISH" | "NEUTRAL" | "MIXED" | null;

export interface WatchlistRiskRow {
  ticker: string;
  sector: string | null;
  signal: RiskGuardSignal;
  /** Evidence backing percentage (0-100 scale, or 0-1 automatically normalized). */
  evidencePct: number | null;
  /** Optional conviction (1-5) used as secondary tie-breaker when ranking top bull/hedge. */
  conviction?: number | null;
}

export interface WatchlistRiskGuardProps {
  rows: WatchlistRiskRow[];
  /** Currently selected sector filter (e.g. "all" or a sector name). */
  activeSector?: string;
  /** Optional callback triggered when clicking a sector breakdown chip. */
  onSelectSector?: (sector: string) => void;
  /** Optional concise scope caption (e.g. "US Universe" or "HK Favourites"). */
  scopeLabel?: string;
}

interface SectorBucket {
  sector: string;
  count: number;
  pctExact: number;
  pct: number;
  isFallback: boolean;
}

interface BarSegment {
  key: string;
  label: string;
  count: number;
  pctExact: number;
  pct: number;
  toneClass: string;
}

interface NormalizedRow {
  ticker: string;
  sector: string;
  isFallbackSector: boolean;
  signal: RiskGuardSignal;
  evidencePct: number | null;
  conviction: number | null;
  order: number;
}

export type ComparePairKind = "bull-vs-hedge" | "quality-vs-bearish" | "top-two";

export interface WatchlistComparePair {
  primary: string;
  secondary: string;
  bull: string;
  hedge: string;
  kind: ComparePairKind;
  label: string;
}

export interface WatchlistRiskSummary {
  totalStocks: number;
  sectorCount: number;
  topSector: SectorBucket;
  topThree: SectorBucket[];
  otherCount: number;
  otherPct: number;
  barSegments: BarSegment[];
  isConcentrated: boolean;
  coveredCount: number;
  signalCoveredCount: number;
  bullCount: number;
  bearCount: number;
  bullPct: number;
  bearPct: number;
  isBullishCrowded: boolean;
  isBearishCrowded: boolean;
  avgEvidence: number | null;
  comparePair: WatchlistComparePair | null;
}

const FALLBACK_SECTOR = "Unclassified";

const GUARD_REGIME_CACHE_TTL_MS = 5 * 60 * 1000;

interface GuardRegimeCacheEntry {
  data: api.MarketRegimeResponse;
  fetchedAt: number;
}

let guardRegimeCache: GuardRegimeCacheEntry | null = null;
let guardRegimeGeneration = 0;
const guardRegimeListeners = new Set<() => void>();

function notifyGuardRegimeListeners(): void {
  for (const listener of guardRegimeListeners) {
    listener();
  }
}

function subscribeGuardRegime(onStoreChange: () => void): () => void {
  guardRegimeListeners.add(onStoreChange);
  return () => {
    guardRegimeListeners.delete(onStoreChange);
  };
}

function getServerGuardRegimeSnapshot(): api.MarketRegimeResponse | null {
  return null;
}

/** Clear the in-memory 5-minute macro regime cache (primarily for isolated tests). */
export function clearGuardRegimeCache(): void {
  guardRegimeGeneration += 1;
  guardRegimeCache = null;
  notifyGuardRegimeListeners();
}

function readFreshGuardRegimeCache(): api.MarketRegimeResponse | null {
  if (!guardRegimeCache) return null;
  if (Date.now() - guardRegimeCache.fetchedAt > GUARD_REGIME_CACHE_TTL_MS) {
    guardRegimeCache = null;
    return null;
  }
  return guardRegimeCache.data;
}

function loadGuardRegimeIfNeeded(isCancelled: () => boolean): void {
  if (readFreshGuardRegimeCache()) return;
  if (
    !("fetchMarketRegime" in api) ||
    typeof api.fetchMarketRegime !== "function"
  ) {
    return;
  }

  let pending: unknown;
  try {
    pending = api.fetchMarketRegime();
  } catch {
    return;
  }
  if (
    !pending ||
    typeof (pending as PromiseLike<api.MarketRegimeResponse>).then !==
      "function"
  ) {
    return;
  }

  const generation = guardRegimeGeneration;
  void Promise.resolve(pending as PromiseLike<api.MarketRegimeResponse>)
    .then((res) => {
      if (
        isCancelled() ||
        generation !== guardRegimeGeneration ||
        !res ||
        typeof res.regime !== "string"
      ) {
        return;
      }
      guardRegimeCache = { data: res, fetchedAt: Date.now() };
      notifyGuardRegimeListeners();
    })
    .catch(() => {
      /* non-blocking enhancement: omit macro regime pill if unavailable */
    });
}

const REGIME_FALLBACK_LABELS: Record<api.MarketRegimeLabel, string> = {
  risk_on: "Risk-On",
  neutral: "Neutral",
  cautious: "Cautious",
  risk_off: "Risk-Off",
};

export const OVERNIGHT_HEAT_RISK_STORAGE_KEY = "mp_watchlist_risk_per_trade_pct_v1";
const OVERNIGHT_HEAT_RISK_EVENT = "mp-watchlist-heat-risk-change";
export const OVERNIGHT_HEAT_RISK_PRESETS = [0.5, 1, 2] as const;
export type OvernightHeatRiskPct = (typeof OVERNIGHT_HEAT_RISK_PRESETS)[number];

export const OVERNIGHT_HEAT_CEILING_STORAGE_KEY = "mp_watchlist_heat_ceiling_pct_v1";
const OVERNIGHT_HEAT_CEILING_EVENT = "mp-watchlist-heat-ceiling-change";
export const OVERNIGHT_HEAT_CEILING_PRESETS = [3, 5, 8] as const;
export type OvernightHeatCeilingPct = (typeof OVERNIGHT_HEAT_CEILING_PRESETS)[number];
const DEFAULT_OVERNIGHT_HEAT_CEILING_PCT: OvernightHeatCeilingPct = 5;

export type OvernightHeatStatus = "idle" | "safe" | "elevated";

export type WatchlistHealthGrade = "A" | "B" | "C" | "D";

export interface WatchlistHealthScore {
  score: number;
  grade: WatchlistHealthGrade;
  label: string;
}

export type WatchlistHealthPillarStatus = "strong" | "watch" | "risk";

export interface WatchlistHealthPillar {
  id: "sector" | "crowding" | "evidence" | "heat";
  label: string;
  metric: string;
  status: WatchlistHealthPillarStatus;
  tip: string;
}

export interface WatchlistRiskAskPromptInput {
  summary: WatchlistRiskSummary;
  heatBudget: OvernightHeatBudget;
  health?: WatchlistHealthScore;
  scopeLabel?: string;
  regimeLabel?: string | null;
}

export interface WatchlistRiskGuardNoteSummaryInput {
  summary: WatchlistRiskSummary;
  heatBudget: OvernightHeatBudget;
  health: WatchlistHealthScore;
  scopeLabel?: string;
  regimeLabel?: string | null;
}

const HEALTH_GRADE_PILL_CLASSES: Record<WatchlistHealthGrade, string> = {
  A: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
  B: "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
  C: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-300",
  D: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300",
};

const HEALTH_PILLAR_STATUS_META: Record<
  WatchlistHealthPillarStatus,
  {
    label: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  strong: {
    label: "Strong",
    dotClass: "bg-emerald-500 dark:bg-emerald-400",
    badgeClass:
      "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
  },
  watch: {
    label: "Watch",
    dotClass: "bg-[var(--al-gold)]",
    badgeClass:
      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
  },
  risk: {
    label: "Risk",
    dotClass: "bg-rose-500 dark:bg-rose-400",
    badgeClass:
      "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300",
  },
};

export interface OvernightHeatBudget {
  activeSetups: number;
  riskPerTradePct: OvernightHeatRiskPct;
  totalHeatPct: number;
  ceilingPct: number;
  status: OvernightHeatStatus;
  maxSafePositions: number;
  utilizationPct: number;
}

let memoryHeatRiskPct: OvernightHeatRiskPct = 1;
let memoryHeatCeilingPct: OvernightHeatCeilingPct = DEFAULT_OVERNIGHT_HEAT_CEILING_PCT;

function parseStoredHeatCeilingPct(raw: string | null): OvernightHeatCeilingPct | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (parsed === 3 || parsed === 5 || parsed === 8) {
    return parsed;
  }
  return null;
}

function subscribeHeatCeilingPct(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === OVERNIGHT_HEAT_CEILING_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(OVERNIGHT_HEAT_CEILING_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(OVERNIGHT_HEAT_CEILING_EVENT, handleCustom);
  };
}

export function readOvernightHeatCeilingPct(): OvernightHeatCeilingPct {
  if (typeof window === "undefined") return DEFAULT_OVERNIGHT_HEAT_CEILING_PCT;
  try {
    const raw = window.localStorage.getItem(OVERNIGHT_HEAT_CEILING_STORAGE_KEY);
    return parseStoredHeatCeilingPct(raw) ?? DEFAULT_OVERNIGHT_HEAT_CEILING_PCT;
  } catch {
    return memoryHeatCeilingPct;
  }
}

function getServerHeatCeilingSnapshot(): OvernightHeatCeilingPct {
  return DEFAULT_OVERNIGHT_HEAT_CEILING_PCT;
}

export function writeOvernightHeatCeilingPct(next: OvernightHeatCeilingPct): void {
  memoryHeatCeilingPct = next;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OVERNIGHT_HEAT_CEILING_STORAGE_KEY, String(next));
  } catch {
    /* ignore storage quota / private browsing failures */
  }
  window.dispatchEvent(new Event(OVERNIGHT_HEAT_CEILING_EVENT));
}

function sanitizeRiskPerTradePct(value: number): OvernightHeatRiskPct {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return 1;
  }
  if (value === 0.5 || value === 1 || value === 2) {
    return value;
  }
  let closest: OvernightHeatRiskPct = 1;
  let bestDist = Infinity;
  for (const preset of OVERNIGHT_HEAT_RISK_PRESETS) {
    const dist = Math.abs(preset - value);
    if (dist < bestDist) {
      bestDist = dist;
      closest = preset;
    }
  }
  return closest;
}

function parseStoredHeatRiskPct(raw: string | null): OvernightHeatRiskPct | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (parsed === 0.5 || parsed === 1 || parsed === 2) {
    return parsed;
  }
  return null;
}

function subscribeHeatRiskPct(onStoreChange: () => void): () => void {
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

function getHeatRiskSnapshot(): OvernightHeatRiskPct {
  if (typeof window === "undefined") return 1;
  try {
    const raw = window.localStorage.getItem(OVERNIGHT_HEAT_RISK_STORAGE_KEY);
    return parseStoredHeatRiskPct(raw) ?? 1;
  } catch {
    return memoryHeatRiskPct;
  }
}

function getServerHeatRiskSnapshot(): OvernightHeatRiskPct {
  return 1;
}

function writeHeatRiskPct(next: OvernightHeatRiskPct): void {
  memoryHeatRiskPct = next;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OVERNIGHT_HEAT_RISK_STORAGE_KEY, String(next));
  } catch {
    /* ignore storage quota / private browsing failures */
  }
  window.dispatchEvent(new Event(OVERNIGHT_HEAT_RISK_EVENT));
}

export function computeOvernightHeatBudget(
  rows: WatchlistRiskRow[],
  riskPerTradePct: number,
  ceilingPct = 5,
): OvernightHeatBudget {
  const seen = new Set<string>();
  let activeSetups = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const raw = rows[i];
    const ticker = raw.ticker.trim().toUpperCase();
    if (!ticker || seen.has(ticker)) continue;
    seen.add(ticker);
    if (raw.signal === "BULLISH" || raw.signal === "BEARISH") {
      activeSetups += 1;
    }
  }

  const safeRiskPct = sanitizeRiskPerTradePct(riskPerTradePct);
  const safeCeilingPct =
    typeof ceilingPct === "number" && Number.isFinite(ceilingPct) && ceilingPct > 0
      ? ceilingPct
      : 5;
  const totalHeatPct = Math.round(activeSetups * safeRiskPct * 10) / 10;
  const status: OvernightHeatStatus =
    activeSetups === 0
      ? "idle"
      : totalHeatPct <= safeCeilingPct
        ? "safe"
        : "elevated";
  const maxSafePositions = Math.max(1, Math.floor(safeCeilingPct / safeRiskPct));
  const utilizationPct =
    activeSetups === 0
      ? 0
      : Math.min(100, Math.round((totalHeatPct / safeCeilingPct) * 100));

  return {
    activeSetups,
    riskPerTradePct: safeRiskPct,
    totalHeatPct,
    ceilingPct: safeCeilingPct,
    status,
    maxSafePositions,
    utilizationPct,
  };
}

/** Restrained editorial tones: warm gold + calm neutral slates/stone (zero neon). */
const SECTOR_BAR_TONES = [
  "bg-[var(--al-gold)]",
  "bg-slate-600 dark:bg-slate-400",
  "bg-slate-400 dark:bg-slate-500",
  "bg-stone-400 dark:bg-stone-600",
] as const;

function normalizeEvidencePct(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const scaled = value > 0 && value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}

function rankByBacking(a: NormalizedRow, b: NormalizedRow): number {
  const evDiff = (b.evidencePct ?? -1) - (a.evidencePct ?? -1);
  if (evDiff !== 0) return evDiff;
  const convDiff = (b.conviction ?? -1) - (a.conviction ?? -1);
  if (convDiff !== 0) return convDiff;
  return a.order - b.order;
}

export interface WatchlistHeldPositionInput {
  ticker: string;
  shares: number;
}

export function computeWatchlistRiskSummary(
  rows: WatchlistRiskRow[],
): WatchlistRiskSummary | null {
  return computeWatchlistRiskSummaryInternal(rows, 2);
}

function computeWatchlistRiskSummaryInternal(
  rows: readonly WatchlistRiskRow[],
  minRows: number,
): WatchlistRiskSummary | null {
  const seen = new Set<string>();
  const normalized: NormalizedRow[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const raw = rows[i];
    const ticker = raw.ticker.trim().toUpperCase();
    if (!ticker || seen.has(ticker)) continue;
    seen.add(ticker);
    const cleanSector = raw.sector?.trim() || "";
    const conviction =
      typeof raw.conviction === "number" && Number.isFinite(raw.conviction)
        ? raw.conviction
        : null;
    normalized.push({
      ticker,
      sector: cleanSector || FALLBACK_SECTOR,
      isFallbackSector: !cleanSector,
      signal: raw.signal ?? null,
      evidencePct: normalizeEvidencePct(raw.evidencePct),
      conviction,
      order: i,
    });
  }

  const totalStocks = normalized.length;
  if (totalStocks < minRows) return null;

  const sectorCounts = new Map<string, { count: number; isFallback: boolean }>();
  for (const row of normalized) {
    const existing = sectorCounts.get(row.sector);
    if (existing) {
      existing.count += 1;
    } else {
      sectorCounts.set(row.sector, { count: 1, isFallback: row.isFallbackSector });
    }
  }

  const buckets: SectorBucket[] = Array.from(sectorCounts.entries())
    .map(([sector, info]) => {
      const pctExact = (info.count / totalStocks) * 100;
      return {
        sector,
        count: info.count,
        pctExact,
        pct: Math.round(pctExact),
        isFallback: info.isFallback,
      };
    })
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (a.isFallback !== b.isFallback) return a.isFallback ? 1 : -1;
      return a.sector.localeCompare(b.sector);
    });

  const topSector = buckets[0];
  const sectorCount = buckets.length;
  const topThree = buckets.slice(0, 3);
  const otherBuckets = buckets.slice(3);
  const otherCount = otherBuckets.reduce((sum, b) => sum + b.count, 0);
  const otherPctExact = (otherCount / totalStocks) * 100;
  const otherPct = otherCount > 0 ? Math.round(otherPctExact) : 0;

  const barSegments: BarSegment[] = topThree.map((bucket, idx) => ({
    key: bucket.sector,
    label: bucket.sector,
    count: bucket.count,
    pctExact: bucket.pctExact,
    pct: bucket.pct,
    toneClass: SECTOR_BAR_TONES[idx] ?? SECTOR_BAR_TONES[3],
  }));

  if (otherCount > 0) {
    barSegments.push({
      key: "__other__",
      label: "Other",
      count: otherCount,
      pctExact: otherPctExact,
      pct: otherPct,
      toneClass: SECTOR_BAR_TONES[3],
    });
  }

  const isConcentrated = totalStocks >= 3 && topSector.pct >= 45;

  let signalCoveredCount = 0;
  let coveredCount = 0;
  let bullCount = 0;
  let bearCount = 0;
  let evidenceSum = 0;
  let evidenceCount = 0;

  for (const row of normalized) {
    const hasSignal = row.signal != null;
    const hasEvidence = row.evidencePct != null;
    if (hasSignal || hasEvidence) coveredCount += 1;
    if (hasSignal) {
      signalCoveredCount += 1;
      if (row.signal === "BULLISH") bullCount += 1;
      else if (row.signal === "BEARISH") bearCount += 1;
    }
    if (hasEvidence) {
      evidenceSum += row.evidencePct as number;
      evidenceCount += 1;
    }
  }

  const bullPct =
    signalCoveredCount > 0 ? Math.round((bullCount / signalCoveredCount) * 100) : 0;
  const bearPct =
    signalCoveredCount > 0 ? Math.round((bearCount / signalCoveredCount) * 100) : 0;
  const isBullishCrowded = signalCoveredCount >= 3 && bullPct >= 75;
  const isBearishCrowded = signalCoveredCount >= 3 && bearPct >= 75;
  const avgEvidence =
    evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;

  const coveredRows = normalized
    .filter((r) => r.signal != null || r.evidencePct != null)
    .sort(rankByBacking);

  const bulls = coveredRows.filter((r) => r.signal === "BULLISH");
  const bears = coveredRows.filter((r) => r.signal === "BEARISH");
  const neutrals = coveredRows.filter((r) => r.signal === "NEUTRAL");
  const mixed = coveredRows.filter((r) => r.signal === "MIXED");

  let comparePair: WatchlistComparePair | null = null;
  if (coveredRows.length >= 2) {
    const topBull = bulls[0] ?? null;
    const topHedge = bears[0] ?? neutrals[0] ?? mixed[0] ?? null;

    if (topBull && topHedge && topBull.ticker !== topHedge.ticker) {
      comparePair = {
        primary: topBull.ticker,
        secondary: topHedge.ticker,
        bull: topBull.ticker,
        hedge: topHedge.ticker,
        kind: "bull-vs-hedge",
        label: "Compare Top Bull vs Top Hedge →",
      };
    } else {
      const topQuality = neutrals[0] ?? mixed[0] ?? null;
      const topBear = bears[0] ?? null;

      if (
        !topBull &&
        topQuality &&
        topBear &&
        topQuality.ticker !== topBear.ticker
      ) {
        comparePair = {
          primary: topQuality.ticker,
          secondary: topBear.ticker,
          bull: topQuality.ticker,
          hedge: topBear.ticker,
          kind: "quality-vs-bearish",
          label: "Compare Top Quality vs Bearish →",
        };
      } else {
        const first = topBull ?? topQuality ?? coveredRows[0];
        const second =
          coveredRows.find((r) => r.ticker !== first.ticker) ?? null;
        if (first && second) {
          comparePair = {
            primary: first.ticker,
            secondary: second.ticker,
            bull: first.ticker,
            hedge: second.ticker,
            kind: "top-two",
            label: "Compare Top Two Covered →",
          };
        }
      }
    }
  }

  return {
    totalStocks,
    sectorCount,
    topSector,
    topThree,
    otherCount,
    otherPct,
    barSegments,
    isConcentrated,
    coveredCount,
    signalCoveredCount,
    bullCount,
    bearCount,
    bullPct,
    bearPct,
    isBullishCrowded,
    isBearishCrowded,
    avgEvidence,
    comparePair,
  };
}

function canonicalizeWatchlistTicker(raw: string): string {
  const norm = normalizePortfolioTicker(raw);
  if (!norm) return "";
  const hkDigits = /^0*(\d{1,4})\.HK$/.exec(norm);
  return hkDigits ? `${hkDigits[1].padStart(4, "0")}.HK` : norm;
}

export interface WatchlistMarketMix {
  usCount: number;
  hkCount: number;
  total: number;
  label: string;
}

/**
 * Pure, deterministic dual-market (US vs HKEX) split counter over active
 * watchlist rows, deduplicating case/whitespace variants and HKEX padding
 * aliases (`700.hk` <-> `0700.HK`). Strictly privacy-safe (zero currency values).
 */
export function computeWatchlistMarketMix(
  rows: readonly WatchlistRiskRow[],
): WatchlistMarketMix {
  const seen = new Set<string>();
  let usCount = 0;
  let hkCount = 0;

  for (const row of rows) {
    const key = canonicalizeWatchlistTicker(row.ticker);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (key.endsWith(".HK")) {
      hkCount += 1;
    } else {
      usCount += 1;
    }
  }

  const total = usCount + hkCount;
  const label =
    usCount > 0 && hkCount > 0
      ? `${usCount} US · ${hkCount} HKEX`
      : usCount > 0
        ? `${usCount} US`
        : hkCount > 0
          ? `${hkCount} HKEX`
          : "";

  return { usCount, hkCount, total, label };
}

/**
 * Pure, non-mutating filter that returns watchlist rows currently held in
 * the user's Personal Portfolio (positive finite shares), preserving original
 * row order and supporting bidirectional HKEX canonical matching (700.HK <-> 0700.HK).
 */
export function filterWatchlistRowsToInBook(
  rows: readonly WatchlistRiskRow[],
  holdings: readonly WatchlistHeldPositionInput[],
): WatchlistRiskRow[] {
  if (rows.length === 0 || holdings.length === 0) return [];
  const heldKeys = new Set<string>();
  for (const holding of holdings) {
    if (
      typeof holding.shares !== "number" ||
      !Number.isFinite(holding.shares) ||
      holding.shares <= 0
    ) {
      continue;
    }
    const key = canonicalizeWatchlistTicker(holding.ticker);
    if (key) heldKeys.add(key);
  }
  if (heldKeys.size === 0) return [];

  const matched: WatchlistRiskRow[] = [];
  for (const row of rows) {
    const key = canonicalizeWatchlistTicker(row.ticker);
    if (key && heldKeys.has(key)) {
      matched.push(row);
    }
  }
  return matched;
}

/**
 * Pure, deterministic 0–100 watchlist diversification & risk-hygiene scorer.
 * Starts at 100 and applies transparent deductions for sector concentration,
 * one-sided directional crowding, elevated overnight heat, and shallow evidence depth.
 */
export function computeWatchlistDiversificationScore(
  summary: WatchlistRiskSummary,
  heatBudget: OvernightHeatBudget,
): WatchlistHealthScore {
  let rawScore = 100;

  if (summary.isConcentrated) {
    rawScore -= summary.topSector.pct >= 65 ? 25 : 15;
  }

  if (summary.isBullishCrowded || summary.isBearishCrowded) {
    rawScore -= 15;
  }

  if (heatBudget.status === "elevated") {
    rawScore -=
      heatBudget.totalHeatPct > heatBudget.ceilingPct * 1.5 ? 25 : 15;
  }

  if (summary.avgEvidence == null) {
    rawScore -= 10;
  } else if (summary.avgEvidence < 65) {
    rawScore -= 20;
  } else if (summary.avgEvidence < 80) {
    rawScore -= 8;
  }

  const score = Math.max(0, Math.min(100, Math.round(rawScore)));
  if (score >= 85) {
    return { score, grade: "A", label: "Well Balanced" };
  }
  if (score >= 70) {
    return { score, grade: "B", label: "Sound Guard" };
  }
  if (score >= 50) {
    return { score, grade: "C", label: "Watch Concentration" };
  }
  return { score, grade: "D", label: "High Risk Bias" };
}

/**
 * Pure, deterministic 4-pillar diagnostic breakdown backing the Watchlist
 * Health Score: Sector Spread, Directional Balance, Evidence Backing, and
 * Overnight Heat.
 */
export function buildWatchlistHealthPillars(
  summary: WatchlistRiskSummary,
  heatBudget: OvernightHeatBudget,
): WatchlistHealthPillar[] {
  const sectorStatus: WatchlistHealthPillarStatus =
    summary.topSector.pct >= 60
      ? "risk"
      : summary.isConcentrated
        ? "watch"
        : "strong";
  const sectorTip =
    sectorStatus === "risk"
      ? `Heavy ${summary.topSector.sector} weight — add an uncorrelated sector or trim.`
      : sectorStatus === "watch"
        ? `Elevated ${summary.topSector.sector} share — diversify before adding.`
        : `Healthy spread across ${summary.sectorCount} ${summary.sectorCount === 1 ? "sector" : "sectors"}.`;

  const crowdingMetric =
    summary.signalCoveredCount > 0
      ? `${summary.bullPct}% Bull · ${summary.bearPct}% Bear`
      : "No directional calls";
  const crowdingStatus: WatchlistHealthPillarStatus =
    summary.isBullishCrowded ||
    summary.isBearishCrowded ||
    summary.signalCoveredCount === 0
      ? "watch"
      : "strong";
  const crowdingTip = summary.isBullishCrowded
    ? "One-sided bullish lean — pair a hedge before sizing up."
    : summary.isBearishCrowded
      ? "One-sided bearish lean — check rebound risk before shorting."
      : summary.signalCoveredCount === 0
        ? "Scan names to check directional crowding before sizing."
        : `Balanced stance across ${summary.signalCoveredCount} covered ${summary.signalCoveredCount === 1 ? "name" : "names"}.`;

  const evidenceMetric =
    summary.avgEvidence != null ? `${summary.avgEvidence}% avg` : "Awaiting scans";
  const evidenceStatus: WatchlistHealthPillarStatus =
    summary.avgEvidence == null
      ? "watch"
      : summary.avgEvidence >= 80
        ? "strong"
        : summary.avgEvidence >= 65
          ? "watch"
          : "risk";
  const evidenceTip =
    summary.avgEvidence == null
      ? "Run scans to audit citation backing."
      : summary.avgEvidence >= 80
        ? "Strong citation depth across active desk memos."
        : summary.avgEvidence >= 65
          ? "Moderate depth — check lower-conviction citations."
          : "Thin backing — review primary citations before sizing.";

  const heatMetric =
    heatBudget.activeSetups > 0
      ? `${heatBudget.totalHeatPct}% / ${heatBudget.ceilingPct}% cap`
      : "0% idle";
  const heatStatus: WatchlistHealthPillarStatus =
    heatBudget.status === "elevated"
      ? "risk"
      : heatBudget.utilizationPct >= 80
        ? "watch"
        : "strong";
  const heatTip =
    heatBudget.status === "elevated"
      ? `Over ${heatBudget.ceilingPct}% cap — limit to ${heatBudget.maxSafePositions} ${heatBudget.maxSafePositions === 1 ? "trade" : "trades"} or cut to 0.5%.`
      : heatBudget.utilizationPct >= 80
        ? `Near cap (${heatBudget.utilizationPct}% used) — leave buffer before adding.`
        : heatBudget.activeSetups > 0
          ? `Within ${heatBudget.ceilingPct}% cap across ${heatBudget.activeSetups} active ${heatBudget.activeSetups === 1 ? "setup" : "setups"}.`
          : "Zero overnight heat — budget open for high-conviction entries.";

  return [
    {
      id: "sector",
      label: "Sector Spread",
      metric: `${summary.topSector.pct}% in ${summary.topSector.sector}`,
      status: sectorStatus,
      tip: sectorTip,
    },
    {
      id: "crowding",
      label: "Directional Balance",
      metric: crowdingMetric,
      status: crowdingStatus,
      tip: crowdingTip,
    },
    {
      id: "evidence",
      label: "Evidence Backing",
      metric: evidenceMetric,
      status: evidenceStatus,
      tip: evidenceTip,
    },
    {
      id: "heat",
      label: "Overnight Heat",
      metric: heatMetric,
      status: heatStatus,
      tip: heatTip,
    },
  ];
}

function sanitizePrivacySafeRiskPromptFragment(
  raw: string | null | undefined,
): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\r\n]+/g, " ")
    .replace(/(?:HK|US|SG|AU|CA|NT)?\$\s*\d[\d,.]*(?:\s*[kmb])?\b/gi, "")
    .replace(/\b(?:USD|HKD|SGD|AUD|CAD)\s*\d[\d,.]*(?:\s*[kmb])?\b/gi, "")
    .replace(/\b\d[\d,.]*\s*(?:shares?|shs)\b/gi, "")
    .replace(/(?:HK|US|SG|AU|CA|NT)?\$/gi, "")
    .replace(/\(\s*[·,;:-]*\s*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:)])/g, "$1")
    .trim();
}

/**
 * Pure, strictly privacy-safe portfolio-risk interrogation prompt for
 * FloatingEvidenceChat (zero user balances, share counts, or currency amounts).
 */
export function buildWatchlistRiskAskPrompt(
  input: WatchlistRiskAskPromptInput,
): string {
  const { summary, heatBudget, scopeLabel, regimeLabel } = input;
  const health =
    input.health ?? computeWatchlistDiversificationScore(summary, heatBudget);
  const cleanScope = sanitizePrivacySafeRiskPromptFragment(scopeLabel);
  const cleanSector =
    sanitizePrivacySafeRiskPromptFragment(summary.topSector.sector) ||
    FALLBACK_SECTOR;
  const cleanRegime = sanitizePrivacySafeRiskPromptFragment(regimeLabel);

  const scopePhrase = cleanScope
    ? `${cleanScope} portfolio`
    : "watchlist portfolio";
  const clauses: string[] = [
    `top sector is ${summary.topSector.pct}% in ${cleanSector}`,
  ];

  if (summary.signalCoveredCount > 0) {
    clauses.push(
      `directional mix is ${summary.bullPct}% Bullish / ${summary.bearPct}% Bearish`,
    );
  } else {
    clauses.push("directional mix has 0 directional calls yet");
  }

  clauses.push(
    summary.avgEvidence != null
      ? `avg evidence backing is ${summary.avgEvidence}%`
      : "avg evidence backing is awaiting scans",
  );

  if (heatBudget.activeSetups > 0) {
    clauses.push(
      `overnight heat is ${heatBudget.totalHeatPct.toFixed(1)}% vs ${heatBudget.ceilingPct}% ceiling`,
    );
  }

  if (cleanRegime) {
    clauses.push(`macro regime is ${cleanRegime}`);
  }

  if (summary.comparePair) {
    clauses.push(
      `top compare pair is ${summary.comparePair.primary} vs ${summary.comparePair.secondary}`,
    );
  }

  const rawPrompt = `Audit my ${scopePhrase} risk (Health ${health.score}/100 · Grade ${health.grade}): ${clauses.join(", ")}. Which concentration, crowding, or overnight-heat risk should I trim or hedge first?`;
  return sanitizePrivacySafeRiskPromptFragment(rawPrompt);
}

function sanitizePrivacySafeNoteFragment(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\r\n]+/g, " ")
    .replace(/(?:HK|US|SG|AU|CA|NT)?\$/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Pure, 100% privacy-safe (zero `$` / `HK$` / account balances) single-line
 * Portfolio Guard audit summary capped at `TICKER_NOTE_MAX_LENGTH`.
 */
export function buildWatchlistRiskGuardNoteSummary(
  input: WatchlistRiskGuardNoteSummaryInput,
): string {
  const { summary, heatBudget, health, scopeLabel, regimeLabel } = input;
  const cleanScope = sanitizePrivacySafeNoteFragment(scopeLabel);
  const cleanSector =
    sanitizePrivacySafeNoteFragment(summary.topSector.sector) || FALLBACK_SECTOR;
  const cleanRegime = sanitizePrivacySafeNoteFragment(regimeLabel);

  const parts: string[] = [
    `Guard Health ${health.score}/100 (${health.grade})`,
  ];
  if (cleanScope) {
    parts.push(cleanScope);
  }
  parts.push(`Top sector ${cleanSector} ${summary.topSector.pct}%`);

  if (summary.signalCoveredCount > 0) {
    parts.push(`${summary.bullPct}% Bull / ${summary.bearPct}% Bear`);
  } else {
    parts.push("0 directional calls");
  }

  parts.push(
    `Heat ${heatBudget.totalHeatPct.toFixed(1)}%/${heatBudget.ceilingPct}%`,
  );

  parts.push(
    summary.avgEvidence != null
      ? `Avg Evid ${summary.avgEvidence}%`
      : "Avg Evid N/A",
  );

  if (cleanRegime) {
    parts.push(`Regime: ${cleanRegime}`);
  }

  const joined = parts
    .join(" · ")
    .replace(/[\r\n]+/g, " ")
    .replace(/(?:HK|US|SG|AU|CA|NT)?\$/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (joined.length <= TICKER_NOTE_MAX_LENGTH) {
    return joined;
  }

  const truncated = joined
    .slice(0, TICKER_NOTE_MAX_LENGTH - 1)
    .replace(/[·\s]+$/u, "");
  return `${truncated}…`;
}

/**
 * Pure, deterministic Markdown brief builder for Watchlist Portfolio Guard
 * concentration, directional crowding, evidence depth, Sleep-Well overnight
 * heat budget, personal portfolio overlap, live macro regime, and suggested
 * comparison pair.
 */
export function buildWatchlistRiskGuardBriefMarkdown(
  summary: WatchlistRiskSummary,
  heatBudget?: OvernightHeatBudget | null,
  regimeData?: api.MarketRegimeResponse | null,
  scopeLabel?: string,
  inBookTickers?: readonly string[],
): string {
  const cleanScope = scopeLabel?.trim();
  const lines: string[] = [
    cleanScope
      ? `# Watchlist Portfolio Guard Brief (${cleanScope})`
      : "# Watchlist Portfolio Guard Brief",
    "",
  ];

  const effectiveHeatBudget: OvernightHeatBudget = heatBudget ?? {
    activeSetups: 0,
    riskPerTradePct: 1,
    totalHeatPct: 0,
    ceilingPct: DEFAULT_OVERNIGHT_HEAT_CEILING_PCT,
    status: "idle",
    maxSafePositions: 5,
    utilizationPct: 0,
  };
  const health = computeWatchlistDiversificationScore(
    summary,
    effectiveHeatBudget,
  );
  lines.push(
    `- **Health Score:** ${health.score}/100 · Grade ${health.grade} (${health.label})`,
  );

  const spreadLead = summary.isConcentrated
    ? "Concentrated"
    : `Balanced Spread (${summary.sectorCount} ${summary.sectorCount === 1 ? "sector" : "sectors"})`;
  const concentrationWarn = summary.isConcentrated
    ? " — Warning: correlated drawdown risk if this theme reverses."
    : "";
  lines.push(
    `- **Status & Sector Spread:** ${spreadLead} · Top Sector: ${summary.topSector.sector} ${summary.topSector.pct}% (${summary.topSector.count}/${summary.totalStocks})${concentrationWarn}`,
  );

  const cleanInBook: string[] = [];
  if (inBookTickers && inBookTickers.length > 0) {
    const seen = new Set<string>();
    for (const raw of inBookTickers) {
      const display = raw.trim().toUpperCase();
      if (!display) continue;
      const key = canonicalizeWatchlistTicker(display);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      cleanInBook.push(display);
    }
  }
  if (cleanInBook.length > 0) {
    lines.push(
      `- **Portfolio Overlap:** ${cleanInBook.length}/${summary.totalStocks} already held (${cleanInBook.join(", ")})`,
    );
  }

  if (summary.signalCoveredCount > 0) {
    const callsWord =
      summary.signalCoveredCount === 1 ? "directional call" : "directional calls";
    const crowdingWarn = summary.isBullishCrowded
      ? " — One-sided bullish bias"
      : summary.isBearishCrowded
        ? " — One-sided bearish bias"
        : "";
    lines.push(
      `- **Directional Crowding:** ${summary.bullPct}% Bullish / ${summary.bearPct}% Bearish (${summary.signalCoveredCount} ${callsWord})${crowdingWarn}`,
    );
  } else {
    lines.push("- **Directional Crowding:** No directional calls yet (0 directional calls)");
  }

  if (summary.avgEvidence != null) {
    const stocksWord = summary.coveredCount === 1 ? "covered stock" : "covered stocks";
    lines.push(
      `- **Avg Evidence Backing:** ${summary.avgEvidence}% across ${summary.coveredCount} ${stocksWord}`,
    );
  } else {
    lines.push("- **Avg Evidence Backing:** N/A");
  }

  if (heatBudget && heatBudget.activeSetups > 0) {
    const heatVerdict =
      heatBudget.status === "elevated" ? "OVER CEILING" : "Within ceiling";
    const tradesWord =
      heatBudget.maxSafePositions === 1 ? "safe trade" : "safe trades";
    lines.push(
      `- **Overnight Heat Budget:** ${heatBudget.activeSetups} × ${heatBudget.riskPerTradePct}% = ${heatBudget.totalHeatPct}% vs ${heatBudget.ceilingPct}% Sleep-Well ceiling (${heatVerdict}, max ${heatBudget.maxSafePositions} ${tradesWord})`,
    );
  }

  if (regimeData) {
    const label =
      regimeData.regime_label?.trim() ||
      REGIME_FALLBACK_LABELS[regimeData.regime] ||
      regimeData.regime;
    const vixSuffix =
      typeof regimeData.vix_level === "number" && Number.isFinite(regimeData.vix_level)
        ? ` · VIX ${regimeData.vix_level.toFixed(1)}`
        : "";
    lines.push(`- **Macro Regime:** ${label}${vixSuffix}`);
  }

  if (summary.comparePair) {
    const cleanPairLabel = summary.comparePair.label.replace(/\s*→\s*$/, "");
    lines.push(
      `- **Suggested Pair Comparison:** ${summary.comparePair.primary} vs ${summary.comparePair.secondary} (${cleanPairLabel})`,
    );
  }

  lines.push("");
  lines.push(
    "> Not financial advice. Generated by MarketPulse for research & educational use.",
  );

  return lines.join("\n");
}

export function WatchlistRiskGuard({
  rows,
  activeSector,
  onSelectSector,
  scopeLabel,
}: WatchlistRiskGuardProps) {
  const fullSummary = useMemo(() => computeWatchlistRiskSummary(rows), [rows]);
  const portfolioState = usePortfolioState();
  const inBookRows = useMemo(
    () => filterWatchlistRowsToInBook(rows, portfolioState.holdings),
    [rows, portfolioState.holdings],
  );
  const inBookOverlapTickers = useMemo(() => {
    if (inBookRows.length === 0) return [];
    const seen = new Set<string>();
    const matched: string[] = [];
    for (const row of inBookRows) {
      const displayTicker = row.ticker.trim().toUpperCase();
      if (!displayTicker) continue;
      const key = canonicalizeWatchlistTicker(displayTicker);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      matched.push(displayTicker);
    }
    return matched;
  }, [inBookRows]);
  const [inBookScopeOnly, setInBookScopeOnly] = useState(false);
  const canToggleInBookScope =
    inBookOverlapTickers.length > 0 &&
    inBookRows.length > 0 &&
    inBookOverlapTickers.length < (fullSummary?.totalStocks ?? 0);
  const effectiveInBookOnly = inBookScopeOnly && canToggleInBookScope;
  const activeRows = effectiveInBookOnly ? inBookRows : rows;
  const activeScopeLabel = effectiveInBookOnly
    ? scopeLabel?.trim()
      ? `${scopeLabel.trim()} · In Book`
      : "In Book Only"
    : scopeLabel;
  const summary = useMemo(
    () =>
      effectiveInBookOnly
        ? computeWatchlistRiskSummaryInternal(activeRows, 1)
        : fullSummary,
    [effectiveInBookOnly, activeRows, fullSummary],
  );
  const marketMix = useMemo(
    () => computeWatchlistMarketMix(activeRows),
    [activeRows],
  );
  const riskPerTradePct = useSyncExternalStore(
    subscribeHeatRiskPct,
    getHeatRiskSnapshot,
    getServerHeatRiskSnapshot,
  );
  const heatCeilingPct = useSyncExternalStore(
    subscribeHeatCeilingPct,
    readOvernightHeatCeilingPct,
    getServerHeatCeilingSnapshot,
  );
  const heatBudget = useMemo(
    () => computeOvernightHeatBudget(activeRows, riskPerTradePct, heatCeilingPct),
    [activeRows, riskPerTradePct, heatCeilingPct],
  );
  const healthScore = useMemo(
    () =>
      summary
        ? computeWatchlistDiversificationScore(summary, heatBudget)
        : null,
    [summary, heatBudget],
  );
  const healthPillars = useMemo(
    () => (summary ? buildWatchlistHealthPillars(summary, heatBudget) : []),
    [summary, heatBudget],
  );
  const saveNoteTicker = useMemo(() => {
    const candidate =
      summary?.comparePair?.primary ??
      activeRows
        .find((row) => row.ticker.trim().length > 0)
        ?.ticker.trim()
        .toUpperCase() ??
      "";
    return normalizeNoteTicker(candidate);
  }, [summary, activeRows]);
  const askChatTicker = useMemo(() => {
    if (saveNoteTicker) return saveNoteTicker;
    const comparePrimary = summary?.comparePair?.primary?.trim().toUpperCase();
    if (comparePrimary) return comparePrimary;
    const firstActive = activeRows
      .find((row) => row.ticker.trim().length > 0)
      ?.ticker.trim()
      .toUpperCase();
    if (firstActive) return firstActive;
    return (
      rows
        .find((row) => row.ticker.trim().length > 0)
        ?.ticker.trim()
        .toUpperCase() ?? ""
    );
  }, [saveNoteTicker, summary, activeRows, rows]);
  const [healthDrawerOpen, setHealthDrawerOpen] = useState(false);
  const regimeData = useSyncExternalStore(
    subscribeGuardRegime,
    readFreshGuardRegimeCache,
    getServerGuardRegimeSnapshot,
  );
  const regimeLabel = regimeData
    ? regimeData.regime_label?.trim() ||
      REGIME_FALLBACK_LABELS[regimeData.regime] ||
      regimeData.regime
    : "";
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [savedGuardNote, setSavedGuardNote] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const shouldFetchRegime = Boolean(summary && heatBudget.activeSetups > 0);

  const handleToggleHealthDrawer = useCallback(() => {
    setHealthDrawerOpen((prev) => !prev);
    playDeskSound("tick");
  }, []);

  const handleAskRiskChat = useCallback(() => {
    if (!summary || !healthScore || !askChatTicker) return;
    const prompt = buildWatchlistRiskAskPrompt({
      summary,
      heatBudget,
      health: healthScore,
      scopeLabel: activeScopeLabel,
      regimeLabel: regimeLabel || null,
    });
    if (!prompt) return;
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: askChatTicker,
      prompt,
    };
    openEvidenceChat(detail);
    playDeskSound("tick");
  }, [
    summary,
    healthScore,
    askChatTicker,
    heatBudget,
    activeScopeLabel,
    regimeLabel,
  ]);

  const handleToggleInBookScope = useCallback(() => {
    if (!canToggleInBookScope) return;
    setInBookScopeOnly(!effectiveInBookOnly);
    playDeskSound("tick");
  }, [canToggleInBookScope, effectiveInBookOnly]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (saveNoteTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  const handleCopyRiskBrief = useCallback(async () => {
    if (!summary) return;
    const markdown = buildWatchlistRiskGuardBriefMarkdown(
      summary,
      heatBudget,
      regimeData,
      activeScopeLabel,
      inBookOverlapTickers,
    );
    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }
    if (!copied || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedBrief(true);
    if (typeof window !== "undefined") {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setCopiedBrief(false);
        copyTimerRef.current = null;
      }, 1800);
    }
  }, [summary, heatBudget, regimeData, activeScopeLabel, inBookOverlapTickers]);

  const handleSaveGuardNote = useCallback(() => {
    if (!summary || !healthScore || !saveNoteTicker) return;
    const noteSummary = buildWatchlistRiskGuardNoteSummary({
      summary,
      heatBudget,
      health: healthScore,
      scopeLabel: activeScopeLabel,
      regimeLabel: regimeLabel || null,
    });
    const saved = saveTickerNote(saveNoteTicker, noteSummary);
    if (!saved || !mountedRef.current) return;
    playDeskSound("complete");
    setSavedGuardNote(true);
    if (typeof window !== "undefined") {
      if (saveNoteTimerRef.current !== null) {
        window.clearTimeout(saveNoteTimerRef.current);
      }
      saveNoteTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setSavedGuardNote(false);
        saveNoteTimerRef.current = null;
      }, 2000);
    }
  }, [summary, healthScore, saveNoteTicker, heatBudget, activeScopeLabel, regimeLabel]);

  useEffect(() => {
    if (!shouldFetchRegime) return;
    let cancelled = false;
    loadGuardRegimeIfNeeded(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [shouldFetchRegime]);

  if (!fullSummary || !summary || !healthScore) return null;

  const isDefensiveRegime =
    regimeData != null &&
    (regimeData.regime === "risk_off" || regimeData.regime === "cautious");
  const vixText =
    regimeData &&
    typeof regimeData.vix_level === "number" &&
    Number.isFinite(regimeData.vix_level)
      ? regimeData.vix_level.toFixed(1)
      : null;
  const regimeBaseText = vixText != null ? `${regimeLabel} · VIX ${vixText}` : regimeLabel;
  const regimePillText = isDefensiveRegime
    ? `${regimeBaseText} — consider 0.5% risk/trade`
    : regimeBaseText;
  const regimePillClassName =
    regimeData?.regime === "risk_off"
      ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
      : regimeData?.regime === "cautious"
        ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-200"
        : regimeData?.regime === "risk_on"
          ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200"
          : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]";

  return (
    <section
      data-testid="watchlist-risk-guard"
      aria-label="Portfolio guard: concentration and directional exposure"
      className="min-w-0 max-w-full space-y-3.5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-3.5 shadow-[var(--al-shadow-premium)] sm:px-4 sm:py-4 dark:bg-[#161e2e]"
    >
      {/* Header */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-0.5">
          {summary.isConcentrated ? (
            <ShieldAlert
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-amber-bold)" }}
              aria-hidden
            />
          ) : (
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-on-surface-muted)" }}
              aria-hidden
            />
          )}
          <span className="al-eyebrow">
            PORTFOLIO GUARD · Concentration &amp; Directional Exposure
          </span>
          {activeScopeLabel ? (
            <span
              data-testid="risk-guard-scope-caption"
              className="text-xs tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              · {summary.totalStocks}{" "}
              {summary.totalStocks === 1 ? "name" : "names"} ({activeScopeLabel})
            </span>
          ) : null}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="risk-guard-score-pill"
            data-health-grade={healthScore.grade}
            data-health-score={healthScore.score}
            data-expanded={healthDrawerOpen ? "true" : "false"}
            aria-expanded={healthDrawerOpen}
            aria-controls="risk-guard-health-drawer-panel"
            onClick={handleToggleHealthDrawer}
            title={`Watchlist Health: ${healthScore.score}/100 · Grade ${healthScore.grade} (${healthScore.label}) — click to ${healthDrawerOpen ? "hide" : "inspect"} 4-pillar breakdown`}
            className={cn(
              "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight tabular-nums transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              HEALTH_GRADE_PILL_CLASSES[healthScore.grade],
              healthDrawerOpen && "ring-1 ring-[var(--al-gold)]",
            )}
          >
            <span>
              Health {healthScore.score}/100 · Grade {healthScore.grade}
            </span>
            <ChevronDown
              className={cn(
                "size-3 shrink-0 transition-transform duration-150",
                healthDrawerOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>

          {marketMix.total > 0 ? (
            <span
              data-testid="risk-guard-market-mix-pill"
              data-us-count={marketMix.usCount}
              data-hk-count={marketMix.hkCount}
              title={`Active market mix: ${marketMix.label}`}
              className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold leading-tight tabular-nums text-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
            >
              {marketMix.label}
            </span>
          ) : null}

          {inBookOverlapTickers.length > 0 ? (
            <button
              type="button"
              data-testid="risk-guard-in-book-pill"
              aria-pressed={effectiveInBookOnly}
              data-active={effectiveInBookOnly ? "true" : "false"}
              data-scoped={effectiveInBookOnly ? "in-book" : "all"}
              disabled={!canToggleInBookScope}
              onClick={handleToggleInBookScope}
              title={
                effectiveInBookOnly
                  ? `Scoped to Personal Portfolio holdings (${inBookOverlapTickers.join(", ")}) — click to show full watchlist`
                  : `Already held in Personal Portfolio: ${inBookOverlapTickers.join(", ")}`
              }
              className={cn(
                "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold leading-tight tabular-nums text-[#7c5a00] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                canToggleInBookScope
                  ? "cursor-pointer hover:bg-[#fbf1d3] active:scale-[0.98] dark:hover:bg-[#312811]"
                  : "cursor-default",
                effectiveInBookOnly && "ring-1 ring-[var(--al-gold)]",
              )}
            >
              <Briefcase className="size-3 shrink-0" aria-hidden="true" />
              <span>
                In Book {inBookOverlapTickers.length}/{fullSummary.totalStocks}
              </span>
              {effectiveInBookOnly ? (
                <span
                  aria-hidden="true"
                  data-testid="risk-guard-in-book-clear"
                  className="ml-0.5 inline-flex shrink-0 items-center text-[12px] font-bold leading-none text-[var(--al-gold)]"
                >
                  ×
                </span>
              ) : null}
            </button>
          ) : null}

          {summary.isConcentrated ? (
            <Pill
              variant="amber"
              data-testid="risk-guard-status-pill"
              className="normal-case tabular-nums"
            >
              Concentrated · {summary.topSector.pct}% {summary.topSector.sector}
            </Pill>
          ) : (
            <Pill
              variant="gray"
              data-testid="risk-guard-status-pill"
              className="normal-case tabular-nums"
            >
              Balanced Spread · {summary.sectorCount}{" "}
              {summary.sectorCount === 1 ? "sector" : "sectors"}
            </Pill>
          )}
        </div>
      </div>

      {/* Interactive Health Score 4-Pillar Diagnostic Breakdown Drawer */}
      {healthDrawerOpen ? (
        <div
          id="risk-guard-health-drawer-panel"
          data-testid="risk-guard-health-drawer"
          role="region"
          aria-label="Watchlist health score 4-pillar breakdown"
          className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-white p-3 shadow-xs dark:bg-[#161e2e]"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="al-eyebrow">
                Health Score 4-Pillar Breakdown
              </span>
              <span
                className="text-xs font-medium tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                · {healthScore.score}/100 ({healthScore.label})
              </span>
            </div>
            <button
              type="button"
              data-testid="risk-guard-health-drawer-close"
              onClick={handleToggleHealthDrawer}
              className="al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a]"
            >
              Hide
            </button>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
            {healthPillars.map((pillar) => {
              const statusMeta = HEALTH_PILLAR_STATUS_META[pillar.status];
              return (
                <div
                  key={pillar.id}
                  data-testid={`risk-guard-pillar-${pillar.id}`}
                  data-status={pillar.status}
                  className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-slate-50 p-2.5 dark:bg-[#0f172a]"
                >
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="al-eyebrow truncate">{pillar.label}</span>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight",
                        statusMeta.badgeClass,
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-1.5 shrink-0 rounded-full",
                          statusMeta.dotClass,
                        )}
                      />
                      <span>{statusMeta.label}</span>
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
                    {pillar.metric}
                  </div>
                  <p
                    className="mt-1 text-[11px] leading-snug"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {pillar.tip}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Visual Sector Allocation Bar + Top-3 Breakdown Strip */}
      <div className="space-y-2">
        <div
          className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
          role="img"
          aria-label={`Sector allocation: ${summary.barSegments
            .map((segment) => `${segment.label} ${segment.pct}%`)
            .join(", ")}`}
        >
          {summary.barSegments.map((segment) => (
            <span
              key={segment.key}
              title={`${segment.label}: ${segment.pct}% (${segment.count} of ${summary.totalStocks})`}
              className={cn(
                "h-full border-r border-white transition-all duration-200 last:border-r-0 dark:border-slate-900",
                segment.toneClass,
              )}
              style={{
                width: `${segment.pctExact.toFixed(2)}%`,
                minWidth: "4px",
              }}
            />
          ))}
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Top sector breakdown"
        >
          {summary.topThree.map((bucket, idx) => {
            const clickable = Boolean(onSelectSector) && !bucket.isFallback;
            const normalizedActive = activeSector?.trim().toLowerCase() ?? "";
            const isActive = Boolean(
              normalizedActive &&
                normalizedActive !== "all" &&
                !bucket.isFallback &&
                normalizedActive === bucket.sector.trim().toLowerCase(),
            );
            const dotTone = SECTOR_BAR_TONES[idx] ?? SECTOR_BAR_TONES[3];
            const chipLabel = `${bucket.sector} · ${bucket.pct}% (${bucket.count})`;

            if (clickable) {
              return (
                <button
                  key={bucket.sector}
                  type="button"
                  onClick={() => onSelectSector?.(bucket.sector)}
                  aria-pressed={isActive}
                  data-active={isActive ? "true" : "false"}
                  title={
                    isActive
                      ? `Clear ${bucket.sector} filter`
                      : `Filter list to ${bucket.sector}`
                  }
                  className={cn(
                    "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-all duration-150",
                    "active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    isActive
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-2xs dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:bg-[#0f172a]",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn("size-2 shrink-0 rounded-full", dotTone)}
                  />
                  <span className="truncate">{chipLabel}</span>
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      data-testid="risk-sector-clear-cue"
                      className="ml-0.5 inline-flex shrink-0 items-center text-[12px] font-bold leading-none text-[var(--al-gold)]"
                    >
                      ×
                    </span>
                  ) : null}
                </button>
              );
            }

            return (
              <span
                key={bucket.sector}
                data-active={isActive ? "true" : "false"}
                className={cn(
                  "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums",
                  isActive
                    ? "border-[var(--al-gold)] bg-[#fef9eb] font-semibold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]",
                )}
              >
                <span
                  aria-hidden
                  className={cn("size-2 shrink-0 rounded-full", dotTone)}
                />
                <span className="truncate">{chipLabel}</span>
              </span>
            );
          })}

          {summary.otherCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]">
              <span
                aria-hidden
                className={cn("size-2 shrink-0 rounded-full", SECTOR_BAR_TONES[3])}
              />
              <span>
                Other · {summary.otherPct}% ({summary.otherCount})
              </span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Sleep-Well Overnight Heat Budget */}
      {heatBudget.activeSetups > 0 ? (
        <div
          data-testid="watchlist-heat-budget"
          data-heat-status={heatBudget.status}
          className={cn(
            "min-w-0 max-w-full space-y-2 rounded-xl border px-3 py-2.5",
            heatBudget.status === "elevated"
              ? "border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-[#2a1219]"
              : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#0f172a]",
          )}
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {/* Left: Shield + Label + Heat Formula + Status Pill */}
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1">
              {heatBudget.status === "elevated" ? (
                <ShieldAlert
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-red-bold)" }}
                  aria-hidden
                />
              ) : (
                <ShieldCheck
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-green-bold)" }}
                  aria-hidden
                />
              )}
              <span className="text-xs font-semibold text-[var(--al-on-surface)]">
                Overnight heat budget
              </span>
              <span
                data-testid="watchlist-heat-readout"
                className="font-mono text-xs tabular-nums text-[var(--al-on-surface-muted)]"
              >
                {heatBudget.activeSetups} × {heatBudget.riskPerTradePct}% ={" "}
                <strong
                  className="font-bold"
                  style={{
                    color:
                      heatBudget.status === "elevated"
                        ? "var(--al-red-fg)"
                        : "var(--al-on-surface)",
                  }}
                >
                  {heatBudget.totalHeatPct}%
                </strong>{" "}
                total risk
              </span>
              {heatBudget.status === "elevated" ? (
                <>
                  <Pill
                    variant="red"
                    data-testid="watchlist-heat-status-pill"
                    className="normal-case tabular-nums"
                  >
                    Over {heatBudget.ceilingPct}% ceiling · cap at{" "}
                    {heatBudget.maxSafePositions}{" "}
                    {heatBudget.maxSafePositions === 1 ? "trade" : "trades"}
                  </Pill>
                  {heatBudget.riskPerTradePct > 0.5 ? (
                    <button
                      type="button"
                      data-testid="risk-guard-fit-ceiling-btn"
                      onClick={() => {
                        writeHeatRiskPct(0.5);
                        playDeskSound("tick");
                      }}
                      title={`Cut overnight risk per trade to 0.5% to fit under the ${heatBudget.ceilingPct}% Sleep-Well ceiling`}
                      className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold leading-tight tabular-nums text-[#7c5a00] transition-colors duration-150 hover:bg-[#fbf1d3] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
                    >
                      Cut to 0.5%/trade
                    </button>
                  ) : null}
                </>
              ) : (
                <Pill
                  variant="green"
                  data-testid="watchlist-heat-status-pill"
                  className="normal-case tabular-nums"
                >
                  Within {heatBudget.ceilingPct}% Sleep-Well ceiling
                </Pill>
              )}
            </div>

            {/* Right: Per-Trade Risk Selector (0.5% / 1% / 2%) + Heat Ceiling Tuner (3% / 5% / 8%) */}
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1.5">
              <div
                role="group"
                aria-label="Risk per trade"
                className="flex min-w-0 flex-wrap items-center gap-1"
              >
                <span
                  className="mr-0.5 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Risk/trade
                </span>
                {OVERNIGHT_HEAT_RISK_PRESETS.map((preset) => {
                  const selected = heatBudget.riskPerTradePct === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      data-testid={`heat-risk-pct-${preset}`}
                      aria-pressed={selected}
                      data-active={selected ? "true" : "false"}
                      onClick={() => {
                        writeHeatRiskPct(preset);
                        playDeskSound("tick");
                      }}
                      title={`Assume ${preset}% portfolio risk per stop-loss`}
                      className={cn(
                        "al-chip-btn shrink-0 whitespace-nowrap px-2 py-0.5 text-[11px] leading-tight tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        selected &&
                          "border-[var(--al-gold)] bg-[#fef9eb] bg-none text-[#7c5a00] shadow-none dark:bg-[#241d0c] dark:text-[#f5d57a]",
                      )}
                    >
                      {preset}%
                    </button>
                  );
                })}
              </div>

              <div
                role="group"
                aria-label="Heat ceiling"
                className="flex min-w-0 flex-wrap items-center gap-1"
              >
                <span
                  className="mr-0.5 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Ceiling
                </span>
                {OVERNIGHT_HEAT_CEILING_PRESETS.map((preset) => {
                  const selected = heatBudget.ceilingPct === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      data-testid={`heat-ceiling-pct-${preset}`}
                      aria-pressed={selected}
                      data-active={selected ? "true" : "false"}
                      onClick={() => {
                        writeOvernightHeatCeilingPct(preset);
                        playDeskSound("tick");
                      }}
                      title={`Set Sleep-Well overnight heat ceiling to ${preset}%`}
                      className={cn(
                        "inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight tabular-nums transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        selected
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                      )}
                    >
                      {preset}%
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Thin Horizontal Progress Bar (0% -> 5% ceiling) */}
          <div
            role="progressbar"
            aria-label="Overnight heat budget utilization"
            aria-valuenow={heatBudget.utilizationPct}
            aria-valuemin={0}
            aria-valuemax={100}
            data-testid="watchlist-heat-bar"
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
          >
            <span
              data-testid="watchlist-heat-bar-fill"
              className="al-bar-fill-smooth block h-full rounded-full"
              style={{
                width: `${heatBudget.utilizationPct}%`,
                backgroundColor:
                  heatBudget.status === "elevated"
                    ? "var(--al-red-bold)"
                    : "var(--al-gold)",
              }}
            />
          </div>

          {/* Live Cross-Market Macro Regime Context Pill */}
          {regimeData ? (
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 pt-0.5">
              <span
                data-testid="risk-guard-regime-pill"
                data-regime={regimeData.regime}
                title={regimeData.regime_note || undefined}
                className={cn(
                  "inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl border px-2.5 py-0.5 text-[11px] font-medium leading-snug tabular-nums sm:rounded-full",
                  regimePillClassName,
                )}
              >
                <Activity className="size-3 shrink-0" aria-hidden="true" />
                <span className="whitespace-normal break-words">
                  {regimePillText}
                </span>
                <span aria-hidden="true" className="opacity-50">
                  ·
                </span>
                <Link
                  href="/sectors"
                  data-testid="risk-guard-regime-sectors-link"
                  title="Open Sector Rotation Leaderboard"
                  className="shrink-0 font-semibold underline decoration-current underline-offset-2 transition-opacity hover:opacity-80 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                >
                  Sectors →
                </Link>
              </span>
              {isDefensiveRegime && heatBudget.riskPerTradePct > 0.5 ? (
                <button
                  type="button"
                  data-testid="risk-guard-defensive-btn"
                  onClick={() => {
                    writeHeatRiskPct(0.5);
                    playDeskSound("tick");
                  }}
                  title="Switch overnight risk budget to 0.5% per trade for elevated volatility"
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold leading-tight tabular-nums text-[#7c5a00] transition-colors duration-150 hover:bg-[#fbf1d3] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
                >
                  Set 0.5%
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 3-Tile Risk Diagnostics Row */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {/* Tile 1: Top Sector Weight */}
        <div
          data-testid="risk-tile-sector"
          className={cn(
            "min-w-0 rounded-xl border p-3",
            summary.isConcentrated
              ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-[#241d0c]"
              : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#0f172a]",
          )}
        >
          <div className="al-eyebrow">Top Sector Weight</div>
          <div className="mt-1 flex items-baseline gap-1.5 truncate text-sm font-bold tabular-nums text-[var(--al-on-surface)]">
            <span
              style={
                summary.isConcentrated
                  ? { color: "var(--al-amber-fg)" }
                  : undefined
              }
            >
              {summary.topSector.pct}%
            </span>
            <span className="truncate font-semibold">
              in {summary.topSector.sector}
            </span>
          </div>
          <p
            className="mt-1 text-xs leading-snug"
            style={{
              color: summary.isConcentrated
                ? "var(--al-amber-fg)"
                : "var(--al-on-surface-muted)",
            }}
          >
            {summary.isConcentrated
              ? "Correlated drawdown risk if this theme reverses."
              : `No single theme above 45% across ${summary.sectorCount} ${summary.sectorCount === 1 ? "sector" : "sectors"}.`}
          </p>
        </div>

        {/* Tile 2: Directional Crowding */}
        <div
          data-testid="risk-tile-crowding"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
        >
          <div className="al-eyebrow">Directional Crowding</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-sm font-bold tabular-nums">
            {summary.signalCoveredCount > 0 ? (
              <>
                <span style={{ color: "var(--al-green-fg)" }}>
                  {summary.bullPct}% Bullish
                </span>
                <span
                  className="font-normal"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  ·
                </span>
                <span style={{ color: "var(--al-red-fg)" }}>
                  {summary.bearPct}% Bearish
                </span>
              </>
            ) : (
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                No directional calls yet
              </span>
            )}
          </div>
          <p
            className="mt-1 text-xs leading-snug"
            style={{
              color: summary.isBullishCrowded
                ? "var(--al-amber-fg)"
                : "var(--al-on-surface-muted)",
            }}
          >
            {summary.isBullishCrowded
              ? "One-sided bullish bias — consider adding a hedge."
              : summary.isBearishCrowded
                ? "One-sided bearish bias across covered names."
                : summary.signalCoveredCount > 0
                  ? `Balanced directional mix across ${summary.signalCoveredCount} covered ${summary.signalCoveredCount === 1 ? "stock" : "stocks"}.`
                  : "Scan names to check bullish vs. bearish crowding."}
          </p>
        </div>

        {/* Tile 3: Avg Evidence Backing */}
        <div
          data-testid="risk-tile-evidence"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
        >
          <div className="al-eyebrow">Avg Evidence Backing</div>
          <div className="mt-1 flex items-baseline gap-1.5 text-sm font-bold tabular-nums text-[var(--al-on-surface)]">
            <span>
              {summary.avgEvidence != null ? `${summary.avgEvidence}%` : "—"}
            </span>
            <span
              className="truncate text-xs font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              across {summary.coveredCount} covered{" "}
              {summary.coveredCount === 1 ? "stock" : "stocks"}
            </span>
          </div>
          <p
            className="mt-1 text-xs leading-snug"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {summary.avgEvidence == null
              ? "Run analyst scans to audit citation depth."
              : summary.avgEvidence >= 80
                ? "Strong citation grounding across active desk calls."
                : summary.avgEvidence >= 65
                  ? "Moderate audit depth — verify lower-conviction memos."
                  : "Thin evidence backing — review citations before sizing."}
          </p>
        </div>
      </div>

      {/* Actionable 1-Click Footer Links */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 border-t border-[var(--al-outline)] pt-2.5">
        <Link
          href="/supply-chain"
          data-testid="risk-guard-supply-chain-link"
          className={cn(
            "inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150 dark:bg-[#0f172a]",
            "hover:border-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
          )}
        >
          <Network
            className="size-3.5 shrink-0"
            style={{ color: "var(--al-on-surface-muted)" }}
            aria-hidden
          />
          <span className="truncate">Simulate Supply-Chain Shock →</span>
        </Link>

        {summary.comparePair ? (
          <Link
            href={`/tickers?ticker=${encodeURIComponent(summary.comparePair.primary)}&compare=${encodeURIComponent(summary.comparePair.secondary)}`}
            data-testid="risk-guard-compare-link"
            data-compare-kind={summary.comparePair.kind}
            className={cn(
              "inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-all duration-150 dark:bg-[#241d0c] dark:text-[#f5d57a]",
              "hover:bg-[#fbf1d3] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:hover:bg-[#312811]",
            )}
          >
            <Scale
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
            <span className="truncate">{summary.comparePair.label}</span>
            <span
              className="hidden shrink-0 font-mono text-[11px] sm:inline"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {summary.comparePair.primary} / {summary.comparePair.secondary}
            </span>
          </Link>
        ) : null}

        <button
          type="button"
          data-testid="risk-guard-copy-brief-btn"
          onClick={() => void handleCopyRiskBrief()}
          title="Copy Portfolio Guard risk brief as Markdown (.md)"
          className={cn(
            "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-150",
            "active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
            copiedBrief
              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:bg-[#0f172a]",
          )}
        >
          {copiedBrief ? (
            <>
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Copied brief</span>
            </>
          ) : (
            <>
              <Copy
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-on-surface-muted)" }}
                aria-hidden="true"
              />
              <span>Copy Risk Brief</span>
            </>
          )}
        </button>

        {saveNoteTicker ? (
          <button
            type="button"
            data-testid="risk-guard-save-note-btn"
            data-saved={savedGuardNote ? "true" : "false"}
            data-target-ticker={saveNoteTicker}
            onClick={handleSaveGuardNote}
            title={`Save privacy-safe Portfolio Guard audit note to ${saveNoteTicker} notebook`}
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-150",
              "active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              savedGuardNote
                ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:bg-[#0f172a]",
            )}
          >
            {savedGuardNote ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Saved Note</span>
              </>
            ) : (
              <>
                <NotebookPen
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-on-surface-muted)" }}
                  aria-hidden="true"
                />
                <span>Save Note</span>
              </>
            )}
          </button>
        ) : null}

        {askChatTicker ? (
          <button
            type="button"
            data-testid="risk-guard-ask-chat-btn"
            data-target-ticker={askChatTicker}
            onClick={handleAskRiskChat}
            title={`Ask Evidence Chat to audit portfolio risk (anchored on ${askChatTicker})`}
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-all duration-150",
              "hover:bg-[#fbf1d3] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]",
            )}
          >
            <MessageSquareText
              className="size-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>Ask Chat on Risk</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
