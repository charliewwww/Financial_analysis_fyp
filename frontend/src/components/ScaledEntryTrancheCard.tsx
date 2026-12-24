"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BellRing,
  BookOpen,
  Check,
  Copy,
  Eye,
  EyeOff,
  Layers,
  NotebookPen,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import {
  formatHkexTickSize,
  getHkexTickSize,
  isValidHkexTick,
  roundToHkexTick,
  type HkexTickRoundMode,
} from "@/lib/hkex-ticks";
import {
  removeLevelAlert,
  upsertSingleLevelAlert,
  useLevelAlerts,
  type LevelAlertDirection,
} from "@/lib/level-alerts-store";
import {
  usePersonalRiskProfile,
  type PreferredBroker,
} from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  type TradeJournalCurrencyPrefix,
  type TradeJournalDirection,
  type TradeJournalStatus,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";

export type ScaledTranchePreset =
  | "single"
  | "split_50_50"
  | "pyramid_40_35_25"
  | "dip_25_35_40";

export type ScaledEntryDirection = "LONG" | "SHORT";

export interface ScaledTrancheSpec {
  label: string;
  longRole: string;
  shortRole: string;
  weight: number;
  weightPct: number;
  offsetFraction: number;
}

export interface ScaledTranchePresetConfig {
  id: ScaledTranchePreset;
  label: string;
  shortLabel: string;
  description: string;
  specs: readonly ScaledTrancheSpec[];
}

export const SCALED_TRANCHE_PRESETS: readonly ScaledTranchePresetConfig[] = [
  {
    id: "single",
    label: "All-In",
    shortLabel: "All-In (100%)",
    description: "Single limit order at anchor price",
    specs: [
      {
        label: "T1",
        longRole: "Full Entry",
        shortRole: "Full Entry",
        weight: 1,
        weightPct: 100,
        offsetFraction: 0,
      },
    ],
  },
  {
    id: "split_50_50",
    label: "50 / 50",
    shortLabel: "50 / 50 Split",
    description: "2 balanced limit rungs across entry-to-stop band",
    specs: [
      {
        label: "T1",
        longRole: "Starter",
        shortRole: "Starter",
        weight: 0.5,
        weightPct: 50,
        offsetFraction: 0,
      },
      {
        label: "T2",
        longRole: "Pullback",
        shortRole: "Bounce",
        weight: 0.5,
        weightPct: 50,
        offsetFraction: 0.35,
      },
    ],
  },
  {
    id: "pyramid_40_35_25",
    label: "40 / 35 / 25",
    shortLabel: "40 / 35 / 25 Pyramid",
    description: "Front-loaded starter with 2 deeper risk-capped adds",
    specs: [
      {
        label: "T1",
        longRole: "Starter",
        shortRole: "Starter",
        weight: 0.4,
        weightPct: 40,
        offsetFraction: 0,
      },
      {
        label: "T2",
        longRole: "Pullback",
        shortRole: "Bounce",
        weight: 0.35,
        weightPct: 35,
        offsetFraction: 0.3,
      },
      {
        label: "T3",
        longRole: "Deep Dip",
        shortRole: "Deep Bounce",
        weight: 0.25,
        weightPct: 25,
        offsetFraction: 0.6,
      },
    ],
  },
  {
    id: "dip_25_35_40",
    label: "25 / 35 / 40",
    shortLabel: "25 / 35 / 40 Dip-Weighted",
    description: "Back-loaded dip accumulation maximizing blended R:R",
    specs: [
      {
        label: "T1",
        longRole: "Starter",
        shortRole: "Starter",
        weight: 0.25,
        weightPct: 25,
        offsetFraction: 0,
      },
      {
        label: "T2",
        longRole: "Pullback",
        shortRole: "Bounce",
        weight: 0.35,
        weightPct: 35,
        offsetFraction: 0.3,
      },
      {
        label: "T3",
        longRole: "Deep Dip",
        shortRole: "Deep Bounce",
        weight: 0.4,
        weightPct: 40,
        offsetFraction: 0.6,
      },
    ],
  },
] as const;

export type TrancheSpacingMode = "tight" | "standard" | "deep";

export const TRANCHE_SPACING_OPTIONS = [
  {
    id: "tight",
    label: "Tight 0.7×",
    multiplier: 0.7,
    description: "Shallow pullbacks for low-beta HKEX blue chips",
  },
  {
    id: "standard",
    label: "Std 1.0×",
    multiplier: 1.0,
    description: "Balanced entry-to-stop spacing",
  },
  {
    id: "deep",
    label: "Deep 1.35×",
    multiplier: 1.35,
    description: "Wider dip rungs for high-beta swing setups",
  },
] as const;

export interface ScaledTrancheLeg {
  index: number;
  label: string;
  role: string;
  weight: number;
  weightPct: number;
  offsetFraction: number;
  limitPrice: number;
  hkexTickSize: number | null;
  hkexSnappedLimitPrice: number;
  riskPerShare: number;
  allocatedRiskBudget: number;
  shares: number;
  lots: number | null;
  capital: number;
  maxLoss: number;
  distanceFromEntryPct: number;
}

export interface ScaledEntryPlanInput {
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  maxRiskDollars: number;
  maxPositionDollars: number;
  isHkex: boolean;
  boardLot?: number | null;
  preset: ScaledTranchePreset;
  direction?: ScaledEntryDirection;
  snapHkexTicks?: boolean;
  spacingMode?: TrancheSpacingMode;
}

export interface ScaledEntryPlanResult {
  preset: ScaledTranchePreset;
  presetLabel: string;
  spacingMode: TrancheSpacingMode;
  direction: ScaledEntryDirection;
  isHkex: boolean;
  boardLot: number | null;
  hkexTickSize: number | null;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  maxRiskDollars: number;
  maxPositionDollars: number;
  tranches: ScaledTrancheLeg[];
  totalShares: number;
  totalLots: number | null;
  totalCapital: number;
  totalMaxLoss: number;
  blendedEntryPrice: number;
  singleRewardRisk: number;
  blendedRewardRisk: number;
  rrBoostVsSingle: number;
  totalTargetReward: number;
  isCapitalCapped: boolean;
  isBelowOneLot: boolean;
}

export interface ScaledEntryBrokerSheetInput {
  ticker: string;
  currencyPrefix: string;
  brokerLabel?: string | null;
  plan: ScaledEntryPlanResult;
  stopPrice?: number;
  targetPrice?: number;
  /** When true, masks personal dollar totals (Capital, Max Loss, Risk Cap, per-tranche dollar capital/risk) with `[Hidden]`. */
  hideMoney?: boolean;
}

export interface ScaledTrancheBrokerLadderOptions {
  /** When true, masks personal dollar totals (Max Loss) with `[Hidden]` while preserving prices, HKEX ticks, and shares/lots. */
  hideMoney?: boolean;
}

export interface PartialFillOutcome {
  filledCount: number;
  totalActiveCount: number;
  isPartial: boolean;
  filledShares: number;
  filledLots: number | null;
  filledCapital: number;
  filledMaxLoss: number;
  filledAvgEntry: number;
  filledTargetReward: number;
  filledRewardRisk: number;
  capitalDeployedPct: number;
}

export interface ScaledEntryTrancheCardProps {
  ticker: string;
  companyName?: string | null;
  currencyPrefix: string;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  maxRiskDollars: number;
  maxPositionDollars: number;
  isHkex: boolean;
  boardLot?: number | null;
  direction?: ScaledEntryDirection;
  preferredBroker?: PreferredBroker | string;
  snapHkexTicks?: boolean;
}

export interface TrancheJournalPayloadParams {
  ticker: string;
  companyName?: string | null;
  currencyPrefix: "$" | "HK$";
  presetLabel: string;
  blendedEntry: number;
  stopPrice: number;
  targetPrice: number;
  totalShares: number;
  riskPct: number;
  filledLegCount: number;
  totalLegCount: number;
  totalLots?: number | null;
}

const DEFAULT_HKEX_BOARD_LOT = 100;
const TRANCHE_MASKED_MONEY = "••••";
const TRANCHE_HIDDEN_TEXT_MONEY = "[Hidden]";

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

function fmtPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtHkexPrice(value: number, prefix: string): string {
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

function formatSignedPct(value: number): string {
  if (!Number.isFinite(value) || Math.abs(value) < 0.05) return "0.0%";
  return `${value > 0 ? "+" : "-"}${Math.abs(value).toFixed(1)}%`;
}

function resolvePresetConfig(
  preset: ScaledTranchePreset,
): ScaledTranchePresetConfig {
  return (
    SCALED_TRANCHE_PRESETS.find((item) => item.id === preset) ??
    SCALED_TRANCHE_PRESETS[0]
  );
}

const MIN_SCALED_TRANCHE_OFFSET = 0.05;
const MAX_SCALED_TRANCHE_OFFSET = 0.85;

function resolveSpacingOption(
  spacingMode: TrancheSpacingMode = "standard",
): (typeof TRANCHE_SPACING_OPTIONS)[number] {
  return (
    TRANCHE_SPACING_OPTIONS.find((item) => item.id === spacingMode) ??
    TRANCHE_SPACING_OPTIONS[1]
  );
}

/**
 * Scales a tranche's entry-to-stop offset fraction by the selected ladder
 * spacing depth (`tight` 0.7×, `standard` 1.0×, `deep` 1.35×).
 *
 * - Keeps anchor rungs (`baseOffset <= 0`) strictly pinned at `0`.
 * - Clamps all deeper rungs strictly inside `[0.05, 0.85]` so no limit order
 *   ever touches or crosses the shared hard stop.
 */
export function scaleTrancheOffsetFraction(
  baseOffset: number,
  spacingMode: TrancheSpacingMode = "standard",
): number {
  if (!Number.isFinite(baseOffset) || baseOffset <= 0) return 0;
  const { multiplier } = resolveSpacingOption(spacingMode);
  const scaled = baseOffset * multiplier;
  const clamped = Math.min(
    MAX_SCALED_TRANCHE_OFFSET,
    Math.max(MIN_SCALED_TRANCHE_OFFSET, scaled),
  );
  return normalizeZero(Math.round(clamped * 1_000_000) / 1_000_000);
}

/**
 * Computes a risk-capped 1-, 2-, or 3-tranche scaled limit entry plan supporting
 * US LONG, US SHORT, and HKEX `.HK` board-lot snapping.
 *
 * Mathematical Guarantees:
 * - Total worst-case loss across ALL filled tranches <= `maxRiskDollars` (ALWAYS)
 * - Total deployed notional across ALL filled tranches <= `maxPositionDollars` (ALWAYS)
 * - Every HKEX tranche snaps strictly down to a whole multiple of `boardLot`
 */
export function computeScaledEntryPlan(
  input: ScaledEntryPlanInput,
): ScaledEntryPlanResult | null {
  const {
    entryPrice,
    stopPrice,
    targetPrice,
    maxRiskDollars,
    maxPositionDollars,
    isHkex,
    boardLot,
    preset,
  } = input;

  if (
    !isPositiveFinite(entryPrice) ||
    !isPositiveFinite(stopPrice) ||
    !isPositiveFinite(targetPrice) ||
    !isPositiveFinite(maxRiskDollars) ||
    !isPositiveFinite(maxPositionDollars)
  ) {
    return null;
  }

  const safeEntry = round2(entryPrice);
  const safeStop = round2(stopPrice);
  const safeTarget = round2(targetPrice);
  const safeMaxRisk = round2(maxRiskDollars);
  const safeMaxPosition = round2(maxPositionDollars);

  if (safeEntry === safeStop) return null;

  const direction: ScaledEntryDirection =
    input.direction ?? (safeStop > safeEntry ? "SHORT" : "LONG");

  if (direction === "LONG" && !(safeStop < safeEntry)) return null;
  if (direction === "SHORT" && !(safeStop > safeEntry)) return null;

  const resolvedBoardLot = isHkex
    ? isPositiveFinite(boardLot) && Math.floor(boardLot) >= 1
      ? Math.floor(boardLot)
      : DEFAULT_HKEX_BOARD_LOT
    : null;
  const lotUnit = resolvedBoardLot ?? 1;

  const presetConfig = resolvePresetConfig(preset);
  const resolvedSpacingMode: TrancheSpacingMode = resolveSpacingOption(
    input.spacingMode,
  ).id;
  const bandSpan = safeEntry - safeStop; // positive for LONG, negative for SHORT
  const hkexTickMode: HkexTickRoundMode =
    direction === "SHORT" ? "up" : "down";
  const planHkexTickSize = isHkex ? getHkexTickSize(safeEntry) : null;

  // 1. Compute risk-capped raw shares per tranche (snapped to boardLot for HKEX)
  interface WorkingTranche {
    index: number;
    label: string;
    role: string;
    weight: number;
    weightPct: number;
    offsetFraction: number;
    limitPrice: number;
    hkexTickSize: number | null;
    hkexSnappedLimitPrice: number;
    riskPerShare: number;
    allocatedRiskBudget: number;
    rawShares: number;
    shares: number;
  }

  const working: WorkingTranche[] = presetConfig.specs.map((spec, idx) => {
    const effectiveOffsetFraction = scaleTrancheOffsetFraction(
      spec.offsetFraction,
      resolvedSpacingMode,
    );
    const rawLimit = safeEntry - effectiveOffsetFraction * bandSpan;
    const clampedRawLimit = Math.max(0.01, rawLimit);
    const roundedLimit = round2(clampedRawLimit);
    const snappedTickLimit = isHkex
      ? roundToHkexTick(clampedRawLimit, hkexTickMode)
      : roundedLimit;
    const limitPrice =
      isHkex && input.snapHkexTicks ? snappedTickLimit : roundedLimit;
    const legHkexTickSize = isHkex ? getHkexTickSize(limitPrice) : null;
    const hkexSnappedLimitPrice = isHkex
      ? roundToHkexTick(limitPrice, hkexTickMode)
      : limitPrice;
    const rawDirectionalRisk =
      direction === "SHORT"
        ? safeStop - limitPrice
        : limitPrice - safeStop;
    const riskPerShare =
      rawDirectionalRisk > 0 ? round2(rawDirectionalRisk) : 0;
    const allocatedRiskBudget = round2(safeMaxRisk * spec.weight);

    let shares = 0;
    if (riskPerShare > 0 && allocatedRiskBudget > 0) {
      const exactRiskBudget = safeMaxRisk * spec.weight;
      const rawUnitShares = Math.floor(exactRiskBudget / riskPerShare + 1e-9);
      const lots = Math.floor(rawUnitShares / lotUnit);
      shares = Math.max(0, lots * lotUnit);

      // Guard against tiny floating-point edge rounding pushing tranche loss above its budget
      while (
        shares >= lotUnit &&
        round2(shares * riskPerShare) > exactRiskBudget + 1e-9
      ) {
        shares -= lotUnit;
      }
    }

    return {
      index: idx + 1,
      label: spec.label,
      role: direction === "SHORT" ? spec.shortRole : spec.longRole,
      weight: spec.weight,
      weightPct: spec.weightPct,
      offsetFraction: effectiveOffsetFraction,
      limitPrice,
      hkexTickSize: legHkexTickSize,
      hkexSnappedLimitPrice,
      riskPerShare,
      allocatedRiskBudget,
      rawShares: shares,
      shares,
    };
  });

  // 2. Enforce total notional <= maxPositionDollars using proportional scaling + largest-remainder top-up
  const rawTotalCapital = round2(
    working.reduce((sum, item) => sum + item.shares * item.limitPrice, 0),
  );
  let isCapitalCapped = false;

  if (rawTotalCapital > safeMaxPosition + 1e-9) {
    isCapitalCapped = true;
    const scale = safeMaxPosition / rawTotalCapital;

    const remainders = working.map((item, idx) => {
      const exactUnits = (item.rawShares * scale) / lotUnit;
      const flooredUnits = Math.floor(exactUnits);
      item.shares = Math.max(0, flooredUnits * lotUnit);
      return {
        idx,
        remainder: exactUnits - flooredUnits,
      };
    });

    // Hamilton / largest-remainder pass: refill leftover capital without exceeding rawShares, cap, or max risk
    remainders.sort((a, b) => b.remainder - a.remainder);
    let currentCapital = working.reduce(
      (sum, item) => sum + item.shares * item.limitPrice,
      0,
    );
    let currentMaxLoss = working.reduce(
      (sum, item) => sum + item.shares * item.riskPerShare,
      0,
    );

    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const entry of remainders) {
        const item = working[entry.idx];
        if (item.shares + lotUnit > item.rawShares) continue;
        const addedCapital = lotUnit * item.limitPrice;
        const addedLoss = lotUnit * item.riskPerShare;
        if (
          round2(currentCapital + addedCapital) <= safeMaxPosition &&
          round2(currentMaxLoss + addedLoss) <= safeMaxRisk
        ) {
          item.shares += lotUnit;
          currentCapital += addedCapital;
          currentMaxLoss += addedLoss;
          progressed = true;
        }
      }
    }
  }

  // 3. Ironclad invariant guard: guarantee BOTH totalCapital <= maxPositionDollars AND totalMaxLoss <= maxRiskDollars
  const calcCapital = () =>
    round2(
      working.reduce((sum, item) => sum + item.shares * item.limitPrice, 0),
    );
  const calcMaxLoss = () =>
    round2(
      working.reduce((sum, item) => sum + item.shares * item.riskPerShare, 0),
    );

  while (calcCapital() > safeMaxPosition) {
    const candidate = [...working]
      .filter((item) => item.shares >= lotUnit)
      .sort((a, b) => b.limitPrice - a.limitPrice)[0];
    if (!candidate) break;
    candidate.shares -= lotUnit;
    isCapitalCapped = true;
  }

  while (calcMaxLoss() > safeMaxRisk) {
    const candidate = [...working]
      .filter((item) => item.shares >= lotUnit)
      .sort((a, b) => b.riskPerShare - a.riskPerShare)[0];
    if (!candidate) break;
    candidate.shares -= lotUnit;
  }

  // 4. Assemble final tranche metrics & blended portfolio statistics
  const tranches: ScaledTrancheLeg[] = working.map((item) => ({
    index: item.index,
    label: item.label,
    role: item.role,
    weight: item.weight,
    weightPct: item.weightPct,
    offsetFraction: item.offsetFraction,
    limitPrice: item.limitPrice,
    hkexTickSize: item.hkexTickSize,
    hkexSnappedLimitPrice: item.hkexSnappedLimitPrice,
    riskPerShare: item.riskPerShare,
    allocatedRiskBudget: item.allocatedRiskBudget,
    shares: item.shares,
    lots: resolvedBoardLot != null ? Math.floor(item.shares / resolvedBoardLot) : null,
    capital: round2(item.shares * item.limitPrice),
    maxLoss: round2(item.shares * item.riskPerShare),
    distanceFromEntryPct: normalizeZero(
      ((item.limitPrice - safeEntry) / safeEntry) * 100,
    ),
  }));

  const totalShares = tranches.reduce((sum, item) => sum + item.shares, 0);
  const totalLots =
    resolvedBoardLot != null
      ? tranches.reduce((sum, item) => sum + (item.lots ?? 0), 0)
      : null;
  const rawFinalCapital = tranches.reduce(
    (sum, item) => sum + item.shares * item.limitPrice,
    0,
  );
  const totalCapital = round2(rawFinalCapital);
  const totalMaxLoss = round2(
    tranches.reduce((sum, item) => sum + item.shares * item.riskPerShare, 0),
  );

  const rawBlendedEntry =
    totalShares > 0 ? rawFinalCapital / totalShares : safeEntry;
  const blendedEntryPrice = round2(rawBlendedEntry);

  const singleRisk = Math.abs(safeEntry - safeStop);
  const singleReward =
    direction === "SHORT"
      ? Math.max(0, safeEntry - safeTarget)
      : Math.max(0, safeTarget - safeEntry);
  const rawSingleRR = singleRisk > 0 ? singleReward / singleRisk : 0;

  let rawBlendedRR = rawSingleRR;
  let totalTargetReward = 0;
  if (totalShares > 0) {
    const blendedRisk =
      direction === "SHORT"
        ? safeStop - rawBlendedEntry
        : rawBlendedEntry - safeStop;
    const blendedReward =
      direction === "SHORT"
        ? Math.max(0, rawBlendedEntry - safeTarget)
        : Math.max(0, safeTarget - rawBlendedEntry);
    rawBlendedRR = blendedRisk > 0 ? blendedReward / blendedRisk : 0;
    totalTargetReward = round2(totalShares * blendedReward);
  }

  const singleRewardRisk = round2(rawSingleRR);
  const blendedRewardRisk = round2(rawBlendedRR);
  const rrBoostVsSingle =
    preset === "single" || totalShares === 0
      ? 0
      : round2(rawBlendedRR - rawSingleRR);

  return {
    preset: presetConfig.id,
    presetLabel: presetConfig.shortLabel,
    spacingMode: resolvedSpacingMode,
    direction,
    isHkex,
    boardLot: resolvedBoardLot,
    hkexTickSize: planHkexTickSize,
    entryPrice: safeEntry,
    stopPrice: safeStop,
    targetPrice: safeTarget,
    maxRiskDollars: safeMaxRisk,
    maxPositionDollars: safeMaxPosition,
    tranches,
    totalShares,
    totalLots,
    totalCapital,
    totalMaxLoss,
    blendedEntryPrice,
    singleRewardRisk,
    blendedRewardRisk,
    rrBoostVsSingle,
    totalTargetReward,
    isCapitalCapped,
    isBelowOneLot: isHkex && totalShares === 0,
  };
}

