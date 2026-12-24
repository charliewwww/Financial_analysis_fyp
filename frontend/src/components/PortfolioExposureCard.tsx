"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  GitCompareArrows,
  NotebookPen,
  PieChart,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  DEFAULT_USD_HKD_FX,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import {
  savePersonalRiskProfile,
  usePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  downloadPortfolioHealthShareCardPng,
  type PortfolioHealthTopHolding,
} from "@/lib/share-card-export";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  sanitizeTickerNoteText,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export const SINGLE_STOCK_CAP_PCT = 30;
export const SINGLE_NAME_CAP_PRESETS = [20, 25, 30, 35] as const;
export const CASH_FLOOR_PRESETS = [10, 15, 20, 25] as const;
export type CashFloorPreset = (typeof CASH_FLOOR_PRESETS)[number];
export const DEFAULT_CASH_FLOOR_PCT: CashFloorPreset = 15;
export type CashBufferHealthStatus = "surplus" | "on_target" | "below_floor";

export interface PortfolioCashBufferSummary {
  targetCashFloorPct: number;
  currentCashPct: number;
  targetCashDisplay: number;
  deltaCashDisplay: number;
  deltaPct: number;
  status: CashBufferHealthStatus;
}

const MONEY_MASK = "••••";

export type ExposureBucketKey = "hkex" | "us" | "cash";
export type ExposureWeightMarketFilter = "all" | "hkex" | "us";
export type ExposureWeightSortMode = "largest" | "alpha" | "market";

export interface PortfolioExposureRowInput {
  ticker: string;
  currency: PortfolioCurrency;
  marketValueUsd: number;
  marketValueHkd: number;
  unrealizedPnlPct: number;
  stopPrice: number | null;
}

export interface RankedExposureHolding {
  ticker: string;
  market: "HKEX" | "US";
  currency: PortfolioCurrency;
  valueDisplay: number;
  weightOfTotalPct: number;
  weightOfInvestedPct: number;
  unrealizedPnlPct: number;
  hasStop: boolean;
  exceedsCap: boolean;
}

export type ExposureHoldingWeight = Pick<
  RankedExposureHolding,
  "ticker" | "market" | "weightOfTotalPct" | "exceedsCap"
> & {
  weightOfInvestedPct?: number;
};

export interface PortfolioExposureSummary {
  hkexValueDisplay: number;
  usValueDisplay: number;
  cashValueDisplay: number;
  investedValueDisplay: number;
  totalEquityDisplay: number;
  hkexPct: number;
  usPct: number;
  cashPct: number;
  hkexRatioPct: number;
  usRatioPct: number;
  cashRatioPct: number;
  hkexCount: number;
  usCount: number;
  hkexTickers: string[];
  usTickers: string[];
  rankedHoldings: RankedExposureHolding[];
  overCapHoldings: RankedExposureHolding[];
  maxHolding: RankedExposureHolding | null;
  singleStockCapPct: number;
  protectedCount: number;
  totalHoldingsCount: number;
  stopCoveragePct: number;
  compareTop2Href: string | null;
  top2Tickers: [string, string] | null;
  overnightShock5Display: number;
  overnightShock5Pct: number;
}

export interface PortfolioExposureCardProps {
  rows: readonly PortfolioExposureRowInput[];
  idleCashUsd: number;
  idleCashHkd: number;
  displayCurrency: PortfolioCurrency;
  fxRate: number;
  unrealizedPnlDisplay: number;
  unrealizedPnlPct: number;
  overnightShock5Display?: number;
  onSimulateTrim?: (ticker: string) => void;
}

const BUCKET_COLORS: Readonly<Record<ExposureBucketKey, string>> = {
  hkex: "#d4af37",
  us: "#38bdf8",
  cash: "#64748b",
};

const WEIGHT_PILL_ACTIVE_CLASS =
  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";
const WEIGHT_PILL_INACTIVE_CLASS =
  "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100";

const WEIGHT_SORT_OPTIONS: ReadonlyArray<{
  mode: ExposureWeightSortMode;
  label: string;
  testId: string;
}> = [
  { mode: "largest", label: "Largest", testId: "exposure-sort-largest" },
  { mode: "alpha", label: "A–Z", testId: "exposure-sort-alpha" },
  { mode: "market", label: "Market", testId: "exposure-sort-market" },
];

/**
 * Pure non-mutating filter & sort helper for single-name exposure weight chips.
 * Supports combining `overCapOnly`, dual-market filter (`all` / `hkex` / `us`),
 * and 3-lens sorting (`largest` / `alpha` / `market`).
 */
export function filterAndSortExposureHoldings<T extends ExposureHoldingWeight>(
  holdings: readonly T[],
  options?: {
    overCapOnly?: boolean;
    marketFilter?: ExposureWeightMarketFilter;
    sortBy?: ExposureWeightSortMode;
  },
): T[] {
  const overCapOnly = options?.overCapOnly === true;
  const marketFilter: ExposureWeightMarketFilter =
    options?.marketFilter ?? "all";
  const sortBy: ExposureWeightSortMode = options?.sortBy ?? "largest";

  const filtered = holdings.filter((holding) => {
    if (overCapOnly && !holding.exceedsCap) return false;
    if (marketFilter === "hkex" && holding.market !== "HKEX") return false;
    if (marketFilter === "us" && holding.market !== "US") return false;
    return true;
  });

  return filtered.sort((a, b) => {
    if (sortBy === "alpha") {
      return a.ticker.localeCompare(b.ticker);
    }

    if (sortBy === "market") {
      const marketRankA = a.market === "HKEX" ? 0 : 1;
      const marketRankB = b.market === "HKEX" ? 0 : 1;
      if (marketRankA !== marketRankB) {
        return marketRankA - marketRankB;
      }
    }

    const weightA = Number.isFinite(a.weightOfTotalPct)
      ? a.weightOfTotalPct
      : 0;
    const weightB = Number.isFinite(b.weightOfTotalPct)
      ? b.weightOfTotalPct
      : 0;
    if (weightB !== weightA) {
      return weightB - weightA;
    }
    return a.ticker.localeCompare(b.ticker);
  });
}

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

function fmtWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

/**
 * Pure Dry-Powder Cash Floor evaluator comparing idle cash against a target
 * cash floor percentage (`10%`, `15%`, `20%`, `25%`; default `15%`).
 * Classifies `|deltaPct| <= 0.5` as `"on_target"`, `> 0.5` as `"surplus"`,
 * and `< -0.5` as `"below_floor"`.
 */
