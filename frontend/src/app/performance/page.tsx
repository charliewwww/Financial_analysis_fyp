"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertTriangle,
  Briefcase,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  Filter,
  Gavel,
  Globe2,
  LineChart,
  Printer,
  RotateCcw,
  Scale,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";

import {
  fetchPerformance,
  resolveOutcomes,
  type PerformanceBreakdown,
  type PerformanceCall,
  type PerformanceReport,
} from "@/lib/api";
import { useMarket, type MarketId } from "@/lib/market-context";
import { ErrorState } from "@/components/StateMessage";
import { MetricChip, Pill, type PillVariant } from "@/components/primitives";
import { HubSubNav } from "@/components/HubSubNav";
import { BacktestProofStrip } from "@/components/BacktestProofStrip";
import {
  BaselineComparisonChart,
  CalibrationPlot,
  EquityCurveChart,
  formatChartDate,
  OutcomeStreakRibbon,
} from "@/components/PerformanceCharts";
import { PerformanceEquitySimulator } from "@/components/PerformanceEquitySimulator";
import { PERFORMANCE_SUB_NAV } from "@/lib/hub-nav";
import {
  SignalQuickInspectDrawer,
  type SignalQuickInspectOutcomeContext,
} from "@/components/SignalQuickInspectDrawer";
import {
  HouseVerdictInspectDrawer,
  type HouseVerdictOutcomeContext,
} from "@/components/HouseVerdictInspectDrawer";
import { Skeleton } from "@/components/ui/skeleton";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { usePinnedTickers } from "@/lib/pinned-tickers-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

type PerformanceReportWithHorizon = PerformanceReport & {
  by_horizon?: PerformanceBreakdown[];
};

type ResolveOutcomePayload = Awaited<ReturnType<typeof resolveOutcomes>> & {
  partial_error?: boolean;
  errors?: string[];
};

type ResolveFeedbackTone = "emerald" | "slate" | "amber" | "rose";

interface ResolveFeedbackState {
  tone: ResolveFeedbackTone;
  text: string;
}

const RESOLVE_FEEDBACK_CLEAR_MS = 6000;

const RESOLVE_FEEDBACK_STYLES: Record<ResolveFeedbackTone, string> = {
  emerald:
    "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
  slate:
    "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200",
  amber:
    "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#2a1f0b] dark:text-amber-200",
  rose:
    "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200",
};

const TICKER_COMPANY_LABELS: Record<string, string> = {
  // US core equities
  NVDA: "NVIDIA",
  MSFT: "Microsoft",
  LLY: "Eli Lilly",
  AAPL: "Apple",
  TSLA: "Tesla",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  META: "Meta",
  AMD: "AMD",
  TSM: "TSMC",
  AVGO: "Broadcom",
  SMCI: "Super Micro",
  CEG: "Constellation Energy",
  VST: "Vistra",
  ANET: "Arista Networks",
  COHR: "Coherent",
  LITE: "Lumentum",
  CIEN: "Ciena",
  RKLB: "Rocket Lab",
  ASTS: "AST SpaceMobile",
  LMT: "Lockheed Martin",
  NOC: "Northrop Grumman",
  BA: "Boeing",
  // HKEX bilingual labels
  "0700.HK": "Tencent 騰訊",
  "9988.HK": "Alibaba 阿里巴巴",
  "1299.HK": "AIA 友邦",
  "0005.HK": "HSBC 滙豐",
  "3690.HK": "Meituan 美團",
  "1810.HK": "Xiaomi 小米",
  "9618.HK": "JD.com 京東",
  "0981.HK": "SMIC 中芯國際",
  "1211.HK": "BYD 比亞迪",
  "9888.HK": "Baidu 百度",
  "0388.HK": "HKEX 港交所",
  "0941.HK": "China Mobile 中移動",
  "2318.HK": "Ping An 中國平安",
  "9999.HK": "NetEase 網易",
  "2020.HK": "ANTA 安踏",
};