/**
 * Generates a clean broker-ready multi-tranche GTC limit order checklist personalized
 * for the user's preferred broker (Futu / Moomoo, IBKR, SoFi / Saxo, or Generic).
 */
export function buildScaledEntryBrokerSheet(
  input: ScaledEntryBrokerSheetInput,
): string {
  const { ticker, currencyPrefix, brokerLabel, plan } = input;
  const maskMoney = Boolean(input.hideMoney);
  const symbol = ticker.trim().toUpperCase() || "TICKER";
  const prefix = currencyPrefix || (plan.isHkex ? "HK$" : "$");
  const broker = brokerLabel?.trim() || "Futu / IBKR";
  const resolvedStop = isPositiveFinite(input.stopPrice)
    ? round2(input.stopPrice)
    : plan.stopPrice;
  const resolvedTarget = isPositiveFinite(input.targetPrice)
    ? round2(input.targetPrice)
    : plan.targetPrice;

  const entryVerb = plan.direction === "SHORT" ? "LIMIT SELL" : "LIMIT BUY";
  const stopVerb = plan.direction === "SHORT" ? "BUY STOP" : "SELL STOP";
  const targetVerb = plan.direction === "SHORT" ? "LIMIT COVER" : "LIMIT SELL";

  const combinedSizeLabel =
    plan.isHkex && plan.totalLots != null
      ? `${plan.totalShares.toLocaleString("en-US")} sh (${formatLotsLabel(plan.totalLots)})`
      : `${plan.totalShares.toLocaleString("en-US")} sh`;

  const rrBoostSign = plan.rrBoostVsSingle >= 0 ? "+" : "";
  const riskCapDisplay = maskMoney
    ? TRANCHE_HIDDEN_TEXT_MONEY
    : fmtCash(plan.maxRiskDollars, prefix);
  const totalMaxLossDisplay = maskMoney
    ? TRANCHE_HIDDEN_TEXT_MONEY
    : `-${fmtCash(plan.totalMaxLoss, prefix)}`;
  const totalCapitalDisplay = maskMoney
    ? TRANCHE_HIDDEN_TEXT_MONEY
    : fmtCash(plan.totalCapital, prefix);

  const lines: string[] = [
    `MARKETPULSE SCALED ENTRY ORDER SHEET — ${symbol} (${plan.direction} · ${broker})`,
    `Preset: ${plan.presetLabel} | Max Risk Cap: ${riskCapDisplay} | Planned Max Loss: ${totalMaxLossDisplay} (≤ Cap)`,
  ];

  const hkexTick = plan.isHkex
    ? (plan.hkexTickSize ?? getHkexTickSize(plan.entryPrice))
    : null;

  if (plan.isHkex && plan.boardLot != null) {
    lines.push(
      `HKEX Board Lot: ${plan.boardLot.toLocaleString("en-US")} sh/lot | HKEX Tick: ${formatHkexTickSize(hkexTick ?? 0.01)} | Combined: ${combinedSizeLabel}`,
    );
  }

  lines.push("------------------------------------------------------------");

  for (const leg of plan.tranches) {
    const tag = `${leg.label} (${leg.weightPct}% · ${leg.role})`.padEnd(20, " ");
    const limitDisplay = plan.isHkex
      ? fmtHkexPrice(leg.limitPrice, prefix)
      : fmtPrice(leg.limitPrice, prefix);
    if (leg.shares <= 0) {
      lines.push(
        `[ ] ${tag} SKIPPED @ ${limitDisplay} (below 1-lot / risk min)`,
      );
    } else {
      const qtyText =
        plan.isHkex && leg.lots != null
          ? `${leg.shares.toLocaleString("en-US")} sh (${formatLotsLabel(leg.lots)})`
          : `${leg.shares.toLocaleString("en-US")} sh`;
      const hkexTickSuffix =
        plan.isHkex && !isValidHkexTick(leg.limitPrice)
          ? ` [HKEX Tick: ${fmtHkexPrice(leg.hkexSnappedLimitPrice, prefix)}]`
          : "";
      const legCapitalDisplay = maskMoney
        ? TRANCHE_HIDDEN_TEXT_MONEY
        : fmtCash(leg.capital, prefix);
      const legRiskDisplay = maskMoney
        ? TRANCHE_HIDDEN_TEXT_MONEY
        : `-${fmtCash(leg.maxLoss, prefix)}`;
      lines.push(
        `[ ] ${tag} ${entryVerb} ${qtyText} @ ${limitDisplay} (GTC)${hkexTickSuffix} | Capital: ${legCapitalDisplay} | Risk: ${legRiskDisplay}`,
      );
    }
  }

  const stopTickSuffix =
    plan.isHkex && !isValidHkexTick(resolvedStop)
      ? ` [HKEX Tick: ${fmtHkexPrice(roundToHkexTick(resolvedStop, plan.direction === "SHORT" ? "up" : "down"), prefix)}]`
      : "";
  const targetTickSuffix =
    plan.isHkex && !isValidHkexTick(resolvedTarget)
      ? ` [HKEX Tick: ${fmtHkexPrice(roundToHkexTick(resolvedTarget, "nearest"), prefix)}]`
      : "";

  lines.push(
    "------------------------------------------------------------",
    `[ ] HARD STOP (GTC)      ${stopVerb} ${combinedSizeLabel} @ ${fmtPrice(resolvedStop, prefix)}${stopTickSuffix} | 100% Exit | Worst-Case Loss: ${totalMaxLossDisplay}`,
    `[ ] TARGET 1 (GTC)       ${targetVerb} ${combinedSizeLabel} @ ${fmtPrice(resolvedTarget, prefix)}${targetTickSuffix} | Blended Entry: ${fmtPrice(plan.blendedEntryPrice, prefix)} | R:R ${plan.blendedRewardRisk.toFixed(2)}:1 (${rrBoostSign}${plan.rrBoostVsSingle.toFixed(2)}R vs All-In)`,
    "------------------------------------------------------------",
    `Combined Size: ${combinedSizeLabel} | Total Capital: ${totalCapitalDisplay} | Broker: ${broker}`,
  );

  if (plan.isHkex && hkexTick != null) {
    lines.push(
      `HKEX Tick Precision (Rule 501): ${formatHkexTickSize(hkexTick)} minimum price step — use valid tick-snapped limits in ${broker}.`,
    );
  }

  lines.push(
    "Disclaimer: Math-only risk-capped scaling checklist — not financial advice.",
  );

  return lines.join("\n");
}

function buildScaledTrancheAlertId(
  normalizedTicker: string,
  leg: ScaledTrancheLeg,
): string {
  return `${normalizedTicker}:scaled-entry-${leg.label.toLowerCase()}`;
}

/**
 * Generates an ultra-compact Futu / IBKR limit-order ladder ticket containing
 * only active legs (`shares > 0`), HKEX board lots + official Rule 501
 * tick-snapped limit prices, blended entry, shared hard stop, and max loss cap.
 */
export function buildScaledTrancheBrokerLadder(
  plan: ScaledEntryPlanResult,
  ticker: string,
  direction?: ScaledEntryDirection,
  stopPrice?: number,
  brokerLabel?: string | null,
  hideMoneyOrOptions?: boolean | ScaledTrancheBrokerLadderOptions,
): string {
  const maskMoney =
    typeof hideMoneyOrOptions === "boolean"
      ? hideMoneyOrOptions
      : Boolean(hideMoneyOrOptions?.hideMoney);
  const symbol = ticker.trim().toUpperCase() || "TICKER";
  const resolvedDirection: ScaledEntryDirection = direction ?? plan.direction;
  const isHk = plan.isHkex;
  const prefix = isHk || symbol.endsWith(".HK") ? "HK$" : "$";
  const verb = resolvedDirection === "SHORT" ? "SHORT" : "BUY";
  const broker = brokerLabel?.trim() || "Futu / IBKR";
  const hkexTickMode: HkexTickRoundMode =
    resolvedDirection === "SHORT" ? "up" : "down";

  const rawStop = isPositiveFinite(stopPrice)
    ? round2(stopPrice)
    : plan.stopPrice;
  const resolvedStop = isHk
    ? isValidHkexTick(rawStop)
      ? rawStop
      : roundToHkexTick(rawStop, hkexTickMode)
    : rawStop;

  const formatOrderPrice = (value: number) =>
    isHk ? fmtHkexPrice(value, prefix) : fmtPrice(value, prefix);

  const activeLegs = plan.tranches.filter((leg) => leg.shares > 0);
  let totalShares = 0;
  let totalNotional = 0;
  let totalMaxLoss = 0;
  let anyPriceSnapped = false;

  const legLines: string[] = [];

  for (const leg of activeLegs) {
    const legOrderPrice = isHk
      ? isValidHkexTick(leg.limitPrice)
        ? leg.limitPrice
        : roundToHkexTick(leg.limitPrice, hkexTickMode)
      : round2(leg.limitPrice);

    if (Math.abs(legOrderPrice - leg.limitPrice) > 1e-6) {
      anyPriceSnapped = true;
    }

    totalShares += leg.shares;
    totalNotional += leg.shares * legOrderPrice;
    const directionalRisk =
      resolvedDirection === "SHORT"
        ? resolvedStop - legOrderPrice
        : legOrderPrice - resolvedStop;
    totalMaxLoss += leg.shares * Math.max(0, directionalRisk);

    const qtyText =
      isHk && leg.lots != null
        ? `${leg.shares.toLocaleString("en-US")} sh (${formatLotsLabel(leg.lots)})`
        : `${leg.shares.toLocaleString("en-US")} sh`;

    if (isHk) {
      const legTick = getHkexTickSize(legOrderPrice);
      legLines.push(
        `${leg.label} ${leg.role}: ${qtyText} @ ${fmtHkexPrice(legOrderPrice, prefix)} (HKEX tick ${formatHkexTickSize(legTick)})`,
      );
    } else {
      legLines.push(
        `${leg.label} ${leg.role}: ${qtyText} @ ${fmtPrice(legOrderPrice, prefix)}`,
      );
    }
  }

  const stopChanged = Math.abs(resolvedStop - plan.stopPrice) > 1e-6;
  const blendedEntry =
    totalShares > 0
      ? anyPriceSnapped
        ? round2(totalNotional / totalShares)
        : plan.blendedEntryPrice
      : plan.blendedEntryPrice;

  const maxLossValue =
    totalShares > 0
      ? anyPriceSnapped || stopChanged || resolvedDirection !== plan.direction
        ? round2(totalMaxLoss)
        : plan.totalMaxLoss
      : plan.maxRiskDollars;

  const maxLossDisplay = maskMoney
    ? TRANCHE_HIDDEN_TEXT_MONEY
    : fmtCash(maxLossValue, prefix);
  const headerLine = `SCALED LIMIT LADDER · ${verb} ${symbol} (${plan.presetLabel}) · ${broker}`;
  const summaryLine = `BLENDED ENTRY: ${formatOrderPrice(blendedEntry)} · SHARED HARD STOP: ${formatOrderPrice(resolvedStop)} · MAX LOSS ≤ ${maxLossDisplay}`;

  return [headerLine, ...legLines, summaryLine].join("\n");
}

