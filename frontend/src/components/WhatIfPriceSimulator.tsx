"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  Check,
  Copy,
  CornerDownLeft,
  Eye,
  EyeOff,
  Minus,
  NotebookPen,
  Pin,
  PinOff,
  Plus,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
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
  removeLevelAlert,
  upsertSingleLevelAlert,
  useLevelAlerts,
  type LevelAlertDirection,
  type LevelAlertKind,
} from "@/lib/level-alerts-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export type WhatIfDirection = "LONG" | "SHORT";
export type WhatIfPresetId = "gap5" | "stop" | "entry" | "r1" | "r2" | "r3";
export type WhatIfZone = "gap_danger" | "loss" | "breakeven" | "profit";

export interface WhatIfPreset {
  id: WhatIfPresetId;
  label: string;
  price: number;
}

export interface WhatIfBoundsInput {
  entryPrice: number;
  stopPrice: number;
  direction: WhatIfDirection;
}

export interface WhatIfBoundsResult {
  minPrice: number;
  maxPrice: number;
  step: number;
  riskPerShare: number;
  defaultPrice: number;
  presets: WhatIfPreset[];
}

export interface EvaluateWhatIfInput {
  simulatedPrice: number;
  entryPrice: number;
  stopPrice: number;
  shares: number;
  direction: WhatIfDirection;
  accountSize: number;
}

export interface WhatIfEvaluation {
  simulatedPrice: number;
  pctFromEntry: number;
  pnlAmount: number;
  rMultiple: number;
  accountImpactPct: number;
  zone: WhatIfZone;
}

export interface EvaluateWhatIfWithFeesInput {
  ticker: string;
  entryPrice: number;
  simulatedPrice: number;
  shares: number;
  direction: WhatIfDirection;
  accountSize: number;
  evaluation: WhatIfEvaluation;
  broker?: BrokerFeeProfileId | string | null;
}

export interface WhatIfFeeEvaluation {
  roundTripFees: number;
  entryFees: number;
  exitFees: number;
  stampDutyTotal: number;
  netPnlAmount: number;
  netAccountImpactPct: number;
  feeAdjustedBreakEvenPrice: number;
  brokerLabel: string;
}

export interface BuildWhatIfAlertSpecInput {
  ticker: string;
  simulatedPrice: number;
  entryPrice: number;
  stopPrice?: number | null;
  direction: WhatIfDirection;
  currencyPrefix?: string;
}

export interface WhatIfAlertSpec {
  id: string;
  ticker: string;
  kind: LevelAlertKind;
  label: string;
  price: number;
  direction: LevelAlertDirection;
  currencyPrefix: string;
  isHkexTickSnapped: boolean;
}

export interface BuildWhatIfScenarioSummaryInput {
  ticker: string;
  direction: WhatIfDirection;
  currencyPrefix: string;
  entryPrice: number;
  stopPrice: number;
  shares: number;
  evaluation: WhatIfEvaluation;
  boardLotSize?: number | null;
  boardLots?: number | null;
  feeImpact?: WhatIfFeeEvaluation | null;
  /** When true, masks personal dollar P&L and fee figures with `[Hidden]`. */
  hideMoney?: boolean;
}

export interface BuildWhatIfNoteInput {
  direction: WhatIfDirection;
  currencyPrefix: string;
  entryPrice: number;
  stopPrice: number;
  evaluation: WhatIfEvaluation;
  feeImpact?: WhatIfFeeEvaluation | null;
  /** When true, masks personal dollar P&L and fee figures with `[Hidden]`. */
  hideMoney?: boolean;
}

export interface ComputeWhatIfScenarioDeltaInput {
  baseline: WhatIfEvaluation;
  current: WhatIfEvaluation;
  baselineFeeImpact?: WhatIfFeeEvaluation | null;
  currentFeeImpact?: WhatIfFeeEvaluation | null;
}

export interface WhatIfScenarioDelta {
  priceDelta: number;
  priceDeltaPct: number;
  rDelta: number;
  pnlDelta: number;
  accountImpactDeltaPct: number;
  netPnlDelta: number | null;
}

export interface BuildWhatIfComparisonSummaryInput {
  ticker: string;
  direction: WhatIfDirection;
  currencyPrefix: string;
  baseline: WhatIfEvaluation;
  current: WhatIfEvaluation;
  baselineFeeImpact?: WhatIfFeeEvaluation | null;
  currentFeeImpact?: WhatIfFeeEvaluation | null;
  /** When true, masks all personal dollar P&L and net fee deltas with `[Hidden]`. */
  hideMoney?: boolean;
}

const WHAT_IF_MASKED_MONEY = "••••";
const WHAT_IF_HIDDEN_TEXT_MONEY = "[Hidden]";

