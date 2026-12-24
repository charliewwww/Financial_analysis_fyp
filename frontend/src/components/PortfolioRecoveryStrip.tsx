"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  Calculator,
  Check,
  Copy,
  Eye,
  EyeOff,
  NotebookPen,
  TrendingUp,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import { playDeskSound } from "@/lib/desk-audio";
import { roundToHkexTick } from "@/lib/hkex-ticks";
import {
  upsertSingleLevelAlert,
  useLevelAlerts,
} from "@/lib/level-alerts-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  DEFAULT_USD_HKD_FX,
  normalizePortfolioTicker,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  sanitizeTickerNoteText,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export const UNDERWATER_MIN_DRAWDOWN_PCT = -0.1;
export const DEFAULT_HALVE_BREAKEVEN_FRACTION = 0.5;
export const TRIM_ONE_THIRD_PAIN_FRACTION = 0.67;
export const RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS = 2000;

const FLOAT_EPSILON = 1e-9;
const SNAP_EPSILON = 1e-7;
const COPY_FEEDBACK_MS = 2000;
const SAVE_NOTE_FEEDBACK_MS = 2000;
const MONEY_MASK = "••••";
const BRIEF_HIDDEN_MONEY = "[Hidden]";

export type RecoverySortMode = "drawdown" | "gap" | "alpha";
export type RecoveryMarketFilter = "all" | "hkex" | "us";

export interface UnderwaterRecoveryRowInput {
  ticker: string;
  shares: number;
  avgCost: number;
  spotPrice: number;
  currency: PortfolioCurrency;
  currencyPrefix?: "$" | "HK$";
  /** Optional hard-stop price (automatically read when passed `evaluation.rows`). */
  stopPrice?: number | null;
  /** Optional explicit flag indicating whether a hard stop is armed for this position. */
  hasHardStop?: boolean;
  /** Optional explicit HKEX board-lot size override (otherwise inferred for `.HK` tickers). */
  boardLotSize?: number | null;
}

export interface UnderwaterRecoveryRow {
  ticker: string;
  currency: PortfolioCurrency;
  currencyPrefix: "$" | "HK$";
  shares: number;
  avgCost: number;
  spotPrice: number;
  /** Negative percentage drawdown from average cost (e.g. -12.0). */
  drawdownPct: number;
  /** Positive asymmetric rally needed from spot to regain average cost (e.g. 13.6). */
  requiredRallyPct: number;
  /** Dollar / HK$ amount needed to break even in the holding's native currency. */
  gapToBreakevenLocal: number;
  /** Hard-stop price when configured or armed. */
  stopPrice: number | null;
  /** True when the holding has a configured or armed hard stop. */
  hasHardStop: boolean;
  /** HKEX board-lot size (e.g. 100 for 0700.HK) or null for US whole-share equities. */
  boardLotSize: number | null;
}

export interface HalveBreakevenPlanInput {
  shares: number;
  avgCost: number;
  spotPrice: number;
  /** HKEX board-lot size (e.g. 100, 200, 400, 500) or null/1 for US whole shares. */
  boardLotSize?: number | null;
  /**
   * Fraction of current required rebound to target (default `0.5` = halve required rebound;
   * e.g. `0.67` = trim ~1/3 of required rebound pain). Must be strictly within `(0, 1)`.
   */
  targetGainFraction?: number;
}

export interface HalveBreakevenPlan {
  /** Current positive rally % needed from spot to regain avgCost. */
  currentGainNeededPct: number;
  /** Target fraction of the current required rebound (e.g. 0.5 or 0.67). */
  targetGainFraction: number;
  /** Mathematical target average cost before lot/share snapping. */
  targetAvgCost: number;
  /** Exact unrounded additional shares needed to hit `targetAvgCost`. */
  rawAddShares: number;
  /** Board-lot size applied for snapping (`null` for US whole-share equities). */
  boardLotSize: number | null;
  /** Number of HKEX board lots to add (`null` for US equities). */
  addBoardLots: number | null;
  /** Snapped additional shares to buy (min 1 lot for HKEX, min 1 whole share for US). */
  addShares: number;
  /** Additional capital required at spot (`addShares * spotPrice`). */
  extraCapitalRequired: number;
  /** Current position market value at spot (`shares * spotPrice`). */
  currentMarketValue: number;
  /** Current cost basis (`shares * avgCost`). */
  currentCostBasis: number;
  /** Ratio of extra capital required to current market value at spot. */
  exposureMultiplierAdded: number;
  /** True when adding this tranche at least doubles current exposure at spot. */
  doublesExposure: boolean;
  /** Total shares held after averaging down (`shares + addShares`). */
  totalSharesAfter: number;
  /** New blended average cost after buying `addShares` at `spotPrice`. */
  newBlendedAvgCost: number;
  /** New positive rally % needed from spot to break even at `newBlendedAvgCost`. */
  newGainNeededPct: number;
}

export interface RecoveryBreakevenAlertPayload {
  id: string;
  ticker: string;
  currencyPrefix: "HK$" | "$";
  kind: "target";
  direction: "above";
  price: number;
  armedSpot: number;
  label: string;
}