/**
 * Computes exact execution metrics if only the first `filledCount` active
 * (`shares > 0`) tranches fill before price runs to target or stop.
 * Returns `null` when the plan has zero active tranches.
 */
export function computePartialFillOutcome(
  plan: ScaledEntryPlanResult,
  filledCount: number,
): PartialFillOutcome | null {
  const activeTranches = plan.tranches.filter((leg) => leg.shares > 0);
  if (activeTranches.length === 0) return null;

  const totalActiveCount = activeTranches.length;
  const clampedFilledCount = Number.isNaN(filledCount)
    ? 1
    : Math.max(1, Math.min(totalActiveCount, Math.floor(filledCount)));
  const filledLegs = activeTranches.slice(0, clampedFilledCount);

  const filledShares = filledLegs.reduce((sum, leg) => sum + leg.shares, 0);
  if (filledShares <= 0) return null;

  const filledLots = plan.isHkex
    ? filledLegs.reduce(
        (sum, leg) =>
          sum +
          (leg.lots != null
            ? leg.lots
            : plan.boardLot != null && plan.boardLot > 0
              ? Math.floor(leg.shares / plan.boardLot)
              : 0),
        0,
      )
    : null;

  const rawFilledCapital = filledLegs.reduce(
    (sum, leg) => sum + leg.shares * leg.limitPrice,
    0,
  );
  const filledCapital = round2(rawFilledCapital);
  const filledMaxLoss = round2(
    filledLegs.reduce((sum, leg) => sum + leg.maxLoss, 0),
  );

  const rawAvgEntry = rawFilledCapital / filledShares;
  const filledAvgEntry = round2(rawAvgEntry);

  const rawTargetReward =
    plan.direction === "SHORT"
      ? Math.max(0, (rawAvgEntry - plan.targetPrice) * filledShares)
      : Math.max(0, (plan.targetPrice - rawAvgEntry) * filledShares);
  const filledTargetReward = round2(rawTargetReward);

  const filledRewardRisk =
    filledMaxLoss > 0 ? round2(rawTargetReward / filledMaxLoss) : 0;

  const capitalDeployedPct =
    plan.totalCapital > 0
      ? round2((filledCapital / plan.totalCapital) * 100)
      : 0;

  return {
    filledCount: clampedFilledCount,
    totalActiveCount,
    isPartial: clampedFilledCount < totalActiveCount,
    filledShares,
    filledLots,
    filledCapital,
    filledMaxLoss,
    filledAvgEntry,
    filledTargetReward,
    filledRewardRisk,
    capitalDeployedPct,
  };
}

function getCompactPresetLabel(preset: ScaledTranchePreset): string {
  switch (preset) {
    case "single":
      return "All-In";
    case "split_50_50":
      return "50/50";
    case "pyramid_40_35_25":
      return "40/35/25";
    case "dip_25_35_40":
      return "25/35/40";
  }
}

function buildPartialFillChipLabel(
  activeTranches: readonly ScaledTrancheLeg[],
  filledCount: number,
): string {
  const filled = activeTranches.slice(0, filledCount);
  if (filled.length === 1) {
    return `${filled[0].label} Only`;
  }
  return filled.map((leg) => leg.label).join("+");
}

