"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  ImageDown,
  Receipt,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import type { PerformanceCall } from "@/lib/api";
import {
  computeTradeFeeEstimate,
  getBrokerFeeProfileLabel,
  resolveBrokerFeeProfile,
  type BrokerFeeProfileId,
} from "@/lib/broker-fees";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import {
  downloadPerformanceProofShareCardPng,
  formatHktDateStamp,
} from "@/lib/share-card-export";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

export type PositionSlicePct = 10 | 20 | 33;

export type SimCallSubset = "all" | "bullish" | "high_conviction";

export interface PaperEquitySimInput {
  calls: readonly PerformanceCall[];
  startingCapital: number;
  positionSlicePct: PositionSlicePct;
  includeFees: boolean;
  broker: BrokerFeeProfileId;
  market: "us" | "hk";
  subset?: SimCallSubset;
}

export interface PaperEquityCallExtremum {
  ticker: string;
  date: string;
  directionalReturnPct: number;
  pnlContribution: number;
}

export interface PaperEquityRiskMetrics {
  profitFactor: number | null;
  allWins: boolean;
  avgWinPct: number | null;
  avgLossPct: number | null;
  payoffRatio: number | null;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  bestCall: PaperEquityCallExtremum | null;
  worstCall: PaperEquityCallExtremum | null;
}

export interface PaperEquityReportMarkdownInput {
  result: PaperEquitySimResult;
  market: "us" | "hk";
  subset: SimCallSubset;
  positionSlicePct: PositionSlicePct;
  includeFees: boolean;
  brokerLabel: string;
  hideMoney?: boolean;
  riskMetrics?: PaperEquityRiskMetrics | null;
}

export interface SimulatedCallLedgerRow {
  id: number;
  ticker: string;
  date: string;
  direction: string;
  directionalReturnPct: number;
  pnlContribution: number;
  feeAmount: number;
  equityAfter: number;
  isWin: boolean;
}

export type SimulatedLedgerOutcomeFilter = "all" | "wins" | "losses";

export type SimulatedLedgerSortMode = "newest" | "best" | "worst";

export interface FilterAndSortSimulatedLedgerOptions {
  outcome?: SimulatedLedgerOutcomeFilter;
  sortBy?: SimulatedLedgerSortMode;
  query?: string;
}

export interface SimulatedLedgerMarkdownInput {
  rows: readonly SimulatedCallLedgerRow[];
  market: "us" | "hk";
  subset: SimCallSubset;
  positionSlicePct: PositionSlicePct;
  includeFees: boolean;
  brokerLabel: string;
  outcome?: SimulatedLedgerOutcomeFilter;
  sortBy?: SimulatedLedgerSortMode;
  query?: string;
  hideMoney?: boolean;
}

export interface PaperEquitySimResult {
  eligibleCount: number;
  winsCount: number;
  lossesCount: number;
  startingCapital: number;
  endingEquity: number;
  netReturnPct: number;
  netPnl: number;
  benchmarkEndingEquity: number | null;
  benchmarkReturnPct: number | null;
  alphaReturnPct: number | null;
  alphaPnl: number | null;
  totalEstFees: number;
  maxDrawdownPct: number;
}

export interface PerformanceEquitySimulatorProps {
  calls: readonly PerformanceCall[];
  market: "us" | "hk";
  className?: string;
}

type SimulatableCall = PerformanceCall & {
  return_pct?: number | null;
  benchmark_return_pct?: number | null;
  benchmark_return?: number | null;
  signal?: string | null;
  action?: string | null;
  date?: string | null;
  hit?: boolean | null;
};

interface NormalizedSimCall {
  index: number;
  id: number;
  ticker: string;
  direction: string;
  timestampMs: number;
  rawDate: string;
  directionalReturnPct: number;
  benchmarkReturnPct: number | null;
  isWin: boolean;
}

const MONEY_MASK = "••••";
const REPORT_HIDDEN_MONEY = "[Hidden]";
const LEDGER_PREVIEW_LIMIT = 12;

const UP_DIRECTIONS = new Set(["BULLISH", "BUY", "LONG"]);
const DOWN_DIRECTIONS = new Set(["BEARISH", "SELL", "SHORT", "AVOID"]);

const CAPITAL_PRESETS: Record<
  "us" | "hk",
  readonly { amount: number; label: string; testId: string }[]
> = {
  us: [
    { amount: 10_000, label: "$10k", testId: "perf-sim-cap-10000" },
    { amount: 25_000, label: "$25k", testId: "perf-sim-cap-25000" },
    { amount: 50_000, label: "$50k", testId: "perf-sim-cap-50000" },
  ],
  hk: [
    { amount: 100_000, label: "HK$100k", testId: "perf-sim-cap-100000" },
    { amount: 250_000, label: "HK$250k", testId: "perf-sim-cap-250000" },
    { amount: 500_000, label: "HK$500k", testId: "perf-sim-cap-500000" },
  ],
};

const SLICE_PRESETS: readonly PositionSlicePct[] = [10, 20, 33];

const SUBSET_OPTIONS: readonly {
  id: SimCallSubset;
  pillLabel: string;
  reportLabel: string;
}[] = [
  { id: "all", pillLabel: "All Calls", reportLabel: "All Directional" },
  { id: "bullish", pillLabel: "Bullish Only", reportLabel: "Bullish Only" },
  {
    id: "high_conviction",
    pillLabel: "High Conv ≥4",
    reportLabel: "High Conviction ≥4",
  },
];

const SUBSET_REPORT_LABELS: Record<SimCallSubset, string> = {
  all: "All Directional",
  bullish: "Bullish Only",
  high_conviction: "High Conviction ≥4",
};

const LEDGER_SORT_OPTIONS: readonly {
  id: SimulatedLedgerSortMode;
  label: string;
}[] = [
  { id: "newest", label: "Newest" },
  { id: "best", label: "Best %" },
  { id: "worst", label: "Worst %" },
];

const LEDGER_SORT_CAPTION_LABELS: Record<SimulatedLedgerSortMode, string> = {
  newest: "Newest first",
  best: "Best % first",
  worst: "Worst % first",
};

const LEDGER_OUTCOME_REPORT_LABELS: Record<
  SimulatedLedgerOutcomeFilter,
  string
> = {
  all: "All Outcomes",
  wins: "Wins Only",
  losses: "Losses Only",
};

function normalizeCallDirection(call: SimulatableCall): string {
  return String(call.direction ?? call.signal ?? call.action ?? "")
    .trim()
    .toUpperCase();
}

function isEligibleDirectionalCall(call: SimulatableCall): boolean {
  if (extractRawReturnPct(call) === null) return false;
  const label = normalizeCallDirection(call);
  return UP_DIRECTIONS.has(label) || DOWN_DIRECTIONS.has(label);
}

/**
 * Pure subset filter for the Paper-Equity Track Record Simulator.
 * - `"all"`: returns all calls unchanged.
 * - `"bullish"`: keeps calls whose normalized direction (`direction` / `signal` / `action`)
 *   is in `UP_DIRECTIONS` (`BULLISH`, `BUY`, `LONG`).
 * - `"high_conviction"`: keeps directional calls with numeric `conviction >= 4`.
 */
