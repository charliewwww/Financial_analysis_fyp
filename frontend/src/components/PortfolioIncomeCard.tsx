"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Eye,
  EyeOff,
  NotebookPen,
  Scale,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  DEFAULT_USD_HKD_FX,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  sanitizeTickerNoteText,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export const DEFAULT_CASH_YIELD_PCT = 3.8;
export const MIN_CASH_YIELD_PCT = 0.0;
export const MAX_CASH_YIELD_PCT = 5.5;
export const DEFAULT_STOP_DISTANCE_PCT = 8;
export const MAX_SETUP_CAP_PCT = 25;
export const INCOME_BRIEF_COPY_FEEDBACK_MS = 2000;

export interface CashYieldPreset {
  id: string;
  label: string;
  apyPct: number;
}

export const CASH_YIELD_PRESETS: readonly CashYieldPreset[] = [
  { id: "bank", label: "Bank 0.5%", apyPct: 0.5 },
  { id: "mmf", label: "Futu/IBKR MMF 3.8%", apyPct: 3.8 },
  { id: "tbill", label: "T-Bill 4.5%", apyPct: 4.5 },
] as const;

export type IncomeMilestoneTierId = "coffee" | "bills" | "rent" | "coast";

export interface IncomeMilestoneTier {
  id: IncomeMilestoneTierId;
  targetMonthlyDisplay: number;
  label: string;
  shortLabel: string;
}

export interface IncomeMilestoneProgress {
  monthlyPassiveDisplay: number;
  targetMonthlyDisplay: number;
  actualPct: number;
  barPct: number;
  isFunded: boolean;
  monthlyGapDisplay: number;
  extraCapitalNeededDisplay: number | null;
}

export const INCOME_MILESTONE_TIERS: Readonly<
  Record<PortfolioCurrency, readonly IncomeMilestoneTier[]>
> = {
  HKD: [
    {
      id: "coffee",
      targetMonthlyDisplay: 1_000,
      label: "HK$1,000/mo · Coffee & Commute",
      shortLabel: "Coffee & Commute",
    },
    {
      id: "bills",
      targetMonthlyDisplay: 3_000,
      label: "HK$3,000/mo · Bills & Gym",
      shortLabel: "Bills & Gym",
    },
    {
      id: "rent",
      targetMonthlyDisplay: 10_000,
      label: "HK$10,000/mo · Rent Cushion",
      shortLabel: "Rent Cushion",
    },
    {
      id: "coast",
      targetMonthlyDisplay: 25_000,
      label: "HK$25,000/mo · Coast Tier",
      shortLabel: "Coast Tier",
    },
  ],
  USD: [
    {
      id: "coffee",
      targetMonthlyDisplay: 150,
      label: "US$150/mo · Coffee & Commute",
      shortLabel: "Coffee & Commute",
    },
    {
      id: "bills",
      targetMonthlyDisplay: 500,
      label: "US$500/mo · Bills & Gym",
      shortLabel: "Bills & Gym",
    },
    {
      id: "rent",
      targetMonthlyDisplay: 1_500,
      label: "US$1,500/mo · Rent Cushion",
      shortLabel: "Rent Cushion",
    },
    {
      id: "coast",
      targetMonthlyDisplay: 3_500,
      label: "US$3,500/mo · Coast Tier",
      shortLabel: "Coast Tier",
    },
  ],
} as const;

const MONEY_MASK = "••••";
const BRIEF_HIDDEN_MONEY = "[Hidden]";

export interface IdleCashRunwayInput {
  idleCashUsd: number;
  idleCashHkd: number;
  displayCurrency: PortfolioCurrency;
  fxRate: number;
  annualYieldPct: number;
  totalPortfolioEquityDisplay: number;
  defaultRiskPct: number;
  avgStopDistancePct?: number;
}

export interface IdleCashRunwayResult {
  displayCurrency: PortfolioCurrency;
  displayPrefix: "HK$" | "US$";
  idleCashUsd: number;
  idleCashHkd: number;
  idleCashDisplay: number;
  annualYieldPct: number;
  annualYieldDisplay: number;
  monthlyYieldDisplay: number;
  dailyYieldDisplay: number;
  totalPortfolioEquityDisplay: number;
  cashPctOfPortfolio: number;
  defaultRiskPct: number;
  avgStopDistancePct: number;
  typicalTicketDisplay: number;
  typicalTicketCapped: boolean;
  runwaySetups: number;
}

export interface PortfolioIncomeHoldingInput {
  ticker: string;
  valueDisplay: number;
  currency: PortfolioCurrency;
}

export type DividendTaxJurisdiction = "us_30" | "hk_local_0" | "hk_hshare_10";

export interface HoldingDividendProfile {
  estYieldPct: number;
  jurisdiction: DividendTaxJurisdiction;
  withholdingRatePct: number;
}

export interface PortfolioDividendSummary {
  grossAnnualDividendsDisplay: number;
  estTaxWithheldDisplay: number;
  netAnnualDividendsDisplay: number;
  effectiveTaxRatePct: number;
  combinedNetAnnualIncomeDisplay: number;
  combinedNetMonthlyIncomeDisplay: number;
  usDividendsGrossDisplay: number;
  hkDividendsGrossDisplay: number;
}

export type DividendLedgerSortMode = "net_cash" | "net_yield";

export type DividendLedgerMarketFilter = "all" | "hk" | "us";

export type DripHorizonYears = 1 | 3 | 5;

export const DRIP_HORIZON_OPTIONS = [
  { years: 1, label: "1Y" },
  { years: 3, label: "3Y" },
  { years: 5, label: "5Y" },
] as const;

export interface PassiveCompoundingProjectionInput {
  startingCapitalDisplay: number;
  annualYieldPct: number;
  years: DripHorizonYears;
}

export interface PassiveCompoundingProjection {
  years: DripHorizonYears;
  annualYieldPct: number;
  simpleTotalIncomeDisplay: number;
  dripTotalIncomeDisplay: number;
  dripBonusDisplay: number;
  projectedEndCapitalDisplay: number;
  projectedMonthlyIncomeDisplay: number;
}

export interface PerHoldingDividendBreakdownItem {
  ticker: string;
  valueDisplay: number;
  estYieldPct: number;
  jurisdiction: DividendTaxJurisdiction;
  jurisdictionLabel: string;
  withholdingRatePct: number;
  grossAnnualDisplay: number;
  taxWithheldDisplay: number;
  netAnnualDisplay: number;
}

export type HoldingDividendBreakdownRow = PerHoldingDividendBreakdownItem;

export interface FilterAndSortDividendLedgerOptions {
  taxFreeOnly: boolean;
  sortBy: DividendLedgerSortMode;
  market?: DividendLedgerMarketFilter;
}

export interface PassiveIncomeBriefMarkdownInput {
  runway: IdleCashRunwayResult;
  dividendSummary: PortfolioDividendSummary;
  perHoldingBreakdown: readonly PerHoldingDividendBreakdownItem[];
  applyTaxReality: boolean;
  displayCurrency: PortfolioCurrency;
  hideMoney?: boolean;
}

export interface BuildPortfolioIncomeNoteSummaryInput {
  topDividendItem: PerHoldingDividendBreakdownItem;
  runway: IdleCashRunwayResult;
  dividendSummary: PortfolioDividendSummary;
  applyHkResidentTax: boolean;
  hideMoney?: boolean;
}

export interface PortfolioIncomeCardProps {
  idleCashUsd: number;
  idleCashHkd: number;
  displayCurrency: PortfolioCurrency;
  fxRate: number;
  totalPortfolioEquityDisplay: number;
  /** Optional override for saved personal risk % (defaults to `usePersonalRiskProfile().defaultRiskPct`). */
  defaultRiskPct?: number;
  /** Optional illustrative stop distance % used to size each fresh setup (defaults to 8%). */
  avgStopDistancePct?: number;
  /** Optional holdings valued in `displayCurrency` for HK/US dividend & tax reality estimates. */
  holdings?: readonly PortfolioIncomeHoldingInput[];
}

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

function clampSliderYield(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CASH_YIELD_PCT;
  return round1(
    Math.min(MAX_CASH_YIELD_PCT, Math.max(MIN_CASH_YIELD_PCT, value)),
  );
}

const WITHHOLDING_RATE_BY_JURISDICTION: Readonly<
  Record<DividendTaxJurisdiction, number>
> = {
  us_30: 30,
  hk_local_0: 0,
  hk_hshare_10: 10,
};

const JURISDICTION_LABEL_BY_KEY: Readonly<
  Record<DividendTaxJurisdiction, string>
> = {
  hk_local_0: "HK Local (0%)",
  hk_hshare_10: "H-Share (10%)",
  us_30: "US W-8BEN (30%)",
};

const JURISDICTION_PILL_LABEL_BY_KEY: Readonly<
  Record<DividendTaxJurisdiction, string>
> = {
  hk_local_0: "0% HK Local",
  hk_hshare_10: "10% H-Share",
  us_30: "30% US W-8BEN",
};

interface DividendBaselineSpec {
  estYieldPct: number;
  jurisdiction: DividendTaxJurisdiction;
}

const DIVIDEND_BASELINE_BY_TICKER: Readonly<
  Record<string, DividendBaselineSpec>