export function computeCashBufferStatus({
  totalEquityDisplay,
  cashValueDisplay,
  targetCashFloorPct = DEFAULT_CASH_FLOOR_PCT,
}: {
  totalEquityDisplay: number;
  cashValueDisplay: number;
  targetCashFloorPct?: number;
}): PortfolioCashBufferSummary {
  const roundedTarget =
    typeof targetCashFloorPct === "number" &&
    Number.isFinite(targetCashFloorPct) &&
    targetCashFloorPct > 0 &&
    targetCashFloorPct <= 100
      ? Math.round(targetCashFloorPct)
      : DEFAULT_CASH_FLOOR_PCT;
  const target =
    roundedTarget > 0 ? roundedTarget : DEFAULT_CASH_FLOOR_PCT;

  const equity =
    typeof totalEquityDisplay === "number" &&
    Number.isFinite(totalEquityDisplay) &&
    totalEquityDisplay >= 0
      ? totalEquityDisplay
      : 0;
  const cash =
    typeof cashValueDisplay === "number" &&
    Number.isFinite(cashValueDisplay) &&
    cashValueDisplay >= 0
      ? cashValueDisplay
      : 0;

  if (equity <= 0) {
    return {
      targetCashFloorPct: target,
      currentCashPct: 0,
      targetCashDisplay: 0,
      deltaCashDisplay: 0,
      deltaPct: round1(-target),
      status: "below_floor",
    };
  }

  const currentCashPct = round1((cash / equity) * 100);
  const targetCashDisplay = round2((equity * target) / 100);
  const deltaCashDisplay = round2(cash - targetCashDisplay);
  const deltaPct = round1(currentCashPct - target);
  const status: CashBufferHealthStatus =
    Math.abs(deltaPct) <= 0.5
      ? "on_target"
      : deltaPct > 0.5
        ? "surplus"
        : "below_floor";

  return {
    targetCashFloorPct: target,
    currentCashPct,
    targetCashDisplay,
    deltaCashDisplay,
    deltaPct,
    status,
  };
}

function formatCashBufferStatusLabel({
  cashBuffer,
  cashValueDisplay,
  prefix,
  maskBalances,
}: {
  cashBuffer: PortfolioCashBufferSummary;
  cashValueDisplay: number;
  prefix: "$" | "HK$";
  maskBalances: boolean;
}): string {
  const safeCashValue =
    typeof cashValueDisplay === "number" &&
    Number.isFinite(cashValueDisplay) &&
    cashValueDisplay >= 0
      ? cashValueDisplay
      : 0;

  if (maskBalances) {
    if (cashBuffer.status === "surplus") {
      return `Surplus +${Math.abs(cashBuffer.deltaPct).toFixed(1)}% deployable (${cashBuffer.currentCashPct.toFixed(1)}% vs ${cashBuffer.targetCashFloorPct}% floor)`;
    }
    if (cashBuffer.status === "on_target") {
      return `On target (${cashBuffer.currentCashPct.toFixed(1)}% vs ${cashBuffer.targetCashFloorPct}% floor)`;
    }
    return `Shortfall -${Math.abs(cashBuffer.deltaPct).toFixed(1)}% below ${cashBuffer.targetCashFloorPct}% floor (${cashBuffer.currentCashPct.toFixed(1)}% cash)`;
  }

  if (cashBuffer.status === "surplus") {
    return `Surplus +${fmtWholeMoney(cashBuffer.deltaCashDisplay, prefix)} (+${Math.abs(cashBuffer.deltaPct).toFixed(1)}% above ${cashBuffer.targetCashFloorPct}% floor)`;
  }
  if (cashBuffer.status === "on_target") {
    return `On target (${fmtWholeMoney(safeCashValue, prefix)} · ${cashBuffer.currentCashPct.toFixed(1)}%)`;
  }
  return `Shortfall -${fmtWholeMoney(cashBuffer.deltaCashDisplay, prefix)} (-${Math.abs(cashBuffer.deltaPct).toFixed(1)}% below ${cashBuffer.targetCashFloorPct}% floor)`;
}

/**
 * Pure portfolio market/cash split, single-stock concentration guard (default >30% cap,
 * personalizable via `maxSingleNameCapPct`), stop protection coverage, and Top-2 comparison calculator.
 */
