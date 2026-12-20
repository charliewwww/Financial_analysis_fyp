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
