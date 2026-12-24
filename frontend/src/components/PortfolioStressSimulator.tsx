"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  ImageDown,
  Layers,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  StickyNote,
  X,
  Zap,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Pill } from "@/components/primitives";
import { playDeskSound } from "@/lib/desk-audio";
import { roundToHkexTick } from "@/lib/hkex-ticks";
import { upsertSingleLevelAlert } from "@/lib/level-alerts-store";
import {
  DEFAULT_USD_HKD_FX,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import {
  downloadPortfolioStressShareCardPng,
  type PortfolioStressShareCardHolding,
} from "@/lib/share-card-export";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export interface PortfolioStressRowInput {
  ticker: string;
  currency: PortfolioCurrency;
  currencyPrefix: "$" | "HK$";
  shares: number;
  avgCost: number;
  spotPrice: number;
  stopPrice: number | null;
}

export interface PortfolioStressSimulatorProps {
  rows: readonly PortfolioStressRowInput[];
  idleCashUsd: number;
  idleCashHkd: number;
  displayCurrency: PortfolioCurrency;
  liveFxRate: number;
}

export interface BreachedStopItem {
  ticker: string;
  currencyPrefix: "$" | "HK$";
  stopPrice: number;
  stressedSpot: number;
  shockPct: number;
}

export interface NoStopItem {
  ticker: string;
  currencyPrefix: "$" | "HK$";
  stressedSpot: number;
}

export type HoldingStressStopStatus = "breached" | "safe" | "no_stop";

export interface HoldingStressBreakdownRow {
  ticker: string;
  market: "hk" | "us";
  localPrefix: "HK$" | "$";
  shares: number;
  baseSpot: number;
  stressedSpot: number;
  shockPct: number;
  baseValueDisplay: number;
  stressedValueDisplay: number;
  deltaDisplay: number;
  stopPrice: number | null;
  stopStatus: HoldingStressStopStatus;
}

export interface HoldingStressBreakdownInput {
  rows: readonly PortfolioStressRowInput[];
  displayCurrency: PortfolioCurrency;
  liveFxRate: number;
  simulatedFxRate: number;
  usShockPct: number;
  hkShockPct: number;
  idleCashUsd?: number;
  idleCashHkd?: number;
}

export interface PortfolioStressResult {
  baseEquityDisplay: number;
  stressedEquityDisplay: number;
  deltaDisplay: number;
  deltaPct: number;
  stressedUnrealizedPnlDisplay: number;
  stressedUnrealizedPnlPct: number;
  totalWithStops: number;
  breachedStops: BreachedStopItem[];
  noStopHoldings: NoStopItem[];
}

export interface ShockPreset {
  id: string;
  label: string;
  value: number;
}

export const SHOCK_PRESETS: readonly ShockPreset[] = [
  { id: "-10", label: "Crash -10%", value: -10 },
  { id: "-5", label: "Gap -5%", value: -5 },
  { id: "-3", label: "Dip -3%", value: -3 },
  { id: "0", label: "Flat 0%", value: 0 },
  { id: "5", label: "Rally +5%", value: 5 },
] as const;

export interface MacroStressScenario {
  id: "hk-tech" | "us-ai" | "fed-shock";
  label: string;
  subtitle: string;
  usShockPct: number;
  hkShockPct: number;
  fxRate: number;
}

export const MACRO_STRESS_SCENARIOS: readonly MacroStressScenario[] = [
  {
    id: "hk-tech",
    label: "HK Tech Selloff",
    subtitle: "US -3% · HKEX -10% · FX 7.84",
    usShockPct: -3,
    hkShockPct: -10,
    fxRate: 7.84,
  },
  {
    id: "us-ai",
    label: "US AI Correction",
    subtitle: "US -12% · HKEX -4% · FX 7.80",
    usShockPct: -12,
    hkShockPct: -4,
    fxRate: 7.8,
  },
  {
    id: "fed-shock",
    label: "Fed Hawkish Shock",
    subtitle: "US -8% · HKEX -8% · FX 7.85",
    usShockPct: -8,
    hkShockPct: -8,
    fxRate: 7.85,
  },
] as const;

export interface PortfolioStressMarkdownInput {
  result: PortfolioStressResult;
  displayCurrency: PortfolioCurrency;
  usShockPct: number;
  hkShockPct: number;
  liveFxRate: number;
  simulatedFxRate: number;
  activeScenario?: Pick<MacroStressScenario, "id" | "label" | "subtitle"> | null;
  now?: Date;
  hideMoney?: boolean;
}

const MIN_FX = 7.75;
const MAX_FX = 7.85;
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

function clampFx(rate: number): number {
  const safe = Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_USD_HKD_FX;
  return round2(Math.min(MAX_FX, Math.max(MIN_FX, safe)));
}

function toDisplayCurrency(
  amount: number,
  sourceCurrency: PortfolioCurrency,
  displayCurrency: PortfolioCurrency,
  fxRate: number,
): number {
  if (sourceCurrency === displayCurrency) return amount;
  if (displayCurrency === "HKD") {
    return amount * fxRate;
  }
  return amount / fxRate;
}

function fmtPrice(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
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

function fmtSignedWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const rounded = Math.round(value);
  if (rounded === 0) return `${prefix}0`;
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${prefix}${Math.abs(rounded).toLocaleString("en-US")}`;
}

function fmtSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const rounded = round1(value);
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function fmtShockLabel(pct: number): string {
  const rounded = round1(pct);
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function polarityColor(value: number): string {
  if (value > 0.005) return "var(--al-green-fg)";
  if (value < -0.005) return "var(--al-red-fg)";
  return "var(--al-on-surface-muted)";
}

function formatIsoDate(now?: Date): string {
  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  return safeDate.toISOString().slice(0, 10);
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function matchMacroStressScenario(
  usShockPct: number,
  hkShockPct: number,
  simulatedFxRate: number,
): MacroStressScenario | null {
  return (
    MACRO_STRESS_SCENARIOS.find(
      (scenario) =>
        Math.abs(usShockPct - scenario.usShockPct) < FLOAT_EPSILON &&
        Math.abs(hkShockPct - scenario.hkShockPct) < FLOAT_EPSILON &&
        Math.abs(simulatedFxRate - scenario.fxRate) < 0.004,
    ) ?? null
  );
}

/**
 * Pure Markdown risk memo generator for the active Portfolio Stress Lab scenario.
 */
export function buildPortfolioStressMarkdown(
  input: PortfolioStressMarkdownInput,
): string {
  const {
    result,
    displayCurrency,
    usShockPct,
    hkShockPct,
    liveFxRate,
    simulatedFxRate,
    activeScenario,
    now,
    hideMoney = false,
  } = input;

  const isoDate = formatIsoDate(now);
  const displayPrefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";
  const safeLiveFx =
    Number.isFinite(liveFxRate) && liveFxRate > 0
      ? liveFxRate
      : DEFAULT_USD_HKD_FX;
  const safeSimFx =
    Number.isFinite(simulatedFxRate) && simulatedFxRate > 0
      ? simulatedFxRate
      : safeLiveFx;
  const safeUsShock = Number.isFinite(usShockPct) ? usShockPct : 0;
  const safeHkShock = Number.isFinite(hkShockPct) ? hkShockPct : 0;

  const resolvedScenario =
    activeScenario !== undefined
      ? activeScenario
      : matchMacroStressScenario(safeUsShock, safeHkShock, safeSimFx);

  const isUnshocked =
    Math.abs(safeUsShock) < FLOAT_EPSILON &&
    Math.abs(safeHkShock) < FLOAT_EPSILON &&
    Math.abs(safeSimFx - safeLiveFx) <= 0.004;

  const scenarioLabel = resolvedScenario
    ? resolvedScenario.label
    : isUnshocked
      ? "Baseline (0.0%)"
      : "Custom Shock";

  const fxLine =
    Math.abs(safeSimFx - safeLiveFx) > 0.004
      ? `${safeSimFx.toFixed(2)} (live ${safeLiveFx.toFixed(2)})`
      : safeSimFx.toFixed(2);

  const lines: string[] = [
    `# MarketPulse Portfolio Stress Report (${isoDate})`,
    "",
    "## Active Shock Assumptions",
    `- **Scenario:** ${scenarioLabel}`,
    `- **US Equity Shock:** ${fmtShockLabel(safeUsShock)}`,
    `- **HKEX Equity Shock:** ${fmtShockLabel(safeHkShock)}`,
    `- **USD/HKD Rate:** ${fxLine}`,
    `- **Display Currency:** ${displayCurrency}`,
    "",
    "## Stressed Equity & Drawdown Delta",
    "| Metric | Value |",
    "| --- | ---: |",
    `| Base Equity | ${hideMoney ? "[Hidden]" : fmtWholeMoney(result.baseEquityDisplay, displayPrefix)} |`,
    `| Stressed Equity | ${hideMoney ? "[Hidden]" : fmtWholeMoney(result.stressedEquityDisplay, displayPrefix)} |`,
    `| Equity Delta | ${hideMoney ? `[Hidden] (${fmtSignedPct(result.deltaPct)})` : `${fmtSignedWholeMoney(result.deltaDisplay, displayPrefix)} (${fmtSignedPct(result.deltaPct)})`} |`,
    `| Stressed Unrealized P&L | ${hideMoney ? `[Hidden] (${fmtSignedPct(result.stressedUnrealizedPnlPct)})` : `${fmtSignedMoney(result.stressedUnrealizedPnlDisplay, displayPrefix)} (${fmtSignedPct(result.stressedUnrealizedPnlPct)})`} |`,
    `| Stops Breached | ${result.breachedStops.length} / ${result.totalWithStops} |`,
    "",
    "## Breached Stops",
  ];

  if (result.breachedStops.length > 0) {
    lines.push(
      "| Ticker | Stop Level | Stressed Spot | Shock |",
      "| --- | ---: | ---: | ---: |",
    );
    for (const item of result.breachedStops) {
      lines.push(
        `| ${escapeMarkdownCell(item.ticker)} | ${fmtPrice(item.stopPrice, item.currencyPrefix)} | ${fmtPrice(item.stressedSpot, item.currencyPrefix)} | ${fmtShockLabel(item.shockPct)} |`,
      );
    }
  } else if (result.totalWithStops > 0) {
    lines.push(
      `_No stops breached (0 / ${result.totalWithStops} protected holdings triggered)._`,
    );
  } else {
    lines.push("_No stop-loss levels configured across portfolio holdings._");
  }

  lines.push("", "## Unprotected Holdings (No Stop Set)");
  if (result.noStopHoldings.length > 0) {
    const count = result.noStopHoldings.length;
    lines.push(
      `> Warning: ${count} ${count === 1 ? "holding has" : "holdings have"} no stop-loss level configured.`,
      "",
    );
    for (const item of result.noStopHoldings) {
      lines.push(
        `- **${item.ticker}** — Stressed Spot ${fmtPrice(item.stressedSpot, item.currencyPrefix)} (no stop set)`,
      );
    }
  } else {
    lines.push("_All holdings are protected by configured stop-loss levels._");
  }

  return lines.join("\n");
}