export interface PortfolioRecoveryStripProps {
  rows: readonly UnderwaterRecoveryRowInput[];
  onJumpToRebalance?: (ticker: string) => void;
  /** Optional display currency hint for the copied Markdown recovery brief. */
  displayCurrency?: PortfolioCurrency;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const rounded =
    (sign * Math.round((Math.abs(value) + Number.EPSILON) * 10)) / 10;
  return rounded === 0 ? 0 : rounded;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const rounded =
    (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
  return rounded === 0 ? 0 : rounded;
}

function fmtPrice(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtGapMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const absVal = round2(Math.abs(value));
  const isWhole = Math.abs(absVal - Math.round(absVal)) < 0.005;
  return `${prefix}${absVal.toLocaleString("en-US", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatBoardLotsLabel(boardLots: number): string {
  return `${boardLots.toLocaleString("en-US")} ${boardLots === 1 ? "lot" : "lots"}`;
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function resolveBoardLotSize(
  ticker: string,
  currency: PortfolioCurrency,
  explicitBoardLotSize?: number | null,
): number | null {
  if (
    typeof explicitBoardLotSize === "number" &&
    Number.isFinite(explicitBoardLotSize) &&
    explicitBoardLotSize > 0
  ) {
    const rounded = Math.round(explicitBoardLotSize);
    return rounded > 1 ? rounded : null;
  }
  if (currency === "HKD" || ticker.endsWith(".HK")) {
    return getHkexBoardLotSize(ticker) ?? 100;
  }
  return null;
}

/**
 * Pure "Halve-Your-Breakeven" (or arbitrary target rebound reduction) average-down
 * math helper for underwater US & HKEX positions.
 *
 * - Returns `null` cleanly if not underwater (`spotPrice >= avgCost`) or invalid inputs.
 * - Supports arbitrary `targetGainFraction` (default `0.5` = halve required rebound;
 *   e.g. `0.67` = trim ~1/3 of rebound pain).
 * - Snaps cleanly to HKEX board lots (minimum 1 lot) or whole shares for US equities.
 */
export function computeHalveBreakevenPlan({
  shares,
  avgCost,
  spotPrice,
  boardLotSize = null,
  targetGainFraction = DEFAULT_HALVE_BREAKEVEN_FRACTION,
}: HalveBreakevenPlanInput): HalveBreakevenPlan | null {
  if (
    typeof shares !== "number" ||
    typeof avgCost !== "number" ||
    typeof spotPrice !== "number" ||
    typeof targetGainFraction !== "number" ||
    !Number.isFinite(shares) ||
    !Number.isFinite(avgCost) ||
    !Number.isFinite(spotPrice) ||
    !Number.isFinite(targetGainFraction) ||
    shares <= 0 ||
    avgCost <= 0 ||
    spotPrice <= 0 ||
    spotPrice >= avgCost - FLOAT_EPSILON ||
    targetGainFraction <= FLOAT_EPSILON ||
    targetGainFraction >= 1 - FLOAT_EPSILON
  ) {
    return null;
  }

  let normalizedLotSize: number | null = null;
  if (boardLotSize != null) {
    if (
      typeof boardLotSize !== "number" ||
      !Number.isFinite(boardLotSize) ||
      boardLotSize <= 0
    ) {
      return null;
    }
    const roundedLot = Math.round(boardLotSize);
    normalizedLotSize = roundedLot > 1 ? roundedLot : null;
  }

  const rawCurrentGainNeededPct = ((avgCost - spotPrice) / spotPrice) * 100;
  // Algebraically identical to spotPrice * (1 + (rawCurrentGainNeededPct * targetGainFraction) / 100)
  // while avoiding intermediate percentage scaling drift:
  const rawTargetAvgCost =
    spotPrice + (avgCost - spotPrice) * targetGainFraction;
  const targetSpread = rawTargetAvgCost - spotPrice;
  if (targetSpread <= FLOAT_EPSILON) {
    return null;
  }

  const rawAddShares = (shares * (avgCost - rawTargetAvgCost)) / targetSpread;
  if (!Number.isFinite(rawAddShares) || rawAddShares <= 0) {
    return null;
  }

  let addShares: number;
  let addBoardLots: number | null = null;
  if (normalizedLotSize != null) {
    addBoardLots = Math.max(
      1,
      Math.ceil(rawAddShares / normalizedLotSize - SNAP_EPSILON),
    );
    addShares = addBoardLots * normalizedLotSize;
  } else {
    addShares = Math.max(1, Math.ceil(rawAddShares - SNAP_EPSILON));
  }

  const rawExtraCapital = addShares * spotPrice;
  const rawCurrentMarketValue = shares * spotPrice;
  const rawCurrentCostBasis = shares * avgCost;
  const rawTotalSharesAfter = shares + addShares;
  const rawNewBlendedAvgCost =
    (rawCurrentCostBasis + rawExtraCapital) / rawTotalSharesAfter;
  const rawNewGainNeededPct =
    ((rawNewBlendedAvgCost - spotPrice) / spotPrice) * 100;
  const exposureMultiplierAdded =
    rawCurrentMarketValue > FLOAT_EPSILON
      ? rawExtraCapital / rawCurrentMarketValue
      : 0;

  return {
    currentGainNeededPct: round1(rawCurrentGainNeededPct),
    targetGainFraction,
    targetAvgCost: round2(rawTargetAvgCost),
    rawAddShares: round2(rawAddShares),
    boardLotSize: normalizedLotSize,
    addBoardLots,
    addShares,
    extraCapitalRequired: round2(rawExtraCapital),
    currentMarketValue: round2(rawCurrentMarketValue),
    currentCostBasis: round2(rawCurrentCostBasis),
    exposureMultiplierAdded: round2(exposureMultiplierAdded),
    doublesExposure: exposureMultiplierAdded >= 1 - 1e-6,
    totalSharesAfter: round2(rawTotalSharesAfter),
    newBlendedAvgCost: round2(rawNewBlendedAvgCost),
    newGainNeededPct: round1(rawNewGainNeededPct),
  };
}

/**
 * Pure loss-asymmetry calculator for underwater portfolio positions.
 *
 * - Strictly keeps holdings where `spotPrice > 0 && avgCost > 0 && spotPrice < avgCost`
 *   and drawdown is at least `-0.1%` (suppressing rounding noise).
 * - Computes `drawdownPct`, asymmetric `requiredRallyPct`, and `gapToBreakevenLocal`.
 * - Preserves hard-stop status and resolves HKEX board-lot sizing automatically.
 * - Sorts deepest drawdown first (ascending `drawdownPct`).
 */
export function computeUnderwaterRecoveryRows(
  rows: readonly UnderwaterRecoveryRowInput[],
): UnderwaterRecoveryRow[] {
  const candidates: Array<{
    row: UnderwaterRecoveryRow;
    rawDrawdownPct: number;
  }> = [];

  for (const input of rows) {
    if (!input || typeof input.ticker !== "string") continue;
    const ticker = normalizePortfolioTicker(input.ticker);
    if (!ticker) continue;

    const spotPrice = input.spotPrice;
    const avgCost = input.avgCost;
    if (
      typeof spotPrice !== "number" ||
      typeof avgCost !== "number" ||
      !Number.isFinite(spotPrice) ||
      !Number.isFinite(avgCost) ||
      spotPrice <= 0 ||
      avgCost <= 0 ||
      spotPrice >= avgCost
    ) {
      continue;
    }

    const rawDrawdownPct = ((spotPrice - avgCost) / avgCost) * 100;
    if (rawDrawdownPct > UNDERWATER_MIN_DRAWDOWN_PCT + FLOAT_EPSILON) {
      continue;
    }

    const rawRequiredRallyPct = ((avgCost - spotPrice) / spotPrice) * 100;
    const shares =
      typeof input.shares === "number" &&
      Number.isFinite(input.shares) &&
      input.shares > 0
        ? input.shares
        : 0;
    const gapToBreakevenLocal = round2((avgCost - spotPrice) * shares);

    const currency: PortfolioCurrency =
      input.currency === "HKD" || ticker.endsWith(".HK") ? "HKD" : "USD";
    const currencyPrefix: "$" | "HK$" =
      input.currencyPrefix === "HK$" || currency === "HKD" ? "HK$" : "$";

    const stopPrice =
      typeof input.stopPrice === "number" &&
      Number.isFinite(input.stopPrice) &&
      input.stopPrice > 0
        ? round2(input.stopPrice)
        : null;
    const hasHardStop =
      typeof input.hasHardStop === "boolean"
        ? input.hasHardStop
        : stopPrice !== null;
    const boardLotSize = resolveBoardLotSize(
      ticker,
      currency,
      input.boardLotSize,
    );

    candidates.push({
      rawDrawdownPct,
      row: {
        ticker,
        currency,
        currencyPrefix,
        shares,
        avgCost: round2(avgCost),
        spotPrice: round2(spotPrice),
        drawdownPct: round1(rawDrawdownPct),
        requiredRallyPct: round1(rawRequiredRallyPct),
        gapToBreakevenLocal,
        stopPrice,
        hasHardStop,
        boardLotSize,
      },
    });
  }

  candidates.sort((a, b) => {
    if (Math.abs(a.rawDrawdownPct - b.rawDrawdownPct) > FLOAT_EPSILON) {
      return a.rawDrawdownPct - b.rawDrawdownPct;
    }
    if (b.row.gapToBreakevenLocal !== a.row.gapToBreakevenLocal) {
      return b.row.gapToBreakevenLocal - a.row.gapToBreakevenLocal;
    }
    return a.row.ticker.localeCompare(b.row.ticker);
  });

  return candidates.map((item) => item.row);
}

function normalizedGapUsd(row: UnderwaterRecoveryRow): number {
  const local =
    typeof row.gapToBreakevenLocal === "number" &&
    Number.isFinite(row.gapToBreakevenLocal)
      ? Math.abs(row.gapToBreakevenLocal)
      : 0;
  const isHkd =
    row.currency === "HKD" ||
    row.currencyPrefix === "HK$" ||
    row.ticker.toUpperCase().endsWith(".HK");
  return isHkd ? local / DEFAULT_USD_HKD_FX : local;
}

/**
 * Pure non-mutating 3-lens sorter for underwater recovery rows:
 * - `"drawdown"` (default): deepest drawdown / largest required rebound first, then local gap, then A–Z.
 * - `"gap"`: largest USD-normalized break-even dollar gap first (comparing HKEX HK$ and US $ apples-to-apples),
 *   falling back to required rally %, drawdown %, then A–Z.
 * - `"alpha"`: alphabetical ticker order (`localeCompare`).
 */
export function sortUnderwaterRecoveryRows<T extends UnderwaterRecoveryRow>(
  rows: readonly T[],
  sortBy: RecoverySortMode = "drawdown",
): T[] {
  const copy = [...rows];
  if (copy.length <= 1) return copy;

  copy.sort((a, b) => {
    if (sortBy === "alpha") {
      return a.ticker.localeCompare(b.ticker);
    }

    if (sortBy === "gap") {
      const gapDiff = normalizedGapUsd(b) - normalizedGapUsd(a);
      if (Math.abs(gapDiff) > FLOAT_EPSILON) {
        return gapDiff;
      }
      const rallyDiff = b.requiredRallyPct - a.requiredRallyPct;
      if (Math.abs(rallyDiff) > FLOAT_EPSILON) {
        return rallyDiff;
      }
      const drawdownDiff = a.drawdownPct - b.drawdownPct;
      if (Math.abs(drawdownDiff) > FLOAT_EPSILON) {
        return drawdownDiff;
      }
      return a.ticker.localeCompare(b.ticker);
    }

    // Default: "drawdown" (preserves computeUnderwaterRecoveryRows deepest-first order)
    const drawdownDiff = a.drawdownPct - b.drawdownPct;
    if (Math.abs(drawdownDiff) > FLOAT_EPSILON) {
      return drawdownDiff;
    }
    const rallyDiff = b.requiredRallyPct - a.requiredRallyPct;
    if (Math.abs(rallyDiff) > FLOAT_EPSILON) {
      return rallyDiff;
    }
    if (b.gapToBreakevenLocal !== a.gapToBreakevenLocal) {
      return b.gapToBreakevenLocal - a.gapToBreakevenLocal;
    }
    return a.ticker.localeCompare(b.ticker);
  });

  return copy;
}

function isHkexRecoveryRow(
  row: Pick<UnderwaterRecoveryRow, "currency" | "ticker">,
): boolean {
  return (
    row.currency === "HKD" ||
    row.ticker.trim().toUpperCase().endsWith(".HK")
  );
}

/**
 * Pure non-mutating dual-market filter for underwater recovery rows:
 * - `"all"`: shallow copy `[...rows]`
 * - `"hkex"`: rows where `currency === "HKD"` or ticker ends with `.HK` (case-insensitive)
 * - `"us"`: rows that are not HKEX
 */
export function filterUnderwaterRowsByMarket<T extends UnderwaterRecoveryRow>(
  rows: readonly T[],
  filter: RecoveryMarketFilter,
): T[] {
  if (filter === "all") return [...rows];
  if (filter === "hkex") {
    return rows.filter((row) => isHkexRecoveryRow(row));
  }
  return rows.filter((row) => !isHkexRecoveryRow(row));
}

function isComputedRecoveryRow(
  item: UnderwaterRecoveryRow | UnderwaterRecoveryRowInput,
): item is UnderwaterRecoveryRow {
  return (
    typeof item === "object" &&
    item !== null &&
    "drawdownPct" in item &&
    typeof item.drawdownPct === "number" &&
    Number.isFinite(item.drawdownPct) &&
    "requiredRallyPct" in item &&
    typeof item.requiredRallyPct === "number" &&
    Number.isFinite(item.requiredRallyPct) &&
    "gapToBreakevenLocal" in item &&
    typeof item.gapToBreakevenLocal === "number" &&
    Number.isFinite(item.gapToBreakevenLocal)
  );
}

/**
 * Builds a deterministic, zero-dollar privacy-safe `level-alerts-store` payload
 * to arm a 1-click breakeven exit target alert (`kind: "target"`, `direction: "above"`)
 * for an underwater holding.
 *
 * - HKEX holdings (`currency === "HKD"` or `.HK` suffix) snap `avgCost` UP onto the
 *   official HKEX Rule 501 spread tick (`roundToHkexTick(avgCost, "up")`) so the exit
 *   target guarantees net breakeven at or above cost without invalid tick rejections.
 * - US holdings round `avgCost` cleanly to 2 decimal places (`Math.round(avgCost * 100) / 100`).
 * - Returns `null` for null/undefined rows, blank tickers, non-positive/non-finite
 *   prices, or positions already at/above breakeven (`avgCost <= spotPrice`).
 */
export function buildRecoveryBreakevenAlertPayload(
  row: UnderwaterRecoveryRow | null | undefined,
): RecoveryBreakevenAlertPayload | null {
  if (!row || typeof row !== "object") return null;
  if (typeof row.ticker !== "string" || !row.ticker.trim()) return null;

  const ticker = normalizePortfolioTicker(row.ticker);
  if (!ticker) return null;

  if (
    typeof row.avgCost !== "number" ||
    !Number.isFinite(row.avgCost) ||
    row.avgCost <= 0
  ) {
    return null;
  }

  if (
    typeof row.spotPrice !== "number" ||
    !Number.isFinite(row.spotPrice) ||
    row.spotPrice <= 0
  ) {
    return null;
  }

  if (row.avgCost <= row.spotPrice) {
    return null;
  }

  const isHkex = row.currency === "HKD" || ticker.endsWith(".HK");
  const currencyPrefix: "HK$" | "$" = isHkex ? "HK$" : "$";
  const snappedHkex = isHkex ? roundToHkexTick(row.avgCost, "up") : 0;
  const price = isHkex
    ? Number.isFinite(snappedHkex) && snappedHkex > 0
      ? snappedHkex
      : Math.round(row.avgCost * 100) / 100
    : Math.round(row.avgCost * 100) / 100;

  if (!Number.isFinite(price) || price <= 0) {
    return null;
  }

  const roundedSpot = Math.round(row.spotPrice * 100) / 100;
  const armedSpot = roundedSpot > 0 ? roundedSpot : row.spotPrice;

  const fallbackRallyPct = Math.max(
    0,
    ((row.avgCost - row.spotPrice) / row.spotPrice) * 100,
  );
  const requiredRallyPct =
    typeof row.requiredRallyPct === "number" &&
    Number.isFinite(row.requiredRallyPct) &&
    row.requiredRallyPct > 0
      ? row.requiredRallyPct
      : round1(fallbackRallyPct);

  return {
    id: `${ticker}:recovery-breakeven`,
    ticker,
    currencyPrefix,
    kind: "target",
    direction: "above",
    price,
    armedSpot,
    label: `Breakeven exit target (+${requiredRallyPct.toFixed(1)}% rally)`,
  };
}

/**
 * Pure deterministic collector of unarmed breakeven alert payloads for a batch
 * arm action: iterates `rows` in order, skips rows whose ticker is truthy in
 * `armedMap`, calls `buildRecoveryBreakevenAlertPayload(row)` (preserving
 * official HKEX Rule 501 tick-snap and US 2dp rounding), and collects non-null
 * payloads without duplicating deterministic alert IDs.
 */
export function collectUnarmedBreakevenPayloads(
  rows: readonly UnderwaterRecoveryRow[],
  armedMap: Readonly<Record<string, boolean>> = {},
): RecoveryBreakevenAlertPayload[] {
  const payloads: RecoveryBreakevenAlertPayload[] = [];
  const seenIds = new Set<string>();

  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    if (typeof row.ticker === "string" && armedMap[row.ticker]) continue;
    const payload = buildRecoveryBreakevenAlertPayload(row);
    if (!payload) continue;
    if (armedMap[payload.ticker] || seenIds.has(payload.id)) continue;
    seenIds.add(payload.id);
    payloads.push(payload);
  }

  return payloads;
}

/**
 * Builds a concise `<= 200`-character private thesis note capturing drawdown %,
 * required rally %, active target mode (`Halve rebound` vs `Trim 1/3`), exact
 * add shares/lots, and new blended average cost (omitting dollar capital totals
 * when `hideMoney` is active).
 */
export function buildUnderwaterRecoveryNoteSummary(
  row: UnderwaterRecoveryRow,
  plan: HalveBreakevenPlan | null,
  targetGainFraction: number = DEFAULT_HALVE_BREAKEVEN_FRACTION,
  hideMoney: boolean = false,
): string {
  const safeFraction =
    typeof targetGainFraction === "number" &&
    Number.isFinite(targetGainFraction) &&
    targetGainFraction > FLOAT_EPSILON &&
    targetGainFraction < 1 - FLOAT_EPSILON
      ? targetGainFraction
      : DEFAULT_HALVE_BREAKEVEN_FRACTION;
  const isHalveMode =
    Math.abs(safeFraction - DEFAULT_HALVE_BREAKEVEN_FRACTION) < 0.01;
  const modeLabel = isHalveMode ? "Halve rebound" : "Trim 1/3";
  const base = `Recovery: ${row.drawdownPct.toFixed(1)}% (needs +${row.requiredRallyPct.toFixed(1)}%)`;

  if (!plan) {
    return sanitizeTickerNoteText(
      `${base} · Spot ${fmtPrice(row.spotPrice, row.currencyPrefix)} vs Avg ${fmtPrice(row.avgCost, row.currencyPrefix)}`,
    );
  }

  const lotsSuffix =
    plan.addBoardLots != null
      ? ` (${formatBoardLotsLabel(plan.addBoardLots)})`
      : "";
  const capitalSegment = hideMoney
    ? ""
    : ` · +${fmtGapMoney(plan.extraCapitalRequired, row.currencyPrefix)}`;
  const rawNote = `${base} · ${modeLabel}: +${plan.addShares.toLocaleString("en-US")} sh${lotsSuffix}${capitalSegment} → avg ${fmtPrice(plan.newBlendedAvgCost, row.currencyPrefix)} (+${plan.newGainNeededPct.toFixed(1)}%)`;

  return sanitizeTickerNoteText(rawNote);
}

/**
 * Builds a crisp Markdown recovery & average-down reality brief listing every
 * underwater holding, drawdown %, required rebound %, hard-stop status, and exact
 * Halve-Breakeven (or Trim-1/3) average-down math.
 */
export function buildUnderwaterRecoveryPlanMarkdown(
  items: readonly (UnderwaterRecoveryRow | UnderwaterRecoveryRowInput)[],
  displayCurrency: PortfolioCurrency = "HKD",
  targetGainFraction: number = DEFAULT_HALVE_BREAKEVEN_FRACTION,
  hideMoney: boolean = false,
  sortBy?: RecoverySortMode,
  marketFilter: RecoveryMarketFilter = "all",
): string {
  const safeFraction =
    typeof targetGainFraction === "number" &&
    Number.isFinite(targetGainFraction) &&
    targetGainFraction > FLOAT_EPSILON &&
    targetGainFraction < 1 - FLOAT_EPSILON
      ? targetGainFraction
      : DEFAULT_HALVE_BREAKEVEN_FRACTION;
  const isHalveMode =
    Math.abs(safeFraction - DEFAULT_HALVE_BREAKEVEN_FRACTION) < 0.01;

  let normalizedRows: UnderwaterRecoveryRow[];
  if (items.length > 0 && items.every(isComputedRecoveryRow)) {
    const validatedByTicker = new Map<string, UnderwaterRecoveryRow>();
    for (const computed of computeUnderwaterRecoveryRows(items)) {
      validatedByTicker.set(computed.ticker, computed);
    }
    const ordered: UnderwaterRecoveryRow[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      const sym = normalizePortfolioTicker(item.ticker);
      const validated = validatedByTicker.get(sym);
      if (validated && !seen.has(sym)) {
        seen.add(sym);
        ordered.push(validated);
      }
    }
    normalizedRows =
      sortBy !== undefined
        ? sortUnderwaterRecoveryRows(ordered, sortBy)
        : ordered;
  } else {
    const computed = computeUnderwaterRecoveryRows(items);
    normalizedRows =
      sortBy !== undefined
        ? sortUnderwaterRecoveryRows(computed, sortBy)
        : computed;
  }

  if (marketFilter !== "all") {
    normalizedRows = filterUnderwaterRowsByMarket(normalizedRows, marketFilter);
  }

  const marketFilterLabel =
    marketFilter === "hkex" ? "HKEX" : marketFilter === "us" ? "US" : null;

  const lines: string[] = [
    "# MarketPulse Underwater Recovery & Loss-Asymmetry Plan",
    "",
  ];

  if (normalizedRows.length === 0) {
    lines.push(
      `- **Display Currency:** ${displayCurrency}`,
      ...(marketFilterLabel
        ? [`- **Market Filter:** ${marketFilterLabel}`]
        : []),
      ...(hideMoney
        ? [`- **Privacy Mask:** Enabled (${BRIEF_HIDDEN_MONEY})`]
        : []),
      "- **Underwater Positions:** 0 — no underwater holdings require recovery math.",
    );
    return lines.join("\n");
  }

  const stoppedCount = normalizedRows.filter((row) => row.hasHardStop).length;
  const unstoppedCount = normalizedRows.length - stoppedCount;
  const unstoppedDoublingTickers: string[] = [];

  lines.push(
    `- **Display Currency:** ${displayCurrency}`,
    ...(marketFilterLabel
      ? [`- **Market Filter:** ${marketFilterLabel}`]
      : []),
    `- **Underwater Positions:** ${normalizedRows.length}`,
    `- **Hard-Stop Coverage:** ${stoppedCount}/${normalizedRows.length} armed${
      unstoppedCount > 0
        ? ` (${unstoppedCount} unstopped — verify thesis & arm stops before averaging down)`
        : ""
    }`,
    `- **Target Reduction:** ${
      isHalveMode
        ? "Halve Required Rebound (-50%)"
        : "Trim 1/3 Rebound Pain (-33%)"
    }`,
    ...(hideMoney
      ? [
          `- **Privacy Mask:** Enabled (${BRIEF_HIDDEN_MONEY} — dollar break-even gaps & extra capital masked)`,
        ]
      : []),
    "- **Loss-Asymmetry Rule:** -10% needs +11.1% · -20% needs +25.0% · -33% needs +50.0%",
    "",
    `| Ticker | Market | Spot / Avg | Drawdown | Rebound Needed | Hard Stop | ${
      isHalveMode ? "Halve-Breakeven Add" : "Trim-1/3 Add"
    } | Extra Capital | New Breakeven (Rebound) |`,
    "| --- | --- | --- | ---: | ---: | --- | --- | ---: | --- |",
  );

  for (const row of normalizedRows) {
    const plan = computeHalveBreakevenPlan({
      shares: row.shares,
      avgCost: row.avgCost,
      spotPrice: row.spotPrice,
      boardLotSize: row.boardLotSize,
      targetGainFraction: safeFraction,
    });

    const marketLabel = row.currency === "HKD" ? "HKEX" : "US";
    const stopLabel = row.hasHardStop
      ? row.stopPrice != null
        ? `Armed (${fmtPrice(row.stopPrice, row.currencyPrefix)})`
        : "Armed"
      : "Unstopped (Caution)";

    let addCell = "—";
    let capitalCell = "—";
    let newBreakevenCell = "—";

    if (plan) {
      if (plan.doublesExposure && !row.hasHardStop) {
        unstoppedDoublingTickers.push(row.ticker);
      }
      addCell =
        plan.addBoardLots != null && plan.boardLotSize != null
          ? `+${plan.addShares.toLocaleString("en-US")} sh (${formatBoardLotsLabel(plan.addBoardLots)} · ${plan.boardLotSize}/lot)`
          : `+${plan.addShares.toLocaleString("en-US")} sh`;
      capitalCell = hideMoney
        ? BRIEF_HIDDEN_MONEY
        : `+${fmtGapMoney(plan.extraCapitalRequired, row.currencyPrefix)}`;
      newBreakevenCell = `${fmtPrice(plan.newBlendedAvgCost, row.currencyPrefix)} (+${plan.newGainNeededPct.toFixed(1)}%)`;
    }

    lines.push(
      `| ${escapeMarkdownCell(row.ticker)} | ${marketLabel} | ${fmtPrice(row.spotPrice, row.currencyPrefix)} / ${fmtPrice(row.avgCost, row.currencyPrefix)} | ${row.drawdownPct.toFixed(1)}% | +${row.requiredRallyPct.toFixed(1)}% | ${escapeMarkdownCell(stopLabel)} | ${escapeMarkdownCell(addCell)} | ${escapeMarkdownCell(capitalCell)} | ${escapeMarkdownCell(newBreakevenCell)} |`,
    );
  }

  lines.push("");
  if (unstoppedDoublingTickers.length > 0) {
    lines.push(
      `> **Unstopped Exposure Caution:** Averaging down doubles exposure on unstopped position(s): ${unstoppedDoublingTickers.join(", ")}. Arm a hard stop before committing extra capital.`,
    );
  } else {
    lines.push(
      "> **Discipline Note:** Honoring hard stops protects compounding — never average down into a broken thesis.",
    );
  }

  return lines.join("\n");
}

export function PortfolioRecoveryStrip({
  rows,
  onJumpToRebalance,
  displayCurrency,
}: PortfolioRecoveryStripProps) {
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();
  const levelAlerts = useLevelAlerts();

  const [copiedPlan, setCopiedPlan] = useState(false);
  const [hideMoney, setHideMoney] = useState(false);
  const [sortMode, setSortMode] = useState<RecoverySortMode>("drawdown");
  const [marketFilter, setMarketFilter] = useState<RecoveryMarketFilter>("all");
  const [batchArmedDone, setBatchArmedDone] = useState(false);
  const [batchArmedCount, setBatchArmedCount] = useState<number | null>(null);
  const [savedNoteTickers, setSavedNoteTickers] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [armedTickers, setArmedTickers] = useState<
    Readonly<Record<string, boolean>>
  >({});
  const [targetFraction, setTargetFraction] = useState<number>(
    DEFAULT_HALVE_BREAKEVEN_FRACTION,
  );
  const copyTimerRef = useRef<number | null>(null);
  const batchArmTimerRef = useRef<number | null>(null);
  const saveNoteTimersRef = useRef<Map<string, number>>(new Map());
  const armedTickerTimersRef = useRef<Map<string, number>>(new Map());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const saveTimers = saveNoteTimersRef.current;
    const armTimers = armedTickerTimersRef.current;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (batchArmTimerRef.current !== null) {
        window.clearTimeout(batchArmTimerRef.current);
        batchArmTimerRef.current = null;
      }
      for (const timerId of saveTimers.values()) {
        window.clearTimeout(timerId);
      }
      saveTimers.clear();
      for (const timerId of armTimers.values()) {
        window.clearTimeout(timerId);
      }
      armTimers.clear();
    };
  }, []);

  const armedStopByTicker = useMemo(() => {
    const map = new Map<string, number>();
    for (const rule of levelAlerts) {
      if (rule.kind !== "stop") continue;
      const sym = normalizePortfolioTicker(rule.ticker);
      if (!sym || map.has(sym)) continue;
      if (typeof rule.price === "number" && Number.isFinite(rule.price) && rule.price > 0) {
        map.set(sym, round2(rule.price));
      }
    }
    return map;
  }, [levelAlerts]);

  const armedBreakevenAlertIds = useMemo(() => {
    const ids = new Set<string>();
    for (const rule of levelAlerts) {
      if (rule.kind === "target" && rule.id.endsWith(":recovery-breakeven")) {
        ids.add(rule.id);
      }
    }
    return ids;
  }, [levelAlerts]);

  const underwaterRows = useMemo(() => {
    const baseRows = computeUnderwaterRecoveryRows(rows);
    if (armedStopByTicker.size === 0) return baseRows;

    const explicitFlagByTicker = new Map<string, boolean>();
    for (const input of rows) {
      if (!input || typeof input.ticker !== "string") continue;
      if (typeof input.hasHardStop === "boolean") {
        explicitFlagByTicker.set(
          normalizePortfolioTicker(input.ticker),
          input.hasHardStop,
        );
      }
    }

    return baseRows.map((row) => {
      if (explicitFlagByTicker.has(row.ticker)) {
        return row;
      }
      const armedStop = armedStopByTicker.get(row.ticker);
      if (armedStop == null) return row;
      return {
        ...row,
        stopPrice: armedStop,
        hasHardStop: true,
      };
    });
  }, [rows, armedStopByTicker]);

  const sortedUnderwaterRows = useMemo(
    () => sortUnderwaterRecoveryRows(underwaterRows, sortMode),
    [underwaterRows, sortMode],
  );

  const { hkexCount, usCount } = useMemo(() => {
    let hk = 0;
    let us = 0;
    for (const row of underwaterRows) {
      if (isHkexRecoveryRow(row)) {
        hk += 1;
      } else {
        us += 1;
      }
    }
    return { hkexCount: hk, usCount: us };
  }, [underwaterRows]);

  const hasBothMarkets = hkexCount > 0 && usCount > 0;
  const effectiveMarketFilter: RecoveryMarketFilter = hasBothMarkets
    ? marketFilter
    : "all";

  const visibleUnderwaterRows = useMemo(
    () =>
      filterUnderwaterRowsByMarket(
        sortedUnderwaterRows,
        effectiveMarketFilter,
      ),
    [sortedUnderwaterRows, effectiveMarketFilter],
  );

  const effectiveArmedTickers = useMemo(() => {
    const map: Record<string, boolean> = { ...armedTickers };
    for (const rule of levelAlerts) {
      if (rule.kind === "target" && rule.id.endsWith(":recovery-breakeven")) {
        const sym = normalizePortfolioTicker(rule.ticker);
        if (sym) {
          map[sym] = true;
        }
      }
    }
    return map;
  }, [armedTickers, levelAlerts]);

  const unarmedVisiblePayloads = useMemo(
    () =>
      collectUnarmedBreakevenPayloads(
        visibleUnderwaterRows,
        effectiveArmedTickers,
      ),
    [visibleUnderwaterRows, effectiveArmedTickers],
  );

  const unarmedBreakevenEntries = useMemo(() => {
    const entries: Array<{
      row: UnderwaterRecoveryRow;
      payload: RecoveryBreakevenAlertPayload;
    }> = [];
    for (const row of sortedUnderwaterRows) {
      if (armedTickers[row.ticker]) continue;
      const payload = buildRecoveryBreakevenAlertPayload(row);
      if (!payload) continue;
      if (armedBreakevenAlertIds.has(payload.id)) continue;
      entries.push({ row, payload });
    }
    return entries;
  }, [sortedUnderwaterRows, armedTickers, armedBreakevenAlertIds]);

  if (underwaterRows.length === 0) {
    return null;
  }

  const resolvedDisplayCurrency: PortfolioCurrency =
    displayCurrency ??
    (underwaterRows.some((row) => row.currency === "HKD") ? "HKD" : "USD");
  const isHalveMode =
    Math.abs(targetFraction - DEFAULT_HALVE_BREAKEVEN_FRACTION) < 0.01;

  function handleAvgDownClick(ticker: string) {
    playDeskSound("tick");
    if (typeof document !== "undefined") {
      const target = document.getElementById("portfolio-rebalance-card");
      if (target && typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    onJumpToRebalance?.(ticker);
  }

  function handleTargetFractionChange(nextFraction: number) {
    if (Math.abs(nextFraction - targetFraction) < FLOAT_EPSILON) return;
    playDeskSound("tick");
    setTargetFraction(nextFraction);
  }

  function handleTogglePrivacyMask() {
    playDeskSound("tick");
    setHideMoney((prev) => !prev);
  }

  function handleSortModeChange(nextMode: RecoverySortMode) {
    if (nextMode === sortMode) return;
    playDeskSound("tick");
    setSortMode(nextMode);
  }

  function handleMarketFilterChange(nextFilter: RecoveryMarketFilter) {
    if (nextFilter === effectiveMarketFilter) return;
    if (batchArmTimerRef.current !== null) {
      window.clearTimeout(batchArmTimerRef.current);
      batchArmTimerRef.current = null;
    }
    if (batchArmedCount !== null) {
      setBatchArmedCount(null);
    }
    playDeskSound("tick");
    setMarketFilter(nextFilter);
  }

  function handleArmAllVisibleBreakevens() {
    if (unarmedVisiblePayloads.length === 0) return;

    const newlyArmedTickers: string[] = [];
    for (const payload of unarmedVisiblePayloads) {
      const saved = upsertSingleLevelAlert(payload);
      if (saved) {
        newlyArmedTickers.push(payload.ticker);
      }
    }

    if (newlyArmedTickers.length === 0) return;

    playDeskSound("arm");
    setBatchArmedCount(newlyArmedTickers.length);
    if (batchArmTimerRef.current !== null) {
      window.clearTimeout(batchArmTimerRef.current);
    }
    batchArmTimerRef.current = window.setTimeout(() => {
      batchArmTimerRef.current = null;
      if (mountedRef.current) {
        setBatchArmedCount(null);
      }
    }, RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS);

    setArmedTickers((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const ticker of newlyArmedTickers) {
        if (!next[ticker]) {
          next[ticker] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    for (const ticker of newlyArmedTickers) {
      const existingTimer = armedTickerTimersRef.current.get(ticker);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const timerId = window.setTimeout(() => {
        armedTickerTimersRef.current.delete(ticker);
        if (mountedRef.current) {
          setArmedTickers((prev) => {
            if (!prev[ticker]) return prev;
            const next = { ...prev };
            delete next[ticker];
            return next;
          });
        }
      }, RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS);
      armedTickerTimersRef.current.set(ticker, timerId);
    }
  }

  function handleArmAllBreakeven() {
    if (unarmedBreakevenEntries.length === 0) return;

    const newlyArmedTickers: string[] = [];
    for (const { row, payload } of unarmedBreakevenEntries) {
      const saved = upsertSingleLevelAlert(payload);
      if (saved) {
        newlyArmedTickers.push(row.ticker);
      }
    }

    if (newlyArmedTickers.length === 0) return;

    playDeskSound("arm");
    setBatchArmedDone(true);
    setArmedTickers((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const ticker of newlyArmedTickers) {
        if (!next[ticker]) {
          next[ticker] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    for (const ticker of newlyArmedTickers) {
      const existingTimer = armedTickerTimersRef.current.get(ticker);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const timerId = window.setTimeout(() => {
        armedTickerTimersRef.current.delete(ticker);
        if (mountedRef.current) {
          setArmedTickers((prev) => {
            if (!prev[ticker]) return prev;
            const next = { ...prev };
            delete next[ticker];
            return next;
          });
        }
      }, RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS);
      armedTickerTimersRef.current.set(ticker, timerId);
    }
  }

  function handleArmBreakevenAlert(row: UnderwaterRecoveryRow) {
    const payload = buildRecoveryBreakevenAlertPayload(row);
    if (!payload) return;

    const saved = upsertSingleLevelAlert(payload);
    if (!saved) return;

    playDeskSound("arm");
    setArmedTickers((prev) =>
      prev[row.ticker] ? prev : { ...prev, [row.ticker]: true },
    );

    const existingTimer = armedTickerTimersRef.current.get(row.ticker);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
    }
    const timerId = window.setTimeout(() => {
      armedTickerTimersRef.current.delete(row.ticker);
      if (mountedRef.current) {
        setArmedTickers((prev) => {
          if (!prev[row.ticker]) return prev;
          const next = { ...prev };
          delete next[row.ticker];
          return next;
        });
      }
    }, RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS);
    armedTickerTimersRef.current.set(row.ticker, timerId);
  }

  function handleSaveRecoveryNote(
    row: UnderwaterRecoveryRow,
    plan: HalveBreakevenPlan | null,
  ) {
    const noteText = buildUnderwaterRecoveryNoteSummary(
      row,
      plan,
      targetFraction,
      hideMoney,
    );
    if (!noteText) return;
    const saved = saveTickerNote(row.ticker, noteText);
    if (!saved) return;

    playDeskSound("complete");
    setSavedNoteTickers((prev) => {
      if (prev.has(row.ticker)) return prev;
      const next = new Set(prev);
      next.add(row.ticker);
      return next;
    });

    const existingTimer = saveNoteTimersRef.current.get(row.ticker);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
    }
    const timerId = window.setTimeout(() => {
      saveNoteTimersRef.current.delete(row.ticker);
      if (mountedRef.current) {
        setSavedNoteTickers((prev) => {
          if (!prev.has(row.ticker)) return prev;
          const next = new Set(prev);
          next.delete(row.ticker);
          return next;
        });
      }
    }, SAVE_NOTE_FEEDBACK_MS);
    saveNoteTimersRef.current.set(row.ticker, timerId);
  }

  async function handleCopyRecoveryPlan() {
    const markdown = buildUnderwaterRecoveryPlanMarkdown(
      visibleUnderwaterRows,
      resolvedDisplayCurrency,
      targetFraction,
      hideMoney,
      undefined,
      effectiveMarketFilter,
    );
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;

    playDeskSound("tick");
    setCopiedPlan(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedPlan(false);
      }
      copyTimerRef.current = null;
    }, COPY_FEEDBACK_MS);
  }

  return (
    <section
      {...magneticCardProps}
      data-testid="portfolio-recovery-strip"
      aria-label="Loss Asymmetry and Underwater Break-Even Recovery"
      className="al-magnetic-card al-print-hide print:hidden min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs space-y-4"
    >
      {/* Header Row */}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div
            className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border"
            style={{
              borderColor:
                "color-mix(in srgb, var(--al-gold) 35%, var(--al-outline))",
              backgroundColor: "var(--al-gold-container)",
              color: "var(--al-gold)",
            }}
          >
            <TrendingUp className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="al-eyebrow">
              LOSS ASYMMETRY · UNDERWATER BREAK-EVEN RECOVERY
            </div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
              Underwater Recovery Math
            </h2>
            <p
              className="mt-0.5 text-xs leading-relaxed"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              -10% needs +11.1% · -20% needs +25.0% · -33% needs +50.0% — honoring hard stops protects compounding.
            </p>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span
            data-testid="recovery-underwater-count"
            className="inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums"
            style={{
              backgroundColor: "var(--al-red-bg)",
              color: "var(--al-red-fg)",
              borderColor:
                "color-mix(in srgb, var(--al-bearish) 32%, transparent)",
            }}
          >
            {underwaterRows.length} underwater
          </span>

          {unarmedBreakevenEntries.length >= 2 ? (
            <button
              type="button"
              data-testid="recovery-arm-all-breakeven-btn"
              onClick={handleArmAllBreakeven}
              title={`Arm breakeven exit alerts for all ${unarmedBreakevenEntries.length} unarmed underwater holdings`}
              aria-label={`Arm breakeven exit alerts for all ${unarmedBreakevenEntries.length} unarmed underwater holdings`}
              className="al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer select-none items-center gap-1.5 rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] whitespace-nowrap transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710]"
            >
              <BellRing className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Arm All Breakeven ({unarmedBreakevenEntries.length})</span>
            </button>
          ) : batchArmedDone && unarmedBreakevenEntries.length === 0 ? (
            <span
              role="status"
              data-testid="recovery-arm-all-done-badge"
              className="al-print-hide print:hidden inline-flex shrink-0 max-w-full items-center gap-1.5 rounded-lg border border-emerald-600/50 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 whitespace-nowrap dark:bg-[#0d241b] dark:text-emerald-300"
            >
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
              <span>All Breakeven Armed</span>
            </span>
          ) : null}

          <button
            type="button"
            data-testid="recovery-privacy-toggle-btn"
            data-active={hideMoney ? "true" : "false"}
            aria-pressed={hideMoney}
            onClick={handleTogglePrivacyMask}
            title={
              hideMoney
                ? "Show dollar break-even gaps and extra capital in recovery rows and exported plan"
                : "Hide dollar break-even gaps and extra capital in recovery rows and exported plan"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              hideMoney
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#1e293b]",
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
            data-testid="recovery-copy-plan-btn"
            onClick={() => void handleCopyRecoveryPlan()}
            title="Copy underwater recovery & average-down plan as Markdown"
            aria-label={
              copiedPlan
                ? "Copied recovery plan as Markdown"
                : "Copy recovery plan as Markdown"
            }
            className="al-chip-btn al-print-hide print:hidden shrink-0 whitespace-nowrap px-2.5 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            style={
              copiedPlan
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                  }
                : undefined
            }
          >
            {copiedPlan ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied Plan</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Recovery Plan</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Interactive Average-Down Target Mode Selector & 3-Lens Sort Bar */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span
            className="font-semibold"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Avg-down target:
          </span>
          <div
            role="group"
            aria-label="Average-down target reduction"
            className="inline-flex max-w-full flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              data-testid="recovery-target-halve"
              aria-pressed={isHalveMode}
              onClick={() =>
                handleTargetFractionChange(DEFAULT_HALVE_BREAKEVEN_FRACTION)
              }
              className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={
                isHalveMode
                  ? {
                      backgroundColor: "var(--al-gold-container)",
                      color: "var(--al-gold)",
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                    }
                  : undefined
              }
            >
              Halve Rebound (-50%)
            </button>
            <button
              type="button"
              data-testid="recovery-target-trim-third"
              aria-pressed={!isHalveMode}
              onClick={() =>
                handleTargetFractionChange(TRIM_ONE_THIRD_PAIN_FRACTION)
              }
              className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={
                !isHalveMode
                  ? {
                      backgroundColor: "var(--al-gold-container)",
                      color: "var(--al-gold)",
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                    }
                  : undefined
              }
            >
              Trim 1/3 Pain
            </button>
          </div>
        </div>

        {hasBothMarkets && (
          <div
            data-testid="recovery-market-filter-group"
            role="group"
            aria-label="Filter underwater holdings by market"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            <span
              className="font-semibold"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Market:
            </span>
            {(
              [
                {
                  filter: "all" as const,
                  label: `All (${underwaterRows.length})`,
                  testId: "recovery-market-all",
                },
                {
                  filter: "hkex" as const,
                  label: `HKEX (${hkexCount})`,
                  testId: "recovery-market-hkex",
                },
                {
                  filter: "us" as const,
                  label: `US (${usCount})`,
                  testId: "recovery-market-us",
                },
              ] as const
            ).map(({ filter, label, testId }) => {
              const active = effectiveMarketFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  data-testid={testId}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleMarketFilterChange(filter)}
                  className={cn(
                    "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {underwaterRows.length > 1 && (
          <div
            data-testid="recovery-sort-bar"
            role="group"
            aria-label="Sort underwater holdings"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            <span
              className="font-semibold"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Sort:
            </span>
            {(
              [
                {
                  mode: "drawdown" as const,
                  label: "Deepest %",
                  testId: "recovery-sort-drawdown",
                },
                {
                  mode: "gap" as const,
                  label: "Dollar Gap",
                  testId: "recovery-sort-gap",
                },
                {
                  mode: "alpha" as const,
                  label: "A\u2013Z",
                  testId: "recovery-sort-alpha",
                },
              ] as const
            ).map(({ mode, label, testId }) => {
              const active = sortMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  data-testid={testId}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleSortModeChange(mode)}
                  className={cn(
                    "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {(unarmedVisiblePayloads.length >= 2 || batchArmedCount !== null) && (
          <button
            type="button"
            data-testid="recovery-arm-all-btn"
            data-armed-batch={batchArmedCount !== null ? "true" : "false"}
            onClick={handleArmAllVisibleBreakevens}
            title={
              batchArmedCount !== null
                ? `Armed ${batchArmedCount} breakeven exit alerts`
                : `Arm breakeven exit alerts for all ${unarmedVisiblePayloads.length} visible unarmed underwater holdings`
            }
            aria-label={
              batchArmedCount !== null
                ? `Armed ${batchArmedCount} breakeven exit alerts`
                : `Arm breakeven exit alerts for all ${unarmedVisiblePayloads.length} visible unarmed underwater holdings`
            }
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              batchArmedCount !== null
                ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                : "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf2d0] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710]",
            )}
          >
            {batchArmedCount !== null ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Armed {batchArmedCount} Breakevens</span>
              </>
            ) : (
              <>
                <BellRing className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Arm All Breakevens ({unarmedVisiblePayloads.length})
                </span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Per-Holding Recovery Rows */}
      <div className="min-w-0 max-w-full space-y-2.5">
        {visibleUnderwaterRows.map((row) => {
          const halvePlan = computeHalveBreakevenPlan({
            shares: row.shares,
            avgCost: row.avgCost,
            spotPrice: row.spotPrice,
            boardLotSize: row.boardLotSize,
            targetGainFraction: targetFraction,
          });
          const showUnstoppedCaution = Boolean(
            halvePlan && halvePlan.doublesExposure && !row.hasHardStop,
          );
          const lotsLabel =
            halvePlan?.addBoardLots != null
              ? formatBoardLotsLabel(halvePlan.addBoardLots)
              : null;
          const isNoteSaved = savedNoteTickers.has(row.ticker);
          const isBreakevenArmed = Boolean(armedTickers[row.ticker]);
          const breakevenPayload = buildRecoveryBreakevenAlertPayload(row);

          return (
            <div
              key={row.ticker}
              data-testid={`recovery-row-${row.ticker}`}
              className="flex min-w-0 max-w-full flex-col gap-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
                    className="font-mono text-xs font-bold text-[var(--al-on-surface)] underline-offset-2 hover:text-[var(--al-gold)] hover:underline"
                  >
                    {row.ticker}
                  </Link>

                  <span className="rounded border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--al-on-surface-muted)]">
                    {row.currency === "HKD" ? "HKEX" : "US"}
                  </span>

                  <span
                    data-testid={`recovery-drawdown-${row.ticker}`}
                    className="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: "var(--al-red-bg)",
                      color: "var(--al-red-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bearish) 32%, transparent)",
                    }}
                  >
                    {row.drawdownPct.toFixed(1)}%
                  </span>

                  <span
                    data-testid={`recovery-needed-${row.ticker}`}
                    className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: "var(--al-gold-container)",
                      color: "var(--al-gold)",
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 38%, transparent)",
                    }}
                  >
                    <AnimatedNumber
                      value={row.requiredRallyPct}
                      durationMs={180}
                      format={(val) => `Needs +${val.toFixed(1)}%`}
                    />
                  </span>
                </div>

                <div
                  className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <span>
                    Spot{" "}
                    <strong className="font-semibold text-[var(--al-on-surface)]">
                      {fmtPrice(row.spotPrice, row.currencyPrefix)}
                    </strong>{" "}
                    vs Avg{" "}
                    <strong className="font-semibold text-[var(--al-on-surface)]">
                      {fmtPrice(row.avgCost, row.currencyPrefix)}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    data-testid={`recovery-gap-${row.ticker}`}
                    className="font-semibold"
                    style={{ color: "var(--al-red-fg)" }}
                  >
                    {hideMoney
                      ? `${MONEY_MASK} to break even`
                      : `${fmtGapMoney(row.gapToBreakevenLocal, row.currencyPrefix)} to break even`}
                  </span>
                </div>

                {halvePlan && (
                  <div
                    data-testid={`recovery-avgdown-math-${row.ticker}`}
                    className={`flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] leading-snug tabular-nums ${
                      showUnstoppedCaution
                        ? ""
                        : "border-[var(--al-outline)] bg-white dark:bg-[#161e2e]"
                    }`}
                    style={
                      showUnstoppedCaution
                        ? {
                            backgroundColor: "var(--al-amber-bg)",
                            color: "var(--al-amber-fg)",
                            borderColor:
                              "color-mix(in srgb, var(--al-amber-bold) 36%, transparent)",
                          }
                        : { color: "var(--al-on-surface-muted)" }
                    }
                  >
                    <span className="min-w-0 break-words">
                      <span
                        className={
                          showUnstoppedCaution
                            ? "font-bold"
                            : "font-semibold text-[var(--al-on-surface)]"
                        }
                      >
                        {isHalveMode ? "Halve rebound" : "Trim 1/3 rebound"} (+
                        {halvePlan.newGainNeededPct.toFixed(1)}%):
                      </span>{" "}
                      +{halvePlan.addShares.toLocaleString("en-US")} sh
                      {lotsLabel ? ` (${lotsLabel})` : ""} · +
                      {hideMoney
                        ? MONEY_MASK
                        : fmtGapMoney(
                            halvePlan.extraCapitalRequired,
                            row.currencyPrefix,
                          )}{" "}
                      → avg{" "}
                      <strong
                        className={
                          showUnstoppedCaution
                            ? "font-bold"
                            : "font-semibold text-[var(--al-on-surface)]"
                        }
                      >
                        {fmtPrice(
                          halvePlan.newBlendedAvgCost,
                          row.currencyPrefix,
                        )}
                      </strong>
                    </span>

                    {showUnstoppedCaution && (
                      <span
                        data-testid={`recovery-avgdown-caution-${row.ticker}`}
                        className="inline-flex max-w-full items-center gap-1 font-sans text-[11px] font-semibold"
                      >
                        <AlertTriangle
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          Caution: 2× exposure on unstopped position — arm hard
                          stop first
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="al-print-hide print:hidden flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2">
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(row.ticker)}#trade-discipline-planner`}
                  data-testid={`recovery-plan-${row.ticker}`}
                  className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  <span>Plan →</span>
                </Link>

                <button
                  type="button"
                  data-testid={`recovery-avg-down-${row.ticker}`}
                  onClick={() => handleAvgDownClick(row.ticker)}
                  className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  style={{
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
                    color: "var(--al-gold)",
                  }}
                >
                  <Calculator className="size-3 shrink-0" aria-hidden="true" />
                  <span>Avg-Down Sim</span>
                </button>

                <button
                  type="button"
                  data-testid={`recovery-arm-breakeven-${row.ticker}`}
                  data-armed={isBreakevenArmed ? "true" : "false"}
                  disabled={!breakevenPayload}
                  onClick={() => handleArmBreakevenAlert(row)}
                  title={
                    isBreakevenArmed
                      ? `Armed ${row.ticker} breakeven exit alert (+${row.requiredRallyPct.toFixed(1)}% rally)`
                      : hideMoney || !breakevenPayload
                        ? `Arm ${row.ticker} breakeven exit alert (+${row.requiredRallyPct.toFixed(1)}% rally)`
                        : `Arm ${row.ticker} breakeven exit alert at ${fmtPrice(breakevenPayload.price, breakevenPayload.currencyPrefix)} (+${row.requiredRallyPct.toFixed(1)}% rally)`
                  }
                  aria-label={
                    isBreakevenArmed
                      ? `Armed ${row.ticker} breakeven exit alert`
                      : `Arm ${row.ticker} breakeven exit alert`
                  }
                  className={cn(
                    "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    isBreakevenArmed
                      ? "border-emerald-600/50 bg-emerald-50 text-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
                      : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-gold)] dark:bg-[#161e2e]",
                    !breakevenPayload && "cursor-not-allowed opacity-45",
                  )}
                >
                  {isBreakevenArmed ? (
                    <>
                      <Check className="size-3 shrink-0" aria-hidden="true" />
                      <span>Armed</span>
                    </>
                  ) : (
                    <>
                      <BellRing
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span>Arm Breakeven</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid={`recovery-save-note-${row.ticker}`}
                  data-saved={isNoteSaved ? "true" : "false"}
                  onClick={() => handleSaveRecoveryNote(row, halvePlan)}
                  title={
                    isNoteSaved
                      ? `Saved ${row.ticker} recovery math to private ticker note`
                      : `Save ${row.ticker} recovery math to private ticker note`
                  }
                  aria-label={
                    isNoteSaved
                      ? `Saved ${row.ticker} recovery math to private note`
                      : `Save ${row.ticker} recovery math to private note`
                  }
                  className={cn(
                    "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    isNoteSaved
                      ? "border-emerald-600/40 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-950 dark:text-emerald-300"
                      : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-gold)] dark:bg-[#161e2e]",
                  )}
                >
                  {isNoteSaved ? (
                    <>
                      <Check className="size-3 shrink-0" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <NotebookPen
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span>Save to Note</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
