import * as React from "react";
import { AlertCircle, CheckCircle2, ShieldAlert, TrendingUp } from "lucide-react";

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
  sma50?: number | null;
  invalidationPrice?: number | null;
  supportPrice?: number | null;
  resistancePrice?: number | null;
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
} {
  if (signal === "BULLISH") {
    return {
      accent: "var(--al-bullish)",
      fg: "var(--al-green-fg)",
      glowClass: "al-signal-glow-bull",
    };
  }
  if (signal === "BEARISH") {
    return {
      accent: "var(--al-bearish)",
      fg: "var(--al-red-fg)",
      glowClass: "al-signal-glow-bear",
    };
  }
  return {
    accent: "var(--al-amber-bold)",
    fg: "var(--al-amber-fg)",
    glowClass: "al-signal-glow-gold",
  };
}

function pipAccentColor(signal: IntuitionSignal | string | undefined): string {
  if (!signal || !signal.trim()) return "var(--al-gold)";
  const normalized = normalizeIntuitionSignal(signal);
  if (normalized === "BULLISH") return "var(--al-bullish)";
  if (normalized === "BEARISH") return "var(--al-bearish)";
  return "var(--al-amber-bold)";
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
        "inline-flex flex-col items-center rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] text-center",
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
          strokeOpacity={0.26}
          strokeWidth={10}
          strokeLinecap="round"
        />
        <path
          d={describeArc(-25, 25)}
          fill="none"
          stroke="var(--al-amber-bold)"
          strokeOpacity={0.26}
          strokeWidth={10}
          strokeLinecap="round"
        />
        <path
          d={describeArc(31, 86)}
          fill="none"
          stroke="var(--al-bullish)"
          strokeOpacity={0.26}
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

  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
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
              )}
              style={{
                backgroundColor: active ? fillColor : "var(--al-bar-track)",
                boxShadow: active
                  ? `0 0 0 1px color-mix(in srgb, ${fillColor} 24%, transparent)`
                  : "inset 0 0 0 1px color-mix(in srgb, var(--al-outline) 65%, transparent)",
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
    ? "var(--al-bullish)"
    : passedCount > 0
      ? "var(--al-amber-bold)"
      : "var(--al-bearish)";

  const summaryLabel = `${passedCount}/${total} readiness checks passed`;

  return (
    <div
      className={cn(
        "space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3",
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
            style={{ color: progressColor }}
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

      {/* Deterministic trust gate chips */}
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span
            key={item.id}
            title={item.detail}
            data-gate-passed={item.passed ? "true" : "false"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors",
              item.detail ? "cursor-help" : undefined,
            )}
            style={
              item.passed
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor: "color-mix(in srgb, var(--al-bullish) 28%, transparent)",
                  }
                : {
                    backgroundColor: "var(--al-amber-bg)",
                    color: "var(--al-amber-fg)",
                    borderColor: "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
                  }
            }
          >
            {item.passed ? (
              <CheckCircle2
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-bullish)" }}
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
    <div className={cn("grid grid-cols-1 gap-2.5 sm:grid-cols-2", className)}>
      {/* Key Catalyst */}
      <article
        className={cn(
          "relative overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]",
          compact ? "px-3 py-2.5" : "p-3.5",
        )}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ backgroundColor: "var(--al-bullish)" }}
        />
        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-md"
            style={{
              backgroundColor: "var(--al-green-bg)",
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
          "relative overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]",
          compact ? "px-3 py-2.5" : "p-3.5",
        )}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ backgroundColor: "var(--al-bearish)" }}
        />
        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-md"
            style={{
              backgroundColor: "var(--al-red-bg)",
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

type PriceLevelKind = "invalidation" | "support" | "sma50" | "spot" | "resistance";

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

/**
 * PriceLevelRuler — Spatial institutional price-level geometry ruler mapping
 * Spot, 50d SMA, Support, Resistance, and Invalidation/Stop along a single
 * proportional scale with risk/trend zones and a mobile-safe legend strip.
 */
export function PriceLevelRuler({
  ticker,
  currency,
  spotPrice,
  sma50,
  invalidationPrice,
  supportPrice,
  resistancePrice,
  signal,
  className,
}: PriceLevelRulerProps) {
  if (!isPositiveFinite(spotPrice)) return null;

  const cleanTicker = ticker.trim() || "—";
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
      color: "color-mix(in srgb, var(--al-bullish) 62%, var(--al-neutral))",
    });
  }
  if (isPositiveFinite(sma50)) {
    rawLevels.push({
      id: "sma50",
      label: "50d SMA",
      value: sma50,
      color: "var(--al-sector-ai)",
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

  if (rawLevels.length < 2) return null;

  const values = rawLevels.map((item) => item.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal;
  const pad = Math.max(range * 0.12, spotPrice * 0.015);
  const domainMin = minVal - pad;
  const domainMax = maxVal + pad;
  const domainSpan = domainMax - domainMin;

  const toPct = (val: number) =>
    Math.max(0, Math.min(100, ((val - domainMin) / domainSpan) * 100));

  const levels: PriceLevelEntry[] = rawLevels
    .map((item) => ({
      ...item,
      pct: toPct(item.value),
      pctVsSpot: ((item.value - spotPrice) / spotPrice) * 100,
    }))
    .sort((a, b) => a.value - b.value);

  const spotEntry = levels.find((item) => item.id === "spot")!;
  const sma50Entry = levels.find((item) => item.id === "sma50");
  const invalidationEntry = levels.find((item) => item.id === "invalidation");

  const vsSma50Pct = sma50Entry
    ? ((spotPrice - sma50Entry.value) / sma50Entry.value) * 100
    : null;
  const aboveSma50 = vsSma50Pct != null ? vsSma50Pct >= 0 : true;

  const toInvalidationPct = invalidationEntry
    ? ((invalidationEntry.value - spotPrice) / spotPrice) * 100
    : null;
  const tightRiskCushion =
    toInvalidationPct != null && Math.abs(toInvalidationPct) <= 5;

  const topAccent =
    signal && signal.trim()
      ? signalPalette(normalizeIntuitionSignal(signal)).accent
      : "var(--al-gold)";

  const trendZone =
    sma50Entry != null
      ? {
          left: Math.min(sma50Entry.pct, spotEntry.pct),
          width: Math.abs(spotEntry.pct - sma50Entry.pct),
          color: aboveSma50
            ? "color-mix(in srgb, var(--al-bullish) 22%, transparent)"
            : "color-mix(in srgb, var(--al-bearish) 18%, transparent)",
        }
      : null;

  const riskZone =
    invalidationEntry != null
      ? {
          left: Math.min(invalidationEntry.pct, spotEntry.pct),
          width: Math.abs(spotEntry.pct - invalidationEntry.pct),
        }
      : null;

  return (
    <section
      aria-label={`${cleanTicker} price level geometry`}
      className={cn(
        "al-glass relative overflow-hidden p-4 sm:p-5",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] opacity-85"
        style={{ backgroundColor: topAccent }}
      />

      {/* Header: eyebrow, ticker badge, spot price, and distance pills */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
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

        <div className="flex flex-wrap items-center gap-1.5">
          {vsSma50Pct != null ? (
            <span
              data-testid="price-ruler-sma50-pill"
              className="inline-flex items-center rounded-full border px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-bold"
              style={
                aboveSma50
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 28%, transparent)",
                    }
                  : {
                      backgroundColor: "var(--al-red-bg)",
                      color: "var(--al-red-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bearish) 28%, transparent)",
                    }
              }
            >
              {`${formatSignedPct(vsSma50Pct)} vs SMA50`}
            </span>
          ) : null}

          {toInvalidationPct != null ? (
            <span
              data-testid="price-ruler-invalidation-pill"
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-bold"
              style={
                tightRiskCushion
                  ? {
                      backgroundColor: "var(--al-red-bg)",
                      color: "var(--al-red-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bearish) 30%, transparent)",
                    }
                  : {
                      backgroundColor: "var(--al-amber-bg)",
                      color: "var(--al-amber-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
                    }
              }
            >
              <ShieldAlert className="size-3 shrink-0" aria-hidden="true" />
              {`${formatSignedPct(toInvalidationPct)} to Invalidation`}
            </span>
          ) : null}
        </div>
      </div>

      {/* Spatial horizontal ruler track */}
      <div className="relative mt-5 mb-6 px-1">
        <div
          className="relative h-2.5 w-full rounded-full bg-[var(--al-bar-track)] ring-1 ring-inset ring-[var(--al-outline)]/70"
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
                className="absolute inset-y-0"
                style={{
                  left: `${riskZone.left.toFixed(2)}%`,
                  width: `${riskZone.width.toFixed(2)}%`,
                  backgroundColor:
                    "color-mix(in srgb, var(--al-bearish) 28%, transparent)",
                }}
              />
            ) : null}
          </div>

          {/* Positioned level ticks */}
          {levels
            .filter((item) => item.id !== "spot")
            .map((item) => (
              <div
                key={item.id}
                data-level-marker={item.id}
                title={`${item.label}: ${formatCurrencyPrice(item.value, currencyPrefix)} (${formatSignedPct(item.pctVsSpot)} vs spot)`}
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${item.pct.toFixed(2)}%` }}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "block rounded-full",
                    item.id === "invalidation" ? "h-5 w-[3px]" : "h-4 w-[2.5px]",
                  )}
                  style={{ backgroundColor: item.color }}
                />
                {item.id === "invalidation" ? (
                  <span
                    className="pointer-events-none absolute top-full left-1/2 mt-1 -translate-x-1/2 whitespace-nowrap text-[9px] font-extrabold uppercase tracking-wider"
                    style={{ color: "var(--al-bearish)" }}
                  >
                    Stop
                  </span>
                ) : null}
              </div>
            ))}

          {/* Prominent warm-gold Spot Price pin */}
          <div
            data-level-marker="spot"
            title={`Spot: ${formatCurrencyPrice(spotEntry.value, currencyPrefix)}`}
            className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${spotEntry.pct.toFixed(2)}%` }}
          >
            <span
              aria-hidden="true"
              className="block size-3.5 rotate-45 rounded-[3px] border-2 border-[var(--al-surface-elevated)]"
              style={{
                backgroundColor: "var(--al-gold)",
                boxShadow:
                  "0 0 0 2px color-mix(in srgb, var(--al-gold) 34%, transparent)",
              }}
            />
          </div>
        </div>
      </div>

      {/* Compact mobile-safe Level Legend Strip */}
      <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
        {levels.map((item) => {
          const isSpot = item.id === "spot";
          return (
            <div
              key={item.id}
              data-level-legend={item.id}
              className={cn(
                "flex min-w-0 flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 sm:flex-row sm:items-center sm:gap-2",
                isSpot
                  ? "bg-[var(--al-gold-container)]/35"
                  : "bg-[var(--al-surface-elevated)]/75",
              )}
              style={{
                borderColor: isSpot
                  ? "color-mix(in srgb, var(--al-gold) 40%, var(--al-outline))"
                  : "var(--al-outline)",
              }}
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
              <div className="flex shrink-0 items-baseline justify-between gap-1.5 tabular-nums font-mono sm:justify-start">
                <span className="text-[11px] font-bold text-[var(--al-on-surface)]">
                  {formatCurrencyPrice(item.value, currencyPrefix)}
                </span>
                <span
                  className="text-[10px] font-semibold"
                  style={{
                    color: isSpot
                      ? "var(--al-gold)"
                      : item.pctVsSpot > 0
                        ? "var(--al-green-fg)"
                        : item.pctVsSpot < 0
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
    </section>
  );
}