/**
 * Pure portfolio shock & USD/HKD peg sensitivity calculator.
 */
export function computePortfolioStress({
  rows,
  idleCashUsd,
  idleCashHkd,
  displayCurrency,
  liveFxRate,
  simulatedFxRate,
  usShockPct,
  hkShockPct,
}: {
  rows: readonly PortfolioStressRowInput[];
  idleCashUsd: number;
  idleCashHkd: number;
  displayCurrency: PortfolioCurrency;
  liveFxRate: number;
  simulatedFxRate: number;
  usShockPct: number;
  hkShockPct: number;
}): PortfolioStressResult {
  const safeBaseFx =
    Number.isFinite(liveFxRate) && liveFxRate > 0
      ? liveFxRate
      : DEFAULT_USD_HKD_FX;
  const safeSimFx =
    Number.isFinite(simulatedFxRate) && simulatedFxRate > 0
      ? simulatedFxRate
      : safeBaseFx;

  const safeIdleUsd =
    Number.isFinite(idleCashUsd) && idleCashUsd > 0 ? idleCashUsd : 0;
  const safeIdleHkd =
    Number.isFinite(idleCashHkd) && idleCashHkd > 0 ? idleCashHkd : 0;

  let baseInvested = 0;
  let stressedInvested = 0;
  let stressedPnl = 0;
  let stressedCostBasis = 0;
  let totalWithStops = 0;

  const breachedStops: BreachedStopItem[] = [];
  const noStopHoldings: NoStopItem[] = [];

  for (const row of rows) {
    if (
      !Number.isFinite(row.shares) ||
      row.shares <= 0 ||
      !Number.isFinite(row.spotPrice) ||
      row.spotPrice <= 0
    ) {
      continue;
    }

    const shockPct = row.currency === "HKD" ? hkShockPct : usShockPct;
    const baseNative = row.shares * row.spotPrice;
    const stressedSpot = Math.max(0, round2(row.spotPrice * (1 + shockPct / 100)));
    const stressedNative = row.shares * stressedSpot;
    const costNative = row.shares * row.avgCost;
    const pnlNative = stressedNative - costNative;

    baseInvested += toDisplayCurrency(
      baseNative,
      row.currency,
      displayCurrency,
      safeBaseFx,
    );
    stressedInvested += toDisplayCurrency(
      stressedNative,
      row.currency,
      displayCurrency,
      safeSimFx,
    );
    stressedPnl += toDisplayCurrency(
      pnlNative,
      row.currency,
      displayCurrency,
      safeSimFx,
    );
    stressedCostBasis += toDisplayCurrency(
      costNative,
      row.currency,
      displayCurrency,
      safeSimFx,
    );

    if (
      row.stopPrice != null &&
      Number.isFinite(row.stopPrice) &&
      row.stopPrice > 0
    ) {
      totalWithStops += 1;
      if (stressedSpot <= row.stopPrice + FLOAT_EPSILON) {
        breachedStops.push({
          ticker: row.ticker,
          currencyPrefix: row.currencyPrefix,
          stopPrice: round2(row.stopPrice),
          stressedSpot,
          shockPct,
        });
      }
    } else {
      noStopHoldings.push({
        ticker: row.ticker,
        currencyPrefix: row.currencyPrefix,
        stressedSpot,
      });
    }
  }

  const baseCash =
    toDisplayCurrency(safeIdleUsd, "USD", displayCurrency, safeBaseFx) +
    toDisplayCurrency(safeIdleHkd, "HKD", displayCurrency, safeBaseFx);
  const stressedCash =
    toDisplayCurrency(safeIdleUsd, "USD", displayCurrency, safeSimFx) +
    toDisplayCurrency(safeIdleHkd, "HKD", displayCurrency, safeSimFx);

  const baseEquityDisplay = round2(baseInvested + baseCash);
  const stressedEquityDisplay = round2(stressedInvested + stressedCash);
  const deltaDisplay = round2(stressedEquityDisplay - baseEquityDisplay);
  const deltaPct =
    baseEquityDisplay > 0 ? round1((deltaDisplay / baseEquityDisplay) * 100) : 0;
  const stressedUnrealizedPnlDisplay = round2(stressedPnl);
  const stressedUnrealizedPnlPct =
    stressedCostBasis > 0
      ? round1((stressedUnrealizedPnlDisplay / stressedCostBasis) * 100)
      : 0;

  return {
    baseEquityDisplay,
    stressedEquityDisplay,
    deltaDisplay,
    deltaPct,
    stressedUnrealizedPnlDisplay,
    stressedUnrealizedPnlPct,
    totalWithStops,
    breachedStops,
    noStopHoldings,
  };
}

/**
 * Pure per-holding stress impact breakdown helper.
 * Computes stressed spot, display-currency cash delta, and stop breach status
 * for each valid holding, sorted worst-hit first (`deltaDisplay` ascending,
 * tie-breaking by `ticker` ascending).
 */