export function computePortfolioExposure({
  rows,
  idleCashUsd,
  idleCashHkd,
  displayCurrency,
  fxRate,
  overnightShock5Display,
  maxSingleNameCapPct = SINGLE_STOCK_CAP_PCT,
}: {
  rows: readonly PortfolioExposureRowInput[];
  idleCashUsd: number;
  idleCashHkd: number;
  displayCurrency: PortfolioCurrency;
  fxRate: number;
  overnightShock5Display?: number;
  maxSingleNameCapPct?: number;
}): PortfolioExposureSummary {
  const effectiveCapPct =
    typeof maxSingleNameCapPct === "number" &&
    Number.isFinite(maxSingleNameCapPct) &&
    maxSingleNameCapPct > 0
      ? Math.round(maxSingleNameCapPct)
      : SINGLE_STOCK_CAP_PCT;
  const safeFx =
    Number.isFinite(fxRate) && fxRate > 0 ? fxRate : DEFAULT_USD_HKD_FX;
  const safeUsdCash =
    Number.isFinite(idleCashUsd) && idleCashUsd > 0 ? idleCashUsd : 0;
  const safeHkdCash =
    Number.isFinite(idleCashHkd) && idleCashHkd > 0 ? idleCashHkd : 0;

  const isHkd = displayCurrency === "HKD";
  const cashValueDisplay = round2(
    isHkd
      ? safeHkdCash + safeUsdCash * safeFx
      : safeUsdCash + safeHkdCash / safeFx,
  );

  let hkexValueDisplay = 0;
  let usValueDisplay = 0;
  let hkexCount = 0;
  let usCount = 0;
  const hkexTickers: string[] = [];
  const usTickers: string[] = [];

  const normalizedRows: Array<{
    ticker: string;
    market: "HKEX" | "US";
    currency: PortfolioCurrency;
    valueDisplay: number;
    unrealizedPnlPct: number;
    hasStop: boolean;
  }> = [];

  for (const row of rows) {
    const ticker = row.ticker.trim().toUpperCase();
    if (!ticker) continue;
    const rawVal = isHkd ? row.marketValueHkd : row.marketValueUsd;
    const valueDisplay =
      typeof rawVal === "number" && Number.isFinite(rawVal) && rawVal > 0
        ? round2(rawVal)
        : 0;
    const isHk = row.currency === "HKD" || ticker.endsWith(".HK");
    const market: "HKEX" | "US" = isHk ? "HKEX" : "US";
    const hasStop =
      row.stopPrice != null &&
      Number.isFinite(row.stopPrice) &&
      row.stopPrice > 0;

    if (isHk) {
      hkexValueDisplay += valueDisplay;
      hkexCount += 1;
      hkexTickers.push(ticker);
    } else {
      usValueDisplay += valueDisplay;
      usCount += 1;
      usTickers.push(ticker);
    }

    normalizedRows.push({
      ticker,
      market,
      currency: row.currency,
      valueDisplay,
      unrealizedPnlPct: Number.isFinite(row.unrealizedPnlPct)
        ? round1(row.unrealizedPnlPct)
        : 0,
      hasStop,
    });
  }

  hkexValueDisplay = round2(hkexValueDisplay);
  usValueDisplay = round2(usValueDisplay);
  const investedValueDisplay = round2(hkexValueDisplay + usValueDisplay);
  const totalEquityDisplay = round2(investedValueDisplay + cashValueDisplay);

  const hkexRatioPct =
    totalEquityDisplay > 0 ? (hkexValueDisplay / totalEquityDisplay) * 100 : 0;
  const usRatioPct =
    totalEquityDisplay > 0 ? (usValueDisplay / totalEquityDisplay) * 100 : 0;
  const cashRatioPct =
    totalEquityDisplay > 0 ? (cashValueDisplay / totalEquityDisplay) * 100 : 0;

  const hkexPct = round1(hkexRatioPct);
  const usPct = round1(usRatioPct);
  const cashPct = round1(cashRatioPct);

  const rankedHoldings: RankedExposureHolding[] = normalizedRows
    .map((item) => {
      const weightOfTotalPct =
        totalEquityDisplay > 0
          ? round1((item.valueDisplay / totalEquityDisplay) * 100)
          : 0;
      const weightOfInvestedPct =
        investedValueDisplay > 0
          ? round1((item.valueDisplay / investedValueDisplay) * 100)
          : 0;
      return {
        ...item,
        weightOfTotalPct,
        weightOfInvestedPct,
        exceedsCap: weightOfTotalPct > effectiveCapPct,
      };
    })
    .sort((a, b) => {
      if (b.valueDisplay !== a.valueDisplay) {
        return b.valueDisplay - a.valueDisplay;
      }
      return a.ticker.localeCompare(b.ticker);
    });

  const overCapHoldings = rankedHoldings.filter((h) => h.exceedsCap);
  const maxHolding = rankedHoldings[0] ?? null;

  const totalHoldingsCount = rankedHoldings.length;
  const protectedCount = rankedHoldings.filter((h) => h.hasStop).length;
  const stopCoveragePct =
    totalHoldingsCount > 0
      ? Math.round((protectedCount / totalHoldingsCount) * 100)
      : 0;

  const top2Tickers: [string, string] | null =
    rankedHoldings.length >= 2
      ? [rankedHoldings[0].ticker, rankedHoldings[1].ticker]
      : null;
  const compareTop2Href = top2Tickers
    ? `/tickers?ticker=${encodeURIComponent(top2Tickers[0])}&compare=${encodeURIComponent(top2Tickers[1])}`
    : null;

  const effectiveShock5Display =
    typeof overnightShock5Display === "number" &&
    Number.isFinite(overnightShock5Display) &&
    overnightShock5Display >= 0
      ? round2(overnightShock5Display)
      : round2(investedValueDisplay * 0.05);
  const overnightShock5Pct =
    totalEquityDisplay > 0
      ? round1((effectiveShock5Display / totalEquityDisplay) * 100)
      : 0;

  return {
    hkexValueDisplay,
    usValueDisplay,
    cashValueDisplay,
    investedValueDisplay,
    totalEquityDisplay,
    hkexPct,
    usPct,
    cashPct,
    hkexRatioPct,
    usRatioPct,
    cashRatioPct,
    hkexCount,
    usCount,
    hkexTickers,
    usTickers,
    rankedHoldings,
    overCapHoldings,
    maxHolding,
    singleStockCapPct: effectiveCapPct,
    protectedCount,
    totalHoldingsCount,
    stopCoveragePct,
    compareTop2Href,
    top2Tickers,
    overnightShock5Display: effectiveShock5Display,
    overnightShock5Pct,
  };
}

export interface PortfolioExposureBriefParams {
  exposure: PortfolioExposureSummary;
  displayCurrency: PortfolioCurrency;
  maskBalances?: boolean;
  singleNameCapPct: number;
  fxRate: number;
  cashFloorPct?: number;
}

/**
 * Builds a crisp, institutional Markdown exposure & concentration brief.
 * Privacy-respecting by default (`maskBalances = true`): omits exact `$` / `HK$`
 * balances and prints `%` weights only (`Masked (% only)`). When `maskBalances`
 * is `false`, includes whole-number money amounts alongside `%` weights.
 */
