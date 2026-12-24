"use client";

import * as React from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Receipt,
  RotateCcw,
  Scale,
  Sparkles,
  StickyNote,
  Target,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import {
  computeTradeFeeEstimate,
  getBrokerFeeProfileLabel,
  resolveBrokerFeeProfile,
} from "@/lib/broker-fees";
import { playDeskSound } from "@/lib/desk-audio";
import {
  formatHkexTickSize,
  getHkexTickSize,
  roundToHkexTick,
} from "@/lib/hkex-ticks";
import { upsertSingleLevelAlert } from "@/lib/level-alerts-store";
import {
  DEFAULT_USD_HKD_FX,
  normalizePortfolioTicker,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export const REBALANCE_CONCENTRATION_CAP_PCT = 30;
export const REBALANCE_UNDO_DURATION_MS = 5000;
export const REBALANCE_FOCUS_HIGHLIGHT_MS = 1200;
export const REBALANCE_COPY_FEEDBACK_MS = 2000;
export const REBALANCE_SAVE_NOTE_FEEDBACK_MS = 2000;
export const REBALANCE_ARM_ALERT_FEEDBACK_MS = 2000;

const MONEY_MASK = "••••";
const TICKET_HIDDEN_MONEY = "[Hidden]";

export type RebalanceMode = "trim" | "add";

export type RebalanceHoldingMarketFilter = "all" | "hk" | "us";

export const REBALANCE_LIMIT_OFFSET_PRESETS: Readonly<
  Record<RebalanceMode, readonly number[]>
> = {
  trim: [2, 5, 10],
  add: [-2, -5, -8],
} as const;

export type RebalanceFocusCommand = {
  ticker: string;
  mode: RebalanceMode;
  seq: number;
};

export interface RebalanceHoldingInput {
  id?: string;
  ticker: string;
  shares: number;
  avgCost: number;
  spotPrice: number;
  currency: PortfolioCurrency;
  market: "HKEX" | "US";
  boardLot: number | null;
}

export interface ResolvedRebalanceLimitPrice {
  effectivePrice: number;
  isCustomLimit: boolean;
  deltaPct: number;
  wasTickSnapped: boolean;
  rawParsed: number | null;
}

export interface RebalancePreviewInput {
  holding: RebalanceHoldingInput;
  mode: RebalanceMode;
  actionShares: number;
  /** Optional custom execution / limit price override (defaults to `holding.spotPrice`). */
  executionPrice?: number;
  totalPortfolioEquityDisplay: number;
  fxRate: number;
  displayCurrency: PortfolioCurrency;
}

export interface RebalancePreviewResult {
  mode: RebalanceMode;
  ticker: string;
  currency: PortfolioCurrency;
  currencyPrefix: "$" | "HK$";
  displayCurrency: PortfolioCurrency;
  displayPrefix: "$" | "HK$";
  boardLot: number | null;
  actionShares: number;
  boardLots: number | null;
  wasSnappedToBoardLot: boolean;
  currentShares: number;
  currentAvgCost: number;
  spotPrice: number;
  executionPrice: number;
  currentWeightPct: number;
  // Trim metrics
  cashFreedLocal: number;
  cashFreedDisplay: number;
  realizedPnlLocal: number;
  realizedPnlDisplay: number;
  remainingShares: number;
  effectiveBreakEvenPrice: number | null;
  isHouseMoney: boolean;
  // Add metrics
  cashSpentLocal: number;
  cashSpentDisplay: number;
  newShares: number;
  newAvgCost: number;
  breakEvenMovePct: number;
  // Shared post-rebalance exposure
  newPositionValueLocal: number;
  newPositionValueDisplay: number;
  newWeightPct: number;
  exceedsConcentrationCap: boolean;
  canApply: boolean;
}

export interface RebalanceApplyPayload {
  mode: RebalanceMode;
  holdingId?: string;
  ticker: string;
  currency: PortfolioCurrency;
  actionShares: number;
  previousShares: number;
  previousAvgCost: number;
  newShares: number;
  newAvgCost: number;
  cashDeltaLocal: number;
  realizedPnlLocal: number;
  spotPrice: number;
  executionPrice?: number;
  isCustomLimit?: boolean;
}

export interface TargetWeightSolveInput {
  currentShares: number;
  executionPrice: number;
  currentPositionValueDisplay: number;
  totalEquityDisplay: number;
  targetWeightPct: number;
  boardLotSize: number | null;
  fxRate: number;
  holdingCurrency: PortfolioCurrency;
  displayCurrency: PortfolioCurrency;
}

export interface TargetWeightSolveResult {
  mode: RebalanceMode;
  deltaShares: number;
  resultingWeightPct: number;
  alreadyAtTarget: boolean;
}

export interface RebalanceBrokerOrderTicketInput {
  ticker: string;
  mode: RebalanceMode;
  deltaShares: number;
  executionPrice: number;
  currency: PortfolioCurrency;
  boardLotSize?: number | null;
  postTradeShares: number;
  newAvgCost?: number | null;
  realizedPnlLocal?: number | null;
  newWeightPct: number;
  brokerLabel?: string;
  estimatedFeeLocal?: number | null;
  stampDutyOneWay?: number | null;
  /** When true, prefixes the price line with `Limit @ ...` instead of the default spot format. */
  isCustomLimit?: boolean;
  /** When true, masks dollar cash/P&L/fee amounts with `[Hidden]` while preserving ticker, mode, shares/lots, execution price, and post-trade weight %. */
  hideMoney?: boolean;
}

export interface RebalanceNoteSummaryInput {
  ticker: string;
  mode: RebalanceMode;
  actionShares: number;
  executionPrice: number;
  currency: PortfolioCurrency;
  boardLotSize?: number | null;
  currentWeightPct: number;
  newWeightPct: number;
  cashDeltaLocal?: number | null;
  realizedPnlLocal?: number | null;
  effectiveBreakEvenPrice?: number | null;
  isHouseMoney?: boolean;
  newAvgCost?: number | null;
  remainingShares?: number | null;
  /** When true, annotates the note execution price with `Limit @ ...`. */
  isCustomLimit?: boolean;
  /** When true, omits raw dollar cash/P&L totals while preserving shares/lots, execution price, weight shift, House Money, and blended avg cost. */
  hideMoney?: boolean;
}

export interface RebalanceAlertPayload {
  ticker: string;
  currencyPrefix: "HK$" | "$";
  kind: "target" | "entry";
  direction: "above" | "below";
  price: number;
  label: string;
}

export type RebalanceAlertPreviewInput = Pick<
  RebalancePreviewResult,
  "ticker" | "mode" | "currency" | "actionShares" | "spotPrice" | "newWeightPct"
> & {
  canApply?: boolean;
  executionPrice?: number;
  isCustomLimit?: boolean;
};

export type TargetWeightPresetId = "10" | "15" | "20" | "cap";

export interface PortfolioRebalanceCardProps {
  holdings: readonly RebalanceHoldingInput[];
  idleCashUsd: number;
  idleCashHkd: number;
  totalPortfolioEquityDisplay: number;
  fxRate: number;
  displayCurrency: PortfolioCurrency;
  /** Optional single-name concentration cap override (defaults to user's risk-profile cap). */
  concentrationCapPct?: number;
  onApplyRebalance?: (payload: RebalanceApplyPayload) => void;
  /** Controlled 5-second undo banner summary from parent (undefined = component-managed). */
  undoSummary?: string | null;
  onUndoRebalance?: () => void;
  /** External auto-focus command (e.g. from Recovery Strip Avg-Down Sim or Exposure Card Trim Sim). */
  focusCommand?: RebalanceFocusCommand | null;
}

const TRIM_PRESETS = [
  { id: "25", label: "Trim 25%", pct: 0.25 },
  { id: "50", label: "Trim 50%", pct: 0.5 },
  { id: "100", label: "Trim 100%", pct: 1 },
] as const;

const ADD_CASH_PRESETS = [
  { id: "10", label: "+10% Cash", pct: 0.1 },
  { id: "25", label: "+25% Cash", pct: 0.25 },
  { id: "50", label: "+50% Cash", pct: 0.5 },
] as const;

const FLOAT_EPSILON = 1e-9;

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

function isHkexHolding(holding: RebalanceHoldingInput): boolean {
  return (
    holding.market === "HKEX" ||
    normalizePortfolioTicker(holding.ticker).endsWith(".HK")
  );
}

/**
 * Pure non-mutating market filter for the PortfolioRebalanceCard holding selector.
 */
export function filterRebalanceHoldingsByMarket(
  holdings: readonly RebalanceHoldingInput[],
  market: RebalanceHoldingMarketFilter,
): RebalanceHoldingInput[] {
  if (market === "hk") {
    return holdings.filter((holding) => isHkexHolding(holding));
  }
  if (market === "us") {
    return holdings.filter((holding) => !isHkexHolding(holding));
  }
  return [...holdings];
}

/**
 * Computes a mode-aware offset limit price from `spotPrice` and `offsetPct`.
 *
 * - Returns `null` for non-finite or non-positive spot prices, non-finite
 *   offsets, or resulting limit prices `<= 0`.
 * - On HKEX (`isHkex === true`), snaps strictly UP (`"up"`) for positive
 *   offsets (take-profit trim limits), strictly DOWN (`"down"`) for negative
 *   offsets (pullback add limits), and `"nearest"` for `0%`.
 * - On US equities (`isHkex === false`), rounds cleanly to 2 decimal places.
 */
export function computeOffsetLimitPrice({
  spotPrice,
  offsetPct,
  isHkex,
}: {
  spotPrice: number;
  offsetPct: number;
  isHkex: boolean;
}): number | null {
  if (
    typeof spotPrice !== "number" ||
    !Number.isFinite(spotPrice) ||
    spotPrice <= 0 ||
    typeof offsetPct !== "number" ||
    !Number.isFinite(offsetPct)
  ) {
    return null;
  }

  const raw = spotPrice * (1 + offsetPct / 100);
  if (!Number.isFinite(raw) || raw <= 0) {
    return null;
  }

  if (isHkex) {
    const tickMode =
      offsetPct > 0 ? "up" : offsetPct < 0 ? "down" : "nearest";
    const snapped = roundToHkexTick(raw, tickMode);
    if (Number.isFinite(snapped) && snapped > 0) {
      return snapped;
    }
    const fallback = round2(raw);
    return fallback > 0 ? fallback : null;
  }

  const rounded = round2(raw);
  return rounded > 0 ? rounded : null;
}

function formatLimitPriceDraftValue(price: number, isHkex: boolean): string {
  if (!Number.isFinite(price) || price <= 0) return "";
  if (isHkex) {
    const tickSize = getHkexTickSize(price);
    const scaledTick = Math.round(tickSize * 1000);
    const decimals = scaledTick % 10 !== 0 ? 3 : 2;
    return price.toFixed(decimals);
  }
  return price.toFixed(2);
}

/**
 * Resolves the authentic HKEX board lot size for `.HK` holdings, or `null` for US equities.
 */
export function resolveEffectiveBoardLot(
  holding: RebalanceHoldingInput,
): number | null {
  if (!isHkexHolding(holding)) return null;
  if (
    typeof holding.boardLot === "number" &&
    Number.isFinite(holding.boardLot) &&
    holding.boardLot > 0
  ) {
    return Math.floor(holding.boardLot);
  }
  return getHkexBoardLotSize(holding.ticker) ?? 100;
}

function toDisplayAmount(
  localAmount: number,
  sourceCurrency: PortfolioCurrency,
  displayCurrency: PortfolioCurrency,
  fxRate: number,
): number {
  if (sourceCurrency === displayCurrency) return localAmount;
  if (displayCurrency === "HKD") return localAmount * fxRate;
  return localAmount / fxRate;
}

/**
 * Computes quick trim preset shares (`25%`, `50%`, `100%`).
 * Snaps to authentic HKEX board lots when holding >= 2 lots; falls back gracefully
 * to non-zero share counts when holding < 2 lots.
 */
export function computeTrimPresetShares(
  holding: RebalanceHoldingInput,
  pct: number,
): number {
  const shares =
    typeof holding.shares === "number" &&
    Number.isFinite(holding.shares) &&
    holding.shares > 0
      ? holding.shares
      : 0;
  if (shares <= 0 || !Number.isFinite(pct) || pct <= 0) return 0;
  if (pct >= 1 - FLOAT_EPSILON) return round2(shares);

  const boardLot = resolveEffectiveBoardLot(holding);
  if (boardLot != null) {
    const totalLots = Math.floor(shares / boardLot);
    if (totalLots >= 2) {
      const targetLots = Math.max(
        1,
        Math.min(totalLots - 1, Math.floor(totalLots * pct)),
      );
      return targetLots * boardLot;
    }
    // Holding < 2 lots: fall back gracefully so partial preview stays meaningful (never 0)
    if (shares >= 2) {
      return Math.min(shares, Math.max(1, Math.round(shares * pct)));
    }
    return round2(shares * pct);
  }

  // US equities: clean whole shares when holding >= 2 sh, fractional fallback below 2 sh
  if (shares >= 2) {
    return Math.min(shares, Math.max(1, Math.round(shares * pct)));
  }
  return round2(shares * pct);
}

/**
 * Pure deterministic resolver for the optional custom limit execution price override.
 *
 * - Blank, whitespace, non-numeric, or `<= 0` inputs fall back cleanly to `spotPrice`.
 * - On HKEX (`isHkex === true`), snaps positive prices to official SEHK Rule 501
 *   spread ticks (`up` in Trim mode, `down` in Add mode) and sets `wasTickSnapped`.
 * - On US equities (`isHkex === false`), rounds cleanly to 2 decimal places.
 */
export function resolveRebalanceLimitPrice(
  rawInput: string,
  spotPrice: number,
  isHkex: boolean,
  mode: RebalanceMode,
): ResolvedRebalanceLimitPrice {
  const safeSpot =
    typeof spotPrice === "number" &&
    Number.isFinite(spotPrice) &&
    spotPrice > 0
      ? spotPrice
      : 0;
  const trimmed = typeof rawInput === "string" ? rawInput.trim() : "";
  if (!trimmed) {
    return {
      effectivePrice: safeSpot,
      isCustomLimit: false,
      deltaPct: 0,
      wasTickSnapped: false,
      rawParsed: null,
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return {
      effectivePrice: safeSpot,
      isCustomLimit: false,
      deltaPct: 0,
      wasTickSnapped: false,
      rawParsed: null,
    };
  }

  let effectivePrice: number;
  let wasTickSnapped = false;

  if (isHkex) {
    const snapped = roundToHkexTick(parsed, mode === "trim" ? "up" : "down");
    effectivePrice =
      Number.isFinite(snapped) && snapped > 0 ? snapped : round2(parsed);
    wasTickSnapped = Math.abs(effectivePrice - parsed) > 1e-6;
  } else {
    effectivePrice = round2(parsed);
    wasTickSnapped = false;
  }

  if (!Number.isFinite(effectivePrice) || effectivePrice <= 0) {
    return {
      effectivePrice: safeSpot,
      isCustomLimit: false,
      deltaPct: 0,
      wasTickSnapped: false,
      rawParsed: null,
    };
  }

  const deltaPct =
    safeSpot > 0
      ? round2(((effectivePrice - safeSpot) / safeSpot) * 100)
      : 0;

  return {
    effectivePrice,
    isCustomLimit: true,
    deltaPct,
    wasTickSnapped,
    rawParsed: parsed,
  };
}

/**
 * Computes quick idle-cash add preset shares (`+10%`, `+25%`, `+50%` of native idle cash),
 * automatically snapped down to whole HKEX board lots for `.HK` holdings.
 */
export function computeAddCashPresetShares(
  holding: RebalanceHoldingInput,
  idleCashLocal: number,
  pct: number,
  executionPrice?: number,
): number {
  const price =
    typeof executionPrice === "number" &&
    Number.isFinite(executionPrice) &&
    executionPrice > 0
      ? executionPrice
      : typeof holding.spotPrice === "number" &&
          Number.isFinite(holding.spotPrice) &&
          holding.spotPrice > 0
        ? holding.spotPrice
        : 0;
  const cash =
    typeof idleCashLocal === "number" &&
    Number.isFinite(idleCashLocal) &&
    idleCashLocal > 0
      ? idleCashLocal
      : 0;
  if (price <= 0 || cash <= 0 || !Number.isFinite(pct) || pct <= 0) {
    return 0;
  }

  const budgetLocal = cash * pct;
  const rawWholeShares = Math.floor(budgetLocal / price);
  if (rawWholeShares <= 0) return 0;

  const boardLot = resolveEffectiveBoardLot(holding);
  if (boardLot != null) {
    return Math.floor(rawWholeShares / boardLot) * boardLot;
  }
  return rawWholeShares;
}

/**
 * Pure position trim / add & break-even rebalance preview calculator.
 */
export function computeRebalancePreview({
  holding,
  mode,
  actionShares,
  executionPrice,
  totalPortfolioEquityDisplay,
  fxRate,
  displayCurrency,
}: RebalancePreviewInput): RebalancePreviewResult {
  const ticker = normalizePortfolioTicker(holding.ticker);
  const currency: PortfolioCurrency =
    holding.currency === "HKD" || ticker.endsWith(".HK") ? "HKD" : "USD";
  const currencyPrefix: "$" | "HK$" = currency === "HKD" ? "HK$" : "$";
  const displayPrefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";
  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;

  const boardLot = resolveEffectiveBoardLot(holding);
  const currentShares =
    typeof holding.shares === "number" &&
    Number.isFinite(holding.shares) &&
    holding.shares > 0
      ? holding.shares
      : 0;
  const currentAvgCost =
    typeof holding.avgCost === "number" &&
    Number.isFinite(holding.avgCost) &&
    holding.avgCost > 0
      ? holding.avgCost
      : 0;
  const spotPrice =
    typeof holding.spotPrice === "number" &&
    Number.isFinite(holding.spotPrice) &&
    holding.spotPrice > 0
      ? holding.spotPrice
      : currentAvgCost;
  const execPrice =
    typeof executionPrice === "number" &&
    Number.isFinite(executionPrice) &&
    executionPrice > 0
      ? executionPrice
      : spotPrice;

  const currentValueLocal = currentShares * spotPrice;
  const currentValueDisplay = toDisplayAmount(
    currentValueLocal,
    currency,
    displayCurrency,
    safeFx,
  );
  const baseTotalEquityDisplay =
    typeof totalPortfolioEquityDisplay === "number" &&
    Number.isFinite(totalPortfolioEquityDisplay) &&
    totalPortfolioEquityDisplay > 0
      ? totalPortfolioEquityDisplay
      : currentValueDisplay;
  const currentWeightPct =
    baseTotalEquityDisplay > 0
      ? round1(
          Math.min(100, (currentValueDisplay / baseTotalEquityDisplay) * 100),
        )
      : 0;

  const rawRequested =
    typeof actionShares === "number" &&
    Number.isFinite(actionShares) &&
    actionShares > 0
      ? actionShares
      : 0;

  if (mode === "trim") {
    const clampedShares = round2(Math.min(currentShares, rawRequested));
    const cashFreedLocal = round2(clampedShares * execPrice);
    const cashFreedDisplay = round2(
      toDisplayAmount(cashFreedLocal, currency, displayCurrency, safeFx),
    );
    const realizedPnlLocal = round2((execPrice - currentAvgCost) * clampedShares);
    const realizedPnlDisplay = round2(
      toDisplayAmount(realizedPnlLocal, currency, displayCurrency, safeFx),
    );
    const remainingShares = round2(Math.max(0, currentShares - clampedShares));
    const effectiveBreakEvenPrice =
      remainingShares > 0
        ? round2(
            Math.max(
              0,
              (currentAvgCost * currentShares - cashFreedLocal) /
                remainingShares,
            ),
          )
        : null;
    const isHouseMoney =
      remainingShares > 0 &&
      clampedShares > 0 &&
      effectiveBreakEvenPrice !== null &&
      effectiveBreakEvenPrice <= FLOAT_EPSILON;

    const newPositionValueLocal = round2(remainingShares * execPrice);
    const newPositionValueDisplay = round2(
      toDisplayAmount(newPositionValueLocal, currency, displayCurrency, safeFx),
    );
    const denomEquity = Math.max(baseTotalEquityDisplay, newPositionValueDisplay);
    const newWeightPct =
      denomEquity > 0
        ? round1((newPositionValueDisplay / denomEquity) * 100)
        : 0;
    const breakEvenMovePct =
      spotPrice > 0 && effectiveBreakEvenPrice !== null
        ? round2(((effectiveBreakEvenPrice - spotPrice) / spotPrice) * 100)
        : 0;
    const boardLots =
      boardLot != null ? Math.floor(clampedShares / boardLot) : null;

    return {
      mode: "trim",
      ticker,
      currency,
      currencyPrefix,
      displayCurrency,
      displayPrefix,
      boardLot,
      actionShares: clampedShares,
      boardLots,
      wasSnappedToBoardLot: false,
      currentShares,
      currentAvgCost,
      spotPrice,
      executionPrice: execPrice,
      currentWeightPct,
      cashFreedLocal,
      cashFreedDisplay,
      realizedPnlLocal,
      realizedPnlDisplay,
      remainingShares,
      effectiveBreakEvenPrice,
      isHouseMoney,
      cashSpentLocal: 0,
      cashSpentDisplay: 0,
      newShares: remainingShares,
      newAvgCost: currentAvgCost,
      breakEvenMovePct,
      newPositionValueLocal,
      newPositionValueDisplay,
      newWeightPct,
      exceedsConcentrationCap: newWeightPct > REBALANCE_CONCENTRATION_CAP_PCT,
      canApply: clampedShares > 0 && currentShares > 0,
    };
  }

  // "add" mode: snap down to whole HKEX board lots for .HK equities
  const effectiveAddShares =
    boardLot != null
      ? Math.floor(rawRequested / boardLot) * boardLot
      : round2(rawRequested);
  const wasSnappedToBoardLot =
    boardLot != null && Math.abs(effectiveAddShares - rawRequested) > FLOAT_EPSILON;
  const boardLots =
    boardLot != null ? Math.floor(effectiveAddShares / boardLot) : null;

  const cashSpentLocal = round2(effectiveAddShares * execPrice);
  const cashSpentDisplay = round2(
    toDisplayAmount(cashSpentLocal, currency, displayCurrency, safeFx),
  );
  const newShares = round2(currentShares + effectiveAddShares);
  const newAvgCost =
    newShares > 0
      ? round2(
          (currentAvgCost * currentShares + cashSpentLocal) / newShares,
        )
      : currentAvgCost;
  const breakEvenMovePct =
    spotPrice > 0 ? round2(((newAvgCost - spotPrice) / spotPrice) * 100) : 0;

  const newPositionValueLocal = round2(newShares * execPrice);
  const newPositionValueDisplay = round2(
    toDisplayAmount(newPositionValueLocal, currency, displayCurrency, safeFx),
  );
  const denomEquity = Math.max(baseTotalEquityDisplay, newPositionValueDisplay);
  const newWeightPct =
    denomEquity > 0
      ? round1((newPositionValueDisplay / denomEquity) * 100)
      : 0;

  return {
    mode: "add",
    ticker,
    currency,
    currencyPrefix,
    displayCurrency,
    displayPrefix,
    boardLot,
    actionShares: effectiveAddShares,
    boardLots,
    wasSnappedToBoardLot,
    currentShares,
    currentAvgCost,
    spotPrice,
    executionPrice: execPrice,
    currentWeightPct,
    cashFreedLocal: 0,
    cashFreedDisplay: 0,
    realizedPnlLocal: 0,
    realizedPnlDisplay: 0,
    remainingShares: newShares,
    effectiveBreakEvenPrice: newAvgCost,
    isHouseMoney: false,
    cashSpentLocal,
    cashSpentDisplay,
    newShares,
    newAvgCost,
    breakEvenMovePct,
    newPositionValueLocal,
    newPositionValueDisplay,
    newWeightPct,
    exceedsConcentrationCap: newWeightPct > REBALANCE_CONCENTRATION_CAP_PCT,
    canApply: effectiveAddShares > 0,
  };
}

function fmtPrice(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const rounded = round2(Math.abs(value));
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.005;
  return `${prefix}${rounded.toLocaleString("en-US", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const rounded = round2(value);
  if (rounded === 0) return `${prefix}0.00`;
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${prefix}${Math.abs(rounded).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedCompactMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const rounded = round2(value);
  if (rounded === 0) return `${prefix}0.00`;
  const sign = rounded > 0 ? "+" : "-";
  const abs = Math.abs(rounded);
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.005;
  return `${sign}${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtHkexOrderPrice(
  price: number,
  prefix: "$" | "HK$",
  tickSize: number,
): string {
  if (!Number.isFinite(price)) return `${prefix}0.00`;
  const scaledTick = Math.round(tickSize * 1000);
  const decimals = scaledTick % 10 !== 0 ? 3 : 2;
  return `${prefix}${price.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function formatLotAwareShares(shares: number, boardLot: number | null): string {
  const base = `${fmtShares(shares)} sh`;
  if (boardLot == null || boardLot <= 0 || shares <= FLOAT_EPSILON) {
    return base;
  }
  const exactLots = shares / boardLot;
  const roundedLots = Math.round(exactLots);
  if (roundedLots >= 1 && Math.abs(exactLots - roundedLots) < 1e-6) {
    return `${base} (${roundedLots} ${roundedLots === 1 ? "lot" : "lots"})`;
  }
  return `${base} (odd lot)`;
}

/**
 * Pure 1-click target-weight share solver.
 *
 * Solves how many shares to `add` or `trim` so a holding reaches `targetWeightPct`
 * of total portfolio equity, snapping automatically to authentic HKEX board lots:
 * - When trimming (e.g. down to single-name cap), snaps UP enough lots to land at
 *   or below the target weight without exceeding `currentShares`.
 * - When adding, snaps DOWN to valid board lots (or whole US shares) so the trade
 *   never overshoots the target weight.
 */
export function solveRebalanceForTargetWeight({
  currentShares,
  executionPrice,
  currentPositionValueDisplay,
  totalEquityDisplay,
  targetWeightPct,
  boardLotSize,
  fxRate,
  holdingCurrency,
  displayCurrency,
}: TargetWeightSolveInput): TargetWeightSolveResult {
  const safeCurrentShares =
    typeof currentShares === "number" &&
    Number.isFinite(currentShares) &&
    currentShares > 0
      ? currentShares
      : 0;
  const safePrice =
    typeof executionPrice === "number" &&
    Number.isFinite(executionPrice) &&
    executionPrice > 0
      ? executionPrice
      : 0;
  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;
  const safeBoardLot =
    typeof boardLotSize === "number" &&
    Number.isFinite(boardLotSize) &&
    boardLotSize > 0
      ? Math.floor(boardLotSize)
      : null;
  const safeTotalEquity =
    typeof totalEquityDisplay === "number" &&
    Number.isFinite(totalEquityDisplay) &&
    totalEquityDisplay > 0
      ? totalEquityDisplay
      : 0;
  const clampedTargetWeight =
    typeof targetWeightPct === "number" && Number.isFinite(targetWeightPct)
      ? Math.min(100, Math.max(0, targetWeightPct))
      : 0;

  if (safePrice <= 0 || safeTotalEquity <= 0) {
    return {
      mode: "trim",
      deltaShares: 0,
      resultingWeightPct: 0,
      alreadyAtTarget: true,
    };
  }

  const priceDisplay = toDisplayAmount(
    safePrice,
    holdingCurrency,
    displayCurrency,
    safeFx,
  );
  if (priceDisplay <= 0) {
    return {
      mode: "trim",
      deltaShares: 0,
      resultingWeightPct: 0,
      alreadyAtTarget: true,
    };
  }

  const currentValDisplay =
    typeof currentPositionValueDisplay === "number" &&
    Number.isFinite(currentPositionValueDisplay) &&
    currentPositionValueDisplay >= 0
      ? currentPositionValueDisplay
      : safeCurrentShares * priceDisplay;

  const currentWeightExact = (currentValDisplay / safeTotalEquity) * 100;
  const currentWeightRounded = round1(
    Math.min(100, Math.max(0, currentWeightExact)),
  );

  if (clampedTargetWeight <= FLOAT_EPSILON) {
    if (safeCurrentShares <= FLOAT_EPSILON) {
      return {
        mode: "trim",
        deltaShares: 0,
        resultingWeightPct: 0,
        alreadyAtTarget: true,
      };
    }
    return {
      mode: "trim",
      deltaShares: round2(safeCurrentShares),
      resultingWeightPct: 0,
      alreadyAtTarget: false,
    };
  }

  const targetValDisplay = safeTotalEquity * (clampedTargetWeight / 100);
  const deltaValDisplay = targetValDisplay - currentValDisplay;

  if (
    Math.abs(deltaValDisplay) <= FLOAT_EPSILON ||
    Math.abs(currentWeightExact - clampedTargetWeight) < 0.05
  ) {
    return {
      mode: deltaValDisplay < 0 ? "trim" : "add",
      deltaShares: 0,
      resultingWeightPct: currentWeightRounded,
      alreadyAtTarget: true,
    };
  }

  // TRIM path: position currently exceeds target weight
  if (deltaValDisplay < 0) {
    if (safeCurrentShares <= FLOAT_EPSILON) {
      return {
        mode: "trim",
        deltaShares: 0,
        resultingWeightPct: 0,
        alreadyAtTarget: true,
      };
    }

    const rawTrimShares = Math.abs(deltaValDisplay) / priceDisplay;
    let deltaShares: number;

    if (safeBoardLot != null) {
      const neededLots = Math.ceil(
        Math.max(0, rawTrimShares - 1e-6) / safeBoardLot,
      );
      deltaShares = round2(
        Math.min(safeCurrentShares, neededLots * safeBoardLot),
      );
    } else if (safeCurrentShares >= 1) {
      const wholeTrimShares = Math.ceil(Math.max(0, rawTrimShares - 1e-6));
      deltaShares = round2(Math.min(safeCurrentShares, wholeTrimShares));
    } else {
      deltaShares = round2(Math.min(safeCurrentShares, rawTrimShares));
    }

    if (deltaShares <= FLOAT_EPSILON) {
      return {
        mode: "trim",
        deltaShares: 0,
        resultingWeightPct: currentWeightRounded,
        alreadyAtTarget: true,
      };
    }

    const postValDisplay =
      deltaShares >= safeCurrentShares - FLOAT_EPSILON
        ? 0
        : Math.max(0, currentValDisplay - deltaShares * priceDisplay);
    const denomEquity = Math.max(safeTotalEquity, postValDisplay);
    const resultingWeightPct =
      denomEquity > 0 ? round1((postValDisplay / denomEquity) * 100) : 0;

    return {
      mode: "trim",
      deltaShares,
      resultingWeightPct,
      alreadyAtTarget: false,
    };
  }

  // ADD path: position currently sits below target weight
  const rawAddShares = deltaValDisplay / priceDisplay;
  let deltaShares: number;

  if (safeBoardLot != null) {
    const addLots = Math.floor((rawAddShares + 1e-6) / safeBoardLot);
    deltaShares = addLots * safeBoardLot;
  } else {
    deltaShares = Math.floor(rawAddShares + 1e-6);
  }

  if (deltaShares <= FLOAT_EPSILON) {
    return {
      mode: "add",
      deltaShares: 0,
      resultingWeightPct: currentWeightRounded,
      alreadyAtTarget: true,
    };
  }

  const postValDisplay = currentValDisplay + deltaShares * priceDisplay;
  const denomEquity = Math.max(safeTotalEquity, postValDisplay);
  const resultingWeightPct =
    denomEquity > 0 ? round1((postValDisplay / denomEquity) * 100) : 0;

  return {
    mode: "add",
    deltaShares,
    resultingWeightPct,
    alreadyAtTarget: false,
  };
}

/**
 * Builds a crisp 3-line Futu / Moomoo / IBKR broker-ready rebalance order ticket
 * with official HKEX Rule 501 price-tick snapping, board-lot sizing, post-trade
 * blended avg cost / realized P&L, and 1-way broker / stamp duty fee breakdown.
 */
export function buildRebalanceBrokerOrderTicket({
  ticker,
  mode,
  deltaShares,
  executionPrice,
  currency,
  boardLotSize,
  postTradeShares,
  newAvgCost,
  realizedPnlLocal,
  newWeightPct,
  brokerLabel,
  estimatedFeeLocal,
  stampDutyOneWay,
  isCustomLimit = false,
  hideMoney = false,
}: RebalanceBrokerOrderTicketInput): string {
  const sym = normalizePortfolioTicker(ticker) || ticker.trim().toUpperCase();
  const isHkex = currency === "HKD" || sym.endsWith(".HK");
  const prefix: "$" | "HK$" = currency === "HKD" ? "HK$" : "$";
  const maskMoney = Boolean(hideMoney);

  const resolvedBoardLot =
    boardLotSize === undefined
      ? isHkex
        ? (getHkexBoardLotSize(sym) ?? 100)
        : null
      : typeof boardLotSize === "number" &&
          Number.isFinite(boardLotSize) &&
          boardLotSize > 0
        ? Math.floor(boardLotSize)
        : null;

  const safeDeltaShares =
    typeof deltaShares === "number" &&
    Number.isFinite(deltaShares) &&
    deltaShares > 0
      ? round2(deltaShares)
      : 0;
  const safePostShares =
    typeof postTradeShares === "number" &&
    Number.isFinite(postTradeShares) &&
    postTradeShares > 0
      ? round2(postTradeShares)
      : 0;
  const safeExecPrice =
    typeof executionPrice === "number" &&
    Number.isFinite(executionPrice) &&
    executionPrice > 0
      ? executionPrice
      : 0;
  const safeNewWeightPct =
    typeof newWeightPct === "number" && Number.isFinite(newWeightPct)
      ? round1(Math.max(0, newWeightPct))
      : 0;

  const actionLabel = mode === "add" ? "BUY (ADD)" : "SELL (TRIM)";
  const orderQtyText = formatLotAwareShares(safeDeltaShares, resolvedBoardLot);

  let effectiveOrderPrice = safeExecPrice;
  let priceSegment: string;
  if (isHkex && safeExecPrice > 0) {
    const snappedPrice = roundToHkexTick(safeExecPrice, "nearest");
    const tickSize = getHkexTickSize(snappedPrice);
    effectiveOrderPrice = snappedPrice;
    priceSegment = `${fmtHkexOrderPrice(snappedPrice, prefix, tickSize)} (HKEX tick ${formatHkexTickSize(tickSize)})`;
  } else {
    priceSegment = fmtPrice(safeExecPrice, prefix);
  }

  const line1 = isCustomLimit
    ? `${actionLabel} ${sym} · ${orderQtyText} · Limit @ ${priceSegment}`
    : `${actionLabel} ${sym} · ${orderQtyText} @ ${priceSegment}`;

  let line2: string;
  if (mode === "add") {
    const postQtyText = formatLotAwareShares(safePostShares, resolvedBoardLot);
    const safeAvg =
      typeof newAvgCost === "number" &&
      Number.isFinite(newAvgCost) &&
      newAvgCost > 0
        ? newAvgCost
        : effectiveOrderPrice;
    line2 = `POST-TRADE: ${postQtyText} · New Avg Cost ${fmtPrice(safeAvg, prefix)} · New Weight ${safeNewWeightPct.toFixed(1)}%`;
  } else {
    const postQtyBase =
      safePostShares > FLOAT_EPSILON &&
      resolvedBoardLot != null &&
      Math.abs(
        safePostShares / resolvedBoardLot -
          Math.round(safePostShares / resolvedBoardLot),
      ) < 1e-6 &&
      safePostShares >= resolvedBoardLot
        ? formatLotAwareShares(safePostShares, resolvedBoardLot)
        : `${fmtShares(safePostShares)} sh`;
    const safeRealized =
      typeof realizedPnlLocal === "number" && Number.isFinite(realizedPnlLocal)
        ? realizedPnlLocal
        : 0;
    const realizedPnlText = maskMoney
      ? TICKET_HIDDEN_MONEY
      : fmtSignedCompactMoney(safeRealized, prefix);
    line2 = `POST-TRADE: ${postQtyBase} remaining · Realized P&L ${realizedPnlText} · New Weight ${safeNewWeightPct.toFixed(1)}%`;
  }

  const brokerText =
    brokerLabel && brokerLabel.trim().length > 0
      ? brokerLabel.trim()
      : "Futu / Moomoo";
  const orderValue = round2(safeDeltaShares * effectiveOrderPrice);
  const hasFee =
    typeof estimatedFeeLocal === "number" &&
    Number.isFinite(estimatedFeeLocal) &&
    estimatedFeeLocal > 0;

  let line3: string;
  if (hasFee) {
    const feeText = maskMoney
      ? TICKET_HIDDEN_MONEY
      : fmtPrice(estimatedFeeLocal as number, prefix);
    if (isHkex) {
      const hasStampAmount =
        typeof stampDutyOneWay === "number" &&
        Number.isFinite(stampDutyOneWay) &&
        stampDutyOneWay > 0;
      const stampSuffix = hasStampAmount
        ? ` (incl. HKEX 0.10% stamp duty ${maskMoney ? TICKET_HIDDEN_MONEY : fmtMoney(stampDutyOneWay as number, prefix)})`
        : " (incl. HKEX 0.10% stamp duty)";
      line3 = `BROKER: ${brokerText} · Est. Fees ${feeText}${stampSuffix}`;
    } else {
      const orderValueText = maskMoney
        ? TICKET_HIDDEN_MONEY
        : fmtMoney(orderValue, prefix);
      line3 = `BROKER: ${brokerText} · Est. Fees ${feeText} · Order Value ${orderValueText}`;
    }
  } else {
    const orderValueText = maskMoney
      ? TICKET_HIDDEN_MONEY
      : fmtMoney(orderValue, prefix);
    line3 = `BROKER: ${brokerText} · Order Value ${orderValueText}`;
  }

  return `${line1}\n${line2}\n${line3}`;
}

/**
 * Builds a concise `<= 200`-char private ticker notebook summary for a simulated
 * Trim / Add ticket (respecting `hideMoney` by omitting raw dollar cash & P&L totals).
 */
export function buildRebalanceNoteSummary({
  ticker,
  mode,
  actionShares,
  executionPrice,
  currency,
  boardLotSize,
  currentWeightPct,
  newWeightPct,
  cashDeltaLocal,
  realizedPnlLocal,
  effectiveBreakEvenPrice,
  isHouseMoney = false,
  newAvgCost,
  remainingShares,
  isCustomLimit = false,
  hideMoney = false,
}: RebalanceNoteSummaryInput): string {
  const sym = normalizePortfolioTicker(ticker) || ticker.trim().toUpperCase();
  const isHkex = currency === "HKD" || sym.endsWith(".HK");
  const prefix: "$" | "HK$" = currency === "HKD" ? "HK$" : "$";
  const maskMoney = Boolean(hideMoney);

  const resolvedBoardLot =
    boardLotSize === undefined
      ? isHkex
        ? (getHkexBoardLotSize(sym) ?? 100)
        : null
      : typeof boardLotSize === "number" &&
          Number.isFinite(boardLotSize) &&
          boardLotSize > 0
        ? Math.floor(boardLotSize)
        : null;

  const safeActionShares =
    typeof actionShares === "number" &&
    Number.isFinite(actionShares) &&
    actionShares > 0
      ? round2(actionShares)
      : 0;
  const safePrice =
    typeof executionPrice === "number" &&
    Number.isFinite(executionPrice) &&
    executionPrice > 0
      ? executionPrice
      : 0;
  const safeCurrentWeight =
    typeof currentWeightPct === "number" && Number.isFinite(currentWeightPct)
      ? round1(Math.max(0, currentWeightPct))
      : 0;
  const safeNewWeight =
    typeof newWeightPct === "number" && Number.isFinite(newWeightPct)
      ? round1(Math.max(0, newWeightPct))
      : 0;

  const modeLabel = mode === "add" ? "Add" : "Trim";
  const qtyText = formatLotAwareShares(safeActionShares, resolvedBoardLot);
  const priceMarker = isCustomLimit ? "Limit @ " : "@ ";
  const parts: string[] = [
    `${modeLabel} ${sym} ${qtyText} ${priceMarker}${fmtPrice(safePrice, prefix)} (was ${safeCurrentWeight.toFixed(1)}% -> ${safeNewWeight.toFixed(1)}%)`,
  ];

  if (mode === "trim") {
    if (isHouseMoney) {
      parts.push("House Money");
    } else if (
      typeof remainingShares === "number" &&
      Number.isFinite(remainingShares) &&
      remainingShares <= FLOAT_EPSILON
    ) {
      parts.push("Full exit");
    }

    if (
      !maskMoney &&
      typeof realizedPnlLocal === "number" &&
      Number.isFinite(realizedPnlLocal)
    ) {
      parts.push(`Realized ${fmtSignedCompactMoney(realizedPnlLocal, prefix)}`);
    }

    if (
      !maskMoney &&
      typeof cashDeltaLocal === "number" &&
      Number.isFinite(cashDeltaLocal) &&
      cashDeltaLocal > FLOAT_EPSILON
    ) {
      parts.push(`Cash +${fmtMoney(cashDeltaLocal, prefix)}`);
    }

    if (
      !isHouseMoney &&
      typeof effectiveBreakEvenPrice === "number" &&
      Number.isFinite(effectiveBreakEvenPrice) &&
      effectiveBreakEvenPrice > 0
    ) {
      parts.push(`Net BE ${fmtPrice(effectiveBreakEvenPrice, prefix)}`);
    }
  } else {
    const safeNewAvg =
      typeof newAvgCost === "number" &&
      Number.isFinite(newAvgCost) &&
      newAvgCost > 0
        ? newAvgCost
        : safePrice;
    parts.push(`New avg ${fmtPrice(safeNewAvg, prefix)}`);

    if (
      !maskMoney &&
      typeof cashDeltaLocal === "number" &&
      Number.isFinite(cashDeltaLocal) &&
      Math.abs(cashDeltaLocal) > FLOAT_EPSILON
    ) {
      parts.push(`Cash -${fmtMoney(Math.abs(cashDeltaLocal), prefix)}`);
    }
  }

  const singleLine = parts.join(" · ").replace(/[\r\n]+/g, " ").trim();
  if (singleLine.length <= TICKER_NOTE_MAX_LENGTH) {
    return singleLine;
  }
  return singleLine.slice(0, TICKER_NOTE_MAX_LENGTH).trim();
}

/**
 * Builds a deterministic, HKEX Rule 501 tick-snapped, privacy-safe limit alert
 * payload from a simulated Trim / Add rebalance preview.
 *
 * - HKEX Trim snaps up to the next valid SEHK Rule 501 spread tick (`target` / `above`).
 * - HKEX Add snaps down to the valid SEHK Rule 501 spread tick (`entry` / `below`).
 * - US equities round cleanly to 2 decimal places.
 * - Label intentionally contains zero dollar or notional amounts (safe under `Hide $`).
 */
export function buildRebalanceAlertPayload(
  sim: RebalanceAlertPreviewInput | null,
): RebalanceAlertPayload | null {
  if (!sim) return null;
  const ticker =
    normalizePortfolioTicker(sim.ticker) || sim.ticker.trim().toUpperCase();
  if (!ticker) return null;
  if (sim.canApply === false) return null;
  if (!Number.isFinite(sim.actionShares) || sim.actionShares <= 0) {
    return null;
  }
  const rawPrice =
    typeof sim.executionPrice === "number" &&
    Number.isFinite(sim.executionPrice) &&
    sim.executionPrice > 0
      ? sim.executionPrice
      : sim.spotPrice;
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) {
    return null;
  }

  const isHkex = sim.currency === "HKD" || ticker.endsWith(".HK");
  const currencyPrefix: "HK$" | "$" = isHkex ? "HK$" : "$";
  const snappedHkex = isHkex
    ? roundToHkexTick(rawPrice, sim.mode === "trim" ? "up" : "down")
    : 0;
  const price = isHkex
    ? Number.isFinite(snappedHkex) && snappedHkex > 0
      ? snappedHkex
      : round2(rawPrice)
    : round2(rawPrice);

  if (!Number.isFinite(price) || price <= 0) {
    return null;
  }

  const safeAfterWeightPct = Number.isFinite(sim.newWeightPct)
    ? Math.max(0, sim.newWeightPct)
    : 0;
  const formattedShares = sim.actionShares.toLocaleString("en-US");
  const actionPhrase = sim.isCustomLimit
    ? sim.mode === "trim"
      ? "Rebalance Limit Trim"
      : "Rebalance Limit Add"
    : sim.mode === "trim"
      ? "Rebalance Trim"
      : "Rebalance Add";

  if (sim.mode === "trim") {
    return {
      ticker,
      currencyPrefix,
      kind: "target",
      direction: "above",
      price,
      label: `${actionPhrase} ${formattedShares} sh (target ${safeAfterWeightPct.toFixed(1)}% wt)`,
    };
  }

  return {
    ticker,
    currencyPrefix,
    kind: "entry",
    direction: "below",
    price,
    label: `${actionPhrase} ${formattedShares} sh (target ${safeAfterWeightPct.toFixed(1)}% wt)`,
  };
}

function fmtSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const rounded = round1(value);
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function fmtShares(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = round2(Math.max(0, value));
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.005;
  return rounded.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: isWhole ? 0 : 2,
  });
}

function signedColor(value: number): string {
  if (value > 0.005) return "var(--al-green-fg)";
  if (value < -0.005) return "var(--al-red-fg)";
  return "var(--al-on-surface-muted)";
}

function pickInitialAddShares(
  holding: RebalanceHoldingInput,
  idleCashUsd: number,
  idleCashHkd: number,
): number {
  const localCash = holding.currency === "HKD" ? idleCashHkd : idleCashUsd;
  const at25 = computeAddCashPresetShares(holding, localCash, 0.25);
  if (at25 > 0) return at25;
  const at50 = computeAddCashPresetShares(holding, localCash, 0.5);
  if (at50 > 0) return at50;
  const lot = resolveEffectiveBoardLot(holding);
  return lot ?? (holding.spotPrice > 0 ? 1 : 0);
}

export function PortfolioRebalanceCard({
  holdings,
  idleCashUsd,
  idleCashHkd,
  totalPortfolioEquityDisplay,
  fxRate,
  displayCurrency,
  concentrationCapPct,
  onApplyRebalance,
  undoSummary,
  onUndoRebalance,
  focusCommand,
}: PortfolioRebalanceCardProps) {
  const riskProfile = usePersonalRiskProfile();
  const brokerFeeProfile = resolveBrokerFeeProfile(riskProfile.preferredBroker);
  const brokerFeeLabel = getBrokerFeeProfileLabel(brokerFeeProfile);
  const effectiveCapPct =
    typeof concentrationCapPct === "number" &&
    Number.isFinite(concentrationCapPct) &&
    concentrationCapPct > 0
      ? Math.min(100, concentrationCapPct)
      : typeof riskProfile.maxSingleNameCapPct === "number" &&
          Number.isFinite(riskProfile.maxSingleNameCapPct) &&
          riskProfile.maxSingleNameCapPct > 0
        ? riskProfile.maxSingleNameCapPct
        : REBALANCE_CONCENTRATION_CAP_PCT;

  const limitPriceInputId = useId();
  const [holdingMarketFilter, setHoldingMarketFilter] =
    useState<RebalanceHoldingMarketFilter>("all");
  const [selectedTicker, setSelectedTicker] = useState<string>(() =>
    holdings[0] ? normalizePortfolioTicker(holdings[0].ticker) : "",
  );
  const [mode, setMode] = useState<RebalanceMode>("trim");
  const [sharesInput, setSharesInput] = useState<string>(() =>
    holdings[0] ? String(computeTrimPresetShares(holdings[0], 0.25)) : "0",
  );
  const [limitPriceDraft, setLimitPriceDraft] = useState<{
    ticker: string;
    value: string;
  } | null>(null);
  const [activeTargetPreset, setActiveTargetPreset] =
    useState<TargetWeightPresetId | null>(null);
  const [hideMoney, setHideMoney] = useState(false);
  const [orderCopied, setOrderCopied] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const [alertArmed, setAlertArmed] = useState(false);
  const [lastFocusSeq, setLastFocusSeq] = useState<number | null>(null);
  const [highlightedFocusSeq, setHighlightedFocusSeq] = useState<
    number | null
  >(null);
  const [localUndoSummary, setLocalUndoSummary] = useState<string | null>(null);
  const localUndoTimerRef = useRef<number | null>(null);
  const copyOrderTimerRef = useRef<number | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);
  const armTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  if (focusCommand && focusCommand.seq !== lastFocusSeq) {
    setLastFocusSeq(focusCommand.seq);
    const normalizedTarget = normalizePortfolioTicker(focusCommand.ticker);
    const lowerTarget = focusCommand.ticker.trim().toLowerCase();
    const matchedHolding = holdings.find((h) => {
      const normalizedRow = normalizePortfolioTicker(h.ticker);
      return (
        (normalizedTarget !== "" && normalizedRow === normalizedTarget) ||
        h.ticker.trim().toLowerCase() === lowerTarget
      );
    });
    const fallbackHolding =
      holdings.find(
        (h) => normalizePortfolioTicker(h.ticker) === selectedTicker,
      ) ??
      holdings[0] ??
      null;
    const targetHolding = matchedHolding ?? fallbackHolding;

    if (matchedHolding) {
      setSelectedTicker(normalizePortfolioTicker(matchedHolding.ticker));
      const targetIsHk = isHkexHolding(matchedHolding);
      if (
        (holdingMarketFilter === "hk" && !targetIsHk) ||
        (holdingMarketFilter === "us" && targetIsHk)
      ) {
        setHoldingMarketFilter("all");
      }
    }
    setMode(focusCommand.mode);
    setLimitPriceDraft(null);
    setActiveTargetPreset(null);
    setAlertArmed(false);
    if (targetHolding) {
      const nextShares =
        focusCommand.mode === "trim"
          ? computeTrimPresetShares(targetHolding, 0.25)
          : pickInitialAddShares(targetHolding, idleCashUsd, idleCashHkd);
      setSharesInput(String(nextShares));
    }
    setHighlightedFocusSeq(focusCommand.seq);
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (localUndoTimerRef.current !== null) {
        window.clearTimeout(localUndoTimerRef.current);
        localUndoTimerRef.current = null;
      }
      if (copyOrderTimerRef.current !== null) {
        window.clearTimeout(copyOrderTimerRef.current);
        copyOrderTimerRef.current = null;
      }
      if (saveNoteTimerRef.current !== null) {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
      if (armTimerRef.current !== null) {
        window.clearTimeout(armTimerRef.current);
        armTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (highlightedFocusSeq === null) return;
    const timerId = window.setTimeout(() => {
      if (mountedRef.current) {
        setHighlightedFocusSeq((prev) =>
          prev === highlightedFocusSeq ? null : prev,
        );
      }
    }, REBALANCE_FOCUS_HIGHLIGHT_MS);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [highlightedFocusSeq]);

  const hkHoldingsCount = useMemo(
    () => holdings.filter((h) => isHkexHolding(h)).length,
    [holdings],
  );
  const usHoldingsCount = holdings.length - hkHoldingsCount;
  const hasDualMarketHoldings = hkHoldingsCount > 0 && usHoldingsCount > 0;
  const effectiveHoldingMarket: RebalanceHoldingMarketFilter =
    hasDualMarketHoldings ? holdingMarketFilter : "all";

  const visibleHoldings = useMemo(
    () => filterRebalanceHoldingsByMarket(holdings, effectiveHoldingMarket),
    [holdings, effectiveHoldingMarket],
  );

  const activeHolding = useMemo(() => {
    if (holdings.length === 0) return null;
    const pool = visibleHoldings.length > 0 ? visibleHoldings : holdings;
    const match = pool.find(
      (h) => normalizePortfolioTicker(h.ticker) === selectedTicker,
    );
    return match ?? pool[0] ?? holdings[0];
  }, [holdings, visibleHoldings, selectedTicker]);

  const activeHoldingSym = activeHolding
    ? normalizePortfolioTicker(activeHolding.ticker)
    : "";

  const activeSpotPrice = useMemo(() => {
    if (!activeHolding) return 0;
    if (
      typeof activeHolding.spotPrice === "number" &&
      Number.isFinite(activeHolding.spotPrice) &&
      activeHolding.spotPrice > 0
    ) {
      return activeHolding.spotPrice;
    }
    return typeof activeHolding.avgCost === "number" &&
      Number.isFinite(activeHolding.avgCost) &&
      activeHolding.avgCost > 0
      ? activeHolding.avgCost
      : 0;
  }, [activeHolding]);

  const activeIsHkex = useMemo(
    () => (activeHolding ? isHkexHolding(activeHolding) : false),
    [activeHolding],
  );

  const limitPriceInput =
    limitPriceDraft && limitPriceDraft.ticker === activeHoldingSym
      ? limitPriceDraft.value
      : "";

  const resolvedLimit = useMemo(
    () =>
      resolveRebalanceLimitPrice(
        limitPriceInput,
        activeSpotPrice,
        activeIsHkex,
        mode,
      ),
    [limitPriceInput, activeSpotPrice, activeIsHkex, mode],
  );

  const effectiveExecutionPrice = resolvedLimit.effectivePrice;

  const activeUndoSummary =
    undoSummary !== undefined ? undoSummary : localUndoSummary;

  const parsedShares = useMemo(() => {
    const cleaned = sharesInput.trim();
    if (!cleaned) return 0;
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }, [sharesInput]);

  const preview = useMemo(() => {
    if (!activeHolding) return null;
    return computeRebalancePreview({
      holding: activeHolding,
      mode,
      actionShares: parsedShares,
      executionPrice: effectiveExecutionPrice,
      totalPortfolioEquityDisplay,
      fxRate,
      displayCurrency,
    });
  }, [
    activeHolding,
    mode,
    parsedShares,
    effectiveExecutionPrice,
    totalPortfolioEquityDisplay,
    fxRate,
    displayCurrency,
  ]);

  const oneWayFee = useMemo(() => {
    if (!preview || !preview.canApply || preview.actionShares <= 0) {
      return null;
    }
    return computeTradeFeeEstimate({
      market: preview.currency === "HKD" ? "HKEX" : "US",
      notional: preview.actionShares * preview.executionPrice,
      shares: preview.actionShares,
      broker: brokerFeeProfile,
      sideCount: 1,
    });
  }, [preview, brokerFeeProfile]);

  const alertPayload = useMemo(
    () =>
      preview
        ? buildRebalanceAlertPayload({
            ...preview,
            executionPrice: effectiveExecutionPrice,
            isCustomLimit: resolvedLimit.isCustomLimit,
          })
        : null,
    [preview, effectiveExecutionPrice, resolvedLimit.isCustomLimit],
  );

  if (!activeHolding && !activeUndoSummary) {
    return null;
  }

  function clearLocalUndoTimer() {
    if (localUndoTimerRef.current !== null) {
      window.clearTimeout(localUndoTimerRef.current);
      localUndoTimerRef.current = null;
    }
  }

  function handleUndoClick() {
    clearLocalUndoTimer();
    if (undoSummary === undefined) {
      setLocalUndoSummary(null);
    }
    onUndoRebalance?.();
    playDeskSound("tick");
  }

  // If the user trimmed 100% of their only holding, still keep the 5-second Undo banner reachable.
  if (!activeHolding || !preview) {
    return (
      <section
        data-testid="portfolio-rebalance-card"
        aria-label="Position Trim & Add Rebalance Simulator"
        className="al-print-hide print:hidden min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs"
      >
        {activeUndoSummary && (
          <div
            data-testid="rebalance-undo-banner"
            role="status"
            className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-50 dark:bg-[#1e293b] px-3.5 py-2.5 text-xs"
            style={{
              borderColor:
                "color-mix(in srgb, var(--al-bullish) 34%, var(--al-outline))",
            }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <CheckCircle2
                className="size-4 shrink-0"
                style={{ color: "var(--al-green-fg)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words font-medium text-[var(--al-on-surface)]">
                {activeUndoSummary}
              </span>
            </div>
            <button
              type="button"
              data-testid="rebalance-undo-btn"
              onClick={handleUndoClick}
              className="al-chip-btn shrink-0 whitespace-nowrap px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Undo</span>
            </button>
          </div>
        )}
      </section>
    );
  }

  const activeSym = normalizePortfolioTicker(activeHolding.ticker);
  const availableIdleCashLocal =
    preview.currency === "HKD"
      ? Math.max(0, idleCashHkd)
      : Math.max(0, idleCashUsd);
  const exceedsIdleCash =
    mode === "add" &&
    preview.cashSpentLocal > availableIdleCashLocal + FLOAT_EPSILON;
  const hkexTotalLots =
    preview.boardLot != null
      ? Math.floor(preview.currentShares / preview.boardLot)
      : null;

  function clearSaveNoteFeedback() {
    if (saveNoteTimerRef.current !== null) {
      window.clearTimeout(saveNoteTimerRef.current);
      saveNoteTimerRef.current = null;
    }
    setNoteSaved(false);
  }

  function clearArmAlertFeedback() {
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
    setAlertArmed(false);
  }

  function handleTogglePrivacyMask() {
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }

  function handleSelectHoldingMarket(nextMarket: RebalanceHoldingMarketFilter) {
    if (nextMarket === effectiveHoldingMarket) return;
    const nextVisible = filterRebalanceHoldingsByMarket(holdings, nextMarket);
    setHoldingMarketFilter(nextMarket);
    const activeStillVisible = nextVisible.some(
      (holding) => normalizePortfolioTicker(holding.ticker) === activeSym,
    );
    if (!activeStillVisible && nextVisible[0]) {
      const nextHolding = nextVisible[0];
      setSelectedTicker(normalizePortfolioTicker(nextHolding.ticker));
      setLimitPriceDraft(null);
      setActiveTargetPreset(null);
      clearSaveNoteFeedback();
      clearArmAlertFeedback();
      const nextShares =
        mode === "trim"
          ? computeTrimPresetShares(nextHolding, 0.25)
          : pickInitialAddShares(nextHolding, idleCashUsd, idleCashHkd);
      setSharesInput(String(nextShares));
    }
    playDeskSound("tick");
  }

  function handleSelectHolding(holding: RebalanceHoldingInput) {
    const nextSym = normalizePortfolioTicker(holding.ticker);
    if (nextSym === activeSym) return;
    setSelectedTicker(nextSym);
    setLimitPriceDraft(null);
    setActiveTargetPreset(null);
    clearSaveNoteFeedback();
    clearArmAlertFeedback();
    const nextShares =
      mode === "trim"
        ? computeTrimPresetShares(holding, 0.25)
        : pickInitialAddShares(holding, idleCashUsd, idleCashHkd);
    setSharesInput(String(nextShares));
    playDeskSound("tick");
  }

  function handleLimitOffsetPreset(offsetPct: number) {
    const computed = computeOffsetLimitPrice({
      spotPrice: activeSpotPrice,
      offsetPct,
      isHkex: activeIsHkex,
    });
    if (computed === null) return;
    setLimitPriceDraft({
      ticker: activeSym,
      value: formatLimitPriceDraftValue(computed, activeIsHkex),
    });
    setActiveTargetPreset(null);
    clearSaveNoteFeedback();
    clearArmAlertFeedback();
    playDeskSound("tick");
  }

  function handleResetLimitPrice() {
    setLimitPriceDraft(null);
    setActiveTargetPreset(null);
    clearSaveNoteFeedback();
    clearArmAlertFeedback();
    playDeskSound("tick");
  }

  function handleSwitchMode(nextMode: RebalanceMode) {
    if (nextMode === mode || !activeHolding) return;
    setMode(nextMode);
    setActiveTargetPreset(null);
    clearSaveNoteFeedback();
    clearArmAlertFeedback();
    const nextShares =
      nextMode === "trim"
        ? computeTrimPresetShares(activeHolding, 0.25)
        : pickInitialAddShares(activeHolding, idleCashUsd, idleCashHkd);
    setSharesInput(String(nextShares));
    playDeskSound("tick");
  }

  function handleTrimPreset(pct: number) {
    if (!activeHolding) return;
    setActiveTargetPreset(null);
    const nextShares = computeTrimPresetShares(activeHolding, pct);
    setSharesInput(String(nextShares));
    playDeskSound("tick");
  }

  function handleAddCashPreset(pct: number) {
    if (!activeHolding) return;
    setActiveTargetPreset(null);
    const nextShares = computeAddCashPresetShares(
      activeHolding,
      availableIdleCashLocal,
      pct,
      effectiveExecutionPrice,
    );
    setSharesInput(String(nextShares));
    playDeskSound("tick");
  }

  const targetWeightPresets: readonly {
    id: TargetWeightPresetId;
    label: string;
    pct: number;
  }[] = [
    { id: "10", label: "10%", pct: 10 },
    { id: "15", label: "15%", pct: 15 },
    { id: "20", label: "20%", pct: 20 },
    { id: "cap", label: `At Cap (${effectiveCapPct}%)`, pct: effectiveCapPct },
  ];

  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;
  const currentPositionValueDisplay = toDisplayAmount(
    preview.currentShares * preview.executionPrice,
    preview.currency,
    displayCurrency,
    safeFx,
  );
  const effectiveTotalEquityDisplay =
    typeof totalPortfolioEquityDisplay === "number" &&
    Number.isFinite(totalPortfolioEquityDisplay) &&
    totalPortfolioEquityDisplay > 0
      ? totalPortfolioEquityDisplay
      : currentPositionValueDisplay;

  const activeTargetSolution = activeTargetPreset
    ? solveRebalanceForTargetWeight({
        currentShares: preview.currentShares,
        executionPrice: preview.executionPrice,
        currentPositionValueDisplay,
        totalEquityDisplay: effectiveTotalEquityDisplay,
        targetWeightPct:
          targetWeightPresets.find((p) => p.id === activeTargetPreset)?.pct ??
          effectiveCapPct,
        boardLotSize: preview.boardLot,
        fxRate: safeFx,
        holdingCurrency: preview.currency,
        displayCurrency,
      })
    : null;

  function handleTargetWeightPreset(preset: {
    id: TargetWeightPresetId;
    pct: number;
  }) {
    if (!preview) return;
    const solution = solveRebalanceForTargetWeight({
      currentShares: preview.currentShares,
      executionPrice: preview.executionPrice,
      currentPositionValueDisplay,
      totalEquityDisplay: effectiveTotalEquityDisplay,
      targetWeightPct: preset.pct,
      boardLotSize: preview.boardLot,
      fxRate: safeFx,
      holdingCurrency: preview.currency,
      displayCurrency,
    });
    setActiveTargetPreset(preset.id);
    if (solution.mode !== mode) {
      clearArmAlertFeedback();
    }
    setMode(solution.mode);
    setSharesInput(String(solution.deltaShares));
    playDeskSound("tick");
  }

  async function handleCopyBrokerOrder() {
    if (!preview || !preview.canApply || preview.actionShares <= 0) return;

    const ticket = buildRebalanceBrokerOrderTicket({
      ticker: preview.ticker,
      mode: preview.mode,
      deltaShares: preview.actionShares,
      executionPrice: preview.executionPrice,
      currency: preview.currency,
      boardLotSize: preview.boardLot,
      postTradeShares:
        preview.mode === "trim" ? preview.remainingShares : preview.newShares,
      newAvgCost: preview.mode === "add" ? preview.newAvgCost : null,
      realizedPnlLocal:
        preview.mode === "trim" ? preview.realizedPnlLocal : null,
      newWeightPct: preview.newWeightPct,
      brokerLabel: brokerFeeLabel,
      estimatedFeeLocal: oneWayFee ? oneWayFee.oneWayCost : null,
      stampDutyOneWay: oneWayFee ? oneWayFee.stampDutyOneWay : null,
      isCustomLimit: resolvedLimit.isCustomLimit,
      hideMoney,
    });

    playDeskSound("tick");

    let copied = false;
    try {
      copied = await copyTextToClipboard(ticket);
    } catch {
      copied = false;
    }

    if (!mountedRef.current || !copied) return;
    setOrderCopied(true);
    if (copyOrderTimerRef.current !== null) {
      window.clearTimeout(copyOrderTimerRef.current);
    }
    copyOrderTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setOrderCopied(false);
      }
      copyOrderTimerRef.current = null;
    }, REBALANCE_COPY_FEEDBACK_MS);
  }

  function handleSaveTicketToNote() {
    if (!preview || !preview.canApply || preview.actionShares <= 0) return;

    const noteText = buildRebalanceNoteSummary({
      ticker: preview.ticker,
      mode: preview.mode,
      actionShares: preview.actionShares,
      executionPrice: preview.executionPrice,
      currency: preview.currency,
      boardLotSize: preview.boardLot,
      currentWeightPct: preview.currentWeightPct,
      newWeightPct: preview.newWeightPct,
      cashDeltaLocal:
        preview.mode === "trim"
          ? preview.cashFreedLocal
          : preview.cashSpentLocal,
      realizedPnlLocal:
        preview.mode === "trim" ? preview.realizedPnlLocal : null,
      effectiveBreakEvenPrice:
        preview.mode === "trim" ? preview.effectiveBreakEvenPrice : null,
      isHouseMoney: preview.mode === "trim" ? preview.isHouseMoney : false,
      newAvgCost: preview.mode === "add" ? preview.newAvgCost : null,
      remainingShares:
        preview.mode === "trim" ? preview.remainingShares : preview.newShares,
      isCustomLimit: resolvedLimit.isCustomLimit,
      hideMoney,
    });

    const saved = saveTickerNote(preview.ticker, noteText);
    if (!saved) return;

    playDeskSound("complete");
    if (!mountedRef.current) return;
    setNoteSaved(true);
    if (saveNoteTimerRef.current !== null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setNoteSaved(false);
      }
      saveNoteTimerRef.current = null;
    }, REBALANCE_SAVE_NOTE_FEEDBACK_MS);
  }

  function handleArmRebalanceAlert() {
    if (!preview || !alertPayload) return;

    const created = upsertSingleLevelAlert({
      id: `${alertPayload.ticker}:rebalance-${preview.mode}`,
      ticker: alertPayload.ticker,
      currencyPrefix: alertPayload.currencyPrefix,
      kind: alertPayload.kind,
      direction: alertPayload.direction,
      price: alertPayload.price,
      label: alertPayload.label,
      armedSpot: preview.spotPrice,
    });
    if (!created) return;

    playDeskSound("arm");
    if (!mountedRef.current) return;
    setAlertArmed(true);
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
    }
    armTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setAlertArmed(false);
      }
      armTimerRef.current = null;
    }, REBALANCE_ARM_ALERT_FEEDBACK_MS);
  }

  const isAlertArmed = alertArmed && alertPayload !== null;

  function handleApplyClick() {
    if (!activeHolding || !preview || !preview.canApply) return;

    const payload: RebalanceApplyPayload =
      preview.mode === "trim"
        ? {
            mode: "trim",
            holdingId: activeHolding.id,
            ticker: preview.ticker,
            currency: preview.currency,
            actionShares: preview.actionShares,
            previousShares: preview.currentShares,
            previousAvgCost: preview.currentAvgCost,
            newShares: preview.remainingShares,
            newAvgCost: preview.currentAvgCost,
            cashDeltaLocal: preview.cashFreedLocal,
            realizedPnlLocal: preview.realizedPnlLocal,
            spotPrice: preview.executionPrice,
            executionPrice: preview.executionPrice,
            isCustomLimit: resolvedLimit.isCustomLimit,
          }
        : {
            mode: "add",
            holdingId: activeHolding.id,
            ticker: preview.ticker,
            currency: preview.currency,
            actionShares: preview.actionShares,
            previousShares: preview.currentShares,
            previousAvgCost: preview.currentAvgCost,
            newShares: preview.newShares,
            newAvgCost: preview.newAvgCost,
            cashDeltaLocal: -preview.cashSpentLocal,
            realizedPnlLocal: 0,
            spotPrice: preview.executionPrice,
            executionPrice: preview.executionPrice,
            isCustomLimit: resolvedLimit.isCustomLimit,
          };

    onApplyRebalance?.(payload);
    setActiveTargetPreset(null);
    playDeskSound("complete");

    // In uncontrolled/standalone mode, manage the 5-second Undo banner locally.
    if (undoSummary === undefined) {
      const summary =
        payload.mode === "trim"
          ? `Trimmed ${fmtShares(payload.actionShares)} sh ${payload.ticker} · +${hideMoney ? MONEY_MASK : fmtMoney(payload.cashDeltaLocal, preview.currencyPrefix)} idle cash`
          : `Added ${fmtShares(payload.actionShares)} sh ${payload.ticker} · Blended avg ${fmtPrice(payload.newAvgCost, preview.currencyPrefix)}`;
      setLocalUndoSummary(summary);
      clearLocalUndoTimer();
      localUndoTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setLocalUndoSummary(null);
        }
        localUndoTimerRef.current = null;
      }, REBALANCE_UNDO_DURATION_MS);
    }

    // Keep the simulator input coherent after mutation
    if (payload.mode === "trim") {
      if (payload.newShares > 0) {
        const nextPreset = computeTrimPresetShares(
          { ...activeHolding, shares: payload.newShares },
          0.25,
        );
        setSharesInput(String(nextPreset));
      } else {
        const nextHolding =
          visibleHoldings.find(
            (h) => normalizePortfolioTicker(h.ticker) !== preview.ticker,
          ) ??
          holdings.find(
            (h) => normalizePortfolioTicker(h.ticker) !== preview.ticker,
          );
        if (nextHolding) {
          setSelectedTicker(normalizePortfolioTicker(nextHolding.ticker));
          setLimitPriceDraft(null);
          setSharesInput(String(computeTrimPresetShares(nextHolding, 0.25)));
        } else {
          setLimitPriceDraft(null);
          setSharesInput("0");
        }
      }
    }
  }

  const isFocusHighlighted = highlightedFocusSeq !== null;

  return (
    <section
      data-testid="portfolio-rebalance-card"
      aria-label="Position Trim & Add Rebalance Simulator"
      className={cn(
        "al-print-hide print:hidden min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs space-y-4 transition-shadow duration-300",
        isFocusHighlighted && "ring-2 ring-[var(--al-gold)]/55",
      )}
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
            <Scale className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="al-eyebrow">Position Rebalance Simulator</div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)]">
              Trim Profit or Average In Before Committing
            </h2>
            <p
              className="text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Preview net break-even cushion, blended average cost, HKEX board lots, and single-name weight.
            </p>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <div className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-1.5 font-mono text-[11px] tabular-nums">
            <span className="font-bold text-[var(--al-on-surface)]">
              {preview.ticker}
            </span>
            <span style={{ color: "var(--al-on-surface-muted)" }}>
              {" "}
              · {fmtShares(preview.currentShares)} sh @{" "}
              {fmtPrice(preview.currentAvgCost, preview.currencyPrefix)} · Spot{" "}
              {fmtPrice(preview.spotPrice, preview.currencyPrefix)}
            </span>
          </div>

          <button
            type="button"
            data-testid="rebalance-privacy-toggle-btn"
            data-active={hideMoney ? "true" : "false"}
            aria-pressed={hideMoney}
            onClick={handleTogglePrivacyMask}
            title={
              hideMoney
                ? "Show dollar cash, P&L, and fee totals"
                : "Hide dollar cash, P&L, and fee totals for screenshots"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              hideMoney
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-gold)] dark:bg-[#1e293b]",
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
        </div>
      </div>

      {/* Conditional Dual-Market Holding Filter + Holding Selector Pill Bar */}
      <div className="min-w-0 max-w-full space-y-2">
        {hasDualMarketHoldings && (
          <div
            data-testid="rebalance-holding-market-filter"
            role="group"
            aria-label="Filter holdings by market"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            {(
              [
                {
                  id: "all",
                  label: `All (${holdings.length})`,
                },
                {
                  id: "hk",
                  label: `HKEX (${hkHoldingsCount})`,
                },
                {
                  id: "us",
                  label: `US (${usHoldingsCount})`,
                },
              ] as const
            ).map((option) => {
              const isActive = effectiveHoldingMarket === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  data-testid={`rebalance-holding-market-${option.id}`}
                  data-active={isActive ? "true" : "false"}
                  aria-pressed={isActive}
                  onClick={() => handleSelectHoldingMarket(option.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center justify-center rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    isActive
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}

        <div
          role="group"
          aria-label="Select holding to simulate"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
        >
          {visibleHoldings.map((holding) => {
            const sym = normalizePortfolioTicker(holding.ticker);
            const isSelected = sym === activeSym;
            return (
              <button
                key={holding.id ?? sym}
                type="button"
                data-testid={`rebalance-holding-${sym}`}
                aria-pressed={isSelected}
                onClick={() => handleSelectHolding(holding)}
                className={cn(
                  "inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  isSelected
                    ? "text-[var(--al-on-surface)]"
                    : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
                )}
                style={
                  isSelected
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-gold) 55%, var(--al-outline))",
                        backgroundColor: "var(--al-gold-container)",
                      }
                    : undefined
                }
              >
                <span>{sym}</span>
                <span
                  className="text-[10px] font-normal tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {fmtShares(holding.shares)} sh
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Segmented Mode Toggle */}
      <div
        role="group"
        aria-label="Rebalance mode"
        className="grid min-w-0 max-w-full grid-cols-2 gap-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-1"
      >
        <button
          type="button"
          data-testid="rebalance-mode-trim"
          aria-pressed={mode === "trim"}
          onClick={() => handleSwitchMode("trim")}
          className={cn(
            "inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            mode === "trim"
              ? "bg-white dark:bg-[#161e2e] text-[var(--al-on-surface)] shadow-xs border border-[var(--al-outline)]"
              : "text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)] border border-transparent",
          )}
        >
          <ArrowDownRight
            className="size-3.5 shrink-0"
            style={mode === "trim" ? { color: "var(--al-gold)" } : undefined}
            aria-hidden="true"
          />
          <span className="truncate">Trim (Lock Profit)</span>
        </button>

        <button
          type="button"
          data-testid="rebalance-mode-add"
          aria-pressed={mode === "add"}
          onClick={() => handleSwitchMode("add")}
          className={cn(
            "inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            mode === "add"
              ? "bg-white dark:bg-[#161e2e] text-[var(--al-on-surface)] shadow-xs border border-[var(--al-outline)]"
              : "text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)] border border-transparent",
          )}
        >
          <ArrowUpRight
            className="size-3.5 shrink-0"
            style={mode === "add" ? { color: "var(--al-gold)" } : undefined}
            aria-hidden="true"
          />
          <span className="truncate">Add (Average In)</span>
        </button>
      </div>

      {/* Quick Presets + Numeric Share Input */}
      <div className="grid min-w-0 max-w-full grid-cols-1 gap-3 lg:grid-cols-[1fr_minmax(190px,240px)]">
        <div className="min-w-0 space-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {mode === "trim"
              ? TRIM_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`rebalance-preset-trim-${preset.id}`}
                    onClick={() => handleTrimPreset(preset.pct)}
                    className="al-chip-btn whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    {preset.label}
                  </button>
                ))
              : ADD_CASH_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`rebalance-preset-add-${preset.id}`}
                    onClick={() => handleAddCashPreset(preset.pct)}
                    className="al-chip-btn whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    {preset.label}
                  </button>
                ))}
          </div>

          <div
            className="min-w-0 break-words font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {mode === "trim" ? (
              preview.boardLot != null ? (
                <span>
                  HKEX board lot: {preview.boardLot.toLocaleString("en-US")}{" "}
                  sh/lot
                  {hkexTotalLots !== null && hkexTotalLots < 2
                    ? " · Holding < 2 lots (odd-lot preview enabled)"
                    : ` · Holding ${hkexTotalLots} ${hkexTotalLots === 1 ? "lot" : "lots"}`}
                </span>
              ) : (
                <span>
                  Max trimmable: {fmtShares(preview.currentShares)} shares ·
                  Spot {fmtPrice(preview.spotPrice, preview.currencyPrefix)}
                </span>
              )
            ) : (
              <span>
                Idle {preview.currency} cash:{" "}
                <strong className="text-[var(--al-on-surface)]">
                  {hideMoney
                    ? MONEY_MASK
                    : fmtMoney(availableIdleCashLocal, preview.currencyPrefix)}
                </strong>
                {preview.boardLot != null && (
                  <>
                    {" "}
                    · 1 lot = {preview.boardLot.toLocaleString("en-US")} sh (
                    {hideMoney
                      ? MONEY_MASK
                      : fmtMoney(
                          preview.boardLot * preview.executionPrice,
                          preview.currencyPrefix,
                        )}
                    )
                  </>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Share Quantity Input */}
        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            {mode === "trim" ? "Shares to Trim" : "Shares to Add"}
          </span>
          <input
            type="number"
            min="0"
            max={mode === "trim" ? preview.currentShares : undefined}
            step={mode === "add" && preview.boardLot ? preview.boardLot : "any"}
            data-testid="rebalance-shares-input"
            value={sharesInput}
            onChange={(e) => {
              setActiveTargetPreset(null);
              setSharesInput(e.target.value);
            }}
            className="h-9 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
          />
          {mode === "add" && preview.wasSnappedToBoardLot && (
            <span
              data-testid="rebalance-board-lot-snap-note"
              className="font-mono text-[10px] tabular-nums"
              style={{ color: "var(--al-amber-fg)" }}
            >
              Snapped down to {fmtShares(preview.actionShares)} sh (
              {preview.boardLots}{" "}
              {preview.boardLots === 1 ? "lot" : "lots"})
            </span>
          )}
        </label>
      </div>

      {/* Optional Limit Execution Price Override */}
      <div
        data-testid="rebalance-limit-price-group"
        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-col gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <label
            htmlFor={limitPriceInputId}
            className="shrink-0 text-[11px] font-semibold text-[var(--al-on-surface-muted)]"
          >
            Limit Price (optional)
          </label>
          <div
            data-testid="rebalance-limit-offsets"
            role="group"
            aria-label="Quick limit price offsets"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1"
          >
            {REBALANCE_LIMIT_OFFSET_PRESETS[mode].map((offsetPct) => {
              const presetPrice = computeOffsetLimitPrice({
                spotPrice: activeSpotPrice,
                offsetPct,
                isHkex: activeIsHkex,
              });
              const isActive =
                presetPrice !== null &&
                resolvedLimit.isCustomLimit &&
                Math.abs(resolvedLimit.effectivePrice - presetPrice) <= 1e-4;
              const offsetLabel =
                offsetPct > 0 ? `+${offsetPct}%` : `${offsetPct}%`;
              return (
                <button
                  key={offsetPct}
                  type="button"
                  data-testid={`rebalance-limit-offset-${offsetPct}`}
                  data-active={isActive ? "true" : "false"}
                  aria-pressed={isActive}
                  disabled={presetPrice === null}
                  onClick={() => handleLimitOffsetPreset(offsetPct)}
                  title={
                    presetPrice !== null
                      ? `Set ${mode === "trim" ? "limit trim" : "limit add"} price to ${
                          activeIsHkex
                            ? fmtHkexOrderPrice(
                                presetPrice,
                                preview.currencyPrefix,
                                getHkexTickSize(presetPrice),
                              )
                            : fmtPrice(presetPrice, preview.currencyPrefix)
                        } (${offsetLabel} vs spot)`
                      : undefined
                  }
                  className={cn(
                    "inline-flex shrink-0 items-center justify-center rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    isActive
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                    presetPrice === null && "cursor-not-allowed opacity-45",
                  )}
                >
                  {offsetLabel}
                </button>
              );
            })}
          </div>
          {resolvedLimit.isCustomLimit && (
            <span
              data-testid="rebalance-limit-price-delta"
              className={cn(
                "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap tabular-nums",
                Math.abs(round1(resolvedLimit.deltaPct)) === 0
                  ? "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]"
                  : resolvedLimit.deltaPct > 0
                    ? "border-emerald-600/35 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-[#0d241b] dark:text-emerald-300"
                    : "border-amber-600/35 bg-amber-50 text-amber-800 dark:border-amber-400/35 dark:bg-[#241d0c] dark:text-amber-300",
              )}
            >
              {Math.abs(round1(resolvedLimit.deltaPct)) === 0
                ? "At spot"
                : `${fmtSignedPct(resolvedLimit.deltaPct)} vs spot`}
            </span>
          )}
          {resolvedLimit.isCustomLimit && (
            <button
              type="button"
              data-testid="rebalance-limit-price-reset"
              onClick={handleResetLimitPrice}
              className="al-chip-btn shrink-0 whitespace-nowrap px-2.5 py-0.5 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
              <span>Use Spot</span>
            </button>
          )}
        </div>

        <div className="flex min-w-0 max-w-full flex-col gap-1 sm:items-end">
          <div
            className={cn(
              "flex h-9 w-full min-w-0 max-w-full items-center overflow-hidden rounded-lg border bg-white dark:bg-[#161e2e] focus-within:border-[var(--al-gold)] focus-within:ring-2 focus-within:ring-[var(--al-gold)]/25 sm:w-52",
              resolvedLimit.isCustomLimit
                ? "border-[var(--al-gold)]"
                : "border-[var(--al-outline)]",
            )}
          >
            <span
              aria-hidden="true"
              className="flex h-full shrink-0 select-none items-center border-r border-[var(--al-outline)] bg-slate-100 px-2 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
            >
              {preview.currencyPrefix}
            </span>
            <input
              id={limitPriceInputId}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              data-testid="rebalance-limit-price-input"
              aria-label="Optional limit execution price"
              placeholder={fmtPrice(activeSpotPrice, preview.currencyPrefix)}
              value={limitPriceInput}
              onChange={(e) => {
                setLimitPriceDraft({
                  ticker: activeSym,
                  value: e.target.value,
                });
                setActiveTargetPreset(null);
                clearSaveNoteFeedback();
                clearArmAlertFeedback();
              }}
              className="h-full w-full min-w-0 bg-transparent px-2.5 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]/70 focus:outline-none"
            />
          </div>
          {resolvedLimit.wasTickSnapped && (
            <span
              data-testid="rebalance-limit-tick-snap-note"
              className="min-w-0 break-words font-mono text-[10px] tabular-nums"
              style={{ color: "var(--al-amber-fg)" }}
            >
              Snapped to HKEX tick:{" "}
              {fmtHkexOrderPrice(
                resolvedLimit.effectivePrice,
                preview.currencyPrefix,
                getHkexTickSize(resolvedLimit.effectivePrice),
              )}
            </span>
          )}
        </div>
      </div>

      {/* Target Weight 1-Click Share Solver Strip */}
      <div
        data-testid="rebalance-target-weight-group"
        role="group"
        aria-label="Target weight 1-click solver"
        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-2"
      >
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            <Target
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Target Weight</span>
          </span>
          {targetWeightPresets.map((preset) => {
            const isActive = activeTargetPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`rebalance-target-weight-${preset.id}`}
                aria-pressed={isActive}
                onClick={() => handleTargetWeightPreset(preset)}
                className={cn(
                  "inline-flex shrink-0 items-center justify-center rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  isActive
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-white dark:bg-[#161e2e] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <span
          data-testid="rebalance-target-weight-status"
          className="min-w-0 break-words font-mono text-[11px] tabular-nums"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          {activeTargetSolution
            ? activeTargetSolution.alreadyAtTarget
              ? `Already at target (${activeTargetSolution.resultingWeightPct.toFixed(1)}%)`
              : `${activeTargetSolution.mode === "trim" ? "Trim" : "Add"} ${fmtShares(activeTargetSolution.deltaShares)} sh → ${activeTargetSolution.resultingWeightPct.toFixed(1)}%`
            : `Current ${preview.currentWeightPct.toFixed(1)}%`}
        </span>
      </div>

      {/* Live AnimatedNumber KPI Strip */}
      <div
        data-testid="rebalance-kpi-grid"
        className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {mode === "trim" ? (
          <>
            {/* Trim KPI 1: Cash Freed */}
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
              <div className="al-eyebrow">Cash Freed</div>
              <div
                data-testid="rebalance-kpi-cash"
                className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
                style={{
                  color: hideMoney
                    ? "var(--al-on-surface)"
                    : "var(--al-green-fg)",
                }}
              >
                {hideMoney ? (
                  <span>{MONEY_MASK}</span>
                ) : (
                  <AnimatedNumber
                    value={preview.cashFreedLocal}
                    format={(v) =>
                      v > 0.005
                        ? `+${fmtMoney(v, preview.currencyPrefix)}`
                        : fmtMoney(0, preview.currencyPrefix)
                    }
                  />
                )}
              </div>
              <div
                className="mt-1 font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Trim {fmtShares(preview.actionShares)} sh
                {preview.currency !== preview.displayCurrency
                  ? ` · ≈ ${hideMoney ? MONEY_MASK : fmtMoney(preview.cashFreedDisplay, preview.displayPrefix)}`
                  : ""}
              </div>
            </div>

            {/* Trim KPI 2: Locked-In P&L + Effective Break-Even */}
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
              <div className="flex items-center justify-between gap-1">
                <span className="al-eyebrow">Locked-In P&amp;L</span>
                {preview.isHouseMoney && (
                  <span
                    className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold"
                    style={{
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }}
                  >
                    <Sparkles className="size-2.5 shrink-0" aria-hidden="true" />
                    <span>House Money</span>
                  </span>
                )}
              </div>
              <div
                data-testid="rebalance-kpi-pnl-or-avg"
                className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
                style={{
                  color: hideMoney
                    ? "var(--al-on-surface)"
                    : signedColor(preview.realizedPnlLocal),
                }}
              >
                {hideMoney ? (
                  <span>{MONEY_MASK}</span>
                ) : (
                  <AnimatedNumber
                    value={preview.realizedPnlLocal}
                    format={(v) => fmtSignedMoney(v, preview.currencyPrefix)}
                  />
                )}
              </div>
              <div
                data-testid="rebalance-kpi-breakeven"
                className="mt-1 font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {preview.effectiveBreakEvenPrice !== null ? (
                  <>
                    Net break-even{" "}
                    <strong className="text-[var(--al-on-surface)]">
                      <AnimatedNumber
                        value={preview.effectiveBreakEvenPrice}
                        format={(v) => fmtPrice(v, preview.currencyPrefix)}
                      />
                    </strong>
                  </>
                ) : (
                  <span>Full position exit (0 sh remaining)</span>
                )}
              </div>
            </div>

            {/* Trim KPI 3: Remaining Shares & New Weight */}
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
              <div className="al-eyebrow">Remaining &amp; Weight</div>
              <div
                data-testid="rebalance-kpi-shares-weight"
                className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
              >
                <AnimatedNumber
                  value={preview.remainingShares}
                  format={(v) => `${fmtShares(v)} sh`}
                />
              </div>
              <div
                className="mt-1 font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                New weight{" "}
                <strong className="text-[var(--al-on-surface)]">
                  <AnimatedNumber
                    value={preview.newWeightPct}
                    format={(v) => `${v.toFixed(1)}%`}
                  />
                </strong>{" "}
                (was {preview.currentWeightPct.toFixed(1)}%)
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Add KPI 1: Cash Deployed */}
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
              <div className="al-eyebrow">Cash Deployed</div>
              <div
                data-testid="rebalance-kpi-cash"
                className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
              >
                {hideMoney ? (
                  <span>{MONEY_MASK}</span>
                ) : (
                  <AnimatedNumber
                    value={preview.cashSpentLocal}
                    format={(v) => fmtMoney(v, preview.currencyPrefix)}
                  />
                )}
              </div>
              <div
                className="mt-1 font-mono text-[11px] tabular-nums"
                style={{
                  color: exceedsIdleCash
                    ? "var(--al-amber-fg)"
                    : "var(--al-on-surface-muted)",
                }}
              >
                {exceedsIdleCash ? (
                  <span>
                    Exceeds idle cash by{" "}
                    {hideMoney
                      ? MONEY_MASK
                      : fmtMoney(
                          preview.cashSpentLocal - availableIdleCashLocal,
                          preview.currencyPrefix,
                        )}
                  </span>
                ) : (
                  <span>
                    +{fmtShares(preview.actionShares)} sh
                    {preview.boardLots !== null
                      ? ` (${preview.boardLots} ${preview.boardLots === 1 ? "lot" : "lots"})`
                      : ""}
                  </span>
                )}
              </div>
            </div>

            {/* Add KPI 2: New Blended Avg Cost + Break-Even Distance */}
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
              <div className="al-eyebrow">New Blended Avg Cost</div>
              <div
                data-testid="rebalance-kpi-pnl-or-avg"
                className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
              >
                <AnimatedNumber
                  value={preview.newAvgCost}
                  format={(v) => fmtPrice(v, preview.currencyPrefix)}
                />
              </div>
              <div
                data-testid="rebalance-kpi-breakeven"
                className="mt-1 font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Break-even vs spot{" "}
                <strong
                  style={{
                    color:
                      preview.breakEvenMovePct <= 0
                        ? "var(--al-green-fg)"
                        : "var(--al-amber-fg)",
                  }}
                >
                  <AnimatedNumber
                    value={preview.breakEvenMovePct}
                    format={(v) => fmtSignedPct(v)}
                  />
                </strong>
              </div>
            </div>

            {/* Add KPI 3: New Shares & Weight */}
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
              <div className="al-eyebrow">New Position &amp; Weight</div>
              <div
                data-testid="rebalance-kpi-shares-weight"
                className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
              >
                <AnimatedNumber
                  value={preview.newShares}
                  format={(v) => `${fmtShares(v)} sh`}
                />
              </div>
              <div
                className="mt-1 font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                New weight{" "}
                <strong
                  style={{
                    color: preview.exceedsConcentrationCap
                      ? "var(--al-amber-fg)"
                      : "var(--al-on-surface)",
                  }}
                >
                  <AnimatedNumber
                    value={preview.newWeightPct}
                    format={(v) => `${v.toFixed(1)}%`}
                  />
                </strong>{" "}
                (was {preview.currentWeightPct.toFixed(1)}%)
              </div>
            </div>
          </>
        )}
      </div>

      {/* Live 1-Way Execution Fee Caption */}
      {preview.canApply && preview.actionShares > 0 && oneWayFee && (
        <div
          data-testid="rebalance-fee-caption"
          data-broker={brokerFeeProfile}
          data-market={preview.currency === "HKD" ? "HKEX" : "US"}
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-2 font-mono text-[11px] leading-5 tabular-nums"
        >
          <span
            className="inline-flex min-w-0 flex-wrap items-center gap-1.5 break-words"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <Receipt
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>
              Est. 1-way fee ({brokerFeeLabel}):{" "}
              <strong className="text-[var(--al-on-surface)]">
                {hideMoney
                  ? MONEY_MASK
                  : fmtPrice(oneWayFee.oneWayCost, preview.currencyPrefix)}
              </strong>{" "}
              ({oneWayFee.oneWayPct.toFixed(2)}%)
              {preview.currency === "HKD"
                ? hideMoney
                  ? ` (incl. ${MONEY_MASK} stamp duty)`
                  : ` (incl. HK$${oneWayFee.stampDutyOneWay.toLocaleString("en-US")} stamp duty)`
                : ""}
            </span>
          </span>
          <span
            className="shrink-0 whitespace-nowrap font-semibold"
            style={{ color: "var(--al-on-surface)" }}
          >
            {mode === "trim"
              ? `Net freed: ${hideMoney ? MONEY_MASK : fmtPrice(Math.max(0, preview.cashFreedLocal - oneWayFee.oneWayCost), preview.currencyPrefix)}`
              : `Total incl. fee: ${hideMoney ? MONEY_MASK : fmtPrice(preview.cashSpentLocal + oneWayFee.oneWayCost, preview.currencyPrefix)}`}
          </span>
        </div>
      )}

      {/* Calm Amber Concentration Warning (>30% Single-Name Cap in Add Mode) */}
      {mode === "add" && preview.exceedsConcentrationCap && (
        <div
          data-testid="rebalance-concentration-warning"
          role="status"
          className="flex min-w-0 items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: "var(--al-amber-bg)",
            color: "var(--al-amber-fg)",
            borderColor:
              "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
          }}
        >
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span className="min-w-0 break-words">
            Single-name concentration cap alert: adding{" "}
            <strong className="font-mono">
              {fmtShares(preview.actionShares)} sh
            </strong>{" "}
            pushes <strong className="font-mono">{preview.ticker}</strong> to{" "}
            <strong className="font-mono">
              {preview.newWeightPct.toFixed(1)}%
            </strong>{" "}
            (&gt;{REBALANCE_CONCENTRATION_CAP_PCT}% institutional cap).
          </span>
        </div>
      )}

      {/* 5-Second Undo Banner */}
      {activeUndoSummary && (
        <div
          data-testid="rebalance-undo-banner"
          role="status"
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-50 dark:bg-[#1e293b] px-3.5 py-2.5 text-xs"
          style={{
            borderColor:
              "color-mix(in srgb, var(--al-bullish) 34%, var(--al-outline))",
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2
              className="size-4 shrink-0"
              style={{ color: "var(--al-green-fg)" }}
              aria-hidden="true"
            />
            <span className="min-w-0 break-words font-medium text-[var(--al-on-surface)]">
              {activeUndoSummary}
            </span>
          </div>
          <button
            type="button"
            data-testid="rebalance-undo-btn"
            onClick={handleUndoClick}
            className="al-chip-btn shrink-0 whitespace-nowrap px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          >
            <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Footer CTA Row */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-3 border-t border-[var(--al-outline)]/70 pt-3">
        <span
          data-testid="rebalance-footer-summary"
          className="min-w-0 flex-1 basis-56 break-words font-mono text-[11px] tabular-nums"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          {preview.canApply
            ? mode === "trim"
              ? `Updates ${preview.ticker} to ${fmtShares(preview.remainingShares)} sh & credits ${hideMoney ? MONEY_MASK : fmtMoney(preview.cashFreedLocal, preview.currencyPrefix)} to idle ${preview.currency} cash.`
              : `Updates ${preview.ticker} to ${fmtShares(preview.newShares)} sh @ ${fmtPrice(preview.newAvgCost, preview.currencyPrefix)} avg & deducts ${hideMoney ? MONEY_MASK : fmtMoney(preview.cashSpentLocal, preview.currencyPrefix)} from idle ${preview.currency} cash.`
            : mode === "add" && preview.boardLot != null
              ? `Enter at least 1 board lot (${preview.boardLot} sh) to simulate an HKEX add.`
              : "Enter a share quantity above 0 to apply rebalance."}
        </span>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="rebalance-copy-order-btn"
            disabled={!preview.canApply || preview.actionShares <= 0}
            onClick={handleCopyBrokerOrder}
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              orderCopied
                ? "border-emerald-600/45 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-950/60 dark:text-emerald-200"
                : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55",
              (!preview.canApply || preview.actionShares <= 0) &&
                "cursor-not-allowed opacity-45",
            )}
          >
            {orderCopied ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Order Copied</span>
              </>
            ) : (
              <>
                <Copy
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Broker Order</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="rebalance-save-note-btn"
            data-saved={noteSaved ? "true" : "false"}
            disabled={!preview.canApply || preview.actionShares <= 0}
            onClick={handleSaveTicketToNote}
            title={`Save ${preview.ticker} rebalance ticket summary to private ticker notebook`}
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50",
              noteSaved
                ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55",
              (!preview.canApply || preview.actionShares <= 0) &&
                "cursor-not-allowed opacity-45",
            )}
          >
            {noteSaved ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Saved to Note</span>
              </>
            ) : (
              <>
                <StickyNote
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Save Ticket to Note</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="rebalance-arm-alert-btn"
            data-armed={isAlertArmed ? "true" : "false"}
            disabled={!alertPayload}
            onClick={handleArmRebalanceAlert}
            title={
              alertPayload
                ? `Arm ${alertPayload.direction} ${fmtPrice(alertPayload.price, alertPayload.currencyPrefix)} limit alert for ${alertPayload.ticker}`
                : "Enter a share quantity above 0 to arm a limit alert"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50",
              isAlertArmed
                ? "border-emerald-600/50 bg-emerald-50 text-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
                : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55",
              !alertPayload && "cursor-not-allowed opacity-45",
            )}
          >
            {isAlertArmed ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Armed Alert</span>
              </>
            ) : (
              <>
                <BellRing
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>
                  {mode === "trim" ? "Arm Trim Alert" : "Arm Add Alert"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="rebalance-apply-btn"
            disabled={!preview.canApply}
            onClick={handleApplyClick}
            className={cn(
              "al-gold-gradient inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
              !preview.canApply && "cursor-not-allowed opacity-45",
            )}
          >
            {mode === "trim" ? (
              <>
                <ArrowDownRight
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Apply Trim</span>
              </>
            ) : (
              <>
                <ArrowUpRight
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Apply Add</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
