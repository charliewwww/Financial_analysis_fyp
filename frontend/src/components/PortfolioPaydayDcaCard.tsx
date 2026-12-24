"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  CalendarCheck2,
  Check,
  Copy,
  Eye,
  EyeOff,
  NotebookPen,
  Plus,
  Receipt,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import {
  getPortfolioHoldingSector,
  TECH_CLUSTER_SECTORS,
  type PortfolioSectorName,
} from "@/components/PortfolioSectorBalanceStrip";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import {
  computeTradeFeeEstimate,
  getBrokerFeeProfileLabel,
  resolveBrokerFeeProfile,
} from "@/lib/broker-fees";
import { playDeskSound } from "@/lib/desk-audio";
import { roundToHkexTick } from "@/lib/hkex-ticks";
import { upsertSingleLevelAlert } from "@/lib/level-alerts-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  DEFAULT_USD_HKD_FX,
  getPortfolioState,
  normalizePortfolioTicker,
  upsertPortfolioHolding,
  type HoldingThesisTag,
  type PortfolioCurrency,
  type PortfolioHolding,
} from "@/lib/portfolio-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  sanitizeTickerNoteText,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export type PaydayDcaStrategy = "underweight" | "nontech" | "conviction";

export type PaydayDcaCadence = "monthly" | "biweekly" | "quarterly";

export type PaydayRowMarketFilter = "all" | "hk" | "us";

export interface FilterPaydayPlanRowsOptions {
  market?: PaydayRowMarketFilter;
  buysOnly?: boolean;
}

export interface PaydayPullbackTrapSpec {
  id: string;
  ticker: string;
  kind: "entry";
  label: string;
  price: number;
  direction: "below";
  currencyPrefix: "$" | "HK$";
  armedSpot: number;
}

export const PAYDAY_CADENCE_MULTIPLIERS: Readonly<
  Record<PaydayDcaCadence, number>
> = {
  monthly: 12,
  biweekly: 26,
  quarterly: 4,
};

export const PAYDAY_CADENCE_LABELS: Readonly<
  Record<PaydayDcaCadence, string>
> = {
  monthly: "Monthly (12×)",
  biweekly: "Bi-Weekly (26×)",
  quarterly: "Quarterly (4×)",
};

export interface PaydayDcaHoldingInput {
  ticker: string;
  shares: number;
  spotPrice: number;
  currency: PortfolioCurrency;
  boardLot?: number | null;
  signal?: string | null;
  conviction?: number | null;
}

export interface PaydayDcaRow {
  ticker: string;
  currency: PortfolioCurrency;
  currencyPrefix: "$" | "HK$";
  isHkex: boolean;
  boardLot: number | null;
  sectorLabel: string;
  isTechCluster: boolean;
  currentWeightPct: number;
  targetBudgetDisplay: number;
  suggestedShares: number;
  suggestedLots: number | null;
  actualSpendLocal: number;
  actualSpendDisplay: number;
  postBuyWeightPct: number;
  status: "buy" | "capped" | "save_for_lot" | "skipped_bearish" | "skipped";
  lotProgressPct: number | null;
  note: string;
}

export interface PaydayDcaPlan {
  strategy: PaydayDcaStrategy;
  depositDisplay: number;
  allocatedDisplay: number;
  unallocatedDisplay: number;
  deploymentPct: number;
  maxSingleNameCapPct: number;
  rows: PaydayDcaRow[];
}

export interface AnnualizedPaydayPace {
  annualDepositDisplay: number;
  annualDeployedDisplay: number;
  annualCarryOverDisplay: number;
  deploymentPct: number;
  buyOrdersPerMonth: number;
  projectedAnnualOrders: number;
  cadence: PaydayDcaCadence;
  depositsPerYear: number;
  projectedAnnualShares: number;
  projectedAnnualLots: number;
}

export interface BuildPaydayDcaMarkdownOptions {
  hideMoney?: boolean;
  now?: Date;
  estimatedFeesDisplay?: number;
  feeDragPct?: number;
  cadence?: PaydayDcaCadence;
}

export interface BuildPaydayDcaMarkdownInput
  extends BuildPaydayDcaMarkdownOptions {
  plan: PaydayDcaPlan;
  displayPrefix: string;
  brokerLabel: string;
}

export interface BuildPaydayDcaNoteSummaryInput {
  plan: PaydayDcaPlan;
  topBuyRow: PaydayDcaRow;
  displayPrefix: string;
  hideMoney?: boolean;
}

export interface ComputePaydayDcaPlanInput {
  holdings: readonly PaydayDcaHoldingInput[];
  depositDisplay: number;
  displayCurrency: PortfolioCurrency;
  fxRate?: number;
  strategy: PaydayDcaStrategy;
  maxSingleNameCapPct?: number;
  excludedTickers?: ReadonlySet<string> | readonly string[];
}

export interface BlendedPaydayUpdate {
  id: string;
  ticker: string;
  prevShares: number;
  addedShares: number;
  newShares: number;
  prevAvgCost: number;
  newAvgCost: number;
  currency: PortfolioCurrency;
  thesisTag?: HoldingThesisTag;
  note?: string;
  addedAt: string;
}

export interface ComputeBlendedPaydayUpdatesResult {
  updates: BlendedPaydayUpdate[];
  totalAddedCount: number;
}

export const PAYDAY_UNDO_DURATION_MS = 5000;

export interface PortfolioPaydayDcaCardProps {
  holdings: readonly PaydayDcaHoldingInput[];
  displayCurrency: PortfolioCurrency;
  fxRate?: number;
  /** Optional override for saved single-name cap % (defaults to `usePersonalRiskProfile().maxSingleNameCapPct`). */
  maxSingleNameCapPct?: number;
  /** Optional override for saved broker label (defaults to `usePersonalRiskProfile().preferredBroker`). */
  preferredBroker?: string;
}

interface DepositPreset {
  amount: number;
  label: string;
}

interface StrategyOption {
  id: PaydayDcaStrategy;
  testId: string;
  label: string;
}

interface CadenceOption {
  id: PaydayDcaCadence;
  testId: string;
  label: string;
}

const CADENCE_OPTIONS: readonly CadenceOption[] = [
  {
    id: "monthly",
    testId: "payday-cadence-monthly",
    label: "Monthly 12×",
  },
  {
    id: "biweekly",
    testId: "payday-cadence-biweekly",
    label: "Bi-Weekly 26×",
  },
  {
    id: "quarterly",
    testId: "payday-cadence-quarterly",
    label: "Quarterly 4×",
  },
] as const;

const DEFAULT_DEPOSIT_BY_CURRENCY: Readonly<Record<PortfolioCurrency, number>> =
  {
    HKD: 10_000,
    USD: 1_500,
  };

const DEPOSIT_PRESETS_BY_CURRENCY: Readonly<
  Record<PortfolioCurrency, readonly DepositPreset[]>
> = {
  HKD: [
    { amount: 5_000, label: "HK$5K" },
    { amount: 10_000, label: "HK$10K" },
    { amount: 25_000, label: "HK$25K" },
  ],
  USD: [
    { amount: 500, label: "$500" },
    { amount: 1_500, label: "$1.5K" },
    { amount: 3_000, label: "$3K" },
  ],
};

const STRATEGY_OPTIONS: readonly StrategyOption[] = [
  {
    id: "underweight",
    testId: "payday-mode-underweight",
    label: "Rebalance Underweight",
  },
  {
    id: "nontech",
    testId: "payday-mode-nontech",
    label: "Balance Non-Tech",
  },
  {
    id: "conviction",
    testId: "payday-mode-bullish",
    label: "Top Conviction",
  },
] as const;

const STRATEGY_LABELS: Readonly<Record<PaydayDcaStrategy, string>> = {
  underweight: "Rebalance Underweight",
  nontech: "Balance Non-Tech",
  conviction: "Top Conviction",
};

const TECH_CLUSTER_SET = new Set<PortfolioSectorName>(TECH_CLUSTER_SECTORS);
const FLOAT_EPSILON = 1e-6;
const DEFAULT_MAX_SINGLE_NAME_CAP_PCT = 30;
const DEFAULT_CONVICTION = 2.5;
const MONEY_MASK = "••••";
const BRIEF_HIDDEN_MONEY = "[Hidden]";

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

function localToDisplay(
  amountLocal: number,
  localCurrency: PortfolioCurrency,
  displayCurrency: PortfolioCurrency,
  fxRate: number,
): number {
  if (localCurrency === displayCurrency) return amountLocal;
  return localCurrency === "USD" ? amountLocal * fxRate : amountLocal / fxRate;
}

function displayToLocal(
  amountDisplay: number,
  localCurrency: PortfolioCurrency,
  displayCurrency: PortfolioCurrency,
  fxRate: number,
): number {
  if (localCurrency === displayCurrency) return amountDisplay;
  return localCurrency === "USD" ? amountDisplay / fxRate : amountDisplay * fxRate;
}