export function buildPortfolioExposureBriefMarkdown({
  exposure,
  displayCurrency,
  maskBalances = true,
  singleNameCapPct,
  fxRate,
  cashFloorPct,
}: PortfolioExposureBriefParams): string {
  const effectiveCapPct =
    typeof singleNameCapPct === "number" &&
    Number.isFinite(singleNameCapPct) &&
    singleNameCapPct > 0
      ? Math.round(singleNameCapPct)
      : exposure.singleStockCapPct || SINGLE_STOCK_CAP_PCT;
  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;
  const prefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";

  const overCap = exposure.rankedHoldings.filter(
    (h) => h.weightOfTotalPct > effectiveCapPct,
  );

  const hkexCountLabel =
    exposure.hkexCount === 1
      ? "1 holding"
      : `${exposure.hkexCount} holdings`;
  const usCountLabel =
    exposure.usCount === 1 ? "1 holding" : `${exposure.usCount} holdings`;

  const lines: string[] = [
    "# MarketPulse Portfolio Exposure & Concentration Brief",
    "",
  ];

  if (maskBalances) {
    lines.push(
      `- Balances: Masked (% only) · Currency: ${displayCurrency} · FX: USD/HKD ${safeFx.toFixed(2)}`,
    );
  } else {
    lines.push(
      `- Balances: Full (${displayCurrency}) · Total Equity: ${fmtWholeMoney(exposure.totalEquityDisplay, prefix)} · Invested: ${fmtWholeMoney(exposure.investedValueDisplay, prefix)} · FX: USD/HKD ${safeFx.toFixed(2)}`,
    );
  }

  lines.push("", "## Market Split");
  if (maskBalances) {
    lines.push(
      `- HKEX Equity: ${exposure.hkexPct.toFixed(1)}% (${hkexCountLabel})`,
      `- US Equity: ${exposure.usPct.toFixed(1)}% (${usCountLabel})`,
      `- Idle Cash: ${exposure.cashPct.toFixed(1)}%`,
    );
  } else {
    lines.push(
      `- HKEX Equity: ${fmtWholeMoney(exposure.hkexValueDisplay, prefix)} (${exposure.hkexPct.toFixed(1)}% · ${hkexCountLabel})`,
      `- US Equity: ${fmtWholeMoney(exposure.usValueDisplay, prefix)} (${exposure.usPct.toFixed(1)}% · ${usCountLabel})`,
      `- Idle Cash: ${fmtWholeMoney(exposure.cashValueDisplay, prefix)} (${exposure.cashPct.toFixed(1)}%)`,
    );
  }
  if (cashFloorPct !== undefined) {
    const buf = computeCashBufferStatus({
      totalEquityDisplay: exposure.totalEquityDisplay,
      cashValueDisplay: exposure.cashValueDisplay,
      targetCashFloorPct: cashFloorPct,
    });
    const statusLabel = formatCashBufferStatusLabel({
      cashBuffer: buf,
      cashValueDisplay: exposure.cashValueDisplay,
      prefix,
      maskBalances,
    });
    lines.push(
      `- Dry-Powder Cash Floor (${buf.targetCashFloorPct}%): ${statusLabel}`,
    );
  }

  lines.push("", "## Concentration Guard");
  lines.push(`- Max single-name cap: ${effectiveCapPct}%`);
  if (overCap.length > 0) {
    const overCapList = overCap
      .map((h) => `${h.ticker} (${h.weightOfTotalPct.toFixed(1)}%)`)
      .join(", ");
    lines.push(`- Over-cap holdings: ${overCapList}`);
  } else {
    lines.push("- Status: Balanced — all holdings within cap");
  }

  lines.push("", "## Stop Protection Coverage");
  lines.push(
    `- ${exposure.protectedCount}/${exposure.totalHoldingsCount} holdings protected (${exposure.stopCoveragePct}%)`,
  );
  if (maskBalances) {
    lines.push(
      `- Overnight -5% Equity Shock: -${exposure.overnightShock5Pct.toFixed(1)}% of total equity`,
    );
  } else {
    lines.push(
      `- Overnight -5% Equity Shock: -${fmtWholeMoney(exposure.overnightShock5Display, prefix)} (-${exposure.overnightShock5Pct.toFixed(1)}% of total equity)`,
    );
  }

  lines.push("", "## Single-Name Weight Ledger");
  if (exposure.rankedHoldings.length === 0) {
    lines.push("_No holdings recorded._");
  } else if (maskBalances) {
    lines.push(
      "| Holding | Market | % of Total | % of Invested | Stop | Status |",
      "| --- | --- | ---: | ---: | --- | --- |",
    );
    for (const holding of exposure.rankedHoldings) {
      const isOverCap = holding.weightOfTotalPct > effectiveCapPct;
      const stopLabel = holding.hasStop ? "Protected" : "Unprotected";
      const statusLabel = isOverCap ? "OVER CAP" : "Within cap";
      lines.push(
        `| ${holding.ticker} | ${holding.market} | ${holding.weightOfTotalPct.toFixed(1)}% | ${holding.weightOfInvestedPct.toFixed(1)}% | ${stopLabel} | ${statusLabel} |`,
      );
    }
  } else {
    lines.push(
      "| Holding | Market | Value | % of Total | % of Invested | Stop | Status |",
      "| --- | --- | ---: | ---: | ---: | --- | --- |",
    );
    for (const holding of exposure.rankedHoldings) {
      const isOverCap = holding.weightOfTotalPct > effectiveCapPct;
      const stopLabel = holding.hasStop ? "Protected" : "Unprotected";
      const statusLabel = isOverCap ? "OVER CAP" : "Within cap";
      lines.push(
        `| ${holding.ticker} | ${holding.market} | ${fmtWholeMoney(holding.valueDisplay, prefix)} | ${holding.weightOfTotalPct.toFixed(1)}% | ${holding.weightOfInvestedPct.toFixed(1)}% | ${stopLabel} | ${statusLabel} |`,
      );
    }
  }

  lines.push(
    "",
    "> Not financial advice. Generated by MarketPulse for research & educational use.",
  );

  return lines.join("\n");
}

/**
 * Builds a concise, privacy-safe single-line note for `exposure.maxHolding`
 * strictly capped at `TICKER_NOTE_MAX_LENGTH` (200 chars) with clean `…`
 * truncation. Contains ZERO raw dollar/HK$ balances regardless of whether
 * `Hide $` is active.
 */