export function buildHoldingStressBreakdown({
  rows,
  displayCurrency,
  liveFxRate,
  simulatedFxRate,
  usShockPct,
  hkShockPct,
}: HoldingStressBreakdownInput): HoldingStressBreakdownRow[] {
  const safeBaseFx =
    Number.isFinite(liveFxRate) && liveFxRate > 0
      ? liveFxRate
      : DEFAULT_USD_HKD_FX;
  const safeSimFx =
    Number.isFinite(simulatedFxRate) && simulatedFxRate > 0
      ? simulatedFxRate
      : safeBaseFx;
  const safeUsShock = Number.isFinite(usShockPct) ? usShockPct : 0;
  const safeHkShock = Number.isFinite(hkShockPct) ? hkShockPct : 0;

  const breakdown: HoldingStressBreakdownRow[] = [];

  for (const row of rows) {
    const ticker = row.ticker.trim().toUpperCase();
    if (
      !ticker ||
      !Number.isFinite(row.shares) ||
      row.shares <= 0 ||
      !Number.isFinite(row.spotPrice) ||
      row.spotPrice <= 0
    ) {
      continue;
    }

    const isHk = row.currency === "HKD";
    const market: "hk" | "us" = isHk ? "hk" : "us";
    const localPrefix: "HK$" | "$" = isHk ? "HK$" : "$";
    const rawShockPct = isHk ? safeHkShock : safeUsShock;
    const shockPct = rawShockPct === 0 ? 0 : rawShockPct;

    const baseSpot = round2(row.spotPrice);
    const stressedSpot = Math.max(
      0,
      round2(row.spotPrice * (1 + shockPct / 100)),
    );

    const baseNative = row.shares * row.spotPrice;
    const stressedNative = row.shares * stressedSpot;

    const baseValueDisplay = round2(
      toDisplayCurrency(baseNative, row.currency, displayCurrency, safeBaseFx),
    );
    const stressedValueDisplay = round2(
      toDisplayCurrency(
        stressedNative,
        row.currency,
        displayCurrency,
        safeSimFx,
      ),
    );
    const deltaDisplay = round2(stressedValueDisplay - baseValueDisplay);

    const hasValidStop =
      row.stopPrice != null &&
      Number.isFinite(row.stopPrice) &&
      row.stopPrice > 0;
    const stopPrice = hasValidStop ? round2(row.stopPrice!) : null;
    const stopStatus: HoldingStressStopStatus =
      stopPrice === null
        ? "no_stop"
        : stressedSpot <= stopPrice + FLOAT_EPSILON
          ? "breached"
          : "safe";

    breakdown.push({
      ticker,
      market,
      localPrefix,
      shares: row.shares,
      baseSpot,
      stressedSpot,
      shockPct,
      baseValueDisplay,
      stressedValueDisplay,
      deltaDisplay,
      stopPrice,
      stopStatus,
    });
  }

  breakdown.sort((a, b) => {
    if (Math.abs(a.deltaDisplay - b.deltaDisplay) > FLOAT_EPSILON) {
      return a.deltaDisplay - b.deltaDisplay;
    }
    if (a.ticker < b.ticker) return -1;
    if (a.ticker > b.ticker) return 1;
    return 0;
  });

  return breakdown;
}

export type StressBreakdownSortMode = "worst_impact" | "stop_risk" | "alpha";

export type StressBreakdownMarketFilter = "all" | "hk" | "us";

export interface FilterAndSortStressBreakdownOptions {
  atRiskOnly?: boolean;
  sortBy?: StressBreakdownSortMode;
  market?: StressBreakdownMarketFilter;
  query?: string;
}

/**
 * Pure shock-to-stop cushion percentage calculator.
 * Returns `null` when `stopPrice` is missing/invalid or `stressedSpot` is invalid/negative.
 * Positive values indicate remaining buffer above stop before breach; `<= 0` indicates at or past stop.
 */
export function computeStopCushionPct(
  stressedSpot: number,
  stopPrice: number | null,
): number | null {
  if (
    stopPrice == null ||
    typeof stopPrice !== "number" ||
    !Number.isFinite(stopPrice) ||
    stopPrice <= 0 ||
    typeof stressedSpot !== "number" ||
    !Number.isFinite(stressedSpot) ||
    stressedSpot < 0
  ) {
    return null;
  }

  const cushion = round1(((stressedSpot - stopPrice) / stopPrice) * 100);
  return cushion === 0 ? 0 : cushion;
}

function formatStopCushionLabel(cushionPct: number): string {
  if (cushionPct > 0) return `+${cushionPct.toFixed(1)}% to stop`;
  if (cushionPct < 0) return `${cushionPct.toFixed(1)}% past stop`;
  return "0.0% at stop";
}

function matchesStressBreakdownQuery(
  ticker: string,
  normalizedQuery: string,
): boolean {
  const upperTicker = ticker.trim().toUpperCase();
  if (!normalizedQuery) return true;
  if (upperTicker.includes(normalizedQuery)) return true;

  const isHkTicker = upperTicker.endsWith(".HK");
  const strippedHkTicker = isHkTicker
    ? `${upperTicker.slice(0, -3).replace(/^0+/, "") || "0"}.HK`
    : null;

  if (strippedHkTicker && strippedHkTicker.includes(normalizedQuery)) {
    return true;
  }

  if (/^\d{1,4}$/.test(normalizedQuery)) {
    const padded = `${normalizedQuery.padStart(4, "0")}.HK`;
    if (upperTicker === padded) return true;
  }

  const hkNumericMatch = normalizedQuery.match(
    /^(?:HKEX:)?0*(\d{1,4})(?:\.HK)?$/,
  );
  if (hkNumericMatch) {
    const coreDigits = hkNumericMatch[1];
    const padded = `${coreDigits.padStart(4, "0")}.HK`;
    if (upperTicker === padded) return true;
    if (strippedHkTicker && strippedHkTicker === `${coreDigits}.HK`) {
      return true;
    }
  }

  return false;
}

const STOP_RISK_PRIORITY: Readonly<Record<HoldingStressStopStatus, number>> = {
  breached: 0,
  no_stop: 1,
  safe: 2,
};

const STRESS_BREAKDOWN_SORT_OPTIONS: readonly {
  mode: StressBreakdownSortMode;
  label: string;
}[] = [
  { mode: "worst_impact", label: "Worst Hit" },
  { mode: "stop_risk", label: "Stop Risk" },
  { mode: "alpha", label: "A–Z" },
] as const;

/**
 * Pure, non-mutating filter & 3-lens sort helper for Per-Holding Stress Impact
 * Breakdown rows. Composes dual-market (`all` / `hk` / `us`), `atRiskOnly`,
 * ticker search (including HKEX numeric shorthand), and sort lens. Always returns a fresh array.
 */
export function filterAndSortStressBreakdownRows(
  rows: readonly HoldingStressBreakdownRow[],
  options: FilterAndSortStressBreakdownOptions = {},
): HoldingStressBreakdownRow[] {
  const atRiskOnly = options.atRiskOnly === true;
  const sortBy: StressBreakdownSortMode = options.sortBy ?? "worst_impact";
  const market: StressBreakdownMarketFilter = options.market ?? "all";
  const normalizedQuery =
    typeof options.query === "string"
      ? options.query.trim().toUpperCase()
      : "";

  const next = rows.filter((row) => {
    if ((market === "hk" || market === "us") && row.market !== market) {
      return false;
    }
    if (
      atRiskOnly &&
      row.stopStatus !== "breached" &&
      row.stopStatus !== "no_stop"
    ) {
      return false;
    }
    if (
      normalizedQuery.length > 0 &&
      !matchesStressBreakdownQuery(row.ticker, normalizedQuery)
    ) {
      return false;
    }
    return true;
  });

  next.sort((a, b) => {
    if (sortBy === "alpha") {
      return a.ticker.localeCompare(b.ticker);
    }

    if (sortBy === "stop_risk") {
      const rankDiff =
        STOP_RISK_PRIORITY[a.stopStatus] - STOP_RISK_PRIORITY[b.stopStatus];
      if (rankDiff !== 0) return rankDiff;
      if (Math.abs(a.deltaDisplay - b.deltaDisplay) > FLOAT_EPSILON) {
        return a.deltaDisplay - b.deltaDisplay;
      }
      return a.ticker.localeCompare(b.ticker);
    }

    if (Math.abs(a.deltaDisplay - b.deltaDisplay) > FLOAT_EPSILON) {
      return a.deltaDisplay - b.deltaDisplay;
    }
    if (Math.abs(a.shockPct - b.shockPct) > FLOAT_EPSILON) {
      return a.shockPct - b.shockPct;
    }
    return a.ticker.localeCompare(b.ticker);
  });

  return next;
}

export interface PortfolioStressNoteSummaryInput {
  scenarioLabel: string;
  worstHit: HoldingStressBreakdownRow;
  usShockPct: number;
  hkShockPct: number;
  simulatedFxRate: number;
  hideMoney?: boolean;
  displayPrefix?: "$" | "HK$";
}

/**
 * Pure 1-line stress summary builder for saving the worst-hit holding's active
 * scenario impact into the private per-ticker notebook (`ticker-notes-store`).
 * Strictly capped at `TICKER_NOTE_MAX_LENGTH` (200 chars) with clean `…` truncation.
 */
