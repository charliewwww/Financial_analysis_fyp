"use client";

import * as React from "react";
import { useMemo, useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { cn } from "@/lib/utils";

export type WhatIfDirection = "LONG" | "SHORT";
export type WhatIfPresetId = "gap5" | "stop" | "entry" | "r1" | "r2" | "r3";
export type WhatIfZone = "gap_danger" | "loss" | "breakeven" | "profit";

export interface WhatIfPreset {
  id: WhatIfPresetId;
  label: string;
  price: number;
}

export interface WhatIfBoundsInput {
  entryPrice: number;
  stopPrice: number;
  direction: WhatIfDirection;
}

export interface WhatIfBoundsResult {
  minPrice: number;
  maxPrice: number;
  step: number;
  riskPerShare: number;
  defaultPrice: number;
  presets: WhatIfPreset[];
}

export interface EvaluateWhatIfInput {
  simulatedPrice: number;
  entryPrice: number;
  stopPrice: number;
  shares: number;
  direction: WhatIfDirection;
  accountSize: number;
}

export interface WhatIfEvaluation {
  simulatedPrice: number;
  pctFromEntry: number;
  pnlAmount: number;
  rMultiple: number;
  accountImpactPct: number;
  zone: WhatIfZone;
}

export interface WhatIfPriceSimulatorProps {
  ticker: string;
  currencyPrefix: string;
  entryPrice: number;
  stopPrice: number;
  shares: number;
  direction: WhatIfDirection;
  accountSize: number;
  boardLotSize?: number | null;
  boardLots?: number | null;
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function normalizeZero(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.abs(value) < 1e-12 || Object.is(value, -0) ? 0 : value;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded =
    Math.sign(value) *
    (Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100);
  return normalizeZero(rounded);
}

function resolveSliderStep(span: number): number {
  if (!Number.isFinite(span) || span <= 0) return 0.01;
  if (span < 15) return 0.01;
  if (span < 80) return 0.05;
  if (span < 350) return 0.1;
  if (span < 1_500) return 0.5;
  return 1;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function fmtPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtCash(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const abs = round2(Math.abs(value));
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  return `${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const fixed = Math.abs(value).toFixed(1);
  if (fixed === "0.0") return "0.0%";
  return value > 0 ? `+${fixed}%` : `-${fixed}%`;
}

function formatSignedPnl(pnlAmount: number, prefix: string): string {
  const rounded = round2(pnlAmount);
  if (rounded > 0) return `+${fmtCash(rounded, prefix)}`;
  if (rounded < 0) return `-${fmtCash(Math.abs(rounded), prefix)}`;
  return `${prefix}0`;
}

function formatSignedR(rMultiple: number): string {
  const rounded = round2(rMultiple);
  if (rounded > 0) return `+${rounded.toFixed(2)}R`;
  if (rounded < 0) return `-${Math.abs(rounded).toFixed(2)}R`;
  return "0.00R";
}

function zoneMeta(zone: WhatIfZone): {
  label: string;
  color: string;
  bg: string;
  border: string;
} {
  if (zone === "profit") {
    return {
      label: "Profit Zone",
      color: "var(--al-green-fg)",
      bg: "var(--al-green-bg)",
      border: "color-mix(in srgb, var(--al-bullish) 28%, var(--al-outline))",
    };
  }
  if (zone === "gap_danger") {
    return {
      label: "Gap Slippage",
      color: "var(--al-red-fg)",
      bg: "var(--al-red-bg)",
      border: "color-mix(in srgb, var(--al-bearish) 36%, var(--al-outline))",
    };
  }
  if (zone === "loss") {
    return {
      label: "Risk Band",
      color: "var(--al-red-fg)",
      bg: "color-mix(in srgb, var(--al-red-bg) 65%, var(--al-surface-card))",
      border: "color-mix(in srgb, var(--al-bearish) 24%, var(--al-outline))",
    };
  }
  return {
    label: "Breakeven",
    color: "var(--al-on-surface-muted)",
    bg: "var(--al-gray-bg)",
    border: "var(--al-outline)",
  };
}

/**
 * Computes sensible slider bounds, magnitude-scaled keyboard step, and 6 instant
 * scenario snap presets for either LONG (stop < entry) or SHORT (stop > entry) plans.
 */
export function computeWhatIfBounds(
  input: WhatIfBoundsInput,
): WhatIfBoundsResult | null {
  const { entryPrice, stopPrice, direction } = input;
  if (!isPositiveFinite(entryPrice) || !isPositiveFinite(stopPrice)) {
    return null;
  }

  if (direction === "LONG" && !(stopPrice < entryPrice)) {
    return null;
  }
  if (direction === "SHORT" && !(stopPrice > entryPrice)) {
    return null;
  }

  const riskPerShare =
    direction === "SHORT" ? stopPrice - entryPrice : entryPrice - stopPrice;
  if (!Number.isFinite(riskPerShare) || !(riskPerShare > 0)) {
    return null;
  }

  const minPrice =
    direction === "LONG"
      ? round2(Math.max(0.01, stopPrice * 0.94))
      : round2(Math.max(0.01, entryPrice - riskPerShare * 3.25));
  const maxPrice =
    direction === "LONG"
      ? round2(entryPrice + riskPerShare * 3.25)
      : round2(stopPrice * 1.06);

  if (!(maxPrice > minPrice)) {
    return null;
  }

  const step = resolveSliderStep(maxPrice - minPrice);

  const rawPresets: ReadonlyArray<{
    id: WhatIfPresetId;
    label: string;
    rawPrice: number;
  }> =
    direction === "LONG"
      ? [
          { id: "gap5", label: "Gap -5%", rawPrice: Math.max(0.01, stopPrice * 0.95) },
          { id: "stop", label: "Stop -1R", rawPrice: stopPrice },
          { id: "entry", label: "Entry 0R", rawPrice: entryPrice },
          { id: "r1", label: "+1R", rawPrice: entryPrice + riskPerShare },
          { id: "r2", label: "+2R", rawPrice: entryPrice + riskPerShare * 2 },
          { id: "r3", label: "+3R", rawPrice: entryPrice + riskPerShare * 3 },
        ]
      : [
          { id: "gap5", label: "Gap -5%", rawPrice: stopPrice * 1.05 },
          { id: "stop", label: "Stop -1R", rawPrice: stopPrice },
          { id: "entry", label: "Entry 0R", rawPrice: entryPrice },
          {
            id: "r1",
            label: "+1R",
            rawPrice: Math.max(0.01, entryPrice - riskPerShare),
          },
          {
            id: "r2",
            label: "+2R",
            rawPrice: Math.max(0.01, entryPrice - riskPerShare * 2),
          },
          {
            id: "r3",
            label: "+3R",
            rawPrice: Math.max(0.01, entryPrice - riskPerShare * 3),
          },
        ];

  const presets: WhatIfPreset[] = rawPresets.map((item) => ({
    id: item.id,
    label: item.label,
    price: clamp(round2(item.rawPrice), minPrice, maxPrice),
  }));

  const defaultPreset =
    presets.find((preset) => preset.id === "r1") ??
    presets.find((preset) => preset.id === "entry") ??
    presets[0];

  return {
    minPrice,
    maxPrice,
    step,
    riskPerShare: round2(riskPerShare),
    defaultPrice: defaultPreset.price,
    presets,
  };
}

/**
 * Evaluates exact P&L, R-multiple, % price move from entry, account equity impact,
 * and semantic risk/profit zone for any simulated exit price.
 */
export function evaluateWhatIfPrice(
  input: EvaluateWhatIfInput,
): WhatIfEvaluation {
  const { simulatedPrice, entryPrice, stopPrice, shares, direction, accountSize } =
    input;

  const safePrice = Number.isFinite(simulatedPrice) ? round2(simulatedPrice) : 0;
  const safeShares =
    Number.isFinite(shares) && shares > 0 ? shares : 0;

  const pctFromEntry = isPositiveFinite(entryPrice)
    ? normalizeZero(((safePrice - entryPrice) / entryPrice) * 100)
    : 0;

  const rawPnl =
    direction === "SHORT"
      ? (entryPrice - safePrice) * safeShares
      : (safePrice - entryPrice) * safeShares;
  const pnlAmount = round2(rawPnl);

  const rawRiskPerShare =
    direction === "SHORT" ? stopPrice - entryPrice : entryPrice - stopPrice;
  const rMultiple =
    Number.isFinite(rawRiskPerShare) && rawRiskPerShare > 0
      ? normalizeZero(
          direction === "SHORT"
            ? (entryPrice - safePrice) / rawRiskPerShare
            : (safePrice - entryPrice) / rawRiskPerShare,
        )
      : 0;

  const accountImpactPct = isPositiveFinite(accountSize)
    ? normalizeZero((pnlAmount / accountSize) * 100)
    : 0;

  let zone: WhatIfZone;
  if (rMultiple < -1 - 1e-6) {
    zone = "gap_danger";
  } else if (rMultiple < -1e-4) {
    zone = "loss";
  } else if (rMultiple > 1e-4) {
    zone = "profit";
  } else {
    zone = "breakeven";
  }

  return {
    simulatedPrice: safePrice,
    pctFromEntry,
    pnlAmount,
    rMultiple,
    accountImpactPct,
    zone,
  };
}

export function WhatIfPriceSimulator({
  ticker,
  currencyPrefix,
  entryPrice,
  stopPrice,
  shares,
  direction,
  accountSize,
  boardLotSize,
  boardLots,
}: WhatIfPriceSimulatorProps) {
  const bounds = useMemo(
    () =>
      computeWhatIfBounds({
        entryPrice,
        stopPrice,
        direction,
      }),
    [entryPrice, stopPrice, direction],
  );

  const anchorKey = `${ticker.trim().toUpperCase()}|${direction}|${round2(entryPrice)}|${round2(stopPrice)}`;

  const [selection, setSelection] = useState<{
    anchorKey: string;
    price: number;
  } | null>(null);

  if (!bounds || !isPositiveFinite(shares)) {
    return null;
  }

  const simulatedPrice =
    selection && selection.anchorKey === anchorKey
      ? clamp(selection.price, bounds.minPrice, bounds.maxPrice)
      : bounds.defaultPrice;

  const evaluation = evaluateWhatIfPrice({
    simulatedPrice,
    entryPrice,
    stopPrice,
    shares,
    direction,
    accountSize,
  });

  const isMovedOffDefault = Math.abs(simulatedPrice - bounds.defaultPrice) >= 0.005;
  const span = bounds.maxPrice - bounds.minPrice;
  const toPercent = (price: number): number =>
    clamp(((price - bounds.minPrice) / span) * 100, 0, 100);

  const thumbPct = toPercent(simulatedPrice);
  const entryPct = toPercent(entryPrice);
  const stopPct = toPercent(stopPrice);

  // Active displacement bar stretched cleanly from Entry -> Thumb
  const fillLeftPct = Math.min(entryPct, thumbPct);
  const fillWidthPct = Math.abs(thumbPct - entryPct);

  const activeZone = zoneMeta(evaluation.zone);
  const pnlColor =
    evaluation.pnlAmount > 0
      ? "var(--al-green-fg)"
      : evaluation.pnlAmount < 0
        ? "var(--al-red-fg)"
        : "var(--al-on-surface-muted)";
  const rColor =
    round2(evaluation.rMultiple) > 0
      ? "var(--al-green-fg)"
      : round2(evaluation.rMultiple) < 0
        ? "var(--al-red-fg)"
        : "var(--al-on-surface-muted)";
  const accountColor =
    evaluation.pnlAmount > 0
      ? "var(--al-green-fg)"
      : evaluation.pnlAmount < 0
        ? "var(--al-red-fg)"
        : "var(--al-on-surface-muted)";

  const thumbAccent =
    evaluation.zone === "profit"
      ? "var(--al-bullish)"
      : evaluation.zone === "gap_danger" || evaluation.zone === "loss"
        ? "var(--al-bearish)"
        : "var(--al-gold)";

  // Zone track segments oriented strictly along the ascending price axis
  const trackGradient =
    direction === "LONG"
      ? `linear-gradient(90deg,
          color-mix(in srgb, var(--al-red-bold) 24%, var(--al-bar-track)) 0%,
          color-mix(in srgb, var(--al-red-bold) 24%, var(--al-bar-track)) ${stopPct.toFixed(2)}%,
          color-mix(in srgb, var(--al-on-surface-muted) 22%, var(--al-bar-track)) ${stopPct.toFixed(2)}%,
          color-mix(in srgb, var(--al-on-surface-muted) 22%, var(--al-bar-track)) ${entryPct.toFixed(2)}%,
          color-mix(in srgb, var(--al-gold) 24%, var(--al-bar-track)) ${entryPct.toFixed(2)}%,
          color-mix(in srgb, var(--al-green-bold) 32%, var(--al-bar-track)) 100%)`
      : `linear-gradient(90deg,
          color-mix(in srgb, var(--al-green-bold) 32%, var(--al-bar-track)) 0%,
          color-mix(in srgb, var(--al-gold) 24%, var(--al-bar-track)) ${entryPct.toFixed(2)}%,
          color-mix(in srgb, var(--al-on-surface-muted) 22%, var(--al-bar-track)) ${entryPct.toFixed(2)}%,
          color-mix(in srgb, var(--al-on-surface-muted) 22%, var(--al-bar-track)) ${stopPct.toFixed(2)}%,
          color-mix(in srgb, var(--al-red-bold) 24%, var(--al-bar-track)) ${stopPct.toFixed(2)}%,
          color-mix(in srgb, var(--al-red-bold) 24%, var(--al-bar-track)) 100%)`;

  const activePresetId =
    bounds.presets.find(
      (preset) => Math.abs(simulatedPrice - preset.price) < 0.005,
    )?.id ?? null;

  const sizeCaption =
    boardLotSize != null && boardLots != null
      ? `${shares.toLocaleString("en-US")} sh (${boardLots} ${boardLots === 1 ? "lot" : "lots"})`
      : `${shares.toLocaleString("en-US")} sh`;

  const formattedReadout = `${fmtPrice(evaluation.simulatedPrice, currencyPrefix)} (${formatSignedPct(evaluation.pctFromEntry)})`;

  function handlePriceUpdate(nextPrice: number) {
    if (!Number.isFinite(nextPrice)) return;
    setSelection({
      anchorKey,
      price: clamp(round2(nextPrice), bounds!.minPrice, bounds!.maxPrice),
    });
  }

  return (
    <div
      data-testid="what-if-price-simulator"
      data-zone={evaluation.zone}
      data-direction={direction}
      aria-label={`Interactive What-If price simulator for ${ticker}`}
      className="al-print-hide print:hidden min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3 sm:p-3.5"
    >
      {/* Header Row */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="al-eyebrow inline-flex items-center gap-1.5">
            <SlidersHorizontal
              className="size-3 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Interactive What-If Simulator</span>
          </span>
          <span
            className="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold leading-4"
            style={{
              color: activeZone.color,
              backgroundColor: activeZone.bg,
              borderColor: activeZone.border,
            }}
          >
            {activeZone.label}
          </span>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            data-testid="what-if-price-readout"
            className="font-mono text-xs font-bold tabular-nums text-foreground sm:text-sm"
          >
            {formattedReadout}
          </span>
          {isMovedOffDefault ? (
            <button
              type="button"
              data-testid="what-if-reset-btn"
              onClick={() => setSelection(null)}
              title={`Reset simulator to +1R (${fmtPrice(bounds.defaultPrice, currencyPrefix)})`}
              className="al-chip-btn shrink-0 px-2 py-0.5 text-[10px]"
            >
              <RotateCcw className="size-2.5 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* 3-Tile Live Readout Strip */}
      <div className="grid min-w-0 max-w-full grid-cols-3 gap-2">
        <div
          className="min-w-0 rounded-lg border px-2.5 py-2 sm:px-3"
          style={{
            borderColor:
              evaluation.zone === "gap_danger"
                ? activeZone.border
                : "var(--al-outline)",
            backgroundColor:
              evaluation.zone === "gap_danger"
                ? "color-mix(in srgb, var(--al-red-bg) 55%, var(--al-surface-card))"
                : "var(--al-surface-card)",
          }}
        >
          <div
            className="truncate text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Projected P&amp;L
          </div>
          <div
            data-testid="what-if-pnl"
            className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
            style={{ color: pnlColor }}
          >
            <AnimatedNumber
              value={evaluation.pnlAmount}
              format={(val) => formatSignedPnl(val, currencyPrefix)}
            />
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
          <div
            className="truncate text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            R-Multiple
          </div>
          <div
            data-testid="what-if-r-multiple"
            className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
            style={{ color: rColor }}
          >
            <AnimatedNumber
              value={evaluation.rMultiple}
              format={formatSignedR}
            />
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
          <div
            className="truncate text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Account Impact
          </div>
          <div
            data-testid="what-if-account-pct"
            className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-sm"
            style={{ color: accountColor }}
          >
            <AnimatedNumber
              value={evaluation.accountImpactPct}
              format={formatSignedPct}
            />
          </div>
        </div>
      </div>

      {/* Silky Interactive Range Slider layered over Zone Track */}
      <div className="min-w-0 max-w-full space-y-1.5 pt-0.5">
        <div className="relative flex h-8 w-full items-center select-none">
          {/* Styled Zone Track */}
          <div
            aria-hidden="true"
            className="pointer-events-none relative h-2.5 w-full overflow-hidden rounded-full border border-[var(--al-outline)]"
            style={{ background: trackGradient }}
          >
            {/* Active displacement fill from Entry -> Handle */}
            {fillWidthPct > 0.1 ? (
              <div
                className="absolute top-0 bottom-0"
                style={{
                  left: `${fillLeftPct}%`,
                  width: `${fillWidthPct}%`,
                  backgroundColor:
                    evaluation.zone === "profit"
                      ? "color-mix(in srgb, var(--al-bullish) 52%, transparent)"
                      : "color-mix(in srgb, var(--al-bearish) 48%, transparent)",
                }}
              />
            ) : null}
          </div>

          {/* Stop Anchor Tick */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 z-10 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: `${stopPct}%`,
              backgroundColor: "var(--al-bearish)",
            }}
          />

          {/* Entry Anchor Tick */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 z-10 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: `${entryPct}%`,
              backgroundColor: "var(--al-on-surface)",
            }}
          />

          {/* Native Accessible 60fps HTML5 Range Slider */}
          <input
            type="range"
            data-testid="what-if-slider"
            aria-label="Simulate exit price"
            aria-valuetext={`${formattedReadout}, ${formatSignedPnl(evaluation.pnlAmount, currencyPrefix)}, ${formatSignedR(evaluation.rMultiple)}`}
            min={bounds.minPrice}
            max={bounds.maxPrice}
            step={bounds.step}
            value={simulatedPrice}
            onChange={(event) => handlePriceUpdate(Number(event.target.value))}
            className="peer absolute inset-0 z-20 m-0 h-full w-full cursor-ew-resize appearance-none opacity-0"
          />

          {/* Tactile Editorial Handle synchronized to simulatedPrice */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute top-1/2 z-10 flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 shadow-sm",
              "peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--al-gold)] peer-focus-visible:ring-offset-2",
              "peer-active:scale-110",
            )}
            style={{
              left: `${thumbPct}%`,
              backgroundColor: "var(--al-surface-elevated)",
              borderColor: thumbAccent,
              boxShadow: "var(--al-shadow-gold)",
            }}
          >
            <span
              className="size-1.5 rounded-full"
              style={{ backgroundColor: thumbAccent }}
            />
          </div>
        </div>

        {/* Scale Legend */}
        <div
          className="flex min-w-0 max-w-full items-center justify-between gap-2 font-mono text-[10px] tabular-nums"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <span className="truncate">
            {fmtPrice(bounds.minPrice, currencyPrefix)}
          </span>
          <span className="truncate text-center">
            {`Entry ${fmtPrice(entryPrice, currencyPrefix)} · ${sizeCaption}`}
          </span>
          <span className="truncate text-right">
            {fmtPrice(bounds.maxPrice, currencyPrefix)}
          </span>
        </div>
      </div>

      {/* 6 Instant Scenario Snap Chips */}
      <div
        role="group"
        aria-label="What-if price scenarios"
        className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
      >
        {bounds.presets.map((preset) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`what-if-preset-${preset.id}`}
              aria-pressed={isActive}
              data-active={isActive ? "true" : "false"}
              title={`Snap to ${preset.label} (${fmtPrice(preset.price, currencyPrefix)})`}
              onClick={() => handlePriceUpdate(preset.price)}
              className="al-chip-btn px-2.5 py-1 font-mono text-[11px] tabular-nums"
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
