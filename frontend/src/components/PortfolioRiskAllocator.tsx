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
  Calculator,
  Copy,
  LoaderCircle,
  ShieldCheck,
  X,
} from "lucide-react";

import { Pill, type PillVariant } from "@/components/primitives";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import {
  OVERNIGHT_HEAT_RISK_PRESETS,
  OVERNIGHT_HEAT_RISK_STORAGE_KEY,
} from "@/components/WatchlistRiskGuard";
import * as api from "@/lib/api";
import { extractPriceLevels } from "@/lib/price-levels";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";
import type { SignalCard } from "@/types/api";

export const MAX_PORTFOLIO_HEAT_PCT = 5;
export const ALLOCATOR_HYDRATION_CAP = 8;

const TRADE_SIZER_STORAGE_KEY = "marketpulse-trade-sizer";
const TRADE_SIZER_EVENT = "mp-trade-sizer-change";
const OVERNIGHT_HEAT_RISK_EVENT = "mp-watchlist-heat-risk-change";

const DEFAULT_USD_ACCOUNT = 25_000;
const DEFAULT_HKD_ACCOUNT = 250_000;
const DEFAULT_RISK_PCT: AllocatorRiskPct = 1;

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
export type AllocatorSide = "LONG" | "SHORT";
export type AllocatorRowStatus =
  | "sized"
  | "below_one_lot"
  | "capital_exhausted"
  | "missing_levels";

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
}

export interface PortfolioAllocationInput {
  candidates: AllocationCandidateInput[];
  accountSize: number;
  riskPerTradePct: number;
  market: "us" | "hk";
  maxPortfolioHeatPct?: number;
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
  status: AllocatorRowStatus;
}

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
  stopBasis: string | null;
}

interface ParsedTradeSizerPrefs {
  accountUsd: number;
  accountHkd: number;
  riskPct: AllocatorRiskPct;
}

const allocatorCardCache = new Map<string, SignalCard>();
let memoryRiskPct: AllocatorRiskPct = DEFAULT_RISK_PCT;