export function buildPortfolioStressNoteSummary(
  params: PortfolioStressNoteSummaryInput,
): string {
  const {
    scenarioLabel,
    worstHit,
    usShockPct,
    hkShockPct,
    simulatedFxRate,
    hideMoney = false,
    displayPrefix,
  } = params;

  const cleanScenario =
    typeof scenarioLabel === "string" && scenarioLabel.trim()
      ? scenarioLabel.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim()
      : "Custom Shock";

  const ticker = worstHit.ticker.trim().toUpperCase();
  const shockPct = Number.isFinite(worstHit.shockPct)
    ? worstHit.shockPct
    : worstHit.market === "hk"
      ? Number.isFinite(hkShockPct)
        ? hkShockPct
        : 0
      : Number.isFinite(usShockPct)
        ? usShockPct
        : 0;
  const safeFx =
    Number.isFinite(simulatedFxRate) && simulatedFxRate > 0
      ? simulatedFxRate
      : DEFAULT_USD_HKD_FX;

  const stopStatusLabel =
    worstHit.stopStatus === "breached"
      ? "Stop Breached"
      : worstHit.stopStatus === "safe"
        ? "Stop Safe"
        : "No Stop";

  const priceMove = `${fmtPrice(worstHit.baseSpot, worstHit.localPrefix)} → ${fmtPrice(worstHit.stressedSpot, worstHit.localPrefix)} (${fmtSignedPct(shockPct)})`;

  const segments: string[] = [
    `[Stress · ${cleanScenario}] ${ticker}`,
    priceMove,
  ];

  if (!hideMoney && displayPrefix) {
    segments.push(
      `Impact ${fmtSignedWholeMoney(worstHit.deltaDisplay, displayPrefix)}`,
    );
  }

  segments.push(`${stopStatusLabel} (FX ${safeFx.toFixed(2)})`);

  const rawSummary = segments.join(" · ").replace(/\s+/g, " ").trim();
  if (rawSummary.length <= TICKER_NOTE_MAX_LENGTH) {
    return rawSummary;
  }
  return `${rawSummary.slice(0, TICKER_NOTE_MAX_LENGTH - 1).trimEnd()}…`;
}

