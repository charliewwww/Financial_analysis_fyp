"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Crosshair,
  RotateCcw,
  Scale,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";

import { stripCitationTags } from "@/lib/citations";
import { cn } from "@/lib/utils";

export type IntuitionSignal = "BULLISH" | "BEARISH" | "NEUTRAL";

export interface SignalCompassGaugeProps {
  signal: IntuitionSignal | string;
  conviction?: number | null; // 0-5 scale
  confidencePct?: number | null; // 0-100 scale
  label?: string;
  compact?: boolean;
  className?: string;
}

export interface ConvictionPipsProps {
  conviction: number | null | undefined; // 0-5 scale
  stated?: boolean;
  signal?: IntuitionSignal | string;
  size?: "sm" | "md";
  showLabel?: boolean;
  className?: string;
}

export interface ReadinessGateItem {
  id: string;
  label: string;
  passed: boolean;
  detail?: string;
}

export interface ReadinessGateStripProps {
  items: ReadinessGateItem[];
  className?: string;
}

export interface CatalystRiskBalanceProps {
  catalyst?: string | null;
  risk?: string | null;
  catalystFallback?: string;
  riskFallback?: string;
  compact?: boolean;
  className?: string;
}

export interface PriceLevelRulerProps {
  ticker: string;
  currency?: "USD" | "HKD" | string;
  spotPrice?: number | null;
  sma20?: number | null;
  sma50?: number | null;
  invalidationPrice?: number | null;
  supportPrice?: number | null;
  resistancePrice?: number | null;
  week52Low?: number | null;
  week52High?: number | null;
  signal?: IntuitionSignal | string;
  className?: string;
}

// ── Geometry & Signal Helpers ─────────────────────────────────────────────────

const GAUGE_CX = 90;
const GAUGE_CY = 88;
const GAUGE_R = 68;
const COMPASS_TICKS = [-86, -45, 0, 45, 86] as const;

function normalizeIntuitionSignal(raw: string | null | undefined): IntuitionSignal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY" || upper === "STRONG_BUY") {
    return "BULLISH";
  }
  if (
    upper === "BEARISH" ||
    upper === "SELL" ||
    upper === "AVOID" ||
    upper === "STRONG_SELL"
  ) {
    return "BEARISH";
  }
  return "NEUTRAL";
}

function polarToCartesian(angleDeg: number, radius = GAUGE_R): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: Number((GAUGE_CX + radius * Math.cos(rad)).toFixed(2)),
    y: Number((GAUGE_CY + radius * Math.sin(rad)).toFixed(2)),
  };
}