> = {
  // HKEX Local & Cayman-exempt blue chips (0% HK dividend tax)
  "0005.HK": { estYieldPct: 5.8, jurisdiction: "hk_local_0" },
  "1299.HK": { estYieldPct: 2.7, jurisdiction: "hk_local_0" },
  "0388.HK": { estYieldPct: 2.9, jurisdiction: "hk_local_0" },
  "0700.HK": { estYieldPct: 1.0, jurisdiction: "hk_local_0" },
  "9988.HK": { estYieldPct: 1.2, jurisdiction: "hk_local_0" },
  "0001.HK": { estYieldPct: 5.2, jurisdiction: "hk_local_0" },
  "0002.HK": { estYieldPct: 4.8, jurisdiction: "hk_local_0" },
  "0003.HK": { estYieldPct: 5.5, jurisdiction: "hk_local_0" },
  "0011.HK": { estYieldPct: 6.2, jurisdiction: "hk_local_0" },
  "0016.HK": { estYieldPct: 4.8, jurisdiction: "hk_local_0" },
  "0066.HK": { estYieldPct: 4.9, jurisdiction: "hk_local_0" },
  "0823.HK": { estYieldPct: 7.0, jurisdiction: "hk_local_0" },
  "1113.HK": { estYieldPct: 5.4, jurisdiction: "hk_local_0" },
  "2388.HK": { estYieldPct: 6.6, jurisdiction: "hk_local_0" },
  "3690.HK": { estYieldPct: 0, jurisdiction: "hk_local_0" },
  "1810.HK": { estYieldPct: 0, jurisdiction: "hk_local_0" },
  "9618.HK": { estYieldPct: 2.4, jurisdiction: "hk_local_0" },
  "9999.HK": { estYieldPct: 2.5, jurisdiction: "hk_local_0" },

  // HKEX H-Share / Mainland PRC-domiciled issuers (Est. 10% PRC Enterprise Income Tax WHT)
  "0941.HK": { estYieldPct: 6.4, jurisdiction: "hk_hshare_10" },
  "1398.HK": { estYieldPct: 6.8, jurisdiction: "hk_hshare_10" },
  "2318.HK": { estYieldPct: 5.5, jurisdiction: "hk_hshare_10" },
  "0939.HK": { estYieldPct: 6.9, jurisdiction: "hk_hshare_10" },
  "0883.HK": { estYieldPct: 6.5, jurisdiction: "hk_hshare_10" },
  "3988.HK": { estYieldPct: 6.6, jurisdiction: "hk_hshare_10" },
  "0857.HK": { estYieldPct: 6.8, jurisdiction: "hk_hshare_10" },
  "0386.HK": { estYieldPct: 7.0, jurisdiction: "hk_hshare_10" },
  "1211.HK": { estYieldPct: 1.3, jurisdiction: "hk_hshare_10" },
  "3968.HK": { estYieldPct: 5.4, jurisdiction: "hk_hshare_10" },
  "2628.HK": { estYieldPct: 3.8, jurisdiction: "hk_hshare_10" },

  // US equities (30% US Non-Resident Dividend Withholding Tax under W-8BEN)
  NVDA: { estYieldPct: 0.03, jurisdiction: "us_30" },
  MSFT: { estYieldPct: 0.75, jurisdiction: "us_30" },
  AAPL: { estYieldPct: 0.45, jurisdiction: "us_30" },
  LLY: { estYieldPct: 0.65, jurisdiction: "us_30" },
  JPM: { estYieldPct: 2.2, jurisdiction: "us_30" },
  XOM: { estYieldPct: 3.3, jurisdiction: "us_30" },
  AVGO: { estYieldPct: 1.3, jurisdiction: "us_30" },
  GOOGL: { estYieldPct: 0.45, jurisdiction: "us_30" },
  GOOG: { estYieldPct: 0.45, jurisdiction: "us_30" },
  V: { estYieldPct: 0.75, jurisdiction: "us_30" },
  MA: { estYieldPct: 0.55, jurisdiction: "us_30" },
  UNH: { estYieldPct: 1.5, jurisdiction: "us_30" },
  JNJ: { estYieldPct: 3.1, jurisdiction: "us_30" },
  PG: { estYieldPct: 2.4, jurisdiction: "us_30" },
  KO: { estYieldPct: 3.0, jurisdiction: "us_30" },
  CVX: { estYieldPct: 4.2, jurisdiction: "us_30" },
  COST: { estYieldPct: 0.5, jurisdiction: "us_30" },
  SPY: { estYieldPct: 1.25, jurisdiction: "us_30" },
  QQQ: { estYieldPct: 0.6, jurisdiction: "us_30" },
  SCHD: { estYieldPct: 3.5, jurisdiction: "us_30" },
  VOO: { estYieldPct: 1.3, jurisdiction: "us_30" },

  // Non-dividend US growth issuers
  TSLA: { estYieldPct: 0, jurisdiction: "us_30" },
  AMZN: { estYieldPct: 0, jurisdiction: "us_30" },
  META: { estYieldPct: 0, jurisdiction: "us_30" },
  AMD: { estYieldPct: 0, jurisdiction: "us_30" },
  NFLX: { estYieldPct: 0, jurisdiction: "us_30" },
  PLTR: { estYieldPct: 0, jurisdiction: "us_30" },
  "BRK.B": { estYieldPct: 0, jurisdiction: "us_30" },
  "BRK-B": { estYieldPct: 0, jurisdiction: "us_30" },
};

function normalizeDividendTicker(raw: string): string {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return "";
  if (cleaned.endsWith(".HK")) {
    const prefix = cleaned.slice(0, -3);
    if (/^\d{1,4}$/.test(prefix)) {
      return `${prefix.padStart(4, "0")}.HK`;
    }
  }
  return cleaned;
}

/**
 * Returns conservative illustrative trailing dividend yield and HK-resident
 * dividend tax withholding jurisdiction for a US or HKEX equity ticker.
 */
export function getHoldingDividendProfile(
  ticker: string,
  currency: PortfolioCurrency,
): HoldingDividendProfile {
  const normalized = normalizeDividendTicker(ticker);
  const matched = normalized ? DIVIDEND_BASELINE_BY_TICKER[normalized] : undefined;
  if (matched) {
    return {
      estYieldPct: matched.estYieldPct,
      jurisdiction: matched.jurisdiction,
      withholdingRatePct:
        WITHHOLDING_RATE_BY_JURISDICTION[matched.jurisdiction],
    };
  }

  const isHkex = normalized.endsWith(".HK") || currency === "HKD";
  const jurisdiction: DividendTaxJurisdiction = isHkex
    ? "hk_local_0"
    : "us_30";
  return {
    estYieldPct: isHkex ? 1.2 : 0.5,
    jurisdiction,
    withholdingRatePct: WITHHOLDING_RATE_BY_JURISDICTION[jurisdiction],
  };
}

/**
 * Pure HK/US passive income & dividend tax reality calculator.
 *
 * - Estimates annual gross equity dividends from each holding's display value
 *   and conservative baseline trailing yield.
 * - When `applyHkResidentTax` is `true`, deducts 30% US W-8BEN withholding on
 *   US equities, 10% PRC Enterprise Income Tax on Mainland H-shares, and 0% on
 *   HK-domiciled / Cayman-exempt blue chips.
 * - Combines net annual dividends with idle-cash annual interest into annual
 *   and monthly passive cashflow figures.
 */
export function computePortfolioDividendReality(
  holdings: readonly PortfolioIncomeHoldingInput[],
  idleCashAnnualInterestDisplay: number,
  applyHkResidentTax: boolean,
): PortfolioDividendSummary {
  const safeIdleInterest =
    typeof idleCashAnnualInterestDisplay === "number" &&
    Number.isFinite(idleCashAnnualInterestDisplay) &&
    idleCashAnnualInterestDisplay > 0
      ? idleCashAnnualInterestDisplay
      : 0;

  let rawGrossAnnual = 0;
  let rawTaxWithheld = 0;
  let rawUsGross = 0;
  let rawHkGross = 0;

  for (const holding of holdings) {
    if (
      !holding ||
      typeof holding.ticker !== "string" ||
      typeof holding.valueDisplay !== "number" ||
      !Number.isFinite(holding.valueDisplay) ||
      holding.valueDisplay <= 0
    ) {
      continue;
    }

    const profile = getHoldingDividendProfile(holding.ticker, holding.currency);
    if (profile.estYieldPct <= 0) continue;

    const grossDiv = holding.valueDisplay * (profile.estYieldPct / 100);
    rawGrossAnnual += grossDiv;

    if (profile.jurisdiction === "us_30") {
      rawUsGross += grossDiv;
    } else {
      rawHkGross += grossDiv;
    }

    if (applyHkResidentTax && profile.withholdingRatePct > 0) {
      rawTaxWithheld += grossDiv * (profile.withholdingRatePct / 100);
    }
  }

  const grossAnnualDividendsDisplay = round2(rawGrossAnnual);
  const estTaxWithheldDisplay = applyHkResidentTax
    ? round2(rawTaxWithheld)
    : 0;
  const netAnnualDividendsDisplay = round2(
    Math.max(0, grossAnnualDividendsDisplay - estTaxWithheldDisplay),
  );
  const effectiveTaxRatePct =
    applyHkResidentTax && rawGrossAnnual > FLOAT_EPSILON
      ? round1((rawTaxWithheld / rawGrossAnnual) * 100)
      : 0;

  const exactCombinedAnnual = safeIdleInterest + netAnnualDividendsDisplay;
  const combinedNetAnnualIncomeDisplay = round2(exactCombinedAnnual);
  const combinedNetMonthlyIncomeDisplay = round2(exactCombinedAnnual / 12);

  return {
    grossAnnualDividendsDisplay,
    estTaxWithheldDisplay,
    netAnnualDividendsDisplay,
    effectiveTaxRatePct,
    combinedNetAnnualIncomeDisplay,
    combinedNetMonthlyIncomeDisplay,
    usDividendsGrossDisplay: round2(rawUsGross),
    hkDividendsGrossDisplay: round2(rawHkGross),
  };
}

/**
 * Pure per-holding dividend & tax jurisdiction ledger breakdown.
 *
 * Returns each valid holding's estimated trailing yield, tax jurisdiction,
 * withholding tax deduction (when `applyTaxReality` is true), and net annual
 * dividend sorted descending by `netAnnualDisplay`, then ascending by `ticker`.
 */
export function computePerHoldingDividendBreakdown(
  holdings: readonly PortfolioIncomeHoldingInput[],
  applyTaxReality: boolean,
): PerHoldingDividendBreakdownItem[] {
  const items: PerHoldingDividendBreakdownItem[] = [];

  for (const holding of holdings) {
    if (
      !holding ||
      typeof holding.ticker !== "string" ||
      typeof holding.valueDisplay !== "number" ||
      !Number.isFinite(holding.valueDisplay) ||
      holding.valueDisplay <= 0
    ) {
      continue;
    }

    const ticker = normalizeDividendTicker(holding.ticker);
    if (!ticker) continue;

    const profile = getHoldingDividendProfile(ticker, holding.currency);
    const valueDisplay = round2(holding.valueDisplay);
    const rawGross =
      profile.estYieldPct > 0
        ? holding.valueDisplay * (profile.estYieldPct / 100)
        : 0;
    const grossAnnualDisplay = round2(rawGross);
    const appliedWithholdingRatePct = applyTaxReality
      ? profile.withholdingRatePct
      : 0;
    const taxWithheldDisplay =
      applyTaxReality && profile.withholdingRatePct > 0 && rawGross > 0
        ? round2(rawGross * (profile.withholdingRatePct / 100))
        : 0;
    const netAnnualDisplay = round2(
      Math.max(0, grossAnnualDisplay - taxWithheldDisplay),
    );

    items.push({
      ticker,
      valueDisplay,
      estYieldPct: profile.estYieldPct,
      jurisdiction: profile.jurisdiction,
      jurisdictionLabel: JURISDICTION_LABEL_BY_KEY[profile.jurisdiction],
      withholdingRatePct: appliedWithholdingRatePct,
      grossAnnualDisplay,
      taxWithheldDisplay,
      netAnnualDisplay,
    });
  }

  items.sort((a, b) => {
    if (Math.abs(b.netAnnualDisplay - a.netAnnualDisplay) > FLOAT_EPSILON) {
      return b.netAnnualDisplay - a.netAnnualDisplay;
    }
    return a.ticker.localeCompare(b.ticker);
  });

  return items;
}

function getEffectiveNetYieldPct(row: HoldingDividendBreakdownRow): number {
  const safeYield =
    typeof row.estYieldPct === "number" &&
    Number.isFinite(row.estYieldPct) &&
    row.estYieldPct > 0
      ? row.estYieldPct
      : 0;
  const safeWht =
    typeof row.withholdingRatePct === "number" &&
    Number.isFinite(row.withholdingRatePct)
      ? Math.min(100, Math.max(0, row.withholdingRatePct))
      : 0;
  return safeYield * (1 - safeWht / 100);
}

function isHkLedgerRow(row: HoldingDividendBreakdownRow): boolean {
  const isHkTicker =
    typeof row.ticker === "string" &&
    row.ticker.trim().toUpperCase().endsWith(".HK");
  return (
    row.jurisdiction === "hk_local_0" ||
    row.jurisdiction === "hk_hshare_10" ||
    isHkTicker
  );
}

function isUsLedgerRow(row: HoldingDividendBreakdownRow): boolean {
  const isHkTicker =
    typeof row.ticker === "string" &&
    row.ticker.trim().toUpperCase().endsWith(".HK");
  return row.jurisdiction === "us_30" && !isHkTicker;
}