export function filterCallsForSubset(
  calls: readonly PerformanceCall[],
  subset: SimCallSubset,
): PerformanceCall[] {
  if (subset === "all") {
    return [...calls];
  }
  return calls.filter((rawCall) => {
    const call = rawCall as SimulatableCall;
    const direction = normalizeCallDirection(call);
    if (subset === "bullish") {
      return UP_DIRECTIONS.has(direction);
    }
    const isDirectional =
      UP_DIRECTIONS.has(direction) || DOWN_DIRECTIONS.has(direction);
    const conviction = call.conviction;
    return (
      isDirectional &&
      typeof conviction === "number" &&
      Number.isFinite(conviction) &&
      conviction >= 4
    );
  });
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const rounded =
    sign * (Math.round((Math.abs(value) + Number.EPSILON) * 10) / 10);
  return rounded === 0 ? 0 : rounded;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function extractRawReturnPct(call: SimulatableCall): number | null {
  if (typeof call.change_pct === "number" && Number.isFinite(call.change_pct)) {
    return call.change_pct;
  }
  if (typeof call.return_pct === "number" && Number.isFinite(call.return_pct)) {
    return call.return_pct;
  }
  return null;
}

function extractBenchmarkReturnPct(
  call: SimulatableCall,
  rawReturnPct: number,
): number | null {
  if (
    typeof call.benchmark_return_pct === "number" &&
    Number.isFinite(call.benchmark_return_pct)
  ) {
    return call.benchmark_return_pct;
  }
  if (
    typeof call.benchmark_return === "number" &&
    Number.isFinite(call.benchmark_return)
  ) {
    return call.benchmark_return;
  }
  if (
    typeof call.excess_return_pct === "number" &&
    Number.isFinite(call.excess_return_pct)
  ) {
    return rawReturnPct - call.excess_return_pct;
  }
  return null;
}

function parseTimestampMs(raw: string): number {
  if (!raw) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

interface PaperEquitySimulationCoreOutput {
  result: PaperEquitySimResult;
  ledger: SimulatedCallLedgerRow[];
}

function runPaperEquitySimulationCore(
  input: PaperEquitySimInput,
  subsetArg?: SimCallSubset,
): PaperEquitySimulationCoreOutput {
  const {
    calls,
    startingCapital,
    positionSlicePct,
    includeFees,
    broker,
    market,
  } = input;

  const activeSubset: SimCallSubset = subsetArg ?? input.subset ?? "all";
  const scopedCalls = filterCallsForSubset(calls, activeSubset);

  const safeStartingCapital =
    Number.isFinite(startingCapital) && startingCapital > 0
      ? startingCapital
      : 0;

  const eligible: NormalizedSimCall[] = [];

  for (let index = 0; index < scopedCalls.length; index += 1) {
    const call = scopedCalls[index] as SimulatableCall;
    const rawReturnPct = extractRawReturnPct(call);
    if (rawReturnPct === null) continue;

    const label = normalizeCallDirection(call);

    let directionalReturnPct: number;
    if (UP_DIRECTIONS.has(label)) {
      directionalReturnPct = rawReturnPct;
    } else if (DOWN_DIRECTIONS.has(label)) {
      directionalReturnPct = -rawReturnPct;
    } else {
      continue;
    }

    const rawDate = String(call.date ?? call.created_at ?? "").trim();
    const ticker = String(call.ticker ?? "").trim().toUpperCase() || "—";
    const isWin =
      typeof call.correct === "boolean"
        ? call.correct
        : typeof call.hit === "boolean"
          ? call.hit
          : directionalReturnPct > 0;

    eligible.push({
      index,
      id: typeof call.id === "number" && Number.isFinite(call.id) ? call.id : index,
      ticker,
      direction: label,
      timestampMs: parseTimestampMs(rawDate),
      rawDate,
      directionalReturnPct,
      benchmarkReturnPct: extractBenchmarkReturnPct(call, rawReturnPct),
      isWin,
    });
  }

  if (eligible.length === 0 || safeStartingCapital <= 0) {
    return {
      result: {
        eligibleCount: eligible.length,
        winsCount: eligible.filter((item) => item.isWin).length,
        lossesCount: eligible.filter((item) => !item.isWin).length,
        startingCapital: safeStartingCapital,
        endingEquity: safeStartingCapital,
        netReturnPct: 0,
        netPnl: 0,
        benchmarkEndingEquity: null,
        benchmarkReturnPct: null,
        alphaReturnPct: null,
        alphaPnl: null,
        totalEstFees: 0,
        maxDrawdownPct: 0,
      },
      ledger: [],
    };
  }

  // Chronological oldest-to-newest with deterministic tie-breakers
  eligible.sort((a, b) => {
    if (a.timestampMs !== b.timestampMs) {
      return a.timestampMs - b.timestampMs;
    }
    if (a.rawDate !== b.rawDate) {
      return a.rawDate.localeCompare(b.rawDate);
    }
    if (a.id !== b.id) {
      return a.id - b.id;
    }
    return a.index - b.index;
  });

  const sliceFraction = positionSlicePct / 100;
  const feeMarket: "HKEX" | "US" = market === "hk" ? "HKEX" : "US";

  let currentEquity = safeStartingCapital;
  let peakEquity = safeStartingCapital;
  let maxDrawdownPct = 0;
  let totalEstFees = 0;
  let winsCount = 0;
  let lossesCount = 0;

  let benchEquity = safeStartingCapital;
  let benchmarkCallsCount = 0;

  const ledger: SimulatedCallLedgerRow[] = [];

  for (const item of eligible) {
    if (item.isWin) {
      winsCount += 1;
    } else {
      lossesCount += 1;
    }

    const prevEquity = currentEquity;
    const sliceCapital = currentEquity * sliceFraction;
    const grossPnl = sliceCapital * (item.directionalReturnPct / 100);

    let roundTripFee = 0;
    if (includeFees && sliceCapital > 0) {
      const estShares = Math.max(1, Math.round(sliceCapital / 100));
      roundTripFee = computeTradeFeeEstimate({
        market: feeMarket,
        notional: sliceCapital,
        shares: estShares,
        broker,
        sideCount: 2,
      }).roundTripCost;
      totalEstFees += roundTripFee;
    }

    currentEquity = Math.max(0, currentEquity + grossPnl - roundTripFee);
    const netStepPnl = currentEquity - prevEquity;

    ledger.push({
      id: item.id,
      ticker: item.ticker,
      date: item.rawDate,
      direction: item.direction,
      directionalReturnPct: round2(item.directionalReturnPct),
      pnlContribution: round2(netStepPnl),
      feeAmount: round2(roundTripFee),
      equityAfter: round2(currentEquity),
      isWin: item.isWin,
    });

    if (currentEquity > peakEquity) {
      peakEquity = currentEquity;
    } else if (peakEquity > 0) {
      const ddPct = ((peakEquity - currentEquity) / peakEquity) * 100;
      if (ddPct > maxDrawdownPct) {
        maxDrawdownPct = ddPct;
      }
    }

    if (item.benchmarkReturnPct !== null) {
      const benchSlice = benchEquity * sliceFraction;
      benchEquity = Math.max(
        0,
        benchEquity + benchSlice * (item.benchmarkReturnPct / 100),
      );
      benchmarkCallsCount += 1;
    }
  }

  const endingEquity = round2(currentEquity);
  const netPnl = round2(endingEquity - safeStartingCapital);
  const netReturnPct = round2(
    ((currentEquity - safeStartingCapital) / safeStartingCapital) * 100,
  );
  const roundedFees = round2(totalEstFees);
  const roundedMaxDrawdown = round2(maxDrawdownPct);

  let benchmarkEndingEquity: number | null = null;
  let benchmarkReturnPct: number | null = null;
  let alphaReturnPct: number | null = null;
  let alphaPnl: number | null = null;

  if (benchmarkCallsCount > 0) {
    benchmarkEndingEquity = round2(benchEquity);
    benchmarkReturnPct = round2(
      ((benchEquity - safeStartingCapital) / safeStartingCapital) * 100,
    );
    alphaReturnPct = round2(netReturnPct - benchmarkReturnPct);
    alphaPnl = round2(endingEquity - benchmarkEndingEquity);
  }

  return {
    result: {
      eligibleCount: eligible.length,
      winsCount,
      lossesCount,
      startingCapital: safeStartingCapital,
      endingEquity,
      netReturnPct,
      netPnl,
      benchmarkEndingEquity,
      benchmarkReturnPct,
      alphaReturnPct,
      alphaPnl,
      totalEstFees: roundedFees,
      maxDrawdownPct: roundedMaxDrawdown,
    },
    ledger,
  };
}

/**
 * Pure paper-equity compounding simulator over resolved directional calls.
 * Matches backend `strategy_return` polarity: BULLISH/BUY/LONG earn +change_pct;
 * BEARISH/SELL/SHORT/AVOID earn -change_pct; neutral/hold/abstentions are excluded.
 */
export function computePaperEquitySimulation(
  input: PaperEquitySimInput,
  subsetArg?: SimCallSubset,
): PaperEquitySimResult {
  return runPaperEquitySimulationCore(input, subsetArg).result;
}

/**
 * Pure chronological per-call simulated audit ledger sharing the exact slice,
 * subset filtering, fee deduction, and compounding math of `computePaperEquitySimulation`.
 */
export function buildSimulatedCallLedger(
  input: PaperEquitySimInput,
  subsetArg?: SimCallSubset,
): SimulatedCallLedgerRow[] {
  return runPaperEquitySimulationCore(input, subsetArg).ledger;
}

function compareLedgerDateTickerDesc(
  a: SimulatedCallLedgerRow,
  b: SimulatedCallLedgerRow,
): number {
  const aMs = parseTimestampMs(a.date);
  const bMs = parseTimestampMs(b.date);
  if (aMs !== bMs) {
    return bMs > aMs ? 1 : -1;
  }
  if (a.date !== b.date) {
    return b.date.localeCompare(a.date);
  }
  if (a.ticker !== b.ticker) {
    return b.ticker.localeCompare(a.ticker);
  }
  return b.id - a.id;
}

function normalizeHkLedgerTicker(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;
  const match = cleaned.match(/^0*([1-9]\d{0,4})(?:\.HK)?$/);
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  if (!Number.isFinite(num) || num <= 0 || num > 99999) return null;
  const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
  return `${padded}.HK`;
}

function matchesSimulatedLedgerQuery(
  ticker: string,
  normalizedQuery: string,
  hkQueryTicker: string | null,
): boolean {
  const normalizedTicker = ticker.trim().toUpperCase();
  if (normalizedTicker.includes(normalizedQuery)) {
    return true;
  }
  if (hkQueryTicker && normalizedTicker.endsWith(".HK")) {
    const normalizedRowHk = normalizeHkLedgerTicker(normalizedTicker);
    if (normalizedRowHk === hkQueryTicker) {
      return true;
    }
  }
  return false;
}

/**
 * Pure outcome filter, ticker search (including HKEX numeric shorthand), and
 * 3-lens sort helper over chronological (oldest-to-newest) simulated call ledger
 * rows. Never mutates the input array.
 */
export function filterAndSortSimulatedLedgerRows(
  rows: readonly SimulatedCallLedgerRow[],
  options: FilterAndSortSimulatedLedgerOptions = {},
): SimulatedCallLedgerRow[] {
  const outcome: SimulatedLedgerOutcomeFilter = options.outcome ?? "all";
  const sortBy: SimulatedLedgerSortMode = options.sortBy ?? "newest";
  const normalizedQuery = (options.query ?? "").trim().toUpperCase();
  const hkQueryTicker = normalizedQuery
    ? normalizeHkLedgerTicker(normalizedQuery)
    : null;

  let filtered =
    outcome === "wins"
      ? rows.filter((row) => row.isWin === true)
      : outcome === "losses"
        ? rows.filter((row) => row.isWin === false)
        : [...rows];

  if (normalizedQuery) {
    filtered = filtered.filter((row) =>
      matchesSimulatedLedgerQuery(row.ticker, normalizedQuery, hkQueryTicker),
    );
  }

  if (sortBy === "newest") {
    return filtered.reverse();
  }

  return filtered.sort((a, b) => {
    const aRet = Number.isFinite(a.directionalReturnPct)
      ? a.directionalReturnPct
      : 0;
    const bRet = Number.isFinite(b.directionalReturnPct)
      ? b.directionalReturnPct
      : 0;
    if (aRet !== bRet) {
      return sortBy === "best" ? bRet - aRet : aRet - bRet;
    }

    const aPnl = Number.isFinite(a.pnlContribution) ? a.pnlContribution : 0;
    const bPnl = Number.isFinite(b.pnlContribution) ? b.pnlContribution : 0;
    if (aPnl !== bPnl) {
      return sortBy === "best" ? bPnl - aPnl : aPnl - bPnl;
    }

    return compareLedgerDateTickerDesc(a, b);
  });
}

/**
 * Pure institutional risk & streak diagnostics derived from a chronological
 * simulated call ledger (Profit Factor, Payoff Ratio, Win/Loss Streaks, and
 * Best/Worst directional calls).
 */
export function computePaperEquityRiskMetrics(
  ledger: readonly SimulatedCallLedgerRow[],
): PaperEquityRiskMetrics {
  if (ledger.length === 0) {
    return {
      profitFactor: null,
      allWins: false,
      avgWinPct: null,
      avgLossPct: null,
      payoffRatio: null,
      maxConsecutiveWins: 0,
      maxConsecutiveLosses: 0,
      bestCall: null,
      worstCall: null,
    };
  }

  let grossWinsPnl = 0;
  let grossLossesAbs = 0;

  let winReturnSum = 0;
  let winReturnCount = 0;
  let lossReturnSum = 0;
  let lossReturnCount = 0;

  let curWinStreak = 0;
  let curLossStreak = 0;
  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;

  let bestRow: SimulatedCallLedgerRow = ledger[0];
  let worstRow: SimulatedCallLedgerRow = ledger[0];

  for (const row of ledger) {
    const pnl = Number.isFinite(row.pnlContribution) ? row.pnlContribution : 0;
    if (pnl > 0) {
      grossWinsPnl += pnl;
    } else if (pnl < 0) {
      grossLossesAbs += Math.abs(pnl);
    }

    const ret = Number.isFinite(row.directionalReturnPct)
      ? row.directionalReturnPct
      : 0;

    if (row.isWin) {
      winReturnSum += ret;
      winReturnCount += 1;
      curWinStreak += 1;
      curLossStreak = 0;
      if (curWinStreak > maxConsecutiveWins) {
        maxConsecutiveWins = curWinStreak;
      }
    } else {
      lossReturnSum += ret;
      lossReturnCount += 1;
      curLossStreak += 1;
      curWinStreak = 0;
      if (curLossStreak > maxConsecutiveLosses) {
        maxConsecutiveLosses = curLossStreak;
      }
    }

    if (ret > bestRow.directionalReturnPct) {
      bestRow = row;
    }
    if (ret < worstRow.directionalReturnPct) {
      worstRow = row;
    }
  }

  const allWins = grossWinsPnl > 0 && grossLossesAbs === 0;
  const profitFactor =
    grossLossesAbs > 0 ? round2(grossWinsPnl / grossLossesAbs) : null;

  const avgWinPct =
    winReturnCount > 0 ? round1(winReturnSum / winReturnCount) : null;
  const avgLossPct =
    lossReturnCount > 0 ? round1(lossReturnSum / lossReturnCount) : null;

  const payoffRatio =
    avgWinPct !== null && avgLossPct !== null && avgLossPct !== 0
      ? round2(avgWinPct / Math.abs(avgLossPct))
      : null;

  const bestCall: PaperEquityCallExtremum = {
    ticker: bestRow.ticker,
    date: bestRow.date,
    directionalReturnPct: bestRow.directionalReturnPct,
    pnlContribution: bestRow.pnlContribution,
  };
  const worstCall: PaperEquityCallExtremum = {
    ticker: worstRow.ticker,
    date: worstRow.date,
    directionalReturnPct: worstRow.directionalReturnPct,
    pnlContribution: worstRow.pnlContribution,
  };

  return {
    profitFactor,
    allWins,
    avgWinPct,
    avgLossPct,
    payoffRatio,
    maxConsecutiveWins,
    maxConsecutiveLosses,
    bestCall,
    worstCall,
  };
}

function formatWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const rounded = Math.round(value);
  if (rounded < 0) {
    return `-${prefix}${Math.abs(rounded).toLocaleString("en-US")}`;
  }
  return `${prefix}${rounded.toLocaleString("en-US")}`;
}

function formatSignedWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const rounded = Math.round(value);
  if (rounded === 0) return `${prefix}0`;
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${prefix}${Math.abs(rounded).toLocaleString("en-US")}`;
}

function formatSignedLedgerMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value) || Math.abs(value) < 0.005) return `${prefix}0`;
  const sign = value > 0 ? "+" : "-";
  const abs = Math.abs(value);
  if (abs < 10) {
    return `${sign}${prefix}${abs.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${sign}${prefix}${Math.round(abs).toLocaleString("en-US")}`;
}

function formatLedgerDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  return trimmed;
}

function formatFeeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value) || value <= 0) return `${prefix}0`;
  if (value < 10) {
    return `${prefix}${value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${prefix}${Math.round(value).toLocaleString("en-US")}`;
}

function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function formatDrawdownPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const mag = Math.abs(Math.round((value + Number.EPSILON) * 10) / 10);
  if (mag === 0) return "0.0%";
  return `-${mag.toFixed(1)}%`;
}

function polarityColor(value: number | null): string {
  if (value == null || !Number.isFinite(value)) {
    return "var(--al-on-surface-muted)";
  }
  const rounded = Math.round(value * 10) / 10;
  if (rounded > 0) return "var(--al-green-fg)";
  if (rounded < 0) return "var(--al-red-fg)";
  return "var(--al-on-surface-muted)";
}

function profitFactorToneClass(metrics: PaperEquityRiskMetrics): string {
  if (
    metrics.allWins ||
    (metrics.profitFactor !== null && metrics.profitFactor >= 1.5)
  ) {
    return "text-emerald-700 dark:text-emerald-400";
  }
  if (metrics.profitFactor !== null && metrics.profitFactor >= 1.0) {
    return "text-[#9a6f00] dark:text-[#f5d57a]";
  }
  if (metrics.profitFactor !== null) {
    return "text-rose-700 dark:text-rose-400";
  }
  return "text-[var(--al-on-surface-muted)]";
}

function payoffRatioToneClass(payoffRatio: number | null): string {
  if (payoffRatio === null) {
    return "text-[var(--al-on-surface-muted)]";
  }
  if (payoffRatio >= 1.5) {
    return "text-emerald-700 dark:text-emerald-400";
  }
  if (payoffRatio >= 1.0) {
    return "text-[#9a6f00] dark:text-[#f5d57a]";
  }
  return "text-rose-700 dark:text-rose-400";
}

/**
 * Pure Markdown report builder for 1-click clipboard sharing to Notion, Slack, or WhatsApp.
 */
export function buildPaperEquityReportMarkdown({
  result,
  market,
  subset,
  positionSlicePct,
  includeFees,
  brokerLabel,
  hideMoney = false,
  riskMetrics = null,
}: PaperEquityReportMarkdownInput): string {
  const currencyPrefix: "$" | "HK$" = market === "hk" ? "HK$" : "$";
  const marketCode = market === "hk" ? "HKEX" : "US";
  const benchmarkSymbol = market === "hk" ? "^HSI" : "SPY";
  const subsetLabel = SUBSET_REPORT_LABELS[subset];
  const winRatePct =
    result.eligibleCount > 0
      ? Math.round((result.winsCount / result.eligibleCount) * 100)
      : 0;
  const callsUnit = result.eligibleCount === 1 ? "call" : "calls";

  const startingCapitalDisplay = hideMoney
    ? REPORT_HIDDEN_MONEY
    : formatWholeMoney(result.startingCapital, currencyPrefix);

  const endingEquityDisplay = hideMoney
    ? REPORT_HIDDEN_MONEY
    : `${formatWholeMoney(result.endingEquity, currencyPrefix)} (${formatSignedWholeMoney(result.netPnl, currencyPrefix)})`;

  const feeDragLine = includeFees
    ? `Included (${brokerLabel} · Est. ${
        hideMoney
          ? REPORT_HIDDEN_MONEY
          : formatFeeMoney(result.totalEstFees, currencyPrefix)
      })`
    : `Excluded (Gross paper · ${brokerLabel})`;

  const benchmarkValue =
    result.benchmarkReturnPct !== null && result.benchmarkEndingEquity !== null
      ? `${formatSignedPct(result.benchmarkReturnPct)} (${
          hideMoney
            ? REPORT_HIDDEN_MONEY
            : formatWholeMoney(result.benchmarkEndingEquity, currencyPrefix)
        })`
      : "Unavailable";

  const alphaValue =
    result.alphaReturnPct !== null && result.alphaPnl !== null
      ? `${formatSignedPct(result.alphaReturnPct)} (${
          hideMoney
            ? REPORT_HIDDEN_MONEY
            : formatSignedWholeMoney(result.alphaPnl, currencyPrefix)
        })`
      : "Unavailable";

  const lines: string[] = [
    "# MarketPulse Paper-Equity Track Record Simulation",
    "",
    `- **Market:** ${marketCode} (\`${benchmarkSymbol}\` benchmark)`,
    `- **Subset Filter:** ${subsetLabel}`,
    `- **Starting Capital:** ${startingCapitalDisplay}`,
    `- **Position Slice:** ${positionSlicePct}% per call`,
    `- **Broker Fee Drag:** ${feeDragLine}`,
    "",
    "## Simulation Results",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Ending Equity | ${endingEquityDisplay} |`,
    `| Net Return | ${formatSignedPct(result.netReturnPct)} |`,
    `| Benchmark Return (${benchmarkSymbol}) | ${benchmarkValue} |`,
    `| Alpha vs ${benchmarkSymbol} | ${alphaValue} |`,
    `| Win / Loss | ${result.winsCount}W / ${result.lossesCount}L (${winRatePct}% · ${result.eligibleCount} scored ${callsUnit}) |`,
    `| Max Drawdown | ${formatDrawdownPct(result.maxDrawdownPct)} |`,
  ];

  if (riskMetrics && result.eligibleCount > 0) {
    const profitFactorDisplay = riskMetrics.allWins
      ? "∞ (All wins)"
      : riskMetrics.profitFactor !== null
        ? `${riskMetrics.profitFactor.toFixed(2)}×`
        : "—";

    const avgWinDisplay =
      riskMetrics.avgWinPct !== null
        ? formatSignedPct(riskMetrics.avgWinPct)
        : "—";
    const avgLossDisplay =
      riskMetrics.avgLossPct !== null
        ? formatSignedPct(riskMetrics.avgLossPct)
        : "—";
    const payoffDisplay =
      riskMetrics.payoffRatio !== null
        ? `${riskMetrics.payoffRatio.toFixed(2)}× (${avgWinDisplay} / ${avgLossDisplay})`
        : `— (${avgWinDisplay} / ${avgLossDisplay})`;

    const streakDisplay = `W${riskMetrics.maxConsecutiveWins} / L${riskMetrics.maxConsecutiveLosses}`;

    const bestCallDisplay = riskMetrics.bestCall
      ? `${riskMetrics.bestCall.ticker} ${formatSignedPct(riskMetrics.bestCall.directionalReturnPct)}`
      : "—";
    const worstCallDisplay = riskMetrics.worstCall
      ? `${riskMetrics.worstCall.ticker} ${formatSignedPct(riskMetrics.worstCall.directionalReturnPct)}`
      : "—";

    lines.push(
      "",
      "## Risk & Streak Diagnostics",
      "",
      "| Diagnostic | Value |",
      "| --- | --- |",
      `| Profit Factor | ${profitFactorDisplay} |`,
      `| Payoff Ratio (Avg Win / Loss) | ${payoffDisplay} |`,
      `| Max Win / Loss Streak | ${streakDisplay} |`,
      `| Best / Worst Call | ${bestCallDisplay} / ${worstCallDisplay} |`,
    );
  }

  lines.push(
    "",
    "> Illustrative fixed-slice paper simulation on audited historical calls — not live brokerage execution or financial advice.",
  );

  return lines.join("\n");
}

function sanitizeLedgerMarkdownCell(raw: string): string {
  return raw.replace(/[\r\n|]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Pure privacy-safe Markdown builder for the Simulated Call Ledger.
 * Emits a header, scope metadata bullets, and a Markdown table over the active
 * ledger rows. When `hideMoney` is true, Net P&L and Running Equity cells are
 * masked to `[Hidden]` with zero raw `$` or `HK$` dollar values leaked.
 */
export function buildSimulatedLedgerMarkdown({
  rows,
  market,
  subset,
  positionSlicePct,
  includeFees,
  brokerLabel,
  outcome = "all",
  sortBy = "newest",
  query = "",
  hideMoney = false,
}: SimulatedLedgerMarkdownInput): string {
  const currencyPrefix: "$" | "HK$" = market === "hk" ? "HK$" : "$";
  const marketCode = market === "hk" ? "HKEX" : "US";
  const benchmarkSymbol = market === "hk" ? "^HSI" : "SPY";
  const subsetLabel = SUBSET_REPORT_LABELS[subset];
  const outcomeLabel = LEDGER_OUTCOME_REPORT_LABELS[outcome];
  const sortLabel = LEDGER_SORT_CAPTION_LABELS[sortBy];
  const callsUnit = rows.length === 1 ? "call" : "calls";

  const sanitizedQuery = sanitizeLedgerMarkdownCell(query).replace(/`/g, "");
  const displayQuery = hideMoney
    ? sanitizedQuery.replace(/HK\$|\$/gi, "").trim()
    : sanitizedQuery;
  const queryScopeSuffix = displayQuery ? ` · Search: \`${displayQuery}\`` : "";

  const feeModeDisplay = includeFees
    ? `Included (${brokerLabel} · Net of Est. Fees)`
    : `Excluded (Gross paper · ${brokerLabel})`;

  const lines: string[] = [
    "# MarketPulse Simulated Call Ledger",
    "",
    `- **Market:** ${marketCode} (\`${benchmarkSymbol}\` benchmark)`,
    `- **Subset:** ${subsetLabel}`,
    `- **Filter / Sort:** ${outcomeLabel} · ${sortLabel}${queryScopeSuffix} (${rows.length} ${callsUnit})`,
    `- **Position Slice:** ${positionSlicePct}% per call`,
    `- **Fee Mode:** ${feeModeDisplay}`,
    "",
    "| Date | Ticker | Signal | Return % | Net P&L | Running Equity |",
    "| --- | --- | --- | --- | --- | --- |",
  ];

  if (rows.length === 0) {
    lines.push("| — | No matching calls | — | — | — | — |");
  } else {
    for (const row of rows) {
      const dateCell =
        sanitizeLedgerMarkdownCell(formatLedgerDate(row.date)) || "—";
      const tickerCell = sanitizeLedgerMarkdownCell(row.ticker) || "—";
      const signalCell = sanitizeLedgerMarkdownCell(row.direction) || "—";
      const returnCell = formatSignedPct(row.directionalReturnPct);
      const pnlCell = hideMoney
        ? REPORT_HIDDEN_MONEY
        : formatSignedLedgerMoney(row.pnlContribution, currencyPrefix);
      const equityCell = hideMoney
        ? REPORT_HIDDEN_MONEY
        : formatWholeMoney(row.equityAfter, currencyPrefix);
      lines.push(
        `| ${dateCell} | ${tickerCell} | ${signalCell} | ${returnCell} | ${pnlCell} | ${equityCell} |`,
      );
    }
  }

  lines.push(
    "",
    "> Illustrative fixed-slice paper simulation on audited historical calls — not live brokerage execution or financial advice.",
  );

  return lines.join("\n");
}

/**
 * Interactive Paper-Equity Track Record Simulator.
 * Lets traders test starting capital, fixed-slice position sizing, and real
 * broker fee drag against SPY / ^HSI across the currently active /performance slice.
 */
export function PerformanceEquitySimulator({
  calls,
  market,
  className,
}: PerformanceEquitySimulatorProps) {
  const riskProfile = usePersonalRiskProfile();
  const brokerProfile = resolveBrokerFeeProfile(riskProfile.preferredBroker);
  const brokerLabel = getBrokerFeeProfileLabel(brokerProfile);
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();
  const magneticTileProps = useMagneticPointerProps<HTMLDivElement>();

  const [capitalSelection, setCapitalSelection] = useState<{
    market: "us" | "hk";
    amount: number;
  } | null>(null);
  const [positionSlicePct, setPositionSlicePct] =
    useState<PositionSlicePct>(20);
  const [includeFees, setIncludeFees] = useState<boolean>(false);
  const [subset, setSubset] = useState<SimCallSubset>("all");
  const [hideMoney, setHideMoney] = useState<boolean>(false);
  const [ledgerOpen, setLedgerOpen] = useState<boolean>(false);
  const [ledgerOutcome, setLedgerOutcome] =
    useState<SimulatedLedgerOutcomeFilter>("all");
  const [ledgerSortBy, setLedgerSortBy] =
    useState<SimulatedLedgerSortMode>("newest");
  const [ledgerQuery, setLedgerQuery] = useState<string>("");
  const [ledgerExpanded, setLedgerExpanded] = useState<boolean>(false);
  const [ledgerCopied, setLedgerCopied] = useState<boolean>(false);
  const [shareSaved, setShareSaved] = useState<boolean>(false);
  const [reportCopied, setReportCopied] = useState<boolean>(false);
  const shareTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const ledgerCopyTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (ledgerCopyTimerRef.current !== null) {
        window.clearTimeout(ledgerCopyTimerRef.current);
        ledgerCopyTimerRef.current = null;
      }
    };
  }, []);

  const presets = CAPITAL_PRESETS[market];
  const startingCapital =
    capitalSelection &&
    capitalSelection.market === market &&
    presets.some((preset) => preset.amount === capitalSelection.amount)
      ? capitalSelection.amount
      : presets[0].amount;

  const subsetCounts = useMemo<Record<SimCallSubset, number>>(() => {
    const eligibleAll = calls.filter((call) =>
      isEligibleDirectionalCall(call as SimulatableCall),
    );
    return {
      all: eligibleAll.length,
      bullish: filterCallsForSubset(eligibleAll, "bullish").length,
      high_conviction: filterCallsForSubset(eligibleAll, "high_conviction")
        .length,
    };
  }, [calls]);

  const { result: simulation, ledger: ledgerRows } = useMemo(
    () =>
      runPaperEquitySimulationCore({
        calls,
        startingCapital,
        positionSlicePct,
        includeFees,
        broker: brokerProfile,
        market,
        subset,
      }),
    [
      calls,
      startingCapital,
      positionSlicePct,
      includeFees,
      brokerProfile,
      market,
      subset,
    ],
  );

  const hasMixedLedgerOutcomes =
    simulation.winsCount > 0 && simulation.lossesCount > 0;
  const effectiveLedgerOutcome: SimulatedLedgerOutcomeFilter =
    hasMixedLedgerOutcomes ? ledgerOutcome : "all";
  const hasLedgerSearch = ledgerRows.length >= 3;
  const effectiveLedgerQuery = hasLedgerSearch ? ledgerQuery : "";

  const filteredSortedLedger = useMemo(
    () =>
      filterAndSortSimulatedLedgerRows(ledgerRows, {
        outcome: effectiveLedgerOutcome,
        sortBy: ledgerSortBy,
        query: effectiveLedgerQuery,
      }),
    [ledgerRows, effectiveLedgerOutcome, ledgerSortBy, effectiveLedgerQuery],
  );

  const canExpandLedger = filteredSortedLedger.length > LEDGER_PREVIEW_LIMIT;
  const isLedgerExpanded = canExpandLedger && ledgerExpanded;

  const visibleLedgerRows = useMemo(
    () =>
      isLedgerExpanded
        ? filteredSortedLedger
        : filteredSortedLedger.slice(0, LEDGER_PREVIEW_LIMIT),
    [filteredSortedLedger, isLedgerExpanded],
  );

  const riskMetrics = useMemo(
    () => computePaperEquityRiskMetrics(ledgerRows),
    [ledgerRows],
  );

  if (subsetCounts.all < 2) {
    return null;
  }

  const currencyPrefix: "$" | "HK$" = market === "hk" ? "HK$" : "$";
  const benchmarkSymbol = market === "hk" ? "^HSI" : "SPY";
  const winRatePct =
    simulation.eligibleCount > 0
      ? (simulation.winsCount / simulation.eligibleCount) * 100
      : 0;

  const strategyPositive = simulation.netReturnPct >= 0;
  const maxAbsBar = Math.max(
    Math.abs(simulation.netReturnPct),
    Math.abs(simulation.benchmarkReturnPct ?? 0),
    1,
  );
  const strategyBarWidth = Math.max(
    Math.abs(simulation.netReturnPct) > 0.01 ? 4 : 0,
    Math.min(100, (Math.abs(simulation.netReturnPct) / maxAbsBar) * 100),
  );
  const benchmarkBarWidth =
    simulation.benchmarkReturnPct != null
      ? Math.max(
          Math.abs(simulation.benchmarkReturnPct) > 0.01 ? 4 : 0,
          Math.min(
            100,
            (Math.abs(simulation.benchmarkReturnPct) / maxAbsBar) * 100,
          ),
        )
      : 0;

  const handleSelectCapital = (amount: number) => {
    if (startingCapital !== amount) {
      playDeskSound("tick");
    }
    setCapitalSelection({ market, amount });
  };

  const handleSelectSlice = (slice: PositionSlicePct) => {
    if (positionSlicePct !== slice) {
      playDeskSound("tick");
    }
    setPositionSlicePct(slice);
  };

  const handleToggleFees = () => {
    playDeskSound("tick");
    setIncludeFees((prev) => !prev);
  };

  const handleSelectSubset = (nextSubset: SimCallSubset) => {
    if (subset !== nextSubset) {
      playDeskSound("tick");
    }
    setSubset(nextSubset);
  };

  const handleTogglePrivacyMask = () => {
    playDeskSound("tick");
    setHideMoney((prev) => !prev);
  };

  const handleToggleLedger = () => {
    playDeskSound("tick");
    setLedgerOpen((prev) => !prev);
  };

  const handleSelectLedgerOutcome = (
    nextOutcome: SimulatedLedgerOutcomeFilter,
  ) => {
    if (effectiveLedgerOutcome !== nextOutcome) {
      playDeskSound("tick");
    }
    setLedgerOutcome(nextOutcome);
  };

  const handleSelectLedgerSort = (nextSort: SimulatedLedgerSortMode) => {
    if (ledgerSortBy !== nextSort) {
      playDeskSound("tick");
    }
    setLedgerSortBy(nextSort);
  };

  const handleClearLedgerSearch = () => {
    if (ledgerQuery) {
      playDeskSound("tick");
    }
    setLedgerQuery("");
  };

  const handleResetLedgerFilters = () => {
    playDeskSound("tick");
    setLedgerQuery("");
    setLedgerOutcome("all");
  };

  const handleToggleLedgerExpand = () => {
    playDeskSound("tick");
    setLedgerExpanded((prev) => !prev);
  };

  const handleCopyLedger = async () => {
    if (filteredSortedLedger.length === 0) return;
    const markdown = buildSimulatedLedgerMarkdown({
      rows: filteredSortedLedger,
      market,
      subset,
      positionSlicePct,
      includeFees,
      brokerLabel,
      outcome: effectiveLedgerOutcome,
      sortBy: ledgerSortBy,
      query: effectiveLedgerQuery,
      hideMoney,
    });
    let ok = false;
    try {
      ok = await copyTextToClipboard(markdown);
    } catch {
      ok = false;
    }
    if (!ok || !isMountedRef.current) return;
    playDeskSound("complete");
    setLedgerCopied(true);
    if (ledgerCopyTimerRef.current !== null) {
      window.clearTimeout(ledgerCopyTimerRef.current);
    }
    ledgerCopyTimerRef.current = window.setTimeout(() => {
      ledgerCopyTimerRef.current = null;
      if (isMountedRef.current) {
        setLedgerCopied(false);
      }
    }, 2000);
  };

  const handleCopyReport = async () => {
    if (simulation.eligibleCount === 0) return;
    const markdown = buildPaperEquityReportMarkdown({
      result: simulation,
      market,
      subset,
      positionSlicePct,
      includeFees,
      brokerLabel,
      hideMoney,
      riskMetrics: ledgerRows.length > 0 ? riskMetrics : null,
    });
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    setReportCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      if (isMountedRef.current) {
        setReportCopied(false);
      }
    }, 2000);
  };

  const handleShareProofCard = async () => {
    if (simulation.eligibleCount === 0) return;
    const baseMarketLabel = market === "hk" ? "HKEX Equities" : "US Equities";
    const marketLabel =
      subset === "all"
        ? baseMarketLabel
        : `${baseMarketLabel} · ${SUBSET_REPORT_LABELS[subset]}`;
    const ok = await downloadPerformanceProofShareCardPng({
      marketLabel,
      benchmarkLabel: benchmarkSymbol,
      currencyPrefix,
      startingCapital: simulation.startingCapital,
      endingEquity: simulation.endingEquity,
      netReturnPct: simulation.netReturnPct,
      netPnl: simulation.netPnl,
      benchmarkReturnPct: simulation.benchmarkReturnPct,
      alphaReturnPct: simulation.alphaReturnPct,
      winsCount: simulation.winsCount,
      lossesCount: simulation.lossesCount,
      eligibleCount: simulation.eligibleCount,
      maxDrawdownPct: simulation.maxDrawdownPct,
      positionSlicePct,
      includeFees,
      brokerLabel,
      totalEstFees: simulation.totalEstFees,
      asOfDate: formatHktDateStamp().slice(0, 10),
    });
    if (!ok || !isMountedRef.current) return;
    playDeskSound("complete");
    setShareSaved(true);
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = window.setTimeout(() => {
      shareTimerRef.current = null;
      if (isMountedRef.current) {
        setShareSaved(false);
      }
    }, 2000);
  };

  return (
    <section
      data-testid="performance-equity-simulator"
      aria-label="Interactive Paper-Equity Simulator"
      {...magneticCardProps}
      className={cn(
        "al-magnetic-card al-print-block relative min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-4",
        className,
      )}
    >
      {/* Brushed-gold editorial top hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      {/* Header Row */}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Calculator
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span className="al-eyebrow">Paper-Equity Track Record Lab</span>
            <span
              data-testid="perf-sim-sample-badge"
              className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
              style={{
                borderColor: "var(--al-outline)",
                backgroundColor: "var(--al-surface-elevated)",
                color: "var(--al-on-surface-muted)",
              }}
            >
              {simulation.eligibleCount} scored{" "}
              {simulation.eligibleCount === 1 ? "call" : "calls"}
            </span>
          </div>
          <h2 className="text-base font-bold text-[var(--al-on-surface)] sm:text-lg">
            Interactive Paper-Equity Simulator
          </h2>
        </div>

        <div className="al-print-hide flex min-w-0 flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            data-testid="perf-sim-fee-toggle"
            aria-pressed={includeFees}
            data-active={includeFees}
            onClick={handleToggleFees}
            title={`Toggle estimated round-trip ${market === "hk" ? "HKEX stamp duty, levies & " : ""}${brokerLabel} broker fees`}
            className={cn(
              "al-print-hide print:hidden shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              includeFees
                ? "inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                : "al-chip-btn",
            )}
          >
            <Receipt
              className="size-3.5 shrink-0"
              style={{
                color: includeFees
                  ? undefined
                  : "var(--al-on-surface-muted)",
              }}
              aria-hidden="true"
            />
            <span>
              Est. Fees · {brokerLabel}
              {includeFees ? ": ON" : ""}
            </span>
          </button>

          <button
            type="button"
            data-testid="perf-sim-privacy-btn"
            aria-pressed={hideMoney}
            data-active={hideMoney}
            onClick={handleTogglePrivacyMask}
            title={
              hideMoney
                ? "Show simulated dollar values on screen and in copied Markdown reports"
                : "Mask simulated dollar values with •••• on screen and [Hidden] in copied Markdown reports"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              hideMoney
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-surface-elevated)]",
            )}
          >
            {hideMoney ? (
              <>
                <Eye className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Show $</span>
              </>
            ) : (
              <>
                <EyeOff
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-on-surface-muted)" }}
                  aria-hidden="true"
                />
                <span>Hide $</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="perf-sim-copy-btn"
            disabled={simulation.eligibleCount === 0}
            onClick={() => {
              void handleCopyReport();
            }}
            title="Copy Markdown simulation report for Notion, Slack, or WhatsApp"
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 disabled:cursor-not-allowed disabled:opacity-50",
              reportCopied
                ? "border-emerald-600/50 bg-emerald-50 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-950/80 dark:text-emerald-300"
                : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-surface-elevated)]",
            )}
          >
            {reportCopied ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied Report</span>
              </>
            ) : (
              <>
                <Copy
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Report</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="perf-sim-share-card-btn"
            disabled={simulation.eligibleCount === 0}
            onClick={() => {
              void handleShareProofCard();
            }}
            title="Export 1200×630 Retina Track Record Proof Card PNG"
            className={cn(
              "al-print-hide print:hidden shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 disabled:cursor-not-allowed disabled:opacity-50",
              shareSaved
                ? "inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-emerald-600/50 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors dark:border-emerald-500/50 dark:bg-emerald-950/80 dark:text-emerald-300"
                : "al-chip-btn",
            )}
          >
            {shareSaved ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Saved PNG</span>
              </>
            ) : (
              <>
                <ImageDown
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Share Proof Card</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Controls Strip: Starting Capital, Position Slice & Call Subset Filter */}
      <div className="al-print-hide min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/75 px-3 py-2.5 print:hidden">
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Starting capital presets"
            className="flex min-w-0 flex-wrap items-center gap-1.5"
          >
            <span className="al-eyebrow mr-1 shrink-0">Starting Capital</span>
            {presets.map((preset) => {
              const isActive = startingCapital === preset.amount;
              return (
                <button
                  key={preset.testId}
                  type="button"
                  data-testid={preset.testId}
                  aria-pressed={isActive}
                  data-active={isActive}
                  onClick={() => handleSelectCapital(preset.amount)}
                  className="al-chip-btn font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Position slice per call"
            className="flex min-w-0 flex-wrap items-center gap-1.5"
          >
            <span className="al-eyebrow mr-1 shrink-0">Slice / Call</span>
            {SLICE_PRESETS.map((slice) => {
              const isActive = positionSlicePct === slice;
              return (
                <button
                  key={slice}
                  type="button"
                  data-testid={`perf-sim-slice-${slice}`}
                  aria-pressed={isActive}
                  data-active={isActive}
                  onClick={() => handleSelectSlice(slice)}
                  className="al-chip-btn font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  {slice}%
                </button>
              );
            })}
          </div>
        </div>

        <div
          role="group"
          aria-label="Call subset filter"
          data-testid="perf-sim-subset-group"
          className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-1.5 border-t border-[var(--al-outline)]/60 pt-2.5 print:hidden"
        >
          <span className="al-eyebrow mr-1 shrink-0">Call Subset</span>
          {SUBSET_OPTIONS.map((opt) => {
            const isActive = subset === opt.id;
            const count = subsetCounts[opt.id];
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`perf-sim-subset-${opt.id}`}
                aria-pressed={isActive}
                data-active={isActive}
                onClick={() => handleSelectSubset(opt.id)}
                className={cn(
                  "inline-flex min-w-0 max-w-full cursor-pointer select-none items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  isActive
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)]",
                )}
              >
                <span>{opt.pillLabel}</span>{" "}
                <span className="font-mono text-[11px] tabular-nums opacity-85">
                  ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {simulation.eligibleCount === 0 ? (
        <div
          data-testid="perf-sim-empty-subset"
          role="status"
          className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/80 px-4 py-4 text-sm text-[var(--al-on-surface-muted)]"
        >
          <p className="min-w-0 leading-relaxed">
            No resolved calls match this subset — switch back to All Calls
          </p>
          <button
            type="button"
            data-testid="perf-sim-empty-reset-btn"
            onClick={() => handleSelectSubset("all")}
            className="al-print-hide inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510] print:hidden"
          >
            All Calls ({subsetCounts.all})
          </button>
        </div>
      ) : (
        <>
          {/* 4 AnimatedNumber KPI Tiles */}
      <div className="grid min-w-0 grid-cols-2 gap-2.5 lg:grid-cols-4">
        {/* Tile 1: Simulated Equity */}
        <div
          data-testid="perf-sim-kpi-equity"
          {...magneticTileProps}
          className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/80 px-3 py-2.5 sm:px-3.5 sm:py-3"
        >
          <div className="truncate text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--al-on-surface-muted)]">
            Simulated Equity
          </div>
          <div
            data-testid="perf-sim-equity-value"
            className="mt-1 truncate font-mono text-lg font-extrabold tabular-nums text-[var(--al-on-surface)] sm:text-xl"
          >
            {hideMoney ? (
              <span aria-label="Simulated equity hidden">{MONEY_MASK}</span>
            ) : (
              <AnimatedNumber
                value={simulation.endingEquity}
                durationMs={180}
                format={(v) => formatWholeMoney(v, currencyPrefix)}
              />
            )}
          </div>
          <div
            data-testid="perf-sim-net-return"
            className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] font-semibold tabular-nums"
            style={{ color: polarityColor(simulation.netReturnPct) }}
          >
            <AnimatedNumber
              value={simulation.netReturnPct}
              durationMs={180}
              format={formatSignedPct}
            />
            <span style={{ color: "var(--al-on-surface-muted)" }}>·</span>
            {hideMoney ? (
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                {MONEY_MASK}
              </span>
            ) : (
              <AnimatedNumber
                value={simulation.netPnl}
                durationMs={180}
                format={(v) => formatSignedWholeMoney(v, currencyPrefix)}
              />
            )}
          </div>
        </div>

        {/* Tile 2: Net Alpha vs Benchmark */}
        <div
          data-testid="perf-sim-kpi-alpha"
          {...magneticTileProps}
          className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/80 px-3 py-2.5 sm:px-3.5 sm:py-3"
        >
          <div className="truncate text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--al-on-surface-muted)]">
            Net Alpha vs {benchmarkSymbol}
          </div>
          {simulation.alphaReturnPct !== null && simulation.alphaPnl !== null ? (
            <>
              <div
                data-testid="perf-sim-alpha-value"
                className="mt-1 truncate font-mono text-lg font-extrabold tabular-nums sm:text-xl"
                style={{ color: polarityColor(simulation.alphaReturnPct) }}
              >
                <AnimatedNumber
                  value={simulation.alphaReturnPct}
                  durationMs={180}
                  format={formatSignedPct}
                />
              </div>
              <div
                data-testid="perf-sim-alpha-pnl"
                className="mt-0.5 truncate font-mono text-[11px] font-semibold tabular-nums"
                style={{
                  color: hideMoney
                    ? "var(--al-on-surface-muted)"
                    : polarityColor(simulation.alphaPnl),
                }}
              >
                {hideMoney ? (
                  <span>{MONEY_MASK}</span>
                ) : (
                  <AnimatedNumber
                    value={simulation.alphaPnl}
                    durationMs={180}
                    format={(v) => formatSignedWholeMoney(v, currencyPrefix)}
                  />
                )}{" "}
                <span
                  className="font-normal"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  vs {benchmarkSymbol}
                </span>
              </div>
            </>
          ) : (
            <>
              <div
                data-testid="perf-sim-alpha-value"
                className="mt-1 font-mono text-lg font-extrabold text-[var(--al-on-surface-muted)] sm:text-xl"
              >
                —
              </div>
              <div
                className="mt-0.5 truncate text-[11px]"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                No {benchmarkSymbol} prints in slice
              </div>
            </>
          )}
        </div>

        {/* Tile 3: Max Paper Drawdown */}
        <div
          data-testid="perf-sim-kpi-drawdown"
          {...magneticTileProps}
          className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/80 px-3 py-2.5 sm:px-3.5 sm:py-3"
        >
          <div className="truncate text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--al-on-surface-muted)]">
            Max Paper Drawdown
          </div>
          <div
            data-testid="perf-sim-drawdown-value"
            className="mt-1 truncate font-mono text-lg font-extrabold tabular-nums sm:text-xl"
            style={{
              color:
                simulation.maxDrawdownPct > 0
                  ? "var(--al-red-fg)"
                  : "var(--al-on-surface)",
            }}
          >
            <AnimatedNumber
              value={simulation.maxDrawdownPct}
              durationMs={180}
              format={formatDrawdownPct}
            />
          </div>
          <div
            className="mt-0.5 truncate font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Peak-to-trough ({positionSlicePct}% slice)
          </div>
        </div>

        {/* Tile 4: Win / Loss & Fees */}
        <div
          data-testid="perf-sim-kpi-winloss"
          {...magneticTileProps}
          className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/80 px-3 py-2.5 sm:px-3.5 sm:py-3"
        >
          <div className="truncate text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--al-on-surface-muted)]">
            Win / Loss &amp; Fees
          </div>
          <div
            data-testid="perf-sim-winloss-value"
            className="mt-1 flex items-baseline gap-1.5 font-mono text-lg font-extrabold tabular-nums text-[var(--al-on-surface)] sm:text-xl"
          >
            <span>
              {simulation.winsCount}W / {simulation.lossesCount}L
            </span>
            <span
              className="text-xs font-semibold"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              (
              <AnimatedNumber
                value={winRatePct}
                durationMs={180}
                format={(v) => `${Math.round(v)}%`}
              />
              )
            </span>
          </div>
          <div
            data-testid="perf-sim-fees-readout"
            className="mt-0.5 truncate font-mono text-[11px] tabular-nums"
            style={{
              color: includeFees
                ? "var(--al-amber-bold)"
                : "var(--al-on-surface-muted)",
            }}
          >
            {includeFees ? (
              <>
                Est. fees:{" "}
                {hideMoney ? (
                  <span>{MONEY_MASK}</span>
                ) : (
                  <AnimatedNumber
                    value={simulation.totalEstFees}
                    durationMs={180}
                    format={(v) => formatFeeMoney(v, currencyPrefix)}
                  />
                )}
              </>
            ) : (
              "Gross paper"
            )}
          </div>
        </div>
      </div>

      {/* Institutional Risk & Streak Diagnostics Strip */}
      {ledgerRows.length > 0 ? (
        <div
          data-testid="perf-sim-risk-metrics-strip"
          aria-label="Institutional risk and streak diagnostics"
          className="grid min-w-0 max-w-full grid-cols-2 gap-2.5 lg:grid-cols-4"
        >
          {/* Diagnostic 1: Profit Factor */}
          <div
            data-testid="perf-sim-profit-factor"
            className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2.5 dark:bg-[#0f172a] sm:px-3.5 sm:py-3"
          >
            <div className="truncate text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--al-on-surface-muted)]">
              Profit Factor
            </div>
            <div
              className={cn(
                "mt-1 truncate font-mono text-base font-extrabold tabular-nums sm:text-lg",
                profitFactorToneClass(riskMetrics),
              )}
            >
              {riskMetrics.allWins
                ? "∞"
                : riskMetrics.profitFactor !== null
                  ? `${riskMetrics.profitFactor.toFixed(2)}×`
                  : "—"}
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
              {riskMetrics.allWins
                ? "All wins"
                : riskMetrics.profitFactor === 0
                  ? "All losses"
                  : riskMetrics.profitFactor !== null
                    ? "Gross wins / losses"
                    : "No P&L data"}
            </div>
          </div>

          {/* Diagnostic 2: Payoff Ratio (Avg Win / Loss) */}
          <div
            data-testid="perf-sim-payoff-ratio"
            className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2.5 dark:bg-[#0f172a] sm:px-3.5 sm:py-3"
          >
            <div className="truncate text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--al-on-surface-muted)]">
              Payoff Ratio
            </div>
            <div
              className={cn(
                "mt-1 truncate font-mono text-base font-extrabold tabular-nums sm:text-lg",
                payoffRatioToneClass(riskMetrics.payoffRatio),
              )}
            >
              {riskMetrics.payoffRatio !== null
                ? `${riskMetrics.payoffRatio.toFixed(2)}×`
                : "—"}
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
              {riskMetrics.avgWinPct !== null
                ? formatSignedPct(riskMetrics.avgWinPct)
                : "—"}{" "}
              /{" "}
              {riskMetrics.avgLossPct !== null
                ? formatSignedPct(riskMetrics.avgLossPct)
                : "—"}
            </div>
          </div>

          {/* Diagnostic 3: Max Streaks */}
          <div
            data-testid="perf-sim-streak"
            className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2.5 dark:bg-[#0f172a] sm:px-3.5 sm:py-3"
          >
            <div className="truncate text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--al-on-surface-muted)]">
              Max Streaks
            </div>
            <div className="mt-1 truncate font-mono text-base font-extrabold tabular-nums sm:text-lg">
              <span
                className={
                  riskMetrics.maxConsecutiveWins > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-[var(--al-on-surface-muted)]"
                }
              >
                W{riskMetrics.maxConsecutiveWins}
              </span>
              <span className="text-[var(--al-on-surface-muted)]"> / </span>
              <span
                className={
                  riskMetrics.maxConsecutiveLosses >= 4
                    ? "text-rose-700 dark:text-rose-400"
                    : riskMetrics.maxConsecutiveLosses === 3
                      ? "text-amber-700 dark:text-amber-400"
                      : riskMetrics.maxConsecutiveLosses > 0
                        ? "text-[var(--al-on-surface)]"
                        : "text-[var(--al-on-surface-muted)]"
                }
              >
                L{riskMetrics.maxConsecutiveLosses}
              </span>
            </div>
            <div
              className={cn(
                "mt-0.5 truncate font-mono text-[11px] tabular-nums",
                riskMetrics.maxConsecutiveLosses >= 4
                  ? "font-semibold text-rose-700 dark:text-rose-400"
                  : riskMetrics.maxConsecutiveLosses === 3
                    ? "font-semibold text-amber-700 dark:text-amber-400"
                    : "text-[var(--al-on-surface-muted)]",
              )}
            >
              Max win / loss streak
            </div>
          </div>

          {/* Diagnostic 4: Best / Worst Call */}
          <div
            data-testid="perf-sim-extremes"
            className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2.5 dark:bg-[#0f172a] sm:px-3.5 sm:py-3"
          >
            <div className="truncate text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--al-on-surface-muted)]">
              Best / Worst Call
            </div>
            {riskMetrics.bestCall && riskMetrics.worstCall ? (
              <div className="mt-1 space-y-0.5 font-mono text-xs font-bold tabular-nums">
                <div
                  className="flex min-w-0 items-center justify-between gap-1.5"
                  title={`Best call: ${riskMetrics.bestCall.ticker} ${formatSignedPct(riskMetrics.bestCall.directionalReturnPct)}`}
                >
                  <span className="truncate text-[var(--al-on-surface)]">
                    {riskMetrics.bestCall.ticker}{" "}
                  </span>
                  <span
                    className="shrink-0"
                    style={{
                      color: polarityColor(
                        riskMetrics.bestCall.directionalReturnPct,
                      ),
                    }}
                  >
                    {formatSignedPct(riskMetrics.bestCall.directionalReturnPct)}
                  </span>
                </div>
                <span className="sr-only"> / </span>
                <div
                  className="flex min-w-0 items-center justify-between gap-1.5 text-[11px] font-semibold"
                  title={`Worst call: ${riskMetrics.worstCall.ticker} ${formatSignedPct(riskMetrics.worstCall.directionalReturnPct)}`}
                >
                  <span className="truncate text-[var(--al-on-surface-muted)]">
                    {riskMetrics.worstCall.ticker}{" "}
                  </span>
                  <span
                    className="shrink-0"
                    style={{
                      color: polarityColor(
                        riskMetrics.worstCall.directionalReturnPct,
                      ),
                    }}
                  >
                    {formatSignedPct(riskMetrics.worstCall.directionalReturnPct)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-1 font-mono text-base font-extrabold text-[var(--al-on-surface-muted)]">
                —
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* 2-Bar Visual Comparison Strip */}
      <div
        data-testid="perf-sim-comparison-strip"
        className="min-w-0 space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/65 px-3.5 py-3"
      >
        {/* Row 1: MarketPulse Paper Return */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--al-on-surface)]">
              {strategyPositive ? (
                <TrendingUp
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-bullish)" }}
                  aria-hidden="true"
                />
              ) : (
                <TrendingDown
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-bearish)" }}
                  aria-hidden="true"
                />
              )}
              <span>
                MarketPulse Paper
                {subset !== "all" ? ` · ${SUBSET_REPORT_LABELS[subset]}` : ""}
                {includeFees ? " (Net of Est. Fees)" : " (Gross)"}
              </span>
            </span>
            <span
              className="font-mono text-xs font-bold tabular-nums"
              style={{ color: polarityColor(simulation.netReturnPct) }}
            >
              {formatSignedPct(simulation.netReturnPct)} ·{" "}
              {hideMoney
                ? MONEY_MASK
                : formatWholeMoney(simulation.endingEquity, currencyPrefix)}
            </span>
          </div>
          <div
            className="bar-track"
            role="meter"
            aria-label="MarketPulse paper return"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(strategyBarWidth)}
          >
            <div
              className="bar-fill al-bar-fill-smooth"
              style={{
                width: `${strategyBarWidth.toFixed(1)}%`,
                backgroundColor: strategyPositive
                  ? "var(--al-bullish)"
                  : "var(--al-bearish)",
              }}
            />
          </div>
        </div>

        {/* Row 2: Benchmark Parallel Return */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span
              className="font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {benchmarkSymbol} Benchmark (Same {positionSlicePct}% Slice)
            </span>
            <span
              className="font-mono text-xs font-semibold tabular-nums"
              style={{
                color:
                  simulation.benchmarkReturnPct !== null
                    ? polarityColor(simulation.benchmarkReturnPct)
                    : "var(--al-on-surface-muted)",
              }}
            >
              {simulation.benchmarkReturnPct !== null &&
              simulation.benchmarkEndingEquity !== null
                ? `${formatSignedPct(simulation.benchmarkReturnPct)} · ${
                    hideMoney
                      ? MONEY_MASK
                      : formatWholeMoney(
                          simulation.benchmarkEndingEquity,
                          currencyPrefix,
                        )
                  }`
                : "Unavailable"}
            </span>
          </div>
          <div
            className="bar-track"
            role="meter"
            aria-label={`${benchmarkSymbol} benchmark return`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(benchmarkBarWidth)}
          >
            <div
              className="bar-fill al-bar-fill-smooth"
              style={{
                width: `${benchmarkBarWidth.toFixed(1)}%`,
                backgroundColor: "var(--al-gold)",
                opacity: simulation.benchmarkReturnPct !== null ? 0.85 : 0.25,
              }}
            />
          </div>
        </div>
      </div>

      {/* Collapsible Per-Call Simulated Audit Ledger */}
      <div className="min-w-0 max-w-full space-y-2.5">
        <button
          type="button"
          data-testid="perf-sim-ledger-toggle"
          aria-expanded={ledgerOpen}
          aria-controls="perf-sim-ledger-panel"
          onClick={handleToggleLedger}
          className={cn(
            "al-print-hide print:hidden inline-flex max-w-full cursor-pointer select-none items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            ledgerOpen
              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
              : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-surface-elevated)]",
          )}
        >
          {ledgerOpen ? (
            <ChevronUp className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
          )}
          <span className="truncate">
            {ledgerOpen
              ? `Hide Simulated Calls (${ledgerRows.length})`
              : `Inspect Simulated Calls (${ledgerRows.length})`}
          </span>
        </button>

        {ledgerOpen ? (
          <div
            id="perf-sim-ledger-panel"
            data-testid="perf-sim-ledger"
            className="min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e]"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-b border-[var(--al-outline)]/80 bg-[var(--al-surface-elevated)]/65 px-3 py-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="al-eyebrow">Simulated Call Ledger</span>
                {canExpandLedger ? (
                  <span
                    data-testid="perf-sim-ledger-cap-note"
                    className="rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
                  >
                    {isLedgerExpanded
                      ? `Showing all ${filteredSortedLedger.length} calls`
                      : ledgerSortBy === "newest"
                        ? `Showing latest ${LEDGER_PREVIEW_LIMIT} of ${filteredSortedLedger.length}`
                        : `Showing top ${LEDGER_PREVIEW_LIMIT} of ${filteredSortedLedger.length}`}
                  </span>
                ) : null}
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  data-testid="perf-sim-ledger-sort-caption"
                  className="font-mono text-[10px] tabular-nums text-[var(--al-on-surface-muted)]"
                >
                  {LEDGER_SORT_CAPTION_LABELS[ledgerSortBy]} · {positionSlicePct}%
                  slice
                  {includeFees ? ` · Net of ${brokerLabel} fees` : " · Gross"}
                </span>
                {filteredSortedLedger.length > 0 ? (
                  <button
                    type="button"
                    data-testid="perf-sim-ledger-copy-btn"
                    onClick={() => {
                      void handleCopyLedger();
                    }}
                    title={
                      hideMoney
                        ? "Copy privacy-masked simulated call ledger as Markdown"
                        : "Copy simulated call ledger as Markdown"
                    }
                    className={cn(
                      "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                      ledgerCopied
                        ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-surface-elevated)]",
                    )}
                  >
                    {ledgerCopied ? (
                      <>
                        <Check className="size-3 shrink-0" aria-hidden="true" />
                        <span>Copied Ledger</span>
                      </>
                    ) : (
                      <>
                        <Copy
                          className="size-3 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden="true"
                        />
                        <span>Copy Ledger</span>
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            </div>

            {ledgerRows.length >= 2 ? (
              <div
                data-testid="perf-sim-ledger-controls"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-col flex-wrap gap-2 border-b border-[var(--al-outline)]/70 bg-slate-50 px-3 py-2 dark:bg-[#0f172a] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
              >
                {hasMixedLedgerOutcomes ? (
                  <div
                    data-testid="perf-sim-ledger-outcome-group"
                    role="group"
                    aria-label="Filter simulated calls by outcome"
                    className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                  >
                    {(
                      [
                        { id: "all", label: "All", count: ledgerRows.length },
                        {
                          id: "wins",
                          label: "Wins",
                          count: simulation.winsCount,
                        },
                        {
                          id: "losses",
                          label: "Losses",
                          count: simulation.lossesCount,
                        },
                      ] as const
                    ).map((opt) => {
                      const isActive = effectiveLedgerOutcome === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`perf-sim-ledger-filter-${opt.id}`}
                          aria-pressed={isActive}
                          data-active={isActive}
                          onClick={() => handleSelectLedgerOutcome(opt.id)}
                          className={cn(
                            "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                            isActive
                              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                              : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)]",
                          )}
                        >
                          <span>{opt.label}</span>{" "}
                          <span className="font-mono text-[10px] tabular-nums opacity-85">
                            ({opt.count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {hasLedgerSearch ? (
                  <div className="relative w-full min-w-0 max-w-full sm:w-44">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      data-testid="perf-sim-ledger-search-input"
                      value={ledgerQuery}
                      onChange={(e) => setLedgerQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape" && ledgerQuery) {
                          e.preventDefault();
                          handleClearLedgerSearch();
                        }
                      }}
                      placeholder={
                        market === "hk"
                          ? "Filter ticker (0700.HK, 700…)"
                          : "Filter ticker (NVDA, 700…)"
                      }
                      aria-label="Filter simulated calls by ticker"
                      className={cn(
                        "w-full min-w-0 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] py-1 pl-7 text-[11px] font-medium text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] transition-colors focus-visible:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/40",
                        ledgerQuery ? "pr-7" : "pr-2.5",
                      )}
                    />
                    {ledgerQuery ? (
                      <button
                        type="button"
                        data-testid="perf-sim-ledger-search-clear"
                        aria-label="Clear ticker search"
                        onClick={handleClearLedgerSearch}
                        className="absolute right-1.5 top-1/2 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-surface-elevated)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <div
                  data-testid="perf-sim-ledger-sort-group"
                  role="group"
                  aria-label="Sort simulated calls"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {LEDGER_SORT_OPTIONS.map((opt) => {
                    const isActive = ledgerSortBy === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`perf-sim-ledger-sort-${opt.id}`}
                        aria-pressed={isActive}
                        data-active={isActive}
                        onClick={() => handleSelectLedgerSort(opt.id)}
                        className={cn(
                          "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                          isActive
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                            : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)]",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {filteredSortedLedger.length === 0 ? (
              <div
                data-testid="perf-sim-ledger-empty"
                role="status"
                className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 px-3 py-4 text-xs text-[var(--al-on-surface-muted)]"
              >
                <p className="min-w-0 leading-relaxed">
                  No simulated calls match{" "}
                  {effectiveLedgerQuery.trim() ? (
                    <>
                      <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                        “{effectiveLedgerQuery.trim()}”
                      </span>
                      {effectiveLedgerOutcome !== "all"
                        ? ` in ${effectiveLedgerOutcome === "wins" ? "Wins" : "Losses"}`
                        : ""}
                    </>
                  ) : (
                    "the active ledger filter"
                  )}
                  .
                </p>
                <button
                  type="button"
                  data-testid="perf-sim-ledger-reset-btn"
                  onClick={handleResetLedgerFilters}
                  className="al-print-hide print:hidden inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                >
                  Reset Ledger Filters
                </button>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-[var(--al-outline)]/60">
                  {visibleLedgerRows.map((row, idx) => {
                    const isUp = UP_DIRECTIONS.has(row.direction);
                    const displayDate = formatLedgerDate(row.date);
                    return (
                      <li
                        key={`${row.id}-${row.date}-${idx}`}
                        data-testid="perf-sim-ledger-row"
                        className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-[var(--al-on-surface)]">
                            {row.ticker}
                          </span>
                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide",
                              isUp
                                ? "border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/70 dark:text-emerald-300"
                                : "border-rose-600/30 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/70 dark:text-rose-300",
                            )}
                          >
                            {row.direction}
                          </span>
                          {displayDate ? (
                            <span className="font-mono text-[10px] tabular-nums text-[var(--al-on-surface-muted)]">
                              {displayDate}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-2.5 gap-y-0.5 font-mono text-[11px] tabular-nums">
                          <span
                            data-testid="perf-sim-ledger-return"
                            className="font-bold"
                            style={{ color: polarityColor(row.directionalReturnPct) }}
                            title="5-trading-day directional return"
                          >
                            {formatSignedPct(row.directionalReturnPct)}
                          </span>
                          <span
                            data-testid="perf-sim-ledger-pnl"
                            className="font-semibold"
                            style={{
                              color: hideMoney
                                ? "var(--al-on-surface-muted)"
                                : polarityColor(row.pnlContribution),
                            }}
                            title={
                              includeFees && row.feeAmount > 0
                                ? hideMoney
                                  ? "Net P&L hidden"
                                  : `Net P&L after est. fee ${formatFeeMoney(row.feeAmount, currencyPrefix)}`
                                : "Simulated P&L contribution"
                            }
                          >
                            {hideMoney
                              ? MONEY_MASK
                              : formatSignedLedgerMoney(
                                  row.pnlContribution,
                                  currencyPrefix,
                                )}
                          </span>
                          <span
                            data-testid="perf-sim-ledger-equity"
                            className="text-[var(--al-on-surface-muted)]"
                            title="Running simulated paper equity after this call"
                          >
                            Eq{" "}
                            <span className="font-semibold text-[var(--al-on-surface)]">
                              {hideMoney
                                ? MONEY_MASK
                                : formatWholeMoney(row.equityAfter, currencyPrefix)}
                            </span>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {canExpandLedger ? (
                  <div className="al-print-hide print:hidden flex min-w-0 max-w-full items-center justify-center border-t border-[var(--al-outline)]/70 bg-slate-50 px-3 py-2 dark:bg-[#0f172a]">
                    <button
                      type="button"
                      data-testid="perf-sim-ledger-expand-btn"
                      aria-expanded={isLedgerExpanded}
                      onClick={handleToggleLedgerExpand}
                      className={cn(
                        "al-print-hide print:hidden inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                        isLedgerExpanded
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                          : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-surface-elevated)]",
                      )}
                    >
                      {isLedgerExpanded ? (
                        <>
                          <ChevronUp
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Show top {LEDGER_PREVIEW_LIMIT}</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown
                            className="size-3.5 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden="true"
                          />
                          <span>
                            Show all {filteredSortedLedger.length} calls
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>
        </>
      )}

      {/* Honest Transparent Footnote */}
      <p
        data-testid="perf-sim-disclaimer"
        className="text-[11px] leading-4"
        style={{ color: "var(--al-on-surface-muted)" }}
      >
        Illustrative fixed-slice paper simulation on audited historical calls — not live brokerage execution or financial advice.
      </p>
    </section>
  );
}