export function PortfolioStressSimulator({
  rows,
  idleCashUsd,
  idleCashHkd,
  displayCurrency,
  liveFxRate,
}: PortfolioStressSimulatorProps) {
  const defaultFx = clampFx(liveFxRate);

  const [unifiedShock, setUnifiedShock] = useState<number>(0);
  const [splitMode, setSplitMode] = useState<boolean>(false);
  const [usShock, setUsShock] = useState<number>(0);
  const [hkShock, setHkShock] = useState<number>(0);
  const [fxOverride, setFxOverride] = useState<number | null>(null);
  const [copiedReport, setCopiedReport] = useState<boolean>(false);
  const [maskBalances, setMaskBalances] = useState<boolean>(true);
  const [savedShareCard, setSavedShareCard] = useState<boolean>(false);
  const [showBreakdown, setShowBreakdown] = useState<boolean>(false);
  const [breakdownAtRiskOnly, setBreakdownAtRiskOnly] =
    useState<boolean>(false);
  const [breakdownSortBy, setBreakdownSortBy] =
    useState<StressBreakdownSortMode>("worst_impact");
  const [breakdownMarket, setBreakdownMarket] =
    useState<StressBreakdownMarketFilter>("all");
  const [breakdownQuery, setBreakdownQuery] = useState<string>("");
  const [armedUnprotectedCount, setArmedUnprotectedCount] = useState<
    number | null
  >(null);
  const [savedNoteTicker, setSavedNoteTicker] = useState<string | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armUnprotectedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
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
      if (shareTimerRef.current !== null) {
        clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
      }
      if (armUnprotectedTimerRef.current !== null) {
        clearTimeout(armUnprotectedTimerRef.current);
        armUnprotectedTimerRef.current = null;
      }
      if (saveNoteTimerRef.current !== null) {
        clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  const simulatedFx = fxOverride ?? defaultFx;
  const effectiveUsShock = splitMode ? usShock : unifiedShock;
  const effectiveHkShock = splitMode ? hkShock : unifiedShock;

  const activeMacroScenario = useMemo(
    () =>
      matchMacroStressScenario(
        effectiveUsShock,
        effectiveHkShock,
        simulatedFx,
      ),
    [effectiveUsShock, effectiveHkShock, simulatedFx],
  );

  const stress = useMemo(
    () =>
      computePortfolioStress({
        rows,
        idleCashUsd,
        idleCashHkd,
        displayCurrency,
        liveFxRate: defaultFx,
        simulatedFxRate: simulatedFx,
        usShockPct: effectiveUsShock,
        hkShockPct: effectiveHkShock,
      }),
    [
      rows,
      idleCashUsd,
      idleCashHkd,
      displayCurrency,
      defaultFx,
      simulatedFx,
      effectiveUsShock,
      effectiveHkShock,
    ],
  );

  const breakdownRows = useMemo(
    () =>
      buildHoldingStressBreakdown({
        rows,
        displayCurrency,
        liveFxRate: defaultFx,
        simulatedFxRate: simulatedFx,
        usShockPct: effectiveUsShock,
        hkShockPct: effectiveHkShock,
      }),
    [
      rows,
      displayCurrency,
      defaultFx,
      simulatedFx,
      effectiveUsShock,
      effectiveHkShock,
    ],
  );

  const atRiskCount = useMemo(
    () =>
      breakdownRows.reduce(
        (count, row) =>
          row.stopStatus === "breached" || row.stopStatus === "no_stop"
            ? count + 1
            : count,
        0,
      ),
    [breakdownRows],
  );
  const hkBreakdownCount = useMemo(
    () =>
      breakdownRows.reduce(
        (count, row) => (row.market === "hk" ? count + 1 : count),
        0,
      ),
    [breakdownRows],
  );
  const usBreakdownCount = useMemo(
    () =>
      breakdownRows.reduce(
        (count, row) => (row.market === "us" ? count + 1 : count),
        0,
      ),
    [breakdownRows],
  );
  const hasDualMarketBreakdown =
    hkBreakdownCount > 0 && usBreakdownCount > 0;
  const effectiveBreakdownMarket: StressBreakdownMarketFilter =
    hasDualMarketBreakdown ? breakdownMarket : "all";

  const showBreakdownSearch = breakdownRows.length >= 3;
  const effectiveBreakdownQuery = showBreakdownSearch ? breakdownQuery : "";

  const hasMixedRiskStatuses =
    atRiskCount > 0 && atRiskCount < breakdownRows.length;
  const effectiveAtRiskOnly = breakdownAtRiskOnly && hasMixedRiskStatuses;

  const hasActiveBreakdownFilter =
    effectiveAtRiskOnly ||
    effectiveBreakdownMarket !== "all" ||
    effectiveBreakdownQuery.trim().length > 0;

  const visibleBreakdownRows = useMemo(
    () =>
      filterAndSortStressBreakdownRows(breakdownRows, {
        atRiskOnly: effectiveAtRiskOnly,
        sortBy: breakdownSortBy,
        market: effectiveBreakdownMarket,
        query: effectiveBreakdownQuery,
      }),
    [
      breakdownRows,
      effectiveAtRiskOnly,
      breakdownSortBy,
      effectiveBreakdownMarket,
      effectiveBreakdownQuery,
    ],
  );

  if (rows.length === 0) return null;

  const displayPrefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";
  const isModified =
    Math.abs(effectiveUsShock) > FLOAT_EPSILON ||
    Math.abs(effectiveHkShock) > FLOAT_EPSILON ||
    Math.abs(simulatedFx - defaultFx) > 0.004;

  const activeScenarioLabel = activeMacroScenario
    ? activeMacroScenario.label
    : splitMode
      ? "Custom Split Shock"
      : isModified
        ? "Custom Shock"
        : "Baseline (0.0%)";

  const worstHitRow = breakdownRows[0] ?? null;

  const showResetButton =
    isModified ||
    stress.breachedStops.length > 0 ||
    stress.noStopHoldings.length > 0;

  function handlePresetClick(value: number) {
    setUnifiedShock(value);
    setUsShock(value);
    setHkShock(value);
    playDeskSound("tick");
  }

  function handleMacroScenarioClick(scenario: MacroStressScenario) {
    const midpoint =
      Math.round(((scenario.usShockPct + scenario.hkShockPct) / 2) * 2) / 2;
    setSplitMode(true);
    setUnifiedShock(midpoint);
    setUsShock(scenario.usShockPct);
    setHkShock(scenario.hkShockPct);
    setFxOverride(clampFx(scenario.fxRate));
    playDeskSound("tick");
  }

  function handleToggleSplitMode() {
    const next = !splitMode;
    setSplitMode(next);
    if (next) {
      setUsShock(unifiedShock);
      setHkShock(unifiedShock);
    } else {
      const midpoint = Math.round(((usShock + hkShock) / 2) * 2) / 2;
      setUnifiedShock(midpoint);
    }
    playDeskSound("tick");
  }

  function handleReset() {
    setUnifiedShock(0);
    setUsShock(0);
    setHkShock(0);
    setFxOverride(null);
    playDeskSound("tick");
  }

  async function handleCopyReport() {
    const markdown = buildPortfolioStressMarkdown({
      result: stress,
      displayCurrency,
      usShockPct: effectiveUsShock,
      hkShockPct: effectiveHkShock,
      liveFxRate: defaultFx,
      simulatedFxRate: simulatedFx,
      activeScenario: activeMacroScenario,
      hideMoney: maskBalances,
    });
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedReport(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedReport(false);
      }
      copyTimerRef.current = null;
    }, 2000);
  }

  function handleArmUnprotectedStops() {
    if (stress.noStopHoldings.length === 0) return;

    const seen = new Set<string>();
    let armedCount = 0;

    for (const item of stress.noStopHoldings) {
      const sym = item.ticker.trim().toUpperCase();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);

      const matchingRow = rows.find(
        (row) =>
          row.ticker.trim().toUpperCase() === sym &&
          Number.isFinite(row.shares) &&
          row.shares > 0 &&
          Number.isFinite(row.spotPrice) &&
          row.spotPrice > 0,
      );
      if (!matchingRow) continue;

      const baseSpot = matchingRow.spotPrice;
      const rawStop = baseSpot * 0.94;
      const isHk = sym.endsWith(".HK") || matchingRow.currency === "HKD";
      const stopPrice = isHk
        ? roundToHkexTick(rawStop, "down")
        : round2(rawStop);
      if (!(stopPrice > 0)) continue;

      const created = upsertSingleLevelAlert({
        id: `${sym}:stop`,
        ticker: sym,
        kind: "stop",
        label: "Hard Stop (-6%)",
        price: stopPrice,
        direction: "below",
        currencyPrefix: isHk ? "HK$" : "$",
        armedSpot: round2(baseSpot),
      });
      if (created) {
        armedCount += 1;
      }
    }

    if (armedCount === 0 || !mountedRef.current) return;
    playDeskSound("arm");
    setArmedUnprotectedCount(armedCount);
    if (armUnprotectedTimerRef.current !== null) {
      clearTimeout(armUnprotectedTimerRef.current);
    }
    armUnprotectedTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setArmedUnprotectedCount(null);
      }
      armUnprotectedTimerRef.current = null;
    }, 2000);
  }

  function handleSaveStressNote() {
    if (!worstHitRow) return;
    const summary = buildPortfolioStressNoteSummary({
      scenarioLabel: activeScenarioLabel,
      worstHit: worstHitRow,
      usShockPct: effectiveUsShock,
      hkShockPct: effectiveHkShock,
      simulatedFxRate: simulatedFx,
      hideMoney: maskBalances,
      displayPrefix,
    });
    const saved = saveTickerNote(worstHitRow.ticker, summary);
    if (!saved || !mountedRef.current) return;

    playDeskSound("complete");
    setSavedNoteTicker(worstHitRow.ticker);
    if (saveNoteTimerRef.current !== null) {
      clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteTicker(null);
      }
      saveNoteTimerRef.current = null;
    }, 2000);
  }

  function handleToggleShareMask() {
    setMaskBalances((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleBreakdown() {
    setShowBreakdown((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleBreakdownAtRisk() {
    setBreakdownAtRiskOnly((prev) => !prev);
    playDeskSound("tick");
  }

  function handleSelectBreakdownSort(mode: StressBreakdownSortMode) {
    if (mode === breakdownSortBy) return;
    setBreakdownSortBy(mode);
    playDeskSound("tick");
  }

  function handleSelectBreakdownMarket(market: StressBreakdownMarketFilter) {
    if (market === effectiveBreakdownMarket) return;
    setBreakdownMarket(market);
    playDeskSound("tick");
  }

  function handleClearBreakdownSearch() {
    if (breakdownQuery.length === 0) return;
    setBreakdownQuery("");
    playDeskSound("tick");
  }

  function handleResetBreakdownFilters() {
    setBreakdownMarket("all");
    setBreakdownAtRiskOnly(false);
    setBreakdownQuery("");
    playDeskSound("tick");
  }

  async function handleExportShareCard() {
    const scenarioLabel = activeScenarioLabel;
    const scenarioSlug = activeMacroScenario
      ? activeMacroScenario.id
      : splitMode
        ? "custom-split-shock"
        : isModified
          ? "custom-shock"
          : "baseline";

    const breachedTickerSet = new Set(
      stress.breachedStops.map((item) => item.ticker),
    );
    const noStopTickerSet = new Set(
      stress.noStopHoldings.map((item) => item.ticker),
    );

    const shareHoldings: PortfolioStressShareCardHolding[] = [
      ...stress.breachedStops.map((item) => ({
        ticker: item.ticker,
        market: (item.currencyPrefix === "HK$" ? "HKEX" : "US") as
          | "HKEX"
          | "US",
        shockPct: item.shockPct,
        status: "breached" as const,
      })),
      ...stress.noStopHoldings.map((item) => ({
        ticker: item.ticker,
        market: (item.currencyPrefix === "HK$" ? "HKEX" : "US") as
          | "HKEX"
          | "US",
        shockPct:
          item.currencyPrefix === "HK$" ? effectiveHkShock : effectiveUsShock,
        status: "no_stop" as const,
      })),
      ...rows
        .filter(
          (row) =>
            Number.isFinite(row.shares) &&
            row.shares > 0 &&
            Number.isFinite(row.spotPrice) &&
            row.spotPrice > 0 &&
            !breachedTickerSet.has(row.ticker) &&
            !noStopTickerSet.has(row.ticker),
        )
        .map((row) => ({
          ticker: row.ticker,
          market: (row.currency === "HKD" ? "HKEX" : "US") as "HKEX" | "US",
          shockPct: row.currency === "HKD" ? effectiveHkShock : effectiveUsShock,
          status: "safe" as const,
        })),
    ];

    const ok = await downloadPortfolioStressShareCardPng({
      scenarioLabel,
      scenarioSlug,
      displayCurrency,
      usShockPct: effectiveUsShock,
      hkShockPct: effectiveHkShock,
      fxRate: simulatedFx,
      liveFxRate: defaultFx,
      baseEquity: stress.baseEquityDisplay,
      stressedEquity: stress.stressedEquityDisplay,
      deltaAmount: stress.deltaDisplay,
      deltaPct: stress.deltaPct,
      stressedUnrealizedPnl: stress.stressedUnrealizedPnlDisplay,
      stressedUnrealizedPnlPct: stress.stressedUnrealizedPnlPct,
      breachedCount: stress.breachedStops.length,
      totalWithStops: stress.totalWithStops,
      noStopCount: stress.noStopHoldings.length,
      totalHoldingsCount:
        stress.totalWithStops + stress.noStopHoldings.length,
      holdings: shareHoldings,
      maskBalances,
    });

    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setSavedShareCard(true);
    if (shareTimerRef.current !== null) {
      clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedShareCard(false);
      }
      shareTimerRef.current = null;
    }, 2000);
  }

  return (
    <section
      data-testid="portfolio-stress-simulator"
      aria-label="Interactive Portfolio Stress-Test and FX Shock Simulator"
      className="al-print-hide print:hidden min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs space-y-4"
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
            <Activity className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="al-eyebrow">Live Risk Lab · 60fps Stress Test</div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
              Portfolio Shock &amp; USD/HKD Peg Simulator
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Drag equity shocks or USD/HKD peg levels to inspect live equity delta, P&amp;L, and breached stops.
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="portfolio-split-shock-toggle"
            data-active={splitMode ? "true" : "false"}
            aria-pressed={splitMode}
            onClick={handleToggleSplitMode}
            className="al-chip-btn shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          >
            <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{splitMode ? "Split US / HKEX: ON" : "Split US / HKEX"}</span>
          </button>

          <button
            type="button"
            data-testid="stress-copy-report-btn"
            onClick={() => void handleCopyReport()}
            title="Copy Portfolio Stress Report as Markdown"
            aria-label={
              copiedReport
                ? "Copied Portfolio Stress Report as Markdown"
                : "Copy Portfolio Stress Report as Markdown"
            }
            className="al-chip-btn al-print-hide print:hidden shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={
              copiedReport
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                  }
                : undefined
            }
          >
            {copiedReport ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied report</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Report</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="stress-share-mask-toggle"
            aria-pressed={maskBalances}
            onClick={handleToggleShareMask}
            title={
              maskBalances
                ? "Privacy mask ON — exact dollar balances hidden in Markdown Report, Per-Holding Breakdown, Saved Notes & Stress Card PNG"
                : "Privacy mask OFF — exact dollar balances shown in Markdown Report, Per-Holding Breakdown, Saved Notes & Stress Card PNG"
            }
            aria-label={
              maskBalances
                ? "Hide dollar balances on Stress Card PNG (active)"
                : "Hide dollar balances on Stress Card PNG (inactive)"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 max-w-full items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              maskBalances
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
            )}
          >
            {maskBalances ? (
              <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Eye className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>Hide $</span>
          </button>

          <button
            type="button"
            data-testid="stress-share-card-btn"
            onClick={() => void handleExportShareCard()}
            title="Export 1200×630 Retina Portfolio Stress-Test Survival Card PNG"
            aria-label={
              savedShareCard
                ? "Saved Portfolio Stress-Test Survival Card PNG"
                : "Export Portfolio Stress-Test Survival Card PNG"
            }
            className="al-chip-btn al-print-hide print:hidden shrink-0 max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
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
                <span>Saved PNG</span>
              </>
            ) : (
              <>
                <ImageDown className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Share PNG</span>
              </>
            )}
          </button>

          {showResetButton && (
            <button
              type="button"
              data-testid="portfolio-stress-reset-btn"
              onClick={handleReset}
              className="al-chip-btn shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
              <span>Reset to 0%</span>
            </button>
          )}
        </div>
      </div>

      {/* 5 Instant Real-World Shock Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SHOCK_PRESETS.map((preset) => {
          const isActive =
            Math.abs(effectiveUsShock - preset.value) < FLOAT_EPSILON &&
            Math.abs(effectiveHkShock - preset.value) < FLOAT_EPSILON;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`portfolio-shock-preset-${preset.id}`}
              data-active={isActive ? "true" : "false"}
              onClick={() => handlePresetClick(preset.value)}
              className="al-chip-btn shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* 3 One-Click HK/US Macro Crash Scenario Presets */}
      <div
        data-testid="stress-scenario-presets"
        role="group"
        aria-label="HK/US Macro Crash Scenarios"
        className="al-print-hide print:hidden min-w-0 max-w-full space-y-1.5"
      >
        <div className="flex items-center gap-1.5">
          <Zap
            className="size-3 shrink-0 text-[var(--al-gold)]"
            aria-hidden="true"
          />
          <span className="al-eyebrow">HK/US Macro Crash Scenarios</span>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-stretch gap-2">
          {MACRO_STRESS_SCENARIOS.map((scenario) => {
            const isActive = activeMacroScenario?.id === scenario.id;
            return (
              <button
                key={scenario.id}
                type="button"
                data-testid={`stress-scenario-${scenario.id}`}
                data-active={isActive ? "true" : "false"}
                aria-pressed={isActive}
                onClick={() => handleMacroScenarioClick(scenario)}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  isActive
                    ? "al-gold-gradient border-transparent"
                    : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/50",
                )}
              >
                <span className="text-xs font-bold leading-tight">
                  {scenario.label}
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] font-medium tabular-nums leading-tight",
                    isActive && "opacity-90",
                  )}
                  style={
                    isActive
                      ? undefined
                      : { color: "var(--al-on-surface-muted)" }
                  }
                >
                  {scenario.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sliders Grid */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Market Shock Slider(s) */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 space-y-3">
          {!splitMode ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="portfolio-shock-slider-input"
                  className="font-semibold text-[var(--al-on-surface)]"
                >
                  Market Equity Shock
                </label>
                <span
                  data-testid="portfolio-shock-readout"
                  className="font-mono text-xs font-extrabold tabular-nums"
                  style={{ color: polarityColor(unifiedShock) }}
                >
                  {fmtShockLabel(unifiedShock)}
                </span>
              </div>
              <input
                id="portfolio-shock-slider-input"
                type="range"
                data-testid="portfolio-shock-slider"
                min={-15}
                max={15}
                step={0.5}
                value={unifiedShock}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    setUnifiedShock(val);
                    setUsShock(val);
                    setHkShock(val);
                  }
                }}
                className="h-2 w-full cursor-pointer accent-[var(--al-gold)]"
              />
              <div
                className="flex justify-between font-mono text-[10px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                <span>-15%</span>
                <span>-5%</span>
                <span>0%</span>
                <span>+5%</span>
                <span>+15%</span>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* US Shock Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label
                    htmlFor="portfolio-us-shock-slider-input"
                    className="font-semibold text-[var(--al-on-surface)]"
                  >
                    US Shock %
                  </label>
                  <span
                    data-testid="portfolio-us-shock-readout"
                    className="font-mono text-xs font-extrabold tabular-nums"
                    style={{ color: polarityColor(usShock) }}
                  >
                    {fmtShockLabel(usShock)}
                  </span>
                </div>
                <input
                  id="portfolio-us-shock-slider-input"
                  type="range"
                  data-testid="portfolio-us-shock-slider"
                  min={-15}
                  max={15}
                  step={0.5}
                  value={usShock}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val)) setUsShock(val);
                  }}
                  className="h-2 w-full cursor-pointer accent-[var(--al-gold)]"
                />
              </div>

              {/* HKEX Shock Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label
                    htmlFor="portfolio-hk-shock-slider-input"
                    className="font-semibold text-[var(--al-on-surface)]"
                  >
                    HKEX Shock %
                  </label>
                  <span
                    data-testid="portfolio-hk-shock-readout"
                    className="font-mono text-xs font-extrabold tabular-nums"
                    style={{ color: polarityColor(hkShock) }}
                  >
                    {fmtShockLabel(hkShock)}
                  </span>
                </div>
                <input
                  id="portfolio-hk-shock-slider-input"
                  type="range"
                  data-testid="portfolio-hk-shock-slider"
                  min={-15}
                  max={15}
                  step={0.5}
                  value={hkShock}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val)) setHkShock(val);
                  }}
                  className="h-2 w-full cursor-pointer accent-[var(--al-gold)]"
                />
              </div>
            </div>
          )}
        </div>

        {/* USD/HKD Peg Sensitivity Slider */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label
              htmlFor="portfolio-fx-slider-input"
              className="font-semibold text-[var(--al-on-surface)]"
            >
              USD/HKD Peg Sensitivity
            </label>
            <span
              data-testid="portfolio-fx-readout"
              className="font-mono text-xs font-extrabold tabular-nums text-[var(--al-gold)]"
            >
              {simulatedFx.toFixed(2)}
              {Math.abs(simulatedFx - defaultFx) > 0.004 && (
                <span
                  className="ml-1.5 text-[10px] font-semibold"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  (live {defaultFx.toFixed(2)})
                </span>
              )}
            </span>
          </div>
          <input
            id="portfolio-fx-slider-input"
            type="range"
            data-testid="portfolio-fx-slider"
            min={MIN_FX}
            max={MAX_FX}
            step={0.01}
            value={simulatedFx}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (Number.isFinite(val)) {
                setFxOverride(clampFx(val));
              }
            }}
            className="h-2 w-full cursor-pointer accent-[var(--al-gold)]"
          />
          <div
            className="flex justify-between font-mono text-[10px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <span>7.75 Strong HKD</span>
            <span>7.80 Mid</span>
            <span>7.85 Weak HKD</span>
          </div>
        </div>
      </div>

      {/* Live AnimatedNumber Stressed Output Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Output 1: Stressed Equity Value */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="al-eyebrow">Stressed Equity Value</div>
          <div
            data-testid="portfolio-stress-equity"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
          >
            <AnimatedNumber
              value={stress.stressedEquityDisplay}
              durationMs={120}
              format={(val) => fmtWholeMoney(val, displayPrefix)}
            />
          </div>
          <div
            className="mt-1 font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Base {fmtWholeMoney(stress.baseEquityDisplay, displayPrefix)}
          </div>
        </div>

        {/* Output 2: Portfolio Shock Delta */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="al-eyebrow">Portfolio Shock Delta</div>
          <div
            data-testid="portfolio-stress-delta"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
            style={{ color: polarityColor(stress.deltaDisplay) }}
          >
            <AnimatedNumber
              value={stress.deltaDisplay}
              durationMs={120}
              format={(val) => fmtSignedWholeMoney(val, displayPrefix)}
            />
          </div>
          <div
            data-testid="portfolio-stress-delta-pct"
            className="mt-1 font-mono text-[11px] font-semibold tabular-nums"
            style={{ color: polarityColor(stress.deltaDisplay) }}
          >
            <AnimatedNumber
              value={stress.deltaPct}
              durationMs={120}
              format={(val) => fmtSignedPct(val)}
            />{" "}
            <span
              className="font-normal"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              equity impact
            </span>
          </div>
        </div>

        {/* Output 3: Stressed Unrealized P&L */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="al-eyebrow">Stressed Unrealized P&amp;L</div>
          <div
            data-testid="portfolio-stress-pnl"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
            style={{ color: polarityColor(stress.stressedUnrealizedPnlDisplay) }}
          >
            <AnimatedNumber
              value={stress.stressedUnrealizedPnlDisplay}
              durationMs={120}
              format={(val) => fmtSignedMoney(val, displayPrefix)}
            />
          </div>
          <div
            className="mt-1 font-mono text-[11px] font-semibold tabular-nums"
            style={{ color: polarityColor(stress.stressedUnrealizedPnlDisplay) }}
          >
            <AnimatedNumber
              value={stress.stressedUnrealizedPnlPct}
              durationMs={120}
              format={(val) => fmtSignedPct(val)}
            />{" "}
            <span
              className="font-normal"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              on cost
            </span>
          </div>
        </div>

        {/* Output 4: Stops Breached Counter */}
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="al-eyebrow">Stops Breached</span>
            {stress.breachedStops.length > 0 ? (
              <Pill variant="red">Alert</Pill>
            ) : (
              <Pill variant="green">Protected</Pill>
            )}
          </div>
          <div
            data-testid="portfolio-stress-stops-breached"
            className="mt-1.5 flex items-center gap-1.5 font-mono text-sm font-extrabold tabular-nums"
            style={{
              color:
                stress.breachedStops.length > 0
                  ? "var(--al-red-fg)"
                  : "var(--al-on-surface)",
            }}
          >
            {stress.breachedStops.length > 0 ? (
              <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck
                className="size-4 shrink-0"
                style={{ color: "var(--al-green-fg)" }}
                aria-hidden="true"
              />
            )}
            <span>
              {stress.breachedStops.length} / {stress.totalWithStops} stops breached
            </span>
          </div>
          <div
            className="mt-1 text-[11px]"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {stress.noStopHoldings.length > 0
              ? `${stress.noStopHoldings.length} without stop`
              : "All holdings covered by stops"}
          </div>
        </div>
      </div>

      {/* Breached / Unprotected Ticker Chips */}
      {(stress.breachedStops.length > 0 ||
        stress.noStopHoldings.length > 0 ||
        armedUnprotectedCount !== null) && (
        <div
          data-testid="portfolio-stress-stop-chips"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-2 pt-0.5"
        >
          {stress.breachedStops.map((item) => (
            <span
              key={`breach-${item.ticker}`}
              data-testid={`portfolio-stress-breach-${item.ticker}`}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums",
              )}
              style={{
                backgroundColor: "var(--al-red-bg)",
                color: "var(--al-red-fg)",
                borderColor:
                  "color-mix(in srgb, var(--al-bearish) 28%, transparent)",
              }}
            >
              <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
              <span>
                {item.ticker} breaches {fmtPrice(item.stopPrice, item.currencyPrefix)}
              </span>
            </span>
          ))}

          {stress.noStopHoldings.map((item) => (
            <span
              key={`nostop-${item.ticker}`}
              data-testid={`portfolio-stress-nostop-${item.ticker}`}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums"
              style={{
                backgroundColor: "var(--al-amber-bg)",
                color: "var(--al-amber-fg)",
                borderColor:
                  "color-mix(in srgb, var(--al-amber-bold) 28%, transparent)",
              }}
            >
              <span>{item.ticker} — no stop set</span>
            </span>
          ))}

          {(stress.noStopHoldings.length > 0 ||
            armedUnprotectedCount !== null) && (
            <button
              type="button"
              data-testid="stress-arm-unprotected-btn"
              onClick={handleArmUnprotectedStops}
              title="Arm protective -6% hard-stop alerts for all holdings without a stop-loss"
              aria-label={
                armedUnprotectedCount !== null
                  ? `Armed ${armedUnprotectedCount} protective hard-stop ${armedUnprotectedCount === 1 ? "alert" : "alerts"}`
                  : `Arm ${stress.noStopHoldings.length} missing protective ${stress.noStopHoldings.length === 1 ? "stop" : "stops"} at -6%`
              }
              className="al-chip-btn al-print-hide print:hidden shrink-0 max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={
                armedUnprotectedCount !== null
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {armedUnprotectedCount !== null ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Armed {armedUnprotectedCount}</span>
                </>
              ) : (
                <>
                  <Bell
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>
                    Arm {stress.noStopHoldings.length} Missing{" "}
                    {stress.noStopHoldings.length === 1 ? "Stop" : "Stops"}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Expandable Per-Holding Stress Impact Breakdown */}
      {breakdownRows.length > 0 && (
        <div className="al-print-hide print:hidden min-w-0 max-w-full space-y-2.5 pt-0.5">
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="stress-holding-breakdown-toggle"
                aria-expanded={showBreakdown}
                aria-controls="stress-holding-breakdown-table"
                onClick={handleToggleBreakdown}
                className={cn(
                  "al-print-hide print:hidden inline-flex shrink-0 max-w-full items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  showBreakdown
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                )}
              >
                <Layers className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Per-Holding Impact ({breakdownRows.length})</span>
                {showBreakdown ? (
                  <ChevronUp className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>

              {worstHitRow && (
                <button
                  type="button"
                  data-testid="stress-save-note-btn"
                  onClick={handleSaveStressNote}
                  title={`Save worst-hit stress summary for ${worstHitRow.ticker} to private ticker notebook`}
                  aria-label={
                    savedNoteTicker !== null
                      ? `Saved stress note for ${savedNoteTicker}`
                      : `Save worst-hit stress summary for ${worstHitRow.ticker} to private ticker note`
                  }
                  className="al-chip-btn al-print-hide print:hidden shrink-0 max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  style={
                    savedNoteTicker !== null
                      ? {
                          backgroundColor: "var(--al-green-bg)",
                          color: "var(--al-green-fg)",
                          borderColor:
                            "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                        }
                      : undefined
                  }
                >
                  {savedNoteTicker !== null ? (
                    <>
                      <Check className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>Saved {savedNoteTicker}</span>
                    </>
                  ) : (
                    <>
                      <StickyNote
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Save {worstHitRow.ticker} Note</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {showBreakdown && breakdownRows.length >= 2 && (
              <div
                data-testid="stress-breakdown-controls"
                className="al-print-hide print:hidden flex w-full min-w-0 max-w-full flex-col flex-wrap items-stretch gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center"
              >
                {showBreakdownSearch && (
                  <div className="relative w-full min-w-0 max-w-full sm:w-44">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      data-testid="stress-breakdown-search-input"
                      value={breakdownQuery}
                      onChange={(e) => setBreakdownQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape" && breakdownQuery.length > 0) {
                          e.preventDefault();
                          handleClearBreakdownSearch();
                        }
                      }}
                      placeholder="Filter ticker, 700…"
                      aria-label="Filter stress breakdown by ticker"
                      autoComplete="off"
                      spellCheck={false}
                      className={cn(
                        "h-7 w-full min-w-0 max-w-full rounded-lg border border-[var(--al-outline)] bg-slate-50 pl-7 text-xs font-medium text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] transition-colors focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/35 dark:bg-[#1e293b]",
                        breakdownQuery.length > 0 ? "pr-7" : "pr-2.5",
                      )}
                    />
                    {breakdownQuery.length > 0 && (
                      <button
                        type="button"
                        data-testid="stress-breakdown-search-clear"
                        aria-label="Clear stress breakdown ticker search"
                        onClick={handleClearBreakdownSearch}
                        className="absolute right-1 top-1/2 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-slate-700"
                      >
                        <X className="size-3 shrink-0" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}

                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                  {hasDualMarketBreakdown && (
                    <div
                      data-testid="stress-breakdown-market-filter"
                      role="group"
                      aria-label="Filter stress breakdown by market"
                      className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1"
                    >
                      {(
                        [
                          {
                            id: "all",
                            label: "All",
                            count: breakdownRows.length,
                          },
                          { id: "hk", label: "HKEX", count: hkBreakdownCount },
                          { id: "us", label: "US", count: usBreakdownCount },
                        ] as const
                      ).map((option) => {
                        const isActive =
                          effectiveBreakdownMarket === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            data-testid={`stress-breakdown-market-${option.id}`}
                            data-active={isActive ? "true" : "false"}
                            aria-pressed={isActive}
                            onClick={() =>
                              handleSelectBreakdownMarket(option.id)
                            }
                            className={cn(
                              "inline-flex shrink-0 max-w-full items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold tabular-nums whitespace-nowrap transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                              isActive
                                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
                            )}
                          >
                            {option.label} ({option.count})
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {hasMixedRiskStatuses && (
                    <button
                      type="button"
                      data-testid="stress-breakdown-atrisk-toggle"
                      aria-pressed={effectiveAtRiskOnly}
                      title="Filter breakdown to holdings with breached stops or no stop-loss configured"
                      onClick={handleToggleBreakdownAtRisk}
                      className={cn(
                        "inline-flex shrink-0 max-w-full items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                        effectiveAtRiskOnly
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
                      )}
                    >
                      <ShieldAlert
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span>At Risk ({atRiskCount})</span>
                    </button>
                  )}

                  {hasActiveBreakdownFilter && (
                    <span
                      data-testid="stress-breakdown-count"
                      className="font-mono text-[11px] font-medium tabular-nums"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Showing {visibleBreakdownRows.length} of{" "}
                      {breakdownRows.length}
                    </span>
                  )}

                  <div
                    data-testid="stress-breakdown-sort-group"
                    role="group"
                    aria-label="Sort per-holding stress impact"
                    className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1"
                  >
                    {STRESS_BREAKDOWN_SORT_OPTIONS.map((option) => {
                      const isActive = breakdownSortBy === option.mode;
                      return (
                        <button
                          key={option.mode}
                          type="button"
                          data-testid={`stress-breakdown-sort-${option.mode}`}
                          aria-pressed={isActive}
                          onClick={() => handleSelectBreakdownSort(option.mode)}
                          className={cn(
                            "inline-flex shrink-0 max-w-full items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                            isActive
                              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                              : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
                          )}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {showBreakdown && (
            <div
              id="stress-holding-breakdown-table"
              data-testid="stress-holding-breakdown-table"
              className="min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b]"
            >
              {visibleBreakdownRows.length === 0 ? (
                <div
                  data-testid="stress-breakdown-empty-state"
                  role="status"
                  className="flex min-w-0 max-w-full flex-col items-center justify-center gap-2.5 px-4 py-6 text-center"
                >
                  <p
                    className="min-w-0 max-w-full break-words text-xs font-medium"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    No holdings match your active breakdown filters.
                  </p>
                  <button
                    type="button"
                    data-testid="stress-breakdown-reset-filters-btn"
                    onClick={handleResetBreakdownFilters}
                    className="inline-flex shrink-0 max-w-full cursor-pointer select-none items-center gap-1.5 rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[#7c5a00] transition-colors hover:bg-[#fcf2d6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
                  >
                    <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
                    <span>Reset Filters</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Desktop Column Header */}
                  <div
                    aria-hidden="true"
                    className="hidden md:grid md:grid-cols-[minmax(0,1.25fr)_minmax(0,1.4fr)_minmax(0,1.25fr)_auto] items-center gap-3 border-b border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    <span>Holding</span>
                    <span>Spot → Stressed Price</span>
                    <span className="text-right">Impact Delta</span>
                    <span className="min-w-[110px] text-right">Stop Status</span>
                  </div>

                  {/* Responsive Holding Rows */}
                  <div className="divide-y divide-[var(--al-outline)]">
                    {visibleBreakdownRows.map((row) => {
                      const stopBadgeVariant =
                        row.stopStatus === "breached"
                          ? "red"
                          : row.stopStatus === "safe"
                            ? "green"
                            : "gray";
                      const stopBadgeLabel =
                        row.stopStatus === "breached"
                          ? "Breached"
                          : row.stopStatus === "safe"
                            ? "Safe"
                            : "No Stop";
                      const impactColor = polarityColor(
                        maskBalances ? row.shockPct : row.deltaDisplay,
                      );
                      const cushionPct =
                        row.stopStatus === "no_stop"
                          ? null
                          : computeStopCushionPct(
                              row.stressedSpot,
                              row.stopPrice,
                            );

                      return (
                        <div
                          key={row.ticker}
                          data-testid={`stress-holding-row-${row.ticker}`}
                          className="grid min-w-0 max-w-full grid-cols-1 gap-2 px-3.5 py-3 transition-colors hover:bg-white dark:hover:bg-[#161e2e] md:grid-cols-[minmax(0,1.25fr)_minmax(0,1.4fr)_minmax(0,1.25fr)_auto] md:items-center md:gap-3"
                        >
                          {/* Col 1: Clickable Ticker Badge + Share Count */}
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <Link
                              href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
                              data-testid={`stress-holding-link-${row.ticker}`}
                              className="inline-flex shrink-0 items-center rounded-md border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-2 py-0.5 font-mono text-xs font-extrabold tracking-tight text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                            >
                              {row.ticker}
                            </Link>
                            <span
                              className="font-mono text-[11px] font-medium tabular-nums"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {row.shares.toLocaleString("en-US")} sh
                            </span>
                          </div>

                          {/* Col 2: Spot → Stressed Price */}
                          <div className="flex min-w-0 items-center justify-between gap-2 md:block">
                            <span
                              className="shrink-0 text-[11px] font-medium md:hidden"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              Spot → Stressed
                            </span>
                            <span
                              data-testid={`stress-holding-price-${row.ticker}`}
                              className="min-w-0 truncate font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)]"
                            >
                              {fmtPrice(row.baseSpot, row.localPrefix)} →{" "}
                              {fmtPrice(row.stressedSpot, row.localPrefix)}
                            </span>
                          </div>

                          {/* Col 3: Impact Delta */}
                          <div className="flex min-w-0 items-center justify-between gap-2 md:justify-end">
                            <span
                              className="shrink-0 text-[11px] font-medium md:hidden"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              Impact Delta
                            </span>
                            <span
                              data-testid={`stress-holding-delta-${row.ticker}`}
                              data-masked={maskBalances ? "true" : "false"}
                              className="min-w-0 truncate font-mono text-xs font-bold tabular-nums md:text-right"
                              style={{ color: impactColor }}
                            >
                              {maskBalances
                                ? `•••• (${fmtSignedPct(row.shockPct)})`
                                : `${fmtSignedWholeMoney(row.deltaDisplay, displayPrefix)} (${fmtSignedPct(row.shockPct)})`}
                            </span>
                          </div>

                          {/* Col 4: Stop Status Badge + Shock-to-Stop Cushion */}
                          <div className="flex min-w-0 items-center justify-between gap-2 md:min-w-[110px] md:justify-end">
                            <span
                              className="shrink-0 text-[11px] font-medium md:hidden"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              Stop Status
                            </span>
                            <div className="flex min-w-0 flex-row items-center gap-1.5 md:flex-col md:items-end md:gap-0.5">
                              <Pill
                                variant={stopBadgeVariant}
                                data-testid={`stress-holding-stop-${row.ticker}`}
                                title={
                                  row.stopPrice != null
                                    ? `Stop level ${fmtPrice(row.stopPrice, row.localPrefix)}`
                                    : "No stop-loss configured"
                                }
                              >
                                {stopBadgeLabel}
                              </Pill>
                              {cushionPct !== null && (
                                <span
                                  data-testid={`stress-holding-cushion-${row.ticker}`}
                                  className="font-mono text-[10px] font-semibold leading-tight tabular-nums whitespace-nowrap"
                                  style={{
                                    color:
                                      cushionPct > 0
                                        ? "var(--al-green-fg)"
                                        : row.stopStatus === "breached" ||
                                            cushionPct < 0
                                          ? "var(--al-red-fg)"
                                          : "var(--al-amber-fg)",
                                  }}
                                >
                                  {formatStopCushionLabel(cushionPct)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