/**
 * Pure dividend ledger filter & sort helper.
 *
 * - Always returns a new array (never mutates the input array).
 * - When `opts.taxFreeOnly` is `true`, keeps strictly rows with
 *   `row.jurisdiction === "hk_local_0"` (0% Hong Kong local dividend tax).
 * - When `opts.market === "hk"`, keeps HKEX rows (`hk_local_0`, `hk_hshare_10`,
 *   or `.HK` suffix); when `opts.market === "us"`, keeps US rows (`us_30`
 *   without `.HK` suffix). Omitting `market` or passing `"all"` keeps both.
 * - When `opts.sortBy === "net_cash"` (default): sorts by descending
 *   `netAnnualDisplay`, tie-break by descending effective after-tax yield,
 *   then ascending `ticker` A–Z.
 * - When `opts.sortBy === "net_yield"`: sorts by descending effective
 *   after-tax yield (`estYieldPct * (1 - withholdingRatePct / 100)`),
 *   tie-break by descending `netAnnualDisplay`, then ascending `ticker` A–Z.
 */
export function filterAndSortDividendLedgerRows(
  rows: readonly HoldingDividendBreakdownRow[],
  opts: FilterAndSortDividendLedgerOptions,
): HoldingDividendBreakdownRow[] {
  const market: DividendLedgerMarketFilter = opts.market ?? "all";
  const filtered = rows.filter((row) => {
    if (opts.taxFreeOnly && row.jurisdiction !== "hk_local_0") {
      return false;
    }
    if (market === "hk" && !isHkLedgerRow(row)) {
      return false;
    }
    if (market === "us" && !isUsLedgerRow(row)) {
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const aNetCash = Number.isFinite(a.netAnnualDisplay)
      ? a.netAnnualDisplay
      : 0;
    const bNetCash = Number.isFinite(b.netAnnualDisplay)
      ? b.netAnnualDisplay
      : 0;
    const aNetYield = getEffectiveNetYieldPct(a);
    const bNetYield = getEffectiveNetYieldPct(b);

    if (opts.sortBy === "net_yield") {
      if (Math.abs(bNetYield - aNetYield) > FLOAT_EPSILON) {
        return bNetYield - aNetYield;
      }
      if (Math.abs(bNetCash - aNetCash) > FLOAT_EPSILON) {
        return bNetCash - aNetCash;
      }
    } else {
      if (Math.abs(bNetCash - aNetCash) > FLOAT_EPSILON) {
        return bNetCash - aNetCash;
      }
      if (Math.abs(bNetYield - aNetYield) > FLOAT_EPSILON) {
        return bNetYield - aNetYield;
      }
    }

    return a.ticker.localeCompare(b.ticker);
  });

  return filtered;
}

/**
 * Pure monthly-compounding DRIP & MMF reinvestment horizon projector.
 *
 * - Clamps `startingCapitalDisplay >= 0` and `annualYieldPct` into `[0, 100]`
 *   with safe finite guards.
 * - Uses monthly compounding `(1 + rate / 12) ** (years * 12)` so monthly
 *   MMF interest and reinvested dividend cashflows compound cleanly.
 */
export function computePassiveCompoundingProjection({
  startingCapitalDisplay,
  annualYieldPct,
  years,
}: PassiveCompoundingProjectionInput): PassiveCompoundingProjection {
  const safeCapital =
    typeof startingCapitalDisplay === "number" &&
    Number.isFinite(startingCapitalDisplay) &&
    startingCapitalDisplay > 0
      ? startingCapitalDisplay
      : 0;
  const safeYieldPct =
    typeof annualYieldPct === "number" && Number.isFinite(annualYieldPct)
      ? Math.min(100, Math.max(0, annualYieldPct))
      : 0;
  const rate = safeYieldPct / 100;

  const simpleTotalIncomeDisplay = round2(safeCapital * rate * years);
  const dripTotalIncomeDisplay = round2(
    safeCapital * (Math.pow(1 + rate / 12, years * 12) - 1),
  );
  const dripBonusDisplay = round2(
    Math.max(0, dripTotalIncomeDisplay - simpleTotalIncomeDisplay),
  );
  const projectedEndCapitalDisplay = round2(
    safeCapital + dripTotalIncomeDisplay,
  );
  const projectedMonthlyIncomeDisplay = round2(
    ((safeCapital + dripTotalIncomeDisplay) * rate) / 12,
  );

  return {
    years,
    annualYieldPct: round2(safeYieldPct),
    simpleTotalIncomeDisplay,
    dripTotalIncomeDisplay,
    dripBonusDisplay,
    projectedEndCapitalDisplay,
    projectedMonthlyIncomeDisplay,
  };
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function fmtYieldPct(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0.0%";
  const rounded = round2(value);
  const hasTwoDecimals =
    Math.abs(rounded * 10 - Math.round(rounded * 10)) > 1e-6;
  return `${rounded.toFixed(hasTwoDecimals ? 2 : 1)}%`;
}

/**
 * Pure monthly passive-income milestone progress & capital-gap calculator.
 *
 * - Computes percentage progress (`actualPct`, 1 decimal >= 0) and clamped bar
 *   width (`barPct`, `0..100`) toward `targetMonthlyDisplay`.
 * - Flags `isFunded` when `monthlyPassiveDisplay >= targetMonthlyDisplay` and
 *   `targetMonthlyDisplay > 0`.
 * - Estimates `extraCapitalNeededDisplay` at `effectiveAnnualYieldPct` (`0` when
 *   funded, `null` when yield <= 0).
 */
export function computeIncomeMilestoneProgress(
  monthlyPassiveDisplay: number,
  targetMonthlyDisplay: number,
  effectiveAnnualYieldPct: number,
): IncomeMilestoneProgress {
  const safeMonthly =
    typeof monthlyPassiveDisplay === "number" &&
    Number.isFinite(monthlyPassiveDisplay) &&
    monthlyPassiveDisplay > 0
      ? round2(monthlyPassiveDisplay)
      : 0;
  const safeTarget =
    typeof targetMonthlyDisplay === "number" &&
    Number.isFinite(targetMonthlyDisplay) &&
    targetMonthlyDisplay > 0
      ? round2(targetMonthlyDisplay)
      : 0;
  const safeYieldPct =
    typeof effectiveAnnualYieldPct === "number" &&
    Number.isFinite(effectiveAnnualYieldPct) &&
    effectiveAnnualYieldPct > 0
      ? effectiveAnnualYieldPct
      : 0;

  const isFunded = safeTarget > 0 && safeMonthly >= safeTarget;
  const rawPct = safeTarget > 0 ? (safeMonthly / safeTarget) * 100 : 0;
  const actualPct = Math.max(0, round1(rawPct));
  const barPct = Math.min(100, Math.max(0, actualPct));
  const monthlyGapDisplay = round2(Math.max(0, safeTarget - safeMonthly));

  let extraCapitalNeededDisplay: number | null;
  if (isFunded) {
    extraCapitalNeededDisplay = 0;
  } else if (safeYieldPct > 0) {
    extraCapitalNeededDisplay = round2(
      (monthlyGapDisplay * 12) / (safeYieldPct / 100),
    );
  } else {
    extraCapitalNeededDisplay = null;
  }

  return {
    monthlyPassiveDisplay: safeMonthly,
    targetMonthlyDisplay: safeTarget,
    actualPct,
    barPct,
    isFunded,
    monthlyGapDisplay,
    extraCapitalNeededDisplay,
  };
}

/**
 * Pure Markdown passive-income & dry-powder cashflow brief builder for
 * 1-click clipboard export into personal finance trackers or desk notes.
 */
export function buildPassiveIncomeBriefMarkdown({
  runway,
  dividendSummary,
  perHoldingBreakdown,
  applyTaxReality,
  displayCurrency,
  hideMoney = false,
}: PassiveIncomeBriefMarkdownInput): string {
  const prefix: "HK$" | "US$" = displayCurrency === "HKD" ? "HK$" : "US$";
  const taxModeLabel = applyTaxReality
    ? "HK Resident Tax Reality (0% HK Local / 10% H-Share / 30% US W-8BEN)"
    : "Gross Pre-Tax (Withholding Tax Off)";

  const reserveLine = hideMoney
    ? `${BRIEF_HIDDEN_MONEY} (${runway.cashPctOfPortfolio.toFixed(1)}% of book · US$ ${BRIEF_HIDDEN_MONEY} + HK$ ${BRIEF_HIDDEN_MONEY})`
    : `${fmtWholeCurrency(runway.idleCashDisplay, prefix)} (${runway.cashPctOfPortfolio.toFixed(1)}% of book · US$${Math.round(runway.idleCashUsd).toLocaleString("en-US")} + HK$${Math.round(runway.idleCashHkd).toLocaleString("en-US")})`;

  const annualCashYieldText = hideMoney
    ? `${BRIEF_HIDDEN_MONEY} / yr`
    : fmtAnnualYield(runway.annualYieldDisplay, prefix);

  const monthlyCashYieldText = hideMoney
    ? `${BRIEF_HIDDEN_MONEY} / mo (${BRIEF_HIDDEN_MONEY} / day)`
    : `${fmtMonthlyYield(runway.monthlyYieldDisplay, prefix)} (${fmtDailyYield(runway.dailyYieldDisplay, prefix)})`;

  const ticketText = hideMoney
    ? `${BRIEF_HIDDEN_MONEY}/setup`
    : `~${fmtWholeCurrency(runway.typicalTicketDisplay, prefix)}/setup`;

  const grossAnnualDivText = hideMoney
    ? `${BRIEF_HIDDEN_MONEY} / yr`
    : fmtIncomeAnnual(dividendSummary.grossAnnualDividendsDisplay, prefix);

  const withholdingText = hideMoney
    ? applyTaxReality
      ? dividendSummary.estTaxWithheldDisplay > 0
        ? `${BRIEF_HIDDEN_MONEY} / yr (${dividendSummary.effectiveTaxRatePct.toFixed(1)}% effective WHT)`
        : dividendSummary.grossAnnualDividendsDisplay > 0
          ? `${BRIEF_HIDDEN_MONEY} / yr (0% HK Local)`
          : `${BRIEF_HIDDEN_MONEY} / yr`
      : `${BRIEF_HIDDEN_MONEY} / yr (Tax off — gross pre-tax)`
    : applyTaxReality
      ? dividendSummary.estTaxWithheldDisplay > 0
        ? `-${fmtCompactCurrency(dividendSummary.estTaxWithheldDisplay, prefix)} / yr (${dividendSummary.effectiveTaxRatePct.toFixed(1)}% effective WHT)`
        : dividendSummary.grossAnnualDividendsDisplay > 0
          ? `${prefix}0 / yr (0% HK Local)`
          : `${prefix}0 / yr`
      : `${prefix}0 / yr (Tax off — gross pre-tax)`;

  const netAnnualDivText = hideMoney
    ? `${BRIEF_HIDDEN_MONEY} / yr`
    : fmtIncomeAnnual(dividendSummary.netAnnualDividendsDisplay, prefix);

  const combinedAnnualText = hideMoney
    ? `${BRIEF_HIDDEN_MONEY} / yr`
    : fmtIncomeAnnual(dividendSummary.combinedNetAnnualIncomeDisplay, prefix);

  const combinedMonthlyText = hideMoney
    ? `${BRIEF_HIDDEN_MONEY} / mo`
    : fmtIncomeMonthly(dividendSummary.combinedNetMonthlyIncomeDisplay, prefix);

  const lines: string[] = [
    "# MarketPulse Passive Income & Dry-Powder Cashflow Brief",
    "",
    `- **Display Currency:** ${displayCurrency} (${prefix})`,
    `- **Tax Jurisdiction Mode:** ${taxModeLabel}`,
    ...(hideMoney ? [`- **Privacy Mask:** Enabled (${BRIEF_HIDDEN_MONEY})`] : []),
    "",
    "## Idle Cash MMF Yield & Dry-Powder Runway",
    `- **Idle Cash Reserve:** ${reserveLine}`,
    `- **Idle Cash APY:** ${runway.annualYieldPct.toFixed(1)}% APY`,
    `- **Annual Cash Yield:** ${annualCashYieldText}`,
    `- **Monthly Cash Yield:** ${monthlyCashYieldText}`,
    `- **Dry-Powder Runway:** ${fmtRunwaySetups(runway.runwaySetups)} at ${fmtRiskPct(runway.defaultRiskPct)} risk (${runway.avgStopDistancePct}% stop · ${ticketText}${runway.typicalTicketCapped ? ", 25% cap" : ""})`,
    "",
    "## Portfolio Dividend & Combined Passive Cashflow",
    `- **Gross Annual Dividends:** ${grossAnnualDivText}`,
    `- **Withholding Tax Reality:** ${withholdingText}`,
    `- **Net Annual Dividends:** ${netAnnualDivText}`,
    `- **Combined Net Annual Passive Cashflow:** ${combinedAnnualText}`,
    `- **Combined Net Monthly Passive Cashflow:** ${combinedMonthlyText}`,
    "",
    "## Per-Holding Dividend & Tax Jurisdiction Breakdown",
  ];

  if (perHoldingBreakdown.length > 0) {
    lines.push(
      "| Ticker | Est. Yield | Tax Jurisdiction | Net Annual Dividend |",
      "| --- | ---: | --- | ---: |",
    );
    for (const item of perHoldingBreakdown) {
      const jurisdictionCell = applyTaxReality
        ? item.jurisdictionLabel
        : `${item.jurisdictionLabel} (Tax off)`;
      const netCell = hideMoney
        ? `${BRIEF_HIDDEN_MONEY} / yr`
        : fmtIncomeAnnual(item.netAnnualDisplay, prefix);
      lines.push(
        `| ${escapeMarkdownCell(item.ticker)} | ${fmtYieldPct(item.estYieldPct)} | ${escapeMarkdownCell(jurisdictionCell)} | ${netCell} |`,
      );
    }
  } else {
    lines.push("_No equity holdings included — idle cash yield only._");
  }

  lines.push(
    "",
    "> Illustrative trailing yield & withholding tax estimates. Not financial advice — generated by MarketPulse.",
  );

  return lines.join("\n");
}

/**
 * Generates a concise, privacy-safe single-line passive income summary for
 * `topDividendItem.ticker` strictly capped at `TICKER_NOTE_MAX_LENGTH` (200 chars)
 * with clean `…` truncation via `sanitizeTickerNoteText`.
 * When `hideMoney` is true, strips all raw `$` / `HK$` / `US$` dollar amounts.
 */
export function buildPortfolioIncomeNoteSummary({
  topDividendItem,
  runway,
  dividendSummary,
  applyHkResidentTax,
  hideMoney = false,
}: BuildPortfolioIncomeNoteSummaryInput): string {
  const ticker =
    typeof topDividendItem.ticker === "string"
      ? topDividendItem.ticker
          .replace(/[\r\n]+/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .toUpperCase()
      : "";
  if (!ticker) return "";

  const prefix: "HK$" | "US$" =
    runway.displayPrefix === "HK$" || runway.displayPrefix === "US$"
      ? runway.displayPrefix
      : runway.displayCurrency === "HKD"
        ? "HK$"
        : "US$";

  const estYieldText = fmtYieldPct(topDividendItem.estYieldPct);
  const taxJurisdictionText = applyHkResidentTax
    ? (JURISDICTION_PILL_LABEL_BY_KEY[topDividendItem.jurisdiction] ??
      topDividendItem.jurisdictionLabel ??
      "0% HK Local")
    : "Tax off";

  const annualDividendValue = applyHkResidentTax
    ? topDividendItem.netAnnualDisplay
    : topDividendItem.grossAnnualDisplay > 0 ||
        topDividendItem.netAnnualDisplay <= 0
      ? topDividendItem.grossAnnualDisplay
      : topDividendItem.netAnnualDisplay;

  const annualDividendSegment = hideMoney
    ? `Div ${BRIEF_HIDDEN_MONEY}`
    : `Div ${fmtCompactCurrency(annualDividendValue, prefix)}/yr`;

  const hasCombinedMonthly =
    typeof dividendSummary.combinedNetMonthlyIncomeDisplay === "number" &&
    Number.isFinite(dividendSummary.combinedNetMonthlyIncomeDisplay) &&
    dividendSummary.combinedNetMonthlyIncomeDisplay > 0;
  const effectiveWhtPct =
    typeof dividendSummary.effectiveTaxRatePct === "number" &&
    Number.isFinite(dividendSummary.effectiveTaxRatePct) &&
    dividendSummary.effectiveTaxRatePct > 0
      ? round1(dividendSummary.effectiveTaxRatePct)
      : 0;

  const portfolioIncomeSegment = hideMoney
    ? applyHkResidentTax && effectiveWhtPct > 0
      ? `Eff. WHT ${effectiveWhtPct.toFixed(1)}%`
      : null
    : hasCombinedMonthly
      ? `Total ${fmtCompactCurrency(dividendSummary.combinedNetMonthlyIncomeDisplay, prefix)}/mo`
      : null;

  const safeApyPct =
    typeof runway.annualYieldPct === "number" &&
    Number.isFinite(runway.annualYieldPct) &&
    runway.annualYieldPct > 0
      ? round1(runway.annualYieldPct)
      : 0;
  const safeSetups =
    typeof runway.runwaySetups === "number" &&
    Number.isFinite(runway.runwaySetups)
      ? Math.max(0, Math.round(runway.runwaySetups))
      : 0;
  const setupsLabel = safeSetups === 1 ? "1 setup" : `${safeSetups} setups`;

  const segments: string[] = [
    `[Passive Income] ${ticker} est. ${estYieldText} (${taxJurisdictionText})`,
    annualDividendSegment,
  ];
  if (portfolioIncomeSegment) {
    segments.push(portfolioIncomeSegment);
  }
  segments.push(`Cash ${safeApyPct.toFixed(1)}% APY`, `${setupsLabel} runway`);

  let raw = segments
    .join(" · ")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (hideMoney) {
    raw = raw
      .replace(/(?:HK\$|US\$|\$)\s?[\d,]+(?:\.\d+)?/g, BRIEF_HIDDEN_MONEY)
      .replace(/\$/g, "");
  }

  if (raw.length <= TICKER_NOTE_MAX_LENGTH) {
    return sanitizeTickerNoteText(raw);
  }
  return sanitizeTickerNoteText(
    `${raw.slice(0, TICKER_NOTE_MAX_LENGTH - 1).trimEnd()}…`,
  );
}

/**
 * Pure idle-cash yield & disciplined dry-powder runway calculator.
 *
 * - Converts USD + HKD idle cash cleanly into `displayCurrency` (`idleCashDisplay`).
 * - Computes annualized, monthly, and daily yield at `annualYieldPct`.
 * - Computes `cashPctOfPortfolio` clamped to `0..100`.
 * - Sizes a fresh disciplined position ticket from `defaultRiskPct` and an illustrative
 *   `avgStopDistancePct` (default `8%`), capped at `25%` of total equity per setup, and
 *   calculates how many full setups (`runwaySetups`) idle cash can fund right now.
 */
export function computeIdleCashRunway({
  idleCashUsd,
  idleCashHkd,
  displayCurrency,
  fxRate,
  annualYieldPct,
  totalPortfolioEquityDisplay,
  defaultRiskPct,
  avgStopDistancePct = DEFAULT_STOP_DISTANCE_PCT,
}: IdleCashRunwayInput): IdleCashRunwayResult {
  const safeUsd =
    typeof idleCashUsd === "number" &&
    Number.isFinite(idleCashUsd) &&
    idleCashUsd > 0
      ? idleCashUsd
      : 0;
  const safeHkd =
    typeof idleCashHkd === "number" &&
    Number.isFinite(idleCashHkd) &&
    idleCashHkd > 0
      ? idleCashHkd
      : 0;
  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;
  const safeYieldPct =
    typeof annualYieldPct === "number" && Number.isFinite(annualYieldPct)
      ? Math.max(0, Math.min(100, annualYieldPct))
      : 0;
  const safeRiskPct =
    typeof defaultRiskPct === "number" &&
    Number.isFinite(defaultRiskPct) &&
    defaultRiskPct > 0
      ? defaultRiskPct
      : 1.0;
  const safeStopPct =
    typeof avgStopDistancePct === "number" &&
    Number.isFinite(avgStopDistancePct) &&
    avgStopDistancePct > 0
      ? avgStopDistancePct
      : DEFAULT_STOP_DISTANCE_PCT;

  const isHkd = displayCurrency === "HKD";
  const displayPrefix: "HK$" | "US$" = isHkd ? "HK$" : "US$";

  const rawIdleCashDisplay = isHkd
    ? safeHkd + safeUsd * safeFx
    : safeUsd + safeHkd / safeFx;
  const idleCashDisplay = round2(rawIdleCashDisplay);

  const exactAnnualYield = idleCashDisplay * (safeYieldPct / 100);
  const annualYieldDisplay = round2(exactAnnualYield);
  const monthlyYieldDisplay = round2(exactAnnualYield / 12);
  const dailyYieldDisplay = round2(exactAnnualYield / 365);

  const rawEquity =
    typeof totalPortfolioEquityDisplay === "number" &&
    Number.isFinite(totalPortfolioEquityDisplay) &&
    totalPortfolioEquityDisplay > 0
      ? totalPortfolioEquityDisplay
      : idleCashDisplay;
  const effectiveEquityDisplay = round2(Math.max(rawEquity, idleCashDisplay));

  const cashPctOfPortfolio =
    effectiveEquityDisplay > 0
      ? round1(
          Math.min(
            100,
            Math.max(0, (idleCashDisplay / effectiveEquityDisplay) * 100),
          ),
        )
      : 0;

  const rawUncappedTicket =
    effectiveEquityDisplay > 0
      ? (effectiveEquityDisplay * (safeRiskPct / 100)) / (safeStopPct / 100)
      : 0;
  const rawCapTicket =
    effectiveEquityDisplay > 0
      ? effectiveEquityDisplay * (MAX_SETUP_CAP_PCT / 100)
      : 0;
  const typicalTicketCapped =
    effectiveEquityDisplay > 0 &&
    rawUncappedTicket > rawCapTicket + FLOAT_EPSILON;
  const rawTypicalTicket = Math.min(rawUncappedTicket, rawCapTicket);
  const typicalTicketDisplay = round2(rawTypicalTicket);

  const runwaySetups =
    idleCashDisplay > 0 && rawTypicalTicket > FLOAT_EPSILON
      ? Math.floor((idleCashDisplay + FLOAT_EPSILON) / rawTypicalTicket)
      : 0;

  return {
    displayCurrency,
    displayPrefix,
    idleCashUsd: round2(safeUsd),
    idleCashHkd: round2(safeHkd),
    idleCashDisplay,
    annualYieldPct: round2(safeYieldPct),
    annualYieldDisplay,
    monthlyYieldDisplay,
    dailyYieldDisplay,
    totalPortfolioEquityDisplay: effectiveEquityDisplay,
    cashPctOfPortfolio,
    defaultRiskPct: round2(safeRiskPct),
    avgStopDistancePct: round2(safeStopPct),
    typicalTicketDisplay,
    typicalTicketCapped,
    runwaySetups,
  };
}

function fmtWholeCurrency(value: number, prefix: "HK$" | "US$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

function fmtAnnualYield(value: number, prefix: "HK$" | "US$"): string {
  if (!Number.isFinite(value)) return `${prefix}0 / yr`;
  const rounded = Math.round(Math.max(0, value));
  if (rounded === 0) return `${prefix}0 / yr`;
  return `+${prefix}${rounded.toLocaleString("en-US")} / yr`;
}

function fmtMonthlyYield(value: number, prefix: "HK$" | "US$"): string {
  if (!Number.isFinite(value)) return `≈ ${prefix}0 / mo`;
  return `≈ ${prefix}${Math.round(Math.max(0, value)).toLocaleString("en-US")} / mo`;
}

function fmtDailyYield(value: number, prefix: "HK$" | "US$"): string {
  if (!Number.isFinite(value) || value <= 0) return `${prefix}0.00 / day`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} / day`;
}

function fmtCompactCurrency(value: number, prefix: "HK$" | "US$"): string {
  if (!Number.isFinite(value) || value <= 0) return `${prefix}0`;
  if (value < 1) {
    return `${prefix}${value.toFixed(2)}`;
  }
  return `${prefix}${Math.round(value).toLocaleString("en-US")}`;
}

function fmtIncomeAnnual(value: number, prefix: "HK$" | "US$"): string {
  if (!Number.isFinite(value) || value <= 0) return `${prefix}0 / yr`;
  if (value < 1) {
    return `+${prefix}${value.toFixed(2)} / yr`;
  }
  return `+${prefix}${Math.round(value).toLocaleString("en-US")} / yr`;
}

function fmtIncomeMonthly(value: number, prefix: "HK$" | "US$"): string {
  if (!Number.isFinite(value) || value <= 0) return `≈ ${prefix}0 / mo`;
  if (value < 1) {
    return `≈ ${prefix}${value.toFixed(2)} / mo`;
  }
  return `≈ ${prefix}${Math.round(value).toLocaleString("en-US")} / mo`;
}

function fmtRunwaySetups(value: number): string {
  const count = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return `${count} ${count === 1 ? "full setup" : "full setups"}`;
}

function fmtRiskPct(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "1.0%";
  const rounded = round2(value);
  const hasTwoDecimals =
    Math.abs(rounded * 10 - Math.round(rounded * 10)) > 1e-6;
  return `${rounded.toFixed(hasTwoDecimals ? 2 : 1)}%`;
}

export function PortfolioIncomeCard({
  idleCashUsd,
  idleCashHkd,
  displayCurrency,
  fxRate,
  totalPortfolioEquityDisplay,
  defaultRiskPct,
  avgStopDistancePct = DEFAULT_STOP_DISTANCE_PCT,
  holdings,
}: PortfolioIncomeCardProps) {
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();
  const riskProfile = usePersonalRiskProfile();
  const [annualYieldPct, setAnnualYieldPct] = useState<number>(
    DEFAULT_CASH_YIELD_PCT,
  );
  const [applyHkResidentTax, setApplyHkResidentTax] = useState<boolean>(true);
  const [showBreakdown, setShowBreakdown] = useState<boolean>(false);
  const [ledgerTaxFreeOnly, setLedgerTaxFreeOnly] = useState<boolean>(false);
  const [ledgerMarket, setLedgerMarket] =
    useState<DividendLedgerMarketFilter>("all");
  const [ledgerSortBy, setLedgerSortBy] =
    useState<DividendLedgerSortMode>("net_cash");
  const [dripYears, setDripYears] = useState<DripHorizonYears>(5);
  const [copiedBrief, setCopiedBrief] = useState<boolean>(false);
  const [savedNoteScopeKey, setSavedNoteScopeKey] = useState<string | null>(
    null,
  );
  const [selectedMilestoneTier, setSelectedMilestoneTier] =
    useState<IncomeMilestoneTierId>("coffee");
  const [hideMoney, setHideMoney] = useState<boolean>(false);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef<boolean>(true);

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
    };
  }, []);

  const safeUsd =
    typeof idleCashUsd === "number" &&
    Number.isFinite(idleCashUsd) &&
    idleCashUsd > 0
      ? idleCashUsd
      : 0;
  const safeHkd =
    typeof idleCashHkd === "number" &&
    Number.isFinite(idleCashHkd) &&
    idleCashHkd > 0
      ? idleCashHkd
      : 0;
  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;

  const effectiveRiskPct =
    typeof defaultRiskPct === "number" &&
    Number.isFinite(defaultRiskPct) &&
    defaultRiskPct > 0
      ? defaultRiskPct
      : riskProfile.defaultRiskPct;

  const runway = useMemo(
    () =>
      computeIdleCashRunway({
        idleCashUsd: safeUsd,
        idleCashHkd: safeHkd,
        displayCurrency,
        fxRate: safeFx,
        annualYieldPct,
        totalPortfolioEquityDisplay,
        defaultRiskPct: effectiveRiskPct,
        avgStopDistancePct,
      }),
    [
      safeUsd,
      safeHkd,
      displayCurrency,
      safeFx,
      annualYieldPct,
      totalPortfolioEquityDisplay,
      effectiveRiskPct,
      avgStopDistancePct,
    ],
  );

  const dividendSummary = useMemo(
    () =>
      computePortfolioDividendReality(
        holdings ?? [],
        runway.annualYieldDisplay,
        applyHkResidentTax,
      ),
    [holdings, runway.annualYieldDisplay, applyHkResidentTax],
  );

  const perHoldingBreakdown = useMemo(
    () => computePerHoldingDividendBreakdown(holdings ?? [], applyHkResidentTax),
    [holdings, applyHkResidentTax],
  );

  const hkLocalCount = useMemo(
    () =>
      perHoldingBreakdown.filter((item) => item.jurisdiction === "hk_local_0")
        .length,
    [perHoldingBreakdown],
  );

  const hasMixedTaxJurisdictions =
    hkLocalCount > 0 && hkLocalCount < perHoldingBreakdown.length;

  const effectiveTaxFreeOnly = hasMixedTaxJurisdictions && ledgerTaxFreeOnly;

  const hkLedgerCount = useMemo(
    () => perHoldingBreakdown.filter(isHkLedgerRow).length,
    [perHoldingBreakdown],
  );

  const usLedgerCount = useMemo(
    () => perHoldingBreakdown.filter(isUsLedgerRow).length,
    [perHoldingBreakdown],
  );

  const hasDualMarketLedger = hkLedgerCount > 0 && usLedgerCount > 0;

  const effectiveLedgerMarket: DividendLedgerMarketFilter = hasDualMarketLedger
    ? ledgerMarket
    : "all";

  const visibleLedgerRows = useMemo(
    () =>
      filterAndSortDividendLedgerRows(perHoldingBreakdown, {
        taxFreeOnly: effectiveTaxFreeOnly,
        sortBy: ledgerSortBy,
        market: effectiveLedgerMarket,
      }),
    [
      perHoldingBreakdown,
      effectiveTaxFreeOnly,
      ledgerSortBy,
      effectiveLedgerMarket,
    ],
  );

  const holdingsTotalDisplay = useMemo(() => {
    if (!holdings || holdings.length === 0) return 0;
    let total = 0;
    for (const holding of holdings) {
      if (
        holding &&
        typeof holding.valueDisplay === "number" &&
        Number.isFinite(holding.valueDisplay) &&
        holding.valueDisplay > 0
      ) {
        total += holding.valueDisplay;
      }
    }
    return round2(total);
  }, [holdings]);

  const hasHShareDividend = useMemo(() => {
    if (!holdings || holdings.length === 0) return false;
    return holdings.some((holding) => {
      if (
        !holding ||
        typeof holding.ticker !== "string" ||
        !Number.isFinite(holding.valueDisplay) ||
        holding.valueDisplay <= 0
      ) {
        return false;
      }
      const profile = getHoldingDividendProfile(
        holding.ticker,
        holding.currency,
      );
      return profile.jurisdiction === "hk_hshare_10" && profile.estYieldPct > 0;
    });
  }, [holdings]);

  if (safeUsd <= 0 && safeHkd <= 0) {
    return null;
  }

  const showDividendTaxStrip =
    Boolean(holdings && holdings.length > 0) &&
    dividendSummary.grossAnnualDividendsDisplay > 0;

  const topDividendItem = perHoldingBreakdown[0] ?? null;
  const noteScopeKey = topDividendItem
    ? `${topDividendItem.ticker}:${applyHkResidentTax ? "tax" : "gross"}:${runway.annualYieldPct}:${displayCurrency}:${hideMoney ? "masked" : "open"}`
    : null;
  const isNoteSaved =
    noteScopeKey !== null && savedNoteScopeKey === noteScopeKey;

  const milestoneTiers = INCOME_MILESTONE_TIERS[displayCurrency];
  const activeMilestoneTier =
    milestoneTiers.find((tier) => tier.id === selectedMilestoneTier) ??
    milestoneTiers[0];

  const monthlyPassiveDisplay = showDividendTaxStrip
    ? dividendSummary.combinedNetMonthlyIncomeDisplay
    : runway.monthlyYieldDisplay;

  const activeCapitalBaseDisplay = showDividendTaxStrip
    ? Math.max(
        runway.totalPortfolioEquityDisplay,
        runway.idleCashDisplay + holdingsTotalDisplay,
      )
    : runway.idleCashDisplay;

  const effectiveAnnualYieldPct = showDividendTaxStrip
    ? activeCapitalBaseDisplay <= 0 ||
      dividendSummary.combinedNetAnnualIncomeDisplay <= 0
      ? 0
      : round2(
          (dividendSummary.combinedNetAnnualIncomeDisplay /
            activeCapitalBaseDisplay) *
            100,
        )
    : runway.annualYieldPct;

  const dripProjection = computePassiveCompoundingProjection({
    startingCapitalDisplay: activeCapitalBaseDisplay,
    annualYieldPct: effectiveAnnualYieldPct,
    years: dripYears,
  });

  const milestoneProgress = computeIncomeMilestoneProgress(
    monthlyPassiveDisplay,
    activeMilestoneTier.targetMonthlyDisplay,
    effectiveAnnualYieldPct,
  );

  function handlePresetSelect(preset: CashYieldPreset) {
    setAnnualYieldPct(preset.apyPct);
    playDeskSound("tick");
  }

  function handleToggleTaxMode() {
    setApplyHkResidentTax((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleBreakdown() {
    setShowBreakdown((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleLedgerTaxFree() {
    setLedgerTaxFreeOnly(!effectiveTaxFreeOnly);
    playDeskSound("tick");
  }

  function handleSelectLedgerMarket(nextMarket: DividendLedgerMarketFilter) {
    if (nextMarket === effectiveLedgerMarket) return;
    setLedgerMarket(nextMarket);
    playDeskSound("tick");
  }

  function handleResetLedgerFilters() {
    setLedgerTaxFreeOnly(false);
    setLedgerMarket("all");
    playDeskSound("tick");
  }

  function handleToggleLedgerSort() {
    setLedgerSortBy((prev) => (prev === "net_cash" ? "net_yield" : "net_cash"));
    playDeskSound("tick");
  }

  function handleSelectDripHorizon(years: DripHorizonYears) {
    if (years === dripYears) return;
    setDripYears(years);
    playDeskSound("tick");
  }

  function handleSelectMilestoneTier(tierId: IncomeMilestoneTierId) {
    setSelectedMilestoneTier(tierId);
    playDeskSound("tick");
  }

  function handleTogglePrivacyMask() {
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }

  async function handleCopyIncomeBrief() {
    const markdown = buildPassiveIncomeBriefMarkdown({
      runway,
      dividendSummary,
      perHoldingBreakdown,
      applyTaxReality: applyHkResidentTax,
      displayCurrency,
      hideMoney,
    });
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedBrief(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedBrief(false);
      }
      copyTimerRef.current = null;
    }, INCOME_BRIEF_COPY_FEEDBACK_MS);
  }

  function handleSaveIncomeNote() {
    if (!topDividendItem || !noteScopeKey) return;
    const summary = buildPortfolioIncomeNoteSummary({
      topDividendItem,
      runway,
      dividendSummary,
      applyHkResidentTax,
      hideMoney,
    });
    if (!summary) return;

    const saved = saveTickerNote(topDividendItem.ticker, summary);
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
    }, INCOME_BRIEF_COPY_FEEDBACK_MS);
  }

  function handleSliderChange(e: React.ChangeEvent<HTMLInputElement>) {
    const parsed = Number(e.target.value);
    if (!Number.isFinite(parsed)) return;
    setAnnualYieldPct(clampSliderYield(parsed));
  }

  const dividendTaxCaption = (() => {
    if (!applyHkResidentTax) {
      return "Gross pre-tax";
    }
    const grossLabel = hideMoney
      ? MONEY_MASK
      : fmtCompactCurrency(
          dividendSummary.grossAnnualDividendsDisplay,
          runway.displayPrefix,
        );
    const taxLabel = hideMoney
      ? MONEY_MASK
      : fmtCompactCurrency(
          dividendSummary.estTaxWithheldDisplay,
          runway.displayPrefix,
        );
    const hasUsDividend = dividendSummary.usDividendsGrossDisplay > 0;
    if (hasUsDividend && hasHShareDividend) {
      return `Gross ${grossLabel} · -${taxLabel} (-30% US / 10% H-Share WHT)`;
    }
    if (hasUsDividend) {
      return `Gross ${grossLabel} · -${taxLabel} (-30% US WHT)`;
    }
    if (hasHShareDividend) {
      return `Gross ${grossLabel} · -${taxLabel} (Est. 10% H-Share / China WHT)`;
    }
    return `Gross ${grossLabel} · 0% HK Local`;
  })();

  const milestoneGapReadout = (() => {
    if (milestoneProgress.isFunded) {
      const surplusMonthly = round2(
        Math.max(
          0,
          milestoneProgress.monthlyPassiveDisplay -
            milestoneProgress.targetMonthlyDisplay,
        ),
      );
      const currentMonthlyText = hideMoney
        ? `${MONEY_MASK} / mo`
        : fmtIncomeMonthly(
            milestoneProgress.monthlyPassiveDisplay,
            runway.displayPrefix,
          );
      if (surplusMonthly >= 1) {
        const cushionText = hideMoney
          ? `+${MONEY_MASK}/mo`
          : `+${fmtCompactCurrency(surplusMonthly, runway.displayPrefix)}/mo`;
        return `Milestone funded (${milestoneProgress.actualPct.toFixed(1)}%) — ${currentMonthlyText} covers ${activeMilestoneTier.shortLabel} with ${cushionText} cushion.`;
      }
      return `Milestone funded (${milestoneProgress.actualPct.toFixed(1)}%) — ${currentMonthlyText} fully covers ${activeMilestoneTier.shortLabel}.`;
    }

    const gapText = hideMoney
      ? `${MONEY_MASK}/mo`
      : `${fmtCompactCurrency(milestoneProgress.monthlyGapDisplay, runway.displayPrefix)}/mo`;
    if (milestoneProgress.extraCapitalNeededDisplay !== null) {
      const capitalText = hideMoney
        ? MONEY_MASK
        : fmtWholeCurrency(
            milestoneProgress.extraCapitalNeededDisplay,
            runway.displayPrefix,
          );
      const yieldKind = showDividendTaxStrip ? "blended yield" : "APY";
      return `${gapText} to go · est. +${capitalText} extra capital at ${fmtYieldPct(effectiveAnnualYieldPct)} ${yieldKind}`;
    }
    return `${gapText} to go · raise APY above 0.0% to estimate extra capital needed`;
  })();

  return (
    <section
      {...magneticCardProps}
      data-testid="portfolio-income-card"
      aria-label="Idle Cash Yield & Dry Powder Runway"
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
            <Coins className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="al-eyebrow">
              PATIENCE PAYS · IDLE CASH YIELD &amp; DRY POWDER RUNWAY
            </div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)]">
              Cash Reserve Earnings &amp; Setup Capacity
            </h2>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <div
            data-testid="portfolio-income-cash-badge"
            className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-1.5 font-mono text-[11px] tabular-nums"
          >
            <span style={{ color: "var(--al-on-surface-muted)" }}>US$ </span>
            <strong className="text-[var(--al-on-surface)]">
              {hideMoney ? MONEY_MASK : Math.round(safeUsd).toLocaleString("en-US")}
            </strong>
            <span
              className="mx-1.5"
              aria-hidden="true"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              ·
            </span>
            <span style={{ color: "var(--al-on-surface-muted)" }}>HK$ </span>
            <strong className="text-[var(--al-on-surface)]">
              {hideMoney ? MONEY_MASK : Math.round(safeHkd).toLocaleString("en-US")}
            </strong>
          </div>

          <button
            type="button"
            data-testid="income-privacy-toggle-btn"
            data-active={hideMoney ? "true" : "false"}
            aria-pressed={hideMoney}
            onClick={handleTogglePrivacyMask}
            title={
              hideMoney
                ? "Show dollar amounts across this card and exported briefs"
                : "Hide dollar amounts across this card and exported briefs"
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

          <button
            type="button"
            data-testid="income-copy-brief-btn"
            onClick={() => void handleCopyIncomeBrief()}
            title="Copy Passive Income & Dry-Powder Cashflow Brief as Markdown"
            aria-label={
              copiedBrief
                ? "Copied Passive Income Brief as Markdown"
                : "Copy Passive Income Brief as Markdown"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              copiedBrief
                ? "border-emerald-600/40 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-950 dark:text-emerald-300"
                : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-gold)] dark:bg-[#1e293b]",
            )}
          >
            {copiedBrief ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied Brief</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Income Brief</span>
              </>
            )}
          </button>

          {topDividendItem && (
            <button
              type="button"
              data-testid="income-save-note-btn"
              data-saved={isNoteSaved ? "true" : "false"}
              onClick={handleSaveIncomeNote}
              title={
                isNoteSaved
                  ? `Saved ${topDividendItem.ticker} passive income summary to private ticker note`
                  : `Save ${topDividendItem.ticker} passive income summary to private ticker note`
              }
              aria-label={
                isNoteSaved
                  ? `Saved ${topDividendItem.ticker} passive income summary to private ticker note`
                  : `Save ${topDividendItem.ticker} passive income summary to private ticker note`
              }
              className="al-chip-btn al-print-hide print:hidden max-w-full shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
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

      {/* Interactive APY Presets + Range Slider */}
      <div className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 sm:p-4 space-y-3">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="portfolio-cash-yield-slider-input"
            className="text-xs font-semibold text-[var(--al-on-surface)]"
          >
            Idle Cash APY
          </label>
          <span
            data-testid="portfolio-cash-yield-readout"
            className="font-mono text-xs font-extrabold tabular-nums"
            style={{
              color:
                annualYieldPct > 0
                  ? "var(--al-gold)"
                  : "var(--al-on-surface-muted)",
            }}
          >
            {annualYieldPct.toFixed(1)}% APY
          </span>
        </div>

        {/* 3 Quick APY Preset Pills */}
        <div
          role="group"
          aria-label="Idle cash APY presets"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
        >
          {CASH_YIELD_PRESETS.map((preset) => {
            const isActive = Math.abs(annualYieldPct - preset.apyPct) < 0.05;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`portfolio-cash-yield-preset-${preset.id}`}
                data-active={isActive ? "true" : "false"}
                aria-pressed={isActive}
                onClick={() => handlePresetSelect(preset)}
                className={cn(
                  "inline-flex max-w-full cursor-pointer select-none items-center justify-center rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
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

        {/* Range Slider */}
        <div className="min-w-0 space-y-1.5">
          <input
            id="portfolio-cash-yield-slider-input"
            type="range"
            data-testid="portfolio-cash-yield-slider"
            min={MIN_CASH_YIELD_PCT}
            max={MAX_CASH_YIELD_PCT}
            step={0.1}
            value={annualYieldPct}
            onChange={handleSliderChange}
            className="h-2 w-full min-w-0 cursor-pointer accent-[var(--al-gold)]"
          />
          <div
            className="flex justify-between font-mono text-[10px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <span>0.0%</span>
            <span>2.0%</span>
            <span>3.8% MMF</span>
            <span>5.5%</span>
          </div>
        </div>
      </div>

      {/* 3 Crisp AnimatedNumber KPI Readouts */}
      <div
        data-testid="portfolio-income-kpi-grid"
        className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {/* KPI 1: Annual Idle Cash Yield */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="al-eyebrow">Annual Idle Cash Yield</div>
          <div
            data-testid="portfolio-income-kpi-annual"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
            style={{
              color:
                runway.annualYieldDisplay > 0
                  ? "var(--al-green-fg)"
                  : "var(--al-on-surface-muted)",
            }}
          >
            {hideMoney ? (
              <span>{MONEY_MASK} / yr</span>
            ) : (
              <AnimatedNumber
                value={runway.annualYieldDisplay}
                durationMs={160}
                format={(v) => fmtAnnualYield(v, runway.displayPrefix)}
              />
            )}
          </div>
          <div
            data-testid="portfolio-income-kpi-monthly"
            className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <span className="font-semibold text-[var(--al-on-surface)]">
              {hideMoney ? (
                <span>{MONEY_MASK} / mo</span>
              ) : (
                <AnimatedNumber
                  value={runway.monthlyYieldDisplay}
                  durationMs={160}
                  format={(v) => fmtMonthlyYield(v, runway.displayPrefix)}
                />
              )}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {hideMoney
                ? `${MONEY_MASK} / day`
                : fmtDailyYield(runway.dailyYieldDisplay, runway.displayPrefix)}
            </span>
          </div>
        </div>

        {/* KPI 2: Idle Cash Reserve */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="al-eyebrow">Idle Cash Reserve</div>
          <div
            data-testid="portfolio-income-kpi-reserve"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
          >
            {hideMoney ? (
              <span>{MONEY_MASK}</span>
            ) : (
              <AnimatedNumber
                value={runway.idleCashDisplay}
                durationMs={160}
                format={(v) => fmtWholeCurrency(v, runway.displayPrefix)}
              />
            )}
          </div>
          <div
            data-testid="portfolio-income-kpi-cash-pct"
            className="mt-1 font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <strong className="text-[var(--al-on-surface)]">
              {runway.cashPctOfPortfolio.toFixed(1)}% of book
            </strong>{" "}
            · FX {safeFx.toFixed(2)}
          </div>
        </div>

        {/* KPI 3: Dry Powder Runway */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="al-eyebrow">Dry Powder Runway</div>
          <div
            data-testid="portfolio-income-kpi-runway"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
            style={{
              color:
                runway.runwaySetups > 0
                  ? "var(--al-gold)"
                  : "var(--al-on-surface)",
            }}
          >
            <AnimatedNumber
              value={runway.runwaySetups}
              durationMs={160}
              format={(v) => fmtRunwaySetups(v)}
            />
          </div>
          <div
            data-testid="portfolio-income-kpi-ticket"
            className="mt-1 min-w-0 break-words font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            At{" "}
            <strong className="text-[var(--al-on-surface)]">
              {fmtRiskPct(runway.defaultRiskPct)} risk
            </strong>{" "}
            ({runway.avgStopDistancePct}% stop ·{" "}
            {hideMoney
              ? `${MONEY_MASK}/setup`
              : `~${fmtWholeCurrency(
                  runway.typicalTicketDisplay,
                  runway.displayPrefix,
                )}/setup`}
            {runway.typicalTicketCapped ? ", 25% cap" : ""})
          </div>
        </div>
      </div>

      {/* HK/US Portfolio Dividend & Tax Reality Subsection */}
      {showDividendTaxStrip && (
        <div
          data-testid="income-dividend-tax-strip"
          aria-label="Estimated Portfolio Dividends and Tax Reality"
          className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div className="al-eyebrow">HK/US DIVIDEND &amp; TAX REALITY</div>
              <h3 className="text-xs font-bold text-[var(--al-on-surface)] sm:text-sm">
                Est. Portfolio Dividends &amp; Tax Reality
              </h3>
            </div>

            <button
              type="button"
              data-testid="income-tax-mode-toggle"
              data-active={applyHkResidentTax ? "true" : "false"}
              aria-pressed={applyHkResidentTax}
              onClick={handleToggleTaxMode}
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                applyHkResidentTax
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
              )}
            >
              <Scale className="size-3.5 shrink-0" aria-hidden="true" />
              <span>HK Resident Tax (30% US / 0% HK)</span>
            </button>
          </div>

          <div className="grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-3">
            {/* Mini-Tile 1: Net Est. Dividends / yr */}
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-3">
              <div className="al-eyebrow">Net Est. Dividends / yr</div>
              <div
                data-testid="income-dividend-net-annual"
                className="mt-1 font-heading text-lg font-extrabold tracking-tight tabular-nums"
                style={{
                  color:
                    dividendSummary.netAnnualDividendsDisplay > 0
                      ? "var(--al-green-fg)"
                      : "var(--al-on-surface-muted)",
                }}
              >
                {hideMoney ? (
                  <span>{MONEY_MASK} / yr</span>
                ) : (
                  <AnimatedNumber
                    value={dividendSummary.netAnnualDividendsDisplay}
                    durationMs={160}
                    format={(v) => fmtIncomeAnnual(v, runway.displayPrefix)}
                  />
                )}
              </div>
              <div
                data-testid="income-dividend-tax-caption"
                className="mt-1 min-w-0 break-words font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {dividendTaxCaption}
              </div>
            </div>

            {/* Mini-Tile 2: Combined Passive / yr */}
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-3">
              <div className="al-eyebrow">Combined Passive / yr</div>
              <div
                data-testid="income-combined-annual"
                className="mt-1 font-heading text-lg font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
              >
                {hideMoney ? (
                  <span>{MONEY_MASK} / yr</span>
                ) : (
                  <AnimatedNumber
                    value={dividendSummary.combinedNetAnnualIncomeDisplay}
                    durationMs={160}
                    format={(v) => fmtIncomeAnnual(v, runway.displayPrefix)}
                  />
                )}
              </div>
              <div
                data-testid="income-combined-annual-caption"
                className="mt-1 min-w-0 break-words font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {hideMoney
                  ? MONEY_MASK
                  : fmtCompactCurrency(
                      runway.annualYieldDisplay,
                      runway.displayPrefix,
                    )}{" "}
                cash +{" "}
                {hideMoney
                  ? MONEY_MASK
                  : fmtCompactCurrency(
                      dividendSummary.netAnnualDividendsDisplay,
                      runway.displayPrefix,
                    )}{" "}
                {applyHkResidentTax ? "net div" : "gross div"}
              </div>
            </div>

            {/* Mini-Tile 3: Monthly Passive Cashflow */}
            <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-3">
              <div className="al-eyebrow">Monthly Passive Cashflow</div>
              <div
                data-testid="income-combined-monthly"
                className="mt-1 font-heading text-lg font-extrabold tracking-tight tabular-nums"
                style={{ color: "var(--al-gold)" }}
              >
                {hideMoney ? (
                  <span>{MONEY_MASK} / mo</span>
                ) : (
                  <AnimatedNumber
                    value={dividendSummary.combinedNetMonthlyIncomeDisplay}
                    durationMs={160}
                    format={(v) => fmtIncomeMonthly(v, runway.displayPrefix)}
                  />
                )}
              </div>
              <div
                data-testid="income-combined-monthly-caption"
                className="mt-1 min-w-0 break-words font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Combined / 12
                {applyHkResidentTax
                  ? dividendSummary.effectiveTaxRatePct > 0
                    ? ` · ${dividendSummary.effectiveTaxRatePct.toFixed(1)}% eff. WHT`
                    : " · 0% HK Local"
                  : " · pre-tax"}
              </div>
            </div>
          </div>

          {/* Expandable Per-Holding Dividend & Tax Jurisdiction Ledger */}
          {perHoldingBreakdown.length > 0 && (
            <div className="min-w-0 max-w-full space-y-2.5 pt-1">
              <button
                type="button"
                data-testid="income-holding-breakdown-toggle"
                aria-expanded={showBreakdown}
                aria-controls="income-holding-breakdown-panel"
                onClick={handleToggleBreakdown}
                className="inline-flex min-w-0 max-w-full cursor-pointer select-none items-center justify-between gap-2 rounded-lg border border-[var(--al-outline)] bg-white px-3 py-1.5 text-left text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] dark:bg-[#161e2e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <span className="min-w-0 break-words">
                  {showBreakdown ? "Hide" : "Inspect"} Per-Holding Dividend &amp; Tax Ledger ({perHoldingBreakdown.length})
                </span>
                {showBreakdown ? (
                  <ChevronUp className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>

              {showBreakdown && (
                <div
                  id="income-holding-breakdown-panel"
                  data-testid="income-holding-breakdown-list"
                  className="min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e]"
                >
                  {perHoldingBreakdown.length >= 2 && (
                    <div
                      data-testid="income-ledger-controls"
                      role="group"
                      aria-label="Dividend ledger filter and sort controls"
                      className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-1.5 border-b border-[var(--al-outline)] bg-slate-50 px-3.5 py-2 dark:bg-[#1e293b]"
                    >
                      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                        {hasDualMarketLedger && (
                          <div
                            data-testid="income-ledger-market-filter"
                            role="group"
                            aria-label="Filter dividend ledger by market"
                            className="flex min-w-0 max-w-full flex-wrap items-center gap-1"
                          >
                            {(
                              [
                                {
                                  id: "all" as const,
                                  label: `All (${perHoldingBreakdown.length})`,
                                },
                                {
                                  id: "hk" as const,
                                  label: `HKEX (${hkLedgerCount})`,
                                },
                                {
                                  id: "us" as const,
                                  label: `US (${usLedgerCount})`,
                                },
                              ] as const
                            ).map((option) => {
                              const isActive =
                                effectiveLedgerMarket === option.id;
                              return (
                                <button
                                  key={option.id}
                                  type="button"
                                  data-testid={`income-ledger-market-${option.id}`}
                                  data-active={isActive ? "true" : "false"}
                                  aria-pressed={isActive}
                                  onClick={() =>
                                    handleSelectLedgerMarket(option.id)
                                  }
                                  className={cn(
                                    "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center justify-center rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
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
                        )}

                        {hasMixedTaxJurisdictions && (
                          <button
                            type="button"
                            data-testid="income-ledger-taxfree-toggle"
                            data-active={effectiveTaxFreeOnly ? "true" : "false"}
                            aria-pressed={effectiveTaxFreeOnly}
                            onClick={handleToggleLedgerTaxFree}
                            title={
                              effectiveTaxFreeOnly
                                ? "Show all dividend tax jurisdictions"
                                : "Filter ledger strictly to 0% Hong Kong local tax-free holdings"
                            }
                            className={cn(
                              "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                              effectiveTaxFreeOnly
                                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                            )}
                          >
                            <span>0% Tax-Free ({hkLocalCount})</span>
                          </button>
                        )}

                        <button
                          type="button"
                          data-testid="income-ledger-sort-toggle"
                          data-active={
                            ledgerSortBy === "net_yield" ? "true" : "false"
                          }
                          aria-pressed={ledgerSortBy === "net_yield"}
                          onClick={handleToggleLedgerSort}
                          title={
                            ledgerSortBy === "net_yield"
                              ? "Sort dividend ledger by annual net cashflow"
                              : "Sort dividend ledger by effective after-tax net yield %"
                          }
                          className={cn(
                            "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                            ledgerSortBy === "net_yield"
                              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                              : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                          )}
                        >
                          <ArrowUpDown
                            className="size-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {ledgerSortBy === "net_yield"
                              ? "Sort: Net Yield %"
                              : "Sort: Net Cash"}
                          </span>
                        </button>
                      </div>

                      {(effectiveTaxFreeOnly ||
                        effectiveLedgerMarket !== "all") && (
                        <span
                          data-testid="income-ledger-filter-count"
                          className="font-mono text-[10px] tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Showing {visibleLedgerRows.length} of{" "}
                          {perHoldingBreakdown.length}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Desktop Column Header */}
                  <div
                    className="hidden border-b border-[var(--al-outline)] bg-slate-50 px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider dark:bg-[#1e293b] sm:grid sm:grid-cols-[minmax(0,1fr)_82px_138px_124px] sm:items-center sm:gap-2"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    <span>Holding</span>
                    <span
                      className="text-right"
                      style={
                        ledgerSortBy === "net_yield"
                          ? { color: "var(--al-gold)" }
                          : undefined
                      }
                    >
                      Est. Yield
                    </span>
                    <span className="text-center">Tax Jurisdiction</span>
                    <span className="text-right">
                      {applyHkResidentTax ? "Net Annual" : "Gross Annual"}
                    </span>
                  </div>

                  {visibleLedgerRows.length === 0 ? (
                    <div
                      data-testid="income-ledger-empty-state"
                      className="flex min-w-0 max-w-full flex-col items-center justify-center gap-2.5 px-4 py-5 text-center"
                    >
                      <p
                        className="min-w-0 max-w-full break-words text-xs leading-relaxed"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        No holdings match the active dividend ledger filters
                        (US equities carry 30% W-8BEN withholding rather than
                        0% HK Local tax).
                      </p>
                      <button
                        type="button"
                        data-testid="income-ledger-reset-btn"
                        onClick={handleResetLedgerFilters}
                        className="al-print-hide print:hidden inline-flex max-w-full cursor-pointer select-none items-center justify-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] whitespace-nowrap transition-colors hover:opacity-90 dark:bg-[#241d0c] dark:text-[#f5d57a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                      >
                        Reset Ledger Filters
                      </button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-[var(--al-outline)]/70">
                      {visibleLedgerRows.map((item, idx) => {
                        const effectiveNetYieldPct =
                          getEffectiveNetYieldPct(item);
                        const pillLabel = applyHkResidentTax
                          ? JURISDICTION_PILL_LABEL_BY_KEY[item.jurisdiction]
                          : "Tax off";
                        const pillClassName = !applyHkResidentTax
                          ? "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          : item.jurisdiction === "hk_local_0"
                            ? "border-emerald-600/35 bg-emerald-50 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-950 dark:text-emerald-300"
                            : item.jurisdiction === "hk_hshare_10"
                              ? "border-amber-600/40 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-950 dark:text-amber-300"
                              : "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300";

                        return (
                          <li
                            key={`${item.ticker}-${idx}`}
                            data-testid={`income-holding-row-${item.ticker}`}
                            className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3.5 py-2.5 sm:grid sm:grid-cols-[minmax(0,1fr)_82px_138px_124px] sm:items-center sm:gap-2"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-mono text-xs font-bold text-[var(--al-on-surface)]">
                                {item.ticker}
                              </div>
                              <div
                                data-testid={`income-holding-value-${item.ticker}`}
                                className="font-mono text-[10px] tabular-nums"
                                style={{ color: "var(--al-on-surface-muted)" }}
                              >
                                {hideMoney
                                  ? MONEY_MASK
                                  : fmtWholeCurrency(
                                      item.valueDisplay,
                                      runway.displayPrefix,
                                    )}
                              </div>
                            </div>

                            <div
                              data-testid={`income-holding-yield-${item.ticker}`}
                              className="font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] sm:text-right"
                            >
                              <div>{fmtYieldPct(item.estYieldPct)}</div>
                              {ledgerSortBy === "net_yield" &&
                                item.withholdingRatePct > 0 &&
                                item.estYieldPct > 0 && (
                                  <div
                                    data-testid={`income-holding-net-yield-${item.ticker}`}
                                    className="font-mono text-[10px] font-medium tabular-nums"
                                    style={{ color: "var(--al-gold)" }}
                                  >
                                    net {fmtYieldPct(effectiveNetYieldPct)}
                                  </div>
                                )}
                            </div>

                            <div className="flex min-w-0 items-center sm:justify-center">
                              <span
                                data-testid={`income-holding-jurisdiction-${item.ticker}`}
                                className={cn(
                                  "inline-flex max-w-full items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold leading-tight whitespace-nowrap",
                                  pillClassName,
                                )}
                              >
                                {pillLabel}
                              </span>
                            </div>

                            <div className="ml-auto text-right sm:ml-0">
                              <div
                                data-testid={`income-holding-net-${item.ticker}`}
                                className="font-mono text-xs font-bold tabular-nums"
                                style={{
                                  color:
                                    item.netAnnualDisplay > 0
                                      ? "var(--al-green-fg)"
                                      : "var(--al-on-surface-muted)",
                                }}
                              >
                                {hideMoney
                                  ? `${MONEY_MASK} / yr`
                                  : fmtIncomeAnnual(
                                      item.netAnnualDisplay,
                                      runway.displayPrefix,
                                    )}
                              </div>
                              {applyHkResidentTax &&
                                item.taxWithheldDisplay > 0 && (
                                  <div
                                    data-testid={`income-holding-wht-${item.ticker}`}
                                    className="font-mono text-[10px] tabular-nums"
                                    style={{
                                      color: "var(--al-on-surface-muted)",
                                    }}
                                  >
                                    -
                                    {hideMoney
                                      ? MONEY_MASK
                                      : fmtCompactCurrency(
                                          item.taxWithheldDisplay,
                                          runway.displayPrefix,
                                        )}{" "}
                                    WHT
                                  </div>
                                )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          <p
            data-testid="income-dividend-tax-footnote"
            className="min-w-0 break-words text-[11px] leading-relaxed"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Illustrative trailing yield estimates; US stocks apply 30% W-8BEN
            withholding vs 0% HK local / 10% H-share.
          </p>
        </div>
      )}

      {/* Interactive DRIP / Reinvestment Compounding Horizon Preview Strip */}
      <div
        data-testid="income-drip-strip"
        aria-label="Reinvested Passive Cashflow Horizon"
        className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="al-eyebrow">
              COMPOUNDING PREVIEW · DRIP &amp; MMF REINVESTMENT
            </div>
            <h3 className="text-xs font-bold text-[var(--al-on-surface)] sm:text-sm">
              Reinvested Passive Cashflow Horizon
            </h3>
          </div>

          <div
            role="group"
            aria-label="Reinvestment compounding horizon"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1"
          >
            {DRIP_HORIZON_OPTIONS.map((option) => {
              const isActive = dripYears === option.years;
              return (
                <button
                  key={option.years}
                  type="button"
                  data-testid={`income-drip-horizon-${option.years}`}
                  data-active={isActive ? "true" : "false"}
                  aria-pressed={isActive}
                  onClick={() => handleSelectDripHorizon(option.years)}
                  className={cn(
                    "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center justify-center rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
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
        </div>

        <div className="grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-3">
          {/* DRIP Mini-Tile 1: Reinvested Income */}
          <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-3">
            <div className="al-eyebrow">{dripYears}Y Reinvested Income</div>
            <div
              data-testid="income-drip-total"
              className="mt-1 font-heading text-lg font-extrabold tracking-tight tabular-nums"
              style={{
                color:
                  dripProjection.dripTotalIncomeDisplay > 0
                    ? "var(--al-green-fg)"
                    : "var(--al-on-surface-muted)",
              }}
            >
              {hideMoney ? (
                <span>{MONEY_MASK}</span>
              ) : (
                <AnimatedNumber
                  value={dripProjection.dripTotalIncomeDisplay}
                  durationMs={160}
                  format={(v) =>
                    `+${fmtCompactCurrency(v, runway.displayPrefix)}`
                  }
                />
              )}
            </div>
            <div
              data-testid="income-drip-total-caption"
              className="mt-1 min-w-0 break-words font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Simple{" "}
              {hideMoney
                ? MONEY_MASK
                : fmtCompactCurrency(
                    dripProjection.simpleTotalIncomeDisplay,
                    runway.displayPrefix,
                  )}{" "}
              · at {dripProjection.annualYieldPct.toFixed(1)}% net yield
            </div>
          </div>

          {/* DRIP Mini-Tile 2: Compounding Bonus */}
          <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-3">
            <div className="al-eyebrow">Compounding Bonus</div>
            <div
              data-testid="income-drip-bonus"
              className="mt-1 font-heading text-lg font-extrabold tracking-tight tabular-nums"
              style={{
                color:
                  dripProjection.dripBonusDisplay > 0
                    ? "var(--al-gold)"
                    : "var(--al-on-surface-muted)",
              }}
            >
              {hideMoney ? (
                <span>{MONEY_MASK}</span>
              ) : (
                <AnimatedNumber
                  value={dripProjection.dripBonusDisplay}
                  durationMs={160}
                  format={(v) =>
                    `+${fmtCompactCurrency(v, runway.displayPrefix)}`
                  }
                />
              )}
            </div>
            <div
              data-testid="income-drip-bonus-caption"
              className="mt-1 min-w-0 break-words font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Extra income from monthly reinvestment
            </div>
          </div>

          {/* DRIP Mini-Tile 3: Year-N Monthly Pace */}
          <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-3">
            <div className="al-eyebrow">Year-{dripYears} Monthly Pace</div>
            <div
              data-testid="income-drip-monthly"
              className="mt-1 font-heading text-lg font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
            >
              {hideMoney ? (
                <span>{MONEY_MASK} / mo</span>
              ) : (
                <AnimatedNumber
                  value={dripProjection.projectedMonthlyIncomeDisplay}
                  durationMs={160}
                  format={(v) =>
                    `≈ ${fmtCompactCurrency(v, runway.displayPrefix)} / mo`
                  }
                />
              )}
            </div>
            <div
              data-testid="income-drip-monthly-caption"
              className="mt-1 min-w-0 break-words font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              End capital{" "}
              {hideMoney
                ? MONEY_MASK
                : fmtWholeCurrency(
                    dripProjection.projectedEndCapitalDisplay,
                    runway.displayPrefix,
                  )}
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Passive-Income Milestone Tracker */}
      <div
        data-testid="income-milestone-strip"
        aria-label="Monthly Passive Income Milestone Tracker"
        className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="al-eyebrow">PASSIVE INCOME MILESTONE</div>
            <h3 className="text-xs font-bold text-[var(--al-on-surface)] sm:text-sm">
              Monthly Passive-Income Goal Ladder
            </h3>
          </div>

          <span
            data-testid="income-milestone-pct"
            className={cn(
              "inline-flex shrink-0 max-w-full items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums whitespace-nowrap",
              milestoneProgress.isFunded
                ? "border-emerald-600/35 bg-emerald-50 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-950 dark:text-emerald-300"
                : "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
            )}
          >
            {milestoneProgress.isFunded
              ? "Milestone Funded"
              : `${milestoneProgress.actualPct.toFixed(1)}% funded`}
          </span>
        </div>

        {/* 4 Compact Milestone Tier Buttons */}
        <div
          role="group"
          aria-label="Monthly passive income milestone"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
        >
          {milestoneTiers.map((tier) => {
            const isActive = tier.id === activeMilestoneTier.id;
            return (
              <button
                key={tier.id}
                type="button"
                data-testid={`income-milestone-tier-${tier.id}`}
                data-active={isActive ? "true" : "false"}
                aria-pressed={isActive}
                onClick={() => handleSelectMilestoneTier(tier.id)}
                className={cn(
                  "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center justify-center rounded-full border px-2.5 py-1.5 text-left text-[11px] font-semibold leading-tight tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  isActive
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                )}
              >
                {hideMoney ? `${MONEY_MASK}/mo · ${tier.shortLabel}` : tier.label}
              </button>
            );
          })}
        </div>

        {/* Progress Bar + Concise Capital Gap Readout */}
        <div className="min-w-0 max-w-full space-y-2">
          <div
            data-testid="income-milestone-bar"
            role="progressbar"
            aria-label={`${activeMilestoneTier.shortLabel} passive income progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={milestoneProgress.barPct}
            className="h-2.5 w-full min-w-0 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          >
            <div
              data-testid="income-milestone-bar-fill"
              className={cn(
                "h-full rounded-full transition-[width] duration-300 ease-out",
                milestoneProgress.isFunded
                  ? "bg-emerald-600 dark:bg-emerald-400"
                  : "bg-[var(--al-gold)]",
              )}
              style={{ width: `${milestoneProgress.barPct}%` }}
            />
          </div>

          <p
            data-testid="income-milestone-gap"
            className="min-w-0 break-words font-mono text-[11px] leading-relaxed tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {milestoneGapReadout}
          </p>
        </div>
      </div>

      {/* Calm 1-Line Anti-FOMO Psychological Anchor */}
      <p
        data-testid="portfolio-income-anchor"
        className="min-w-0 break-words border-t border-[var(--al-outline)]/70 pt-3 text-xs italic leading-relaxed"
        style={{ color: "var(--al-on-surface-muted)" }}
      >
        Waiting for A+ pullbacks isn&apos;t wasted time — your dry powder earns
        steady monthly yield while protecting capital.
      </p>
    </section>
  );
}