function pct(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

function points(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const rounded = Number(value.toFixed(digits));
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(digits)}%`;
}

function hitRateBarColor(hitRate: number | null | undefined): string {
  if (hitRate == null || !Number.isFinite(hitRate)) return "var(--al-on-surface-muted)";
  if (hitRate >= 0.6) return "var(--al-bullish)";
  if (hitRate >= 0.45) return "var(--al-amber-bold)";
  return "var(--al-bearish)";
}

function signedReturnColor(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || Number(value.toFixed(2)) === 0) {
    return "var(--al-on-surface-muted)";
  }
  return value > 0 ? "var(--al-green-fg)" : "var(--al-red-fg)";
}

function normalizeHorizonKey(raw: string): "5" | "63" | "252" | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned === "5" || cleaned === "5d" || cleaned === "short" || /\b5d\b/.test(cleaned)) {
    return "5";
  }
  if (
    cleaned === "63" ||
    cleaned === "63d" ||
    cleaned === "medium" ||
    /\b63d\b/.test(cleaned) ||
    /\b3m\b/.test(cleaned)
  ) {
    return "63";
  }
  if (
    cleaned === "252" ||
    cleaned === "252d" ||
    cleaned === "long" ||
    /\b252d\b/.test(cleaned) ||
    /\b1y\b/.test(cleaned)
  ) {
    return "252";
  }
  const stripped = cleaned.replace(/d$/i, "");
  if (stripped === "5" || stripped === "63" || stripped === "252") {
    return stripped;
  }
  return null;
}

function normalizeCanonicalTicker(raw: string | null | undefined): string {
  const norm = normalizePortfolioTicker(raw ?? "");
  if (!norm) return "";
  const hkShort = /^(\d{1,3})\.HK$/.exec(norm);
  return hkShort ? `${hkShort[1].padStart(4, "0")}.HK` : norm;
}

function horizonChipLabel(value: string): string {
  if (value === "5") return "Short · 5d";
  if (value === "63") return "Medium · 3m";
  if (value === "252") return "Long · 1y";
  return `${value}d`;
}

interface TickerAttributionRow {
  ticker: string;
  companyLabel: string | null;
  market: MarketId;
  benchmark: "SPY" | "^HSI";
  scored: number;
  correct: number;
  pending: number;
  total: number;
  hitRate: number | null;
  avgReturnPct: number | null;
  avgExcessPct: number | null;
}

function aggregateTickerAttribution(calls: PerformanceCall[]): TickerAttributionRow[] {
  const buckets = new Map<
    string,
    {
      ticker: string;
      market: MarketId;
      scored: number;
      correct: number;
      pending: number;
      total: number;
      returnSum: number;
      returnCount: number;
      excessSum: number;
      excessCount: number;
    }
  >();

  for (const call of calls) {
    const ticker = (call.ticker ?? "").trim().toUpperCase();
    if (!ticker) continue;
    const isHk = ticker.endsWith(".HK") || call.market?.toLowerCase() === "hk";
    let entry = buckets.get(ticker);
    if (!entry) {
      entry = {
        ticker,
        market: isHk ? "hk" : "us",
        scored: 0,
        correct: 0,
        pending: 0,
        total: 0,
        returnSum: 0,
        returnCount: 0,
        excessSum: 0,
        excessCount: 0,
      };
      buckets.set(ticker, entry);
    }

    entry.total += 1;
    if (call.correct != null) {
      entry.scored += 1;
      if (call.correct) {
        entry.correct += 1;
      }
    } else if (call.change_pct == null) {
      entry.pending += 1;
    }

    if (typeof call.change_pct === "number" && Number.isFinite(call.change_pct)) {
      entry.returnSum += call.change_pct;
      entry.returnCount += 1;
    }
    if (typeof call.excess_return_pct === "number" && Number.isFinite(call.excess_return_pct)) {
      entry.excessSum += call.excess_return_pct;
      entry.excessCount += 1;
    }
  }

  const rows: TickerAttributionRow[] = Array.from(buckets.values()).map((entry) => ({
    ticker: entry.ticker,
    companyLabel: TICKER_COMPANY_LABELS[entry.ticker] ?? null,
    market: entry.market,
    benchmark: entry.market === "hk" ? "^HSI" : "SPY",
    scored: entry.scored,
    correct: entry.correct,
    pending: entry.pending,
    total: entry.total,
    hitRate: entry.scored > 0 ? entry.correct / entry.scored : null,
    avgReturnPct: entry.returnCount > 0 ? entry.returnSum / entry.returnCount : null,
    avgExcessPct: entry.excessCount > 0 ? entry.excessSum / entry.excessCount : null,
  }));

  rows.sort((a, b) => {
    if (b.scored !== a.scored) return b.scored - a.scored;
    const hrA = a.hitRate ?? -1;
    const hrB = b.hitRate ?? -1;
    if (hrB !== hrA) return hrB - hrA;
    if (b.pending !== a.pending) return b.pending - a.pending;
    return a.ticker.localeCompare(b.ticker);
  });

  return rows;
}

interface BreakdownTableProps {
  title: string;
  rows: PerformanceBreakdown[];
  activeKey?: string;
  onSelect?: (key: string) => void;
  testId?: string;
}

function BreakdownTable({
  title,
  rows,
  activeKey,
  onSelect,
  testId,
}: BreakdownTableProps) {
  if (!rows.length) return null;

  const isInteractive = typeof onSelect === "function";
  const normalizedActive = activeKey?.trim().toLowerCase() ?? "";
  const hasActiveRow =
    isInteractive &&
    normalizedActive.length > 0 &&
    rows.some((row) => row.key.trim().toLowerCase() === normalizedActive);

  return (
    <section
      data-testid={testId}
      className="min-w-0 max-w-full space-y-3.5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2 className="text-lg">{title}</h2>
        {isInteractive ? (
          <div className="al-print-hide flex flex-wrap items-center gap-1.5 text-[11px] print:hidden">
            <span style={{ color: "var(--al-on-surface-muted)" }}>
              Click any row to cross-filter
            </span>
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider",
                hasActiveRow
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-transparent bg-[var(--al-gray-bg)] text-[var(--al-gray-fg)]",
              )}
            >
              {hasActiveRow ? "Active" : "Filter"}
            </span>
          </div>
        ) : null}
      </div>

      <div className="space-y-2.5">
        {rows.map((row) => {
          const pctValue =
            row.hit_rate == null || !Number.isFinite(row.hit_rate)
              ? 0
              : Math.max(0, Math.min(100, row.hit_rate * 100));
          const fillColor = hitRateBarColor(row.hit_rate);
          const isActive =
            isInteractive &&
            normalizedActive.length > 0 &&
            row.key.trim().toLowerCase() === normalizedActive;

          const rowContent = (
            <>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="inline-block size-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: "var(--al-gold)" }}
                    />
                  ) : null}
                  <span className="truncate font-medium text-[var(--al-on-surface)]">
                    {row.key}
                  </span>
                </div>
                <div className="shrink-0 tabular-nums text-xs">
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        row.hit_rate == null
                          ? "var(--al-on-surface-muted)"
                          : "var(--al-on-surface)",
                    }}
                  >
                    {row.hit_rate == null ? "—" : pct(row.hit_rate)}
                  </span>{" "}
                  <span style={{ color: "var(--al-on-surface-muted)" }}>
                    ({row.correct}/{row.n})
                  </span>
                </div>
              </div>
              <div
                className="bar-track"
                role="progressbar"
                aria-label={`${row.key} hit rate`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(pctValue)}
              >
                <div
                  className="bar-fill al-bar-fill-smooth"
                  style={{
                    width: `${pctValue.toFixed(1)}%`,
                    backgroundColor: fillColor,
                  }}
                />
              </div>
            </>
          );

          if (isInteractive) {
            return (
              <button
                key={row.key}
                type="button"
                onClick={() => onSelect(row.key)}
                aria-pressed={isActive}
                data-active={isActive}
                className={cn(
                  "al-row-interactive block w-full min-w-0 space-y-1.5 rounded-xl border px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isActive
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-xs dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-transparent",
                )}
              >
                {rowContent}
              </button>
            );
          }

          return (
            <div key={row.key} className="space-y-1.5 text-sm">
              {rowContent}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function MarketEvaluationSnapshot({
  data,
  market,
  horizon,
}: {
  data: PerformanceReportWithHorizon;
  market: MarketId;
  horizon: string;
}) {
  const benchmarkSymbol = market === "hk" ? "^HSI" : "SPY";
  const marketTag = market === "hk" ? "HK · HKD" : "US · USD";
  const horizonLabel = horizon === "all" ? "All horizons" : horizonChipLabel(horizon);

  const scored = Math.max(0, data.counts.scored ?? 0);
  const pending = Math.max(0, data.counts.pending ?? 0);
  const totalTracked = scored + pending;
  const scoredPct = totalTracked > 0 ? (scored / totalTracked) * 100 : 0;
  const pendingPct = totalTracked > 0 ? (pending / totalTracked) * 100 : 0;

  const effectiveCoverage =
    data.coverage_rate != null && Number.isFinite(data.coverage_rate)
      ? data.coverage_rate
      : data.counts.directional_scored != null && scored > 0
        ? data.counts.directional_scored / scored
        : null;

  const directionalCount = data.counts.directional_scored ?? scored;
  const holdCount = (data.counts.neutral_scored ?? 0) + (data.counts.abstained ?? 0);

  return (
    <section
      data-testid="breakdown-by-market"
      aria-label="Market & Evaluation Snapshot"
      className="flex min-w-0 max-w-full flex-col justify-between gap-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="al-eyebrow inline-flex items-center gap-1.5">
            <Globe2 className="size-3 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
            Regime context
          </div>
          <h2 className="mt-0.5 text-lg">Market &amp; Evaluation Snapshot</h2>
        </div>
        <Pill variant="gold" className="shrink-0 uppercase tracking-wider">
          {marketTag}
        </Pill>
      </div>

      {/* By market hit-rate bars */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
            By market
          </h3>
          <span
            className="font-mono text-[11px]"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {horizonLabel}
          </span>
        </div>

        {data.by_market.length === 0 ? (
          <div
            role="status"
            className="rounded-xl border border-dashed px-3.5 py-3 text-xs"
            style={{
              borderColor: "var(--al-outline)",
              color: "var(--al-on-surface-muted)",
            }}
          >
            No market breakdown rows in this filter yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {data.by_market.map((row) => {
              const pctValue =
                row.hit_rate == null || !Number.isFinite(row.hit_rate)
                  ? 0
                  : Math.max(0, Math.min(100, row.hit_rate * 100));
              const fillColor = hitRateBarColor(row.hit_rate);
              const marketName =
                row.key.trim().toLowerCase() === "hk"
                  ? "Hong Kong"
                  : row.key.trim().toLowerCase() === "us"
                    ? "United States"
                    : null;

              return (
                <div key={row.key} className="space-y-1.5 text-sm">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="truncate font-mono font-semibold uppercase text-[var(--al-on-surface)]">
                        {row.key}
                      </span>
                      {marketName ? (
                        <span
                          className="truncate text-xs"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {marketName}
                        </span>
                      ) : null}
                    </div>
                    <div className="shrink-0 tabular-nums text-xs">
                      <span
                        className="font-semibold"
                        style={{
                          color:
                            row.hit_rate == null
                              ? "var(--al-on-surface-muted)"
                              : "var(--al-on-surface)",
                        }}
                      >
                        {row.hit_rate == null ? "—" : pct(row.hit_rate)}
                      </span>{" "}
                      <span style={{ color: "var(--al-on-surface-muted)" }}>
                        ({row.correct}/{row.n})
                      </span>
                    </div>
                  </div>
                  <div
                    className="bar-track"
                    role="progressbar"
                    aria-label={`${row.key} hit rate`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(pctValue)}
                  >
                    <div
                      className="bar-fill al-bar-fill-smooth"
                      style={{
                        width: `${pctValue.toFixed(1)}%`,
                        backgroundColor: fillColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2x2 Regime Stats Grid */}
      <div
        data-testid="market-snapshot-stats"
        className="grid grid-cols-2 gap-2.5"
      >
        <div
          className="space-y-1 rounded-xl border bg-[var(--al-surface-elevated)] px-3 py-2.5"
          style={{ borderColor: "var(--al-outline)" }}
        >
          <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
            Active Benchmark
          </div>
          <div className="font-mono text-base font-extrabold tabular-nums text-[var(--al-on-surface)]">
            {benchmarkSymbol}
          </div>
          <div
            className="truncate text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {data.baselines.benchmark_avg_pct != null
              ? `Avg move ${points(data.baselines.benchmark_avg_pct)}`
              : market === "hk"
                ? "Hang Seng Index"
                : "S&P 500 ETF"}
          </div>
        </div>

        <div
          className="space-y-1 rounded-xl border bg-[var(--al-surface-elevated)] px-3 py-2.5"
          style={{ borderColor: "var(--al-outline)" }}
        >
          <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
            Active Coverage
          </div>
          <div className="font-mono text-base font-extrabold tabular-nums text-[var(--al-on-surface)]">
            {pct(effectiveCoverage, 0)}
          </div>
          <div
            className="truncate text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {directionalCount} directional · {holdCount} hold
          </div>
        </div>

        <div
          className="space-y-1 rounded-xl border bg-[var(--al-surface-elevated)] px-3 py-2.5"
          style={{ borderColor: "var(--al-outline)" }}
        >
          <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
            Mean Followed Return
          </div>
          <div
            className="font-mono text-base font-extrabold tabular-nums"
            style={{ color: signedReturnColor(data.avg_followed_return_pct) }}
          >
            {points(data.avg_followed_return_pct)}
          </div>
          <div
            className="truncate text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {data.median_followed_return_pct != null
              ? `Median ${points(data.median_followed_return_pct)}`
              : "Long or short the call"}
          </div>
        </div>

        <div
          className="space-y-1 rounded-xl border bg-[var(--al-surface-elevated)] px-3 py-2.5"
          style={{ borderColor: "var(--al-outline)" }}
        >
          <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
            Mean Excess Return
          </div>
          <div
            className="font-mono text-base font-extrabold tabular-nums"
            style={{ color: signedReturnColor(data.avg_excess_followed_pct) }}
          >
            {points(data.avg_excess_followed_pct)}
          </div>
          <div
            className="truncate text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            vs {benchmarkSymbol}
            {data.sharpe != null ? ` · Sharpe ${data.sharpe.toFixed(2)}` : ""}
          </div>
        </div>
      </div>

      {/* Resolution Progress Bar */}
      <div
        data-testid="resolution-progress"
        className="space-y-2 rounded-xl border bg-[var(--al-surface-elevated)] px-3.5 py-3"
        style={{ borderColor: "var(--al-outline)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--al-on-surface)]">
            Resolution Progress
          </span>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)]">
            {scored} scored · {pending} pending
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Resolution progress"
          aria-valuemin={0}
          aria-valuemax={Math.max(totalTracked, 1)}
          aria-valuenow={scored}
          aria-valuetext={`${scored} scored, ${pending} pending (${scoredPct.toFixed(0)}%)`}
          className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
        >
          {scoredPct > 0 ? (
            <div
              className="al-bar-fill-smooth h-full"
              style={{
                width: `${scoredPct.toFixed(1)}%`,
                backgroundColor: "var(--al-bullish)",
              }}
            />
          ) : null}
          {pendingPct > 0 ? (
            <div
              className="al-bar-fill-smooth h-full"
              style={{
                width: `${pendingPct.toFixed(1)}%`,
                backgroundColor: "var(--al-amber-bold)",
                opacity: 0.65,
              }}
            />
          ) : null}
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <div className="flex items-center gap-3 font-mono">
            <span className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full"
                style={{ backgroundColor: "var(--al-bullish)" }}
              />
              {scoredPct.toFixed(0)}% resolved
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full"
                style={{ backgroundColor: "var(--al-amber-bold)", opacity: 0.75 }}
              />
              {pendingPct.toFixed(0)}% pending
            </span>
          </div>
          <span className="font-mono">
            {data.meaningful
              ? `Threshold met (${scored}/${data.meaningful_min}+)`
              : `${scored}/${data.meaningful_min} toward significance`}
          </span>
        </div>
      </div>
    </section>
  );
}

interface ActiveFilterChip {
  id: string;
  label: string;
  value: string;
  ariaLabel: string;
  onRemove: () => void;
}

function ActiveFilterBanner({
  chips,
  isUpdating,
  onResetAll,
}: {
  chips: ActiveFilterChip[];
  isUpdating: boolean;
  onResetAll: () => void;
}) {
  if (!chips.length) return null;

  return (
    <section
      role="region"
      aria-label="Active filters"
      data-testid="active-filters-banner"
      className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2.5 shadow-2xs print:hidden"
      style={{ borderColor: "var(--al-gold)" }}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="al-eyebrow mr-1 inline-flex shrink-0 items-center gap-1.5">
          <Filter className="size-3 shrink-0" aria-hidden="true" style={{ color: "var(--al-gold)" }} />
          Active filters
        </span>
        {chips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={chip.onRemove}
            aria-label={chip.ariaLabel}
            data-testid={`active-filter-chip-${chip.id}`}
            className="inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fcf2d6] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <span className="shrink-0 text-[11px] font-medium opacity-80">
              {chip.label}:
            </span>
            <span className="truncate font-mono text-[11px] font-bold">
              {chip.value}
            </span>
            <X className="size-3 shrink-0" aria-hidden="true" />
          </button>
        ))}
        {isUpdating ? (
          <span className="text-[11px] font-medium" style={{ color: "var(--al-on-surface-muted)" }}>
            Updating…
          </span>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onResetAll}
        className="al-chip-btn shrink-0"
      >
        <RotateCcw className="size-3" aria-hidden="true" />
        Reset all
      </button>
    </section>
  );
}

function computeBestVsWorstPair(
  rows: TickerAttributionRow[],
): { top: TickerAttributionRow; bottom: TickerAttributionRow } | null {
  const evaluated = rows.filter(
    (row) => row.ticker.trim().length > 0 && row.scored > 0,
  );
  if (evaluated.length < 2) return null;

  const ranked = [...evaluated].sort((a, b) => {
    const hrA = a.hitRate ?? -1;
    const hrB = b.hitRate ?? -1;
    if (hrB !== hrA) return hrB - hrA;

    const retA = a.avgReturnPct ?? Number.NEGATIVE_INFINITY;
    const retB = b.avgReturnPct ?? Number.NEGATIVE_INFINITY;
    if (retB !== retA) return retB - retA;

    const exA = a.avgExcessPct ?? Number.NEGATIVE_INFINITY;
    const exB = b.avgExcessPct ?? Number.NEGATIVE_INFINITY;
    if (exB !== exA) return exB - exA;

    if (b.scored !== a.scored) return b.scored - a.scored;
    return a.ticker.localeCompare(b.ticker);
  });

  const top = ranked[0];
  const bottom = ranked[ranked.length - 1];
  if (!top || !bottom || top.ticker === bottom.ticker) return null;

  return { top, bottom };
}

type AttributionSortKey = "calls" | "accuracy" | "return";

const ATTRIBUTION_SORT_OPTIONS: ReadonlyArray<{
  key: AttributionSortKey;
  label: string;
}> = [
  { key: "calls", label: "Calls" },
  { key: "accuracy", label: "Hit Rate %" },
  { key: "return", label: "Avg Return" },
];

const ATTRIBUTION_SORT_LABELS: Record<AttributionSortKey, string> = {
  calls: "Calls",
  accuracy: "Hit Rate %",
  return: "Avg Return",
};

function sortTickerAttributionRows(
  rows: readonly TickerAttributionRow[],
  sortKey: AttributionSortKey,
): TickerAttributionRow[] {
  return [...rows].sort((a, b) => {
    if (sortKey === "accuracy") {
      const aHas = a.hitRate != null && Number.isFinite(a.hitRate);
      const bHas = b.hitRate != null && Number.isFinite(b.hitRate);
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (aHas && bHas && (b.hitRate as number) !== (a.hitRate as number)) {
        return (b.hitRate as number) - (a.hitRate as number);
      }
      if (b.scored !== a.scored) return b.scored - a.scored;
      const retA =
        a.avgReturnPct != null && Number.isFinite(a.avgReturnPct)
          ? a.avgReturnPct
          : Number.NEGATIVE_INFINITY;
      const retB =
        b.avgReturnPct != null && Number.isFinite(b.avgReturnPct)
          ? b.avgReturnPct
          : Number.NEGATIVE_INFINITY;
      if (retB !== retA) return retB - retA;
      return a.ticker.localeCompare(b.ticker);
    }

    if (sortKey === "return") {
      const aHas = a.avgReturnPct != null && Number.isFinite(a.avgReturnPct);
      const bHas = b.avgReturnPct != null && Number.isFinite(b.avgReturnPct);
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (
        aHas &&
        bHas &&
        (b.avgReturnPct as number) !== (a.avgReturnPct as number)
      ) {
        return (b.avgReturnPct as number) - (a.avgReturnPct as number);
      }
      const hrA =
        a.hitRate != null && Number.isFinite(a.hitRate) ? a.hitRate : -1;
      const hrB =
        b.hitRate != null && Number.isFinite(b.hitRate) ? b.hitRate : -1;
      if (hrB !== hrA) return hrB - hrA;
      if (b.scored !== a.scored) return b.scored - a.scored;
      return a.ticker.localeCompare(b.ticker);
    }

    if (b.scored !== a.scored) return b.scored - a.scored;
    const hrA =
      a.hitRate != null && Number.isFinite(a.hitRate) ? a.hitRate : -1;
    const hrB =
      b.hitRate != null && Number.isFinite(b.hitRate) ? b.hitRate : -1;
    if (hrB !== hrA) return hrB - hrA;
    if (b.pending !== a.pending) return b.pending - a.pending;
    return a.ticker.localeCompare(b.ticker);
  });
}

function buildTickerAttributionMarkdown(
  rows: readonly TickerAttributionRow[],
  sortKey: AttributionSortKey,
): string {
  const sortLabel = ATTRIBUTION_SORT_LABELS[sortKey];
  const lines: string[] = [
    `# MarketPulse Per-Ticker Attribution (Sorted by ${sortLabel})`,
    "",
    "| Ticker | Company | Hit Rate | Scored | Avg Return | vs Benchmark |",
    "| --- | --- | --- | --- | --- | --- |",
  ];

  for (const row of rows) {
    const tickerCell = escapeMarkdownCell(row.ticker);
    const companyCell = row.companyLabel
      ? escapeMarkdownCell(row.companyLabel)
      : "—";
    const hitRateCell = row.hitRate != null ? pct(row.hitRate) : "—";
    const scoredCell =
      row.scored > 0
        ? `${row.correct}/${row.scored}${row.pending > 0 ? ` (${row.pending} pending)` : ""}`
        : row.pending > 0
          ? `0/0 (${row.pending} pending)`
          : "0/0";
    const avgReturnCell = points(row.avgReturnPct);
    const excessCell =
      row.avgExcessPct != null
        ? `${points(row.avgExcessPct)} (${row.benchmark})`
        : "—";
    lines.push(
      `| ${tickerCell} | ${companyCell} | ${hitRateCell} | ${scoredCell} | ${avgReturnCell} | ${excessCell} |`,
    );
  }

  return lines.join("\n");
}