function normalizeSignal(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

function fmtWholeMoney(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

function fmtPreciseMoney(value: number, prefix: string): string {
  if (!Number.isFinite(value) || value <= 0) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatIsoDate(now?: Date): string {
  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  return safeDate.toISOString().slice(0, 10);
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function maskNoteDollarAmounts(note: string, replacement: string): string {
  return note.replace(/(?:HK\$|US\$|\$)\s?[\d,]+(?:\.\d+)?/g, replacement);
}

interface NormalizedHoldingItem {
  ticker: string;
  shares: number;
  spotPrice: number;
  currency: PortfolioCurrency;
  currencyPrefix: "$" | "HK$";
  isHkex: boolean;
  boardLot: number | null;
  sectorLabel: PortfolioSectorName;
  isTechCluster: boolean;
  signal: string | null;
  conviction: number | null;
  currentValueLocal: number;
  currentValueDisplay: number;
  currentWeightPct: number;
  maxAllowedAddDisplay: number;
  isManuallySkipped: boolean;
  isSkippedBearish: boolean;
  targetBudgetDisplay: number;
  wasCapConstrained: boolean;
}

const MANUAL_SKIP_NOTE =
  "Skipped for this payday — budget redirected to active holdings.";

/**
 * Pure monthly payday DCA allocator:
 * - Converts holdings into `displayCurrency` using `fxRate` (`DEFAULT_USD_HKD_FX` fallback).
 * - Excludes any manually skipped tickers (`excludedTickers`) so 100% of `depositDisplay`
 *   reallocates across the remaining active holdings while preserving skipped rows visibly.
 * - Computes remaining single-name cap room against `postTotalEquity = currentTotalEquity + depositDisplay`.
 * - Distributes `depositDisplay` via cap-respecting water-filling under `"underweight"`, `"nontech"`, or `"conviction"`.
 * - Snaps cleanly to integer US shares or authentic HKEX board-lot multiples, marking sub-lot allocations
 *   as `"save_for_lot"` with exact progress % toward 1 full lot / share.
 */
export function computePaydayDcaPlan({
  holdings,
  depositDisplay,
  displayCurrency,
  fxRate = DEFAULT_USD_HKD_FX,
  strategy,
  maxSingleNameCapPct = DEFAULT_MAX_SINGLE_NAME_CAP_PCT,
  excludedTickers,
}: ComputePaydayDcaPlanInput): PaydayDcaPlan {
  const excludedSet = new Set<string>();
  if (excludedTickers) {
    for (const rawTicker of excludedTickers) {
      if (typeof rawTicker !== "string") continue;
      const canonical = normalizePortfolioTicker(rawTicker);
      if (canonical) excludedSet.add(canonical);
    }
  }
  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;
  const safeDeposit =
    typeof depositDisplay === "number" &&
    Number.isFinite(depositDisplay) &&
    depositDisplay > 0
      ? round2(depositDisplay)
      : 0;
  const safeCapPct =
    typeof maxSingleNameCapPct === "number" &&
    Number.isFinite(maxSingleNameCapPct) &&
    maxSingleNameCapPct > 0
      ? Math.min(100, Math.max(1, maxSingleNameCapPct))
      : DEFAULT_MAX_SINGLE_NAME_CAP_PCT;

  const normalizedHoldings: NormalizedHoldingItem[] = [];

  for (const h of holdings) {
    if (!h || typeof h.ticker !== "string") continue;
    const ticker = normalizePortfolioTicker(h.ticker);
    if (!ticker) continue;
    const spotPrice =
      typeof h.spotPrice === "number" &&
      Number.isFinite(h.spotPrice) &&
      h.spotPrice > 0
        ? h.spotPrice
        : 0;
    const shares =
      typeof h.shares === "number" && Number.isFinite(h.shares) && h.shares >= 0
        ? h.shares
        : 0;
    if (spotPrice <= 0) continue;

    const isHkex = h.currency === "HKD" || ticker.endsWith(".HK");
    const currency: PortfolioCurrency = isHkex ? "HKD" : "USD";
    const currencyPrefix: "$" | "HK$" = currency === "HKD" ? "HK$" : "$";
    const boardLot = isHkex
      ? typeof h.boardLot === "number" &&
        Number.isFinite(h.boardLot) &&
        h.boardLot > 0
        ? Math.round(h.boardLot)
        : (getHkexBoardLotSize(ticker) ?? 100)
      : null;

    const sectorLabel = getPortfolioHoldingSector(ticker);
    const isTechCluster = TECH_CLUSTER_SET.has(sectorLabel);
    const signal = normalizeSignal(h.signal);
    const conviction =
      typeof h.conviction === "number" &&
      Number.isFinite(h.conviction) &&
      h.conviction > 0
        ? h.conviction
        : null;

    const currentValueLocal = shares * spotPrice;
    const currentValueDisplay = localToDisplay(
      currentValueLocal,
      currency,
      displayCurrency,
      safeFx,
    );

    normalizedHoldings.push({
      ticker,
      shares,
      spotPrice,
      currency,
      currencyPrefix,
      isHkex,
      boardLot,
      sectorLabel,
      isTechCluster,
      signal,
      conviction,
      currentValueLocal,
      currentValueDisplay,
      currentWeightPct: 0,
      maxAllowedAddDisplay: 0,
      isManuallySkipped: excludedSet.has(ticker),
      isSkippedBearish: false,
      targetBudgetDisplay: 0,
      wasCapConstrained: false,
    });
  }

  if (normalizedHoldings.length === 0) {
    return {
      strategy,
      depositDisplay: safeDeposit,
      allocatedDisplay: 0,
      unallocatedDisplay: safeDeposit,
      deploymentPct: 0,
      maxSingleNameCapPct: safeCapPct,
      rows: [],
    };
  }

  const currentTotalEquity = normalizedHoldings.reduce(
    (sum, item) => sum + item.currentValueDisplay,
    0,
  );
  const postTotalEquity = currentTotalEquity + safeDeposit;

  const hasNonBearish = normalizedHoldings.some(
    (item) => !item.isManuallySkipped && item.signal !== "BEARISH",
  );

  for (const item of normalizedHoldings) {
    item.currentWeightPct =
      currentTotalEquity > 0
        ? (item.currentValueDisplay / currentTotalEquity) * 100
        : 0;
    const capDollar = (safeCapPct / 100) * postTotalEquity;
    item.maxAllowedAddDisplay = Math.max(
      0,
      capDollar - item.currentValueDisplay,
    );
    item.isSkippedBearish =
      !item.isManuallySkipped &&
      strategy === "conviction" &&
      hasNonBearish &&
      item.signal === "BEARISH";
  }

  const eligible = normalizedHoldings.filter(
    (item) =>
      !item.isManuallySkipped &&
      !item.isSkippedBearish &&
      item.maxAllowedAddDisplay > FLOAT_EPSILON,
  );

  if (safeDeposit > 0 && eligible.length > 0) {
    const hasNonTechEligible = eligible.some((item) => !item.isTechCluster);

    const scoreMap = new Map<NormalizedHoldingItem, number>();
    for (const item of eligible) {
      let score: number;
      if (strategy === "nontech") {
        score = hasNonTechEligible
          ? item.isTechCluster
            ? 1
            : 3
          : 1 / Math.max(item.currentWeightPct, 2);
      } else if (strategy === "conviction") {
        const baseConv = item.conviction ?? DEFAULT_CONVICTION;
        const signalBoost = item.signal === "BULLISH" ? 1.5 : 1.0;
        score = Math.max(0.5, baseConv) * signalBoost;
      } else {
        // "underweight": inversely proportional to current weight
        score = 1 / Math.max(item.currentWeightPct, 2);
      }
      scoreMap.set(item, score);
    }

    // Iterative cap-respecting water-filling across eligible holdings
    let remaining = safeDeposit;
    let active = [...eligible];

    while (remaining > FLOAT_EPSILON && active.length > 0) {
      const totalScore = active.reduce(
        (sum, item) => sum + (scoreMap.get(item) ?? 1),
        0,
      );
      if (totalScore <= 0) break;

      const cappedThisPass: NormalizedHoldingItem[] = [];
      for (const item of active) {
        const share = (remaining * (scoreMap.get(item) ?? 1)) / totalScore;
        if (share >= item.maxAllowedAddDisplay - FLOAT_EPSILON) {
          cappedThisPass.push(item);
        }
      }

      if (cappedThisPass.length > 0) {
        for (const item of cappedThisPass) {
          item.targetBudgetDisplay = item.maxAllowedAddDisplay;
          item.wasCapConstrained = true;
          remaining = Math.max(0, remaining - item.maxAllowedAddDisplay);
        }
        const cappedSet = new Set(cappedThisPass);
        active = active.filter((item) => !cappedSet.has(item));
      } else {
        for (const item of active) {
          item.targetBudgetDisplay =
            (remaining * (scoreMap.get(item) ?? 1)) / totalScore;
        }
        remaining = 0;
        break;
      }
    }
  }

  const rows: PaydayDcaRow[] = normalizedHoldings.map((item) => {
    const roundedCurrentWeight = round1(item.currentWeightPct);

    if (item.isManuallySkipped) {
      const postWeight =
        postTotalEquity > 0
          ? round1((item.currentValueDisplay / postTotalEquity) * 100)
          : roundedCurrentWeight;
      return {
        ticker: item.ticker,
        currency: item.currency,
        currencyPrefix: item.currencyPrefix,
        isHkex: item.isHkex,
        boardLot: item.boardLot,
        sectorLabel: item.sectorLabel,
        isTechCluster: item.isTechCluster,
        currentWeightPct: roundedCurrentWeight,
        targetBudgetDisplay: 0,
        suggestedShares: 0,
        suggestedLots: null,
        actualSpendLocal: 0,
        actualSpendDisplay: 0,
        postBuyWeightPct: postWeight,
        status: "skipped",
        lotProgressPct: null,
        note: MANUAL_SKIP_NOTE,
      };
    }

    if (item.isSkippedBearish) {
      const postWeight =
        postTotalEquity > 0
          ? round1((item.currentValueDisplay / postTotalEquity) * 100)
          : roundedCurrentWeight;
      return {
        ticker: item.ticker,
        currency: item.currency,
        currencyPrefix: item.currencyPrefix,
        isHkex: item.isHkex,
        boardLot: item.boardLot,
        sectorLabel: item.sectorLabel,
        isTechCluster: item.isTechCluster,
        currentWeightPct: roundedCurrentWeight,
        targetBudgetDisplay: 0,
        suggestedShares: 0,
        suggestedLots: item.isHkex ? 0 : null,
        actualSpendLocal: 0,
        actualSpendDisplay: 0,
        postBuyWeightPct: postWeight,
        status: "skipped_bearish",
        lotProgressPct: null,
        note: "Skipped · Bearish desk signal",
      };
    }

    if (item.maxAllowedAddDisplay <= FLOAT_EPSILON) {
      const postWeight =
        postTotalEquity > 0
          ? round1((item.currentValueDisplay / postTotalEquity) * 100)
          : roundedCurrentWeight;
      return {
        ticker: item.ticker,
        currency: item.currency,
        currencyPrefix: item.currencyPrefix,
        isHkex: item.isHkex,
        boardLot: item.boardLot,
        sectorLabel: item.sectorLabel,
        isTechCluster: item.isTechCluster,
        currentWeightPct: roundedCurrentWeight,
        targetBudgetDisplay: 0,
        suggestedShares: 0,
        suggestedLots: item.isHkex ? 0 : null,
        actualSpendLocal: 0,
        actualSpendDisplay: 0,
        postBuyWeightPct: postWeight,
        status: "capped",
        lotProgressPct: null,
        note: `At ${safeCapPct}% cap (now ${roundedCurrentWeight.toFixed(1)}%)`,
      };
    }

    const unitShares = item.isHkex && item.boardLot != null ? item.boardLot : 1;
    const oneUnitCostLocal = item.spotPrice * unitShares;
    const localBudget = displayToLocal(
      item.targetBudgetDisplay,
      item.currency,
      displayCurrency,
      safeFx,
    );

    const units =
      localBudget > FLOAT_EPSILON && oneUnitCostLocal > 0
        ? Math.floor((localBudget + 1e-9) / oneUnitCostLocal)
        : 0;

    if (units >= 1) {
      const suggestedShares = units * unitShares;
      const suggestedLots = item.isHkex ? units : null;
      const actualSpendLocal = round2(suggestedShares * item.spotPrice);
      const actualSpendDisplay = round2(
        localToDisplay(actualSpendLocal, item.currency, displayCurrency, safeFx),
      );
      const postWeight =
        postTotalEquity > 0
          ? round1(
              ((item.currentValueDisplay + actualSpendDisplay) /
                postTotalEquity) *
                100,
            )
          : roundedCurrentWeight;

      const capSuffix = item.wasCapConstrained
        ? ` · Capped at ${safeCapPct}%`
        : "";
      const note = item.isHkex
        ? `${units} ${units === 1 ? "lot" : "lots"} (${unitShares}/lot · ${fmtWholeMoney(oneUnitCostLocal, item.currencyPrefix)}/lot)${capSuffix}`
        : `${suggestedShares.toLocaleString("en-US")} ${suggestedShares === 1 ? "share" : "shares"} @ ${item.currencyPrefix}${item.spotPrice.toFixed(2)}${capSuffix}`;

      return {
        ticker: item.ticker,
        currency: item.currency,
        currencyPrefix: item.currencyPrefix,
        isHkex: item.isHkex,
        boardLot: item.boardLot,
        sectorLabel: item.sectorLabel,
        isTechCluster: item.isTechCluster,
        currentWeightPct: roundedCurrentWeight,
        targetBudgetDisplay: round2(item.targetBudgetDisplay),
        suggestedShares,
        suggestedLots,
        actualSpendLocal,
        actualSpendDisplay,
        postBuyWeightPct: postWeight,
        status: "buy",
        lotProgressPct: null,
        note,
      };
    }

    // Positive cap room, but localBudget < 1 HKEX lot (or < 1 US share)
    const rawPct =
      oneUnitCostLocal > 0 ? (localBudget / oneUnitCostLocal) * 100 : 0;
    const lotProgressPct = Math.min(99, Math.max(0, Math.round(rawPct)));
    const postWeight =
      postTotalEquity > 0
        ? round1((item.currentValueDisplay / postTotalEquity) * 100)
        : roundedCurrentWeight;

    const unitLabel = item.isHkex ? "lot" : "share";
    let note: string;
    if (localBudget <= FLOAT_EPSILON) {
      note = "Enter payday deposit to size";
    } else {
      const paydaysNeeded = Math.max(
        2,
        Math.ceil(oneUnitCostLocal / localBudget),
      );
      note = `Save ~${paydaysNeeded} paydays (${lotProgressPct}% of 1 ${unitLabel})`;
    }

    return {
      ticker: item.ticker,
      currency: item.currency,
      currencyPrefix: item.currencyPrefix,
      isHkex: item.isHkex,
      boardLot: item.boardLot,
      sectorLabel: item.sectorLabel,
      isTechCluster: item.isTechCluster,
      currentWeightPct: roundedCurrentWeight,
      targetBudgetDisplay: round2(item.targetBudgetDisplay),
      suggestedShares: 0,
      suggestedLots: item.isHkex ? 0 : null,
      actualSpendLocal: 0,
      actualSpendDisplay: 0,
      postBuyWeightPct: postWeight,
      status: "save_for_lot",
      lotProgressPct,
      note,
    };
  });

  const statusOrder: Readonly<Record<PaydayDcaRow["status"], number>> = {
    buy: 0,
    save_for_lot: 1,
    capped: 2,
    skipped_bearish: 3,
    skipped: 4,
  };

  rows.sort((a, b) => {
    if (statusOrder[a.status] !== statusOrder[b.status]) {
      return statusOrder[a.status] - statusOrder[b.status];
    }
    if (a.status === "buy" && b.actualSpendDisplay !== a.actualSpendDisplay) {
      return b.actualSpendDisplay - a.actualSpendDisplay;
    }
    if (
      a.status === "save_for_lot" &&
      (b.lotProgressPct ?? 0) !== (a.lotProgressPct ?? 0)
    ) {
      return (b.lotProgressPct ?? 0) - (a.lotProgressPct ?? 0);
    }
    if (a.status === "capped" && b.currentWeightPct !== a.currentWeightPct) {
      return b.currentWeightPct - a.currentWeightPct;
    }
    return a.ticker.localeCompare(b.ticker);
  });

  const allocatedDisplay = round2(
    rows.reduce((sum, row) => sum + row.actualSpendDisplay, 0),
  );
  const unallocatedDisplay = round2(Math.max(0, safeDeposit - allocatedDisplay));
  const deploymentPct =
    safeDeposit > 0
      ? round1(Math.min(100, (allocatedDisplay / safeDeposit) * 100))
      : 0;

  return {
    strategy,
    depositDisplay: safeDeposit,
    allocatedDisplay,
    unallocatedDisplay,
    deploymentPct,
    maxSingleNameCapPct: safeCapPct,
    rows,
  };
}

/**
 * Pure annualized payday pace projection derived from a single payday
 * `PaydayDcaPlan` snapshot scaled by `PAYDAY_CADENCE_MULTIPLIERS[cadence]`
 * (`"monthly"` 12×, `"biweekly"` 26×, or `"quarterly"` 4×).
 *
 * Defaults to `"monthly"` (12×) when `cadence` is omitted and preserves exact
 * 6-key enumerable equality for legacy 1-arg callers while exposing `cadence`,
 * `depositsPerYear`, `projectedAnnualShares`, and `projectedAnnualLots`.
 */
export function computeAnnualizedPaydayPace(
  plan: PaydayDcaPlan,
  cadence?: PaydayDcaCadence,
): AnnualizedPaydayPace {
  const explicitCadence = cadence !== undefined;
  const resolvedCadence: PaydayDcaCadence =
    cadence !== undefined && cadence in PAYDAY_CADENCE_MULTIPLIERS
      ? cadence
      : "monthly";
  const multiplier = PAYDAY_CADENCE_MULTIPLIERS[resolvedCadence];

  const safeDeposit =
    typeof plan.depositDisplay === "number" &&
    Number.isFinite(plan.depositDisplay) &&
    plan.depositDisplay > 0
      ? plan.depositDisplay
      : 0;
  const safeAllocated =
    typeof plan.allocatedDisplay === "number" &&
    Number.isFinite(plan.allocatedDisplay) &&
    plan.allocatedDisplay > 0
      ? plan.allocatedDisplay
      : 0;
  const safeUnallocated =
    typeof plan.unallocatedDisplay === "number" &&
    Number.isFinite(plan.unallocatedDisplay) &&
    plan.unallocatedDisplay > 0
      ? plan.unallocatedDisplay
      : 0;
  const deploymentPct =
    typeof plan.deploymentPct === "number" &&
    Number.isFinite(plan.deploymentPct) &&
    plan.deploymentPct > 0
      ? plan.deploymentPct
      : 0;

  const buyRows = Array.isArray(plan.rows)
    ? plan.rows.filter((r) => r.status === "buy")
    : [];
  const buyOrdersPerMonth = buyRows.length;

  let sharesPerPayday = 0;
  let lotsPerPayday = 0;
  for (const row of buyRows) {
    if (
      typeof row.suggestedShares === "number" &&
      Number.isFinite(row.suggestedShares) &&
      row.suggestedShares > 0
    ) {
      sharesPerPayday += row.suggestedShares;
    }
    if (
      row.isHkex &&
      typeof row.suggestedLots === "number" &&
      Number.isFinite(row.suggestedLots) &&
      row.suggestedLots > 0
    ) {
      lotsPerPayday += row.suggestedLots;
    }
  }

  const annualDepositDisplay = round2(safeDeposit * multiplier);
  const annualDeployedDisplay = round2(safeAllocated * multiplier);
  const annualCarryOverDisplay = round2(safeUnallocated * multiplier);
  const projectedAnnualOrders = buyOrdersPerMonth * multiplier;
  const projectedAnnualShares = round2(sharesPerPayday * multiplier);
  const projectedAnnualLots = round2(lotsPerPayday * multiplier);

  if (explicitCadence) {
    return {
      annualDepositDisplay,
      annualDeployedDisplay,
      annualCarryOverDisplay,
      deploymentPct,
      buyOrdersPerMonth,
      projectedAnnualOrders,
      cadence: resolvedCadence,
      depositsPerYear: multiplier,
      projectedAnnualShares,
      projectedAnnualLots,
    };
  }

  const legacyResult = {
    annualDepositDisplay,
    annualDeployedDisplay,
    annualCarryOverDisplay,
    deploymentPct,
    buyOrdersPerMonth,
    projectedAnnualOrders,
  } as AnnualizedPaydayPace;

  Object.defineProperties(legacyResult, {
    cadence: {
      value: resolvedCadence,
      enumerable: false,
      configurable: true,
      writable: false,
    },
    depositsPerYear: {
      value: multiplier,
      enumerable: false,
      configurable: true,
      writable: false,
    },
    projectedAnnualShares: {
      value: projectedAnnualShares,
      enumerable: false,
      configurable: true,
      writable: false,
    },
    projectedAnnualLots: {
      value: projectedAnnualLots,
      enumerable: false,
      configurable: true,
      writable: false,
    },
  });

  return legacyResult;
}

function isBuildPaydayDcaMarkdownInput(
  value: PaydayDcaPlan | BuildPaydayDcaMarkdownInput,
): value is BuildPaydayDcaMarkdownInput {
  return "plan" in value && value.plan != null && typeof value.plan === "object";
}

/**
 * Exports the Monthly Payday DCA Plan as a clean Markdown table ready for
 * pasting into Notion, Obsidian, or broker execution checklists.
 * Supports both the original positional signature and an input/options object
 * with optional `hideMoney` privacy masking (`[Hidden]`).
 */
export function buildPaydayDcaMarkdown(
  input: BuildPaydayDcaMarkdownInput,
): string;
export function buildPaydayDcaMarkdown(
  plan: PaydayDcaPlan,
  displayPrefix: string,
  brokerLabel: string,
  nowOrOptions?: Date | BuildPaydayDcaMarkdownOptions,
  options?: BuildPaydayDcaMarkdownOptions,
): string;
export function buildPaydayDcaMarkdown(
  planOrInput: PaydayDcaPlan | BuildPaydayDcaMarkdownInput,
  displayPrefix?: string,
  brokerLabel?: string,
  nowOrOptions?: Date | BuildPaydayDcaMarkdownOptions,
  options?: BuildPaydayDcaMarkdownOptions,
): string {
  let plan: PaydayDcaPlan;
  let resolvedPrefix: string;
  let resolvedBroker: string;
  let resolvedNow: Date | undefined;
  let hideMoney = false;
  let providedFeesDisplay: number | undefined;
  let providedFeeDragPct: number | undefined;
  let providedCadence: PaydayDcaCadence | undefined;

  if (isBuildPaydayDcaMarkdownInput(planOrInput)) {
    plan = planOrInput.plan;
    resolvedPrefix = planOrInput.displayPrefix;
    resolvedBroker = planOrInput.brokerLabel;
    resolvedNow = planOrInput.now;
    hideMoney = Boolean(planOrInput.hideMoney);
    providedFeesDisplay = planOrInput.estimatedFeesDisplay;
    providedFeeDragPct = planOrInput.feeDragPct;
    providedCadence = planOrInput.cadence;
  } else {
    plan = planOrInput;
    resolvedPrefix = displayPrefix ?? "$";
    resolvedBroker = brokerLabel ?? "Futu / Moomoo";
    if (nowOrOptions instanceof Date) {
      resolvedNow = nowOrOptions;
      hideMoney = Boolean(options?.hideMoney);
      providedFeesDisplay = options?.estimatedFeesDisplay;
      providedFeeDragPct = options?.feeDragPct;
      providedCadence = options?.cadence;
    } else if (nowOrOptions && typeof nowOrOptions === "object") {
      resolvedNow = nowOrOptions.now;
      hideMoney = Boolean(nowOrOptions.hideMoney);
      providedFeesDisplay = nowOrOptions.estimatedFeesDisplay;
      providedFeeDragPct = nowOrOptions.feeDragPct;
      providedCadence = nowOrOptions.cadence;
    } else {
      resolvedNow = undefined;
      hideMoney = Boolean(options?.hideMoney);
      providedFeesDisplay = options?.estimatedFeesDisplay;
      providedFeeDragPct = options?.feeDragPct;
      providedCadence = options?.cadence;
    }
  }

  const isoDate = formatIsoDate(resolvedNow);
  const prefix = resolvedPrefix || "$";
  const strategyTitle = STRATEGY_LABELS[plan.strategy];
  const safeBroker = resolvedBroker?.trim() || "Futu / Moomoo";
  const resolvedCadence: PaydayDcaCadence =
    providedCadence !== undefined &&
    providedCadence in PAYDAY_CADENCE_MULTIPLIERS
      ? providedCadence
      : "monthly";
  const annualPace = computeAnnualizedPaydayPace(plan, resolvedCadence);

  let resolvedFeesDisplay: number | null = null;
  let resolvedFeeDragPct = 0;
  if (plan.allocatedDisplay > 0) {
    if (
      typeof providedFeesDisplay === "number" &&
      Number.isFinite(providedFeesDisplay) &&
      providedFeesDisplay >= 0
    ) {
      resolvedFeesDisplay = round2(providedFeesDisplay);
    } else {
      const inferredBrokerId = resolveBrokerFeeProfile(safeBroker);
      const inferredCurrency: PortfolioCurrency =
        prefix === "HK$" ? "HKD" : "USD";
      let totalFee = 0;
      for (const row of plan.rows) {
        if (
          row.status !== "buy" ||
          row.suggestedShares <= 0 ||
          row.actualSpendLocal <= 0
        ) {
          continue;
        }
        const est = computeTradeFeeEstimate({
          market: row.isHkex ? "HKEX" : "US",
          notional: row.actualSpendLocal,
          shares: row.suggestedShares,
          broker: inferredBrokerId,
          sideCount: 1,
        });
        totalFee += localToDisplay(
          est.oneWayCost,
          row.currency,
          inferredCurrency,
          DEFAULT_USD_HKD_FX,
        );
      }
      resolvedFeesDisplay = round2(totalFee);
    }
    resolvedFeeDragPct =
      typeof providedFeeDragPct === "number" &&
      Number.isFinite(providedFeeDragPct) &&
      providedFeeDragPct >= 0
        ? round2(providedFeeDragPct)
        : round2((resolvedFeesDisplay / plan.allocatedDisplay) * 100);
  }

  const depositText = hideMoney
    ? BRIEF_HIDDEN_MONEY
    : fmtWholeMoney(plan.depositDisplay, prefix);
  const allocatedText = hideMoney
    ? BRIEF_HIDDEN_MONEY
    : fmtWholeMoney(plan.allocatedDisplay, prefix);
  const unallocatedText = hideMoney
    ? BRIEF_HIDDEN_MONEY
    : fmtWholeMoney(plan.unallocatedDisplay, prefix);

  const lines: string[] = [
    `# MarketPulse Monthly Payday DCA Plan (${isoDate})`,
    "",
    `Strategy: **${strategyTitle}** · Cap Guard: **≤${plan.maxSingleNameCapPct}%** · Broker: **${safeBroker}**`,
    `Deposit: **${depositText}** · Deployable Now: **${allocatedText}** (${plan.deploymentPct.toFixed(1)}%) · Carry-Over Cash: **${unallocatedText}**`,
  ];

  if (hideMoney) {
    lines.push(`Privacy Mask: **Enabled (${BRIEF_HIDDEN_MONEY})**`);
  }

  if (plan.depositDisplay > 0) {
    const annualDepositText = hideMoney
      ? BRIEF_HIDDEN_MONEY
      : fmtWholeMoney(annualPace.annualDepositDisplay, prefix);
    const annualDeployedText = hideMoney
      ? BRIEF_HIDDEN_MONEY
      : fmtWholeMoney(annualPace.annualDeployedDisplay, prefix);
    lines.push(
      `12-Mo Payday Pace: **${annualDepositText}**/yr deposit · **${annualDeployedText}**/yr deployed (${annualPace.deploymentPct.toFixed(1)}%) · **${annualPace.projectedAnnualOrders} buys/yr** · ${PAYDAY_CADENCE_LABELS[resolvedCadence]}`,
    );
  }

  if (resolvedFeesDisplay !== null) {
    const feeText = hideMoney
      ? BRIEF_HIDDEN_MONEY
      : fmtPreciseMoney(resolvedFeesDisplay, prefix);
    lines.push(
      `Est. 1-Way Fees (${safeBroker}): **${feeText}** (${resolvedFeeDragPct.toFixed(2)}% drag)`,
    );
  }

  const manualSkippedRows = plan.rows.filter((r) => r.status === "skipped");
  if (manualSkippedRows.length > 0) {
    lines.push(
      `Skipped This Payday: **${manualSkippedRows.map((r) => r.ticker).join(", ")}** (${manualSkippedRows.length} ${manualSkippedRows.length === 1 ? "holding" : "holdings"})`,
    );
  }

  lines.push("");

  if (plan.rows.length === 0) {
    lines.push("_No portfolio holdings available for payday allocation._");
    return lines.join("\n");
  }

  lines.push(
    "| Ticker | Sector | Action | Size | Est. Spend | Post Wt | Note |",
    "| --- | --- | --- | ---: | ---: | ---: | --- |",
  );

  for (const row of plan.rows) {
    const actionLabel =
      row.status === "buy"
        ? "BUY"
        : row.status === "save_for_lot"
          ? "SAVE FOR LOT"
          : row.status === "capped"
            ? "CAPPED"
            : row.status === "skipped"
              ? "Skipped"
              : "SKIPPED";

    const sizeText =
      row.status === "buy"
        ? row.isHkex && row.suggestedLots != null
          ? `${row.suggestedLots} ${row.suggestedLots === 1 ? "lot" : "lots"} (${row.suggestedShares.toLocaleString("en-US")} sh)`
          : `${row.suggestedShares.toLocaleString("en-US")} sh`
        : row.status === "save_for_lot" && row.lotProgressPct != null
          ? `${row.lotProgressPct}% of 1 ${row.isHkex ? "lot" : "sh"}`
          : "—";

    const spendText =
      row.actualSpendLocal > 0
        ? hideMoney
          ? BRIEF_HIDDEN_MONEY
          : fmtWholeMoney(row.actualSpendLocal, row.currencyPrefix)
        : "—";

    const noteText = hideMoney
      ? maskNoteDollarAmounts(row.note, BRIEF_HIDDEN_MONEY)
      : row.note;

    lines.push(
      `| ${escapeMarkdownCell(row.ticker)} | ${escapeMarkdownCell(row.sectorLabel)} | ${actionLabel} | ${escapeMarkdownCell(sizeText)} | ${escapeMarkdownCell(spendText)} | ${row.postBuyWeightPct.toFixed(1)}% | ${escapeMarkdownCell(noteText)} |`,
    );
  }

  return lines.join("\n");
}

/**
 * Pure 1-line payday DCA summary builder for saving the top buy ticker's
 * allocation plan into the private per-ticker notebook (`ticker-notes-store`).
 * Strictly capped at `TICKER_NOTE_MAX_LENGTH` (200 chars) with clean `…` truncation,
 * and omits all raw `$` / `HK$` amounts when `hideMoney` is active.
 */
export function buildPaydayDcaNoteSummary({
  plan,
  topBuyRow,
  displayPrefix,
  hideMoney = false,
}: BuildPaydayDcaNoteSummaryInput): string {
  const strategyLabel =
    STRATEGY_LABELS[plan.strategy] ??
    (typeof plan.strategy === "string" && plan.strategy.trim()
      ? plan.strategy.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim()
      : "Rebalance Underweight");

  const ticker =
    typeof topBuyRow.ticker === "string"
      ? topBuyRow.ticker
          .replace(/[\r\n]+/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .toUpperCase()
      : "";

  const shares =
    typeof topBuyRow.suggestedShares === "number" &&
    Number.isFinite(topBuyRow.suggestedShares) &&
    topBuyRow.suggestedShares > 0
      ? Math.round(topBuyRow.suggestedShares)
      : 0;
  const sharesText = shares.toLocaleString("en-US");

  const lots =
    topBuyRow.isHkex &&
    typeof topBuyRow.suggestedLots === "number" &&
    Number.isFinite(topBuyRow.suggestedLots) &&
    topBuyRow.suggestedLots > 0
      ? Math.round(topBuyRow.suggestedLots)
      : null;
  const buySegment =
    lots != null
      ? `Buy ${sharesText} sh (${lots} ${lots === 1 ? "lot" : "lots"})`
      : `Buy ${sharesText} sh`;

  const currentWeightPct =
    typeof topBuyRow.currentWeightPct === "number" &&
    Number.isFinite(topBuyRow.currentWeightPct)
      ? round1(Math.max(0, topBuyRow.currentWeightPct))
      : 0;
  const postBuyWeightPct =
    typeof topBuyRow.postBuyWeightPct === "number" &&
    Number.isFinite(topBuyRow.postBuyWeightPct)
      ? round1(Math.max(0, topBuyRow.postBuyWeightPct))
      : currentWeightPct;
  const weightSegment = `Wt ${currentWeightPct.toFixed(1)}% → ${postBuyWeightPct.toFixed(1)}%`;

  const deploymentPct =
    typeof plan.deploymentPct === "number" &&
    Number.isFinite(plan.deploymentPct)
      ? round1(Math.max(0, plan.deploymentPct))
      : 0;

  let spendText: string;
  if (hideMoney) {
    spendText = BRIEF_HIDDEN_MONEY;
  } else {
    const localPrefix = topBuyRow.currencyPrefix || displayPrefix || "$";
    if (
      typeof topBuyRow.actualSpendLocal === "number" &&
      Number.isFinite(topBuyRow.actualSpendLocal) &&
      topBuyRow.actualSpendLocal > 0
    ) {
      spendText = fmtWholeMoney(topBuyRow.actualSpendLocal, localPrefix);
    } else if (
      typeof topBuyRow.actualSpendDisplay === "number" &&
      Number.isFinite(topBuyRow.actualSpendDisplay) &&
      topBuyRow.actualSpendDisplay > 0
    ) {
      spendText = fmtWholeMoney(
        topBuyRow.actualSpendDisplay,
        displayPrefix || localPrefix,
      );
    } else {
      spendText = fmtWholeMoney(0, localPrefix);
    }
  }

  const headerSegment = ticker
    ? `[Payday DCA · ${strategyLabel}] ${ticker}`
    : `[Payday DCA · ${strategyLabel}]`;

  const raw = [
    headerSegment,
    buySegment,
    weightSegment,
    `Spend ${spendText}`,
    `Deployed ${deploymentPct.toFixed(1)}%`,
  ]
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

/**
 * Pure blended fill calculator:
 * Matches each executable `"buy"` row in `plan.rows` against the live portfolio store holdings
 * (by normalized ticker), computes the exact weighted blended average cost in local currency,
 * and preserves `id`, `currency`, `thesisTag`, `note`, and `addedAt`.
 */
export function computeBlendedPaydayUpdates(
  storeHoldings: readonly PortfolioHolding[],
  plan: PaydayDcaPlan,
  holdingsWithSpot?: readonly Pick<PaydayDcaHoldingInput, "ticker" | "spotPrice">[],
): ComputeBlendedPaydayUpdatesResult {
  const storeByTicker = new Map<string, PortfolioHolding>();
  for (const holding of storeHoldings) {
    if (!holding || typeof holding.ticker !== "string") continue;
    const sym = normalizePortfolioTicker(holding.ticker);
    if (!sym || storeByTicker.has(sym)) continue;
    storeByTicker.set(sym, holding);
  }

  const spotByTicker = new Map<string, number>();
  if (holdingsWithSpot) {
    for (const item of holdingsWithSpot) {
      if (!item || typeof item.ticker !== "string") continue;
      const sym = normalizePortfolioTicker(item.ticker);
      if (
        !sym ||
        typeof item.spotPrice !== "number" ||
        !Number.isFinite(item.spotPrice) ||
        item.spotPrice <= 0
      ) {
        continue;
      }
      spotByTicker.set(sym, item.spotPrice);
    }
  }

  const updates: BlendedPaydayUpdate[] = [];

  for (const row of plan.rows) {
    if (
      row.status !== "buy" ||
      typeof row.suggestedShares !== "number" ||
      !Number.isFinite(row.suggestedShares) ||
      row.suggestedShares <= 0
    ) {
      continue;
    }

    const sym = normalizePortfolioTicker(row.ticker);
    const prev = storeByTicker.get(sym);
    if (!prev) continue;

    const mapSpot = spotByTicker.get(sym);
    const fallbackSpot =
      row.actualSpendLocal > 0 && row.suggestedShares > 0
        ? row.actualSpendLocal / row.suggestedShares
        : 0;
    const spotPrice =
      mapSpot != null && Number.isFinite(mapSpot) && mapSpot > 0
        ? mapSpot
        : fallbackSpot;

    if (!Number.isFinite(spotPrice) || spotPrice <= 0) continue;

    const prevShares = prev.shares;
    const addedShares = row.suggestedShares;
    const newShares = round2(prevShares + addedShares);
    if (!Number.isFinite(newShares) || newShares <= 0) continue;

    const prevAvgCost = prev.avgCost;
    const newAvgCost = round2(
      (prevShares * prevAvgCost + addedShares * spotPrice) / newShares,
    );
    if (!Number.isFinite(newAvgCost) || newAvgCost <= 0) continue;

    updates.push({
      id: prev.id,
      ticker: sym,
      prevShares,
      addedShares,
      newShares,
      prevAvgCost,
      newAvgCost,
      currency: prev.currency,
      ...(prev.thesisTag ? { thesisTag: prev.thesisTag } : {}),
      ...(prev.note ? { note: prev.note } : {}),
      addedAt: prev.addedAt,
    });
  }

  return {
    updates,
    totalAddedCount: updates.length,
  };
}

/**
 * Pure, non-mutating visual filter for the Payday DCA allocation list.
 * - `market === "hk"` keeps HKEX / HKD rows (`row.isHkex === true || row.currency === "HKD"`).
 * - `market === "us"` keeps US / non-HKD rows (`!row.isHkex && row.currency !== "HKD"`).
 * - `buysOnly === true` keeps active executable buy rows (`row.status === "buy" && row.suggestedShares > 0`).
 */
export function filterPaydayPlanRows(
  rows: readonly PaydayDcaRow[],
  options?: FilterPaydayPlanRowsOptions,
): PaydayDcaRow[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const market: PaydayRowMarketFilter = options?.market ?? "all";
  const buysOnly = Boolean(options?.buysOnly);

  return rows.filter((row) => {
    const isHkRow = row.isHkex === true || row.currency === "HKD";
    if (market === "hk" && !isHkRow) return false;
    if (market === "us" && isHkRow) return false;
    if (buysOnly && (row.status !== "buy" || !(row.suggestedShares > 0))) {
      return false;
    }
    return true;
  });
}

/**
 * Pure pullback limit-trap spec builder for every executable `"buy"` row in a
 * `PaydayDcaPlan`:
 * - Resolves spot price from `holdings` (falling back to `actualSpendLocal / suggestedShares`).
 * - Computes `spot * (1 - clamp(pullbackPct, 0.5, 10) / 100)`.
 * - Snaps HKEX rows strictly down via HKEX Rule 501 `roundToHkexTick(rawPrice, "down")`.
 * - Rounds US rows cleanly to 2 decimal places (`round2`).
 * - Deduplicates by normalized ticker using deterministic id `${sym}:payday_entry`.
 */
export function buildPaydayPullbackTrapSpecs(
  plan: PaydayDcaPlan,
  holdings: readonly PaydayDcaHoldingInput[],
  pullbackPct = 2,
): PaydayPullbackTrapSpec[] {
  if (!plan || !Array.isArray(plan.rows) || plan.rows.length === 0) {
    return [];
  }

  const rawPullback =
    typeof pullbackPct === "number" && Number.isFinite(pullbackPct)
      ? pullbackPct
      : 2;
  const clampedPullback = Math.min(10, Math.max(0.5, rawPullback));
  const pctLabel = Number.isInteger(clampedPullback)
    ? String(clampedPullback)
    : String(round2(clampedPullback));
  const label = `Payday Pullback (-${pctLabel}%)`;

  const spotByTicker = new Map<string, number>();
  if (Array.isArray(holdings)) {
    for (const item of holdings) {
      if (!item || typeof item.ticker !== "string") continue;
      const sym = normalizePortfolioTicker(item.ticker);
      if (
        !sym ||
        spotByTicker.has(sym) ||
        typeof item.spotPrice !== "number" ||
        !Number.isFinite(item.spotPrice) ||
        item.spotPrice <= 0
      ) {
        continue;
      }
      spotByTicker.set(sym, item.spotPrice);
    }
  }

  const seen = new Set<string>();
  const specs: PaydayPullbackTrapSpec[] = [];

  for (const row of plan.rows) {
    if (
      !row ||
      row.status !== "buy" ||
      typeof row.suggestedShares !== "number" ||
      !Number.isFinite(row.suggestedShares) ||
      row.suggestedShares <= 0
    ) {
      continue;
    }

    const sym = normalizePortfolioTicker(row.ticker);
    if (!sym || seen.has(sym)) continue;

    const mapSpot = spotByTicker.get(sym);
    const fallbackSpot =
      typeof row.actualSpendLocal === "number" &&
      Number.isFinite(row.actualSpendLocal) &&
      row.actualSpendLocal > 0 &&
      row.suggestedShares > 0
        ? row.actualSpendLocal / row.suggestedShares
        : 0;
    const spot =
      mapSpot != null && Number.isFinite(mapSpot) && mapSpot > 0
        ? mapSpot
        : fallbackSpot;
    if (!Number.isFinite(spot) || spot <= 0) continue;

    const rawPrice = spot * (1 - clampedPullback / 100);
    const isHk = row.isHkex === true || row.currency === "HKD";
    const snappedPrice = isHk
      ? roundToHkexTick(rawPrice, "down")
      : round2(rawPrice);
    if (!Number.isFinite(snappedPrice) || snappedPrice <= 0) continue;

    seen.add(sym);
    specs.push({
      id: `${sym}:payday_entry`,
      ticker: sym,
      kind: "entry",
      label,
      price: snappedPrice,
      direction: "below",
      currencyPrefix: isHk ? "HK$" : "$",
      armedSpot: round2(spot),
    });
  }

  return specs;
}

interface PaydayFillUndoState {
  priorHoldings: PortfolioHolding[];
  updatedCount: number;
}

interface ArmedTrapsFeedbackState {
  scopeKey: string;
  count: number;
}

export function PortfolioPaydayDcaCard({
  holdings,
  displayCurrency,
  fxRate = DEFAULT_USD_HKD_FX,
  maxSingleNameCapPct,
  preferredBroker,
}: PortfolioPaydayDcaCardProps) {
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();
  const riskProfile = usePersonalRiskProfile();

  const [strategy, setStrategy] = useState<PaydayDcaStrategy>("underweight");
  const [cadence, setCadence] = useState<PaydayDcaCadence>("monthly");
  const [skippedTickers, setSkippedTickers] = useState<string[]>([]);
  const [marketFilter, setMarketFilter] = useState<PaydayRowMarketFilter>("all");
  const [buysOnly, setBuysOnly] = useState(false);
  const [depositDraftByCurrency, setDepositDraftByCurrency] = useState<
    Partial<Record<PortfolioCurrency, string>>
  >({});
  const [hideMoney, setHideMoney] = useState(false);
  const [copiedPlan, setCopiedPlan] = useState(false);
  const [savedNoteScopeKey, setSavedNoteScopeKey] = useState<string | null>(
    null,
  );
  const [armedTrapsState, setArmedTrapsState] =
    useState<ArmedTrapsFeedbackState | null>(null);
  const [undoState, setUndoState] = useState<PaydayFillUndoState | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armTrapsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (saveNoteTimerRef.current !== null) {
        clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
      if (armTrapsTimerRef.current !== null) {
        clearTimeout(armTrapsTimerRef.current);
        armTrapsTimerRef.current = null;
      }
      if (undoTimerRef.current !== null) {
        clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
    };
  }, []);

  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;

  const effectiveCapPct =
    typeof maxSingleNameCapPct === "number" &&
    Number.isFinite(maxSingleNameCapPct) &&
    maxSingleNameCapPct > 0
      ? maxSingleNameCapPct
      : riskProfile.maxSingleNameCapPct;

  const effectiveBroker = preferredBroker ?? riskProfile.preferredBroker;
  const brokerId = resolveBrokerFeeProfile(effectiveBroker);
  const brokerLabel = getBrokerFeeProfileLabel(brokerId);

  const displayPrefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";
  const presets = DEPOSIT_PRESETS_BY_CURRENCY[displayCurrency];

  const depositInputValue =
    depositDraftByCurrency[displayCurrency] ??
    String(DEFAULT_DEPOSIT_BY_CURRENCY[displayCurrency]);

  const parsedDeposit = Number(depositInputValue.replace(/,/g, "").trim());
  const depositDisplay =
    Number.isFinite(parsedDeposit) && parsedDeposit > 0 ? parsedDeposit : 0;

  const effectiveSkippedSet = useMemo(() => {
    if (skippedTickers.length === 0 || holdings.length === 0) {
      return new Set<string>();
    }
    const activePortfolioTickers = new Set<string>();
    for (const item of holdings) {
      if (!item || typeof item.ticker !== "string") continue;
      const canonical = normalizePortfolioTicker(item.ticker);
      if (canonical) activePortfolioTickers.add(canonical);
    }
    const intersected = new Set<string>();
    for (const ticker of skippedTickers) {
      if (activePortfolioTickers.has(ticker)) {
        intersected.add(ticker);
      }
    }
    return intersected;
  }, [skippedTickers, holdings]);

  const skippedCount = effectiveSkippedSet.size;

  const plan = useMemo(
    () =>
      computePaydayDcaPlan({
        holdings,
        depositDisplay,
        displayCurrency,
        fxRate: safeFx,
        strategy,
        maxSingleNameCapPct: effectiveCapPct,
        excludedTickers: effectiveSkippedSet,
      }),
    [
      holdings,
      depositDisplay,
      displayCurrency,
      safeFx,
      strategy,
      effectiveCapPct,
      effectiveSkippedSet,
    ],
  );

  const annualPace = useMemo(
    () => computeAnnualizedPaydayPace(plan, cadence),
    [plan, cadence],
  );

  const estimatedFeesDisplay = useMemo(() => {
    let total = 0;
    for (const row of plan.rows) {
      if (
        row.status !== "buy" ||
        row.suggestedShares <= 0 ||
        row.actualSpendLocal <= 0
      ) {
        continue;
      }
      const estimate = computeTradeFeeEstimate({
        market: row.isHkex ? "HKEX" : "US",
        notional: row.actualSpendLocal,
        shares: row.suggestedShares,
        broker: brokerId,
        sideCount: 1,
      });
      total += localToDisplay(
        estimate.oneWayCost,
        row.currency,
        displayCurrency,
        safeFx,
      );
    }
    return round2(total);
  }, [plan.rows, brokerId, displayCurrency, safeFx]);

  const buyRows = useMemo(
    () => plan.rows.filter((r) => r.status === "buy" && r.suggestedShares > 0),
    [plan.rows],
  );
  const buyCount = buyRows.length;

  const hkRowsCount = useMemo(
    () =>
      plan.rows.filter((r) => r.isHkex === true || r.currency === "HKD").length,
    [plan.rows],
  );
  const usRowsCount = plan.rows.length - hkRowsCount;
  const hasDualMarketRows = hkRowsCount > 0 && usRowsCount > 0;
  const hasMixedBuyStatuses = buyCount > 0 && buyCount < plan.rows.length;
  const showListControls = hasDualMarketRows || hasMixedBuyStatuses;

  const effectiveMarketFilter: PaydayRowMarketFilter = hasDualMarketRows
    ? marketFilter
    : "all";
  const effectiveBuysOnly = hasMixedBuyStatuses ? buysOnly : false;
  const hasActiveListFilter =
    effectiveMarketFilter !== "all" || effectiveBuysOnly;

  const visiblePlanRows = useMemo(
    () =>
      filterPaydayPlanRows(plan.rows, {
        market: effectiveMarketFilter,
        buysOnly: effectiveBuysOnly,
      }),
    [plan.rows, effectiveMarketFilter, effectiveBuysOnly],
  );

  const trapSpecs = useMemo(
    () => buildPaydayPullbackTrapSpecs(plan, holdings),
    [plan, holdings],
  );

  const trapScopeKey = useMemo(
    () =>
      trapSpecs
        .map((spec) => `${spec.id}@${spec.price}:${spec.armedSpot}`)
        .join("|"),
    [trapSpecs],
  );

  if (holdings.length === 0) {
    return null;
  }

  const topBuyRow = buyRows[0] ?? null;
  const skippedSignature = Array.from(effectiveSkippedSet).sort().join(",");
  const noteScopeKey = topBuyRow
    ? `${topBuyRow.ticker}:${plan.strategy}:${plan.depositDisplay}:${displayPrefix}:${hideMoney ? "masked" : "open"}:${skippedSignature}`
    : null;
  const isNoteSaved =
    noteScopeKey !== null && savedNoteScopeKey === noteScopeKey;
  const armedCount =
    armedTrapsState !== null &&
    trapSpecs.length > 0 &&
    armedTrapsState.scopeKey === trapScopeKey
      ? armedTrapsState.count
      : null;
  const isTrapsArmed = armedCount !== null;
  const saveForLotCount = plan.rows.filter(
    (r) => r.status === "save_for_lot",
  ).length;
  const cappedCount = plan.rows.filter((r) => r.status === "capped").length;
  const feeDragPct =
    plan.allocatedDisplay > 0
      ? round2((estimatedFeesDisplay / plan.allocatedDisplay) * 100)
      : 0;

  function handleDepositInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    if (raw === "" || /^\d*\.?\d*$/.test(raw)) {
      setDepositDraftByCurrency((prev) => ({
        ...prev,
        [displayCurrency]: raw,
      }));
    }
  }

  function handleDepositPresetClick(amount: number) {
    setDepositDraftByCurrency((prev) => ({
      ...prev,
      [displayCurrency]: String(amount),
    }));
    playDeskSound("tick");
  }

  function handleStrategySelect(nextStrategy: PaydayDcaStrategy) {
    setStrategy(nextStrategy);
    playDeskSound("tick");
  }

  function handleCadenceSelect(nextCadence: PaydayDcaCadence) {
    if (nextCadence === cadence) return;
    setCadence(nextCadence);
    playDeskSound("tick");
  }

  function handleTogglePrivacyMask() {
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleSkipHolding(ticker: string) {
    const canonical = normalizePortfolioTicker(ticker);
    if (!canonical) return;
    setSkippedTickers((prev) =>
      prev.includes(canonical)
        ? prev.filter((item) => item !== canonical)
        : [...prev, canonical],
    );
    playDeskSound("tick");
  }

  function handleResetSkippedHoldings() {
    if (skippedCount === 0) return;
    setSkippedTickers([]);
    playDeskSound("tick");
  }

  function handleSelectMarketFilter(next: PaydayRowMarketFilter) {
    if (next === effectiveMarketFilter) return;
    setMarketFilter(next);
    playDeskSound("tick");
  }

  function handleToggleBuysOnly() {
    setBuysOnly(!effectiveBuysOnly);
    playDeskSound("tick");
  }

  function handleResetListFilters() {
    setMarketFilter("all");
    setBuysOnly(false);
    playDeskSound("tick");
  }

  function handleArmPaydayTraps() {
    if (trapSpecs.length === 0) return;

    let count = 0;
    for (const spec of trapSpecs) {
      const created = upsertSingleLevelAlert({
        id: spec.id,
        ticker: spec.ticker,
        kind: spec.kind,
        label: spec.label,
        price: spec.price,
        direction: spec.direction,
        currencyPrefix: spec.currencyPrefix,
        armedSpot: spec.armedSpot,
      });
      if (created) {
        count += 1;
      }
    }

    if (count === 0 || !mountedRef.current) return;
    playDeskSound("arm");
    const capturedScopeKey = trapScopeKey;
    setArmedTrapsState({ scopeKey: capturedScopeKey, count });
    if (armTrapsTimerRef.current !== null) {
      clearTimeout(armTrapsTimerRef.current);
    }
    armTrapsTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setArmedTrapsState((prev) =>
          prev?.scopeKey === capturedScopeKey ? null : prev,
        );
      }
      armTrapsTimerRef.current = null;
    }, 2000);
  }

  function handleRecordPaydayFill() {
    if (buyRows.length === 0) return;

    const currentHoldings = getPortfolioState().holdings;
    const { updates, totalAddedCount } = computeBlendedPaydayUpdates(
      currentHoldings,
      plan,
      holdings,
    );
    if (totalAddedCount === 0) return;

    const priorByTicker = new Map(
      currentHoldings.map((h) => [
        normalizePortfolioTicker(h.ticker),
        { ...h },
      ]),
    );
    const touchedPriorHoldings: PortfolioHolding[] = [];

    for (const update of updates) {
      const prior = priorByTicker.get(normalizePortfolioTicker(update.ticker));
      if (prior) {
        touchedPriorHoldings.push({ ...prior });
      }
      upsertPortfolioHolding({
        id: update.id,
        ticker: update.ticker,
        shares: update.newShares,
        avgCost: update.newAvgCost,
        currency: update.currency,
        thesisTag: update.thesisTag,
        note: update.note,
        addedAt: update.addedAt,
      });
    }

    playDeskSound("complete");

    if (!mountedRef.current) return;
    setUndoState({
      priorHoldings: touchedPriorHoldings,
      updatedCount: totalAddedCount,
    });
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setUndoState(null);
      }
      undoTimerRef.current = null;
    }, PAYDAY_UNDO_DURATION_MS);
  }

  function handleUndoPaydayFill() {
    if (!undoState) return;
    const priorHoldings = undoState.priorHoldings;

    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);

    for (const prev of priorHoldings) {
      upsertPortfolioHolding({
        id: prev.id,
        ticker: prev.ticker,
        shares: prev.shares,
        avgCost: prev.avgCost,
        currency: prev.currency,
        thesisTag: prev.thesisTag,
        note: prev.note,
        addedAt: prev.addedAt,
      });
    }

    playDeskSound("tick");
  }

  async function handleCopyPaydayPlan() {
    const markdown = buildPaydayDcaMarkdown({
      plan,
      displayPrefix,
      brokerLabel,
      hideMoney,
      estimatedFeesDisplay,
      feeDragPct,
      cadence,
    });
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedPlan(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedPlan(false);
      }
      copyTimerRef.current = null;
    }, 2000);
  }

  function handleSavePaydayNote() {
    if (!topBuyRow || !noteScopeKey) return;
    const summary = buildPaydayDcaNoteSummary({
      plan,
      topBuyRow,
      displayPrefix,
      hideMoney,
    });
    if (!summary) return;

    const saved = saveTickerNote(topBuyRow.ticker, summary);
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

  return (
    <section
      {...magneticCardProps}
      id="portfolio-payday-dca"
      data-testid="portfolio-payday-dca-card"
      aria-label="Monthly Payday DCA Allocator"
      className="al-magnetic-card min-w-0 max-w-full scroll-mt-24 rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs space-y-4"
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
            <CalendarCheck2 className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="al-eyebrow">
              SYSTEMATIC PAYCHECK DEPLOYMENT · HKEX LOT &amp; CAP GUARD
            </div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)]">
              Monthly Payday DCA Allocator
            </h2>
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Route fresh monthly savings cleanly without breaching your ≤
              {plan.maxSingleNameCapPct}% single-name cap or breaking HKEX board
              lots.
            </p>
          </div>
        </div>

        <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="payday-apply-plan-btn"
            disabled={buyRows.length === 0}
            onClick={handleRecordPaydayFill}
            title={
              buyRows.length > 0
                ? "Blend allocated shares/lots into your live portfolio holdings"
                : "No executable buy orders in this payday plan"
            }
            aria-label="Record Payday Fill into portfolio holdings"
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              buyRows.length === 0
                ? "cursor-not-allowed border-[var(--al-outline)] bg-slate-100 text-[var(--al-on-surface-muted)] opacity-55 dark:bg-slate-800/60"
                : "cursor-pointer border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]",
            )}
          >
            <Plus className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Record Payday Fill</span>
          </button>

          {trapSpecs.length > 0 && (
            <button
              type="button"
              data-testid="payday-arm-alerts-btn"
              data-armed={isTrapsArmed ? "true" : "false"}
              onClick={handleArmPaydayTraps}
              title={
                isTrapsArmed
                  ? `Armed ${armedCount} disciplined -2% pullback limit ${armedCount === 1 ? "trap" : "traps"} in Level Alerts`
                  : `Arm ${trapSpecs.length} disciplined -2% pullback limit ${trapSpecs.length === 1 ? "trap" : "traps"} (HKEX Rule 501 tick-snapped)`
              }
              aria-label={
                isTrapsArmed
                  ? `Armed ${armedCount} ${armedCount === 1 ? "Trap" : "Traps"}`
                  : `Arm ${trapSpecs.length} Limit ${trapSpecs.length === 1 ? "Trap" : "Traps"}`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                isTrapsArmed
                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#1e293b]",
              )}
            >
              {isTrapsArmed ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Armed {armedCount} {armedCount === 1 ? "Trap" : "Traps"}
                  </span>
                </>
              ) : (
                <>
                  <Bell
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>
                    Arm {trapSpecs.length} Limit{" "}
                    {trapSpecs.length === 1 ? "Trap" : "Traps"}
                  </span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            data-testid="payday-privacy-toggle-btn"
            data-active={hideMoney ? "true" : "false"}
            aria-pressed={hideMoney}
            onClick={handleTogglePrivacyMask}
            title={
              hideMoney
                ? "Show dollar amounts across this payday plan and exported Markdown"
                : "Hide dollar amounts across this payday plan and exported Markdown"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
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
            data-testid="payday-copy-btn"
            onClick={() => void handleCopyPaydayPlan()}
            title="Copy Monthly Payday DCA Plan as Markdown"
            aria-label={
              copiedPlan
                ? "Copied Payday Plan as Markdown"
                : "Copy Payday Plan as Markdown"
            }
            className="al-chip-btn al-print-hide print:hidden shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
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
                <span>
                  <span className="sr-only">✓ </span>Copied
                </span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Payday Plan</span>
              </>
            )}
          </button>

          {topBuyRow && (
            <button
              type="button"
              data-testid="payday-save-note-btn"
              data-saved={isNoteSaved ? "true" : "false"}
              onClick={handleSavePaydayNote}
              title={
                isNoteSaved
                  ? `Saved ${topBuyRow.ticker} payday DCA plan summary to private ticker note`
                  : `Save ${topBuyRow.ticker} payday DCA plan summary to private ticker note`
              }
              aria-label={
                isNoteSaved
                  ? `Saved ${topBuyRow.ticker} payday DCA plan summary to private ticker note`
                  : `Save ${topBuyRow.ticker} payday DCA plan summary to private ticker note`
              }
              className="al-chip-btn al-print-hide print:hidden max-w-full shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={
                isNoteSaved
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {isNoteSaved ? (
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
          )}
        </div>
      </div>

      {/* 5-Second Emerald Confirmation + Undo Banner */}
      {undoState && (
        <div
          data-testid="payday-undo-banner"
          role="status"
          aria-live="polite"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--al-green-bg)",
            borderColor:
              "color-mix(in srgb, var(--al-bullish) 34%, var(--al-outline))",
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Check
              className="size-4 shrink-0"
              style={{ color: "var(--al-green-fg)" }}
              aria-hidden="true"
            />
            <span
              className="min-w-0 break-words font-semibold"
              style={{ color: "var(--al-green-fg)" }}
            >
              Recorded fill across {undoState.updatedCount}{" "}
              {undoState.updatedCount === 1 ? "holding" : "holdings"}
            </span>
          </div>
          <button
            type="button"
            data-testid="payday-undo-btn"
            onClick={handleUndoPaydayFill}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#161e2e]"
          >
            <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Controls Bar: Deposit Input + Presets + Strategy Pills */}
      <div className="al-print-hide print:hidden min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 sm:p-4 space-y-3">
        {/* Deposit Amount + Quick Presets */}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <label
              htmlFor="payday-deposit-amount-input"
              className="text-xs font-semibold text-[var(--al-on-surface)]"
            >
              Payday Deposit
            </label>
            <div className="inline-flex min-w-0 items-center rounded-lg border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-2.5 py-1 focus-within:border-[var(--al-gold)] focus-within:ring-2 focus-within:ring-[var(--al-gold)]/25">
              <span
                className="mr-1.5 font-mono text-xs font-semibold select-none"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {displayPrefix}
              </span>
              <input
                id="payday-deposit-amount-input"
                type="text"
                inputMode="decimal"
                data-testid="payday-deposit-input"
                value={depositInputValue}
                onChange={handleDepositInputChange}
                aria-label={`Monthly payday deposit in ${displayCurrency}`}
                className="w-24 min-w-0 bg-transparent font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)] focus:outline-none"
              />
            </div>
          </div>

          <div
            role="group"
            aria-label="Quick payday deposit presets"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            {presets.map((preset) => {
              const isActive = Math.abs(depositDisplay - preset.amount) < 0.01;
              return (
                <button
                  key={preset.amount}
                  type="button"
                  data-testid={`payday-preset-${preset.amount}`}
                  data-active={isActive ? "true" : "false"}
                  aria-pressed={isActive}
                  onClick={() => handleDepositPresetClick(preset.amount)}
                  className={cn(
                    "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    isActive
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Strategy Selector Pills + Conditional Skip Reset */}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-3">
          <span
            className="text-[11px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Allocation Mode
          </span>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <div
              role="group"
              aria-label="Payday allocation strategy"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {STRATEGY_OPTIONS.map((option) => {
                const isActive = strategy === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={option.testId}
                    data-active={isActive ? "true" : "false"}
                    aria-pressed={isActive}
                    onClick={() => handleStrategySelect(option.id)}
                    className={cn(
                      "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {skippedCount > 0 && (
              <button
                type="button"
                data-testid="payday-skip-reset-btn"
                onClick={handleResetSkippedHoldings}
                title="Re-include all skipped holdings in this payday plan"
                className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
              >
                <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Include All ({skippedCount} skipped)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3 KPI Summary Tiles */}
      <div
        data-testid="payday-kpi-grid"
        className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {/* KPI 1: Deployable Now */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="al-eyebrow">Deployable Now</div>
          <div
            data-testid="payday-kpi-allocated"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
            style={{
              color:
                plan.allocatedDisplay > 0
                  ? "var(--al-green-fg)"
                  : "var(--al-on-surface-muted)",
            }}
          >
            {hideMoney ? (
              <span>{MONEY_MASK}</span>
            ) : (
              <AnimatedNumber
                value={plan.allocatedDisplay}
                durationMs={160}
                format={(v) => fmtWholeMoney(v, displayPrefix)}
              />
            )}
          </div>
          <div
            className="mt-1 font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <strong className="text-[var(--al-on-surface)]">
              {plan.deploymentPct.toFixed(1)}% deployed
            </strong>{" "}
            · {buyCount} {buyCount === 1 ? "order" : "orders"}
          </div>
        </div>

        {/* KPI 2: Carry-Over Cash */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="al-eyebrow">Carry-Over Cash</div>
          <div
            data-testid="payday-kpi-unallocated"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
          >
            {hideMoney ? (
              <span>{MONEY_MASK}</span>
            ) : (
              <AnimatedNumber
                value={plan.unallocatedDisplay}
                durationMs={160}
                format={(v) => fmtWholeMoney(v, displayPrefix)}
              />
            )}
          </div>
          <div
            className="mt-1 font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {saveForLotCount > 0
              ? `Rollover toward ${saveForLotCount} ${saveForLotCount === 1 ? "lot / share" : "lots / shares"}`
              : plan.unallocatedDisplay > 0
                ? "Dry powder for next payday"
                : "100% allocated cleanly"}
          </div>
        </div>

        {/* KPI 3: Cap Guard */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="al-eyebrow">
            Cap Guard (≤{plan.maxSingleNameCapPct}%)
          </div>
          <div
            data-testid="payday-kpi-cap"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
            style={{ color: "var(--al-gold)" }}
          >
            <AnimatedNumber
              value={plan.maxSingleNameCapPct}
              durationMs={160}
              format={(v) => `≤${Math.round(v)}%`}
            />
          </div>
          <div
            className="mt-1 flex min-w-0 items-center gap-1 font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <ShieldCheck
              className="size-3 shrink-0"
              style={{ color: "var(--al-green-fg)" }}
              aria-hidden="true"
            />
            <span className="truncate">
              {cappedCount > 0
                ? `${cappedCount} ${cappedCount === 1 ? "name" : "names"} capped`
                : "All names within cap"}{" "}
              · {brokerLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Conditional Allocation List Controls Bar */}
      {showListControls && (
        <div
          data-testid="payday-list-controls"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            {hasDualMarketRows && (
              <div
                data-testid="payday-market-filter"
                role="group"
                aria-label="Filter payday allocations by market"
                className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                {(
                  [
                    {
                      id: "all" as const,
                      testId: "payday-market-all",
                      label: "All",
                      count: plan.rows.length,
                    },
                    {
                      id: "hk" as const,
                      testId: "payday-market-hk",
                      label: "HKEX",
                      count: hkRowsCount,
                    },
                    {
                      id: "us" as const,
                      testId: "payday-market-us",
                      label: "US",
                      count: usRowsCount,
                    },
                  ] as const
                ).map((option) => {
                  const isActive = effectiveMarketFilter === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      data-testid={option.testId}
                      data-active={isActive ? "true" : "false"}
                      aria-pressed={isActive}
                      onClick={() => handleSelectMarketFilter(option.id)}
                      className={cn(
                        "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                      )}
                    >
                      {option.label} ({option.count})
                    </button>
                  );
                })}
              </div>
            )}

            {hasMixedBuyStatuses && (
              <button
                type="button"
                data-testid="payday-buys-only-btn"
                data-active={effectiveBuysOnly ? "true" : "false"}
                aria-pressed={effectiveBuysOnly}
                onClick={handleToggleBuysOnly}
                className={cn(
                  "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  effectiveBuysOnly
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                )}
              >
                Buys Only ({buyCount})
              </button>
            )}
          </div>

          {hasActiveListFilter && (
            <span
              data-testid="payday-list-count"
              className="font-mono text-[11px] font-medium tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Showing {visiblePlanRows.length} of {plan.rows.length}
            </span>
          )}
        </div>
      )}

      {/* Responsive Allocation List */}
      <div className="min-w-0 max-w-full space-y-2">
        {visiblePlanRows.length === 0 ? (
          <div
            data-testid="payday-list-empty-state"
            role="status"
            className="flex min-w-0 max-w-full flex-col items-center justify-center gap-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-4 py-6 text-center dark:bg-[#1e293b]"
          >
            <p
              className="min-w-0 max-w-full break-words text-xs font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              No payday allocations match your active market and status filters.
            </p>
            <button
              type="button"
              data-testid="payday-list-reset-btn"
              onClick={handleResetListFilters}
              className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
            >
              <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          </div>
        ) : (
          visiblePlanRows.map((row) => {
          const buySizeText =
            row.isHkex && row.suggestedLots != null
              ? `+${row.suggestedLots} ${row.suggestedLots === 1 ? "lot" : "lots"} (${row.suggestedShares.toLocaleString("en-US")} sh)`
              : `+${row.suggestedShares.toLocaleString("en-US")} ${row.suggestedShares === 1 ? "share" : "shares"}`;

          return (
            <div
              key={row.ticker}
              data-testid={`payday-row-${row.ticker}`}
              data-status={row.status}
              className="flex min-w-0 max-w-full flex-col gap-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              {/* Left: Ticker + Sector Tag + Progress / Note */}
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
                    className="font-mono text-sm font-extrabold text-[var(--al-on-surface)] hover:text-[var(--al-gold)]"
                  >
                    {row.ticker}
                  </Link>
                  <span
                    className={cn(
                      "inline-flex max-w-full items-center truncate rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                      row.isTechCluster
                        ? "border-[var(--al-outline)] bg-white dark:bg-[#161e2e] text-[var(--al-on-surface-muted)]"
                        : "border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
                    )}
                  >
                    {row.sectorLabel}
                  </span>
                  {row.isHkex && row.boardLot != null && (
                    <span
                      className="font-mono text-[10px] tabular-nums"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {row.boardLot} sh/lot
                    </span>
                  )}
                </div>

                {row.status === "save_for_lot" && row.lotProgressPct != null ? (
                  <div className="space-y-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <div
                        className="h-1.5 w-28 shrink-0 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
                        role="progressbar"
                        aria-valuenow={row.lotProgressPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${row.ticker} progress toward 1 ${row.isHkex ? "lot" : "share"}`}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${row.lotProgressPct}%`,
                            backgroundColor: "var(--al-gold)",
                          }}
                        />
                      </div>
                      <span
                        className="text-xs leading-snug break-words"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {row.note}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p
                    className="text-xs leading-snug break-words"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {hideMoney
                      ? maskNoteDollarAmounts(row.note, MONEY_MASK)
                      : row.note}
                  </p>
                )}
              </div>

              {/* Right: Action Badge + Est. Cost + Post-Buy Weight */}
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 sm:justify-end sm:text-right">
                {row.status === "buy" && (
                  <span
                    className="inline-flex shrink-0 items-center rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tabular-nums"
                    style={{
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 32%, transparent)",
                    }}
                  >
                    {buySizeText}
                  </span>
                )}

                {row.status === "save_for_lot" && (
                  <span
                    className="inline-flex shrink-0 items-center rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums"
                    style={{
                      backgroundColor: "var(--al-gold-container)",
                      color: "var(--al-gold)",
                      borderColor:
                        "color-mix(in srgb, var(--al-gold) 35%, transparent)",
                    }}
                  >
                    Save for 1 {row.isHkex ? "lot" : "share"} (
                    {row.lotProgressPct ?? 0}%)
                  </span>
                )}

                {row.status === "capped" && (
                  <span
                    className="inline-flex shrink-0 items-center rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums"
                    style={{
                      backgroundColor: "var(--al-amber-bg)",
                      color: "var(--al-amber-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
                    }}
                  >
                    Capped
                  </span>
                )}

                {row.status === "skipped_bearish" && (
                  <span
                    className="inline-flex shrink-0 items-center rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--al-red-bg)",
                      color: "var(--al-red-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-red-bold) 32%, transparent)",
                    }}
                  >
                    Skipped · Bearish
                  </span>
                )}

                {row.status === "skipped" && (
                  <span className="inline-flex shrink-0 items-center rounded-lg border border-[var(--al-outline)] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]">
                    Skipped this payday
                  </span>
                )}

                {/* Est. Cost */}
                <div className="min-w-[74px] font-mono text-xs tabular-nums">
                  {row.actualSpendLocal > 0 ? (
                    <div className="font-bold text-[var(--al-on-surface)]">
                      {hideMoney
                        ? MONEY_MASK
                        : fmtWholeMoney(row.actualSpendLocal, row.currencyPrefix)}
                    </div>
                  ) : (
                    <div style={{ color: "var(--al-on-surface-muted)" }}>—</div>
                  )}
                  {row.actualSpendLocal > 0 &&
                    row.currency !== displayCurrency && (
                      <div
                        className="text-[10px]"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        ≈{" "}
                        {hideMoney
                          ? MONEY_MASK
                          : fmtWholeMoney(row.actualSpendDisplay, displayPrefix)}
                      </div>
                    )}
                </div>

                {/* Post-Buy Weight % */}
                <div className="min-w-[82px] font-mono text-[11px] tabular-nums">
                  <span style={{ color: "var(--al-on-surface-muted)" }}>
                    {row.currentWeightPct.toFixed(1)}% →{" "}
                  </span>
                  <strong className="text-[var(--al-on-surface)]">
                    {row.postBuyWeightPct.toFixed(1)}%
                  </strong>
                </div>

                {/* Per-Holding 1-Click Skip / Include Toggle */}
                <button
                  type="button"
                  data-testid={`payday-skip-toggle-${row.ticker}`}
                  aria-pressed={row.status === "skipped"}
                  aria-label={
                    row.status === "skipped"
                      ? `Include ${row.ticker} in this payday plan`
                      : `Skip ${row.ticker} for this payday`
                  }
                  title={
                    row.status === "skipped"
                      ? `Include ${row.ticker} back into this payday allocation`
                      : `Skip ${row.ticker} for this payday and redirect budget to active holdings`
                  }
                  onClick={() => handleToggleSkipHolding(row.ticker)}
                  className={cn(
                    "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center justify-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    row.status === "skipped"
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-white dark:bg-[#161e2e] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)]",
                  )}
                >
                  {row.status === "skipped" ? "Include" : "Skip"}
                </button>
              </div>
            </div>
          );
          })
        )}
      </div>

      {/* 12-Month Annualized Payday Pace Strip */}
      {plan.depositDisplay > 0 && (
        <div
          data-testid="payday-annual-pace-strip"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3.5 py-2.5 text-xs"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <TrendingUp
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow whitespace-nowrap">
                12-Mo Payday Pace
              </span>
            </div>

            <div
              role="group"
              aria-label="Payday cadence"
              data-testid="payday-cadence-bar"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {CADENCE_OPTIONS.map((opt) => {
                const isActive = cadence === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={opt.testId}
                    data-active={isActive ? "true" : "false"}
                    aria-pressed={isActive}
                    onClick={() => handleCadenceSelect(opt.id)}
                    className={cn(
                      "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 dark:bg-[#161e2e]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
            <span style={{ color: "var(--al-on-surface-muted)" }}>
              Deposit:{" "}
              <strong
                data-testid="payday-annual-deposit"
                className="text-[var(--al-on-surface)]"
              >
                {hideMoney
                  ? MONEY_MASK
                  : fmtWholeMoney(
                      annualPace.annualDepositDisplay,
                      displayPrefix,
                    )}
              </strong>
              /yr
            </span>

            <span
              aria-hidden="true"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              ·
            </span>

            <span style={{ color: "var(--al-on-surface-muted)" }}>
              Deployed:{" "}
              <strong
                data-testid="payday-annual-deployed"
                style={{
                  color:
                    annualPace.annualDeployedDisplay > 0
                      ? "var(--al-green-fg)"
                      : "var(--al-on-surface)",
                }}
              >
                {hideMoney
                  ? MONEY_MASK
                  : fmtWholeMoney(
                      annualPace.annualDeployedDisplay,
                      displayPrefix,
                    )}
              </strong>{" "}
              ({annualPace.deploymentPct.toFixed(1)}%)
            </span>

            <span
              aria-hidden="true"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              ·
            </span>

            <span style={{ color: "var(--al-on-surface-muted)" }}>
              <strong className="text-[var(--al-on-surface)]">
                {annualPace.projectedAnnualOrders} buys/yr
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* 1-Line Broker Fee Awareness Footer */}
      <div
        data-testid="payday-fee-footer"
        className="flex min-w-0 flex-wrap items-center gap-1.5 border-t border-[var(--al-outline)]/70 pt-3 text-xs leading-relaxed"
        style={{ color: "var(--al-on-surface-muted)" }}
      >
        <Receipt
          className="size-3.5 shrink-0"
          style={{ color: "var(--al-gold)" }}
          aria-hidden="true"
        />
        {plan.allocatedDisplay > 0 ? (
          <span className="min-w-0 break-words font-mono text-[11px] tabular-nums">
            Est. <strong className="text-[var(--al-on-surface)]">{brokerLabel}</strong>{" "}
            1-way buy fees:{" "}
            <strong className="text-[var(--al-on-surface)]">
              {hideMoney
                ? MONEY_MASK
                : fmtPreciseMoney(estimatedFeesDisplay, displayPrefix)}
            </strong>{" "}
            ({feeDragPct.toFixed(2)}% drag) · FX {safeFx.toFixed(2)}
          </span>
        ) : (
          <span className="min-w-0 break-words text-xs italic">
            Carry-over cash parks cleanly in dry powder until 1 full HKEX board
            lot or share is funded — zero forced odd-lot friction ({brokerLabel}
            ).
          </span>
        )}
      </div>
    </section>
  );
}