/** Clear the in-memory lead-card hydration cache (primarily for isolated tests). */
export function clearPortfolioAllocatorCache(): void {
  allocatorCardCache.clear();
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

function parseRiskPct(raw: string | null): AllocatorRiskPct | null {
  if (raw == null) return null;
  const parsed = Number(raw.trim());
  if (parsed === 0.5 || parsed === 1 || parsed === 2) {
    return parsed;
  }
  return null;
}

function sanitizeRiskPct(value: number): AllocatorRiskPct {
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_RISK_PCT;
  if (value === 0.5 || value === 1 || value === 2) return value;
  let closest: AllocatorRiskPct = DEFAULT_RISK_PCT;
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

function formatLotsLabel(lots: number): string {
  return `${lots.toLocaleString("en-US")} ${lots === 1 ? "lot" : "lots"}`;
}

function buildCacheKey(row: AllocatorWatchlistRow): string | null {
  if (row.leadCardId == null) return null;
  const ticker = normalizeTicker(row.ticker);
  const lead =
    row.cards.find((c) => c.id === row.leadCardId) ?? row.cards[0] ?? null;
  const stamp = lead?.created_at ?? "";
  return `${ticker}:${row.leadCardId}:${stamp}`;
}

/**
 * Extract honest, real technical levels from a watchlist row's cards (+ optional
 * hydrated lead card). Never invents synthetic price or stop levels.
 */
export function extractAllocatorRowLevels(
  row: AllocatorWatchlistRow,
  hydratedCard?: SignalCard | null,
): ExtractedRowLevels {
  const ticker = normalizeTicker(row.ticker);
  const orderedCards: SignalCard[] = [];
  if (hydratedCard) {
    orderedCards.push(hydratedCard);
  }
  const aligned = row.cards.filter(
    (card) => card.id !== hydratedCard?.id && card.signal === row.signal,
  );
  const others = row.cards.filter(
    (card) => card.id !== hydratedCard?.id && card.signal !== row.signal,
  );
  orderedCards.push(...aligned, ...others);

  let currency: "USD" | "HKD" = ticker.endsWith(".HK") ? "HKD" : "USD";
  let spot: number | null = null;
  let support: number | null = null;
  let resistance: number | null = null;
  let invalidation: number | null = null;
  let sma50: number | null = null;

  const extractedList = orderedCards.map((card) => ({
    card,
    levels: extractPriceLevels(card),
  }));

  for (const { levels } of extractedList) {
    if (levels.currency === "HKD") currency = "HKD";
    if (spot == null && isPositiveFinite(levels.spotPrice)) spot = levels.spotPrice;
    if (support == null && isPositiveFinite(levels.supportPrice)) {
      support = levels.supportPrice;
    }
    if (resistance == null && isPositiveFinite(levels.resistancePrice)) {
      resistance = levels.resistancePrice;
    }
    if (invalidation == null && isPositiveFinite(levels.invalidationPrice)) {
      invalidation = levels.invalidationPrice;
    }
    if (sma50 == null && isPositiveFinite(levels.sma50)) sma50 = levels.sma50;
  }

  if (spot == null && isPositiveFinite(row.quotePrice)) {
    spot = row.quotePrice;
  }

  // Secondary pass: if spot came from quote or another card, allow regex level
  // extraction against card key_risk / invalidation text with that real spot.
  if (
    spot != null &&
    (support == null || resistance == null || invalidation == null || sma50 == null)
  ) {
    for (const { card, levels } of extractedList) {
      if (levels.spotPrice != null) continue;
      const supplemented = extractPriceLevels({
        ...card,
        price_snapshot: [{ ticker: card.ticker || ticker, price: spot, currency }],
      });
      if (support == null && isPositiveFinite(supplemented.supportPrice)) {
        support = supplemented.supportPrice;
      }
      if (resistance == null && isPositiveFinite(supplemented.resistancePrice)) {
        resistance = supplemented.resistancePrice;
      }
      if (invalidation == null && isPositiveFinite(supplemented.invalidationPrice)) {
        invalidation = supplemented.invalidationPrice;
      }
      if (sma50 == null && isPositiveFinite(supplemented.sma50)) {
        sma50 = supplemented.sma50;
      }
    }
  }

  if (!isPositiveFinite(spot)) {
    return { spot: null, stop: null, stopBasis: null };
  }

  const roundedSpot = round2(spot);
  let stop: number | null = null;
  let stopBasis: string | null = null;

  if (row.signal === "BEARISH") {
    if (isPositiveFinite(resistance) && resistance > roundedSpot) {
      stop = round2(resistance);
      stopBasis = "Resistance";
    } else if (isPositiveFinite(invalidation) && invalidation > roundedSpot) {
      stop = round2(invalidation);
      stopBasis = "Invalidation";
    } else if (isPositiveFinite(sma50) && sma50 > roundedSpot) {
      stop = round2(sma50);
      stopBasis = "50d SMA";
    }
  } else {
    if (isPositiveFinite(support) && support < roundedSpot) {
      stop = round2(support);
      stopBasis = "Support";
    } else if (isPositiveFinite(invalidation) && invalidation < roundedSpot) {
      stop = round2(invalidation);
      stopBasis = "Invalidation";
    } else if (isPositiveFinite(sma50) && sma50 < roundedSpot) {
      stop = round2(sma50);
      stopBasis = "50d SMA";
    }
  }

  return { spot: roundedSpot, stop, stopBasis };
}

/**
 * Pure deterministic multi-stock portfolio position sizing with strict 5.0%
 * Sleep-Well Portfolio Heat Cap, HKEX board-lot flooring, and fair cash capping.
 */
export function computePortfolioAllocation(
  input: PortfolioAllocationInput,
): PortfolioAllocationSummary {
  const safeAccount = isPositiveFinite(input.accountSize) ? input.accountSize : 0;
  const safeRiskPct = sanitizeRiskPct(input.riskPerTradePct);
  const heatCapPct = isPositiveFinite(input.maxPortfolioHeatPct)
    ? input.maxPortfolioHeatPct
    : MAX_PORTFOLIO_HEAT_PCT;
  const currencyPrefix: "$" | "HK$" = input.market === "hk" ? "HK$" : "$";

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
    stopBasis: string | null;
    stopDistancePct: number | null;
    riskPerShare: number | null;
    boardLotSize: number | null;
    oneLotCost: number | null;
    oneLotRisk: number | null;
    eligible: boolean;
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
      stopBasis: eligible ? (candidate.stopBasis ?? null) : null,
      stopDistancePct,
      riskPerShare,
      boardLotSize,
      oneLotCost,
      oneLotRisk,
      eligible,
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

  // Pass 1: Risk-based sizing (snapping .HK tickers down to whole board lots).
  for (const item of eligibleItems) {
    const rps = item.riskPerShare as number;
    const spot = item.spot as number;
    const rawQty =
      positionRiskBudget > 0 ? Math.floor(positionRiskBudget / rps) : 0;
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

/** Build a broker-ready (Futu / IBKR) multi-stock order sheet for clipboard export. */
export function buildPortfolioOrderTicketText(
  allocation: PortfolioAllocationSummary,
  generatedAt: Date = new Date(),
): string {
  const marketLabel = allocation.market === "hk" ? "HKEX" : "US";
  const p = allocation.currencyPrefix;
  const dateStamp = Number.isNaN(generatedAt.getTime())
    ? new Date().toISOString().slice(0, 10)
    : generatedAt.toISOString().slice(0, 10);

  const riskNote = allocation.wasHeatScaled
    ? `Auto-scaled ${allocation.requestedRiskPerTradePct.toFixed(1)}% -> ${allocation.effectiveRiskPerTradePct.toFixed(2)}%/trade (${allocation.heatCapPct.toFixed(1)}% cap)`
    : `${allocation.requestedRiskPerTradePct.toFixed(1)}%/trade`;

  const lines: string[] = [
    `MARKETPULSE PORTFOLIO ORDER TICKET — ${marketLabel} (${dateStamp})`,
    `Account: ${fmtCash(allocation.accountSize, p)} | Risk: ${riskNote} | Combined Heat: ${allocation.combinedHeatPct.toFixed(2)}% / ${allocation.heatCapPct.toFixed(1)}% Cap | Deployed: ${fmtCash(allocation.totalDeployed, p)} (${allocation.deployedPct.toFixed(1)}%)`,
    "",
    "| Ticker | Side | Spot | Hard Stop | Size | Notional | Max Risk |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];

  const sizedRows = allocation.rows.filter((r) => r.status === "sized");
  for (const row of sizedRows) {
    const sizeText =
      row.boardLotSize != null && row.lots != null
        ? `${row.shares.toLocaleString("en-US")} sh (${formatLotsLabel(row.lots)})`
        : `${row.shares.toLocaleString("en-US")} sh`;
    const stopText =
      row.stop != null
        ? `${fmtPrice(row.stop, p)}${row.stopBasis ? ` (${row.stopBasis})` : ""}`
        : "—";
    lines.push(
      `| ${row.ticker} | ${row.side} | ${row.spot != null ? fmtPrice(row.spot, p) : "—"} | ${stopText} | ${sizeText} | ${fmtCash(row.notional, p)} (${row.weightPct.toFixed(1)}%) | -${fmtCash(row.maxRisk, p)} (${row.riskPctOfAccount.toFixed(2)}%) |`,
    );
  }

  const belowOneLotRows = allocation.rows.filter((r) => r.status === "below_one_lot");
  if (belowOneLotRows.length > 0) {
    lines.push("");
    lines.push(
      `Skipped (below 1 HKEX board lot): ${belowOneLotRows
        .map(
          (r) =>
            `${r.ticker} (min ${r.oneLotCost != null ? fmtCash(r.oneLotCost, p) : "1 lot"}/lot)`,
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

  lines.push("");
  lines.push(
    "Disclaimer: Math-only position sizing helper based on latest MarketPulse technical stops — not financial advice. Verify live quotes, board lots, and broker order rules before placing trades.",
  );

  return lines.join("\n");
}

function signalPillVariant(signal: AllocatorSignal): PillVariant {
  if (signal === "BULLISH") return "green";
  if (signal === "BEARISH") return "red";
  return "gray";
}

function stopDistanceLabel(row: AllocatedPositionRow): string {
  if (row.stopDistancePct == null) return "";
  const sign = row.side === "SHORT" ? "+" : "-";
  return `${sign}${row.stopDistancePct.toFixed(1)}%`;
}

export function PortfolioRiskAllocator({
  rows,
  market,
  onClose,
}: PortfolioRiskAllocatorProps) {
  const isHk = market === "hk";
  const presets = isHk ? HK_ACCOUNT_PRESETS : US_ACCOUNT_PRESETS;
  const currencyPrefix: "$" | "HK$" = isHk ? "HK$" : "$";

  const riskPerTradePct = useSyncExternalStore(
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
  const activeAccountSize = isHk
    ? tradeSizerPrefs.accountHkd
    : tradeSizerPrefs.accountUsd;

  const [includeNeutral, setIncludeNeutral] = useState(false);
  const [customDraft, setCustomDraft] = useState<{
    market: "us" | "hk";
    value: string;
  } | null>(null);
  const [hydratedByKey, setHydratedByKey] = useState<
    Record<string, SignalCard | null>
  >({});
  const [copiedTicket, setCopiedTicket] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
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

  // Identify top-8 rows that still need lazy lead-card hydration for spot/stop levels.
  const pendingHydrationTargets = useMemo(() => {
    if (typeof api.fetchSignalCard !== "function") return [];
    const targets: Array<{ cacheKey: string; leadCardId: number }> = [];
    for (const row of activeCandidates) {
      const cacheKey = buildCacheKey(row);
      if (!cacheKey || row.leadCardId == null) continue;
      if (allocatorCardCache.has(cacheKey)) continue;
      if (Object.prototype.hasOwnProperty.call(hydratedByKey, cacheKey)) continue;

      const baseLevels = extractAllocatorRowLevels(row, null);
      if (baseLevels.spot != null && baseLevels.stop != null) continue;

      targets.push({ cacheKey, leadCardId: row.leadCardId });
    }
    return targets;
  }, [activeCandidates, hydratedByKey]);

  // Lazily fetch missing lead cards ONLY when mounted/expanded (capped to top 8).
  useEffect(() => {
    if (pendingHydrationTargets.length === 0) return;
    if (typeof api.fetchSignalCard !== "function") return;
    let cancelled = false;

    void Promise.allSettled(
      pendingHydrationTargets.map(async (target) => {
        try {
          const card = await api.fetchSignalCard(target.leadCardId);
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

  const allocation = useMemo(() => {
    const candidateInputs: AllocationCandidateInput[] = activeCandidates.map(
      (row) => {
        const cacheKey = buildCacheKey(row);
        const hydratedCard = cacheKey
          ? (allocatorCardCache.get(cacheKey) ?? hydratedByKey[cacheKey] ?? null)
          : null;
        const levels = extractAllocatorRowLevels(row, hydratedCard);
        return {
          ticker: row.ticker,
          name: row.name,
          signal: row.signal,
          conviction: row.conviction,
          confidencePct: row.confidencePct,
          spot: levels.spot,
          stop: levels.stop,
          stopBasis: levels.stopBasis,
        };
      },
    );

    return computePortfolioAllocation({
      candidates: candidateInputs,
      accountSize: activeAccountSize,
      riskPerTradePct,
      market,
      maxPortfolioHeatPct: MAX_PORTFOLIO_HEAT_PCT,
    });
  }, [activeCandidates, hydratedByKey, activeAccountSize, riskPerTradePct, market]);

  const inputDisplayValue =
    customDraft && customDraft.market === market
      ? customDraft.value
      : String(activeAccountSize);

  function handlePresetSelect(amount: number) {
    setCustomDraft(null);
    writeAccountSizeNonDestructively(market, amount);
  }

  function handleCustomAccountChange(raw: string) {
    setCustomDraft({ market, value: raw });
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) {
      writeAccountSizeNonDestructively(market, 0);
      return;
    }
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) {
      writeAccountSizeNonDestructively(market, parsed);
    }
  }

  function handleCustomAccountBlur() {
    setCustomDraft(null);
  }

  async function handleCopyOrderTicket() {
    if (allocation.sizedCount === 0) return;
    const text = buildPortfolioOrderTicketText(allocation);
    const ok = await copyTextToClipboard(text);
    if (!ok) return;
    setCopiedTicket(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedTicket(false);
    }, 2000);
  }

  const heatUtilizationPct = Math.min(
    100,
    Math.round((allocation.combinedHeatPct / allocation.heatCapPct) * 100),
  );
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
      className="al-glass min-w-0 max-w-full space-y-4 overflow-hidden p-4 sm:p-5"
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

        <div className="flex shrink-0 flex-wrap items-center gap-2">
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
      <div className="grid min-w-0 gap-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3 lg:grid-cols-[1.45fr_0.9fr_0.85fr]">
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
              <span
                className="pointer-events-none absolute left-2 font-mono text-[11px] font-semibold"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {currencyPrefix}
              </span>
              <input
                type="text"
                inputMode="numeric"
                aria-label="Custom account size"
                data-testid="allocator-account-input"
                value={inputDisplayValue}
                onChange={(event) => handleCustomAccountChange(event.target.value)}
                onBlur={handleCustomAccountBlur}
                className={cn(
                  "h-7 w-24 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] pr-2.5 font-mono text-xs tabular-nums text-[var(--al-on-surface)]",
                  isHk ? "pl-8" : "pl-5",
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
            {OVERNIGHT_HEAT_RISK_PRESETS.map((preset) => {
              const active = riskPerTradePct === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  data-testid={`allocator-risk-pct-${preset}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => writeHeatRisk(preset)}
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
              onClick={() => setIncludeNeutral(false)}
              className="al-chip-btn shrink-0 px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              Directional only ({directionalRows.length})
            </button>
            <button
              type="button"
              data-testid="allocator-scope-all"
              aria-pressed={includeNeutral}
              data-active={includeNeutral ? "true" : "false"}
              onClick={() => setIncludeNeutral(true)}
              className="al-chip-btn shrink-0 px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              Include neutral ({directionalRows.length + neutralRows.length})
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
          <div className="mt-1 truncate font-mono text-base font-bold tabular-nums text-[var(--al-on-surface)]">
            {fmtCash(allocation.accountSize, currencyPrefix)}
          </div>
          <div
            className="mt-0.5 truncate text-[11px] tabular-nums"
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
          <div className="mt-1 truncate font-mono text-base font-bold tabular-nums text-[var(--al-on-surface)]">
            {fmtCash(allocation.totalDeployed, currencyPrefix)}
          </div>
          <div
            className="mt-0.5 truncate font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {allocation.deployedPct.toFixed(1)}% cash ·{" "}
            {fmtCash(allocation.remainingCash, currencyPrefix)} free
          </div>
        </div>

        <div
          data-testid="allocator-kpi-heat"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
        >
          <div className="al-eyebrow">Combined Heat</div>
          <div className="mt-1 truncate font-mono text-base font-bold tabular-nums text-[var(--al-on-surface)]">
            {allocation.combinedHeatPct.toFixed(2)}%{" "}
            <span
              className="text-xs font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              / {allocation.heatCapPct.toFixed(1)}% cap
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--al-bar-track)]">
              <span
                className="block h-full rounded-full transition-all duration-200"
                style={{
                  width: `${heatUtilizationPct}%`,
                  backgroundColor: allocation.wasHeatScaled
                    ? "var(--al-gold)"
                    : "var(--al-bullish)",
                }}
              />
            </div>
            <span
              className="shrink-0 font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-red-fg)" }}
            >
              -{fmtCash(allocation.combinedRiskDollars, currencyPrefix)}
            </span>
          </div>
        </div>

        <div
          data-testid="allocator-kpi-sized"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
        >
          <div className="al-eyebrow">Sized Setups</div>
          <div className="mt-1 truncate font-mono text-base font-bold tabular-nums text-[var(--al-on-surface)]">
            {allocation.sizedCount}{" "}
            <span
              className="text-xs font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              / {allocation.rows.length} listed
            </span>
          </div>
          <div
            className="mt-0.5 truncate text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {allocation.belowOneLotCount > 0
              ? `${allocation.belowOneLotCount} below 1 lot`
              : allocation.missingLevelsCount > 0
                ? `${allocation.missingLevelsCount} awaiting stop`
                : `${allocation.effectiveRiskPerTradePct.toFixed(2)}%/trade`}
          </div>
        </div>
      </div>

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
      {allocation.rows.length === 0 ? (
        <div
          data-testid="allocator-empty-state"
          className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-8 text-center"
        >
          <p className="text-sm font-semibold text-[var(--al-on-surface)]">
            {!includeNeutral && neutralRows.length > 0
              ? "No bullish or bearish setups in this view right now."
              : "No covered setups available to size yet."}
          </p>
          {!includeNeutral && neutralRows.length > 0 ? (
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
                    Max Risk
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--al-outline)]/75">
                {allocation.rows.map((row) => (
                  <tr
                    key={row.ticker}
                    data-testid={`allocator-row-${row.ticker}`}
                    data-row-status={row.status}
                    className="transition-colors hover:bg-[var(--al-hover)]/45"
                  >
                    <td className="px-3 py-2.5 align-middle">
                      <Link
                        href={`/tickers?ticker=${encodeURIComponent(row.ticker)}#trade-discipline-planner`}
                        className="group block min-w-0 focus-visible:outline-none focus-visible:underline"
                      >
                        <span className="font-mono text-xs font-bold text-[var(--al-on-surface)] group-hover:text-[var(--al-gold)]">
                          {row.ticker}
                        </span>
                        <span
                          className="block max-w-[10.5rem] truncate text-[11px]"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {row.name}
                        </span>
                      </Link>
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
                          Run desk for stop
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right align-middle">
                      {row.status === "sized" ? (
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
                                ? fmtCash(row.oneLotCost, currencyPrefix)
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
                              {fmtCash(row.oneLotRisk, currencyPrefix)}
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
                      {row.status === "sized" ? (
                        <div>
                          <div className="font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                            {fmtCash(row.notional, currencyPrefix)}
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
                      {row.status === "sized" ? (
                        <div>
                          <div
                            className="font-mono font-semibold tabular-nums"
                            style={{ color: "var(--al-red-fg)" }}
                          >
                            -{fmtCash(row.maxRisk, currencyPrefix)}
                          </div>
                          <div
                            className="font-mono text-[10px] tabular-nums"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {row.riskPctOfAccount.toFixed(2)}%
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: "var(--al-on-surface-muted)" }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Compact Stacked Cards (<md, 0px horizontal overflow at 390×844) */}
          <div
            data-testid="allocator-mobile-cards"
            className="space-y-2.5 md:hidden"
          >
            {allocation.rows.map((row) => (
              <div
                key={row.ticker}
                data-testid={`allocator-mobile-row-${row.ticker}`}
                className="min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3"
              >
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <Link
                    href={`/tickers?ticker=${encodeURIComponent(row.ticker)}#trade-discipline-planner`}
                    className="min-w-0 flex-1"
                  >
                    <span className="font-mono text-sm font-bold text-[var(--al-on-surface)]">
                      {row.ticker}
                    </span>
                    <span
                      className="block truncate text-[11px]"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {row.name}
                    </span>
                  </Link>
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
                    <div className="mt-0.5 truncate font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                      {row.spot != null ? fmtPrice(row.spot, currencyPrefix) : "—"}
                    </div>
                    <div
                      className="truncate font-mono text-[10px] tabular-nums"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {row.stop != null
                        ? `Stop ${fmtPrice(row.stop, currencyPrefix)} (${stopDistanceLabel(row)})`
                        : "Run desk for stop"}
                    </div>
                  </div>

                  <div className="min-w-0 text-right">
                    <div className="al-eyebrow">Size / Risk</div>
                    {row.status === "sized" ? (
                      <>
                        <div className="mt-0.5 truncate font-mono font-bold tabular-nums text-[var(--al-on-surface)]">
                          {row.shares.toLocaleString("en-US")} sh
                          {row.boardLotSize != null && row.lots != null
                            ? ` (${formatLotsLabel(row.lots)})`
                            : ""}
                        </div>
                        <div className="truncate font-mono text-[10px] tabular-nums">
                          <span style={{ color: "var(--al-on-surface-muted)" }}>
                            {fmtCash(row.notional, currencyPrefix)} ·{" "}
                          </span>
                          <span style={{ color: "var(--al-red-fg)" }}>
                            -{fmtCash(row.maxRisk, currencyPrefix)} (
                            {row.riskPctOfAccount.toFixed(2)}%)
                          </span>
                        </div>
                      </>
                    ) : row.status === "below_one_lot" ? (
                      <div
                        className="mt-0.5 break-words font-mono text-[10px] font-semibold tabular-nums"
                        style={{ color: "var(--al-amber-fg)" }}
                      >
                        Below 1 lot (min{" "}
                        {row.oneLotCost != null
                          ? fmtCash(row.oneLotCost, currencyPrefix)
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
            ))}
          </div>
        </>
      )}

      {/* Footer Actions */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 border-t border-[var(--al-outline)]/75 pt-3">
        <span
          className="min-w-0 text-[11px] leading-snug"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          Sized strictly from real desk technical stops · never invents levels · math-only helper, not financial advice.
        </span>

        <button
          type="button"
          data-testid="allocator-copy-ticket-btn"
          onClick={() => void handleCopyOrderTicket()}
          disabled={allocation.sizedCount === 0}
          className={cn(
            "al-chip-btn shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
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
      </div>
    </section>
  );
}