function fmtDeployedPct(pct: number): string {
  if (!Number.isFinite(pct)) return "0%";
  const rounded = Math.round(pct * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function buildScaledEntryNoteSummary(input: {
  plan: ScaledEntryPlanResult;
  currencyPrefix: string;
  partialFillOutcome: PartialFillOutcome | null;
  activeTranches: readonly ScaledTrancheLeg[];
}): string {
  const { plan, currencyPrefix, partialFillOutcome, activeTranches } = input;
  const formatOrderPrice = (value: number) =>
    plan.isHkex
      ? fmtHkexPrice(value, currencyPrefix)
      : fmtPrice(value, currencyPrefix);

  const presetTag = getCompactPresetLabel(plan.preset);
  const fullSizeText =
    plan.isHkex && plan.totalLots != null
      ? `${plan.totalShares.toLocaleString("en-US")} sh (${formatLotsLabel(plan.totalLots)})`
      : `${plan.totalShares.toLocaleString("en-US")} sh`;
  const blendedEntryText = formatOrderPrice(plan.blendedEntryPrice);
  const stopText = formatOrderPrice(plan.stopPrice);
  const targetText = formatOrderPrice(plan.targetPrice);
  const maxRiskCapText = fmtCash(plan.maxRiskDollars, currencyPrefix);
  const plannedLossText = fmtCash(plan.totalMaxLoss, currencyPrefix);

  if (partialFillOutcome && partialFillOutcome.isPartial) {
    const partialLabels = activeTranches
      .slice(0, partialFillOutcome.filledCount)
      .map((leg) => leg.label)
      .join("+");
    const partialSizeText =
      plan.isHkex && partialFillOutcome.filledLots != null
        ? `${partialFillOutcome.filledShares.toLocaleString("en-US")} sh (${formatLotsLabel(partialFillOutcome.filledLots)})`
        : `${partialFillOutcome.filledShares.toLocaleString("en-US")} sh`;
    const partialEntryText = formatOrderPrice(
      partialFillOutcome.filledAvgEntry,
    );
    const partialLossText = fmtCash(
      partialFillOutcome.filledMaxLoss,
      currencyPrefix,
    );

    const verbose = `Scaled ${plan.direction} ${presetTag} [Partial ${partialLabels}: ${partialSizeText} @ ${partialEntryText}, ${partialFillOutcome.filledRewardRisk.toFixed(2)}R, -${partialLossText}]: full ${fullSizeText} avg ${blendedEntryText} (${plan.blendedRewardRisk.toFixed(2)}R) · Stop ${stopText}/Tgt ${targetText} · Cap ${maxRiskCapText}`;
    if (verbose.length <= TICKER_NOTE_MAX_LENGTH) return verbose;

    const compact = `${plan.direction} ${presetTag} Partial ${partialLabels}: ${partialSizeText} @ ${partialEntryText} (${partialFillOutcome.filledRewardRisk.toFixed(2)}R) | Full ${fullSizeText} avg ${blendedEntryText} (${plan.blendedRewardRisk.toFixed(2)}R) · S ${stopText}/T ${targetText} · Cap ${maxRiskCapText}`;
    return compact.slice(0, TICKER_NOTE_MAX_LENGTH).trim();
  }

  const fullNote = `Scaled ${plan.direction} ${presetTag}: ${fullSizeText}, avg ${blendedEntryText}, ${plan.blendedRewardRisk.toFixed(2)}R · Stop ${stopText} / Tgt ${targetText} · Risk -${plannedLossText} (≤${maxRiskCapText} cap)`;
  if (fullNote.length <= TICKER_NOTE_MAX_LENGTH) return fullNote;

  const compactFull = `${plan.direction} ${presetTag}: ${fullSizeText}, avg ${blendedEntryText}, ${plan.blendedRewardRisk.toFixed(2)}R · S ${stopText}/T ${targetText} · Cap ${maxRiskCapText}`;
  return compactFull.slice(0, TICKER_NOTE_MAX_LENGTH).trim();
}

/**
 * Pure builder for logging an active scaled-entry ladder or simulated partial fill
 * into the personal Trade Journal store with a privacy-safe (zero-dollar) note.
 */
export function buildTrancheJournalPayload(
  params: TrancheJournalPayloadParams,
): Parameters<typeof addTradeJournalEntry>[0] | null {
  const normalizedTicker = params.ticker.trim().toUpperCase();
  if (
    !normalizedTicker ||
    !Number.isFinite(params.blendedEntry) ||
    params.blendedEntry <= 0 ||
    !Number.isFinite(params.stopPrice) ||
    params.stopPrice <= 0 ||
    !Number.isFinite(params.totalShares) ||
    params.totalShares <= 0
  ) {
    return null;
  }

  const shares = Math.round(params.totalShares);
  const entryPrice = round2(params.blendedEntry);
  const stopPrice = round2(params.stopPrice);
  if (shares <= 0 || entryPrice <= 0 || stopPrice <= 0) {
    return null;
  }

  const targetPrice =
    Number.isFinite(params.targetPrice) && params.targetPrice > 0
      ? round2(params.targetPrice)
      : null;

  const direction: TradeJournalDirection =
    stopPrice > entryPrice ? "SHORT" : "LONG";
  const stance = direction === "SHORT" ? "BEARISH" : "BULLISH";
  const currencyPrefix: TradeJournalCurrencyPrefix =
    params.currencyPrefix === "HK$" || normalizedTicker.endsWith(".HK")
      ? "HK$"
      : "$";

  const riskPerShare =
    direction === "SHORT"
      ? Math.max(0, stopPrice - entryPrice)
      : Math.max(0, entryPrice - stopPrice);
  const rewardPerShare =
    targetPrice != null
      ? direction === "SHORT"
        ? Math.max(0, entryPrice - targetPrice)
        : Math.max(0, targetPrice - entryPrice)
      : 0;
  const plannedRr =
    riskPerShare > 0 && rewardPerShare > 0
      ? round2(rewardPerShare / riskPerShare)
      : null;

  const notional = round2(shares * entryPrice);
  const riskAmount = round2(shares * riskPerShare);
  const riskPct =
    Number.isFinite(params.riskPct) && params.riskPct >= 0
      ? round2(params.riskPct)
      : 0;

  const safeTotalLegs =
    Number.isFinite(params.totalLegCount) && params.totalLegCount >= 1
      ? Math.round(params.totalLegCount)
      : 1;
  const safeFilledLegs =
    Number.isFinite(params.filledLegCount) && params.filledLegCount >= 1
      ? Math.min(safeTotalLegs, Math.round(params.filledLegCount))
      : safeTotalLegs;
  const status: TradeJournalStatus =
    safeFilledLegs < safeTotalLegs ? "open" : "planned";

  const lots =
    params.totalLots != null &&
    Number.isFinite(params.totalLots) &&
    params.totalLots > 0
      ? Math.round(params.totalLots)
      : null;
  const lotSize =
    lots != null && lots > 0 ? Math.max(1, Math.round(shares / lots)) : null;

  const cleanPreset = params.presetLabel.trim() || "Scaled Entry";
  const cleanCompany = params.companyName?.trim() || "";
  const lotSegment = lots != null ? `${formatLotsLabel(lots)} · ` : "";
  const shareSegment = `${shares.toLocaleString("en-US")} sh`;
  const summary = `Scaled ${cleanPreset} (${safeFilledLegs}/${safeTotalLegs} tranches · ${lotSegment}${shareSegment})`;
  const note = cleanCompany ? `${cleanCompany} · ${summary}` : summary;

  return {
    ticker: normalizedTicker,
    currencyPrefix,
    direction,
    stance,
    entryPrice,
    stopPrice,
    targetPrice,
    plannedRr,
    shares,
    lots,
    lotSize,
    notional,
    riskAmount,
    riskPct,
    note,
    status,
  };
}

export function ScaledEntryTrancheCard({
  ticker,
  companyName,
  currencyPrefix,
  entryPrice,
  stopPrice,
  targetPrice,
  maxRiskDollars,
  maxPositionDollars,
  isHkex,
  boardLot,
  direction,
  preferredBroker,
  snapHkexTicks,
}: ScaledEntryTrancheCardProps) {
  const riskProfile = usePersonalRiskProfile();
  const levelAlerts = useLevelAlerts();
  const effectiveBroker =
    (typeof preferredBroker === "string" && preferredBroker.trim()) ||
    riskProfile.preferredBroker;

  const [preset, setPreset] = useState<ScaledTranchePreset>("single");
  const [spacingMode, setSpacingMode] =
    useState<TrancheSpacingMode>("standard");
  const [hideMoney, setHideMoney] = useState(false);
  const [partialFillSelection, setPartialFillSelection] = useState<{
    preset: ScaledTranchePreset;
    filledCount: number | null;
  }>({ preset: "single", filledCount: null });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedLadderKey, setCopiedLadderKey] = useState<string | null>(null);
  const [savedNoteKey, setSavedNoteKey] = useState<string | null>(null);
  const [loggedKey, setLoggedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyLadderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (copyLadderTimerRef.current) {
        clearTimeout(copyLadderTimerRef.current);
        copyLadderTimerRef.current = null;
      }
      if (saveNoteTimerRef.current) {
        clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
      if (logTimerRef.current) {
        clearTimeout(logTimerRef.current);
        logTimerRef.current = null;
      }
    };
  }, []);

  const plan = useMemo(
    () =>
      computeScaledEntryPlan({
        entryPrice,
        stopPrice,
        targetPrice,
        maxRiskDollars,
        maxPositionDollars,
        isHkex,
        boardLot,
        preset,
        direction,
        snapHkexTicks,
        spacingMode,
      }),
    [
      entryPrice,
      stopPrice,
      targetPrice,
      maxRiskDollars,
      maxPositionDollars,
      isHkex,
      boardLot,
      preset,
      direction,
      snapHkexTicks,
      spacingMode,
    ],
  );

  if (!plan) return null;

  const isExpanded = preset !== "single";
  const activeSpacingOption = resolveSpacingOption(spacingMode);
  const normalizedTicker = ticker.trim().toUpperCase() || "TICKER";
  const resolvedCurrencyPrefix =
    currencyPrefix.trim() ||
    (plan.isHkex || normalizedTicker.endsWith(".HK") ? "HK$" : "$");
  const activeCopyKey = `${normalizedTicker}|${preset}|${spacingMode}|${effectiveBroker}|${plan.blendedEntryPrice}|${plan.totalShares}|${hideMoney ? "hidden" : "visible"}`;
  const isCopied = copiedKey === activeCopyKey;
  const isLadderCopied = copiedLadderKey === activeCopyKey;

  const activeTranches = plan.tranches.filter((leg) => leg.shares > 0);
  const rawSelectedFillCount =
    partialFillSelection.preset === preset
      ? partialFillSelection.filledCount
      : null;
  const effectiveFilledCount =
    activeTranches.length >= 2 &&
    rawSelectedFillCount !== null &&
    rawSelectedFillCount >= 1 &&
    rawSelectedFillCount < activeTranches.length
      ? rawSelectedFillCount
      : activeTranches.length;
  const partialFillOutcome = computePartialFillOutcome(
    plan,
    effectiveFilledCount,
  );
  const isPartialFillActive = Boolean(
    activeTranches.length >= 2 && partialFillOutcome?.isPartial,
  );
  const filledActiveIndices = new Set(
    activeTranches.slice(0, effectiveFilledCount).map((leg) => leg.index),
  );

  const activeNoteKey = `${activeCopyKey}|${isPartialFillActive ? effectiveFilledCount : "all"}`;
  const isNoteSaved = savedNoteKey === activeNoteKey;
  const activeLogKey = `${normalizedTicker}|${preset}|${spacingMode}|${plan.direction}|${plan.blendedEntryPrice}|${plan.stopPrice}|${plan.targetPrice}|${plan.totalShares}|${isPartialFillActive ? effectiveFilledCount : "all"}`;
  const isLogged = loggedKey === activeLogKey;

  const pullbackTranche =
    plan.totalShares > 0
      ? plan.tranches[1] && plan.tranches[1].shares > 0
        ? plan.tranches[1]
        : plan.tranches[0] && plan.tranches[0].shares > 0
          ? plan.tranches[0]
          : (plan.tranches.find((leg) => leg.shares > 0) ?? null)
      : null;

  const pullbackAlertDirection: LevelAlertDirection =
    plan.direction === "SHORT" ? "above" : "below";

  const alertsById = new Map(levelAlerts.map((rule) => [rule.id, rule]));

  const armableLegStates = plan.tranches
    .filter((leg) => leg.shares > 0)
    .map((leg) => {
      const alertId = buildScaledTrancheAlertId(normalizedTicker, leg);
      const alertPrice = round2(leg.limitPrice);
      const existingRule = alertsById.get(alertId);
      const isArmed = Boolean(
        existingRule &&
          existingRule.kind === "entry" &&
          existingRule.direction === pullbackAlertDirection &&
          Math.abs(existingRule.price - alertPrice) < 0.005,
      );
      return {
        leg,
        alertId,
        alertPrice,
        isArmed,
      };
    });

  const canArmAllTranches = armableLegStates.length >= 2;
  const allTranchesArmed =
    canArmAllTranches && armableLegStates.every((item) => item.isArmed);

  const isPullbackAlertArmed = Boolean(
    pullbackTranche &&
      levelAlerts.some(
        (rule) =>
          rule.ticker.toUpperCase() === normalizedTicker &&
          rule.kind === "entry" &&
          rule.direction === pullbackAlertDirection &&
          Math.abs(rule.price - round2(pullbackTranche.limitPrice)) < 0.005,
      ),
  );

  const entryDeltaPct =
    plan.entryPrice > 0
      ? ((plan.blendedEntryPrice - plan.entryPrice) / plan.entryPrice) * 100
      : 0;
  const hasEntryImprovement =
    plan.totalShares > 0 &&
    (plan.direction === "SHORT"
      ? plan.blendedEntryPrice > plan.entryPrice + 0.004
      : plan.blendedEntryPrice < plan.entryPrice - 0.004);

  function handleSelectPreset(nextPreset: ScaledTranchePreset) {
    setPreset(nextPreset);
    setPartialFillSelection({ preset: nextPreset, filledCount: null });
    setCopiedKey(null);
    setCopiedLadderKey(null);
    setSavedNoteKey(null);
    setLoggedKey(null);
    if (logTimerRef.current) {
      clearTimeout(logTimerRef.current);
      logTimerRef.current = null;
    }
    playDeskSound("tick");
  }

  function handleSelectSpacingMode(nextMode: TrancheSpacingMode) {
    if (nextMode === spacingMode) return;
    setSpacingMode(nextMode);
    setCopiedKey(null);
    setCopiedLadderKey(null);
    setSavedNoteKey(null);
    setLoggedKey(null);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (copyLadderTimerRef.current) {
      clearTimeout(copyLadderTimerRef.current);
      copyLadderTimerRef.current = null;
    }
    if (saveNoteTimerRef.current) {
      clearTimeout(saveNoteTimerRef.current);
      saveNoteTimerRef.current = null;
    }
    if (logTimerRef.current) {
      clearTimeout(logTimerRef.current);
      logTimerRef.current = null;
    }
    playDeskSound("tick");
  }

  function handleSelectPartialFill(nextFilledCount: number | null) {
    setPartialFillSelection({ preset, filledCount: nextFilledCount });
    setSavedNoteKey(null);
    setLoggedKey(null);
    if (logTimerRef.current) {
      clearTimeout(logTimerRef.current);
      logTimerRef.current = null;
    }
    playDeskSound("tick");
  }

  function handleToggleHideMoney() {
    setHideMoney((prev) => !prev);
    setCopiedKey(null);
    setCopiedLadderKey(null);
    playDeskSound("tick");
  }

  function handleLogTrancheToJournal() {
    if (!plan || plan.totalShares <= 0) return;

    const usePartial = Boolean(isPartialFillActive && partialFillOutcome);
    const activeShares = usePartial
      ? partialFillOutcome!.filledShares
      : plan.totalShares;
    const activeBlendedEntry = usePartial
      ? partialFillOutcome!.filledAvgEntry
      : plan.blendedEntryPrice;
    const activeMaxLoss = usePartial
      ? partialFillOutcome!.filledMaxLoss
      : plan.totalMaxLoss;
    const activeTotalLots = usePartial
      ? partialFillOutcome!.filledLots
      : plan.totalLots;
    const activeFilledLegs = usePartial
      ? partialFillOutcome!.filledCount
      : activeTranches.length;
    const activeTotalLegs = usePartial
      ? partialFillOutcome!.totalActiveCount
      : activeTranches.length;

    const accountBasis =
      plan.maxPositionDollars > 0
        ? plan.maxPositionDollars
        : plan.isHkex
          ? riskProfile.hkAccountHkd
          : riskProfile.usAccountUsd;
    const activeRiskPct =
      accountBasis > 0 && activeMaxLoss > 0
        ? round2((activeMaxLoss / accountBasis) * 100)
        : 0;

    const payload = buildTrancheJournalPayload({
      ticker: normalizedTicker,
      companyName,
      currencyPrefix:
        resolvedCurrencyPrefix === "HK$" || normalizedTicker.endsWith(".HK")
          ? "HK$"
          : "$",
      presetLabel: plan.presetLabel,
      blendedEntry: activeBlendedEntry,
      stopPrice: plan.stopPrice,
      targetPrice: plan.targetPrice,
      totalShares: activeShares,
      riskPct: activeRiskPct,
      filledLegCount: activeFilledLegs,
      totalLegCount: activeTotalLegs,
      totalLots: activeTotalLots,
    });
    if (!payload || !mountedRef.current) return;

    addTradeJournalEntry(payload);
    playDeskSound("complete");
    setLoggedKey(activeLogKey);
    if (logTimerRef.current) {
      clearTimeout(logTimerRef.current);
    }
    logTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setLoggedKey(null);
      }
      logTimerRef.current = null;
    }, 2000);
  }

  function handleSaveLadderToNote() {
    if (!plan || plan.totalShares <= 0) return;
    const noteText = buildScaledEntryNoteSummary({
      plan,
      currencyPrefix: resolvedCurrencyPrefix,
      partialFillOutcome: isPartialFillActive ? partialFillOutcome : null,
      activeTranches,
    });
    const saved = saveTickerNote(normalizedTicker, noteText);
    if (!saved || !mountedRef.current) return;

    playDeskSound("complete");
    setSavedNoteKey(activeNoteKey);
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

  function handleArmPullbackAlert() {
    if (!plan || !pullbackTranche || plan.totalShares <= 0) return;
    if (isPullbackAlertArmed) return;

    const created = upsertSingleLevelAlert({
      id: buildScaledTrancheAlertId(normalizedTicker, pullbackTranche),
      ticker: normalizedTicker,
      kind: "entry",
      label: `Scaled ${pullbackTranche.label} ${pullbackTranche.role}`,
      price: pullbackTranche.limitPrice,
      direction: pullbackAlertDirection,
      currencyPrefix: resolvedCurrencyPrefix,
      armedSpot: plan.entryPrice,
    });
    if (!created) return;

    playDeskSound("arm");
  }

  function handleToggleAllTrancheAlerts() {
    if (!plan || !canArmAllTranches) return;

    if (allTranchesArmed) {
      for (const item of armableLegStates) {
        removeLevelAlert(item.alertId);
      }
      playDeskSound("tick");
      return;
    }

    let armedAny = false;
    for (const item of [...armableLegStates].reverse()) {
      if (item.isArmed) continue;
      const created = upsertSingleLevelAlert({
        id: item.alertId,
        ticker: normalizedTicker,
        kind: "entry",
        label: `Scaled ${item.leg.label} ${item.leg.role}`,
        price: item.alertPrice,
        direction: pullbackAlertDirection,
        currencyPrefix: resolvedCurrencyPrefix,
        armedSpot: plan.entryPrice,
      });
      if (created) armedAny = true;
    }

    if (armedAny) {
      playDeskSound("arm");
    }
  }

  async function handleCopyBrokerLadder() {
    if (!plan || plan.totalShares <= 0) return;
    const text = buildScaledTrancheBrokerLadder(
      plan,
      normalizedTicker,
      plan.direction,
      plan.stopPrice,
      effectiveBroker,
      hideMoney,
    );
    const ok = await copyTextToClipboard(text);
    if (!ok || !mountedRef.current) return;

    playDeskSound("tick");
    setCopiedLadderKey(activeCopyKey);
    if (copyLadderTimerRef.current) {
      clearTimeout(copyLadderTimerRef.current);
    }
    copyLadderTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedLadderKey(null);
      }
      copyLadderTimerRef.current = null;
    }, 2000);
  }

  async function handleCopyLimitSheet() {
    if (!plan || plan.totalShares <= 0) return;
    const text = buildScaledEntryBrokerSheet({
      ticker: normalizedTicker,
      currencyPrefix,
      brokerLabel: effectiveBroker,
      plan,
      stopPrice: plan.stopPrice,
      targetPrice: plan.targetPrice,
      hideMoney,
    });
    const ok = await copyTextToClipboard(text);
    if (!ok || !mountedRef.current) return;

    playDeskSound("complete");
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

  return (
    <div
      data-testid="scaled-entry-tranche-card"
      data-preset={preset}
      data-spacing={spacingMode}
      data-expanded={isExpanded ? "true" : "false"}
      data-direction={plan.direction}
      aria-label={`Scaled Entry Planner for ${normalizedTicker}`}
      className="al-print-hide print:hidden min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-3 sm:p-3.5"
    >
      {/* Compact 1-Line Header & Preset Bar */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="al-eyebrow inline-flex items-center gap-1.5 whitespace-nowrap">
            <Layers
              className="size-3 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Scaled Entry Planner</span>
          </span>
          {plan.isHkex && plan.hkexTickSize != null ? (
            <span
              data-testid="tranche-hkex-tick-badge"
              title="Official HKEX Rule 501 spread table minimum price step — limit orders snap cleanly to valid SEHK ticks"
              className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-foreground"
            >
              {`HKEX Tick ${formatHkexTickSize(plan.hkexTickSize)}`}
            </span>
          ) : null}
          <span
            className="min-w-0 truncate text-[11px] font-medium"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {isExpanded
              ? `${plan.presetLabel} · Risk-capped ≤ ${hideMoney ? TRANCHE_MASKED_MONEY : fmtCash(plan.maxRiskDollars, currencyPrefix)}`
              : "Split into 2–3 limit tranches without exceeding max risk"}
          </span>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="Scaled entry tranche presets"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            {SCALED_TRANCHE_PRESETS.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`scaled-entry-preset-${item.id}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  title={item.description}
                  onClick={() => handleSelectPreset(item.id)}
                  className="al-chip-btn shrink-0 px-2.5 py-1 font-mono text-[11px] tabular-nums"
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="tranche-privacy-toggle-btn"
            aria-pressed={hideMoney}
            data-hidden={hideMoney ? "true" : "false"}
            aria-label={
              hideMoney
                ? "Show personal dollar capital and risk figures"
                : "Mask personal dollar capital and risk figures"
            }
            onClick={handleToggleHideMoney}
            title={
              hideMoney
                ? "Show personal dollar capital and risk amounts"
                : "Mask personal dollar capital and risk amounts with •••• on screen and [Hidden] in copied sheets"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              hideMoney
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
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
        </div>
      </div>

      {/* Expanded Risk-Capped Multi-Tranche Breakdown */}
      {isExpanded ? (
        <div
          data-testid="scaled-entry-expanded-panel"
          className="mt-3 min-w-0 max-w-full space-y-3 border-t border-[var(--al-outline)] pt-3"
        >
          {/* 4-Tile AnimatedNumber Summary Strip */}
          <div className="grid min-w-0 max-w-full grid-cols-2 gap-2 sm:grid-cols-4">
            {/* 1. Blended Entry */}
            <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
              <div
                className="truncate text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Blended Entry
              </div>
              <div
                data-testid="scaled-entry-blended-price"
                className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-foreground sm:text-sm"
              >
                <AnimatedNumber
                  value={plan.blendedEntryPrice}
                  format={(v) => fmtPrice(v, currencyPrefix)}
                />
              </div>
              <div
                className="mt-0.5 truncate font-mono text-[10px] font-semibold tabular-nums"
                style={{
                  color: hasEntryImprovement
                    ? "var(--al-green-fg)"
                    : "var(--al-on-surface-muted)",
                }}
              >
                {hasEntryImprovement
                  ? `${formatSignedPct(entryDeltaPct)} vs All-In`
                  : "Same as anchor"}
              </div>
            </div>

            {/* 2. R:R Boost */}
            <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
              <div
                className="truncate text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                R:R Boost
              </div>
              <div
                data-testid="scaled-entry-rr-boost"
                className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
                style={{
                  color:
                    plan.rrBoostVsSingle > 0
                      ? "var(--al-green-fg)"
                      : "var(--al-on-surface)",
                }}
              >
                <AnimatedNumber
                  value={plan.blendedRewardRisk}
                  format={(v) => `${v.toFixed(2)}:1`}
                />
              </div>
              <div
                className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-mono text-[10px] font-semibold tabular-nums"
                style={{
                  color:
                    plan.rrBoostVsSingle > 0
                      ? "var(--al-green-fg)"
                      : "var(--al-on-surface-muted)",
                }}
              >
                {plan.rrBoostVsSingle > 0 ? (
                  <TrendingUp className="size-2.5 shrink-0" aria-hidden="true" />
                ) : null}
                <span className="truncate">
                  <AnimatedNumber
                    value={plan.rrBoostVsSingle}
                    format={(v) =>
                      `${v >= 0 ? "+" : ""}${v.toFixed(2)}R vs All-In`
                    }
                  />
                </span>
              </div>
            </div>

            {/* 3. Combined Shares / Lots */}
            <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
              <div
                className="truncate text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {plan.isHkex ? "Combined Lots" : "Combined Size"}
              </div>
              <div
                data-testid="scaled-entry-total-size"
                className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-foreground sm:text-sm"
              >
                {plan.isHkex && plan.totalLots != null ? (
                  <>
                    <AnimatedNumber
                      value={plan.totalShares}
                      format={(v) =>
                        `${Math.round(v).toLocaleString("en-US")} sh`
                      }
                    />{" "}
                    (
                    <AnimatedNumber
                      value={plan.totalLots}
                      format={(v) => formatLotsLabel(Math.round(v))}
                    />
                    )
                  </>
                ) : (
                  <AnimatedNumber
                    value={plan.totalShares}
                    format={(v) =>
                      `${Math.round(v).toLocaleString("en-US")} sh`
                    }
                  />
                )}
              </div>
              <div
                data-testid="scaled-entry-total-capital"
                className="mt-0.5 truncate font-mono text-[10px] font-medium tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Capital{" "}
                {hideMoney ? (
                  TRANCHE_MASKED_MONEY
                ) : (
                  <AnimatedNumber
                    value={plan.totalCapital}
                    format={(v) =>
                      formatAnimatedCash(plan.totalCapital, v, currencyPrefix)
                    }
                  />
                )}
                {plan.isCapitalCapped ? " · Capped" : ""}
              </div>
            </div>

            {/* 4. Guaranteed Max Loss <= Cap */}
            <div
              className="min-w-0 rounded-lg border px-2.5 py-2 sm:px-3"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--al-bullish) 26%, var(--al-outline))",
                backgroundColor: "var(--al-surface-card)",
              }}
            >
              <div
                className="truncate text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Guaranteed Max Loss
              </div>
              <div
                data-testid="scaled-entry-max-loss"
                className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
                style={{ color: "var(--al-red-fg)" }}
              >
                -
                {hideMoney ? (
                  TRANCHE_MASKED_MONEY
                ) : (
                  <AnimatedNumber
                    value={plan.totalMaxLoss}
                    format={(v) =>
                      formatAnimatedCash(plan.totalMaxLoss, v, currencyPrefix)
                    }
                  />
                )}
              </div>
              <div
                className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-mono text-[10px] font-semibold tabular-nums"
                style={{ color: "var(--al-green-fg)" }}
              >
                <ShieldCheck className="size-2.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {`≤ ${hideMoney ? TRANCHE_MASKED_MONEY : fmtCash(plan.maxRiskDollars, currencyPrefix)} cap`}
                </span>
              </div>
            </div>
          </div>

          {/* HKEX 0-Lot Warning if every tranche falls under 1 board lot */}
          {plan.isBelowOneLot && plan.boardLot != null ? (
            <div
              role="status"
              data-testid="scaled-entry-hkex-lot-note"
              className="flex min-w-0 items-start gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium leading-4"
              style={{
                backgroundColor: "var(--al-amber-bg)",
                color: "var(--al-amber-fg)",
                borderColor:
                  "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
              }}
            >
              <AlertTriangle
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span className="min-w-0">
                {`Per-tranche risk budgets fall below 1 HKEX board lot (${plan.boardLot.toLocaleString("en-US")} sh) on this account — try 50 / 50, All-In, or a larger account tier.`}
              </span>
            </div>
          ) : null}

          {/* Ladder Spacing Depth Tuner (Tight / Standard / Deep) */}
          <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="al-eyebrow whitespace-nowrap">
                Ladder Spacing
              </span>
              <span
                className="min-w-0 truncate text-[11px] font-medium"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {activeSpacingOption.description}
              </span>
            </div>

            <div
              data-testid="tranche-spacing-bar"
              role="group"
              aria-label="Tranche ladder spacing depth"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {TRANCHE_SPACING_OPTIONS.map((option) => {
                const active = spacingMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`tranche-spacing-${option.id}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    title={option.description}
                    onClick={() => handleSelectSpacingMode(option.id)}
                    className={cn(
                      "inline-flex shrink-0 max-w-full cursor-pointer select-none items-center justify-center whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      active
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Partial-Fill What-If Bar (only when >= 2 active tranches) */}
          {activeTranches.length >= 2 ? (
            <div
              data-testid="tranche-partial-fill-bar"
              className="al-print-hide print:hidden min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-2.5 sm:px-3"
            >
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="al-eyebrow whitespace-nowrap">
                    Partial-Fill What-If
                  </span>
                  <span
                    className="min-w-0 truncate text-[11px] font-medium"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {isPartialFillActive && partialFillOutcome
                      ? `Simulating ${partialFillOutcome.filledCount} of ${partialFillOutcome.totalActiveCount} active rungs filled`
                      : "Check real risk & R:R if deeper rungs miss"}
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Simulate partial tranche fill"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {Array.from(
                    { length: activeTranches.length - 1 },
                    (_, offset) => offset + 1,
                  ).map((count) => {
                    const chipActive =
                      isPartialFillActive && effectiveFilledCount === count;
                    const chipLabel = buildPartialFillChipLabel(
                      activeTranches,
                      count,
                    );
                    return (
                      <button
                        key={count}
                        type="button"
                        data-testid={`tranche-fill-sim-${count}`}
                        aria-pressed={chipActive}
                        data-active={chipActive ? "true" : "false"}
                        onClick={() => handleSelectPartialFill(count)}
                        className={cn(
                          "inline-flex shrink-0 max-w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                          chipActive
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-white text-foreground hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-hover)] dark:bg-[#161e2e]",
                        )}
                      >
                        {chipLabel}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    data-testid="tranche-fill-sim-all"
                    aria-pressed={!isPartialFillActive}
                    data-active={!isPartialFillActive ? "true" : "false"}
                    onClick={() => handleSelectPartialFill(null)}
                    className={cn(
                      "inline-flex shrink-0 max-w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      !isPartialFillActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-foreground hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-hover)] dark:bg-[#161e2e]",
                    )}
                  >
                    All Filled
                  </button>
                </div>
              </div>

              {isPartialFillActive && partialFillOutcome ? (
                <div
                  data-testid="tranche-partial-fill-readout"
                  data-filled-count={partialFillOutcome.filledCount}
                  data-total-active={partialFillOutcome.totalActiveCount}
                  className="mt-2.5 grid min-w-0 max-w-full grid-cols-2 gap-2 rounded-lg border border-[var(--al-outline)] bg-white p-2.5 dark:bg-[#161e2e] sm:grid-cols-5"
                >
                  <div className="min-w-0">
                    <div
                      className="truncate text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Filled Size
                    </div>
                    <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-foreground">
                      {plan.isHkex && partialFillOutcome.filledLots != null
                        ? `${partialFillOutcome.filledShares.toLocaleString("en-US")} sh (${formatLotsLabel(partialFillOutcome.filledLots)})`
                        : `${partialFillOutcome.filledShares.toLocaleString("en-US")} sh`}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div
                      className="truncate text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Filled Avg Entry
                    </div>
                    <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-foreground">
                      {plan.isHkex
                        ? fmtHkexPrice(
                            partialFillOutcome.filledAvgEntry,
                            resolvedCurrencyPrefix,
                          )
                        : fmtPrice(
                            partialFillOutcome.filledAvgEntry,
                            resolvedCurrencyPrefix,
                          )}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div
                      className="truncate text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Deployed Capital
                    </div>
                    <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-foreground">
                      {hideMoney
                        ? TRANCHE_MASKED_MONEY
                        : fmtCash(
                            partialFillOutcome.filledCapital,
                            resolvedCurrencyPrefix,
                          )}
                    </div>
                    <div
                      className="truncate font-mono text-[10px] font-medium tabular-nums"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {`${fmtDeployedPct(partialFillOutcome.capitalDeployedPct)} of ladder`}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div
                      className="truncate text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Filled Max Risk
                    </div>
                    <div
                      className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums"
                      style={{ color: "var(--al-red-fg)" }}
                    >
                      {hideMoney
                        ? `-${TRANCHE_MASKED_MONEY}`
                        : `-${fmtCash(partialFillOutcome.filledMaxLoss, resolvedCurrencyPrefix)}`}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div
                      className="truncate text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Actual R:R
                    </div>
                    <div
                      className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums"
                      style={{
                        color:
                          partialFillOutcome.filledRewardRisk > 0
                            ? "var(--al-green-fg)"
                            : "var(--al-on-surface)",
                      }}
                    >
                      {`${partialFillOutcome.filledRewardRisk.toFixed(2)}R`}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Responsive Tranche Breakdown (0px overflow at 390px, crisp 5-column table at >= sm) */}
          <div
            data-testid="scaled-entry-tranche-list"
            className="min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
          >
            {/* Desktop Column Headers */}
            <div
              className="hidden border-b border-[var(--al-outline)] px-3 py-2 text-[10px] font-semibold uppercase tracking-wider sm:grid sm:grid-cols-[1.2fr_1fr_1fr_0.95fr_1fr] sm:items-center sm:gap-2"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              <span>Tranche</span>
              <span>Limit Price</span>
              <span>Size</span>
              <span>Capital</span>
              <span className="text-right">Max Risk</span>
            </div>

            <div className="divide-y divide-[var(--al-outline)]">
              {plan.tranches.map((leg) => {
                const isSkipped = leg.shares <= 0;
                const fillState = isSkipped
                  ? "skipped"
                  : !isPartialFillActive || filledActiveIndices.has(leg.index)
                    ? "filled"
                    : "unfilled";
                const sizeText =
                  plan.isHkex && leg.lots != null
                    ? `${leg.shares.toLocaleString("en-US")} sh (${formatLotsLabel(leg.lots)})`
                    : `${leg.shares.toLocaleString("en-US")} sh`;
                const offsetLabel =
                  leg.offsetFraction === 0
                    ? "Anchor"
                    : formatSignedPct(leg.distanceFromEntryPct);

                const hasOffTickPrice =
                  plan.isHkex &&
                  leg.hkexSnappedLimitPrice !== leg.limitPrice;
                const formattedLimitPrice = plan.isHkex
                  ? fmtHkexPrice(leg.limitPrice, currencyPrefix)
                  : fmtPrice(leg.limitPrice, currencyPrefix);
                const formattedSnappedTick = fmtHkexPrice(
                  leg.hkexSnappedLimitPrice,
                  currencyPrefix,
                );

                return (
                  <div
                    key={leg.label}
                    data-testid={`scaled-entry-tranche-${leg.index}`}
                    data-fill-state={fillState}
                    data-hkex-snapped-price={
                      plan.isHkex
                        ? String(leg.hkexSnappedLimitPrice)
                        : undefined
                    }
                    className={cn(
                      "min-w-0 px-3 py-2.5 text-xs transition-opacity duration-150 sm:grid sm:grid-cols-[1.2fr_1fr_1fr_0.95fr_1fr] sm:items-center sm:gap-2",
                      isSkipped && "opacity-65",
                      fillState === "unfilled" && "opacity-55",
                    )}
                  >
                    {/* Mobile top line / Desktop Col 1: Tranche badge + role */}
                    <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-start">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold"
                          style={{
                            borderColor:
                              "color-mix(in srgb, var(--al-gold) 36%, var(--al-outline))",
                            backgroundColor: "var(--al-gold-container)",
                            color: "var(--al-gold)",
                          }}
                        >
                          {leg.label}
                        </span>
                        <span className="truncate font-semibold text-foreground">
                          {leg.role}
                        </span>
                        <span
                          className="shrink-0 font-mono text-[10px] font-semibold tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {leg.weightPct}%
                        </span>
                      </div>
                      {/* Mobile-only Limit Price right-aligned on first line */}
                      <span className="shrink-0 text-right font-mono font-bold tabular-nums text-foreground sm:hidden">
                        <span>{formattedLimitPrice}</span>{" "}
                        <span
                          className="text-[10px] font-medium"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          ({offsetLabel})
                        </span>
                        {hasOffTickPrice ? (
                          <span
                            className="block text-[10px] font-semibold"
                            style={{ color: "var(--al-gold)" }}
                          >
                            {`Tick ${formattedSnappedTick}`}
                          </span>
                        ) : null}
                      </span>
                    </div>

                    {/* Desktop Col 2: Limit Price */}
                    <div className="hidden min-w-0 font-mono font-bold tabular-nums text-foreground sm:block">
                      <div>
                        <span>{formattedLimitPrice}</span>
                        <span
                          className="ml-1.5 text-[10px] font-medium"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {offsetLabel}
                        </span>
                      </div>
                      {hasOffTickPrice ? (
                        <div
                          data-testid={`scaled-entry-tranche-${leg.index}-hkex-tick`}
                          title="Valid HKEX Rule 501 tick-snapped broker limit price"
                          className="mt-0.5 text-[10px] font-semibold"
                          style={{ color: "var(--al-gold)" }}
                        >
                          {`Tick ${formattedSnappedTick}`}
                        </div>
                      ) : null}
                    </div>

                    {/* Mobile bottom metrics row / Desktop Cols 3-5 */}
                    <div className="mt-1.5 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums sm:contents sm:text-xs">
                      <div className="min-w-0 font-semibold text-foreground">
                        {isSkipped && plan.isHkex ? "0 sh · <1 lot" : sizeText}
                      </div>
                      <div
                        className="min-w-0 font-medium"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        <span className="sm:hidden">Cap </span>
                        {hideMoney
                          ? TRANCHE_MASKED_MONEY
                          : fmtCash(leg.capital, currencyPrefix)}
                      </div>
                      <div
                        className="min-w-0 font-bold sm:text-right"
                        style={{ color: "var(--al-red-fg)" }}
                      >
                        -{hideMoney ? TRANCHE_MASKED_MONEY : fmtCash(leg.maxLoss, currencyPrefix)}
                        <span
                          className="ml-1 text-[10px] font-normal"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          /{hideMoney ? TRANCHE_MASKED_MONEY : fmtCash(leg.allocatedRiskBudget, currencyPrefix)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Broker Copy & Pullback Alert Action Footer */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <span
              data-testid="scaled-entry-broker-caption"
              className="min-w-0 break-words font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {`GTC Sheet · ${effectiveBroker} · Stop ${fmtPrice(plan.stopPrice, currencyPrefix)} · Target ${fmtPrice(plan.targetPrice, currencyPrefix)}`}
            </span>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              {canArmAllTranches ? (
                <button
                  type="button"
                  data-testid="tranche-arm-all-btn"
                  data-armed={allTranchesArmed ? "true" : "false"}
                  aria-pressed={allTranchesArmed}
                  onClick={handleToggleAllTrancheAlerts}
                  title={
                    allTranchesArmed
                      ? `Remove all ${armableLegStates.length} armed scaled tranche entry alerts`
                      : `Arm live ${pullbackAlertDirection === "above" ? "bounce" : "pullback"} entry alerts for all ${armableLegStates.length} active tranches`
                  }
                  className={cn(
                    "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    allTranchesArmed
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-foreground hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-hover)]",
                  )}
                >
                  {allTranchesArmed ? (
                    <>
                      <BellRing
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{`All ${armableLegStates.length} Armed`}</span>
                    </>
                  ) : (
                    <>
                      <Bell
                        className="size-3.5 shrink-0 text-[var(--al-gold)]"
                        aria-hidden="true"
                      />
                      <span>{`Arm All Tranches (${armableLegStates.length})`}</span>
                    </>
                  )}
                </button>
              ) : null}

              {plan.totalShares > 0 && pullbackTranche ? (
                <button
                  type="button"
                  data-testid="scaled-entry-arm-alerts-btn"
                  data-armed={isPullbackAlertArmed ? "true" : "false"}
                  aria-pressed={isPullbackAlertArmed}
                  onClick={handleArmPullbackAlert}
                  title={
                    isPullbackAlertArmed
                      ? `${pullbackTranche.label} ${pullbackTranche.role} entry alert armed at ${fmtPrice(pullbackTranche.limitPrice, resolvedCurrencyPrefix)}`
                      : `Arm live ${pullbackAlertDirection === "above" ? "bounce" : "pullback"} entry alert for ${pullbackTranche.label} at ${fmtPrice(pullbackTranche.limitPrice, resolvedCurrencyPrefix)}`
                  }
                  className={cn(
                    "al-print-hide print:hidden inline-flex shrink-0 max-w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    isPullbackAlertArmed
                      ? "cursor-default"
                      : "al-gold-gradient cursor-pointer border-transparent text-[var(--al-gold-on)]",
                  )}
                  style={
                    isPullbackAlertArmed
                      ? {
                          backgroundColor: "var(--al-green-bg)",
                          color: "var(--al-green-fg)",
                          borderColor:
                            "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                        }
                      : undefined
                  }
                >
                  {isPullbackAlertArmed ? (
                    <>
                      <BellRing
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>✓ Entry Alert Armed</span>
                    </>
                  ) : (
                    <>
                      <Bell
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Arm Pullback Entry</span>
                    </>
                  )}
                </button>
              ) : null}

              <button
                type="button"
                data-testid="tranche-log-journal-btn"
                data-logged={isLogged ? "true" : "false"}
                disabled={plan.totalShares <= 0}
                onClick={handleLogTrancheToJournal}
                title={
                  isPartialFillActive
                    ? `Log ${normalizedTicker} partial fill (${effectiveFilledCount}/${activeTranches.length} tranches) to Trade Journal`
                    : `Log ${normalizedTicker} ${plan.presetLabel} scaled plan to Trade Journal`
                }
                className={cn(
                  "al-print-hide print:hidden inline-flex min-w-0 shrink-0 max-w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  plan.totalShares <= 0 && "cursor-not-allowed opacity-55",
                  isLogged
                    ? "border-emerald-600/50 bg-emerald-50 text-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-foreground hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-hover)]",
                )}
              >
                {isLogged ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Logged</span>
                  </>
                ) : (
                  <>
                    <BookOpen
                      className="size-3.5 shrink-0 text-[var(--al-gold)]"
                      aria-hidden="true"
                    />
                    <span>{isPartialFillActive ? "Log Fill" : "Log Plan"}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="tranche-save-note-btn"
                data-saved={isNoteSaved ? "true" : "false"}
                disabled={plan.totalShares <= 0}
                onClick={handleSaveLadderToNote}
                title={`Save ${normalizedTicker} scaled entry ladder summary to private ticker notebook`}
                className={cn(
                  "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  plan.totalShares <= 0 && "cursor-not-allowed opacity-55",
                  isNoteSaved
                    ? "border-emerald-500/40 bg-[var(--al-green-bg)] text-[var(--al-green-fg)]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-foreground hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-hover)]",
                )}
                style={
                  isNoteSaved
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                      }
                    : undefined
                }
              >
                {isNoteSaved ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Saved to Note</span>
                  </>
                ) : (
                  <>
                    <NotebookPen
                      className="size-3.5 shrink-0 text-[var(--al-gold)]"
                      aria-hidden="true"
                    />
                    <span>Save Ladder to Note</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="tranche-copy-broker-ladder-btn"
                disabled={plan.totalShares <= 0}
                onClick={() => void handleCopyBrokerLadder()}
                title={`Copy compact ${effectiveBroker} limit-order ladder ticket`}
                className={cn(
                  "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  plan.totalShares <= 0 && "cursor-not-allowed opacity-55",
                  isLadderCopied
                    ? "border-emerald-500/40 bg-[var(--al-green-bg)] text-[var(--al-green-fg)]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-foreground hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-hover)]",
                )}
                style={
                  isLadderCopied
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                      }
                    : undefined
                }
              >
                {isLadderCopied ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Ladder Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Copy Broker Ladder</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="scaled-entry-copy-btn"
                disabled={plan.totalShares <= 0}
                onClick={() => void handleCopyLimitSheet()}
                title={`Copy ${effectiveBroker} multi-tranche GTC limit order sheet`}
                className={cn(
                  "al-chip-btn shrink-0 max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  plan.totalShares <= 0 && "cursor-not-allowed opacity-55",
                )}
                style={
                  isCopied
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                      }
                    : undefined
                }
              >
                {isCopied ? (
                  <span>✓ Copied Tranches</span>
                ) : (
                  <>
                    <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Copy Limit Sheet</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
