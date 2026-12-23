"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Pill } from "@/components/primitives";
import { playDeskSound } from "@/lib/desk-audio";
import {
  DEFAULT_USD_HKD_FX,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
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
  const [simulatedFx, setSimulatedFx] = useState<number>(defaultFx);
  const fxTouchedRef = useRef<boolean>(false);

  // Sync default live FX rate unless the trader has manually moved the FX slider.
  useEffect(() => {
    if (!fxTouchedRef.current) {
      setSimulatedFx(clampFx(liveFxRate));
    }
  }, [liveFxRate]);

  const effectiveUsShock = splitMode ? usShock : unifiedShock;
  const effectiveHkShock = splitMode ? hkShock : unifiedShock;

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

  if (rows.length === 0) return null;

  const displayPrefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";
  const isModified =
    Math.abs(effectiveUsShock) > FLOAT_EPSILON ||
    Math.abs(effectiveHkShock) > FLOAT_EPSILON ||
    Math.abs(simulatedFx - defaultFx) > 0.004;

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

  function handleToggleSplitMode() {
    setSplitMode((prev) => {
      const next = !prev;
      if (next) {
        setUsShock(unifiedShock);
        setHkShock(unifiedShock);
      } else {
        const midpoint = Math.round(((usShock + hkShock) / 2) * 2) / 2;
        setUnifiedShock(midpoint);
      }
      return next;
    });
    playDeskSound("tick");
  }

  function handleReset() {
    setUnifiedShock(0);
    setUsShock(0);
    setHkShock(0);
    fxTouchedRef.current = false;
    setSimulatedFx(defaultFx);
    playDeskSound("tick");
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="portfolio-split-shock-toggle"
            data-active={splitMode ? "true" : "false"}
            aria-pressed={splitMode}
            onClick={handleToggleSplitMode}
            className="al-chip-btn whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          >
            <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{splitMode ? "Split US / HKEX: ON" : "Split US / HKEX"}</span>
          </button>

          {showResetButton && (
            <button
              type="button"
              data-testid="portfolio-stress-reset-btn"
              onClick={handleReset}
              className="al-chip-btn whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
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
              className="al-chip-btn whitespace-nowrap px-3 py-1.5 text-xs font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              {preset.label}
            </button>
          );
        })}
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
                fxTouchedRef.current = true;
                setSimulatedFx(clampFx(val));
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
      {(stress.breachedStops.length > 0 || stress.noStopHoldings.length > 0) && (
        <div
          data-testid="portfolio-stress-stop-chips"
          className="flex flex-wrap items-center gap-2 pt-0.5"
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
        </div>
      )}
    </section>
  );
}