function PerTickerAttribution({
  rows,
  selectedTicker,
  ownedTickerSet,
  myBookOnly,
  pinnedTickerSet,
  pinnedOnly,
  onToggleTicker,
  onClearTicker,
}: {
  rows: TickerAttributionRow[];
  selectedTicker: string | null;
  ownedTickerSet: ReadonlySet<string>;
  myBookOnly: boolean;
  pinnedTickerSet: ReadonlySet<string>;
  pinnedOnly: boolean;
  onToggleTicker: (ticker: string) => void;
  onClearTicker: () => void;
}) {
  const [sortKey, setSortKey] = useState<AttributionSortKey>("calls");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle",
  );
  const copyTimerRef = useRef<number | null>(null);
  const copyRequestSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const bestVsWorstPair = computeBestVsWorstPair(rows);
  const sortedRows = useMemo(
    () => sortTickerAttributionRows(rows, sortKey),
    [rows, sortKey],
  );

  function handleSelectSort(nextKey: AttributionSortKey) {
    if (nextKey === sortKey) return;
    setSortKey(nextKey);
    playDeskSound("tick");
    copyRequestSeqRef.current += 1;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setCopyState("idle");
  }

  async function handleCopyMatrix() {
    if (sortedRows.length === 0) return;
    const requestSeq = ++copyRequestSeqRef.current;
    const markdown = buildTickerAttributionMarkdown(sortedRows, sortKey);
    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }
    if (!isMountedRef.current || requestSeq !== copyRequestSeqRef.current) {
      return;
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    if (copied) {
      playDeskSound("complete");
      setCopyState("copied");
    } else {
      setCopyState("error");
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      if (isMountedRef.current) {
        setCopyState("idle");
      }
    }, 2000);
  }

  return (
    <section
      data-testid="ticker-attribution-section"
      className="min-w-0 max-w-full space-y-3.5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="al-eyebrow">Attribution matrix</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <h2 className="text-lg">Per-Ticker Attribution</h2>
            {myBookOnly ? (
              <span
                data-testid="ticker-attribution-my-book-badge"
                className="inline-flex items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                My Book · {rows.length}{" "}
                {rows.length === 1 ? "ticker" : "tickers"}
              </span>
            ) : null}
            {pinnedOnly ? (
              <span
                data-testid="ticker-attribution-pinned-badge"
                className="inline-flex items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                ★ Pinned · {rows.length}{" "}
                {rows.length === 1 ? "ticker" : "tickers"}
              </span>
            ) : null}
            {selectedTicker ? (
              <span
                data-testid="ticker-attribution-active-badge"
                className="inline-flex items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                Filtered: {selectedTicker}
              </span>
            ) : null}
          </div>
        </div>

        <div className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden">
          {rows.length > 1 ? (
            <div
              data-testid="perf-attribution-sort-bar"
              role="radiogroup"
              aria-label="Sort per-ticker attribution"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {ATTRIBUTION_SORT_OPTIONS.map((option) => {
                const active = sortKey === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-active={active ? "true" : "false"}
                    data-testid={`perf-attribution-sort-${option.key}`}
                    onClick={() => handleSelectSort(option.key)}
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      active
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          ) : null}
          {sortedRows.length > 0 ? (
            <button
              type="button"
              data-testid="perf-attribution-copy-btn"
              data-copied={copyState === "copied" ? "true" : "false"}
              data-copy-state={copyState}
              onClick={() => void handleCopyMatrix()}
              aria-label={
                copyState === "copied"
                  ? "Copied per-ticker attribution matrix"
                  : copyState === "error"
                    ? "Copy per-ticker attribution matrix failed"
                    : "Copy per-ticker attribution matrix as Markdown"
              }
              title="Copy sorted per-ticker attribution matrix as Markdown"
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                copyState === "copied"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
                  : copyState === "error"
                    ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[var(--al-gold)]",
              )}
            >
              {copyState === "copied" ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : copyState === "error" ? (
                <>
                  <X className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy failed</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Matrix</span>
                </>
              )}
            </button>
          ) : null}
          {bestVsWorstPair ? (
            <Link
              href={`/tickers?ticker=${encodeURIComponent(bestVsWorstPair.top.ticker)}&compare=${encodeURIComponent(bestVsWorstPair.bottom.ticker)}`}
              data-testid="performance-best-vs-worst-link"
              title={`Compare top performer ${bestVsWorstPair.top.ticker} vs bottom performer ${bestVsWorstPair.bottom.ticker} on Decision Desk`}
              className="al-chip-btn al-print-hide min-w-0 max-w-full shrink-0 whitespace-nowrap text-[var(--al-on-surface)] no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden"
            >
              <Scale
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="truncate">
                Compare {bestVsWorstPair.top.ticker} vs {bestVsWorstPair.bottom.ticker}
              </span>
            </Link>
          ) : null}
          {selectedTicker ? (
            <button
              type="button"
              onClick={onClearTicker}
              className="al-chip-btn"
            >
              Show all tickers
            </button>
          ) : (
            <span className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
              Click any ticker to drill down
            </span>
          )}
        </div>
      </div>

      {sortedRows.length === 0 ? (
        <div
          role="status"
          className="rounded-xl border border-dashed px-4 py-5 text-center text-xs"
          style={{
            borderColor: "var(--al-outline)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          No calls to attribute in this filter yet.
        </div>
      ) : (
        <div className="space-y-2">
          {sortedRows.map((row) => {
            const isSelected =
              selectedTicker != null &&
              normalizeCanonicalTicker(selectedTicker) ===
                normalizeCanonicalTicker(row.ticker);
            const canonicalTicker = normalizeCanonicalTicker(row.ticker);
            const isOwned = ownedTickerSet.has(canonicalTicker);
            const isPinned = pinnedTickerSet.has(canonicalTicker);
            const pctValue =
              row.hitRate == null || !Number.isFinite(row.hitRate)
                ? 0
                : Math.max(0, Math.min(100, row.hitRate * 100));
            const fillColor = hitRateBarColor(row.hitRate);

            return (
              <div
                key={row.ticker}
                data-testid={`ticker-attribution-row-${row.ticker}`}
                data-active={isSelected}
                className={cn(
                  "al-row-interactive flex min-w-0 items-start gap-2 rounded-xl border p-2.5 sm:items-center sm:gap-3 sm:px-3.5 sm:py-3",
                  isSelected
                    ? "border-[var(--al-gold)] bg-[#fef9eb] shadow-xs dark:bg-[#241d0c]"
                    : "border-[var(--al-outline)] bg-transparent",
                )}
              >
                <button
                  type="button"
                  onClick={() => onToggleTicker(row.ticker)}
                  aria-pressed={isSelected}
                  data-active={isSelected}
                  className="grid min-w-0 flex-1 cursor-pointer grid-cols-1 gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.35fr)_auto] sm:items-center sm:gap-4"
                >
                  {/* Ticker & company label */}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isSelected ? (
                        <span
                          aria-hidden="true"
                          className="inline-block size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: "var(--al-gold)" }}
                        />
                      ) : null}
                      <span className="font-mono text-sm font-bold text-[var(--al-on-surface)]">
                        {row.ticker}
                      </span>
                      {isOwned ? (
                        <span
                          data-testid={`perf-in-book-badge-${row.ticker}`}
                          className="inline-flex shrink-0 items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        >
                          In Book
                        </span>
                      ) : null}
                      {isPinned ? (
                        <span
                          data-testid="perf-pinned-badge"
                          className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        >
                          ★ Pinned
                        </span>
                      ) : null}
                      {row.pending > 0 ? (
                        <span
                          className="rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                          style={{
                            backgroundColor: "var(--al-gray-bg)",
                            color: "var(--al-gray-fg)",
                          }}
                        >
                          {row.pending} pending
                        </span>
                      ) : null}
                    </div>
                    {row.companyLabel ? (
                      <div
                        className="truncate text-xs"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {row.companyLabel}
                      </div>
                    ) : null}
                  </div>

                  {/* Hit-rate progress bar */}
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                      <span
                        className="font-semibold"
                        style={{
                          color:
                            row.hitRate == null
                              ? "var(--al-on-surface-muted)"
                              : "var(--al-on-surface)",
                        }}
                      >
                        {row.hitRate == null ? "—" : pct(row.hitRate)}
                      </span>
                      <span style={{ color: "var(--al-on-surface-muted)" }}>
                        {row.scored > 0
                          ? `${row.correct}/${row.scored}`
                          : "awaiting"}
                      </span>
                    </div>
                    <div
                      className="bar-track"
                      role="progressbar"
                      aria-label={`${row.ticker} hit rate`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(pctValue)}
                    >
                      <div
                        className="bar-fill al-bar-fill-smooth"
                        style={{
                          width: `${pctValue.toFixed(1)}%`,
                          backgroundColor: fillColor,
                        }}
                      />
                    </div>
                  </div>

                  {/* Avg Return & Avg Excess vs benchmark */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:justify-end">
                    <div className="min-w-[70px] sm:text-right">
                      <div
                        className="text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Avg Return
                      </div>
                      <div
                        className="font-mono text-xs font-semibold tabular-nums"
                        style={{ color: signedReturnColor(row.avgReturnPct) }}
                      >
                        {points(row.avgReturnPct)}
                      </div>
                    </div>
                    <div className="min-w-[78px] sm:text-right">
                      <div
                        className="text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        vs {row.benchmark}
                      </div>
                      <div
                        className="font-mono text-xs font-semibold tabular-nums"
                        style={{ color: signedReturnColor(row.avgExcessPct) }}
                      >
                        {points(row.avgExcessPct)}
                      </div>
                    </div>
                  </div>
                </button>

                <Link
                  href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
                  title={`Open ${row.ticker} on Decision Desk`}
                  className="al-print-hide inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden"
                  style={{
                    borderColor: "var(--al-outline)",
                    backgroundColor: "var(--al-surface-elevated)",
                    color: "var(--al-on-surface)",
                  }}
                >
                  Desk ↗
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function resultPill(call: PerformanceCall): { label: string; variant: PillVariant } {
  if (call.correct == null && call.change_pct == null) return { label: "pending", variant: "gray" };
  if (call.correct == null) return { label: "unscored", variant: "gray" };
  return call.correct ? { label: "hit", variant: "green" } : { label: "miss", variant: "red" };
}

function buildCallOutcomeContext(
  call: PerformanceCall,
): SignalQuickInspectOutcomeContext {
  const result = resultPill(call);
  const isHk =
    (call.ticker ?? "").trim().toUpperCase().endsWith(".HK") ||
    call.market?.toLowerCase() === "hk";
  const variant: "green" | "red" | "gray" =
    result.variant === "green"
      ? "green"
      : result.variant === "red"
        ? "red"
        : "gray";
  return {
    label: result.label.toUpperCase(),
    variant,
    returnPct: call.change_pct,
    benchmarkTicker: isHk ? "^HSI" : "SPY",
    excessPct: call.excess_return_pct,
  };
}

function buildHouseCallOutcomeContext(
  call: PerformanceCall,
): HouseVerdictOutcomeContext {
  const base = buildCallOutcomeContext(call);
  return {
    ...base,
    action: call.direction,
    conviction: call.conviction,
    createdAt: call.created_at,
  };
}

const DEFAULT_VISIBLE_CALLS = 10;

const BENCHMARK_PROOF_METRICS = [
  {
    label: "Active Dir. Hit",
    value: "80.0%",
    sub: "Directional calls",
  },
  {
    label: "Wilson 95% CI",
    value: "58.4%–91.9%",
    sub: "Above 50% coin flip",
  },
  {
    label: "Binomial p-value",
    value: "p = 0.0139",
    sub: "Significant",
  },
  {
    label: "Excess vs Index",
    value: "+2.08%",
    sub: "vs SPY / ^HSI (5d)",
  },
  {
    label: "Citation Grounding",
    value: "98.8%",
    sub: "Source-verified",
  },
  {
    label: "Lookahead Leaks",
    value: "0/32",
    sub: "Strict cutoff",
  },
] as const;

const BENCHMARK_EVAL_32CELL = {
  active_hit_rate_pct: 80.0,
  wilson_95_ci: "58.4%-91.9%",
  binomial_p_value: 0.0139,
  excess_return_5d_pct: 2.08,
  citation_grounding_pct: 98.8,
  lookahead_leaks: "0/32",
} as const;

type AuditablePerformanceCall = PerformanceCall & {
  signal?: string | null;
  entry_price?: number | null;
  exit_price_5d?: number | null;
  price_at_report?: number | null;
  price_1w_later?: number | null;
  actual_change_1w?: number | null;
  excess_return_5d?: number | null;
  evaluated_at?: string | null;
};

interface AuditLedgerResolvedCall {
  ticker: string;
  signal: string | null;
  price_at_report: number | null;
  price_1w_later: number | null;
  actual_change_1w: number | null;
  excess_return_5d: number | null;
  correct: boolean;
  source: string;
}

interface PerformanceAuditLedger {
  exported_at: string;
  market: MarketId;
  benchmark_eval_32cell: typeof BENCHMARK_EVAL_32CELL;
  live_summary: {
    hit_rate: number | null;
    avg_followed_return_pct: number | null;
    avg_excess_return_pct: number | null;
    n_total: number;
    n_scored: number;
  };
  resolved_calls: AuditLedgerResolvedCall[];
}

function buildPerformanceAuditLedger(
  data: PerformanceReportWithHorizon,
  market: MarketId,
  now: Date = new Date(),
  callsOverride?: PerformanceCall[],
): PerformanceAuditLedger {
  const sourceCalls = (callsOverride ?? data.calls) as AuditablePerformanceCall[];
  const resolvedCalls: AuditLedgerResolvedCall[] = sourceCalls
    .filter(
      (call): call is AuditablePerformanceCall & { correct: boolean } =>
        typeof call.correct === "boolean",
    )
    .map((call) => ({
      ticker: call.ticker,
      signal: call.signal ?? call.direction ?? null,
      price_at_report: call.price_at_report ?? null,
      price_1w_later: call.price_1w_later ?? null,
      actual_change_1w: call.actual_change_1w ?? call.change_pct ?? null,
      excess_return_5d: call.excess_return_5d ?? call.excess_return_pct ?? null,
      correct: call.correct,
      source: call.source,
    }));

  const isFilteredOverride =
    callsOverride != null && callsOverride.length !== data.calls.length;

  return {
    exported_at: now.toISOString(),
    market,
    benchmark_eval_32cell: { ...BENCHMARK_EVAL_32CELL },
    live_summary: {
      hit_rate: data.hit_rate ?? null,
      avg_followed_return_pct: data.avg_followed_return_pct ?? null,
      avg_excess_return_pct: data.avg_excess_followed_pct ?? null,
      n_total: isFilteredOverride
        ? sourceCalls.length
        : (data.counts?.calls ?? data.calls.length),
      n_scored: isFilteredOverride
        ? resolvedCalls.length
        : (data.counts?.scored ?? resolvedCalls.length),
    },
    resolved_calls: resolvedCalls,
  };
}

function csvEscape(
  value: string | number | boolean | null | undefined,
): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" && !Number.isFinite(value)) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildPerformanceAuditCsv(
  market: MarketId,
  data: PerformanceReportWithHorizon,
  callsOverride?: PerformanceCall[],
): string {
  const activeMarket = market.trim().toLowerCase();
  const header = [
    "ticker",
    "source",
    "signal",
    "entry_price",
    "exit_price_5d",
    "actual_change_5d_pct",
    "excess_return_5d_pct",
    "outcome",
    "evaluated_at",
  ].join(",");

  const rows = ((callsOverride ?? data.calls) as AuditablePerformanceCall[])
    .filter((call) => {
      if (
        activeMarket &&
        call.market &&
        call.market.trim().toLowerCase() !== activeMarket
      ) {
        return false;
      }
      const actualChange = call.actual_change_1w ?? call.change_pct ?? null;
      return call.correct != null || actualChange != null;
    })
    .map((call) => {
      const entryPrice = call.entry_price ?? call.price_at_report ?? null;
      const exitPrice = call.exit_price_5d ?? call.price_1w_later ?? null;
      const actualChange = call.actual_change_1w ?? call.change_pct ?? null;
      const excessReturn =
        call.excess_return_5d ?? call.excess_return_pct ?? null;
      const outcome =
        call.correct === true
          ? "HIT"
          : call.correct === false
            ? "MISS"
            : "NEUTRAL";
      const evaluatedAt = call.evaluated_at ?? call.created_at ?? "";

      return [
        csvEscape(call.ticker),
        csvEscape(call.source),
        csvEscape(call.signal ?? call.direction ?? ""),
        csvEscape(entryPrice),
        csvEscape(exitPrice),
        csvEscape(actualChange),
        csvEscape(excessReturn),
        csvEscape(outcome),
        csvEscape(evaluatedAt),
      ].join(",");
    });

  return [header, ...rows].join("\n");
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

interface TrackRecordMarkdownInput {
  data: PerformanceReportWithHorizon;
  market: MarketId;
  horizon: string;
  source: string;
  analyst: string;
  selectedTicker: string | null;
  myBookOnly?: boolean;
  pinnedOnly?: boolean;
  dateFrom: string;
  dateTo: string;
  visibleCalls: PerformanceCall[];
  tickerAttributionRows: TickerAttributionRow[];
  now?: Date;
}

function buildTrackRecordMarkdown({
  data,
  market,
  horizon,
  source,
  analyst,
  selectedTicker,
  myBookOnly = false,
  pinnedOnly = false,
  dateFrom,
  dateTo,
  visibleCalls,
  tickerAttributionRows,
  now = new Date(),
}: TrackRecordMarkdownInput): string {
  const snapshotDate = now.toISOString().slice(0, 10);
  const scopeLabel = market === "hk" ? "HKEX" : "US";
  const benchmarkSymbol = market === "hk" ? "^HSI" : "SPY";
  const horizonLabel =
    horizon === "all" ? "All horizons" : horizonChipLabel(horizon);
  const deskLabel =
    source === "house" ? "House" : source === "analyst" ? "Analyst" : "All";
  const trimmedAnalyst = analyst.trim();
  const normalizedTicker = selectedTicker
    ? selectedTicker.trim().toUpperCase()
    : null;

  const isClientScoped = Boolean(normalizedTicker || myBookOnly || pinnedOnly);
  const scopedAttribution = isClientScoped
    ? aggregateTickerAttribution(visibleCalls)
    : tickerAttributionRows;
  const topScoredTickers = scopedAttribution
    .filter((row) => row.scored > 0)
    .slice(0, 8);

  let scoredCallsDisplay: string;
  let hitRateDisplay: string;
  let avgReturnDisplay: string;
  let avgExcessDisplay: string;
  let pendingTotalDisplay: string;

  if (isClientScoped) {
    let scoredCount = 0;
    let correctCount = 0;
    let pendingCount = 0;
    let returnSum = 0;
    let returnCount = 0;
    let excessSum = 0;
    let excessCount = 0;

    for (const call of visibleCalls) {
      if (call.correct != null) {
        scoredCount += 1;
        if (call.correct) {
          correctCount += 1;
        }
      } else if (call.change_pct == null) {
        pendingCount += 1;
      }

      if (
        typeof call.change_pct === "number" &&
        Number.isFinite(call.change_pct)
      ) {
        returnSum += call.change_pct;
        returnCount += 1;
      }
      if (
        typeof call.excess_return_pct === "number" &&
        Number.isFinite(call.excess_return_pct)
      ) {
        excessSum += call.excess_return_pct;
        excessCount += 1;
      }
    }

    const totalCount = visibleCalls.length;
    const scopedBenchmark =
      normalizedTicker && scopedAttribution[0]
        ? scopedAttribution[0].benchmark
        : benchmarkSymbol;
    scoredCallsDisplay = String(scoredCount);
    hitRateDisplay =
      scoredCount > 0
        ? `${pct(correctCount / scoredCount)} (${correctCount}/${scoredCount})`
        : "—";
    avgReturnDisplay = points(returnCount > 0 ? returnSum / returnCount : null);
    avgExcessDisplay =
      excessCount > 0
        ? `${points(excessSum / excessCount)} (vs ${scopedBenchmark})`
        : "—";
    pendingTotalDisplay = `${pendingCount} pending / ${totalCount} total`;
  } else {
    const scoredCount = data.counts.scored ?? 0;
    const pendingCount = data.counts.pending ?? 0;
    const totalCount = data.counts.calls ?? visibleCalls.length;
    const effectiveHitRate = data.directional_hit_rate ?? data.hit_rate;
    const hitFraction =
      data.directional_hit_rate != null &&
      data.counts.directional_scored != null &&
      data.counts.directional_scored > 0
        ? ` (${data.counts.directional_correct ?? 0}/${data.counts.directional_scored})`
        : scoredCount > 0
          ? ` (${data.counts.correct}/${scoredCount})`
          : "";

    scoredCallsDisplay = String(scoredCount);
    hitRateDisplay =
      effectiveHitRate != null ? `${pct(effectiveHitRate)}${hitFraction}` : "—";
    avgReturnDisplay = points(data.avg_followed_return_pct);
    avgExcessDisplay =
      data.avg_excess_followed_pct != null
        ? `${points(data.avg_excess_followed_pct)} (vs ${benchmarkSymbol})`
        : "—";
    pendingTotalDisplay = `${pendingCount} pending / ${totalCount} total`;
  }

  const filterMeta: string[] = [
    `**Desk:** ${deskLabel}`,
    `**Benchmark:** ${
      data.baselines.benchmark_avg_pct != null
        ? `${benchmarkSymbol} (${points(data.baselines.benchmark_avg_pct)})`
        : benchmarkSymbol
    }`,
  ];
  if (trimmedAnalyst) {
    filterMeta.push(`**Analyst:** ${escapeMarkdownCell(trimmedAnalyst)}`);
  }
  if (myBookOnly && pinnedOnly) {
    filterMeta.push("**Scope:** My Book · Pinned Only");
  } else if (myBookOnly) {
    filterMeta.push("**Scope:** My Book");
  } else if (pinnedOnly) {
    filterMeta.push("**Scope:** Pinned Only");
  }
  if (normalizedTicker) {
    filterMeta.push(`**Ticker:** ${escapeMarkdownCell(normalizedTicker)}`);
  }
  if (dateFrom || dateTo) {
    filterMeta.push(
      `**Window:** ${dateFrom || "Start"} → ${dateTo || "Present"}`,
    );
  }

  const lines: string[] = [
    `# MarketPulse Verified Track Record (${scopeLabel} · ${horizonLabel} · ${snapshotDate})`,
    "",
    filterMeta.join(" · "),
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Scored Calls | ${scoredCallsDisplay} |`,
    `| Directional Hit Rate | ${hitRateDisplay} |`,
    `| Avg Return | ${avgReturnDisplay} |`,
    `| Avg Excess vs Benchmark | ${avgExcessDisplay} |`,
    `| Pending / Total | ${pendingTotalDisplay} |`,
  ];

  if (topScoredTickers.length > 0) {
    lines.push(
      "",
      "## Top Covered Tickers Attribution",
      "",
      "| Ticker | Scored | Hit Rate | Avg Return | vs Benchmark |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const row of topScoredTickers) {
      const tickerCell = escapeMarkdownCell(row.ticker);
      const hitRateCell =
        row.hitRate != null
          ? `${pct(row.hitRate)} (${row.correct}/${row.scored})`
          : "—";
      const avgRetCell = points(row.avgReturnPct);
      const excessCell =
        row.avgExcessPct != null
          ? `${points(row.avgExcessPct)} (${row.benchmark})`
          : "—";
      lines.push(
        `| ${tickerCell} | ${row.scored} | ${hitRateCell} | ${avgRetCell} | ${excessCell} |`,
      );
    }
  }

  lines.push(
    "",
    "> Generated by MarketPulse · Zero-lookahead out-of-sample Track Record · Not financial advice.",
  );

  return lines.join("\n");
}

function copyWithFocusedTextareaFallback(text: string): boolean {
  if (typeof document === "undefined" || !text) return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function"
      ? document.execCommand("copy")
      : false;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

function ZeroLookaheadBenchmarkProof({
  onExportAudit,
  auditExported,
  onExportCsv,
  csvExported,
  onPrintReport,
  onCopyRecord,
  recordCopied,
  copyDisabled,
}: {
  onExportAudit: () => void;
  auditExported: boolean;
  onExportCsv: () => void;
  csvExported: boolean;
  onPrintReport: () => void;
  onCopyRecord: () => void;
  recordCopied: boolean;
  copyDisabled: boolean;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <section
      data-testid="benchmark-proof-card"
      aria-label="Zero-Lookahead Benchmark Proof"
      className="al-print-block relative min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-3 shadow-[var(--al-shadow-premium)] sm:pl-5 sm:pr-24 lg:pr-28 print:px-5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ShieldCheck
            className="size-3.5 shrink-0"
            style={{ color: "var(--al-gold)" }}
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-[var(--al-on-surface)]">
            Zero-Lookahead Proof
          </h2>
          <span
            className="rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
            style={{
              borderColor: "var(--al-outline)",
              backgroundColor: "var(--al-surface-elevated)",
              color: "var(--al-on-surface-muted)",
            }}
          >
            80.0% Hit · 0/32 Leaks
          </span>
        </div>

        <div className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden">
          <button
            type="button"
            onClick={() => setDetailsOpen((prev) => !prev)}
            aria-expanded={detailsOpen}
            className="al-chip-btn shrink-0"
          >
            <span>{detailsOpen ? "Hide protocol" : "Protocol"}</span>
            <ChevronDown
              className={`size-3 shrink-0 transition-transform duration-150 ${
                detailsOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            data-testid="performance-export-audit-btn"
            onClick={onExportAudit}
            className="al-chip-btn shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            {auditExported ? (
              <>
                <Check
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-green-fg)" }}
                  aria-hidden="true"
                />
                <span>Exported</span>
              </>
            ) : (
              <>
                <Download className="size-3 shrink-0" aria-hidden="true" />
                <span>Export Audit (.json)</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="performance-export-csv-btn"
            onClick={onExportCsv}
            className="al-chip-btn shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            {csvExported ? (
              <>
                <Check
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-green-fg)" }}
                  aria-hidden="true"
                />
                <span>CSV saved</span>
              </>
            ) : (
              <>
                <Download className="size-3 shrink-0" aria-hidden="true" />
                <span>Export CSV</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="performance-print-btn"
            onClick={onPrintReport}
            title="Print or save verified track record audit as PDF"
            className="al-chip-btn shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <Printer className="size-3 shrink-0" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
          <button
            type="button"
            data-testid="performance-copy-record-btn"
            onClick={onCopyRecord}
            disabled={copyDisabled}
            title="Copy structured Markdown Track Record summary"
            className={cn(
              "al-chip-btn al-print-hide shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:cursor-not-allowed disabled:opacity-50 print:hidden",
              recordCopied && "border-emerald-300 dark:border-emerald-800",
            )}
            style={
              recordCopied
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }
                : undefined
            }
          >
            {recordCopied ? (
              <span>✓ Copied record</span>
            ) : (
              <>
                <Copy className="size-3 shrink-0" aria-hidden="true" />
                <span>Copy Track Record</span>
              </>
            )}
          </button>
          <Link
            href="/plans"
            data-testid="benchmark-proof-plans-link"
            className="al-chip-btn shrink-0 no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            Plans &amp; ROI →
          </Link>
        </div>
      </div>

      {detailsOpen ? (
        <div
          className="mt-2.5 rounded-xl border px-3.5 py-2 text-xs leading-5"
          style={{
            borderColor: "var(--al-outline)",
            backgroundColor: "var(--al-surface-elevated)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          32-cell US + HKEX matrix with strict as-of cutoffs on prices, news,
          filings, and memory · T+5 closes vs SPY / ^HSI · 0/32 leaks.
        </div>
      ) : null}
    </section>
  );
}

function ZeroLookaheadBenchmarkProofDetails() {
  const magneticProofTileProps = useMagneticPointerProps<HTMLDivElement>();

  return (
    <section
      data-testid="perf-benchmark-proof-details"
      aria-label="32-Cell Benchmark Eval Details"
      className="min-w-0 max-w-full space-y-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck
            className="size-4 shrink-0"
            style={{ color: "var(--al-gold)" }}
            aria-hidden="true"
          />
          <h2 className="text-base font-bold text-[var(--al-on-surface)]">
            Zero-Lookahead Benchmark Proof
          </h2>
        </div>
        <span
          className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
          style={{
            borderColor: "var(--al-outline)",
            backgroundColor: "var(--al-surface-elevated)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          32-Cell US + HKEX Eval
        </span>
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {BENCHMARK_PROOF_METRICS.map((item) => (
          <div
            key={item.label}
            {...magneticProofTileProps}
            className="al-magnetic-card min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-2.5"
          >
            <div className="text-[10px] font-bold uppercase leading-tight tracking-[0.05em] text-[var(--al-on-surface-muted)]">
              {item.label}
            </div>
            <div className="mt-0.5 truncate font-mono text-sm font-extrabold tabular-nums text-[var(--al-on-surface)] sm:text-base">
              {item.value}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[var(--al-on-surface-muted)]">
              {item.sub}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function readAnalystFromLocation(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = new URLSearchParams(window.location.search).get("analyst");
    return raw ? raw.trim() : "";
  } catch {
    return "";
  }
}

function clearAnalystFromLocation(): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("analyst")) return;
    url.searchParams.delete("analyst");
    const nextRelative = `${url.pathname}${url.search}${url.hash}`;
    const currentRelative = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextRelative !== currentRelative) {
      window.history.replaceState(window.history.state, "", nextRelative);
    }
  } catch {
    // Ignore restricted history environments
  }
}

export default function PerformancePage() {
  const { market } = useMarket();
  const queryClient = useQueryClient();
  const magneticKpiProps = useMagneticPointerProps<HTMLDivElement>();
  const portfolioState = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const [source, setSource] = useState("all");
  const [horizon, setHorizon] = useState("all");
  const [agent, setAgent] = useState<string>(() => readAnalystFromLocation());
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [myBookFilterMarket, setMyBookFilterMarket] =
    useState<MarketId | null>(null);
  const [pinnedFilterMarket, setPinnedFilterMarket] =
    useState<MarketId | null>(null);
  const [tickerSelection, setTickerSelection] = useState<{
    market: MarketId;
    symbol: string;
  } | null>(null);
  const [inspectedCall, setInspectedCall] = useState<{
    cardId: number;
    outcomeContext: SignalQuickInspectOutcomeContext;
  } | null>(null);
  const [inspectedHouseCall, setInspectedHouseCall] = useState<{
    ticker: string;
    verdictId: number | null;
    outcomeContext: HouseVerdictOutcomeContext;
  } | null>(null);
  const [auditExported, setAuditExported] = useState(false);
  const auditExportTimerRef = useRef<number | null>(null);
  const [csvExported, setCsvExported] = useState(false);
  const csvExportTimerRef = useRef<number | null>(null);
  const [recordCopied, setRecordCopied] = useState(false);
  const copyRecordTimerRef = useRef<number | null>(null);
  const [resolveFeedback, setResolveFeedback] =
    useState<ResolveFeedbackState | null>(null);
  const resolveFeedbackTimerRef = useRef<number | null>(null);
  const resolveRequestSeqRef = useRef(0);
  const isMountedRef = useRef(true);
  const [showDeepAnalytics, setShowDeepAnalytics] = useState(false);
  const [expandedCallsForFilter, setExpandedCallsForFilter] = useState<
    string | null
  >(null);

  const syncAgentFromUrl = useCallback(() => {
    const fromUrl = readAnalystFromLocation();
    if (fromUrl) {
      setAgent((prev) => (prev === fromUrl ? prev : fromUrl));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    isMountedRef.current = true;

    const handleLocationSync = () => {
      if (cancelled) return;
      syncAgentFromUrl();
    };

    queueMicrotask(handleLocationSync);
    window.addEventListener("popstate", handleLocationSync);

    return () => {
      cancelled = true;
      isMountedRef.current = false;
      window.removeEventListener("popstate", handleLocationSync);
      if (auditExportTimerRef.current !== null) {
        window.clearTimeout(auditExportTimerRef.current);
      }
      if (csvExportTimerRef.current !== null) {
        window.clearTimeout(csvExportTimerRef.current);
      }
      if (copyRecordTimerRef.current !== null) {
        window.clearTimeout(copyRecordTimerRef.current);
        copyRecordTimerRef.current = null;
      }
      if (resolveFeedbackTimerRef.current !== null) {
        window.clearTimeout(resolveFeedbackTimerRef.current);
        resolveFeedbackTimerRef.current = null;
      }
    };
  }, [syncAgentFromUrl]);

  const selectedTicker =
    tickerSelection && tickerSelection.market === market
      ? tickerSelection.symbol
      : null;

  const trimmedAgent = agent.trim();

  const report = useQuery({
    queryKey: ["performance", { market, source, horizon, agent: trimmedAgent, dateFrom, dateTo }],
    queryFn: () =>
      fetchPerformance({
        market,
        source,
        horizon,
        agent: trimmedAgent || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const scheduleResolveFeedbackClear = useCallback(() => {
    if (resolveFeedbackTimerRef.current !== null) {
      window.clearTimeout(resolveFeedbackTimerRef.current);
    }
    resolveFeedbackTimerRef.current = window.setTimeout(() => {
      resolveFeedbackTimerRef.current = null;
      if (isMountedRef.current) {
        setResolveFeedback(null);
      }
    }, RESOLVE_FEEDBACK_CLEAR_MS);
  }, []);

  const resolve = useMutation({
    mutationFn: async (): Promise<ResolveOutcomePayload> =>
      (await resolveOutcomes()) as ResolveOutcomePayload,
    onMutate: () => {
      resolveRequestSeqRef.current += 1;
      if (resolveFeedbackTimerRef.current !== null) {
        window.clearTimeout(resolveFeedbackTimerRef.current);
        resolveFeedbackTimerRef.current = null;
      }
      setResolveFeedback(null);
      return { requestSeq: resolveRequestSeqRef.current };
    },
    onSuccess: (payload, _variables, context) => {
      queryClient.invalidateQueries({ queryKey: ["performance"] });
      queryClient.invalidateQueries({ queryKey: ["performance-latest"] });
      queryClient.invalidateQueries({ queryKey: ["accuracy"] });
      if (
        !isMountedRef.current ||
        (context && context.requestSeq !== resolveRequestSeqRef.current)
      ) {
        return;
      }

      const predCount = Math.max(0, Number(payload?.predictions_resolved ?? 0));
      const verdictCount = Math.max(0, Number(payload?.verdicts_resolved ?? 0));
      const totalScored = predCount + verdictCount;

      if (payload?.partial_error) {
        setResolveFeedback({
          tone: "amber",
          text:
            totalScored > 0
              ? `Partial sync — some market quotes unavailable (${totalScored} scored)`
              : "Partial sync — some market quotes unavailable",
        });
      } else if (totalScored > 0) {
        playDeskSound("complete");
        setResolveFeedback({
          tone: "emerald",
          text: `Scored ${totalScored} ${totalScored === 1 ? "call" : "calls"} (${predCount} analyst · ${verdictCount} house)`,
        });
      } else {
        playDeskSound("tick");
        setResolveFeedback({
          tone: "slate",
          text: "All due calls up to date",
        });
      }

      scheduleResolveFeedbackClear();
    },
    onError: (_error, _variables, context) => {
      if (
        !isMountedRef.current ||
        (context && context.requestSeq !== resolveRequestSeqRef.current)
      ) {
        return;
      }
      setResolveFeedback({
        tone: "rose",
        text: "Could not score due calls. Try again shortly.",
      });
      scheduleResolveFeedbackClear();
    },
  });

  const reportCalls = report.data?.calls;

  const ownedTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const holding of portfolioState.holdings) {
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const canonical = normalizeCanonicalTicker(holding.ticker);
      if (canonical) set.add(canonical);
    }
    return set;
  }, [portfolioState.holdings]);

  const { ownedCallsCount, ownedTickerMatchCount } = useMemo(() => {
    const allCalls = reportCalls ?? [];
    if (ownedTickerSet.size === 0 || allCalls.length === 0) {
      return { ownedCallsCount: 0, ownedTickerMatchCount: 0 };
    }
    let callsMatched = 0;
    const matchedTickers = new Set<string>();
    for (const call of allCalls) {
      const canonical = normalizeCanonicalTicker(call.ticker);
      if (canonical && ownedTickerSet.has(canonical)) {
        callsMatched += 1;
        matchedTickers.add(canonical);
      }
    }
    return {
      ownedCallsCount: callsMatched,
      ownedTickerMatchCount: matchedTickers.size,
    };
  }, [reportCalls, ownedTickerSet]);

  const effectiveMyBookOnly =
    myBookFilterMarket === market && ownedCallsCount > 0;

  const pinnedTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const rawTicker of pinnedTickers) {
      const canonical = normalizeCanonicalTicker(rawTicker);
      if (canonical) set.add(canonical);
    }
    return set;
  }, [pinnedTickers]);

  const { pinnedCallsCount, pinnedTickerMatchCount } = useMemo(() => {
    const allCalls = reportCalls ?? [];
    if (pinnedTickerSet.size === 0 || allCalls.length === 0) {
      return { pinnedCallsCount: 0, pinnedTickerMatchCount: 0 };
    }
    let callsMatched = 0;
    const matchedTickers = new Set<string>();
    for (const call of allCalls) {
      const canonical = normalizeCanonicalTicker(call.ticker);
      if (canonical && pinnedTickerSet.has(canonical)) {
        callsMatched += 1;
        matchedTickers.add(canonical);
      }
    }
    return {
      pinnedCallsCount: callsMatched,
      pinnedTickerMatchCount: matchedTickers.size,
    };
  }, [reportCalls, pinnedTickerSet]);

  const pinnedOnly = pinnedFilterMarket === market;
  const effectivePinnedOnly = pinnedOnly && pinnedCallsCount > 0;

  const effectiveSelectedTicker =
    selectedTicker &&
    (!effectiveMyBookOnly ||
      ownedTickerSet.has(normalizeCanonicalTicker(selectedTicker))) &&
    (!effectivePinnedOnly ||
      pinnedTickerSet.has(normalizeCanonicalTicker(selectedTicker)))
      ? selectedTicker
      : null;

  const tickerAttributionRows = useMemo(
    () => aggregateTickerAttribution(reportCalls ?? []),
    [reportCalls],
  );

  const visibleTickerAttributionRows = useMemo(() => {
    if (!effectiveMyBookOnly && !effectivePinnedOnly) {
      return tickerAttributionRows;
    }
    return tickerAttributionRows.filter((row) => {
      const canonical = normalizeCanonicalTicker(row.ticker);
      if (effectiveMyBookOnly && !ownedTickerSet.has(canonical)) return false;
      if (effectivePinnedOnly && !pinnedTickerSet.has(canonical)) return false;
      return true;
    });
  }, [
    tickerAttributionRows,
    effectiveMyBookOnly,
    ownedTickerSet,
    effectivePinnedOnly,
    pinnedTickerSet,
  ]);

  const filteredCalls = useMemo(() => {
    const allCalls = reportCalls ?? [];
    const scopedCalls =
      effectiveMyBookOnly || effectivePinnedOnly
        ? allCalls.filter((call) => {
            const canonical = normalizeCanonicalTicker(call.ticker);
            if (effectiveMyBookOnly && !ownedTickerSet.has(canonical)) {
              return false;
            }
            if (effectivePinnedOnly && !pinnedTickerSet.has(canonical)) {
              return false;
            }
            return true;
          })
        : allCalls;
    if (!effectiveSelectedTicker) return scopedCalls;
    const target = normalizeCanonicalTicker(effectiveSelectedTicker);
    return scopedCalls.filter(
      (call) => normalizeCanonicalTicker(call.ticker) === target,
    );
  }, [
    reportCalls,
    effectiveMyBookOnly,
    ownedTickerSet,
    effectivePinnedOnly,
    pinnedTickerSet,
    effectiveSelectedTicker,
  ]);

  const filterSignature = `${market}|${source}|${horizon}|${trimmedAgent}|${dateFrom}|${dateTo}|${effectiveMyBookOnly ? "1" : "0"}|${effectivePinnedOnly ? "1" : "0"}|${effectiveSelectedTicker ?? ""}`;
  const showAllCalls = expandedCallsForFilter === filterSignature;
  const visibleCalls = useMemo(
    () =>
      showAllCalls
        ? filteredCalls
        : filteredCalls.slice(0, DEFAULT_VISIBLE_CALLS),
    [filteredCalls, showAllCalls],
  );
  const hasMoreCalls = filteredCalls.length > DEFAULT_VISIBLE_CALLS;

  if (report.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (report.isError || !report.data) {
    return (
      <ErrorState
        detail="The performance report could not be loaded."
        onRetry={() => report.refetch()}
      />
    );
  }

  const data = report.data as PerformanceReportWithHorizon;
  const lastEquity = data.equity_curve.at(-1)?.equity ?? 1;
  const byHorizonRows = data.by_horizon ?? [];
  const activeHorizonRowKey =
    horizon === "all"
      ? undefined
      : byHorizonRows.find((row) => normalizeHorizonKey(row.key) === horizon)?.key ??
        horizon;

  const handleToggleMyBookOnly = () => {
    if (ownedCallsCount === 0 && !effectiveMyBookOnly) return;
    playDeskSound("tick");
    const nextActive = !effectiveMyBookOnly;
    setMyBookFilterMarket(nextActive ? market : null);
    if (
      nextActive &&
      selectedTicker &&
      !ownedTickerSet.has(normalizeCanonicalTicker(selectedTicker))
    ) {
      setTickerSelection(null);
    }
  };

  const handleTogglePinnedOnly = () => {
    if (pinnedCallsCount === 0 && !effectivePinnedOnly) return;
    playDeskSound("tick");
    const nextActive = !effectivePinnedOnly;
    setPinnedFilterMarket(nextActive ? market : null);
    if (
      nextActive &&
      selectedTicker &&
      !pinnedTickerSet.has(normalizeCanonicalTicker(selectedTicker))
    ) {
      setTickerSelection(null);
    }
  };

  const handleToggleTicker = (ticker: string) => {
    playDeskSound("tick");
    const normalized = ticker.trim().toUpperCase();
    setTickerSelection((prev) =>
      prev && prev.market === market && prev.symbol === normalized
        ? null
        : { market, symbol: normalized },
    );
  };

  const handleResetAllFilters = () => {
    playDeskSound("tick");
    clearAnalystFromLocation();
    setAgent("");
    setHorizon("all");
    setSource("all");
    setMyBookFilterMarket(null);
    setPinnedFilterMarket(null);
    setTickerSelection(null);
    setDateFrom("");
    setDateTo("");
  };

  const handleExportAuditLedger = () => {
    const now = new Date();
    const payload = buildPerformanceAuditLedger(
      data,
      market,
      now,
      filteredCalls,
    );
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const dateStamp = now.toISOString().slice(0, 10);
    const link = document.createElement("a");
    link.href = url;
    link.download = `marketpulse-audit-ledger-${market}-${dateStamp}.json`;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }

    setAuditExported(true);
    if (auditExportTimerRef.current !== null) {
      window.clearTimeout(auditExportTimerRef.current);
    }
    auditExportTimerRef.current = window.setTimeout(() => {
      setAuditExported(false);
      auditExportTimerRef.current = null;
    }, 2000);
  };

  const handleExportAuditCsv = () => {
    const now = new Date();
    const csv = buildPerformanceAuditCsv(market, data, filteredCalls);
    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const dateStamp = now.toISOString().slice(0, 10);
    const link = document.createElement("a");
    link.href = url;
    link.download = `marketpulse-audit-ledger-${market}-${dateStamp}.csv`;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }

    setCsvExported(true);
    if (csvExportTimerRef.current !== null) {
      window.clearTimeout(csvExportTimerRef.current);
    }
    csvExportTimerRef.current = window.setTimeout(() => {
      setCsvExported(false);
      csvExportTimerRef.current = null;
    }, 2000);
  };

  const handlePrintReport = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  const handleCopyTrackRecord = async () => {
    if (report.isLoading || !report.data) return;
    const markdown = buildTrackRecordMarkdown({
      data,
      market,
      horizon,
      source,
      analyst: trimmedAgent,
      selectedTicker: effectiveSelectedTicker,
      myBookOnly: effectiveMyBookOnly,
      pinnedOnly: effectivePinnedOnly,
      dateFrom,
      dateTo,
      visibleCalls: filteredCalls,
      tickerAttributionRows: visibleTickerAttributionRows,
    });
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!isMountedRef.current) return;
    setRecordCopied(true);
    if (copyRecordTimerRef.current !== null) {
      window.clearTimeout(copyRecordTimerRef.current);
    }
    copyRecordTimerRef.current = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setRecordCopied(false);
      copyRecordTimerRef.current = null;
    }, 2000);
  };

  const snapshotDate = new Date().toISOString().slice(0, 10);
  const marketDisplayLabel = market === "hk" ? "HKEX" : "US";
  const benchmarkSymbol = market === "hk" ? "^HSI" : "SPY";
  const horizonDisplayLabel =
    horizon === "all" ? "All horizons" : horizonChipLabel(horizon);
  const analystDisplayLabel = trimmedAgent || "All analysts";
  const displayedHitRate = pct(data.directional_hit_rate ?? data.hit_rate);
  const displayedAvgReturn = points(data.avg_followed_return_pct);
  const displayedBenchmark =
    data.baselines.benchmark_avg_pct != null
      ? `${benchmarkSymbol} (${points(data.baselines.benchmark_avg_pct)})`
      : benchmarkSymbol;

  const activeFilterChips: ActiveFilterChip[] = [];
  if (trimmedAgent) {
    activeFilterChips.push({
      id: "agent",
      label: "Analyst",
      value: trimmedAgent,
      ariaLabel: `Remove analyst filter ${trimmedAgent}`,
      onRemove: () => {
        clearAnalystFromLocation();
        setAgent("");
      },
    });
  }
  if (horizon !== "all") {
    activeFilterChips.push({
      id: "horizon",
      label: "Horizon",
      value: horizonChipLabel(horizon),
      ariaLabel: "Remove horizon filter",
      onRemove: () => setHorizon("all"),
    });
  }
  if (source !== "all") {
    activeFilterChips.push({
      id: "source",
      label: "Source",
      value: source === "house" ? "House" : "Analyst",
      ariaLabel: "Remove source filter",
      onRemove: () => setSource("all"),
    });
  }
  if (effectiveMyBookOnly) {
    activeFilterChips.push({
      id: "myBook",
      label: "Scope",
      value: `My Book (${ownedTickerMatchCount} ${ownedTickerMatchCount === 1 ? "ticker" : "tickers"})`,
      ariaLabel: "Remove My Book filter",
      onRemove: () => {
        playDeskSound("tick");
        setMyBookFilterMarket(null);
      },
    });
  }
  if (effectivePinnedOnly) {
    activeFilterChips.push({
      id: "pinned",
      label: "Scope",
      value: `Pinned (${pinnedTickerMatchCount} ${pinnedTickerMatchCount === 1 ? "ticker" : "tickers"})`,
      ariaLabel: "Remove Pinned filter",
      onRemove: () => {
        playDeskSound("tick");
        setPinnedFilterMarket(null);
      },
    });
  }
  if (effectiveSelectedTicker) {
    activeFilterChips.push({
      id: "ticker",
      label: "Ticker",
      value: effectiveSelectedTicker,
      ariaLabel: `Remove ticker filter ${effectiveSelectedTicker}`,
      onRemove: () => setTickerSelection(null),
    });
  }
  if (dateFrom) {
    activeFilterChips.push({
      id: "dateFrom",
      label: "From",
      value: dateFrom,
      ariaLabel: "Remove start date filter",
      onRemove: () => setDateFrom(""),
    });
  }
  if (dateTo) {
    activeFilterChips.push({
      id: "dateTo",
      label: "To",
      value: dateTo,
      ariaLabel: "Remove end date filter",
      onRemove: () => setDateTo(""),
    });
  }

  return (
    <div className="min-w-0 max-w-full space-y-6 pb-24 print:pb-0">
      {/* Print-only Institutional Audit Header (uses <section> so @media print preserves it) */}
      <section
        data-testid="performance-print-header"
        aria-label="Track record audit print header"
        className="al-print-block hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-3.5 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2.5 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Verified Track Record Audit
          </h2>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
            Snapshot Date: {snapshotDate}
          </span>
        </div>

        <div
          data-testid="performance-print-filters"
          className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-[var(--al-on-surface-muted)]"
        >
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">Market:</strong>{" "}
            {marketDisplayLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">Horizon:</strong>{" "}
            {horizonDisplayLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">Analyst:</strong>{" "}
            {analystDisplayLabel}
          </span>
          {source !== "all" ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-[var(--al-on-surface)]">Desk:</strong>{" "}
                {source === "house" ? "House" : "Analyst"}
              </span>
            </>
          ) : null}
          {effectiveMyBookOnly || effectivePinnedOnly ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-[var(--al-on-surface)]">Scope:</strong>{" "}
                {effectiveMyBookOnly && effectivePinnedOnly
                  ? `My Book (${ownedCallsCount}) · Pinned Only (${pinnedCallsCount})`
                  : effectiveMyBookOnly
                    ? `My Book (${ownedCallsCount})`
                    : `Pinned Only (${pinnedCallsCount})`}
              </span>
            </>
          ) : null}
          {effectiveSelectedTicker ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-[var(--al-on-surface)]">Ticker:</strong>{" "}
                {effectiveSelectedTicker}
              </span>
            </>
          ) : null}
          {dateFrom || dateTo ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-[var(--al-on-surface)]">Window:</strong>{" "}
                {dateFrom || "Start"} → {dateTo || "Present"}
              </span>
            </>
          ) : null}
        </div>

        <div
          data-testid="performance-print-summary"
          className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-[var(--al-outline)] pt-2 font-mono text-xs tabular-nums text-[var(--al-on-surface)]"
        >
          <span>
            <strong>Hit Rate:</strong> {displayedHitRate}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong>Avg Return:</strong> {displayedAvgReturn}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong>Scored Signals:</strong> {data.counts.scored}
            {data.counts.pending ? ` (${data.counts.pending} pending)` : ""}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong>Benchmark:</strong> {displayedBenchmark}
          </span>
        </div>

        <p className="mt-1.5 text-[10px] leading-4 text-[var(--al-on-surface-muted)]">
          Zero-lookahead directional audit · Past simulated results do not guarantee future performance.
        </p>
      </section>

      <div className="al-print-hide print:hidden">
        <HubSubNav items={PERFORMANCE_SUB_NAV} ariaLabel="Performance navigation" />
      </div>
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow">Track Record</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Performance</h1>
          <p
            data-testid="perf-header-subtitle"
            className="mt-1.5 text-sm leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {horizon === "5"
              ? market === "hk"
                ? "5-day scored calls vs ^HSI."
                : "5-day scored calls vs SPY."
              : horizon === "63"
                ? market === "hk"
                  ? "3-month scored calls vs ^HSI."
                  : "3-month scored calls vs SPY."
                : horizon === "252"
                  ? market === "hk"
                    ? "1-year scored calls vs ^HSI."
                    : "1-year scored calls vs SPY."
                  : market === "hk"
                    ? "Scored calls vs ^HSI (Hang Seng)."
                    : "Scored calls vs SPY (S&P 500)."}
          </p>
        </div>
        <button
          type="button"
          data-testid="performance-resolve-btn"
          onClick={() => resolve.mutate()}
          disabled={resolve.isPending}
          className="al-gold-gradient al-print-hide shrink-0 cursor-pointer self-start rounded-full px-5 py-2 text-sm font-semibold transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:cursor-not-allowed disabled:opacity-60 md:self-auto print:hidden"
        >
          {resolve.isPending ? "Scoring…" : "Score due calls"}
        </button>
      </header>

      {resolveFeedback ? (
        <div className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden">
          <span
            data-testid="performance-resolve-status"
            data-tone={resolveFeedback.tone}
            role={
              resolveFeedback.tone === "amber" || resolveFeedback.tone === "rose"
                ? "alert"
                : "status"
            }
            aria-live="polite"
            className={cn(
              "inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums",
              RESOLVE_FEEDBACK_STYLES[resolveFeedback.tone],
            )}
          >
            {resolveFeedback.tone === "amber" ||
            resolveFeedback.tone === "rose" ? (
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 break-words">{resolveFeedback.text}</span>
          </span>
        </div>
      ) : null}

      <BacktestProofStrip />

      <section
        aria-label="Key performance metrics"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      >
        <div
          data-testid="performance-kpi-tile"
          {...magneticKpiProps}
          className="al-magnetic-card al-print-block overflow-visible rounded-[var(--al-radius-chip)] border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
        >
          <MetricChip
            className="h-full border-0 bg-transparent"
            label="Active Dir. Hit"
            hint="Directional BUY/SELL/BULLISH/BEARISH hit rate."
            value={pct(data.directional_hit_rate ?? data.hit_rate)}
            sub={
              data.counts.directional_scored != null
                ? `${data.counts.directional_correct ?? 0}/${data.counts.directional_scored} active`
                : `${data.counts.correct}/${data.counts.scored} scored`
            }
          />
        </div>
        <div
          data-testid="performance-kpi-tile"
          {...magneticKpiProps}
          className="al-magnetic-card al-print-block overflow-visible rounded-[var(--al-radius-chip)] border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
        >
          <MetricChip
            className="h-full border-0 bg-transparent"
            label="Coverage"
            hint="Share of resolved calls taking an active direction."
            value={pct(data.coverage_rate, 0)}
            sub={
              data.counts.abstained
                ? `${data.counts.abstained} NO_EDGE · ${data.counts.neutral_scored ?? 0} hold`
                : `${data.counts.neutral_scored ?? 0} hold`
            }
          />
        </div>
        <div
          data-testid="performance-kpi-tile"
          {...magneticKpiProps}
          className="al-magnetic-card al-print-block overflow-visible rounded-[var(--al-radius-chip)] border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
        >
          <MetricChip
            className="h-full border-0 bg-transparent"
            label="Overall Hit"
            value={pct(data.hit_rate)}
            sub={`${data.counts.correct}/${data.counts.scored} total`}
          />
        </div>
        <div
          data-testid="performance-kpi-tile"
          {...magneticKpiProps}
          className="al-magnetic-card al-print-block overflow-visible rounded-[var(--al-radius-chip)] border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
        >
          <MetricChip
            className="h-full border-0 bg-transparent"
            label="95% interval"
            value={data.wilson_low == null ? "—" : `${pct(data.wilson_low, 0)}–${pct(data.wilson_high, 0)}`}
            sub={data.significant ? "Significant" : "Building sample"}
          />
        </div>
        <div
          data-testid="performance-kpi-tile"
          {...magneticKpiProps}
          className="al-magnetic-card al-print-block overflow-visible rounded-[var(--al-radius-chip)] border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
        >
          <MetricChip
            className="h-full border-0 bg-transparent"
            label="Followed return"
            value={points(data.avg_followed_return_pct)}
            sub="Avg per call"
          />
        </div>
        <div
          data-testid="performance-kpi-tile"
          {...magneticKpiProps}
          className="al-magnetic-card al-print-block overflow-visible rounded-[var(--al-radius-chip)] border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
        >
          <MetricChip
            className="h-full border-0 bg-transparent"
            label="Excess vs benchmark"
            value={points(data.avg_excess_followed_pct)}
            sub={`vs ${benchmarkSymbol}`}
          />
        </div>
      </section>

      <section
        aria-label="Performance filters"
        className="al-print-hide flex min-w-0 max-w-full flex-col gap-2.5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5 shadow-[var(--al-shadow-premium)] print:hidden"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-2">
          {/* Horizon filter group */}
          <div
            role="group"
            aria-label="Filter by horizon"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="al-eyebrow mr-1 shrink-0">Horizon</span>
            {([
              ["all", "All horizons"],
              ["5", "Short · 5d"],
              ["63", "Medium · 3m"],
              ["252", "Long · 1y"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  if (horizon !== value) {
                    playDeskSound("tick");
                  }
                  setHorizon(value);
                }}
                aria-pressed={horizon === value}
                data-active={horizon === value}
                className="al-chip-btn"
              >
                {label}
              </button>
            ))}
          </div>

          <span
            aria-hidden="true"
            className="hidden h-5 w-px shrink-0 bg-[var(--al-outline)] sm:inline-block"
          />

          {/* Desk / Source filter group */}
          <div
            role="group"
            aria-label="Filter by desk source"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="al-eyebrow mr-1 shrink-0">Desk</span>
            {([
              ["all", "All"],
              ["analyst", "Analyst"],
              ["house", "House"],
            ] as const).map(([item, label]) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  if (source !== item) {
                    playDeskSound("tick");
                  }
                  setSource(item);
                }}
                aria-pressed={source === item}
                data-active={source === item}
                className="al-chip-btn"
              >
                {label}
              </button>
            ))}
          </div>

          {ownedCallsCount > 0 || effectiveMyBookOnly || pinnedCallsCount > 0 ? (
            <>
              <span
                aria-hidden="true"
                className="hidden h-5 w-px shrink-0 bg-[var(--al-outline)] sm:inline-block"
              />
              <div
                role="group"
                aria-label="Filter by personal portfolio and pinned tickers"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                {ownedCallsCount > 0 || effectiveMyBookOnly ? (
                  <button
                    type="button"
                    data-testid="performance-my-book-filter-btn"
                    aria-pressed={effectiveMyBookOnly}
                    data-active={effectiveMyBookOnly ? "true" : "false"}
                    onClick={handleToggleMyBookOnly}
                    title={
                      effectiveMyBookOnly
                        ? "Show all track record calls"
                        : `Filter Track Record to your ${ownedTickerMatchCount} held ${ownedTickerMatchCount === 1 ? "ticker" : "tickers"} (${ownedCallsCount} ${ownedCallsCount === 1 ? "call" : "calls"})`
                    }
                    className={cn(
                      "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                      effectiveMyBookOnly
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    <Briefcase className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{`My Book (${ownedCallsCount})`}</span>
                  </button>
                ) : null}

                {pinnedCallsCount > 0 ? (
                  <button
                    type="button"
                    data-testid="perf-filter-pinned"
                    aria-pressed={effectivePinnedOnly}
                    data-active={effectivePinnedOnly ? "true" : "false"}
                    onClick={handleTogglePinnedOnly}
                    title={
                      effectivePinnedOnly
                        ? "Show all track record calls"
                        : `Filter Track Record to your ${pinnedTickerMatchCount} pinned ${pinnedTickerMatchCount === 1 ? "ticker" : "tickers"} (${pinnedCallsCount} ${pinnedCallsCount === 1 ? "call" : "calls"})`
                    }
                    className={cn(
                      "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
                      effectivePinnedOnly
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-200",
                    )}
                  >
                    <Star
                      className={cn(
                        "size-3.5 shrink-0",
                        effectivePinnedOnly && "fill-current",
                      )}
                      aria-hidden="true"
                    />
                    <span>{`Pinned (${pinnedCallsCount})`}</span>
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--al-outline)] pt-2.5">
          <input
            value={agent}
            onChange={(event) => {
              const nextValue = event.target.value;
              if (!nextValue.trim()) {
                clearAnalystFromLocation();
              }
              setAgent(nextValue);
            }}
            placeholder="Analyst name"
            aria-label="Filter by analyst name"
            className="h-8 min-w-0 max-w-full rounded-full border bg-[var(--al-surface-elevated)] px-3 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]"
            style={{ borderColor: "var(--al-outline)" }}
          />
          <div
            data-testid="date-filter-from"
            className="inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded-full border bg-[var(--al-surface-elevated)] px-3 transition-colors focus-within:border-[var(--al-gold)] focus-within:ring-2 focus-within:ring-[var(--al-gold)]"
            style={{ borderColor: "var(--al-outline)" }}
          >
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
              From
            </span>
            <input
              type="date"
              lang="en-US"
              value={dateFrom}
              onChange={(event) => setDateFrom(event.target.value)}
              aria-label="Start date"
              className="min-w-0 bg-transparent font-mono text-xs text-[var(--al-on-surface)] focus:outline-none"
            />
          </div>
          <div
            data-testid="date-filter-to"
            className="inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded-full border bg-[var(--al-surface-elevated)] px-3 transition-colors focus-within:border-[var(--al-gold)] focus-within:ring-2 focus-within:ring-[var(--al-gold)]"
            style={{ borderColor: "var(--al-outline)" }}
          >
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
              To
            </span>
            <input
              type="date"
              lang="en-US"
              value={dateTo}
              onChange={(event) => setDateTo(event.target.value)}
              aria-label="End date"
              className="min-w-0 bg-transparent font-mono text-xs text-[var(--al-on-surface)] focus:outline-none"
            />
          </div>
        </div>
      </section>

      <ActiveFilterBanner
        chips={activeFilterChips}
        isUpdating={report.isFetching && !report.isLoading}
        onResetAll={handleResetAllFilters}
      />

      {!data.meaningful ? (
        <p
          className="rounded-xl border px-3.5 py-2 text-xs tabular-nums"
          style={{
            borderColor: "var(--al-outline)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          {data.counts.scored}/{data.meaningful_min} scored calls toward threshold
          {data.counts.pending ? ` · ${data.counts.pending} pending` : ""}.
        </p>
      ) : null}

      {data.alerts.map((alert) => (
        <p
          key={alert}
          className="rounded-xl border px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300"
          style={{ borderColor: "var(--al-outline)" }}
        >
          {alert}
        </p>
      ))}

      <ZeroLookaheadBenchmarkProof
        onExportAudit={handleExportAuditLedger}
        auditExported={auditExported}
        onExportCsv={handleExportAuditCsv}
        csvExported={csvExported}
        onPrintReport={handlePrintReport}
        onCopyRecord={() => void handleCopyTrackRecord()}
        recordCopied={recordCopied}
        copyDisabled={report.isLoading || !report.data}
      />

      {/* Core Proof Visuals */}
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="min-w-0 max-w-full space-y-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
          <div className="space-y-0.5">
            <h2 className="text-lg">House paper portfolio</h2>
            <p
              className="text-xs leading-5 tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Ending{" "}
              <span
                className="font-mono font-semibold"
                style={{ color: "var(--al-on-surface)" }}
              >
                {lastEquity.toFixed(3)}×
              </span>{" "}
              · Max DD {data.max_drawdown_pct.toFixed(1)}% · {data.turnover} trades
              {data.sharpe != null ? ` · Sharpe ${data.sharpe.toFixed(2)}` : ""}
            </p>
          </div>
          <EquityCurveChart
            key={market}
            points={data.equity_curve}
            maxDrawdownPct={data.max_drawdown_pct}
            market={market}
          />
        </section>

        <section className="min-w-0 max-w-full space-y-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg">Recent outcome streak</h2>
            {effectiveSelectedTicker || effectiveMyBookOnly || effectivePinnedOnly ? (
              <span
                className="tabular-nums text-xs font-medium"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Showing {filteredCalls.length} of {data.calls.length} calls
              </span>
            ) : null}
          </div>
          <OutcomeStreakRibbon
            calls={filteredCalls}
            activeFilterLabel={
              effectiveSelectedTicker ??
              (effectiveMyBookOnly && effectivePinnedOnly
                ? "My Book · Pinned"
                : effectiveMyBookOnly
                  ? "My Book"
                  : effectivePinnedOnly
                    ? "Pinned"
                    : null)
            }
          />
        </section>
      </div>

      {/* Paginated Calls Ledger */}
      <section
        data-testid="scored-calls-section"
        className="min-w-0 max-w-full space-y-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg">Calls</h2>
            {effectiveSelectedTicker ? (
              <span
                data-testid="calls-ticker-badge"
                className="inline-flex items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                {effectiveSelectedTicker} · {filteredCalls.length} of {data.calls.length}
              </span>
            ) : effectiveMyBookOnly || effectivePinnedOnly ? (
              <>
                {effectiveMyBookOnly ? (
                  <span
                    data-testid="calls-my-book-badge"
                    className="inline-flex items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  >
                    My Book · {filteredCalls.length} of {data.calls.length}
                  </span>
                ) : null}
                {effectivePinnedOnly ? (
                  <span
                    data-testid="calls-pinned-badge"
                    className="inline-flex items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  >
                    ★ Pinned · {filteredCalls.length} of {data.calls.length}
                  </span>
                ) : null}
              </>
            ) : (
              <span
                className="tabular-nums text-xs"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {data.calls.length} total
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2">
          {visibleCalls.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
              {effectiveSelectedTicker
                ? `No calls for ${effectiveSelectedTicker} in this filter.`
                : "No directional calls in this filter."}
            </p>
          ) : (
            visibleCalls.map((call, index) => {
              const result = resultPill(call);
              const rowKey = `${call.source}-${call.id}-${index}`;
              const companyLabel =
                TICKER_COMPANY_LABELS[(call.ticker ?? "").trim().toUpperCase()] ??
                null;
              const canonicalCallTicker = normalizeCanonicalTicker(call.ticker);
              const isOwnedCall = ownedTickerSet.has(canonicalCallTicker);
              const isPinnedCall = pinnedTickerSet.has(canonicalCallTicker);
              const signalCardId = call.signal_card_id;
              const identityBlock = (
                <>
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="shrink-0 font-mono text-sm font-semibold">
                      {call.ticker}
                    </span>
                    {isOwnedCall ? (
                      <span
                        data-testid={`perf-call-in-book-badge-${rowKey}`}
                        className="inline-flex shrink-0 items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      >
                        In Book
                      </span>
                    ) : null}
                    {isPinnedCall ? (
                      <span
                        data-testid="perf-pinned-badge"
                        className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      >
                        ★ Pinned
                      </span>
                    ) : null}
                    {companyLabel ? (
                      <span
                        className="truncate text-xs"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {companyLabel}
                      </span>
                    ) : null}
                  </div>
                  <div className="truncate text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                    {call.source === "house" ? "House" : call.agent_name || "Analyst"} · {call.direction}
                    {call.created_at
                      ? ` · ${formatChartDate(call.created_at)}`
                      : ""}
                  </div>
                </>
              );

              return (
                <div
                  key={rowKey}
                  data-testid="perf-call-row"
                  className="al-row-interactive flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border px-3.5 py-2.5 sm:flex-nowrap"
                  style={{ borderColor: "var(--al-outline)" }}
                >
                  {signalCardId != null ? (
                    <Link
                      href={`/signals/${signalCardId}`}
                      className="min-w-0 flex-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                    >
                      {identityBlock}
                    </Link>
                  ) : (
                    <div className="min-w-0 flex-1">{identityBlock}</div>
                  )}

                  <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    {call.change_pct != null ? (
                      <span className="text-xs tabular-nums">{points(call.change_pct, 1)}</span>
                    ) : null}
                    <Pill variant={result.variant}>{result.label}</Pill>
                    {signalCardId != null ? (
                      <button
                        type="button"
                        onClick={() => {
                          setInspectedHouseCall(null);
                          setInspectedCall({
                            cardId: signalCardId,
                            outcomeContext: buildCallOutcomeContext(call),
                          });
                        }}
                        aria-label={`Inspect ${call.ticker} call`}
                        title={`Quick inspect ${call.ticker} thesis & citations`}
                        className="al-print-hide inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden"
                        style={{
                          borderColor: "var(--al-outline)",
                          backgroundColor: "var(--al-surface-elevated)",
                          color: "var(--al-on-surface)",
                        }}
                      >
                        <Eye className="size-3 shrink-0" aria-hidden="true" />
                        <span>Inspect</span>
                      </button>
                    ) : call.source === "house" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setInspectedCall(null);
                          setInspectedHouseCall({
                            ticker: call.ticker,
                            verdictId: call.verdict_id ?? null,
                            outcomeContext: buildHouseCallOutcomeContext(call),
                          });
                        }}
                        aria-label={`Inspect ${call.ticker} house verdict`}
                        title={`Inspect ${call.ticker} Chief Strategist house verdict`}
                        className="al-print-hide inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fcf2d6] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden"
                      >
                        <Gavel
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Inspect</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {hasMoreCalls ? (
          <div
            data-testid="perf-calls-pagination-bar"
            className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2.5 text-xs text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] print:hidden"
          >
            <span className="font-mono font-semibold tabular-nums">
              Showing {visibleCalls.length} of {filteredCalls.length}
            </span>
            <button
              type="button"
              data-testid="perf-calls-toggle-all"
              aria-expanded={showAllCalls}
              onClick={() => {
                playDeskSound("tick");
                setExpandedCallsForFilter((prev) =>
                  prev === filterSignature ? null : filterSignature,
                );
              }}
              className="inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-white px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#faf0cf] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#171207] dark:text-[#f5d57a] dark:hover:bg-[#312610]"
            >
              <span>
                {showAllCalls
                  ? `Show top ${DEFAULT_VISIBLE_CALLS}`
                  : `Show all ${filteredCalls.length} calls`}
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5 shrink-0 transition-transform duration-150",
                  showAllCalls && "rotate-180",
                )}
                aria-hidden="true"
              />
            </button>
          </div>
        ) : null}
      </section>

      {/* Expandable Deep Analytics & Simulator Drawer */}
      <section
        data-testid="perf-deep-analytics-section"
        aria-label="Deep Analytics & Simulator"
        className="min-w-0 max-w-full space-y-4"
      >
        <button
          type="button"
          data-testid="perf-deep-analytics-toggle"
          aria-expanded={showDeepAnalytics}
          onClick={() => {
            playDeskSound("tick");
            setShowDeepAnalytics((prev) => !prev);
          }}
          className={cn(
            "al-print-hide flex w-full min-w-0 max-w-full cursor-pointer flex-wrap items-center justify-between gap-2.5 rounded-[var(--al-radius-card)] border px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:px-5 print:hidden",
            showDeepAnalytics
              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] shadow-[var(--al-shadow-premium)] hover:border-[var(--al-gold)]",
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <LineChart
              className="size-4 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span className="min-w-0 truncate text-sm font-semibold">
              Deep Analytics &amp; Simulator · Breakdowns, Calibration &amp; Equity Sim
            </span>
          </div>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold",
              showDeepAnalytics
                ? "border-[var(--al-gold)] bg-white text-[#7c5a00] dark:bg-[#171207] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
            )}
          >
            <span>{showDeepAnalytics ? "Hide" : "Expand"}</span>
            <ChevronDown
              className={cn(
                "size-3.5 shrink-0 transition-transform duration-150",
                showDeepAnalytics && "rotate-180",
              )}
              aria-hidden="true"
            />
          </span>
        </button>

        {showDeepAnalytics ? (
          <div
            data-testid="perf-deep-analytics-content"
            className="min-w-0 max-w-full space-y-5"
          >
            <PerformanceEquitySimulator calls={filteredCalls} market={market} />

            <div className="grid gap-4 xl:grid-cols-2">
              <section className="min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <LineChart className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
                    <h2 className="text-lg">Baselines</h2>
                  </div>
                  <span
                    className="rounded-full border px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-semibold"
                    style={{ borderColor: "var(--al-outline)", color: "var(--al-on-surface-muted)" }}
                  >
                    Benchmark move {points(data.baselines.benchmark_avg_pct)}
                  </span>
                </div>
                <BaselineComparisonChart
                  activeHitRate={data.directional_hit_rate ?? null}
                  overallHitRate={data.hit_rate}
                  wilsonLow={data.directional_wilson_low ?? data.wilson_low}
                  wilsonHigh={data.directional_wilson_high ?? data.wilson_high}
                  baselines={data.baselines}
                  significant={data.significant}
                  meaningful={data.meaningful}
                />
              </section>

              <section className="flex min-w-0 max-w-full flex-col justify-between space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
                <div className="space-y-0.5">
                  <h2 className="text-lg">Calibration</h2>
                  <p className="text-xs leading-5 tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
                    Brier {data.brier_score ?? "—"} · IC {data.information_coefficient ?? "—"}
                    {data.cost_per_correct_usd != null
                      ? ` · $${data.cost_per_correct_usd.toFixed(3)}/hit`
                      : ""}
                  </p>
                </div>
                <CalibrationPlot
                  buckets={data.calibration}
                  brierScore={data.brier_score}
                />
              </section>
            </div>

            <div
              className={
                byHorizonRows.length > 0
                  ? "grid gap-4 lg:grid-cols-3"
                  : "grid gap-4 lg:grid-cols-2"
              }
            >
              <BreakdownTable
                title="By analyst"
                rows={data.by_agent}
                activeKey={trimmedAgent || undefined}
                onSelect={(key) => {
                  playDeskSound("tick");
                  const isClearing =
                    trimmedAgent.toLowerCase() === key.trim().toLowerCase();
                  if (isClearing) {
                    clearAnalystFromLocation();
                    setAgent("");
                  } else {
                    setAgent(key);
                  }
                }}
                testId="breakdown-by-agent"
              />
              <BreakdownTable
                title="House vs analysts"
                rows={data.by_source}
                activeKey={source === "all" ? undefined : source}
                onSelect={(key) => {
                  const normalized = key.trim().toLowerCase();
                  if (normalized !== "analyst" && normalized !== "house") return;
                  playDeskSound("tick");
                  setSource((prev) => (prev === normalized ? "all" : normalized));
                }}
                testId="breakdown-by-source"
              />
              {byHorizonRows.length > 0 ? (
                <BreakdownTable
                  title="By horizon"
                  rows={byHorizonRows}
                  activeKey={activeHorizonRowKey}
                  onSelect={(key) => {
                    const mapped = normalizeHorizonKey(key);
                    if (!mapped) return;
                    playDeskSound("tick");
                    setHorizon((prev) => (prev === mapped ? "all" : mapped));
                  }}
                  testId="breakdown-by-horizon"
                />
              ) : null}
            </div>

            <MarketEvaluationSnapshot
              data={data}
              market={market}
              horizon={horizon}
            />

            <PerTickerAttribution
              rows={visibleTickerAttributionRows}
              selectedTicker={effectiveSelectedTicker}
              ownedTickerSet={ownedTickerSet}
              myBookOnly={effectiveMyBookOnly}
              pinnedTickerSet={pinnedTickerSet}
              pinnedOnly={effectivePinnedOnly}
              onToggleTicker={handleToggleTicker}
              onClearTicker={() => setTickerSelection(null)}
            />

            <ZeroLookaheadBenchmarkProofDetails />
          </div>
        ) : null}
      </section>

      <SignalQuickInspectDrawer
        cardId={inspectedCall?.cardId ?? null}
        outcomeContext={inspectedCall?.outcomeContext ?? null}
        onClose={() => setInspectedCall(null)}
      />

      <HouseVerdictInspectDrawer
        ticker={inspectedHouseCall?.ticker ?? null}
        verdictId={inspectedHouseCall?.verdictId ?? null}
        outcomeContext={inspectedHouseCall?.outcomeContext ?? null}
        onClose={() => setInspectedHouseCall(null)}
      />
    </div>
  );
}