export function buildPortfolioExposureNoteSummary(
  exposure: PortfolioExposureSummary,
): string {
  const top = exposure.maxHolding;
  if (!top) return "";

  const ticker = top.ticker
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  if (!ticker) return "";

  const weightPct = Number.isFinite(top.weightOfTotalPct)
    ? round1(Math.max(0, top.weightOfTotalPct))
    : 0;
  const capPct =
    typeof exposure.singleStockCapPct === "number" &&
    Number.isFinite(exposure.singleStockCapPct) &&
    exposure.singleStockCapPct > 0
      ? Math.round(exposure.singleStockCapPct)
      : SINGLE_STOCK_CAP_PCT;
  const capStatus = top.exceedsCap
    ? `>${capPct}% CAP · OVER CAP`
    : `≤${capPct}% cap · within cap`;

  const hkexSplit = Number.isFinite(exposure.hkexPct)
    ? Math.round(Math.max(0, exposure.hkexPct))
    : 0;
  const usSplit = Number.isFinite(exposure.usPct)
    ? Math.round(Math.max(0, exposure.usPct))
    : 0;
  const cashSplit = Number.isFinite(exposure.cashPct)
    ? Math.round(Math.max(0, exposure.cashPct))
    : 0;

  const protectedCount = Number.isFinite(exposure.protectedCount)
    ? Math.max(0, Math.round(exposure.protectedCount))
    : 0;
  const totalHoldingsCount = Number.isFinite(exposure.totalHoldingsCount)
    ? Math.max(0, Math.round(exposure.totalHoldingsCount))
    : 0;
  const stopStatus = top.hasStop ? `${ticker} protected` : `${ticker} NO STOP!`;

  const raw = `[Exposure] ${ticker} ${weightPct.toFixed(1)}% (${capStatus}) · Split HKEX ${hkexSplit}% / US ${usSplit}% / Cash ${cashSplit}% · Stops ${protectedCount}/${totalHoldingsCount} (${stopStatus})`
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

export function PortfolioExposureCard({
  rows,
  idleCashUsd,
  idleCashHkd,
  displayCurrency,
  fxRate,
  unrealizedPnlDisplay,
  unrealizedPnlPct,
  overnightShock5Display,
  onSimulateTrim,
}: PortfolioExposureCardProps) {
  const magneticBucketProps = useMagneticPointerProps<HTMLButtonElement>();
  const riskProfile = usePersonalRiskProfile();
  const singleNameCapPct = riskProfile.customized
    ? riskProfile.maxSingleNameCapPct
    : SINGLE_STOCK_CAP_PCT;

  // Privacy-safe by default: mask exact balances so users never accidentally leak $ amounts.
  const [maskBalances, setMaskBalances] = useState<boolean>(true);
  const [cashFloorPct, setCashFloorPct] = useState<CashFloorPreset>(
    DEFAULT_CASH_FLOOR_PCT,
  );
  const [overCapOnly, setOverCapOnly] = useState<boolean>(false);
  const [marketFilter, setMarketFilter] =
    useState<ExposureWeightMarketFilter>("all");
  const [sortMode, setSortMode] = useState<ExposureWeightSortMode>("largest");
  const [hoveredBucket, setHoveredBucket] = useState<ExposureBucketKey | null>(
    null,
  );
  const [pinnedBucket, setPinnedBucket] = useState<ExposureBucketKey | null>(
    null,
  );
  const [savedPng, setSavedPng] = useState<boolean>(false);
  const [copiedBrief, setCopiedBrief] = useState<boolean>(false);
  const [savedNoteScopeKey, setSavedNoteScopeKey] = useState<string | null>(
    null,
  );

  const savedTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const savedNoteTimerRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
      if (savedNoteTimerRef.current !== null) {
        window.clearTimeout(savedNoteTimerRef.current);
        savedNoteTimerRef.current = null;
      }
    };
  }, []);

  const exposure = useMemo(
    () =>
      computePortfolioExposure({
        rows,
        idleCashUsd,
        idleCashHkd,
        displayCurrency,
        fxRate,
        overnightShock5Display,
        maxSingleNameCapPct: singleNameCapPct,
      }),
    [
      rows,
      idleCashUsd,
      idleCashHkd,
      displayCurrency,
      fxRate,
      overnightShock5Display,
      singleNameCapPct,
    ],
  );

  const cashBuffer = useMemo(
    () =>
      computeCashBufferStatus({
        totalEquityDisplay: exposure.totalEquityDisplay,
        cashValueDisplay: exposure.cashValueDisplay,
        targetCashFloorPct: cashFloorPct,
      }),
    [exposure.totalEquityDisplay, exposure.cashValueDisplay, cashFloorPct],
  );

  // Purely derived so single-market portfolios or raised cap presets fall back cleanly with zero setState-in-effect.
  const hasBothMarkets = exposure.hkexCount > 0 && exposure.usCount > 0;
  const hasMultipleHoldings = exposure.rankedHoldings.length > 1;
  const effectiveMarketFilter: ExposureWeightMarketFilter = hasBothMarkets
    ? marketFilter
    : "all";
  const effectiveSortMode: ExposureWeightSortMode = hasMultipleHoldings
    ? sortMode
    : "largest";
  const effectiveOverCapOnly =
    overCapOnly && exposure.overCapHoldings.length > 0;
  const visibleHoldings = useMemo(
    () =>
      filterAndSortExposureHoldings(exposure.rankedHoldings, {
        overCapOnly: effectiveOverCapOnly,
        marketFilter: effectiveMarketFilter,
        sortBy: effectiveSortMode,
      }),
    [
      exposure.rankedHoldings,
      effectiveOverCapOnly,
      effectiveMarketFilter,
      effectiveSortMode,
    ],
  );

  if (rows.length === 0) return null;

  const displayPrefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";
  const cashBufferStatusText = formatCashBufferStatusLabel({
    cashBuffer,
    cashValueDisplay: exposure.cashValueDisplay,
    prefix: displayPrefix,
    maskBalances,
  });
  const activeBucket = hoveredBucket ?? pinnedBucket;
  const primaryOverCap = exposure.overCapHoldings[0] ?? null;
  // Scoped confirmation key so changing top holding or cap auto-resets without useEffect setState.
  const noteScopeKey = exposure.maxHolding
    ? `${exposure.maxHolding.ticker}:${exposure.singleStockCapPct}`
    : null;
  const isNoteSaved =
    noteScopeKey !== null && savedNoteScopeKey === noteScopeKey;

  function formatBucketMoney(
    value: number,
    prefix: "$" | "HK$" = displayPrefix,
  ): string {
    return maskBalances ? MONEY_MASK : fmtWholeMoney(value, prefix);
  }

  function handleToggleMask() {
    setMaskBalances((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleOverCapOnly() {
    setOverCapOnly((prev) => !(prev && exposure.overCapHoldings.length > 0));
    playDeskSound("tick");
  }

  function handleSelectMarketFilter(next: ExposureWeightMarketFilter) {
    if (next === effectiveMarketFilter) return;
    setMarketFilter(next);
    playDeskSound("tick");
  }

  function handleSelectSortMode(next: ExposureWeightSortMode) {
    if (next === effectiveSortMode) return;
    setSortMode(next);
    playDeskSound("tick");
  }

  function handleResetWeightFilters() {
    setOverCapOnly(false);
    setMarketFilter("all");
    playDeskSound("tick");
  }

  function handleSelectSingleNameCap(capPct: number) {
    savePersonalRiskProfile({ maxSingleNameCapPct: capPct });
    playDeskSound("tick");
  }

  function handleSelectCashFloor(pct: CashFloorPreset) {
    if (pct === cashFloorPct) return;
    setCashFloorPct(pct);
    playDeskSound("tick");
  }

  function handleTogglePinBucket(bucket: ExposureBucketKey) {
    setPinnedBucket((prev) => (prev === bucket ? null : bucket));
    playDeskSound("tick");
  }

  function handleSaveExposureNote() {
    if (!exposure.maxHolding || !noteScopeKey) return;
    const summary = buildPortfolioExposureNoteSummary(exposure);
    if (!summary) return;

    const saved = saveTickerNote(exposure.maxHolding.ticker, summary);
    if (!saved || !mountedRef.current) return;

    playDeskSound("complete");
    const capturedScopeKey = noteScopeKey;
    setSavedNoteScopeKey(capturedScopeKey);
    if (savedNoteTimerRef.current !== null) {
      window.clearTimeout(savedNoteTimerRef.current);
    }
    savedNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteScopeKey((prev) =>
          prev === capturedScopeKey ? null : prev,
        );
      }
      savedNoteTimerRef.current = null;
    }, 2000);
  }

  async function handleCopyExposureBrief() {
    const markdown = buildPortfolioExposureBriefMarkdown({
      exposure,
      displayCurrency,
      maskBalances,
      singleNameCapPct,
      fxRate,
      cashFloorPct,
    });
    const ok = await copyTextToClipboard(markdown);
    if (!mountedRef.current || !ok) return;

    playDeskSound("tick");
    setCopiedBrief(true);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedBrief(false);
      }
      copiedTimerRef.current = null;
    }, 2000);
  }

  function handleSimulateTrimClick(ticker: string) {
    playDeskSound("tick");
    if (typeof document !== "undefined") {
      const target = document.getElementById("portfolio-rebalance-card");
      if (target && typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    onSimulateTrim?.(ticker);
  }

  async function handleShareHealthCard() {
    playDeskSound("tick");

    const topHoldings: PortfolioHealthTopHolding[] = exposure.rankedHoldings
      .slice(0, 4)
      .map((item) => ({
        ticker: item.ticker,
        market: item.market,
        weightPct: item.weightOfTotalPct,
        pnlPct: item.unrealizedPnlPct,
        hasStop: item.hasStop,
      }));

    const ok = await downloadPortfolioHealthShareCardPng({
      displayCurrency,
      totalEquity: exposure.totalEquityDisplay,
      unrealizedPnl: unrealizedPnlDisplay,
      unrealizedPnlPct,
      hkexPct: exposure.hkexPct,
      usPct: exposure.usPct,
      cashPct: exposure.cashPct,
      protectedCount: exposure.protectedCount,
      totalHoldingsCount: exposure.totalHoldingsCount,
      overnightShock5Pct: -exposure.overnightShock5Pct,
      overnightShock5Amount: exposure.overnightShock5Display,
      topHoldings,
      maxSingleNameTicker: exposure.maxHolding?.ticker ?? null,
      maxSingleNamePct: exposure.maxHolding?.weightOfTotalPct ?? null,
      fxRate,
      maskBalances,
    });

    if (!mountedRef.current || !ok) return;

    setSavedPng(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedPng(false);
      }
      savedTimerRef.current = null;
    }, 2000);
  }

  const buckets: ReadonlyArray<{
    key: ExposureBucketKey;
    label: string;
    pct: number;
    ratioPct: number;
    valueDisplay: number;
    displayValue: string;
    color: string;
    subtext: string;
    detailText: string;
  }> = [
    {
      key: "hkex",
      label: "HKEX Equity",
      pct: exposure.hkexPct,
      ratioPct: exposure.hkexRatioPct,
      valueDisplay: exposure.hkexValueDisplay,
      displayValue: formatBucketMoney(exposure.hkexValueDisplay),
      color: BUCKET_COLORS.hkex,
      subtext:
        exposure.hkexCount === 1
          ? "1 HKEX holding"
          : `${exposure.hkexCount} HKEX holdings`,
      detailText:
        exposure.hkexCount > 0
          ? `HKEX Equity · ${formatBucketMoney(exposure.hkexValueDisplay)} (${exposure.hkexPct.toFixed(1)}%) · ${exposure.hkexTickers.join(", ")}`
          : `HKEX Equity · ${formatBucketMoney(0)} (0.0%) · No HKEX positions`,
    },
    {
      key: "us",
      label: "US Equity",
      pct: exposure.usPct,
      ratioPct: exposure.usRatioPct,
      valueDisplay: exposure.usValueDisplay,
      displayValue: formatBucketMoney(exposure.usValueDisplay),
      color: BUCKET_COLORS.us,
      subtext:
        exposure.usCount === 1
          ? "1 US holding"
          : `${exposure.usCount} US holdings`,
      detailText:
        exposure.usCount > 0
          ? `US Equity · ${formatBucketMoney(exposure.usValueDisplay)} (${exposure.usPct.toFixed(1)}%) · ${exposure.usTickers.join(", ")}`
          : `US Equity · ${formatBucketMoney(0)} (0.0%) · No US positions`,
    },
    {
      key: "cash",
      label: "Idle Cash",
      pct: exposure.cashPct,
      ratioPct: exposure.cashRatioPct,
      valueDisplay: exposure.cashValueDisplay,
      displayValue: formatBucketMoney(exposure.cashValueDisplay),
      color: BUCKET_COLORS.cash,
      subtext: "Dry powder buffer",
      detailText: `Idle Cash · ${formatBucketMoney(exposure.cashValueDisplay)} (${exposure.cashPct.toFixed(1)}%) · HKD ${formatBucketMoney(idleCashHkd, "HK$")} + USD ${formatBucketMoney(idleCashUsd, "$")}`,
    },
  ];

  const activeBucketObj =
    activeBucket != null
      ? buckets.find((bucket) => bucket.key === activeBucket) ?? null
      : null;

  const marketFilterOptions: ReadonlyArray<{
    value: ExposureWeightMarketFilter;
    label: string;
    testId: string;
  }> = [
    {
      value: "all",
      label: `All (${exposure.rankedHoldings.length})`,
      testId: "exposure-market-all",
    },
    {
      value: "hkex",
      label: `HKEX (${exposure.hkexCount})`,
      testId: "exposure-market-hkex",
    },
    {
      value: "us",
      label: `US (${exposure.usCount})`,
      testId: "exposure-market-us",
    },
  ];

  return (
    <section
      data-testid="portfolio-exposure-card"
      aria-label="Smart Portfolio Exposure and Concentration Guard"
      className="min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs space-y-4"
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
            <PieChart className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="al-eyebrow">Exposure &amp; Concentration Guard</div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
              Market Split &amp; Portfolio Health Snapshot
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              HKEX / US / Cash balance, {singleNameCapPct}% single-name guard, stop coverage, Markdown brief, and privacy-safe 1200×630 PNG export.
            </p>
          </div>
        </div>

        {/* Actions: Compare Top 2 + Privacy Toggle + Copy Brief + Share Health PNG */}
        <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {exposure.compareTop2Href && exposure.top2Tickers && (
            <Link
              href={exposure.compareTop2Href}
              data-testid="exposure-compare-top2-link"
              title={`Compare ${exposure.top2Tickers[0]} vs ${exposure.top2Tickers[1]}`}
              className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <GitCompareArrows
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Compare Top 2</span>
            </Link>
          )}

          <button
            type="button"
            data-testid="portfolio-share-mask-toggle"
            aria-pressed={maskBalances}
            data-active={maskBalances ? "true" : "false"}
            onClick={handleToggleMask}
            title={
              maskBalances
                ? "Privacy mask ON — hides exact dollar & HKD balances in bucket cards, copied brief, and shared PNG (% metrics only)"
                : "Privacy mask OFF — shows exact dollar & HKD balances in bucket cards, copied brief, and shared PNG"
            }
            className={cn(
              "inline-flex max-w-full cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              maskBalances
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
            )}
          >
            {maskBalances ? (
              <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Eye className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>Hide $ (% only)</span>
          </button>

          <button
            type="button"
            data-testid="exposure-copy-btn"
            onClick={() => void handleCopyExposureBrief()}
            title="Copy portfolio exposure & concentration brief as Markdown"
            aria-label={
              copiedBrief
                ? "Copied exposure brief as Markdown"
                : "Copy exposure brief as Markdown"
            }
            className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={
              copiedBrief
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : undefined
            }
          >
            {copiedBrief ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Brief</span>
              </>
            )}
          </button>

          {exposure.maxHolding && (
            <button
              type="button"
              data-testid="exposure-save-note-btn"
              data-saved={isNoteSaved ? "true" : "false"}
              onClick={handleSaveExposureNote}
              title={
                isNoteSaved
                  ? `Saved ${exposure.maxHolding.ticker} exposure summary to private ticker note`
                  : `Save privacy-safe ${exposure.maxHolding.ticker} exposure summary to private ticker note`
              }
              aria-label={
                isNoteSaved
                  ? `Saved ${exposure.maxHolding.ticker} exposure summary to private ticker note`
                  : `Save ${exposure.maxHolding.ticker} exposure summary to private ticker note`
              }
              className="al-chip-btn al-print-hide print:hidden max-w-full shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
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

          <button
            type="button"
            data-testid="portfolio-share-card-btn"
            onClick={() => void handleShareHealthCard()}
            className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={
              savedPng
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : undefined
            }
          >
            {savedPng ? (
              <span>✓ Saved PNG</span>
            ) : (
              <>
                <Share2
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Share Health</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Concentration Guard + Stop Protection Coverage Badges */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {primaryOverCap ? (
          <>
            <div
              data-testid="exposure-concentration-warning"
              role="status"
              className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: "var(--al-amber-bg)",
                color: "var(--al-amber-fg)",
                borderColor:
                  "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
              }}
            >
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                {primaryOverCap.ticker} {primaryOverCap.weightOfTotalPct.toFixed(1)}% · Above {singleNameCapPct}% single-name cap
                {exposure.overCapHoldings.length > 1
                  ? ` (+${exposure.overCapHoldings.length - 1} more)`
                  : ""}
              </span>
            </div>

            {onSimulateTrim && (
              <button
                type="button"
                data-testid="exposure-trim-sim-btn"
                title={`Simulate trimming ${primaryOverCap.ticker} in Position Rebalance Simulator`}
                onClick={() => handleSimulateTrimClick(primaryOverCap.ticker)}
                className="al-chip-btn al-print-hide print:hidden whitespace-nowrap px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                style={{
                  borderColor:
                    "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                  color: "var(--al-gold)",
                }}
              >
                <ArrowDownRight
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Trim Sim →</span>
              </button>
            )}
          </>
        ) : (
          <div
            data-testid="exposure-concentration-balanced"
            className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-1.5 text-xs font-semibold"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-green-fg)" }}
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">
              Balanced · Max single-name{" "}
              {(exposure.maxHolding?.weightOfTotalPct ?? 0).toFixed(1)}% (≤
              {singleNameCapPct}% cap)
            </span>
          </div>
        )}

        <div
          data-testid="exposure-stop-coverage"
          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)]"
        >
          {exposure.protectedCount === exposure.totalHoldingsCount ? (
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-green-fg)" }}
              aria-hidden="true"
            />
          ) : (
            <ShieldAlert
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-amber-fg)" }}
              aria-hidden="true"
            />
          )}
          <span>
            {exposure.protectedCount} / {exposure.totalHoldingsCount} holdings protected
          </span>
          <span style={{ color: "var(--al-on-surface-muted)" }}>
            ({exposure.stopCoveragePct}%)
          </span>
        </div>
      </div>

      {/* Market & Cash Split Allocation Ribbon */}
      <div className="space-y-2.5">
        <div
          data-testid="exposure-allocation-ribbon"
          role="img"
          aria-label={`Allocation split: HKEX ${exposure.hkexPct.toFixed(1)}%, US ${exposure.usPct.toFixed(1)}%, Idle Cash ${exposure.cashPct.toFixed(1)}%`}
          className="flex h-3.5 w-full overflow-hidden rounded-full border border-[var(--al-outline)] bg-slate-100 dark:bg-[#0f172a]"
        >
          {buckets.map((bucket) => {
            if (bucket.ratioPct <= 0) return null;
            const isActive = activeBucket === bucket.key;
            const isDimmed = activeBucket !== null && !isActive;
            return (
              <div
                key={`seg-${bucket.key}`}
                data-testid={`exposure-ribbon-segment-${bucket.key}`}
                style={{
                  width: `${bucket.ratioPct}%`,
                  backgroundColor: bucket.color,
                  opacity: isDimmed ? 0.35 : 1,
                }}
                onMouseEnter={() => setHoveredBucket(bucket.key)}
                onMouseLeave={() => setHoveredBucket(null)}
                onClick={() => handleTogglePinBucket(bucket.key)}
                className="h-full cursor-pointer transition-opacity duration-150"
                title={`${bucket.label}: ${bucket.pct.toFixed(1)}%`}
              />
            );
          })}
        </div>

        {/* 3 Interactive Bucket Cards with AnimatedNumber Percentages */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {buckets.map((bucket) => {
            const isActive = activeBucket === bucket.key;
            return (
              <button
                key={bucket.key}
                type="button"
                {...magneticBucketProps}
                data-testid={`exposure-bucket-${bucket.key}`}
                data-highlighted={isActive ? "true" : "false"}
                aria-pressed={pinnedBucket === bucket.key}
                onMouseEnter={() => setHoveredBucket(bucket.key)}
                onMouseLeave={() => setHoveredBucket(null)}
                onFocus={() => setHoveredBucket(bucket.key)}
                onBlur={() => setHoveredBucket(null)}
                onClick={() => handleTogglePinBucket(bucket.key)}
                className={cn(
                  "al-magnetic-card min-w-0 rounded-xl border bg-slate-50 dark:bg-[#1e293b] p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  isActive
                    ? "border-[var(--al-gold)]"
                    : "border-[var(--al-outline)]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--al-on-surface)]">
                    <span
                      aria-hidden="true"
                      className="inline-block size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: bucket.color }}
                    />
                    <span>{bucket.label}</span>
                  </span>
                  <span
                    data-testid={`exposure-pct-${bucket.key}`}
                    className="font-mono text-sm font-extrabold tabular-nums text-[var(--al-on-surface)]"
                  >
                    <AnimatedNumber
                      value={bucket.pct}
                      durationMs={160}
                      format={(val) => `${val.toFixed(1)}%`}
                    />
                  </span>
                </div>
                <div
                  className="mt-1 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <span>{bucket.subtext}</span>
                  <span
                    data-testid={`exposure-value-${bucket.key}`}
                    data-masked={maskBalances ? "true" : "false"}
                  >
                    {bucket.displayValue}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Interactive Bucket Breakdown Strip */}
        <div
          data-testid="exposure-bucket-detail"
          data-masked={maskBalances ? "true" : "false"}
          className="rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-2 font-mono text-[11px] tabular-nums text-[var(--al-on-surface)]"
        >
          {activeBucketObj ? (
            <span>{activeBucketObj.detailText}</span>
          ) : (
            <span style={{ color: "var(--al-on-surface-muted)" }}>
              Hover or focus a bucket to inspect breakdown · HKEX{" "}
              {exposure.hkexPct.toFixed(1)}% · US {exposure.usPct.toFixed(1)}% ·
              Cash {exposure.cashPct.toFixed(1)}%
            </span>
          )}
        </div>

        {/* Interactive Dry-Powder Cash Floor Strip */}
        <div
          data-testid="exposure-cash-buffer-strip"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-2"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <span
              className="font-mono text-[10px] font-semibold uppercase tracking-wide"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Dry-Powder Floor:
            </span>
            <div
              role="group"
              aria-label="Dry-powder cash floor presets"
              className="inline-flex max-w-full flex-wrap items-center gap-1"
            >
              {CASH_FLOOR_PRESETS.map((pct) => {
                const isActive = cashFloorPct === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    data-testid={`exposure-cash-floor-${pct}`}
                    aria-pressed={isActive}
                    onClick={() => handleSelectCashFloor(pct)}
                    className={cn(
                      "cursor-pointer select-none rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#0f172a] dark:text-slate-300 dark:hover:text-slate-100",
                    )}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>
          </div>

          <div
            data-testid="exposure-cash-buffer-status"
            data-status={cashBuffer.status}
            data-masked={maskBalances ? "true" : "false"}
            role="status"
            className={cn(
              "inline-flex min-w-0 max-w-full items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
              cashBuffer.status === "on_target"
                ? "border-[var(--al-outline)] bg-slate-100 text-slate-700 dark:bg-[#0f172a] dark:text-slate-200"
                : undefined,
            )}
            style={
              cashBuffer.status === "surplus"
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : cashBuffer.status === "below_floor"
                  ? {
                      backgroundColor: "var(--al-amber-bg)",
                      color: "var(--al-amber-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
                    }
                  : undefined
            }
          >
            {cashBufferStatusText}
          </div>
        </div>
      </div>

      {/* Single-Stock Weight Breakdown (% of Total & % of Invested Equity) */}
      <div className="min-w-0 max-w-full space-y-2">
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <span className="al-eyebrow">
              Single-Name Weights ({singleNameCapPct}% cap)
            </span>
            <div
              data-testid="exposure-cap-tuner"
              role="group"
              aria-label="Single-name concentration cap presets"
              className="al-print-hide print:hidden inline-flex max-w-full flex-wrap items-center gap-1"
            >
              <span
                className="mr-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Cap:
              </span>
              {SINGLE_NAME_CAP_PRESETS.map((pct) => {
                const isActive = singleNameCapPct === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    data-testid={`exposure-cap-preset-${pct}`}
                    aria-pressed={isActive}
                    onClick={() => handleSelectSingleNameCap(pct)}
                    className={cn(
                      "cursor-pointer select-none rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
                    )}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>
            {exposure.overCapHoldings.length > 0 && (
              <button
                type="button"
                data-testid="exposure-weights-overcap-filter"
                aria-pressed={effectiveOverCapOnly}
                data-active={effectiveOverCapOnly ? "true" : "false"}
                onClick={handleToggleOverCapOnly}
                title={
                  effectiveOverCapOnly
                    ? "Showing over-cap holdings only — click to show all holdings"
                    : "Filter single-name weights to over-cap holdings only"
                }
                className={cn(
                  "al-print-hide print:hidden inline-flex max-w-full cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  effectiveOverCapOnly
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
                )}
              >
                <span>
                  Over Cap Only ({exposure.overCapHoldings.length})
                </span>
              </button>
            )}
          </div>
          <span
            className="font-mono text-[11px]"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            % of total equity · % of invested equity
          </span>
        </div>

        {(hasBothMarkets || hasMultipleHoldings) && (
          <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            {hasBothMarkets && (
              <div
                data-testid="exposure-weights-market-filter"
                role="group"
                aria-label="Filter single-name weights by market"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1"
              >
                <span
                  className="mr-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Market:
                </span>
                {marketFilterOptions.map((option) => {
                  const isActive = effectiveMarketFilter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      data-testid={option.testId}
                      aria-pressed={isActive}
                      data-active={isActive ? "true" : "false"}
                      onClick={() => handleSelectMarketFilter(option.value)}
                      className={cn(
                        "cursor-pointer select-none whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                        isActive
                          ? WEIGHT_PILL_ACTIVE_CLASS
                          : WEIGHT_PILL_INACTIVE_CLASS,
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            )}

            {hasMultipleHoldings && (
              <div
                data-testid="exposure-weights-sort-bar"
                role="group"
                aria-label="Sort single-name weights"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1"
              >
                <span
                  className="mr-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Sort:
                </span>
                {WEIGHT_SORT_OPTIONS.map((option) => {
                  const isActive = effectiveSortMode === option.mode;
                  return (
                    <button
                      key={option.mode}
                      type="button"
                      data-testid={option.testId}
                      aria-pressed={isActive}
                      data-active={isActive ? "true" : "false"}
                      onClick={() => handleSelectSortMode(option.mode)}
                      className={cn(
                        "cursor-pointer select-none whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                        isActive
                          ? WEIGHT_PILL_ACTIVE_CLASS
                          : WEIGHT_PILL_INACTIVE_CLASS,
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div
          data-testid="exposure-holding-weights"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
        >
          {visibleHoldings.length === 0 && exposure.rankedHoldings.length > 0 ? (
            <div
              data-testid="exposure-weights-empty-filter"
              role="status"
              className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--al-outline)] bg-slate-50 px-3 py-2.5 text-xs text-slate-600 dark:bg-[#1e293b] dark:text-slate-300"
            >
              <span>No holdings match the active weight filters.</span>
              <button
                type="button"
                data-testid="exposure-weights-reset-btn"
                onClick={handleResetWeightFilters}
                className="al-print-hide print:hidden inline-flex shrink-0 cursor-pointer select-none items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fcf1d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312711]"
              >
                Reset filters
              </button>
            </div>
          ) : (
            visibleHoldings.map((holding) => (
              <div
                key={holding.ticker}
                data-testid={`exposure-weight-${holding.ticker}`}
                data-market={holding.market}
                data-over-cap={holding.exceedsCap ? "true" : "false"}
                className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border bg-slate-50 dark:bg-[#1e293b] px-2.5 py-1.5 font-mono text-[11px] tabular-nums"
                style={{
                  borderColor: holding.exceedsCap
                    ? "color-mix(in srgb, var(--al-amber-bold) 45%, transparent)"
                    : "var(--al-outline)",
                }}
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      holding.market === "HKEX"
                        ? BUCKET_COLORS.hkex
                        : BUCKET_COLORS.us,
                  }}
                />
                <strong className="font-bold text-[var(--al-on-surface)]">
                  {holding.ticker}
                </strong>
                <span
                  className="font-bold"
                  style={{
                    color: holding.exceedsCap
                      ? "var(--al-amber-fg)"
                      : "var(--al-on-surface)",
                  }}
                >
                  {holding.weightOfTotalPct.toFixed(1)}%
                </span>
                <span style={{ color: "var(--al-on-surface-muted)" }}>
                  ({holding.weightOfInvestedPct.toFixed(1)}% inv)
                </span>
                {holding.exceedsCap && (
                  <span
                    data-testid={`exposure-over-cap-badge-${holding.ticker}`}
                    className="rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: "var(--al-amber-bg)",
                      color: "var(--al-amber-fg)",
                    }}
                  >
                    OVER CAP
                  </span>
                )}
                {holding.exceedsCap && onSimulateTrim && (
                  <button
                    type="button"
                    data-testid={`exposure-trim-chip-${holding.ticker}`}
                    aria-label={`Simulate trimming ${holding.ticker}`}
                    title={`Simulate trimming ${holding.ticker} in Position Rebalance Simulator`}
                    onClick={() => handleSimulateTrimClick(holding.ticker)}
                    className="al-print-hide print:hidden inline-flex shrink-0 cursor-pointer select-none items-center rounded-full border border-[var(--al-gold)]/55 bg-[#fef9eb] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7c5a00] transition-colors hover:border-[var(--al-gold)] hover:bg-[#fcf1d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312711]"
                  >
                    Trim →
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