function describeArc(startDeg: number, endDeg: number, radius = GAUGE_R): string {
  const start = polarToCartesian(startDeg, radius);
  const end = polarToCartesian(endDeg, radius);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  const sweep = endDeg >= startDeg ? 1 : 0;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} ${sweep} ${end.x} ${end.y}`;
}

function computeNeedleAngle(
  signal: IntuitionSignal,
  conviction: number | null | undefined,
): number {
  if (signal === "NEUTRAL") return 0;
  const hasConv = typeof conviction === "number" && Number.isFinite(conviction);
  const clamped = hasConv ? Math.max(0, Math.min(5, conviction)) : 3;
  // conv 1 -> 32 deg, conv 2 -> 42 deg, conv 3 -> 52 deg, conv 4 -> 62 deg, conv 5 -> 72 deg
  const magnitude = clamped <= 0 ? 22 : 22 + clamped * 10;
  return signal === "BEARISH" ? -magnitude : magnitude;
}

function derivePostureLabel(
  signal: IntuitionSignal,
  conviction: number | null | undefined,
): string {
  const hasConv = typeof conviction === "number" && Number.isFinite(conviction);
  if (signal === "BULLISH") {
    return hasConv && conviction >= 4 ? "Strong Bullish" : "Constructive Bull";
  }
  if (signal === "BEARISH") {
    return hasConv && conviction >= 4 ? "Strong Bearish" : "Cautious Bear";
  }
  return "Balanced / Neutral";
}

function formatConvictionNumber(value: number): string {
  const clamped = Math.max(0, Math.min(5, value));
  return Number.isInteger(clamped) ? String(clamped) : clamped.toFixed(1);
}

function signalPalette(signal: IntuitionSignal): {
  accent: string;
  fg: string;
  glowClass: string;
  borderClass: string;
} {
  if (signal === "BULLISH") {
    return {
      accent: "var(--al-bullish)",
      fg: "var(--al-green-fg)",
      glowClass: "al-signal-glow-bull",
      borderClass: "border-emerald-300 dark:border-emerald-800",
    };
  }
  if (signal === "BEARISH") {
    return {
      accent: "var(--al-bearish)",
      fg: "var(--al-red-fg)",
      glowClass: "al-signal-glow-bear",
      borderClass: "border-rose-300 dark:border-rose-800",
    };
  }
  return {
    accent: "var(--al-neutral)",
    fg: "var(--al-on-surface-muted)",
    glowClass: "al-signal-glow-gold",
    borderClass: "border-[var(--al-outline)]",
  };
}

function pipAccentColor(signal: IntuitionSignal | string | undefined): string {
  if (!signal || !signal.trim()) return "var(--al-gold)";
  const normalized = normalizeIntuitionSignal(signal);
  if (normalized === "BULLISH") return "var(--al-bullish)";
  if (normalized === "BEARISH") return "var(--al-bearish)";
  return "var(--al-amber-bold)";
}

function pipRingClass(signal: IntuitionSignal | string | undefined): string {
  if (!signal || !signal.trim()) return "ring-1 ring-[var(--al-gold)]";
  const normalized = normalizeIntuitionSignal(signal);
  if (normalized === "BULLISH") {
    return "ring-1 ring-emerald-300 dark:ring-emerald-800";
  }
  if (normalized === "BEARISH") {
    return "ring-1 ring-rose-300 dark:ring-rose-800";
  }
  return "ring-1 ring-amber-300 dark:ring-amber-800";
}

// ── 1. SignalCompassGauge ─────────────────────────────────────────────────────

/**
 * SignalCompassGauge — Semicircular institutional directional gauge translating
 * raw signal + conviction + evidence into an instant visual posture read.
 */
export function SignalCompassGauge({
  signal,
  conviction,
  confidencePct,
  label,
  compact = false,
  className,
}: SignalCompassGaugeProps) {
  const normalized = normalizeIntuitionSignal(signal);
  const angle = computeNeedleAngle(normalized, conviction);
  const palette = signalPalette(normalized);

  const postureLabel = label?.trim() || derivePostureLabel(normalized, conviction);

  const hasConv = typeof conviction === "number" && Number.isFinite(conviction);
  const hasConf = typeof confidencePct === "number" && Number.isFinite(confidencePct);

  const subParts: string[] = [];
  if (hasConv) {
    subParts.push(`Conv ${formatConvictionNumber(conviction)}/5`);
  }
  if (hasConf) {
    const pct = Math.round(Math.max(0, Math.min(100, confidencePct)));
    subParts.push(`${pct}% ev.`);
  }
  const subReadout = subParts.join(" · ");

  const ariaLabel = subReadout
    ? `Signal compass: ${postureLabel}, ${subReadout}`
    : `Signal compass: ${postureLabel}`;

  const activeArcPath =
    normalized === "BULLISH"
      ? describeArc(0, angle)
      : normalized === "BEARISH"
        ? describeArc(angle, 0)
        : describeArc(-18, 18);

  return (
    <div
      className={cn(
        "inline-flex max-w-full flex-col items-center rounded-2xl border bg-[var(--al-surface-card)] text-center",
        palette.borderClass,
        palette.glowClass,
        compact ? "px-2.5 py-2" : "px-3.5 py-2.5",
        className,
      )}
    >
      <svg
        viewBox="0 0 180 108"
        role="img"
        aria-label={ariaLabel}
        className={cn("h-auto shrink-0 overflow-visible", compact ? "w-[116px]" : "w-[152px]")}
      >
        {/* Continuous neutral base track */}
        <path
          d={describeArc(-86, 86)}
          fill="none"
          stroke="var(--al-bar-track)"
          strokeWidth={11}
          strokeLinecap="round"
        />

        {/* 3 subtle semantic segments: Bearish left, Neutral center, Bullish right */}
        <path
          d={describeArc(-86, -31)}
          fill="none"
          stroke="var(--al-bearish)"
          strokeOpacity={0.18}
          strokeWidth={10}
          strokeLinecap="round"
        />
        <path
          d={describeArc(-25, 25)}
          fill="none"
          stroke="var(--al-neutral)"
          strokeOpacity={0.22}
          strokeWidth={10}
          strokeLinecap="round"
        />
        <path
          d={describeArc(31, 86)}
          fill="none"
          stroke="var(--al-bullish)"
          strokeOpacity={0.18}
          strokeWidth={10}
          strokeLinecap="round"
        />

        {/* Active semantic arc highlight */}
        <path
          d={activeArcPath}
          fill="none"
          stroke={palette.accent}
          strokeWidth={10}
          strokeLinecap="round"
        />

        {/* Precision compass outer tick marks */}
        {COMPASS_TICKS.map((deg) => {
          const inner = polarToCartesian(deg, GAUGE_R + 8);
          const outer = polarToCartesian(deg, GAUGE_R + 12);
          return (
            <line
              key={deg}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--al-on-surface-muted)"
              strokeOpacity={deg === 0 ? 0.55 : 0.35}
              strokeWidth={deg === 0 ? 1.6 : 1.1}
              strokeLinecap="round"
            />
          );
        })}

        {/* Animated compass needle */}
        <g
          data-testid="signal-compass-needle"
          data-angle={angle}
          className="al-gauge-needle"
          style={{
            transform: `rotate(${angle}deg)`,
            transformOrigin: `${GAUGE_CX}px ${GAUGE_CY}px`,
          }}
        >
          <polygon
            points={`${GAUGE_CX},27 ${GAUGE_CX + 3.2},${GAUGE_CY} ${GAUGE_CX},${GAUGE_CY + 7} ${GAUGE_CX - 3.2},${GAUGE_CY}`}
            fill="var(--al-gold)"
          />
          <circle cx={GAUGE_CX} cy={31.5} r={2.2} fill={palette.accent} />
        </g>

        {/* Precision pivot hub */}
        <circle
          cx={GAUGE_CX}
          cy={GAUGE_CY}
          r={7.5}
          fill="var(--al-surface-elevated)"
          stroke="var(--al-gold)"
          strokeWidth={2.2}
        />
        <circle cx={GAUGE_CX} cy={GAUGE_CY} r={3} fill={palette.accent} />

        {/* Subtle end-pole cues */}
        <text
          x={18}
          y={104}
          textAnchor="start"
          fontSize="7.5"
          fontWeight={700}
          letterSpacing="0.08em"
          fill="var(--al-on-surface-muted)"
        >
          BEAR
        </text>
        <text
          x={162}
          y={104}
          textAnchor="end"
          fontSize="7.5"
          fontWeight={700}
          letterSpacing="0.08em"
          fill="var(--al-on-surface-muted)"
        >
          BULL
        </text>
      </svg>

      {/* Centered human intuition readout */}
      <div className={cn("mt-0.5 flex flex-col items-center", compact ? "gap-0" : "gap-0.5")}>
        <span
          className={cn(
            "font-heading font-extrabold leading-tight tracking-tight",
            compact ? "text-xs" : "text-sm",
          )}
          style={{ color: palette.accent }}
        >
          {postureLabel}
        </span>
        {subReadout ? (
          <span
            className={cn(
              "tabular-nums font-mono font-semibold text-[var(--al-on-surface-muted)]",
              compact ? "text-[10px]" : "text-[11px]",
            )}
          >
            {subReadout}
          </span>
        ) : null}
      </div>
    </div>
  );
}

// ── 2. ConvictionPips ─────────────────────────────────────────────────────────

/**
 * ConvictionPips — Tactile 5-segment conviction meter tinted by signal polarity
 * (bullish emerald, bearish crimson, neutral amber, or signature gold default).
 */
export function ConvictionPips({
  conviction,
  stated,
  signal,
  size = "sm",
  showLabel = true,
  className,
}: ConvictionPipsProps) {
  if (stated === false) {
    return (
      <span
        className={cn(
          "inline-flex items-center italic text-[var(--al-on-surface-muted)]",
          size === "md" ? "text-xs" : "text-[11px]",
          className,
        )}
      >
        Not stated
      </span>
    );
  }

  const hasValue = typeof conviction === "number" && Number.isFinite(conviction);
  const clamped = hasValue ? Math.max(0, Math.min(5, Math.round(conviction))) : 0;
  const fillColor = pipAccentColor(signal);
  const activeRingClass = pipRingClass(signal);

  return (
    <div className={cn("inline-flex max-w-full flex-wrap items-center gap-2", className)}>
      <div
        role="meter"
        aria-label={hasValue ? `Conviction ${clamped} of 5` : "Conviction not stated"}
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={clamped}
        aria-valuetext={hasValue ? `${clamped} of 5` : "Not stated"}
        className={cn("inline-flex items-center", size === "md" ? "gap-1.5" : "gap-1")}
      >
        {Array.from({ length: 5 }, (_, idx) => {
          const active = hasValue && idx < clamped;
          return (
            <span
              key={idx}
              aria-hidden="true"
              data-pip-active={active ? "true" : "false"}
              className={cn(
                "rounded-full transition-colors duration-200",
                size === "md" ? "h-2 w-5" : "h-1.5 w-3.5",
                active
                  ? activeRingClass
                  : "ring-1 ring-inset ring-[var(--al-outline)]",
              )}
              style={{
                backgroundColor: active ? fillColor : "var(--al-bar-track)",
              }}
            />
          );
        })}
      </div>
      {showLabel !== false ? (
        <span
          className={cn(
            "tabular-nums shrink-0 font-mono font-bold text-[var(--al-on-surface)]",
            size === "md" ? "text-xs" : "text-[11px]",
          )}
        >
          {hasValue ? `${clamped}/5` : "—/5"}
        </span>
      ) : null}
    </div>
  );
}

// ── 3. ReadinessGateStrip ─────────────────────────────────────────────────────

/**
 * ReadinessGateStrip — Scannable traffic-light strip of deterministic trust
 * gates paired with a live readiness completion progress bar.
 */
export function ReadinessGateStrip({ items, className }: ReadinessGateStripProps) {
  if (!items || items.length === 0) return null;

  const total = items.length;
  const passedCount = items.filter((item) => item.passed).length;
  const pct = Math.round((passedCount / total) * 100);
  const allPassed = passedCount === total;

  const progressColor = allPassed
    ? "var(--al-gold)"
    : passedCount > 0
      ? "var(--al-amber-bold)"
      : "var(--al-bearish)";

  const summaryLabel = `${passedCount}/${total} readiness checks passed`;

  return (
    <div
      className={cn(
        "min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3",
        className,
      )}
    >
      {/* Top progress summary */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--al-on-surface)]">
            {summaryLabel}
          </span>
          <span
            className="tabular-nums font-mono text-[11px] font-bold"
            style={{ color: allPassed ? "var(--al-on-surface-muted)" : progressColor }}
          >
            {pct}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={summaryLabel}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={passedCount}
          className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
        >
          <div
            className="al-bar-fill-smooth h-full rounded-full"
            style={{ width: `${pct}%`, backgroundColor: progressColor }}
          />
        </div>
      </div>

      {/* Deterministic trust gate chips — calm neutral slate for passed, solid warm-amber for unmet/blocking */}
      <div className="flex min-w-0 max-w-full flex-wrap gap-1.5">
        {items.map((item) => (
          <span
            key={item.id}
            title={item.detail}
            data-gate-passed={item.passed ? "true" : "false"}
            className={cn(
              "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors",
              item.passed
                ? "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]"
                : "border-amber-300 dark:border-amber-800",
              item.detail ? "cursor-help" : undefined,
            )}
            style={
              item.passed
                ? undefined
                : {
                    backgroundColor: "var(--al-amber-bg)",
                    color: "var(--al-amber-fg)",
                  }
            }
          >
            {item.passed ? (
              <CheckCircle2
                className="size-3.5 shrink-0 opacity-75"
                style={{ color: "var(--al-on-surface-muted)" }}
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-amber-bold)" }}
                aria-hidden="true"
              />
            )}
            <span>{item.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

// ── 4. CatalystRiskBalance ────────────────────────────────────────────────────

/**
 * CatalystRiskBalance — Two-column visual tension card pairing the primary
 * upside catalyst against the thesis invalidation risk with stripped prose.
 */
export function CatalystRiskBalance({
  catalyst,
  risk,
  catalystFallback = "No primary catalyst stated.",
  riskFallback = "No invalidation risk stated.",
  compact = false,
  className,
}: CatalystRiskBalanceProps) {
  const cleanCatalyst = stripCitationTags(catalyst);
  const cleanRisk = stripCitationTags(risk);
  const hasCatalyst = cleanCatalyst.length > 0;
  const hasRisk = cleanRisk.length > 0;

  return (
    <div className={cn("grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-2", className)}>
      {/* Key Catalyst */}
      <article
        className={cn(
          "relative min-w-0 overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]",
          compact ? "px-3 py-2.5" : "p-3.5",
        )}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[1.5px]"
          style={{
            backgroundColor: "var(--al-bullish)",
          }}
        />
        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-emerald-300 bg-[var(--al-surface-card)] dark:border-emerald-800"
            style={{
              color: "var(--al-green-fg)",
            }}
          >
            <TrendingUp className="size-3" aria-hidden="true" />
          </span>
          <span
            className="text-[10px] font-extrabold uppercase tracking-[0.1em]"
            style={{ color: "var(--al-green-fg)" }}
          >
            Key Catalyst
          </span>
        </div>
        <p
          className={cn(
            "mt-1.5 leading-relaxed",
            compact ? "line-clamp-2 text-xs" : "text-xs sm:text-[13px]",
            hasCatalyst
              ? "text-[var(--al-on-surface)]"
              : "italic text-[var(--al-on-surface-muted)]",
          )}
        >
          {hasCatalyst ? cleanCatalyst : catalystFallback}
        </p>
      </article>

      {/* Invalidation Risk */}
      <article
        className={cn(
          "relative min-w-0 overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]",
          compact ? "px-3 py-2.5" : "p-3.5",
        )}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[1.5px]"
          style={{
            backgroundColor: "var(--al-bearish)",
          }}
        />
        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-rose-300 bg-[var(--al-surface-card)] dark:border-rose-800"
            style={{
              color: "var(--al-red-fg)",
            }}
          >
            <ShieldAlert className="size-3" aria-hidden="true" />
          </span>
          <span
            className="text-[10px] font-extrabold uppercase tracking-[0.1em]"
            style={{ color: "var(--al-red-fg)" }}
          >
            Invalidation Risk
          </span>
        </div>
        <p
          className={cn(
            "mt-1.5 leading-relaxed",
            compact ? "line-clamp-2 text-xs" : "text-xs sm:text-[13px]",
            hasRisk
              ? "text-[var(--al-on-surface)]"
              : "italic text-[var(--al-on-surface-muted)]",
          )}
        >
          {hasRisk ? cleanRisk : riskFallback}
        </p>
      </article>
    </div>
  );
}

// ── 5. PriceLevelRuler ────────────────────────────────────────────────────────

type PriceLevelKind =
  | "invalidation"
  | "support"
  | "sma20"
  | "sma50"
  | "spot"
  | "resistance";

interface PriceLevelEntry {
  id: PriceLevelKind;
  label: string;
  value: number;
  color: string;
  pct: number;
  pctVsSpot: number;
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function clampMarkerPct(pct: number): number {
  if (!Number.isFinite(pct)) return 50;
  return Math.max(4, Math.min(96, pct));
}

function formatCurrencyPrice(value: number, prefix: string): string {
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatSignedPct(pct: number): string {
  if (!Number.isFinite(pct) || Math.abs(pct) < 0.05) return "0.0%";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

type EntryScenarioMode = "spot" | "sma20" | "sma50" | "custom";

interface EntryScenarioState {
  seed: string;
  mode: EntryScenarioMode;
  customDraft: string;
}

interface RiskRewardMetrics {
  entryPrice: number;
  stopPrice: number;
  stopLabel: string;
  resistancePrice: number;
  upsidePct: number;
  downsidePct: number;
  rrRatio: number | null;
  status: "valid" | "below_stop" | "above_resistance";
}

function computeRiskReward(
  entryPrice: number,
  stopPrice: number,
  stopLabel: string,
  resistancePrice: number,
): RiskRewardMetrics {
  const upsidePct = ((resistancePrice - entryPrice) / entryPrice) * 100;
  const downsidePct = ((entryPrice - stopPrice) / entryPrice) * 100;
  if (entryPrice <= stopPrice) {
    return {
      entryPrice,
      stopPrice,
      stopLabel,
      resistancePrice,
      upsidePct,
      downsidePct,
      rrRatio: null,
      status: "below_stop",
    };
  }
  if (entryPrice >= resistancePrice) {
    return {
      entryPrice,
      stopPrice,
      stopLabel,
      resistancePrice,
      upsidePct,
      downsidePct,
      rrRatio: null,
      status: "above_resistance",
    };
  }
  return {
    entryPrice,
    stopPrice,
    stopLabel,
    resistancePrice,
    upsidePct,
    downsidePct,
    rrRatio: downsidePct > 0 ? upsidePct / downsidePct : null,
    status: "valid",
  };
}

function rrPillStyle(rrRatio: number): React.CSSProperties {
  if (rrRatio >= 2.0) {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
    };
  }
  if (rrRatio >= 1.2) {
    return {
      backgroundColor: "var(--al-gold-container)",
      color: "var(--al-amber-fg)",
    };
  }
  return {
    backgroundColor: "var(--al-red-bg)",
    color: "var(--al-red-fg)",
  };
}

function rrPillBorderClass(rrRatio: number): string {
  if (rrRatio >= 2.0) {
    return "border-emerald-300 dark:border-emerald-800";
  }
  if (rrRatio >= 1.2) {
    return "border-[var(--al-gold)]";
  }
  return "border-rose-300 dark:border-rose-800";
}

function rrTier(rrRatio: number): "asymmetric" | "balanced" | "unfavorable" {
  if (rrRatio >= 2.0) return "asymmetric";
  if (rrRatio >= 1.2) return "balanced";
  return "unfavorable";
}

function sanitizeCustomPriceDraft(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return "";
  if (parsed < 0) return "0.01";
  return raw;
}

/**
 * PriceLevelRuler — Spatial institutional price-level geometry ruler mapping
 * Spot, 20d SMA, 50d SMA, Support, Resistance, and Invalidation/Stop along a
 * single proportional scale with risk/trend zones, live R:R asymmetry & entry
 * scenario simulation, optional 52-week range context, and a mobile-safe
 * legend strip.
 */
export function PriceLevelRuler({
  ticker,
  currency,
  spotPrice,
  sma20,
  sma50,
  invalidationPrice,
  supportPrice,
  resistancePrice,
  week52Low,
  week52High,
  signal,
  className,
}: PriceLevelRulerProps) {
  const cleanTicker = ticker.trim() || "—";
  const scenarioSeed = `${cleanTicker.toUpperCase()}:${isPositiveFinite(spotPrice) ? spotPrice : ""}`;
  const [scenarioState, setScenarioState] = React.useState<EntryScenarioState | null>(null);

  if (!isPositiveFinite(spotPrice)) return null;

  const isHkd =
    (currency ?? "").trim().toUpperCase() === "HKD" ||
    cleanTicker.toUpperCase().endsWith(".HK");
  const currencyPrefix = isHkd ? "HK$" : "$";

  const rawLevels: Array<{
    id: PriceLevelKind;
    label: string;
    value: number;
    color: string;
  }> = [];

  if (isPositiveFinite(invalidationPrice)) {
    rawLevels.push({
      id: "invalidation",
      label: "Invalidation",
      value: invalidationPrice,
      color: "var(--al-bearish)",
    });
  }
  if (isPositiveFinite(supportPrice)) {
    rawLevels.push({
      id: "support",
      label: "Support",
      value: supportPrice,
      color: "var(--al-neutral)",
    });
  }
  if (isPositiveFinite(sma20)) {
    rawLevels.push({
      id: "sma20",
      label: "20d SMA",
      value: sma20,
      color: "var(--al-on-surface-muted)",
    });
  }
  if (isPositiveFinite(sma50)) {
    rawLevels.push({
      id: "sma50",
      label: "50d SMA",
      value: sma50,
      color: "var(--al-neutral)",
    });
  }
  rawLevels.push({
    id: "spot",
    label: "Spot",
    value: spotPrice,
    color: "var(--al-gold)",
  });
  if (isPositiveFinite(resistancePrice)) {
    rawLevels.push({
      id: "resistance",
      label: "Resistance",
      value: resistancePrice,
      color: "var(--al-bullish)",
    });
  }

  const hasWeek52Range =
    isPositiveFinite(week52Low) &&
    isPositiveFinite(week52High) &&
    week52High > week52Low;

  const hasTacticalRuler = rawLevels.length >= 2;
  if (!hasTacticalRuler && !hasWeek52Range) return null;

  const values = rawLevels.map((item) => item.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal;
  const pad = Math.max(range * 0.12, spotPrice * 0.015);
  const domainMin = minVal - pad;
  const domainMax = maxVal + pad;
  const domainSpan = domainMax - domainMin;

  const toPct = (val: number) =>
    clampMarkerPct(((val - domainMin) / domainSpan) * 100);

  const levels: PriceLevelEntry[] = rawLevels
    .map((item) => ({
      ...item,
      pct: toPct(item.value),
      pctVsSpot: ((item.value - spotPrice) / spotPrice) * 100,
    }))
    .sort((a, b) => a.value - b.value);

  const spotEntry = levels.find((item) => item.id === "spot")!;
  const sma20Entry = levels.find((item) => item.id === "sma20");
  const sma50Entry = levels.find((item) => item.id === "sma50");
  const supportEntry = levels.find((item) => item.id === "support");
  const resistanceEntry = levels.find((item) => item.id === "resistance");
  const invalidationEntry = levels.find((item) => item.id === "invalidation");

  // Risk-Reward & Entry Scenario Simulator derivations
  const stopAnchor = invalidationEntry ?? supportEntry ?? null;
  const stopAnchorLabel = invalidationEntry ? "Invalidation/Stop" : "Support/Stop";
  const hasEntrySimulator =
    hasTacticalRuler &&
    resistanceEntry != null &&
    stopAnchor != null &&
    resistanceEntry.value > stopAnchor.value;

  const canSimulateSma20 =
    hasEntrySimulator &&
    sma20Entry != null &&
    sma20Entry.value < spotPrice &&
    sma20Entry.value > stopAnchor.value;

  const canSimulateSma50 =
    hasEntrySimulator &&
    sma50Entry != null &&
    sma50Entry.value < spotPrice &&
    sma50Entry.value > stopAnchor.value;

  const activeSeededState =
    scenarioState && scenarioState.seed === scenarioSeed ? scenarioState : null;
  const rawMode: EntryScenarioMode = activeSeededState?.mode ?? "spot";
  const activeScenario: EntryScenarioMode =
    !hasEntrySimulator
      ? "spot"
      : rawMode === "sma20" && !canSimulateSma20
        ? "spot"
        : rawMode === "sma50" && !canSimulateSma50
          ? "spot"
          : rawMode;

  const customDraft =
    activeSeededState?.customDraft ?? spotPrice.toFixed(2);
  const maxCustomPrice = Math.max(
    spotPrice * 100,
    (resistanceEntry?.value ?? spotPrice) * 100,
    1_000_000,
  );
  const parsedCustomValue = Number.parseFloat(customDraft);
  const customEntryPrice =
    customDraft.trim() === "" || !Number.isFinite(parsedCustomValue)
      ? null
      : parsedCustomValue <= 0
        ? 0.01
        : Math.min(parsedCustomValue, maxCustomPrice);

  const activeEntryPrice: number | null =
    activeScenario === "spot"
      ? spotPrice
      : activeScenario === "sma20"
        ? (sma20Entry?.value ?? spotPrice)
        : activeScenario === "sma50"
          ? (sma50Entry?.value ?? spotPrice)
          : customEntryPrice;

  const isSimulated = hasEntrySimulator && activeScenario !== "spot";

  const spotRR =
    hasEntrySimulator && resistanceEntry && stopAnchor
      ? computeRiskReward(
          spotPrice,
          stopAnchor.value,
          stopAnchor.label,
          resistanceEntry.value,
        )
      : null;

  const activeRR =
    hasEntrySimulator && resistanceEntry && stopAnchor && activeEntryPrice != null
      ? computeRiskReward(
          activeEntryPrice,
          stopAnchor.value,
          stopAnchor.label,
          resistanceEntry.value,
        )
      : null;

  const selectScenario = (mode: EntryScenarioMode) => {
    if (mode === "spot") {
      setScenarioState({
        seed: scenarioSeed,
        mode: "spot",
        customDraft: spotPrice.toFixed(2),
      });
      return;
    }
    if (mode === "custom") {
      setScenarioState({
        seed: scenarioSeed,
        mode: "custom",
        customDraft:
          activeSeededState?.mode === "custom"
            ? activeSeededState.customDraft
            : spotPrice.toFixed(2),
      });
      return;
    }
    setScenarioState({
      seed: scenarioSeed,
      mode,
      customDraft: activeSeededState?.customDraft ?? spotPrice.toFixed(2),
    });
  };

  const handleCustomDraftChange = (raw: string) => {
    const sanitized = sanitizeCustomPriceDraft(raw);
    setScenarioState({
      seed: scenarioSeed,
      mode: "custom",
      customDraft: sanitized,
    });
  };

  const handleCustomDraftBlur = () => {
    if (activeScenario !== "custom") return;
    if (customEntryPrice == null) {
      setScenarioState({
        seed: scenarioSeed,
        mode: "custom",
        customDraft: spotPrice.toFixed(2),
      });
      return;
    }
    setScenarioState({
      seed: scenarioSeed,
      mode: "custom",
      customDraft: customEntryPrice.toFixed(2),
    });
  };

  const simulatedEntryPct =
    isSimulated && activeEntryPrice != null ? toPct(activeEntryPrice) : null;
  const simulatedEntryColor =
    activeRR?.status === "below_stop"
      ? "var(--al-bearish)"
      : activeRR?.status === "above_resistance"
        ? "var(--al-amber-bold)"
        : activeRR?.rrRatio != null && activeRR.rrRatio >= 2.0
          ? "var(--al-bullish)"
          : "var(--al-sector-ai)";
  const simulatedEntryRingClass =
    activeRR?.status === "below_stop"
      ? "ring-2 ring-rose-300 dark:ring-rose-800"
      : activeRR?.status === "above_resistance"
        ? "ring-2 ring-amber-300 dark:ring-amber-800"
        : activeRR?.rrRatio != null && activeRR.rrRatio >= 2.0
          ? "ring-2 ring-emerald-300 dark:ring-emerald-800"
          : "ring-2 ring-[var(--al-gold)]";

  const vsSma50Pct = sma50Entry
    ? ((spotPrice - sma50Entry.value) / sma50Entry.value) * 100
    : null;
  const aboveSma50 = vsSma50Pct != null ? vsSma50Pct >= 0 : true;

  const vsSma20Pct = sma20Entry
    ? ((spotPrice - sma20Entry.value) / sma20Entry.value) * 100
    : null;

  const toInvalidationPct = invalidationEntry
    ? ((invalidationEntry.value - spotPrice) / spotPrice) * 100
    : null;
  const tightRiskCushion =
    toInvalidationPct != null && Math.abs(toInvalidationPct) <= 5;

  const toResistancePct = resistanceEntry
    ? ((resistanceEntry.value - spotPrice) / spotPrice) * 100
    : null;

  const toSupportPct = supportEntry
    ? ((supportEntry.value - spotPrice) / spotPrice) * 100
    : null;

  const topAccent =
    signal && signal.trim()
      ? signalPalette(normalizeIntuitionSignal(signal)).accent
      : "var(--al-gold)";

  const trendAnchor = sma50Entry ?? sma20Entry;
  const trendZone =
    trendAnchor != null
      ? {
          left: Math.min(trendAnchor.pct, spotEntry.pct),
          width: Math.abs(spotEntry.pct - trendAnchor.pct),
          color: "var(--al-outline)",
        }
      : null;

  const riskZone =
    invalidationEntry != null
      ? {
          left: Math.min(invalidationEntry.pct, spotEntry.pct),
          width: Math.abs(spotEntry.pct - invalidationEntry.pct),
        }
      : null;

  const week52RawPct = hasWeek52Range
    ? Math.max(0, Math.min(100, ((spotPrice - week52Low) / (week52High - week52Low)) * 100))
    : 0;
  const week52MarkerPct = clampMarkerPct(week52RawPct);
  const pctFrom52wHigh = hasWeek52Range
    ? ((spotPrice - week52High) / week52High) * 100
    : 0;

  return (
    <section
      aria-label={`${cleanTicker} price level geometry`}
      className={cn(
        "relative max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] opacity-85"
        style={{ backgroundColor: topAccent }}
      />

      {/* Header: eyebrow, ticker badge, spot price, and distance pills */}
      <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="al-eyebrow">Price-level geometry</span>
            <span className="inline-flex items-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-tight text-[var(--al-on-surface)]">
              {cleanTicker}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="tabular-nums font-mono text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
              {formatCurrencyPrice(spotPrice, currencyPrefix)}
            </span>
            <span className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
              Spot
            </span>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
          {activeRR?.rrRatio != null ? (
            <span
              data-testid="price-ruler-rr-pill"
              data-rr-tier={rrTier(activeRR.rrRatio)}
              title={`Reward-to-risk ratio: +${activeRR.upsidePct.toFixed(1)}% upside to Resistance ÷ ${activeRR.downsidePct.toFixed(1)}% downside to ${stopAnchorLabel} (${formatCurrencyPrice(activeRR.stopPrice, currencyPrefix)})`}
              className={cn(
                "inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-bold",
                rrPillBorderClass(activeRR.rrRatio),
              )}
              style={rrPillStyle(activeRR.rrRatio)}
            >
              <Scale className="size-3 shrink-0" aria-hidden="true" />
              {`${activeRR.rrRatio.toFixed(1)}:1 R:R`}
            </span>
          ) : null}

          {vsSma50Pct != null ? (
            <span
              data-testid="price-ruler-sma50-pill"
              className={cn(
                "al-ruler-neutral-pill inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-bold",
                aboveSma50
                  ? "border-emerald-300 dark:border-emerald-800"
                  : "border-rose-300 dark:border-rose-800",
              )}
              style={
                aboveSma50
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : {
                      backgroundColor: "var(--al-red-bg)",
                      color: "var(--al-red-fg)",
                    }
              }
            >
              {`${formatSignedPct(vsSma50Pct)} vs SMA50`}
            </span>
          ) : vsSma20Pct != null ? (
            <span
              data-testid="price-ruler-sma20-pill"
              className="al-ruler-neutral-pill inline-flex max-w-full items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-bold text-[var(--al-on-surface-muted)]"
            >
              {`${formatSignedPct(vsSma20Pct)} vs SMA20`}
            </span>
          ) : null}

          {toInvalidationPct != null ? (
            <span
              data-testid="price-ruler-invalidation-pill"
              className={cn(
                "inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-bold",
                tightRiskCushion
                  ? "border-rose-300 dark:border-rose-800"
                  : "border-amber-300 dark:border-amber-800",
              )}
              style={
                tightRiskCushion
                  ? {
                      backgroundColor: "var(--al-red-bg)",
                      color: "var(--al-red-fg)",
                    }
                  : {
                      backgroundColor: "var(--al-amber-bg)",
                      color: "var(--al-amber-fg)",
                    }
              }
            >
              <ShieldAlert className="size-3 shrink-0" aria-hidden="true" />
              {`${formatSignedPct(toInvalidationPct)} to Invalidation`}
            </span>
          ) : null}

          {toResistancePct != null ? (
            <span
              data-testid="price-ruler-resistance-pill"
              className="inline-flex max-w-full items-center rounded-full border border-emerald-300 px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-bold dark:border-emerald-800"
              style={{
                backgroundColor: "var(--al-green-bg)",
                color: "var(--al-green-fg)",
              }}
            >
              {`${formatSignedPct(toResistancePct)} to Resistance`}
            </span>
          ) : null}

          {toSupportPct != null ? (
            <span
              data-testid="price-ruler-support-pill"
              className="inline-flex max-w-full items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-bold text-[var(--al-on-surface-muted)]"
            >
              {`Support ${formatSignedPct(toSupportPct)}`}
            </span>
          ) : null}
        </div>
      </div>

      {/* Spatial horizontal ruler track */}
      {hasTacticalRuler ? (
        <>
          <div
            className={cn(
              "relative mt-4 mb-2 max-w-full overflow-hidden px-2 pb-6",
              isSimulated ? "pt-5" : "pt-2.5",
            )}
          >
            <div
              className="relative h-2.5 w-full rounded-full bg-[var(--al-bar-track)] ring-1 ring-inset ring-[var(--al-outline)]"
              role="presentation"
            >
              {/* Shaded zone overlays clipped neatly to rounded track */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
                {trendZone && trendZone.width > 0 ? (
                  <div
                    data-testid="price-ruler-trend-zone"
                    className="absolute inset-y-0"
                    style={{
                      left: `${trendZone.left.toFixed(2)}%`,
                      width: `${trendZone.width.toFixed(2)}%`,
                      backgroundColor: trendZone.color,
                    }}
                  />
                ) : null}

                {riskZone && riskZone.width > 0 ? (
                  <div
                    data-testid="price-ruler-risk-zone"
                    className="absolute inset-y-0 bg-rose-200 dark:bg-[#5c232d]"
                    style={{
                      left: `${riskZone.left.toFixed(2)}%`,
                      width: `${riskZone.width.toFixed(2)}%`,
                    }}
                  />
                ) : null}
              </div>

              {/* Positioned level ticks (split vertically if two levels coincide within 2% of track) */}
              {levels
                .filter((item) => item.id !== "spot")
                .map((item, _idx, nonSpot) => {
                  const clampedPct = clampMarkerPct(item.pct);
                  const stopAlignClass =
                    clampedPct <= 12
                      ? "left-0"
                      : clampedPct >= 88
                        ? "right-0"
                        : "left-1/2 -translate-x-1/2";
                  const overlapsInvalidation =
                    item.id !== "invalidation" &&
                    nonSpot.some(
                      (other) =>
                        other.id === "invalidation" &&
                        Math.abs(clampMarkerPct(other.pct) - clampedPct) < 2.2,
                    );
                  const invalidationOverlapsOther =
                    item.id === "invalidation" &&
                    nonSpot.some(
                      (other) =>
                        other.id !== "invalidation" &&
                        Math.abs(clampMarkerPct(other.pct) - clampedPct) < 2.2,
                    );
                  return (
                    <div
                      key={item.id}
                      data-level-marker={item.id}
                      title={`${item.label}: ${formatCurrencyPrice(item.value, currencyPrefix)} (${formatSignedPct(item.pctVsSpot)} vs spot)`}
                      className={cn(
                        "absolute -translate-x-1/2",
                        invalidationOverlapsOther
                          ? "bottom-1/2 z-[6]"
                          : overlapsInvalidation
                            ? "top-1/2 z-[5]"
                            : "top-1/2 -translate-y-1/2",
                        item.id === "invalidation" ? "z-[6]" : "z-[4]",
                      )}
                      style={{ left: `${clampedPct.toFixed(2)}%` }}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "block rounded-full",
                          invalidationOverlapsOther || overlapsInvalidation
                            ? "h-3 w-[3px]"
                            : item.id === "invalidation"
                              ? "h-5 w-[3px]"
                              : item.id === "sma20"
                                ? "h-3.5 w-[2px]"
                                : "h-4 w-[2.5px]",
                        )}
                        style={{ backgroundColor: item.color }}
                      />
                      {item.id === "invalidation" ? (
                        <span
                          className={cn(
                            "pointer-events-none absolute whitespace-nowrap text-[9px] font-extrabold uppercase tracking-wider",
                            invalidationOverlapsOther ? "bottom-full mb-0.5" : "top-full mt-1",
                            stopAlignClass,
                          )}
                          style={{ color: "var(--al-bearish)" }}
                        >
                          Stop
                        </span>
                      ) : null}
                    </div>
                  );
                })}

              {/* Prominent warm-gold Spot Price pin */}
              <div
                data-level-marker="spot"
                title={`Spot: ${formatCurrencyPrice(spotEntry.value, currencyPrefix)}`}
                className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${clampMarkerPct(spotEntry.pct).toFixed(2)}%` }}
              >
                <span
                  aria-hidden="true"
                  className="block size-3.5 rotate-45 rounded-[3px] border-2 border-[var(--al-surface-elevated)] ring-2 ring-[var(--al-gold)]"
                  style={{
                    backgroundColor: "var(--al-gold)",
                  }}
                />
              </div>

              {/* Distinct Simulated Entry marker pin (preserves real Spot gold diamond) */}
              {simulatedEntryPct != null && activeEntryPrice != null ? (
                <div
                  data-level-marker="simulated-entry"
                  data-testid="price-ruler-simulated-marker"
                  title={`Simulated entry: ${formatCurrencyPrice(activeEntryPrice, currencyPrefix)}`}
                  className="absolute top-1/2 z-[12] -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${simulatedEntryPct.toFixed(2)}%` }}
                >
                  <span
                    className={cn(
                      "pointer-events-none absolute bottom-full mb-1 whitespace-nowrap text-[9px] font-extrabold uppercase tracking-wider",
                      simulatedEntryPct <= 14
                        ? "left-0"
                        : simulatedEntryPct >= 86
                          ? "right-0"
                          : "left-1/2 -translate-x-1/2",
                    )}
                    style={{ color: simulatedEntryColor }}
                  >
                    Sim
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "block size-3.5 rounded-full border-2 border-[var(--al-surface-elevated)]",
                      simulatedEntryRingClass,
                    )}
                    style={{
                      backgroundColor: simulatedEntryColor,
                    }}
                  />
                </div>
              ) : null}
            </div>
          </div>

          {/* Compact mobile-safe Level Legend Strip */}
          <div className="grid max-w-full grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
            {levels.map((item) => {
              const isSpot = item.id === "spot";
              return (
                <div
                  key={item.id}
                  data-level-legend={item.id}
                  className={cn(
                    "flex min-w-0 flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 sm:flex-row sm:items-center sm:gap-2",
                    isSpot
                      ? "border-[var(--al-gold)]"
                      : "border-[var(--al-outline)]",
                    isSpot
                      ? "bg-[#fef9eb] dark:bg-[#241d0c]"
                      : "bg-[var(--al-surface-elevated)]",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "shrink-0",
                        isSpot
                          ? "size-2 rotate-45 rounded-[1.5px]"
                          : "size-2 rounded-full",
                      )}
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5 tabular-nums font-mono sm:justify-start">
                    <span className="text-[11px] font-bold text-[var(--al-on-surface)]">
                      {formatCurrencyPrice(item.value, currencyPrefix)}
                    </span>
                    <span
                      className="text-[10px] font-semibold"
                      style={{
                        color: isSpot
                          ? "var(--al-gold)"
                          : item.id === "resistance" && item.pctVsSpot > 0
                            ? "var(--al-green-fg)"
                            : item.id === "invalidation" && item.pctVsSpot < 0
                              ? "var(--al-red-fg)"
                              : "var(--al-on-surface-muted)",
                      }}
                    >
                      {isSpot ? "Current" : formatSignedPct(item.pctVsSpot)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Entry Scenario & R:R Simulator Bar */}
          {hasEntrySimulator && resistanceEntry && stopAnchor ? (
            <div
              data-testid="price-ruler-entry-simulator"
              className="al-surface-elevated mt-3 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
            >
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <span className="al-eyebrow inline-flex items-center gap-1.5">
                  <Crosshair className="size-3 shrink-0 text-[var(--al-gold)]" aria-hidden="true" />
                  Entry scenario &amp; R:R simulator
                </span>

                <div
                  role="group"
                  aria-label="Entry scenario"
                  className="flex min-w-0 flex-wrap items-center gap-1.5"
                >
                  <button
                    type="button"
                    aria-pressed={activeScenario === "spot"}
                    data-active={activeScenario === "spot"}
                    onClick={() => selectScenario("spot")}
                    title={isSimulated ? "Reset to Spot" : "Simulate entry at Spot"}
                    className={cn(
                      "al-chip-btn px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      activeScenario === "spot"
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-none dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    Spot
                  </button>
                  {canSimulateSma20 && sma20Entry ? (
                    <button
                      type="button"
                      aria-pressed={activeScenario === "sma20"}
                      data-active={activeScenario === "sma20"}
                      onClick={() => selectScenario("sma20")}
                      title={`Simulate pullback entry at 20d SMA (${formatCurrencyPrice(sma20Entry.value, currencyPrefix)})`}
                      className={cn(
                        "al-chip-btn px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        activeScenario === "sma20"
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-none dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                      )}
                    >
                      20d SMA
                    </button>
                  ) : null}
                  {canSimulateSma50 && sma50Entry ? (
                    <button
                      type="button"
                      aria-pressed={activeScenario === "sma50"}
                      data-active={activeScenario === "sma50"}
                      onClick={() => selectScenario("sma50")}
                      title={`Simulate pullback entry at 50d SMA (${formatCurrencyPrice(sma50Entry.value, currencyPrefix)})`}
                      className={cn(
                        "al-chip-btn px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        activeScenario === "sma50"
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-none dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                      )}
                    >
                      50d SMA
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-pressed={activeScenario === "custom"}
                    data-active={activeScenario === "custom"}
                    onClick={() => selectScenario("custom")}
                    title="Simulate custom entry price"
                    className={cn(
                      "al-chip-btn px-2.5 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      activeScenario === "custom"
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-none dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    Custom
                  </button>
                </div>
              </div>

              {activeScenario === "custom" ? (
                <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                    <span>Entry ({currencyPrefix})</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0.01"
                      aria-label="Custom entry price"
                      value={customDraft}
                      onChange={(event) => handleCustomDraftChange(event.target.value)}
                      onBlur={handleCustomDraftBlur}
                      className="h-8 w-28 min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface)] px-2.5 tabular-nums font-mono text-xs font-bold text-[var(--al-on-surface)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]"
                    />
                  </label>
                  <span className="text-[11px] text-[var(--al-on-surface-muted)]">
                    Stop {formatCurrencyPrice(stopAnchor.value, currencyPrefix)} · Target{" "}
                    {formatCurrencyPrice(resistanceEntry.value, currencyPrefix)}
                  </span>
                </div>
              ) : null}

              {/* Instant live R:R readout */}
              <div className="mt-2.5 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-2 text-xs">
                {isSimulated ? (
                  <>
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      {activeRR && activeRR.status === "valid" && activeRR.rrRatio != null ? (
                        <>
                          <span
                            data-testid="price-ruler-scenario-readout"
                            className="min-w-0 tabular-nums font-mono text-[11px] font-semibold text-[var(--al-on-surface)]"
                          >
                            {`Entry ${formatCurrencyPrice(activeRR.entryPrice, currencyPrefix)} · Upside +${activeRR.upsidePct.toFixed(1)}% · Risk -${activeRR.downsidePct.toFixed(1)}% · ${activeRR.rrRatio.toFixed(1)}:1 R:R`}
                          </span>
                          <span
                            data-testid="price-ruler-scenario-badge"
                            className={cn(
                              "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-bold",
                              rrPillBorderClass(activeRR.rrRatio),
                            )}
                            style={rrPillStyle(activeRR.rrRatio)}
                          >
                            {activeRR.rrRatio >= 2.0
                              ? "Asymmetric setup"
                              : activeRR.rrRatio >= 1.2
                                ? "Balanced R:R"
                                : "Tight R:R"}
                          </span>
                        </>
                      ) : activeRR && activeRR.status === "below_stop" ? (
                        <>
                          <span
                            data-testid="price-ruler-scenario-readout"
                            className="min-w-0 tabular-nums font-mono text-[11px] font-semibold text-[var(--al-on-surface)]"
                          >
                            {`Entry ${formatCurrencyPrice(activeRR.entryPrice, currencyPrefix)} is at or below ${stopAnchor.label} (${formatCurrencyPrice(stopAnchor.value, currencyPrefix)})`}
                          </span>
                          <span
                            data-testid="price-ruler-scenario-badge"
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-300 px-2 py-0.5 text-[10px] font-bold dark:border-rose-800"
                            style={{
                              backgroundColor: "var(--al-red-bg)",
                              color: "var(--al-red-fg)",
                            }}
                          >
                            <ShieldAlert className="size-3 shrink-0" aria-hidden="true" />
                            Below stop
                          </span>
                        </>
                      ) : activeRR && activeRR.status === "above_resistance" ? (
                        <>
                          <span
                            data-testid="price-ruler-scenario-readout"
                            className="min-w-0 tabular-nums font-mono text-[11px] font-semibold text-[var(--al-on-surface)]"
                          >
                            {`Entry ${formatCurrencyPrice(activeRR.entryPrice, currencyPrefix)} is at or above Resistance (${formatCurrencyPrice(resistanceEntry.value, currencyPrefix)})`}
                          </span>
                          <span
                            data-testid="price-ruler-scenario-badge"
                            className="inline-flex shrink-0 items-center rounded-full border border-amber-300 px-2 py-0.5 text-[10px] font-bold dark:border-amber-800"
                            style={{
                              backgroundColor: "var(--al-amber-bg)",
                              color: "var(--al-amber-fg)",
                            }}
                          >
                            Above target
                          </span>
                        </>
                      ) : (
                        <span
                          data-testid="price-ruler-scenario-readout"
                          className="text-[11px] text-[var(--al-on-surface-muted)]"
                        >
                          Enter a price above zero to compute R:R.
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => selectScenario("spot")}
                      title="Reset to Spot"
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                    >
                      <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
                      Reset
                    </button>
                  </>
                ) : (
                  <p
                    data-testid="price-ruler-scenario-baseline"
                    className="min-w-0 tabular-nums text-[11px] leading-5 text-[var(--al-on-surface-muted)]"
                  >
                    {spotRR?.rrRatio != null
                      ? `Spot: +${spotRR.upsidePct.toFixed(1)}% to Resistance · -${spotRR.downsidePct.toFixed(1)}% to ${stopAnchor.label}.`
                      : `Test an entry between ${stopAnchor.label} and Resistance.`}
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {/* Optional compact 52-Week Range micro-bar */}
      {hasWeek52Range ? (
        <div
          data-testid="price-ruler-52w-range"
          className={cn(
            "max-w-full overflow-hidden",
            hasTacticalRuler
              ? "mt-3 border-t border-[var(--al-outline)] pt-3"
              : "mt-4",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
            <span className="al-eyebrow">52-Week Range</span>
            <span className="tabular-nums font-mono text-[10px] font-semibold text-[var(--al-on-surface-muted)]">
              {Math.round(week52RawPct)}% of range · {formatSignedPct(pctFrom52wHigh)} vs 52W high
            </span>
          </div>
          <div className="mt-2 flex min-w-0 items-center gap-2.5">
            <span className="shrink-0 tabular-nums font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
              {formatCurrencyPrice(week52Low, currencyPrefix)}
            </span>
            <div
              className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--al-bar-track)] ring-1 ring-inset ring-[var(--al-outline)]"
              role="presentation"
            >
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[#e5cf8e] dark:bg-[#6b5317]"
                style={{
                  width: `${week52MarkerPct.toFixed(2)}%`,
                }}
              />
              <span
                aria-hidden="true"
                className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--al-surface-elevated)]"
                style={{
                  left: `${week52MarkerPct.toFixed(2)}%`,
                  backgroundColor: "var(--al-gold)",
                }}
              />
            </div>
            <span className="shrink-0 tabular-nums font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
              {formatCurrencyPrice(week52High, currencyPrefix)}
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
