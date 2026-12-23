"use client";

import * as React from "react";
import { useMemo, useState } from "react";
import { Coins } from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  DEFAULT_USD_HKD_FX,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import { cn } from "@/lib/utils";

export const DEFAULT_CASH_YIELD_PCT = 3.8;
export const MIN_CASH_YIELD_PCT = 0.0;
export const MAX_CASH_YIELD_PCT = 5.5;
export const DEFAULT_STOP_DISTANCE_PCT = 8;
export const MAX_SETUP_CAP_PCT = 25;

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
}: PortfolioIncomeCardProps) {
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();
  const riskProfile = usePersonalRiskProfile();
  const [annualYieldPct, setAnnualYieldPct] = useState<number>(
    DEFAULT_CASH_YIELD_PCT,
  );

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

  if (safeUsd <= 0 && safeHkd <= 0) {
    return null;
  }

  function handlePresetSelect(preset: CashYieldPreset) {
    setAnnualYieldPct(preset.apyPct);
    playDeskSound("tick");
  }

  function handleSliderChange(e: React.ChangeEvent<HTMLInputElement>) {
    const parsed = Number(e.target.value);
    if (!Number.isFinite(parsed)) return;
    setAnnualYieldPct(clampSliderYield(parsed));
  }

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

        <div className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-1.5 font-mono text-[11px] tabular-nums">
          <span style={{ color: "var(--al-on-surface-muted)" }}>US$ </span>
          <strong className="text-[var(--al-on-surface)]">
            {Math.round(safeUsd).toLocaleString("en-US")}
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
            {Math.round(safeHkd).toLocaleString("en-US")}
          </strong>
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
                  "al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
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
            <AnimatedNumber
              value={runway.annualYieldDisplay}
              durationMs={160}
              format={(v) => fmtAnnualYield(v, runway.displayPrefix)}
            />
          </div>
          <div
            data-testid="portfolio-income-kpi-monthly"
            className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <span className="font-semibold text-[var(--al-on-surface)]">
              <AnimatedNumber
                value={runway.monthlyYieldDisplay}
                durationMs={160}
                format={(v) => fmtMonthlyYield(v, runway.displayPrefix)}
              />
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {fmtDailyYield(runway.dailyYieldDisplay, runway.displayPrefix)}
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
            <AnimatedNumber
              value={runway.idleCashDisplay}
              durationMs={160}
              format={(v) => fmtWholeCurrency(v, runway.displayPrefix)}
            />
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
            ({runway.avgStopDistancePct}% stop · ~
            {fmtWholeCurrency(
              runway.typicalTicketDisplay,
              runway.displayPrefix,
            )}
            /setup{runway.typicalTicketCapped ? ", 25% cap" : ""})
          </div>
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