export interface WhatIfPriceSimulatorProps {
  ticker: string;
  currencyPrefix: string;
  entryPrice: number;
  stopPrice: number;
  shares: number;
  direction: WhatIfDirection;
  accountSize: number;
  boardLotSize?: number | null;
  boardLots?: number | null;
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function normalizeZero(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.abs(value) < 1e-12 || Object.is(value, -0) ? 0 : value;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded =
    Math.sign(value) *
    (Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100);
  return normalizeZero(rounded);
}

function resolveSliderStep(span: number): number {
  if (!Number.isFinite(span) || span <= 0) return 0.01;
  if (span < 15) return 0.01;
  if (span < 80) return 0.05;
  if (span < 350) return 0.1;
  if (span < 1_500) return 0.5;
  return 1;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function fmtPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtHkexTickPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const decimals = Math.round(value * 1000) % 10 !== 0 ? 3 : 2;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function formatAlertIdPrice(value: number): string {
  const decimals = Math.round(value * 1000) % 10 !== 0 ? 3 : 2;
  return value.toFixed(decimals);
}

function isHkexInstrument(ticker: string, currencyPrefix?: string): boolean {
  const normalized = ticker.trim().toUpperCase();
  return normalized.endsWith(".HK") || currencyPrefix?.trim() === "HK$";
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

function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const fixed = Math.abs(value).toFixed(1);
  if (fixed === "0.0") return "0.0%";
  return value > 0 ? `+${fixed}%` : `-${fixed}%`;
}

function formatSignedPnl(pnlAmount: number, prefix: string): string {
  const rounded = round2(pnlAmount);
  if (rounded > 0) return `+${fmtCash(rounded, prefix)}`;
  if (rounded < 0) return `-${fmtCash(Math.abs(rounded), prefix)}`;
  return `${prefix}0`;
}

function formatSignedR(rMultiple: number): string {
  const rounded = round2(rMultiple);
  if (rounded > 0) return `+${rounded.toFixed(2)}R`;
  if (rounded < 0) return `-${Math.abs(rounded).toFixed(2)}R`;
  return "0.00R";
}

function formatSignedPriceDelta(value: number, prefix: string): string {
  const rounded = round2(value);
  if (rounded > 0) return `+${fmtPrice(rounded, prefix)}`;
  if (rounded < 0) return `-${fmtPrice(Math.abs(rounded), prefix)}`;
  return fmtPrice(0, prefix);
}

function zoneMeta(zone: WhatIfZone): {
  label: string;
  pillClassName: string;
} {
  if (zone === "profit") {
    return {
      label: "Profit Zone",
      pillClassName:
        "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
    };
  }
  if (zone === "gap_danger") {
    return {
      label: "Gap Slippage",
      pillClassName:
        "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300",
    };
  }
  if (zone === "loss") {
    return {
      label: "Risk Band",
      pillClassName:
        "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-300",
    };
  }
  return {
    label: "Breakeven",
    pillClassName:
      "border-[var(--al-outline)] bg-slate-100 text-slate-600 dark:bg-[#1e293b] dark:text-slate-300",
  };
}

/**
 * Computes sensible slider bounds, magnitude-scaled keyboard step, and 6 instant
 * scenario snap presets for either LONG (stop < entry) or SHORT (stop > entry) plans.
 */
export function computeWhatIfBounds(
  input: WhatIfBoundsInput,
): WhatIfBoundsResult | null {
  const { entryPrice, stopPrice, direction } = input;
  if (!isPositiveFinite(entryPrice) || !isPositiveFinite(stopPrice)) {
    return null;
  }

  if (direction === "LONG" && !(stopPrice < entryPrice)) {
    return null;
  }
  if (direction === "SHORT" && !(stopPrice > entryPrice)) {
    return null;
  }

  const riskPerShare =
    direction === "SHORT" ? stopPrice - entryPrice : entryPrice - stopPrice;
  if (!Number.isFinite(riskPerShare) || !(riskPerShare > 0)) {
    return null;
  }

  const minPrice =
    direction === "LONG"
      ? round2(Math.max(0.01, stopPrice * 0.94))
      : round2(Math.max(0.01, entryPrice - riskPerShare * 3.25));
  const maxPrice =
    direction === "LONG"
      ? round2(entryPrice + riskPerShare * 3.25)
      : round2(stopPrice * 1.06);

  if (!(maxPrice > minPrice)) {
    return null;
  }

  const step = resolveSliderStep(maxPrice - minPrice);

  const rawPresets: ReadonlyArray<{
    id: WhatIfPresetId;
    label: string;
    rawPrice: number;
  }> =
    direction === "LONG"
      ? [
          { id: "gap5", label: "Gap -5%", rawPrice: Math.max(0.01, stopPrice * 0.95) },
          { id: "stop", label: "Stop -1R", rawPrice: stopPrice },
          { id: "entry", label: "Entry 0R", rawPrice: entryPrice },
          { id: "r1", label: "+1R", rawPrice: entryPrice + riskPerShare },
          { id: "r2", label: "+2R", rawPrice: entryPrice + riskPerShare * 2 },
          { id: "r3", label: "+3R", rawPrice: entryPrice + riskPerShare * 3 },
        ]
      : [
          { id: "gap5", label: "Gap -5%", rawPrice: stopPrice * 1.05 },
          { id: "stop", label: "Stop -1R", rawPrice: stopPrice },
          { id: "entry", label: "Entry 0R", rawPrice: entryPrice },
          {
            id: "r1",
            label: "+1R",
            rawPrice: Math.max(0.01, entryPrice - riskPerShare),
          },
          {
            id: "r2",
            label: "+2R",
            rawPrice: Math.max(0.01, entryPrice - riskPerShare * 2),
          },
          {
            id: "r3",
            label: "+3R",
            rawPrice: Math.max(0.01, entryPrice - riskPerShare * 3),
          },
        ];

  const presets: WhatIfPreset[] = rawPresets.map((item) => ({
    id: item.id,
    label: item.label,
    price: clamp(round2(item.rawPrice), minPrice, maxPrice),
  }));

  const defaultPreset =
    presets.find((preset) => preset.id === "r1") ??
    presets.find((preset) => preset.id === "entry") ??
    presets[0];

  return {
    minPrice,
    maxPrice,
    step,
    riskPerShare: round2(riskPerShare),
    defaultPrice: defaultPreset.price,
    presets,
  };
}

/**
 * Evaluates exact P&L, R-multiple, % price move from entry, account equity impact,
 * and semantic risk/profit zone for any simulated exit price.
 */
export function evaluateWhatIfPrice(
  input: EvaluateWhatIfInput,
): WhatIfEvaluation {
  const { simulatedPrice, entryPrice, stopPrice, shares, direction, accountSize } =
    input;

  const safePrice = Number.isFinite(simulatedPrice) ? round2(simulatedPrice) : 0;
  const safeShares =
    Number.isFinite(shares) && shares > 0 ? shares : 0;

  const pctFromEntry = isPositiveFinite(entryPrice)
    ? normalizeZero(((safePrice - entryPrice) / entryPrice) * 100)
    : 0;

  const rawPnl =
    direction === "SHORT"
      ? (entryPrice - safePrice) * safeShares
      : (safePrice - entryPrice) * safeShares;
  const pnlAmount = round2(rawPnl);

  const rawRiskPerShare =
    direction === "SHORT" ? stopPrice - entryPrice : entryPrice - stopPrice;
  const rMultiple =
    Number.isFinite(rawRiskPerShare) && rawRiskPerShare > 0
      ? normalizeZero(
          direction === "SHORT"
            ? (entryPrice - safePrice) / rawRiskPerShare
            : (safePrice - entryPrice) / rawRiskPerShare,
        )
      : 0;

  const accountImpactPct = isPositiveFinite(accountSize)
    ? normalizeZero((pnlAmount / accountSize) * 100)
    : 0;

  let zone: WhatIfZone;
  if (rMultiple < -1 - 1e-6) {
    zone = "gap_danger";
  } else if (rMultiple < -1e-4) {
    zone = "loss";
  } else if (rMultiple > 1e-4) {
    zone = "profit";
  } else {
    zone = "breakeven";
  }

  return {
    simulatedPrice: safePrice,
    pctFromEntry,
    pnlAmount,
    rMultiple,
    accountImpactPct,
    zone,
  };
}

/**
 * Evaluates exact 2-way broker commissions, statutory levies, and HKEX 0.10%
 * stamp duty for the simulated entry + exit legs, computing net after-fee P&L,
 * net account equity impact, and the true fee-adjusted break-even price.
 */
export function evaluateWhatIfWithFees(
  input: EvaluateWhatIfWithFeesInput,
): WhatIfFeeEvaluation {
  const {
    ticker,
    entryPrice,
    simulatedPrice,
    shares,
    direction,
    accountSize,
    evaluation,
    broker,
  } = input;

  const isHk = ticker.trim().toUpperCase().endsWith(".HK");
  const market: "HKEX" | "US" = isHk ? "HKEX" : "US";
  const brokerProfile = resolveBrokerFeeProfile(broker);
  const brokerLabel = getBrokerFeeProfileLabel(brokerProfile);

  const safeEntry = isPositiveFinite(entryPrice) ? entryPrice : 0;
  const safeSimulated = isPositiveFinite(simulatedPrice) ? simulatedPrice : 0;
  const safeShares = isPositiveFinite(shares) ? shares : 0;

  const entryEstimate = computeTradeFeeEstimate({
    market,
    notional: safeEntry * safeShares,
    shares: safeShares,
    broker: brokerProfile,
    sideCount: 1,
  });
  const exitEstimate = computeTradeFeeEstimate({
    market,
    notional: safeSimulated * safeShares,
    shares: safeShares,
    broker: brokerProfile,
    sideCount: 1,
  });

  const entryFees = round2(entryEstimate.totalCost);
  const exitFees = round2(exitEstimate.totalCost);
  const roundTripFees = round2(entryFees + exitFees);
  const stampDutyTotal = round2(
    entryEstimate.stampDutyOneWay + exitEstimate.stampDutyOneWay,
  );
  const netPnlAmount = round2(evaluation.pnlAmount - roundTripFees);
  const netAccountImpactPct =
    isPositiveFinite(accountSize)
      ? round2((netPnlAmount / accountSize) * 100)
      : 0;

  let feeAdjustedBreakEvenPrice = round2(safeEntry);
  if (safeEntry > 0 && safeShares > 0) {
    feeAdjustedBreakEvenPrice =
      direction === "SHORT"
        ? round2(Math.max(0, safeEntry - roundTripFees / safeShares))
        : round2(safeEntry + roundTripFees / safeShares);
  }

  return {
    roundTripFees,
    entryFees,
    exitFees,
    stampDutyTotal,
    netPnlAmount,
    netAccountImpactPct,
    feeAdjustedBreakEvenPrice,
    brokerLabel,
  };
}

/**
 * Builds a deterministic, HKEX Rule 501 tick-snapped price-alert specification
 * from any simulated What-If price distinct from the plan entry price.
 */
export function buildWhatIfAlertSpec(
  input: BuildWhatIfAlertSpecInput,
): WhatIfAlertSpec | null {
  const { ticker, simulatedPrice, entryPrice, stopPrice, direction } = input;
  const normalizedTicker = ticker.trim().toUpperCase();
  if (
    !normalizedTicker ||
    !isPositiveFinite(simulatedPrice) ||
    !isPositiveFinite(entryPrice)
  ) {
    return null;
  }

  const isHkex = isHkexInstrument(normalizedTicker, input.currencyPrefix);
  const currencyPrefix =
    input.currencyPrefix?.trim() || (isHkex ? "HK$" : "$");

  const rawRoundedPrice = round2(simulatedPrice);
  const price = isHkex
    ? roundToHkexTick(simulatedPrice, "nearest")
    : rawRoundedPrice;
  const safeEntry = round2(entryPrice);

  if (!isPositiveFinite(price) || Math.abs(price - safeEntry) < 1e-6) {
    return null;
  }

  const isHkexTickSnapped =
    isHkex && Math.abs(price - rawRoundedPrice) > 1e-6;
  const safeStop = isPositiveFinite(stopPrice) ? round2(stopPrice) : null;

  let kind: LevelAlertKind;
  let alertDirection: LevelAlertDirection;
  let label: string;

  if (direction === "LONG") {
    if (price > safeEntry) {
      kind = "target";
      alertDirection = "above";
      label = "What-If Target";
    } else if (safeStop != null && price <= safeStop + 1e-6) {
      kind = "stop";
      alertDirection = "below";
      label = "What-If Stop";
    } else {
      kind = "entry";
      alertDirection = "below";
      label = "What-If Pullback";
    }
  } else if (price < safeEntry) {
    kind = "target";
    alertDirection = "below";
    label = "What-If Target";
  } else if (safeStop != null && price >= safeStop - 1e-6) {
    kind = "stop";
    alertDirection = "above";
    label = "What-If Stop";
  } else {
    kind = "entry";
    alertDirection = "above";
    label = "What-If Bounce";
  }

  return {
    id: `${normalizedTicker}:whatif:${alertDirection}:${formatAlertIdPrice(price)}`,
    ticker: normalizedTicker,
    kind,
    label,
    price,
    direction: alertDirection,
    currencyPrefix,
    isHkexTickSnapped,
  };
}

/**
 * Formats a crisp 1-line Markdown scenario summary for clipboard sharing,
 * including HKEX Rule 501 tick-snapped execution price for `.HK` tickers.
 */
export function buildWhatIfScenarioSummary(
  input: BuildWhatIfScenarioSummaryInput,
): string {
  const {
    ticker,
    direction,
    currencyPrefix,
    entryPrice,
    stopPrice,
    shares,
    evaluation,
    boardLotSize,
    boardLots,
    feeImpact,
  } = input;

  const maskMoney = Boolean(input.hideMoney);
  const normalizedTicker = ticker.trim().toUpperCase() || "TICKER";
  const isHkex = isHkexInstrument(normalizedTicker, currencyPrefix);
  const prefix = currencyPrefix.trim() || (isHkex ? "HK$" : "$");

  const simPriceText = fmtPrice(evaluation.simulatedPrice, prefix);
  const moveText = formatSignedPct(evaluation.pctFromEntry);
  const entryText = fmtPrice(entryPrice, prefix);
  const stopText = fmtPrice(stopPrice, prefix);
  const pnlText = maskMoney
    ? WHAT_IF_HIDDEN_TEXT_MONEY
    : formatSignedPnl(evaluation.pnlAmount, prefix);
  const rText = formatSignedR(evaluation.rMultiple);
  const acctText = formatSignedPct(evaluation.accountImpactPct);
  const zoneLabel = zoneMeta(evaluation.zone).label;

  const sizeText =
    boardLotSize != null && boardLots != null
      ? `${shares.toLocaleString("en-US")} sh (${boardLots} ${boardLots === 1 ? "lot" : "lots"})`
      : `${shares.toLocaleString("en-US")} sh`;

  let hkexSegment = "";
  if (isHkex && isPositiveFinite(evaluation.simulatedPrice)) {
    const snappedPrice = roundToHkexTick(evaluation.simulatedPrice, "nearest");
    const tickSize = getHkexTickSize(evaluation.simulatedPrice);
    hkexSegment = ` · HKEX Tick ${fmtHkexTickPrice(snappedPrice, prefix)} (${formatHkexTickSize(tickSize)} grid)`;
  }

  const baseSummary = `**${normalizedTicker} (${direction} What-If)** @ ${simPriceText} (${moveText} vs ${entryText} entry${hkexSegment}) | P&L ${pnlText} (${rText}, ${acctText} acct) | Stop ${stopText} · ${sizeText} [${zoneLabel}]`;

  if (!feeImpact) {
    return baseSummary;
  }

  const feesText = maskMoney
    ? WHAT_IF_HIDDEN_TEXT_MONEY
    : fmtPrice(feeImpact.roundTripFees, prefix);
  const netPnlText = maskMoney
    ? WHAT_IF_HIDDEN_TEXT_MONEY
    : formatSignedPnl(feeImpact.netPnlAmount, prefix);
  const bePriceText = fmtPrice(feeImpact.feeAdjustedBreakEvenPrice, prefix);

  const feeLine = maskMoney
    ? `Net after ${feeImpact.brokerLabel} fees (${feesText}): ${netPnlText} · Fee break-even ${bePriceText}`
    : `Net after ${feeImpact.brokerLabel} fees (-${feesText}): ${netPnlText} · Fee break-even ${bePriceText}`;

  return `${baseSummary}\n${feeLine}`;
}

/**
 * Steps a simulated What-If price cleanly by `-1` or `+1` tick:
 * - For HKEX (`.HK`), obeys official HKEX Rule 501 spread ticks including
 *   exact band-boundary crossings (e.g. `HK$100.00 -> HK$99.95`, `HK$200.00 -> HK$200.20`).
 * - For US equities, steps by `bounds.step` and rounds cleanly to 2 decimals.
 * - Always clamps within `[bounds.minPrice, bounds.maxPrice]`.
 */
export function stepWhatIfPrice(
  currentPrice: number,
  delta: -1 | 1,
  bounds: Pick<WhatIfBoundsResult, "minPrice" | "maxPrice" | "step">,
  isHkex: boolean,
): number {
  const safeMin = Number.isFinite(bounds.minPrice) ? bounds.minPrice : 0.01;
  const safeMax = Number.isFinite(bounds.maxPrice)
    ? Math.max(safeMin, bounds.maxPrice)
    : safeMin;
  const safeCurrent = Number.isFinite(currentPrice)
    ? clamp(currentPrice, safeMin, safeMax)
    : safeMin;

  if (isHkex) {
    const tick =
      delta < 0
        ? getHkexTickSize(Math.max(0.01, safeCurrent - 1e-6))
        : getHkexTickSize(Math.max(0.01, safeCurrent));
    const rawNext = safeCurrent + delta * tick;
    const snapped = roundToHkexTick(Math.max(0.001, rawNext), "nearest");
    return clamp(snapped, safeMin, safeMax);
  }

  const step =
    Number.isFinite(bounds.step) && bounds.step > 0 ? bounds.step : 0.01;
  const next = round2(safeCurrent + delta * step);
  return clamp(next, safeMin, safeMax);
}

/**
 * Formats a concise <=200-char private per-ticker note capturing the simulated
 * What-If exit price, projected gross P&L, R-multiple, and account impact —
 * appending net after-fee P&L and fee break-even when broker fees are active.
 */
export function buildWhatIfNoteText(input: BuildWhatIfNoteInput): string {
  const {
    direction,
    currencyPrefix,
    entryPrice,
    stopPrice,
    evaluation,
    feeImpact,
  } = input;

  const maskMoney = Boolean(input.hideMoney);
  const prefix = currencyPrefix.trim() || "$";
  const simPriceText = fmtPrice(evaluation.simulatedPrice, prefix);
  const moveText = formatSignedPct(evaluation.pctFromEntry);
  const pnlText = maskMoney
    ? WHAT_IF_HIDDEN_TEXT_MONEY
    : formatSignedPnl(evaluation.pnlAmount, prefix);
  const rText = formatSignedR(evaluation.rMultiple);
  const acctText = formatSignedPct(evaluation.accountImpactPct);

  const core = `What-If ${direction} @ ${simPriceText} (${moveText}): ${pnlText} (${rText}, ${acctText} acct)`;

  if (feeImpact) {
    const netPnlText = maskMoney
      ? WHAT_IF_HIDDEN_TEXT_MONEY
      : formatSignedPnl(feeImpact.netPnlAmount, prefix);
    const feesText = maskMoney
      ? WHAT_IF_HIDDEN_TEXT_MONEY
      : fmtPrice(feeImpact.roundTripFees, prefix);
    const bePriceText = fmtPrice(feeImpact.feeAdjustedBreakEvenPrice, prefix);
    const withBroker = maskMoney
      ? `${core} | Net ${netPnlText} (${feeImpact.brokerLabel} fees ${feesText}) · Fee break-even ${bePriceText}`
      : `${core} | Net ${netPnlText} (${feeImpact.brokerLabel} -${feesText}) · Fee break-even ${bePriceText}`;
    if (withBroker.length <= TICKER_NOTE_MAX_LENGTH) {
      return withBroker;
    }
    const compact = maskMoney
      ? `${core} | Net ${netPnlText} · BE ${bePriceText}`
      : `${core} | Net ${netPnlText} (-${feesText}) · BE ${bePriceText}`;
    return compact.slice(0, TICKER_NOTE_MAX_LENGTH).trim();
  }

  const entryText = fmtPrice(entryPrice, prefix);
  const stopText = fmtPrice(stopPrice, prefix);
  const fullGross = `${core} · Entry ${entryText} · Stop ${stopText}`;
  if (fullGross.length <= TICKER_NOTE_MAX_LENGTH) {
    return fullGross;
  }
  return core.slice(0, TICKER_NOTE_MAX_LENGTH).trim();
}

export interface ParseWhatIfDirectPriceOptions {
  minPrice: number;
  maxPrice: number;
  isHk: boolean;
}

/**
 * Parses a user-typed direct simulated target price (stripping optional
 * `HK$`, `US$`, `$`, commas, and whitespace), clamps strictly into
 * `[minPrice, maxPrice]`, and snaps cleanly onto the official HKEX Rule 501
 * spread tick (when `isHk` is true) or 2 decimal places (US equities).
 *
 * Returns `null` for blank, non-numeric, `NaN`, non-finite, or `<= 0` inputs.
 */
export function parseWhatIfDirectPrice(
  raw: string,
  opts: ParseWhatIfDirectPriceOptions,
): number | null {
  if (typeof raw !== "string") return null;
  if (
    !Number.isFinite(opts.minPrice) ||
    !Number.isFinite(opts.maxPrice) ||
    opts.minPrice < 0 ||
    opts.maxPrice <= 0 ||
    opts.maxPrice < opts.minPrice
  ) {
    return null;
  }

  const cleaned = raw
    .trim()
    .replace(/^(?:HK|US)\s*\$/i, "")
    .replace(/\$/g, "")
    .replace(/,/g, "")
    .replace(/\s+/g, "");

  if (!cleaned || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) {
    return null;
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }

  const clamped = clamp(parsed, opts.minPrice, opts.maxPrice);
  if (opts.isHk) {
    const snapped = roundToHkexTick(clamped, "nearest");
    return normalizeZero(clamp(snapped, opts.minPrice, opts.maxPrice));
  }

  const rounded = Math.round((clamped + Number.EPSILON) * 100) / 100;
  return normalizeZero(clamp(rounded, opts.minPrice, opts.maxPrice));
}

function safeRoundedDiff(current: number, baseline: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(baseline)) return 0;
  return round2(current - baseline);
}

/**
 * Computes exact rounded deltas (`Current B − Pinned A`) for price, % vs A,
 * R-multiple, gross P&L, account equity impact, and optional net after-fee P&L.
 * Defensively normalizes `-0` and non-finite operands.
 */
export function computeWhatIfScenarioDelta(
  params: ComputeWhatIfScenarioDeltaInput,
): WhatIfScenarioDelta {
  const { baseline, current, baselineFeeImpact, currentFeeImpact } = params;

  const priceDelta = safeRoundedDiff(
    current.simulatedPrice,
    baseline.simulatedPrice,
  );
  const priceDeltaPct =
    Number.isFinite(current.simulatedPrice) &&
    Number.isFinite(baseline.simulatedPrice) &&
    baseline.simulatedPrice > 0
      ? round2(
          ((current.simulatedPrice - baseline.simulatedPrice) /
            baseline.simulatedPrice) *
            100,
        )
      : 0;
  const rDelta = safeRoundedDiff(current.rMultiple, baseline.rMultiple);
  const pnlDelta = safeRoundedDiff(current.pnlAmount, baseline.pnlAmount);
  const accountImpactDeltaPct = safeRoundedDiff(
    current.accountImpactPct,
    baseline.accountImpactPct,
  );
  const netPnlDelta =
    baselineFeeImpact != null && currentFeeImpact != null
      ? safeRoundedDiff(
          currentFeeImpact.netPnlAmount,
          baselineFeeImpact.netPnlAmount,
        )
      : null;

  return {
    priceDelta,
    priceDeltaPct,
    rDelta,
    pnlDelta,
    accountImpactDeltaPct,
    netPnlDelta,
  };
}

/**
 * Formats a crisp Markdown comparison snippet contrasting `Pinned A` vs
 * `Current B`, including signed price/%/R/P&L deltas and optional net
 * after-fee delta. Strictly redacts all personal dollar figures to `[Hidden]`
 * when `hideMoney` is enabled while preserving prices, `%`, and R-multiples.
 */
export function buildWhatIfComparisonSummary(
  input: BuildWhatIfComparisonSummaryInput,
): string {
  const {
    ticker,
    direction,
    currencyPrefix,
    baseline,
    current,
    baselineFeeImpact,
    currentFeeImpact,
  } = input;

  const maskMoney = Boolean(input.hideMoney);
  const normalizedTicker = ticker.trim().toUpperCase() || "TICKER";
  const isHkex = isHkexInstrument(normalizedTicker, currencyPrefix);
  const prefix = currencyPrefix.trim() || (isHkex ? "HK$" : "$");

  const delta = computeWhatIfScenarioDelta({
    baseline,
    current,
    baselineFeeImpact,
    currentFeeImpact,
  });

  const aPriceText = fmtPrice(baseline.simulatedPrice, prefix);
  const aRText = formatSignedR(baseline.rMultiple);
  const aPnlText = maskMoney
    ? WHAT_IF_HIDDEN_TEXT_MONEY
    : formatSignedPnl(baseline.pnlAmount, prefix);

  const bPriceText = fmtPrice(current.simulatedPrice, prefix);
  const bRText = formatSignedR(current.rMultiple);
  const bPnlText = maskMoney
    ? WHAT_IF_HIDDEN_TEXT_MONEY
    : formatSignedPnl(current.pnlAmount, prefix);

  const deltaPriceText = formatSignedPriceDelta(delta.priceDelta, prefix);
  const deltaPctText = formatSignedPct(delta.priceDeltaPct);
  const deltaRText = formatSignedR(delta.rDelta);
  const deltaPnlText = maskMoney
    ? WHAT_IF_HIDDEN_TEXT_MONEY
    : formatSignedPnl(delta.pnlDelta, prefix);
  const deltaAcctText = formatSignedPct(delta.accountImpactDeltaPct);

  const lines = [
    `**${normalizedTicker} (${direction} What-If A vs B)**`,
    `Pinned A: ${aPriceText} (${aRText}, ${aPnlText}) | Current B: ${bPriceText} (${bRText}, ${bPnlText})`,
    `Delta (B - A): ${deltaPriceText} (${deltaPctText}) | ${deltaRText} | P&L ${deltaPnlText} (${deltaAcctText} acct)`,
  ];

  if (
    delta.netPnlDelta !== null &&
    baselineFeeImpact != null &&
    currentFeeImpact != null
  ) {
    const brokerLabel =
      currentFeeImpact.brokerLabel || baselineFeeImpact.brokerLabel;
    const netDeltaText = maskMoney
      ? WHAT_IF_HIDDEN_TEXT_MONEY
      : formatSignedPnl(delta.netPnlDelta, prefix);
    const netAText = maskMoney
      ? WHAT_IF_HIDDEN_TEXT_MONEY
      : formatSignedPnl(baselineFeeImpact.netPnlAmount, prefix);
    const netBText = maskMoney
      ? WHAT_IF_HIDDEN_TEXT_MONEY
      : formatSignedPnl(currentFeeImpact.netPnlAmount, prefix);
    lines.push(
      `Net After-Fee Delta (${brokerLabel}): ${netDeltaText} (A ${netAText} -> B ${netBText})`,
    );
  }

  return lines.join("\n");
}

function resolveNetBreakEvenTargetPrice(params: {
  ticker: string;
  entryPrice: number;
  stopPrice: number;
  shares: number;
  direction: WhatIfDirection;
  accountSize: number;
  broker: BrokerFeeProfileId;
  bounds: Pick<WhatIfBoundsResult, "minPrice" | "maxPrice">;
  isHkex: boolean;
  initialBreakEvenPrice: number;
}): number {
  const {
    ticker,
    entryPrice,
    stopPrice,
    shares,
    direction,
    accountSize,
    broker,
    bounds,
    isHkex,
    initialBreakEvenPrice,
  } = params;

  const snapCandidate = (raw: number): number => {
    const clamped = clamp(raw, bounds.minPrice, bounds.maxPrice);
    if (isHkex) {
      const snapped = roundToHkexTick(
        clamped,
        direction === "SHORT" ? "down" : "up",
      );
      return normalizeZero(clamp(snapped, bounds.minPrice, bounds.maxPrice));
    }
    return normalizeZero(
      clamp(round2(clamped), bounds.minPrice, bounds.maxPrice),
    );
  };

  let candidate = snapCandidate(initialBreakEvenPrice);

  for (let i = 0; i < 2; i += 1) {
    const evalAtCandidate = evaluateWhatIfPrice({
      simulatedPrice: candidate,
      entryPrice,
      stopPrice,
      shares,
      direction,
      accountSize,
    });
    const feeAtCandidate = evaluateWhatIfWithFees({
      ticker,
      entryPrice,
      simulatedPrice: evalAtCandidate.simulatedPrice,
      shares,
      direction,
      accountSize,
      evaluation: evalAtCandidate,
      broker,
    });
    const nextCandidate = snapCandidate(feeAtCandidate.feeAdjustedBreakEvenPrice);
    if (Math.abs(nextCandidate - candidate) < 1e-6) {
      break;
    }
    candidate = nextCandidate;
  }

  return candidate;
}

export function WhatIfPriceSimulator({
  ticker,
  currencyPrefix,
  entryPrice,
  stopPrice,
  shares,
  direction,
  accountSize,
  boardLotSize,
  boardLots,
}: WhatIfPriceSimulatorProps) {
  const bounds = useMemo(
    () =>
      computeWhatIfBounds({
        entryPrice,
        stopPrice,
        direction,
      }),
    [entryPrice, stopPrice, direction],
  );

  const levelAlerts = useLevelAlerts();
  const riskProfile = usePersonalRiskProfile();
  const normalizedTicker = ticker.trim().toUpperCase();
  const isHk = normalizedTicker.endsWith(".HK");
  const isHkex = isHkexInstrument(normalizedTicker, currencyPrefix);
  const resolvedCurrencyPrefix =
    currencyPrefix.trim() || (isHkex ? "HK$" : "$");
  const brokerProfile = resolveBrokerFeeProfile(riskProfile.preferredBroker);
  const brokerLabel = getBrokerFeeProfileLabel(brokerProfile);

  const anchorKey = `${normalizedTicker}|${direction}|${round2(entryPrice)}|${round2(stopPrice)}`;

  const [selection, setSelection] = useState<{
    anchorKey: string;
    price: number;
  } | null>(null);
  const [pinnedSelection, setPinnedSelection] = useState<{
    anchorKey: string;
    price: number;
  } | null>(null);
  const [directPriceDraftState, setDirectPriceDraftState] = useState<{
    anchorKey: string;
    value: string;
  } | null>(null);
  const [includeFees, setIncludeFees] = useState(false);
  const [hideMoney, setHideMoney] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedCompareKey, setCopiedCompareKey] = useState<string | null>(null);
  const [savedNoteKey, setSavedNoteKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyCompareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextDirectBlurRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (copyCompareTimerRef.current) {
        clearTimeout(copyCompareTimerRef.current);
        copyCompareTimerRef.current = null;
      }
      if (saveNoteTimerRef.current) {
        clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  if (!bounds || !isPositiveFinite(shares)) {
    return null;
  }

  const simulatedPrice =
    selection && selection.anchorKey === anchorKey
      ? clamp(selection.price, bounds.minPrice, bounds.maxPrice)
      : bounds.defaultPrice;

  const evaluation = evaluateWhatIfPrice({
    simulatedPrice,
    entryPrice,
    stopPrice,
    shares,
    direction,
    accountSize,
  });

  const feeImpact = includeFees
    ? evaluateWhatIfWithFees({
        ticker: normalizedTicker,
        entryPrice,
        simulatedPrice: evaluation.simulatedPrice,
        shares,
        direction,
        accountSize,
        evaluation,
        broker: brokerProfile,
      })
    : null;

  const directPriceDraft =
    directPriceDraftState && directPriceDraftState.anchorKey === anchorKey
      ? directPriceDraftState.value
      : "";

  const netBeTargetPrice =
    includeFees &&
    feeImpact != null &&
    Number.isFinite(feeImpact.feeAdjustedBreakEvenPrice)
      ? resolveNetBreakEvenTargetPrice({
          ticker: normalizedTicker,
          entryPrice,
          stopPrice,
          shares,
          direction,
          accountSize,
          broker: brokerProfile,
          bounds,
          isHkex,
          initialBreakEvenPrice: feeImpact.feeAdjustedBreakEvenPrice,
        })
      : null;

  const isNetBeActive =
    netBeTargetPrice != null &&
    Math.abs(simulatedPrice - netBeTargetPrice) < 0.005;

  const alertSpec = buildWhatIfAlertSpec({
    ticker: normalizedTicker,
    simulatedPrice: evaluation.simulatedPrice,
    entryPrice,
    stopPrice,
    direction,
    currencyPrefix: resolvedCurrencyPrefix,
  });

  const isAlertArmed = Boolean(
    alertSpec && levelAlerts.some((rule) => rule.id === alertSpec.id),
  );

  const activeCopyKey = `${anchorKey}|${evaluation.simulatedPrice}|${shares}|${round2(accountSize)}|${includeFees ? brokerProfile : "gross"}|${hideMoney ? "hidden" : "visible"}`;
  const isCopied = copiedKey === activeCopyKey;
  const isNoteSaved = savedNoteKey === activeCopyKey;

  const pinnedPrice =
    pinnedSelection && pinnedSelection.anchorKey === anchorKey
      ? clamp(pinnedSelection.price, bounds.minPrice, bounds.maxPrice)
      : null;

  const pinnedEvaluation =
    pinnedPrice != null
      ? evaluateWhatIfPrice({
          simulatedPrice: pinnedPrice,
          entryPrice,
          stopPrice,
          shares,
          direction,
          accountSize,
        })
      : null;

  const pinnedFeeImpact =
    includeFees && pinnedEvaluation != null
      ? evaluateWhatIfWithFees({
          ticker: normalizedTicker,
          entryPrice,
          simulatedPrice: pinnedEvaluation.simulatedPrice,
          shares,
          direction,
          accountSize,
          evaluation: pinnedEvaluation,
          broker: brokerProfile,
        })
      : null;

  const scenarioDelta =
    pinnedEvaluation != null
      ? computeWhatIfScenarioDelta({
          baseline: pinnedEvaluation,
          current: evaluation,
          baselineFeeImpact: pinnedFeeImpact,
          currentFeeImpact: feeImpact,
        })
      : null;

  const isAtPinnedPrice =
    pinnedPrice != null && Math.abs(simulatedPrice - pinnedPrice) < 0.005;
  const activeCompareCopyKey =
    pinnedEvaluation != null
      ? `${activeCopyKey}|pin:${pinnedEvaluation.simulatedPrice}`
      : null;
  const isCompareCopied =
    activeCompareCopyKey != null && copiedCompareKey === activeCompareCopyKey;
  const isAtMinPrice = simulatedPrice <= bounds.minPrice + 1e-6;
  const isAtMaxPrice = simulatedPrice >= bounds.maxPrice - 1e-6;
  const downTickSize = isHkex
    ? getHkexTickSize(Math.max(0.01, simulatedPrice - 1e-6))
    : bounds.step;
  const upTickSize = isHkex
    ? getHkexTickSize(Math.max(0.01, simulatedPrice))
    : bounds.step;

  const isMovedOffDefault = Math.abs(simulatedPrice - bounds.defaultPrice) >= 0.005;
  const span = bounds.maxPrice - bounds.minPrice;
  const toPercent = (price: number): number =>
    clamp(((price - bounds.minPrice) / span) * 100, 0, 100);

  const thumbPct = toPercent(simulatedPrice);
  const entryPct = toPercent(entryPrice);
  const stopPct = toPercent(stopPrice);
  const pinnedPct = pinnedPrice != null ? toPercent(pinnedPrice) : null;

  // Active displacement bar stretched cleanly from Entry -> Thumb
  const fillLeftPct = Math.min(entryPct, thumbPct);
  const fillWidthPct = Math.abs(thumbPct - entryPct);

  const activeZone = zoneMeta(evaluation.zone);
  const pnlColor =
    evaluation.pnlAmount > 0
      ? "var(--al-green-fg)"
      : evaluation.pnlAmount < 0
        ? "var(--al-red-fg)"
        : "var(--al-on-surface-muted)";
  const rColor =
    round2(evaluation.rMultiple) > 0
      ? "var(--al-green-fg)"
      : round2(evaluation.rMultiple) < 0
        ? "var(--al-red-fg)"
        : "var(--al-on-surface-muted)";
  const accountColor =
    evaluation.pnlAmount > 0
      ? "var(--al-green-fg)"
      : evaluation.pnlAmount < 0
        ? "var(--al-red-fg)"
        : "var(--al-on-surface-muted)";

  const thumbAccent =
    evaluation.zone === "profit"
      ? "var(--al-bullish)"
      : evaluation.zone === "gap_danger" || evaluation.zone === "loss"
        ? "var(--al-bearish)"
        : "var(--al-gold)";

  // Solid opaque zone track segments oriented strictly along the ascending price axis
  const dangerLeftPct = direction === "LONG" ? 0 : stopPct;
  const dangerWidthPct = direction === "LONG" ? stopPct : 100 - stopPct;
  const riskLeftPct = Math.min(stopPct, entryPct);
  const riskWidthPct = Math.abs(entryPct - stopPct);
  const profitLeftPct = direction === "LONG" ? entryPct : 0;
  const profitWidthPct = direction === "LONG" ? 100 - entryPct : entryPct;

  const activePresetId =
    bounds.presets.find(
      (preset) => Math.abs(simulatedPrice - preset.price) < 0.005,
    )?.id ?? null;

  const sizeCaption =
    boardLotSize != null && boardLots != null
      ? `${shares.toLocaleString("en-US")} sh (${boardLots} ${boardLots === 1 ? "lot" : "lots"})`
      : `${shares.toLocaleString("en-US")} sh`;

  const formattedReadout = `${fmtPrice(evaluation.simulatedPrice, currencyPrefix)} (${formatSignedPct(evaluation.pctFromEntry)})`;

  function setDirectPriceDraft(value: string) {
    setDirectPriceDraftState(value ? { anchorKey, value } : null);
  }

  function handlePriceUpdate(nextPrice: number) {
    if (!Number.isFinite(nextPrice)) return;
    setSelection({
      anchorKey,
      price: clamp(round2(nextPrice), bounds!.minPrice, bounds!.maxPrice),
    });
  }

  function commitDirectPrice(rawDraft: string) {
    const parsed = parseWhatIfDirectPrice(rawDraft, {
      minPrice: bounds!.minPrice,
      maxPrice: bounds!.maxPrice,
      isHk: isHkex,
    });
    setDirectPriceDraft("");
    if (parsed == null) return;
    setSelection({
      anchorKey,
      price: parsed,
    });
    playDeskSound("tick");
  }

  function handleDirectPriceKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key === "Enter") {
      event.preventDefault();
      skipNextDirectBlurRef.current = true;
      commitDirectPrice(directPriceDraft);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      skipNextDirectBlurRef.current = true;
      setDirectPriceDraft("");
    }
  }

