"use client";

import Link from "next/link";
import * as React from "react";
import { useMemo } from "react";
import { Calculator, TrendingUp } from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  normalizePortfolioTicker,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";

export const UNDERWATER_MIN_DRAWDOWN_PCT = -0.1;

const FLOAT_EPSILON = 1e-9;

export interface UnderwaterRecoveryRowInput {
  ticker: string;
  shares: number;
  avgCost: number;
  spotPrice: number;
  currency: PortfolioCurrency;
  currencyPrefix?: "$" | "HK$";
}

export interface UnderwaterRecoveryRow {
  ticker: string;
  currency: PortfolioCurrency;
  currencyPrefix: "$" | "HK$";
  shares: number;
  avgCost: number;
  spotPrice: number;
  /** Negative percentage drawdown from average cost (e.g. -12.0). */
  drawdownPct: number;
  /** Positive asymmetric rally needed from spot to regain average cost (e.g. 13.6). */
  requiredRallyPct: number;
  /** Dollar / HK$ amount needed to break even in the holding's native currency. */
  gapToBreakevenLocal: number;
}

export interface PortfolioRecoveryStripProps {
  rows: readonly UnderwaterRecoveryRowInput[];
  onJumpToRebalance?: (ticker: string) => void;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const rounded =
    (sign * Math.round((Math.abs(value) + Number.EPSILON) * 10)) / 10;
  return rounded === 0 ? 0 : rounded;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const rounded =
    (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
  return rounded === 0 ? 0 : rounded;
}

function fmtPrice(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtGapMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const absVal = round2(Math.abs(value));
  const isWhole = Math.abs(absVal - Math.round(absVal)) < 0.005;
  return `${prefix}${absVal.toLocaleString("en-US", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Pure loss-asymmetry calculator for underwater portfolio positions.
 *
 * - Strictly keeps holdings where `spotPrice > 0 && avgCost > 0 && spotPrice < avgCost`
 *   and drawdown is at least `-0.1%` (suppressing rounding noise).
 * - Computes `drawdownPct`, asymmetric `requiredRallyPct`, and `gapToBreakevenLocal`.
 * - Sorts deepest drawdown first (ascending `drawdownPct`).
 */
export function computeUnderwaterRecoveryRows(
  rows: readonly UnderwaterRecoveryRowInput[],
): UnderwaterRecoveryRow[] {
  const candidates: Array<{
    row: UnderwaterRecoveryRow;
    rawDrawdownPct: number;
  }> = [];

  for (const input of rows) {
    if (!input || typeof input.ticker !== "string") continue;
    const ticker = normalizePortfolioTicker(input.ticker);
    if (!ticker) continue;

    const spotPrice = input.spotPrice;
    const avgCost = input.avgCost;
    if (
      typeof spotPrice !== "number" ||
      typeof avgCost !== "number" ||
      !Number.isFinite(spotPrice) ||
      !Number.isFinite(avgCost) ||
      spotPrice <= 0 ||
      avgCost <= 0 ||
      spotPrice >= avgCost
    ) {
      continue;
    }

    const rawDrawdownPct = ((spotPrice - avgCost) / avgCost) * 100;
    if (rawDrawdownPct > UNDERWATER_MIN_DRAWDOWN_PCT + FLOAT_EPSILON) {
      continue;
    }

    const rawRequiredRallyPct = ((avgCost - spotPrice) / spotPrice) * 100;
    const shares =
      typeof input.shares === "number" &&
      Number.isFinite(input.shares) &&
      input.shares > 0
        ? input.shares
        : 0;
    const gapToBreakevenLocal = round2((avgCost - spotPrice) * shares);

    const currency: PortfolioCurrency =
      input.currency === "HKD" || ticker.endsWith(".HK") ? "HKD" : "USD";
    const currencyPrefix: "$" | "HK$" =
      input.currencyPrefix === "HK$" || currency === "HKD" ? "HK$" : "$";

    candidates.push({
      rawDrawdownPct,
      row: {
        ticker,
        currency,
        currencyPrefix,
        shares,
        avgCost: round2(avgCost),
        spotPrice: round2(spotPrice),
        drawdownPct: round1(rawDrawdownPct),
        requiredRallyPct: round1(rawRequiredRallyPct),
        gapToBreakevenLocal,
      },
    });
  }

  candidates.sort((a, b) => {
    if (Math.abs(a.rawDrawdownPct - b.rawDrawdownPct) > FLOAT_EPSILON) {
      return a.rawDrawdownPct - b.rawDrawdownPct;
    }
    if (b.row.gapToBreakevenLocal !== a.row.gapToBreakevenLocal) {
      return b.row.gapToBreakevenLocal - a.row.gapToBreakevenLocal;
    }
    return a.row.ticker.localeCompare(b.row.ticker);
  });

  return candidates.map((item) => item.row);
}

export function PortfolioRecoveryStrip({
  rows,
  onJumpToRebalance,
}: PortfolioRecoveryStripProps) {
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  const underwaterRows = useMemo(
    () => computeUnderwaterRecoveryRows(rows),
    [rows],
  );

  if (underwaterRows.length === 0) {
    return null;
  }

  function handleAvgDownClick(ticker: string) {
    playDeskSound("tick");
    if (typeof document !== "undefined") {
      const target = document.getElementById("portfolio-rebalance-card");
      if (target && typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    onJumpToRebalance?.(ticker);
  }

  return (
    <section
      {...magneticCardProps}
      data-testid="portfolio-recovery-strip"
      aria-label="Loss Asymmetry and Underwater Break-Even Recovery"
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
            <TrendingUp className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="al-eyebrow">
              LOSS ASYMMETRY · UNDERWATER BREAK-EVEN RECOVERY
            </div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
              Underwater Recovery Math
            </h2>
            <p
              className="mt-0.5 text-xs leading-relaxed"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              -10% needs +11.1% · -20% needs +25.0% · -33% needs +50.0% — honoring hard stops protects compounding.
            </p>
          </div>
        </div>

        <span
          data-testid="recovery-underwater-count"
          className="inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums"
          style={{
            backgroundColor: "var(--al-red-bg)",
            color: "var(--al-red-fg)",
            borderColor:
              "color-mix(in srgb, var(--al-bearish) 32%, transparent)",
          }}
        >
          {underwaterRows.length} underwater
        </span>
      </div>

      {/* Per-Holding Recovery Rows */}
      <div className="min-w-0 max-w-full space-y-2.5">
        {underwaterRows.map((row) => (
          <div
            key={row.ticker}
            data-testid={`recovery-row-${row.ticker}`}
            className="flex min-w-0 max-w-full flex-col gap-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
                  className="font-mono text-xs font-bold text-[var(--al-on-surface)] underline-offset-2 hover:text-[var(--al-gold)] hover:underline"
                >
                  {row.ticker}
                </Link>

                <span className="rounded border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--al-on-surface-muted)]">
                  {row.currency === "HKD" ? "HKEX" : "US"}
                </span>

                <span
                  data-testid={`recovery-drawdown-${row.ticker}`}
                  className="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                  style={{
                    backgroundColor: "var(--al-red-bg)",
                    color: "var(--al-red-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bearish) 32%, transparent)",
                  }}
                >
                  {row.drawdownPct.toFixed(1)}%
                </span>

                <span
                  data-testid={`recovery-needed-${row.ticker}`}
                  className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                  style={{
                    backgroundColor: "var(--al-gold-container)",
                    color: "var(--al-gold)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 38%, transparent)",
                  }}
                >
                  <AnimatedNumber
                    value={row.requiredRallyPct}
                    durationMs={180}
                    format={(val) => `Needs +${val.toFixed(1)}%`}
                  />
                </span>
              </div>

              <div
                className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                <span>
                  Spot{" "}
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    {fmtPrice(row.spotPrice, row.currencyPrefix)}
                  </strong>{" "}
                  vs Avg{" "}
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    {fmtPrice(row.avgCost, row.currencyPrefix)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span
                  data-testid={`recovery-gap-${row.ticker}`}
                  className="font-semibold"
                  style={{ color: "var(--al-red-fg)" }}
                >
                  {fmtGapMoney(row.gapToBreakevenLocal, row.currencyPrefix)} to
                  break even
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                href={`/tickers?ticker=${encodeURIComponent(row.ticker)}#trade-discipline-planner`}
                data-testid={`recovery-plan-${row.ticker}`}
                className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <span>Plan →</span>
              </Link>

              <button
                type="button"
                data-testid={`recovery-avg-down-${row.ticker}`}
                onClick={() => handleAvgDownClick(row.ticker)}
                className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                style={{
                  borderColor:
                    "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
                  color: "var(--al-gold)",
                }}
              >
                <Calculator className="size-3 shrink-0" aria-hidden="true" />
                <span>Avg-Down Sim</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
