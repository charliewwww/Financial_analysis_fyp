"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  Check,
  ImageDown,
  Receipt,
  TrendingDown,
  TrendingUp,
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
import { cn } from "@/lib/utils";

export type PositionSlicePct = 10 | 20 | 33;

export interface PaperEquitySimInput {
  calls: readonly PerformanceCall[];
  startingCapital: number;
  positionSlicePct: PositionSlicePct;
  includeFees: boolean;
  broker: BrokerFeeProfileId;
  market: "us" | "hk";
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
  date?: string | null;
  hit?: boolean | null;
};

interface NormalizedSimCall {
  index: number;
  id: number;
  timestampMs: number;
  rawDate: string;
  directionalReturnPct: number;
  benchmarkReturnPct: number | null;
  isWin: boolean;
}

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

/**
 * Pure paper-equity compounding simulator over resolved directional calls.
 * Matches backend `strategy_return` polarity: BULLISH/BUY/LONG earn +change_pct;
 * BEARISH/SELL/SHORT/AVOID earn -change_pct; neutral/hold/abstentions are excluded.
 */
export function computePaperEquitySimulation(
  input: PaperEquitySimInput,
): PaperEquitySimResult {
  const {
    calls,
    startingCapital,
    positionSlicePct,
    includeFees,
    broker,
    market,
  } = input;

  const safeStartingCapital =
    Number.isFinite(startingCapital) && startingCapital > 0
      ? startingCapital
      : 0;

  const eligible: NormalizedSimCall[] = [];

  for (let index = 0; index < calls.length; index += 1) {
    const call = calls[index] as SimulatableCall;
    const rawReturnPct = extractRawReturnPct(call);
    if (rawReturnPct === null) continue;

    const label = String(call.direction ?? call.signal ?? "")
      .trim()
      .toUpperCase();

    let directionalReturnPct: number;
    if (UP_DIRECTIONS.has(label)) {
      directionalReturnPct = rawReturnPct;
    } else if (DOWN_DIRECTIONS.has(label)) {
      directionalReturnPct = -rawReturnPct;
    } else {
      continue;
    }

    const rawDate = String(call.date ?? call.created_at ?? "").trim();
    const isWin =
      typeof call.correct === "boolean"
        ? call.correct
        : typeof call.hit === "boolean"
          ? call.hit
          : directionalReturnPct > 0;

    eligible.push({
      index,
      id: typeof call.id === "number" && Number.isFinite(call.id) ? call.id : index,
      timestampMs: parseTimestampMs(rawDate),
      rawDate,
      directionalReturnPct,
      benchmarkReturnPct: extractBenchmarkReturnPct(call, rawReturnPct),
      isWin,
    });
  }

  if (eligible.length === 0 || safeStartingCapital <= 0) {
    return {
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

  for (const item of eligible) {
    if (item.isWin) {
      winsCount += 1;
    } else {
      lossesCount += 1;
    }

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
  const [shareSaved, setShareSaved] = useState<boolean>(false);
  const shareTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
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

  const simulation = useMemo(
    () =>
      computePaperEquitySimulation({
        calls,
        startingCapital,
        positionSlicePct,
        includeFees,
        broker: brokerProfile,
        market,
      }),
    [
      calls,
      startingCapital,
      positionSlicePct,
      includeFees,
      brokerProfile,
      market,
    ],
  );

  if (simulation.eligibleCount < 2) {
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

  const handleShareProofCard = async () => {
    const ok = await downloadPerformanceProofShareCardPng({
      marketLabel: market === "hk" ? "HKEX Equities" : "US Equities",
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
              {simulation.eligibleCount} scored calls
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
            data-testid="perf-sim-share-card-btn"
            onClick={() => {
              void handleShareProofCard();
            }}
            title="Export 1200×630 Retina Track Record Proof Card PNG"
            className={cn(
              "al-print-hide print:hidden shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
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

      {/* Controls Strip: Starting Capital & Position Slice Presets */}
      <div className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/75 px-3 py-2.5 print:hidden">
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
            <AnimatedNumber
              value={simulation.endingEquity}
              durationMs={180}
              format={(v) => formatWholeMoney(v, currencyPrefix)}
            />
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
            <AnimatedNumber
              value={simulation.netPnl}
              durationMs={180}
              format={(v) => formatSignedWholeMoney(v, currencyPrefix)}
            />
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
                style={{ color: polarityColor(simulation.alphaPnl) }}
              >
                <AnimatedNumber
                  value={simulation.alphaPnl}
                  durationMs={180}
                  format={(v) => formatSignedWholeMoney(v, currencyPrefix)}
                />{" "}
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
                <AnimatedNumber
                  value={simulation.totalEstFees}
                  durationMs={180}
                  format={(v) => formatFeeMoney(v, currencyPrefix)}
                />
              </>
            ) : (
              "Gross paper"
            )}
          </div>
        </div>
      </div>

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
                MarketPulse Paper{includeFees ? " (Net of Est. Fees)" : " (Gross)"}
              </span>
            </span>
            <span
              className="font-mono text-xs font-bold tabular-nums"
              style={{ color: polarityColor(simulation.netReturnPct) }}
            >
              {formatSignedPct(simulation.netReturnPct)} ·{" "}
              {formatWholeMoney(simulation.endingEquity, currencyPrefix)}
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
                ? `${formatSignedPct(simulation.benchmarkReturnPct)} · ${formatWholeMoney(simulation.benchmarkEndingEquity, currencyPrefix)}`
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