  function handleDirectPriceBlur() {
    if (skipNextDirectBlurRef.current) {
      skipNextDirectBlurRef.current = false;
      return;
    }
    if (!directPriceDraft) return;
    commitDirectPrice(directPriceDraft);
  }

  function handleJumpToNetBreakEven() {
    if (netBeTargetPrice == null) return;
    setSelection({
      anchorKey,
      price: netBeTargetPrice,
    });
    setDirectPriceDraft("");
    playDeskSound("tick");
  }

  function handleStepPrice(delta: -1 | 1) {
    if (!bounds) return;
    const nextPrice = stepWhatIfPrice(simulatedPrice, delta, bounds, isHkex);
    if (Math.abs(nextPrice - simulatedPrice) < 1e-6) return;
    handlePriceUpdate(nextPrice);
    playDeskSound("tick");
  }

  function handleSaveToNote() {
    if (!normalizedTicker) return;
    const noteText = buildWhatIfNoteText({
      direction,
      currencyPrefix: resolvedCurrencyPrefix,
      entryPrice,
      stopPrice,
      evaluation,
      feeImpact: includeFees ? feeImpact : null,
      hideMoney,
    });

    const saved = saveTickerNote(normalizedTicker, noteText);
    if (!saved || !mountedRef.current) return;

    playDeskSound("complete");
    setSavedNoteKey(activeCopyKey);
    if (saveNoteTimerRef.current) {
      clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteKey(null);
      }
      saveNoteTimerRef.current = null;
    }, 2000);
  }

  function handleToggleAlert() {
    if (!alertSpec) return;
    if (isAlertArmed) {
      removeLevelAlert(alertSpec.id);
      return;
    }

    const created = upsertSingleLevelAlert({
      id: alertSpec.id,
      ticker: alertSpec.ticker,
      kind: alertSpec.kind,
      label: alertSpec.label,
      price: alertSpec.price,
      direction: alertSpec.direction,
      currencyPrefix: alertSpec.currencyPrefix,
      armedSpot: entryPrice,
    });
    if (!created) return;

    playDeskSound("arm");
  }

  function handleToggleFees() {
    setIncludeFees((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleHideMoney() {
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }

  async function handleCopyScenario() {
    const summary = buildWhatIfScenarioSummary({
      ticker: normalizedTicker,
      direction,
      currencyPrefix: resolvedCurrencyPrefix,
      entryPrice,
      stopPrice,
      shares,
      evaluation,
      boardLotSize,
      boardLots,
      feeImpact: includeFees ? feeImpact : null,
      hideMoney,
    });

    const ok = await copyTextToClipboard(summary);
    if (!ok || !mountedRef.current) return;

    playDeskSound("tick");
    setCopiedKey(activeCopyKey);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedKey(null);
      }
      copyTimerRef.current = null;
    }, 2000);
  }

  function handleTogglePin() {
    if (pinnedPrice != null && isAtPinnedPrice) {
      setPinnedSelection(null);
      setCopiedCompareKey(null);
      if (copyCompareTimerRef.current) {
        clearTimeout(copyCompareTimerRef.current);
        copyCompareTimerRef.current = null;
      }
      playDeskSound("tick");
      return;
    }

    setPinnedSelection({
      anchorKey,
      price: simulatedPrice,
    });
    playDeskSound("tick");
  }

  function handleJumpToPinned() {
    if (pinnedPrice == null || isAtPinnedPrice) return;
    setSelection({
      anchorKey,
      price: pinnedPrice,
    });
    setDirectPriceDraft("");
    playDeskSound("tick");
  }

  function handleClearPin() {
    if (pinnedPrice == null) return;
    setPinnedSelection(null);
    setCopiedCompareKey(null);
    if (copyCompareTimerRef.current) {
      clearTimeout(copyCompareTimerRef.current);
      copyCompareTimerRef.current = null;
    }
    playDeskSound("tick");
  }

  async function handleCopyComparison() {
    if (!pinnedEvaluation || !activeCompareCopyKey) return;
    const summary = buildWhatIfComparisonSummary({
      ticker: normalizedTicker,
      direction,
      currencyPrefix: resolvedCurrencyPrefix,
      baseline: pinnedEvaluation,
      current: evaluation,
      baselineFeeImpact: includeFees ? pinnedFeeImpact : null,
      currentFeeImpact: includeFees ? feeImpact : null,
      hideMoney,
    });

    const ok = await copyTextToClipboard(summary);
    if (!ok || !mountedRef.current) return;

    playDeskSound("complete");
    setCopiedCompareKey(activeCompareCopyKey);
    if (copyCompareTimerRef.current) {
      clearTimeout(copyCompareTimerRef.current);
    }
    copyCompareTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedCompareKey(null);
      }
      copyCompareTimerRef.current = null;
    }, 2000);
  }

  const formattedAlertPrice = alertSpec
    ? fmtHkexTickPrice(alertSpec.price, alertSpec.currencyPrefix)
    : null;

  return (
    <div
      data-testid="what-if-price-simulator"
      data-zone={evaluation.zone}
      data-direction={direction}
      aria-label={`Interactive What-If price simulator for ${ticker}`}
      className="al-print-hide print:hidden min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-3 sm:p-3.5"
    >
      {/* Header Row */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="al-eyebrow inline-flex items-center gap-1.5">
            <SlidersHorizontal
              className="size-3 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Interactive What-If Simulator</span>
          </span>
          <span
            data-testid="what-if-zone-pill"
            className={cn(
              "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold leading-4",
              activeZone.pillClassName,
            )}
          >
            {activeZone.label}
          </span>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <div
            data-testid="what-if-stepper-group"
            className="inline-flex min-w-0 max-w-full items-center gap-1.5"
          >
            <button
              type="button"
              data-testid="what-if-step-down"
              aria-label="Step simulated price down 1 tick"
              disabled={isAtMinPrice}
              onClick={() => handleStepPrice(-1)}
              title={
                isAtMinPrice
                  ? `At minimum simulated price (${fmtPrice(bounds.minPrice, resolvedCurrencyPrefix)})`
                  : `Step down 1 tick (-${isHkex ? formatHkexTickSize(downTickSize) : fmtPrice(downTickSize, resolvedCurrencyPrefix)})`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-[var(--al-outline)] bg-slate-50 text-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                isAtMinPrice
                  ? "cursor-not-allowed opacity-40"
                  : "cursor-pointer hover:border-[var(--al-gold)] hover:text-foreground dark:hover:text-white",
              )}
            >
              <Minus className="size-3 shrink-0" aria-hidden="true" />
            </button>
            <span
              data-testid="what-if-price-readout"
              className="font-mono text-xs font-bold tabular-nums text-foreground sm:text-sm"
            >
              {formattedReadout}
            </span>
            <button
              type="button"
              data-testid="what-if-step-up"
              aria-label="Step simulated price up 1 tick"
              disabled={isAtMaxPrice}
              onClick={() => handleStepPrice(1)}
              title={
                isAtMaxPrice
                  ? `At maximum simulated price (${fmtPrice(bounds.maxPrice, resolvedCurrencyPrefix)})`
                  : `Step up 1 tick (+${isHkex ? formatHkexTickSize(upTickSize) : fmtPrice(upTickSize, resolvedCurrencyPrefix)})`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-[var(--al-outline)] bg-slate-50 text-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                isAtMaxPrice
                  ? "cursor-not-allowed opacity-40"
                  : "cursor-pointer hover:border-[var(--al-gold)] hover:text-foreground dark:hover:text-white",
              )}
            >
              <Plus className="size-3 shrink-0" aria-hidden="true" />
            </button>
          </div>
          <input
            type="text"
            data-testid="what-if-direct-price-input"
            aria-label="Exact simulated target price"
            inputMode="decimal"
            placeholder="Exact price"
            autoComplete="off"
            spellCheck={false}
            value={directPriceDraft}
            onChange={(event) => {
              skipNextDirectBlurRef.current = false;
              setDirectPriceDraft(event.target.value);
            }}
            onKeyDown={handleDirectPriceKeyDown}
            onBlur={handleDirectPriceBlur}
            title={`Type exact target price (${fmtPrice(bounds.minPrice, resolvedCurrencyPrefix)}–${fmtPrice(bounds.maxPrice, resolvedCurrencyPrefix)}) and press Enter`}
            className="al-print-hide print:hidden h-6 w-24 min-w-0 max-w-full rounded-md border border-[var(--al-outline)] bg-white px-2 font-mono text-[11px] font-medium tabular-nums text-foreground placeholder:text-slate-400 transition-colors focus-visible:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#0f172a] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <button
            type="button"
            data-testid="whatif-fee-toggle"
            aria-pressed={includeFees}
            data-active={includeFees ? "true" : "false"}
            onClick={handleToggleFees}
            title={
              includeFees
                ? `Hide estimated ${brokerLabel} fees`
                : `Show net after-fee P&L & fee break-even (${isHk ? `HKEX stamp duty + ${brokerLabel}` : brokerLabel})`
            }
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              includeFees
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-200",
            )}
          >
            <Receipt className="size-3 shrink-0" aria-hidden="true" />
            <span>Est. Fees</span>
          </button>
          <button
            type="button"
            data-testid="what-if-privacy-btn"
            aria-pressed={hideMoney}
            data-hidden={hideMoney ? "true" : "false"}
            aria-label={
              hideMoney
                ? "Show personal dollar P&L figures"
                : "Mask personal dollar P&L figures"
            }
            onClick={handleToggleHideMoney}
            title={
              hideMoney
                ? "Show personal dollar P&L and fee amounts"
                : "Mask personal dollar P&L and fee amounts while keeping prices, %, R-multiple & break-even visible"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              hideMoney
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-200",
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
          {isMovedOffDefault ? (
            <button
              type="button"
              data-testid="what-if-reset-btn"
              onClick={() => {
                setSelection(null);
                setDirectPriceDraft("");
              }}
              title={`Reset simulator to +1R (${fmtPrice(bounds.defaultPrice, currencyPrefix)})`}
              className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200 dark:hover:text-white"
            >
              <RotateCcw className="size-2.5 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* 3-Tile Live Readout Strip */}
      <div className="grid min-w-0 max-w-full grid-cols-3 gap-2">
        <div
          data-testid="what-if-pnl-tile"
          className={cn(
            "min-w-0 rounded-lg border px-2.5 py-2 sm:px-3",
            evaluation.zone === "gap_danger"
              ? "border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-[#2a1219]"
              : "border-[var(--al-outline)] bg-[var(--al-surface-card)]",
          )}
        >
          <div
            className="truncate text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Projected P&amp;L
          </div>
          <div
            data-testid="what-if-pnl"
            className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
            style={{ color: pnlColor }}
          >
            {hideMoney ? (
              WHAT_IF_MASKED_MONEY
            ) : (
              <AnimatedNumber
                value={evaluation.pnlAmount}
                format={(val) => formatSignedPnl(val, currencyPrefix)}
              />
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
          <div
            className="truncate text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            R-Multiple
          </div>
          <div
            data-testid="what-if-r-multiple"
            className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
            style={{ color: rColor }}
          >
            <AnimatedNumber
              value={evaluation.rMultiple}
              format={formatSignedR}
            />
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
          <div
            className="truncate text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Account Impact
          </div>
          <div
            data-testid="what-if-account-pct"
            className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
            style={{ color: accountColor }}
          >
            <AnimatedNumber
              value={evaluation.accountImpactPct}
              format={formatSignedPct}
            />
          </div>
        </div>
      </div>

      {/* Live Fee-Adjusted Reality Strip */}
      {includeFees && feeImpact ? (
        <div
          data-testid="whatif-fee-breakdown"
          data-broker={brokerProfile}
          data-market={isHk ? "HKEX" : "US"}
          aria-label="Estimated broker fee impact"
          className="min-w-0 max-w-full space-y-2 rounded-lg border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-3 py-2 font-mono text-[11px] tabular-nums"
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5 border-b border-[var(--al-outline)] pb-1.5">
            <span className="inline-flex min-w-0 items-center gap-1 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Receipt
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="truncate">
                {`${feeImpact.brokerLabel} · Net Fee Reality`}
              </span>
            </span>
            <span className="min-w-0 break-words text-[10px] text-slate-500 dark:text-slate-400">
              {isHk
                ? `incl. HKEX 0.10% stamp duty (${hideMoney ? WHAT_IF_MASKED_MONEY : fmtPrice(feeImpact.stampDutyTotal, resolvedCurrencyPrefix)})`
                : `Entry ${hideMoney ? WHAT_IF_MASKED_MONEY : fmtPrice(feeImpact.entryFees, resolvedCurrencyPrefix)} + Exit ${hideMoney ? WHAT_IF_MASKED_MONEY : fmtPrice(feeImpact.exitFees, resolvedCurrencyPrefix)}`}
            </span>
          </div>

          <div className="grid min-w-0 max-w-full grid-cols-1 gap-1.5 sm:grid-cols-3 sm:gap-2">
            <div className="flex min-w-0 items-baseline justify-between gap-2 sm:block">
              <div className="shrink-0 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Net P&amp;L
              </div>
              <div
                data-testid="whatif-net-pnl"
                className={cn(
                  "min-w-0 truncate font-mono text-xs font-bold tabular-nums",
                  feeImpact.netPnlAmount > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : feeImpact.netPnlAmount < 0
                      ? "text-red-700 dark:text-red-400"
                      : "text-slate-600 dark:text-slate-300",
                )}
              >
                {hideMoney ? (
                  WHAT_IF_MASKED_MONEY
                ) : (
                  <AnimatedNumber
                    value={feeImpact.netPnlAmount}
                    format={(val) => formatSignedPnl(val, resolvedCurrencyPrefix)}
                  />
                )}
                <span className="ml-1 text-[10px] font-medium opacity-80">
                  {`(${formatSignedPct(feeImpact.netAccountImpactPct)})`}
                </span>
              </div>
            </div>

            <div className="flex min-w-0 items-baseline justify-between gap-2 sm:block">
              <div className="shrink-0 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2-Way Est. Fees
              </div>
              <div
                data-testid="whatif-roundtrip-fees"
                className="min-w-0 break-words font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100"
              >
                {hideMoney ? (
                  WHAT_IF_MASKED_MONEY
                ) : (
                  <AnimatedNumber
                    value={feeImpact.roundTripFees}
                    format={(val) => `-${fmtPrice(val, resolvedCurrencyPrefix)}`}
                  />
                )}
                {isHk ? (
                  <span className="ml-1 font-sans text-[10px] font-normal text-slate-500 dark:text-slate-400">
                    incl. HKEX stamp duty
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex min-w-0 items-baseline justify-between gap-2 sm:block">
              <div className="shrink-0 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Fee Break-Even
              </div>
              <div
                data-testid="whatif-breakeven-price"
                className="min-w-0 truncate font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100"
              >
                <AnimatedNumber
                  value={feeImpact.feeAdjustedBreakEvenPrice}
                  format={(val) => fmtPrice(val, resolvedCurrencyPrefix)}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Scenario A vs B Live Comparison Strip */}
      {pinnedEvaluation && scenarioDelta ? (
        <div
          data-testid="what-if-compare-strip"
          aria-label="Pinned Scenario A versus Current Scenario B comparison"
          className="min-w-0 max-w-full space-y-2 rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-2.5 font-mono text-[11px] tabular-nums"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-b border-[var(--al-outline)] pb-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <Pin
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span
                data-testid="what-if-pin-baseline"
                className="min-w-0 break-words font-mono text-[11px] font-semibold tabular-nums text-slate-800 dark:text-slate-100"
              >
                {`Pinned A: ${fmtPrice(pinnedEvaluation.simulatedPrice, resolvedCurrencyPrefix)} · ${formatSignedR(pinnedEvaluation.rMultiple)} · ${hideMoney ? WHAT_IF_MASKED_MONEY : formatSignedPnl(pinnedEvaluation.pnlAmount, resolvedCurrencyPrefix)}`}
              </span>
            </div>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="what-if-jump-pin-btn"
                disabled={isAtPinnedPrice}
                onClick={handleJumpToPinned}
                title={
                  isAtPinnedPrice
                    ? `Already at Pinned A (${fmtPrice(pinnedEvaluation.simulatedPrice, resolvedCurrencyPrefix)})`
                    : `Jump slider back to Pinned A (${fmtPrice(pinnedEvaluation.simulatedPrice, resolvedCurrencyPrefix)})`
                }
                className={cn(
                  "al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-sans text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  isAtPinnedPrice
                    ? "cursor-not-allowed border-[var(--al-outline)] bg-white text-slate-400 opacity-55 dark:bg-[#0f172a] dark:text-slate-500"
                    : "cursor-pointer border-[var(--al-outline)] bg-white text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-white",
                )}
              >
                <CornerDownLeft className="size-3 shrink-0" aria-hidden="true" />
                <span>Jump to A</span>
              </button>

              <button
                type="button"
                data-testid="what-if-copy-compare-btn"
                data-copied={isCompareCopied ? "true" : "false"}
                onClick={() => void handleCopyComparison()}
                title={`Copy ${normalizedTicker} Scenario A vs B comparison to clipboard`}
                className={cn(
                  "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-sans text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  isCompareCopied
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                    : "border-[var(--al-outline)] bg-white text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-white",
                )}
              >
                {isCompareCopied ? (
                  <>
                    <Check className="size-3 shrink-0" aria-hidden="true" />
                    <span>Copied A/B</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3 shrink-0" aria-hidden="true" />
                    <span>Copy A vs B</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="what-if-clear-pin-btn"
                onClick={handleClearPin}
                title="Clear pinned baseline Scenario A"
                className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2 py-0.5 font-sans text-[11px] font-semibold text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-white"
              >
                <PinOff className="size-3 shrink-0" aria-hidden="true" />
                <span>Clear Pin</span>
              </button>
            </div>
          </div>

          <div className="grid min-w-0 max-w-full grid-cols-1 gap-1.5 sm:grid-cols-3 sm:gap-2">
            <div className="flex min-w-0 items-baseline justify-between gap-2 sm:block">
              <div className="shrink-0 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Delta Price (B − A)
              </div>
              <div
                data-testid="what-if-compare-delta-price"
                className="min-w-0 truncate font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100"
              >
                {isAtPinnedPrice
                  ? "At Pinned A (0.0%)"
                  : `${formatSignedPriceDelta(scenarioDelta.priceDelta, resolvedCurrencyPrefix)} (${formatSignedPct(scenarioDelta.priceDeltaPct)})`}
              </div>
            </div>

            <div className="flex min-w-0 items-baseline justify-between gap-2 sm:block">
              <div className="shrink-0 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Delta R (B − A)
              </div>
              <div
                data-testid="what-if-compare-delta-r"
                className={cn(
                  "min-w-0 truncate font-mono text-xs font-bold tabular-nums",
                  scenarioDelta.rDelta > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : scenarioDelta.rDelta < 0
                      ? "text-red-700 dark:text-red-400"
                      : "text-slate-600 dark:text-slate-300",
                )}
              >
                {formatSignedR(scenarioDelta.rDelta)}
              </div>
            </div>

            <div className="flex min-w-0 items-baseline justify-between gap-2 sm:block">
              <div className="shrink-0 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Delta P&amp;L (B − A)
              </div>
              <div
                data-testid="what-if-compare-delta-pnl"
                className={cn(
                  "min-w-0 truncate font-mono text-xs font-bold tabular-nums",
                  scenarioDelta.pnlDelta > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : scenarioDelta.pnlDelta < 0
                      ? "text-red-700 dark:text-red-400"
                      : "text-slate-600 dark:text-slate-300",
                )}
              >
                {hideMoney
                  ? WHAT_IF_MASKED_MONEY
                  : formatSignedPnl(scenarioDelta.pnlDelta, resolvedCurrencyPrefix)}
                {" "}
                <span className="text-[10px] font-medium opacity-80">
                  {`(${formatSignedPct(scenarioDelta.accountImpactDeltaPct)} acct)`}
                </span>
              </div>
            </div>
          </div>

          {includeFees &&
          scenarioDelta.netPnlDelta !== null &&
          pinnedFeeImpact &&
          feeImpact ? (
            <div className="flex min-w-0 max-w-full flex-wrap items-baseline justify-between gap-2 border-t border-[var(--al-outline)] pt-1.5">
              <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {`Net After-Fee Delta (${feeImpact.brokerLabel})`}
              </span>
              <span
                data-testid="what-if-compare-delta-net"
                className={cn(
                  "min-w-0 truncate font-mono text-xs font-bold tabular-nums",
                  scenarioDelta.netPnlDelta > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : scenarioDelta.netPnlDelta < 0
                      ? "text-red-700 dark:text-red-400"
                      : "text-slate-600 dark:text-slate-300",
                )}
              >
                {hideMoney
                  ? WHAT_IF_MASKED_MONEY
                  : formatSignedPnl(scenarioDelta.netPnlDelta, resolvedCurrencyPrefix)}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Silky Interactive Range Slider layered over Zone Track */}
      <div className="min-w-0 max-w-full space-y-1.5 pt-0.5">
        <div className="relative flex h-8 w-full items-center select-none">
          {/* Solid Opaque Zone Track */}
          <div
            data-testid="what-if-zone-track"
            aria-hidden="true"
            className="pointer-events-none relative h-2.5 w-full overflow-hidden rounded-full border border-[var(--al-outline)] bg-slate-100 dark:bg-[#1e293b]"
          >
            {dangerWidthPct > 0.1 ? (
              <div
                className="absolute top-0 bottom-0 bg-rose-200 dark:bg-[#4c1d28]"
                style={{
                  left: `${dangerLeftPct}%`,
                  width: `${dangerWidthPct}%`,
                }}
              />
            ) : null}
            {riskWidthPct > 0.1 ? (
              <div
                className="absolute top-0 bottom-0 bg-amber-100 dark:bg-[#3a2a0e]"
                style={{
                  left: `${riskLeftPct}%`,
                  width: `${riskWidthPct}%`,
                }}
              />
            ) : null}
            {profitWidthPct > 0.1 ? (
              <div
                className="absolute top-0 bottom-0 bg-emerald-200 dark:bg-[#143d2c]"
                style={{
                  left: `${profitLeftPct}%`,
                  width: `${profitWidthPct}%`,
                }}
              />
            ) : null}
            {/* Active displacement fill from Entry -> Handle */}
            {fillWidthPct > 0.1 ? (
              <div
                data-testid="what-if-active-fill"
                className={cn(
                  "absolute top-0 bottom-0",
                  evaluation.zone === "profit"
                    ? "bg-emerald-500 dark:bg-emerald-500"
                    : evaluation.zone === "loss"
                      ? "bg-amber-500 dark:bg-amber-500"
                      : "bg-rose-500 dark:bg-rose-500",
                )}
                style={{
                  left: `${fillLeftPct}%`,
                  width: `${fillWidthPct}%`,
                }}
              />
            ) : null}
          </div>

          {/* Stop Anchor Tick */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 z-10 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: `${stopPct}%`,
              backgroundColor: "var(--al-bearish)",
            }}
          />

          {/* Entry Anchor Tick */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 z-10 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: `${entryPct}%`,
              backgroundColor: "var(--al-on-surface)",
            }}
          />

          {/* Pinned Baseline A Tick */}
          {pinnedPct !== null ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 z-10 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left: `${pinnedPct}%`,
                backgroundColor: "var(--al-gold)",
              }}
            />
          ) : null}

          {/* Native Accessible 60fps HTML5 Range Slider */}
          <input
            type="range"
            data-testid="what-if-slider"
            aria-label="Simulate exit price"
            aria-valuetext={`${formattedReadout}, ${hideMoney ? "P&L hidden" : formatSignedPnl(evaluation.pnlAmount, currencyPrefix)}, ${formatSignedR(evaluation.rMultiple)}`}
            min={bounds.minPrice}
            max={bounds.maxPrice}
            step={bounds.step}
            value={simulatedPrice}
            onChange={(event) => handlePriceUpdate(Number(event.target.value))}
            className="peer absolute inset-0 z-20 m-0 h-full w-full cursor-ew-resize appearance-none opacity-0"
          />

          {/* Tactile Editorial Handle synchronized to simulatedPrice */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute top-1/2 z-10 flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 shadow-sm",
              "peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--al-gold)] peer-focus-visible:ring-offset-2",
              "peer-active:scale-110",
            )}
            style={{
              left: `${thumbPct}%`,
              backgroundColor: "var(--al-surface-elevated)",
              borderColor: thumbAccent,
              boxShadow: "var(--al-shadow-gold)",
            }}
          >
            <span
              className="size-1.5 rounded-full"
              style={{ backgroundColor: thumbAccent }}
            />
          </div>
        </div>

        {/* Scale Legend */}
        <div
          className="flex min-w-0 max-w-full items-center justify-between gap-2 font-mono text-[10px] tabular-nums"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <span className="truncate">
            {fmtPrice(bounds.minPrice, currencyPrefix)}
          </span>
          <span className="truncate text-center">
            {`Entry ${fmtPrice(entryPrice, currencyPrefix)} · ${sizeCaption}`}
          </span>
          <span className="truncate text-right">
            {fmtPrice(bounds.maxPrice, currencyPrefix)}
          </span>
        </div>
      </div>

      {/* 6 Instant Scenario Snap Chips + Conditional Fee-Adjusted Net BE Pill */}
      <div
        role="group"
        aria-label="What-if price scenarios"
        className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
      >
        {bounds.presets.map((preset) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`what-if-preset-${preset.id}`}
              aria-pressed={isActive}
              data-active={isActive ? "true" : "false"}
              title={`Snap to ${preset.label} (${fmtPrice(preset.price, currencyPrefix)})`}
              onClick={() => handlePriceUpdate(preset.price)}
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                isActive
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-200",
              )}
            >
              {preset.label}
            </button>
          );
        })}
        {netBeTargetPrice != null ? (
          <button
            type="button"
            data-testid="what-if-preset-net_be"
            aria-pressed={isNetBeActive}
            data-active={isNetBeActive ? "true" : "false"}
            title={`Snap to fee-adjusted Net Break-Even (${fmtPrice(netBeTargetPrice, resolvedCurrencyPrefix)})`}
            onClick={handleJumpToNetBreakEven}
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              isNetBeActive
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-200",
            )}
          >
            Net BE
          </button>
        ) : null}
      </div>

      {/* Execution Trigger Action Bar */}
      <div
        data-testid="what-if-action-bar"
        className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-2.5"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {alertSpec && formattedAlertPrice ? (
            <span
              data-testid="what-if-alert-context"
              className="min-w-0 break-words font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {alertSpec.isHkexTickSnapped
                ? `${alertSpec.label} (${alertSpec.direction} ${formattedAlertPrice} · HKEX Rule 501)`
                : `${alertSpec.label} (${alertSpec.direction} ${formattedAlertPrice})`}
            </span>
          ) : (
            <span
              data-testid="what-if-alert-context"
              className="min-w-0 break-words font-mono text-[11px]"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Move slider off Entry (0%) to arm a live price alert
            </span>
          )}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="what-if-arm-alert-btn"
            aria-pressed={isAlertArmed}
            data-armed={isAlertArmed ? "true" : "false"}
            data-alert-kind={alertSpec?.kind ?? ""}
            data-alert-direction={alertSpec?.direction ?? ""}
            data-alert-price={alertSpec ? String(alertSpec.price) : ""}
            disabled={!alertSpec}
            onClick={handleToggleAlert}
            title={
              !alertSpec
                ? "Move slider away from Entry (0%) to arm a price alert"
                : isAlertArmed
                  ? `Remove ${alertSpec.label} alert at ${formattedAlertPrice}`
                  : alertSpec.isHkexTickSnapped
                    ? `Arm live ${alertSpec.label} alert at HKEX Rule 501 tick-snapped price ${formattedAlertPrice} (from ${fmtPrice(evaluation.simulatedPrice, resolvedCurrencyPrefix)})`
                    : `Arm live ${alertSpec.label} alert (${alertSpec.direction} ${formattedAlertPrice})`
            }
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 max-w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              !alertSpec
                ? "cursor-not-allowed border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] opacity-60"
                : isAlertArmed
                  ? "cursor-pointer border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:bg-emerald-950"
                  : "cursor-pointer border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf1cf] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#322810]",
            )}
          >
            {isAlertArmed ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Alert Armed</span>
              </>
            ) : (
              <>
                <Bell className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {formattedAlertPrice
                    ? `Arm Alert @ ${formattedAlertPrice}`
                    : "Arm Alert"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="what-if-pin-btn"
            aria-pressed={isAtPinnedPrice}
            data-pinned={pinnedPrice != null ? "true" : "false"}
            data-at-pin={isAtPinnedPrice ? "true" : "false"}
            onClick={handleTogglePin}
            title={
              pinnedPrice == null
                ? `Pin ${fmtPrice(evaluation.simulatedPrice, resolvedCurrencyPrefix)} as Baseline Scenario A for live A vs B comparison`
                : isAtPinnedPrice
                  ? `Unpin Baseline Scenario A (${fmtPrice(pinnedPrice, resolvedCurrencyPrefix)})`
                  : `Update Baseline Scenario A from ${fmtPrice(pinnedPrice, resolvedCurrencyPrefix)} to ${fmtPrice(evaluation.simulatedPrice, resolvedCurrencyPrefix)}`
            }
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              isAtPinnedPrice
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-200",
            )}
          >
            <Pin className="size-3.5 shrink-0" aria-hidden="true" />
            <span>
              {pinnedPrice == null
                ? "Pin A"
                : isAtPinnedPrice
                  ? "Pinned A"
                  : "Re-Pin A"}
            </span>
          </button>

          <button
            type="button"
            data-testid="what-if-copy-btn"
            onClick={() => void handleCopyScenario()}
            title={`Copy ${normalizedTicker} What-If scenario summary to clipboard`}
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              isCopied
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-foreground hover:border-[var(--al-gold)] hover:bg-[var(--al-hover)]",
            )}
          >
            {isCopied ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy What-If</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="what-if-save-note-btn"
            data-saved={isNoteSaved ? "true" : "false"}
            onClick={handleSaveToNote}
            title={`Save ${normalizedTicker} What-If scenario to private ticker note`}
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              isNoteSaved
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-foreground hover:border-[var(--al-gold)] hover:bg-[var(--al-hover)]",
            )}
          >
            {isNoteSaved ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Saved to Note</span>
              </>
            ) : (
              <>
                <NotebookPen
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Save to Note</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
