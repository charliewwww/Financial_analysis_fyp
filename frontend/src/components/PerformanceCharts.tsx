"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Flame,
  Search,
  Target,
  TrendingDown,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";

import type { PerformanceCall } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

// ── Shared Formatting Helpers ────────────────────────────────────────────────

/**
 * Deterministic en-US short date formatting (never falls back to system locale).
 * Date-only ISO strings (YYYY-MM-DD) are formatted in UTC so timezone offsets
 * never shift the calendar day backward.
 */
export function formatChartDate(
  raw: string | null | undefined,
  options: { includeYear?: boolean } = {},
): string {
  const { includeYear = true } = options;
  if (!raw || !raw.trim()) return "Start";

  const trimmed = raw.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isNaN(utcDate.getTime())) {
      return utcDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        ...(includeYear ? { year: "numeric" } : {}),
        timeZone: "UTC",
      });
    }
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(includeYear ? { year: "numeric" } : {}),
  });
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function formatPct(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

function formatSignedPct(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(digits)}%`;
}

function useCopyFeedback(resetMs = 2000): {
  copied: boolean;
  copyAndConfirm: (text: string, onCopied?: () => void) => Promise<boolean>;
} {
  const [copied, setCopied] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const copyAndConfirm = React.useCallback(
    async (text: string, onCopied?: () => void): Promise<boolean> => {
      if (!text) return false;
      try {
        const ok = await copyTextToClipboard(text);
        if (!ok || !isMountedRef.current) return false;
        onCopied?.();
        setCopied(true);
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current);
        }
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          if (isMountedRef.current) {
            setCopied(false);
          }
        }, resetMs);
        return true;
      } catch {
        return false;
      }
    },
    [resetMs],
  );

  return { copied, copyAndConfirm };
}

// ── 1. EquityCurveChart ──────────────────────────────────────────────────────

export type EquityPaperMarket = "us" | "hk";

export interface EquityCurvePoint {
  date: string | null;
  equity: number;
}

export interface EquityCurveChartProps {
  points: EquityCurvePoint[];
  maxDrawdownPct?: number;
  market?: EquityPaperMarket;
  className?: string;
}

export interface FormattedPaperEquityValue {
  primary: string;
  deltaLabel: string;
}

export interface EquityCurveMarkdownOptions {
  maxDrawdownPct?: number | null;
  startingCapital?: number | null;
  market?: EquityPaperMarket;
  hideMoney?: boolean;
}

const EQUITY_MONEY_MASK = "••••";

const PAPER_CAPITAL_PRESETS: Record<
  EquityPaperMarket,
  readonly { amount: number; label: string; testId: string }[]
> = {
  us: [
    { amount: 10_000, label: "$10k", testId: "equity-capital-10000" },
    { amount: 25_000, label: "$25k", testId: "equity-capital-25000" },
  ],
  hk: [
    { amount: 100_000, label: "HK$100k", testId: "equity-capital-100000" },
    { amount: 250_000, label: "HK$250k", testId: "equity-capital-250000" },
  ],
};

/**
 * Pure helper formatting a simulated paper portfolio balance and signed P&L
 * for an equity multiplier under a selected starting capital preset, or
 * falling back to the raw `1.00×` multiplier readout when `startingCapital == null`.
 */
export function formatPaperEquityValue(
  equityMultiplier: number,
  startingCapital: number | null,
  market: EquityPaperMarket = "us",
): FormattedPaperEquityValue {
  const safeMultiplier = Number.isFinite(equityMultiplier) ? equityMultiplier : 1;
  const signedPct = formatSignedPct((safeMultiplier - 1) * 100, 1);

  if (
    startingCapital == null ||
    !Number.isFinite(startingCapital) ||
    startingCapital <= 0
  ) {
    return {
      primary: `${safeMultiplier.toFixed(2)}×`,
      deltaLabel: signedPct,
    };
  }

  const prefix = market === "hk" ? "HK$" : "$";
  const ending = Math.round(safeMultiplier * startingCapital);
  const pnl = ending - startingCapital;
  const formatWhole = (value: number) =>
    Math.abs(Math.round(value)).toLocaleString("en-US");

  const primary =
    ending < 0 ? `-${prefix}${formatWhole(ending)}` : `${prefix}${formatWhole(ending)}`;
  const pnlLabel =
    pnl > 0
      ? `+${prefix}${formatWhole(pnl)}`
      : pnl < 0
        ? `-${prefix}${formatWhole(pnl)}`
        : `${prefix}0`;

  return {
    primary,
    deltaLabel: `${pnlLabel} · ${signedPct}`,
  };
}

/**
 * Pure Markdown builder exporting the house paper equity curve for research
 * notes or desk sharing. Returns `""` when fewer than 2 valid finite points
 * exist. When `startingCapital` is provided and `hideMoney` is true, masks
 * every currency figure to `••••` while preserving multipliers (`X.XXX×`),
 * cumulative `%` returns, and `Max Drawdown` with zero `$` / `HK$` leaks.
 */
export function buildEquityCurveMarkdown(
  points: readonly EquityCurvePoint[],
  options: EquityCurveMarkdownOptions = {},
): string {
  const validPoints = points.filter(
    (p) => typeof p.equity === "number" && Number.isFinite(p.equity),
  );
  if (validPoints.length < 2) {
    return "";
  }

  const {
    maxDrawdownPct = null,
    startingCapital = null,
    market = "us",
    hideMoney = false,
  } = options;

  const activeCapital =
    startingCapital != null &&
    Number.isFinite(startingCapital) &&
    startingCapital > 0
      ? startingCapital
      : null;

  const lastPoint = validPoints[validPoints.length - 1];
  const endingMultiplierLabel = `${lastPoint.equity.toFixed(3)}×`;
  const endingReturnLabel = formatSignedPct((lastPoint.equity - 1) * 100, 1);

  const lines: string[] = [
    "# MarketPulse House Paper Equity Curve",
    "",
    `- **Ending Multiplier:** ${endingMultiplierLabel}`,
    `- **Cumulative Return:** ${endingReturnLabel}`,
  ];

  if (typeof maxDrawdownPct === "number" && Number.isFinite(maxDrawdownPct)) {
    lines.push(`- **Max Drawdown:** ${Math.abs(maxDrawdownPct).toFixed(1)}%`);
  }

  if (activeCapital != null) {
    if (hideMoney) {
      lines.push(
        `- **Paper Balance:** ${EQUITY_MONEY_MASK} (${endingReturnLabel})`,
      );
    } else {
      const endingPaper = formatPaperEquityValue(
        lastPoint.equity,
        activeCapital,
        market,
      );
      lines.push(
        `- **Paper Balance:** ${endingPaper.primary} (${endingPaper.deltaLabel})`,
      );
    }
  }

  lines.push("");

  if (activeCapital != null) {
    lines.push("| Date | Multiplier | Cum. Return | Paper Balance |");
    lines.push("| --- | --- | --- | --- |");
    for (const pt of validPoints) {
      const dateCell = formatChartDate(pt.date).replaceAll("|", "\\|");
      const multCell = `${pt.equity.toFixed(3)}×`;
      const retCell = formatSignedPct((pt.equity - 1) * 100, 1);
      const balanceCell = hideMoney
        ? EQUITY_MONEY_MASK
        : formatPaperEquityValue(pt.equity, activeCapital, market).primary;
      lines.push(`| ${dateCell} | ${multCell} | ${retCell} | ${balanceCell} |`);
    }
  } else {
    lines.push("| Date | Multiplier | Cum. Return |");
    lines.push("| --- | --- | --- |");
    for (const pt of validPoints) {
      const dateCell = formatChartDate(pt.date).replaceAll("|", "\\|");
      const multCell = `${pt.equity.toFixed(3)}×`;
      const retCell = formatSignedPct((pt.equity - 1) * 100, 1);
      lines.push(`| ${dateCell} | ${multCell} | ${retCell} |`);
    }
  }

  return lines.join("\n");
}

function formatPaperAxisTick(
  equityMultiplier: number,
  startingCapital: number,
  market: EquityPaperMarket,
): string {
  const prefix = market === "hk" ? "HK$" : "$";
  const amount = equityMultiplier * startingCapital;
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    return `${sign}${prefix}${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${prefix}${(abs / 1_000).toFixed(1)}k`;
  }
  return `${sign}${prefix}${Math.round(abs).toLocaleString("en-US")}`;
}

const EQ_VIEW_W = 640;
const EQ_VIEW_H = 180;
const EQ_PAD_LEFT = 58;
const EQ_PAD_RIGHT = 18;
const EQ_PAD_TOP = 18;
const EQ_PAD_BOTTOM = 28;
const EQ_PLOT_W = EQ_VIEW_W - EQ_PAD_LEFT - EQ_PAD_RIGHT;
const EQ_PLOT_H = EQ_VIEW_H - EQ_PAD_TOP - EQ_PAD_BOTTOM;

/**
 * EquityCurveChart — Responsive SVG line + gradient area curve for the house
 * paper portfolio, anchored on a dashed 1.00× breakeven line with interactive
 * point hover inspection and an optional simulated paper capital lens.
 */
export function EquityCurveChart({
  points,
  maxDrawdownPct,
  market = "us",
  className,
}: EquityCurveChartProps) {
  const gradientId = React.useId().replace(/:/g, "");
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);
  const [capitalSelection, setCapitalSelection] = React.useState<{
    market: EquityPaperMarket;
    amount: number;
  } | null>(null);
  const [hideMoney, setHideMoney] = React.useState(false);
  const [copiedCurve, setCopiedCurve] = React.useState(false);
  const copyResetTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
    };
  }, []);

  const presets = PAPER_CAPITAL_PRESETS[market];
  const startingCapital =
    capitalSelection &&
    capitalSelection.market === market &&
    presets.some((preset) => preset.amount === capitalSelection.amount)
      ? capitalSelection.amount
      : null;

  const isPaperMasked = startingCapital != null && hideMoney;

  const validPoints = React.useMemo(
    () => points.filter((p) => typeof p.equity === "number" && Number.isFinite(p.equity)),
    [points],
  );

  if (validPoints.length < 2) {
    const single = validPoints[0] ?? null;
    const singleRet = single ? (single.equity - 1) * 100 : null;
    return (
      <div
        role="status"
        aria-label="House paper portfolio equity curve placeholder"
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface)]/60 px-4 py-7 text-center",
          className,
        )}
      >
        <div
          className="inline-flex size-8 items-center justify-center rounded-full"
          style={{
            backgroundColor: "var(--al-gold-container)",
            color: "var(--al-gold)",
          }}
        >
          <Activity className="size-4" aria-hidden="true" />
        </div>
        {single ? (
          <>
            <div className="tabular-nums font-mono text-xs font-semibold text-[var(--al-on-surface)]">
              {formatChartDate(single.date)} · {formatSignedPct(singleRet ?? 0, 1)} ·{" "}
              {single.equity.toFixed(3)}×
            </div>
            <p className="max-w-sm text-xs text-[var(--al-on-surface-muted)]">
              Awaiting additional scored house calls to plot the equity trajectory.
            </p>
          </>
        ) : (
          <p className="max-w-sm text-xs text-[var(--al-on-surface-muted)]">
            Awaiting scored house calls to plot the paper portfolio equity curve.
          </p>
        )}
      </div>
    );
  }

  const lastIndex = validPoints.length - 1;
  const lastPoint = validPoints[lastIndex];
  const isPositive = lastPoint.equity >= 1;
  const strokeColor = isPositive ? "var(--al-bullish)" : "var(--al-bearish)";

  const rawMin = Math.min(1, ...validPoints.map((p) => p.equity));
  const rawMax = Math.max(1, ...validPoints.map((p) => p.equity));
  const span = Math.max(rawMax - rawMin, 0.04);
  const pad = span * 0.18;
  const yMin = rawMin - pad;
  const yMax = rawMax + pad;

  const toX = (index: number): number =>
    Number((EQ_PAD_LEFT + (index / lastIndex) * EQ_PLOT_W).toFixed(2));
  const toY = (equity: number): number =>
    Number((EQ_PAD_TOP + ((yMax - equity) / (yMax - yMin)) * EQ_PLOT_H).toFixed(2));

  const coords = validPoints.map((point, index) => ({
    point,
    index,
    x: toX(index),
    y: toY(point.equity),
  }));

  const breakevenY = toY(1);
  const plotBottomY = EQ_PAD_TOP + EQ_PLOT_H;

  const linePath = coords
    .map((coord, idx) => `${idx === 0 ? "M" : "L"} ${coord.x} ${coord.y}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[lastIndex].x} ${plotBottomY} L ${coords[0].x} ${plotBottomY} Z`;

  const activeIdx =
    hoveredIndex != null && hoveredIndex >= 0 && hoveredIndex <= lastIndex
      ? hoveredIndex
      : lastIndex;
  const activeCoord = coords[activeIdx];
  const activeDateLabel = formatChartDate(activeCoord.point.date);
  const activeCumRet = (activeCoord.point.equity - 1) * 100;
  const activeCumRetLabel = formatSignedPct(activeCumRet, 1);
  const activeReadout = `${activeDateLabel} · ${activeCumRetLabel} · ${activeCoord.point.equity.toFixed(3)}×`;
  const activePaper =
    startingCapital != null
      ? formatPaperEquityValue(activeCoord.point.equity, startingCapital, market)
      : null;
  const endingPaper =
    startingCapital != null
      ? formatPaperEquityValue(lastPoint.equity, startingCapital, market)
      : null;
  const activeDeltaColor =
    activeCoord.point.equity > 1
      ? "var(--al-green-fg)"
      : activeCoord.point.equity < 1
        ? "var(--al-red-fg)"
        : "var(--al-on-surface-muted)";

  const showTopLabel = Math.abs(EQ_PAD_TOP - breakevenY) >= 16;
  const showBottomLabel = Math.abs(plotBottomY - breakevenY) >= 16;
  const yAxisFontSize =
    startingCapital != null && !isPaperMasked && market === "hk" ? "9" : "10";

  const midIndex = validPoints.length >= 5 ? Math.floor(lastIndex / 2) : null;
  const xTickIndices =
    midIndex != null ? [0, midIndex, lastIndex] : [0, lastIndex];

  const handleSvgPointerMove = (
    event: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>,
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * EQ_VIEW_W;
    const ratio = (svgX - EQ_PAD_LEFT) / EQ_PLOT_W;
    const clamped = Math.max(0, Math.min(1, ratio));
    setHoveredIndex(Math.round(clamped * lastIndex));
  };

  const handleSelectMultiplier = () => {
    if (startingCapital === null) return;
    playDeskSound("tick");
    setCapitalSelection(null);
  };

  const handleSelectCapitalPreset = (amount: number) => {
    if (startingCapital === amount) return;
    playDeskSound("tick");
    setCapitalSelection({ market, amount });
  };

  const handleTogglePrivacyMask = () => {
    playDeskSound("tick");
    setHideMoney((prev) => !prev);
  };

  const handleCopyCurve = async () => {
    const markdown = buildEquityCurveMarkdown(validPoints, {
      maxDrawdownPct,
      startingCapital,
      market,
      hideMoney,
    });
    if (!markdown) return;
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedCurve(true);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = setTimeout(() => {
      copyResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedCurve(false);
      }
    }, 2000);
  };

  const floatingEdgePad = startingCapital != null && !isPaperMasked ? 24 : 18;
  const floatingLeftPct = Math.max(
    floatingEdgePad,
    Math.min(100 - floatingEdgePad, (activeCoord.x / EQ_VIEW_W) * 100),
  );

  const endingReturnLabel = formatSignedPct((lastPoint.equity - 1) * 100, 1);

  return (
    <div
      className={cn("min-w-0 max-w-full space-y-2.5", className)}
      data-testid="equity-curve-chart"
      data-polarity={isPositive ? "positive" : "negative"}
    >
      {/* Compact segmented Paper Capital Lens selector + Privacy Mask + Copy Curve */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span
          className="text-[10px] font-bold uppercase tracking-[0.08em]"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          Paper capital lens
        </span>
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
          <div
            role="group"
            aria-label="Simulated paper capital lens"
            data-testid="equity-capital-toggle"
            className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-full border p-0.5"
            style={{
              borderColor: "var(--al-outline)",
              backgroundColor: "var(--al-surface)",
            }}
          >
            <button
              type="button"
              data-testid="equity-capital-multiplier"
              aria-pressed={startingCapital === null}
              data-active={startingCapital === null}
              onClick={handleSelectMultiplier}
              className={cn(
                "cursor-pointer rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                startingCapital === null
                  ? "text-[var(--al-on-surface)]"
                  : "text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
              )}
              style={
                startingCapital === null
                  ? {
                      backgroundColor:
                        "color-mix(in srgb, var(--al-gold) 18%, var(--al-surface-elevated))",
                      boxShadow:
                        "inset 0 0 0 1px color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                    }
                  : undefined
              }
            >
              <span>1.00</span>
              <span>×</span>
            </button>
            {presets.map((preset) => {
              const isActive = startingCapital === preset.amount;
              return (
                <button
                  key={preset.amount}
                  type="button"
                  data-testid={preset.testId}
                  aria-pressed={isActive}
                  data-active={isActive}
                  onClick={() => handleSelectCapitalPreset(preset.amount)}
                  className={cn(
                    "cursor-pointer rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    isActive
                      ? "text-[var(--al-on-surface)]"
                      : "text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
                  )}
                  style={
                    isActive
                      ? {
                          backgroundColor:
                            "color-mix(in srgb, var(--al-gold) 18%, var(--al-surface-elevated))",
                          boxShadow:
                            "inset 0 0 0 1px color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                        }
                      : undefined
                  }
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {startingCapital != null ? (
            <button
              type="button"
              data-testid="equity-privacy-toggle-btn"
              aria-pressed={hideMoney}
              data-hidden={hideMoney ? "true" : "false"}
              onClick={handleTogglePrivacyMask}
              title={
                hideMoney
                  ? "Show simulated paper currency balances on screen and in copied Markdown"
                  : "Mask simulated paper currency balances with •••• on screen and in copied Markdown"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                hideMoney
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
              )}
            >
              {hideMoney ? (
                <>
                  <Eye className="size-3 shrink-0" aria-hidden="true" />
                  <span>Show $</span>
                </>
              ) : (
                <>
                  <EyeOff className="size-3 shrink-0" aria-hidden="true" />
                  <span>Hide $</span>
                </>
              )}
            </button>
          ) : null}

          <button
            type="button"
            data-testid="equity-copy-curve-btn"
            data-copied={copiedCurve ? "true" : "false"}
            onClick={() => void handleCopyCurve()}
            aria-label={
              copiedCurve
                ? "Copied equity curve Markdown"
                : "Copy equity curve as Markdown"
            }
            title="Copy Curve (.md)"
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              copiedCurve
                ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                : "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
            )}
          >
            {copiedCurve ? (
              <>
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3 shrink-0" aria-hidden="true" />
                <span>Copy Curve</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live status bar: ending return or hovered inspection readout + max drawdown */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block size-2 shrink-0 rounded-full"
            style={{
              backgroundColor:
                hoveredIndex != null ? "var(--al-gold)" : strokeColor,
            }}
          />
          <span
            data-testid="equity-curve-readout"
            aria-live="polite"
            className={cn(
              "min-w-0 tabular-nums font-mono font-semibold text-[var(--al-on-surface)]",
              activePaper == null ? "truncate" : "break-words",
            )}
          >
            {activePaper != null ? (
              <>
                <span>{activeDateLabel} · </span>
                <span data-testid="equity-paper-balance">
                  {isPaperMasked ? EQUITY_MONEY_MASK : activePaper.primary}{" "}
                  <span style={{ color: activeDeltaColor }}>
                    ({isPaperMasked ? activeCumRetLabel : activePaper.deltaLabel})
                  </span>
                </span>
              </>
            ) : (
              activeReadout
            )}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {typeof maxDrawdownPct === "number" && Number.isFinite(maxDrawdownPct) ? (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 tabular-nums font-mono text-[11px] font-semibold"
              style={{
                borderColor: "var(--al-outline)",
                backgroundColor: "var(--al-surface)",
                color:
                  Math.abs(maxDrawdownPct) > 0
                    ? "var(--al-red-fg)"
                    : "var(--al-on-surface-muted)",
              }}
            >
              Max DD {Math.abs(maxDrawdownPct).toFixed(1)}%
            </span>
          ) : null}
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 tabular-nums font-mono text-[11px] font-bold"
            style={{
              backgroundColor: isPositive
                ? "var(--al-green-bg)"
                : "var(--al-red-bg)",
              color: isPositive ? "var(--al-green-fg)" : "var(--al-red-fg)",
            }}
          >
            {isPositive ? (
              <TrendingUp className="size-3" aria-hidden="true" />
            ) : (
              <TrendingDown className="size-3" aria-hidden="true" />
            )}
            {endingReturnLabel}
          </span>
        </div>
      </div>

      {/* Responsive SVG canvas with floating hover readout */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)]/55 px-2 py-2">
        {hoveredIndex != null ? (
          <div
            data-testid="equity-floating-readout"
            aria-hidden="true"
            className="pointer-events-none absolute top-2 z-10 max-w-[calc(100%-1rem)] -translate-x-1/2 truncate whitespace-nowrap rounded-lg border px-2.5 py-1 tabular-nums font-mono text-[11px] font-semibold shadow-sm"
            style={{
              left: `${floatingLeftPct}%`,
              backgroundColor: "var(--al-surface-elevated)",
              borderColor: "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
              color: "var(--al-on-surface)",
            }}
          >
            {activePaper != null ? (
              <>
                <span>{activeDateLabel} · </span>
                <span>
                  {isPaperMasked ? EQUITY_MONEY_MASK : activePaper.primary}{" "}
                </span>
                <span style={{ color: activeDeltaColor }}>
                  ({isPaperMasked ? activeCumRetLabel : activePaper.deltaLabel})
                </span>
              </>
            ) : (
              activeReadout
            )}
          </div>
        ) : null}

        <svg
          viewBox={`0 0 ${EQ_VIEW_W} ${EQ_VIEW_H}`}
          role="img"
          aria-label={
            endingPaper != null
              ? isPaperMasked
                ? `House paper equity curve across ${validPoints.length} points, simulated paper balance hidden (${endingReturnLabel})`
                : `House paper equity curve across ${validPoints.length} points, simulated paper balance ${endingPaper.primary} (${endingPaper.deltaLabel})`
              : `House paper equity curve across ${validPoints.length} points, ending at ${lastPoint.equity.toFixed(3)}x (${endingReturnLabel})`
          }
          className="h-44 w-full select-none overflow-visible"
          onPointerMove={handleSvgPointerMove}
          onMouseMove={handleSvgPointerMove}
          onPointerLeave={() => setHoveredIndex(null)}
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.28} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0.01} />
            </linearGradient>
          </defs>

          {/* Subtle top & bottom plot bounds */}
          <line
            x1={EQ_PAD_LEFT}
            y1={EQ_PAD_TOP}
            x2={EQ_VIEW_W - EQ_PAD_RIGHT}
            y2={EQ_PAD_TOP}
            stroke="var(--al-outline)"
            strokeOpacity={0.55}
            strokeWidth={1}
          />
          <line
            x1={EQ_PAD_LEFT}
            y1={plotBottomY}
            x2={EQ_VIEW_W - EQ_PAD_RIGHT}
            y2={plotBottomY}
            stroke="var(--al-outline)"
            strokeOpacity={0.75}
            strokeWidth={1}
          />

          {/* Horizontal dashed 1.00× breakeven reference line */}
          <line
            data-testid="equity-breakeven-line"
            x1={EQ_PAD_LEFT}
            y1={breakevenY}
            x2={EQ_VIEW_W - EQ_PAD_RIGHT}
            y2={breakevenY}
            stroke="var(--al-gold)"
            strokeOpacity={0.75}
            strokeDasharray="4 4"
            strokeWidth={1.25}
          />

          {/* Y-axis scale labels */}
          {showTopLabel ? (
            <text
              data-testid="equity-y-tick-top"
              x={EQ_PAD_LEFT - 7}
              y={EQ_PAD_TOP + 3.5}
              textAnchor="end"
              fontSize={yAxisFontSize}
              fontFamily="var(--font-mono)"
              fill="var(--al-on-surface-muted)"
            >
              {startingCapital != null && !isPaperMasked
                ? formatPaperAxisTick(yMax, startingCapital, market)
                : `${yMax.toFixed(2)}×`}
            </text>
          ) : null}
          <text
            data-testid="equity-y-tick-breakeven"
            x={EQ_PAD_LEFT - 7}
            y={breakevenY + 3.5}
            textAnchor="end"
            fontSize={yAxisFontSize}
            fontWeight={700}
            fontFamily="var(--font-mono)"
            fill="var(--al-gold)"
          >
            {startingCapital != null && !isPaperMasked
              ? formatPaperAxisTick(1, startingCapital, market)
              : "1.00×"}
          </text>
          {showBottomLabel ? (
            <text
              data-testid="equity-y-tick-bottom"
              x={EQ_PAD_LEFT - 7}
              y={plotBottomY + 3.5}
              textAnchor="end"
              fontSize={yAxisFontSize}
              fontFamily="var(--font-mono)"
              fill="var(--al-on-surface-muted)"
            >
              {startingCapital != null && !isPaperMasked
                ? formatPaperAxisTick(yMin, startingCapital, market)
                : `${yMin.toFixed(2)}×`}
            </text>
          ) : null}

          {/* Gradient area fill */}
          <path d={areaPath} fill={`url(#${gradientId})`} />

          {/* Main equity stroke */}
          <path
            data-testid="equity-curve-path"
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Start & end markers */}
          <circle
            data-testid="equity-start-marker"
            cx={coords[0].x}
            cy={coords[0].y}
            r={3.5}
            fill="var(--al-surface-elevated)"
            stroke={strokeColor}
            strokeWidth={1.8}
          />
          <circle
            cx={coords[lastIndex].x}
            cy={coords[lastIndex].y}
            r={8}
            fill={strokeColor}
            fillOpacity={0.16}
          />
          <circle
            data-testid="equity-end-marker"
            cx={coords[lastIndex].x}
            cy={coords[lastIndex].y}
            r={4}
            fill={strokeColor}
            stroke="var(--al-surface-elevated)"
            strokeWidth={1.6}
          />

          {/* Active hover crosshair and highlighted marker */}
          {hoveredIndex != null ? (
            <g aria-hidden="true">
              <line
                x1={activeCoord.x}
                y1={EQ_PAD_TOP}
                x2={activeCoord.x}
                y2={plotBottomY}
                stroke="var(--al-gold)"
                strokeDasharray="3 3"
                strokeOpacity={0.8}
                strokeWidth={1.2}
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r={9}
                fill="var(--al-gold)"
                fillOpacity={0.2}
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r={4.5}
                fill="var(--al-surface-elevated)"
                stroke={strokeColor}
                strokeWidth={2.4}
              />
            </g>
          ) : null}

          {/* X-axis en-US date ticks */}
          {xTickIndices.map((idx) => {
            const coord = coords[idx];
            const anchor =
              idx === 0 ? "start" : idx === lastIndex ? "end" : "middle";
            return (
              <text
                key={`x-tick-${idx}`}
                x={coord.x}
                y={EQ_VIEW_H - 7}
                textAnchor={anchor}
                fontSize="10"
                fontFamily="var(--font-mono)"
                fill="var(--al-on-surface-muted)"
              >
                {formatChartDate(coord.point.date, { includeYear: false })}
              </text>
            );
          })}

          {/* Interactive point hit columns for pointer, mouse, and keyboard focus */}
          {coords.map((coord) => {
            const sliceW = EQ_PLOT_W / validPoints.length;
            const rectX = Math.max(EQ_PAD_LEFT, coord.x - sliceW / 2);
            const rectW = Math.min(
              EQ_VIEW_W - EQ_PAD_RIGHT - rectX,
              Math.max(12, sliceW),
            );
            const ptRet = (coord.point.equity - 1) * 100;
            const ptPaper =
              startingCapital != null
                ? formatPaperEquityValue(coord.point.equity, startingCapital, market)
                : null;
            const ptLabel =
              ptPaper != null
                ? isPaperMasked
                  ? `${formatChartDate(coord.point.date)}: ${EQUITY_MONEY_MASK} (${formatSignedPct(ptRet, 1)})`
                  : `${formatChartDate(coord.point.date)}: ${ptPaper.primary} (${ptPaper.deltaLabel})`
                : `${formatChartDate(coord.point.date)}: ${formatSignedPct(ptRet, 1)} (${coord.point.equity.toFixed(3)}x)`;
            return (
              <rect
                key={`hit-${coord.index}`}
                data-testid={`equity-point-${coord.index}`}
                x={rectX}
                y={EQ_PAD_TOP}
                width={rectW}
                height={EQ_PLOT_H}
                fill="transparent"
                tabIndex={0}
                aria-label={ptLabel}
                className="cursor-crosshair outline-none"
                onPointerEnter={() => setHoveredIndex(coord.index)}
                onMouseEnter={() => setHoveredIndex(coord.index)}
                onFocus={() => setHoveredIndex(coord.index)}
                onBlur={() => setHoveredIndex(null)}
              />
            );
          })}
        </svg>
      </div>

      {startingCapital != null ? (
        <p
          data-testid="equity-paper-disclaimer"
          className="text-[11px] leading-4 text-[var(--al-on-surface-muted)]"
        >
          Hypothetical equal-weight paper simulation on resolved calls · excludes commissions &amp; slippage · not financial advice.
        </p>
      ) : null}
    </div>
  );
}

// ── 2. BaselineComparisonChart ───────────────────────────────────────────────

export interface BaselineComparisonChartProps {
  activeHitRate: number | null;
  overallHitRate: number | null;
  wilsonLow?: number | null;
  wilsonHigh?: number | null;
  baselines: {
    coin_flip: number;
    always_up: number | null;
    momentum: number | null;
  };
  significant?: boolean;
  meaningful?: boolean;
  className?: string;
}

interface ComparisonRow {
  id: string;
  label: string;
  value: number | null;
  isPrimary?: boolean;
  barBackground: string;
  sublabel?: string;
}

/**
 * BaselineComparisonChart — Horizontal bullet comparison contrasting MarketPulse
 * active directional hit rate (+ Wilson 95% CI horizontal whisker overlay)
 * directly against Coin Flip (50%), Always-Bullish, and Prior-1W Momentum.
 */
export function BaselineComparisonChart({
  activeHitRate,
  overallHitRate,
  wilsonLow,
  wilsonHigh,
  baselines,
  significant = false,
  meaningful = false,
  className,
}: BaselineComparisonChartProps) {
  const coinFlip = Number.isFinite(baselines.coin_flip)
    ? clamp01(baselines.coin_flip)
    : 0.5;
  const coinFlipPct = Number((coinFlip * 100).toFixed(2));

  const primaryRate = activeHitRate ?? overallHitRate;
  const deltaPp =
    primaryRate != null && Number.isFinite(primaryRate)
      ? (primaryRate - coinFlip) * 100
      : null;

  const hasWilson =
    typeof wilsonLow === "number" &&
    typeof wilsonHigh === "number" &&
    Number.isFinite(wilsonLow) &&
    Number.isFinite(wilsonHigh);

  const wilsonLowPct = hasWilson
    ? Number((clamp01(Math.min(wilsonLow, wilsonHigh)) * 100).toFixed(2))
    : 0;
  const wilsonHighPct = hasWilson
    ? Number((clamp01(Math.max(wilsonLow, wilsonHigh)) * 100).toFixed(2))
    : 0;
  const wilsonSpanPct = hasWilson
    ? Number(Math.max(1.5, wilsonHighPct - wilsonLowPct).toFixed(2))
    : 0;

  const beatsCoin = primaryRate != null && primaryRate >= coinFlip;

  const rows: ComparisonRow[] = [
    {
      id: "marketpulse-active",
      label: "MarketPulse Active Dir. Hit",
      value: primaryRate,
      isPrimary: true,
      barBackground:
        primaryRate == null
          ? "var(--al-on-surface-muted)"
          : beatsCoin
            ? "linear-gradient(90deg, var(--al-gold) 0%, var(--al-bullish) 100%)"
            : "linear-gradient(90deg, var(--al-gold) 0%, var(--al-bearish) 100%)",
      sublabel: hasWilson
        ? `95% CI ${Math.round(wilsonLowPct)}–${Math.round(wilsonHighPct)}%`
        : undefined,
    },
    ...(activeHitRate != null &&
    overallHitRate != null &&
    Math.abs(activeHitRate - overallHitRate) >= 0.0005
      ? [
          {
            id: "marketpulse-overall",
            label: "Overall Hit (incl. hold)",
            value: overallHitRate,
            barBackground:
              "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
          },
        ]
      : []),
    {
      id: "coin-flip",
      label: `Coin Flip (${Math.round(coinFlipPct)}%)`,
      value: coinFlip,
      barBackground: "color-mix(in srgb, var(--al-on-surface-muted) 52%, transparent)",
    },
    {
      id: "always-bullish",
      label: "Always-Bullish",
      value: baselines.always_up,
      barBackground: "color-mix(in srgb, var(--al-amber-bold) 68%, transparent)",
    },
    {
      id: "momentum",
      label: "Prior-1W Momentum",
      value: baselines.momentum,
      barBackground: "color-mix(in srgb, var(--al-sector-ai) 72%, transparent)",
    },
  ];

  const statusPill = significant
    ? {
        label: "Statistically significant",
        bg: "var(--al-green-bg)",
        fg: "var(--al-green-fg)",
        dot: "var(--al-bullish)",
      }
    : meaningful
      ? {
          label: "Not yet significant",
          bg: "var(--al-amber-bg)",
          fg: "var(--al-amber-fg)",
          dot: "var(--al-amber-bold)",
        }
      : {
          label: "Building sample",
          bg: "var(--al-gold-container)",
          fg: "var(--al-gold)",
          dot: "var(--al-gold)",
        };

  return (
    <div
      className={cn("space-y-4", className)}
      data-testid="baseline-comparison-chart"
    >
      {/* Executive delta badge + honest statistical status pill */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {deltaPp != null ? (
            <span
              data-testid="baseline-delta-badge"
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 tabular-nums font-mono text-xs font-bold"
              style={{
                backgroundColor:
                  deltaPp > 0
                    ? "var(--al-green-bg)"
                    : deltaPp < 0
                      ? "var(--al-red-bg)"
                      : "var(--al-gray-bg)",
                color:
                  deltaPp > 0
                    ? "var(--al-green-fg)"
                    : deltaPp < 0
                      ? "var(--al-red-fg)"
                      : "var(--al-gray-fg)",
              }}
            >
              {deltaPp >= 0 ? "+" : ""}
              {deltaPp.toFixed(1)} pp vs Coin Flip
            </span>
          ) : (
            <span
              data-testid="baseline-delta-badge"
              className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor: "var(--al-gray-bg)",
                color: "var(--al-gray-fg)",
              }}
            >
              Awaiting scored calls
            </span>
          )}
        </div>

        <span
          data-testid="baseline-significance-pill"
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
          style={{
            backgroundColor: statusPill.bg,
            color: statusPill.fg,
          }}
        >
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full"
            style={{ backgroundColor: statusPill.dot }}
          />
          {statusPill.label}
        </span>
      </div>

      {/* Horizontal comparison bars with aligned 50% coin-flip guide */}
      <div
        role="group"
        aria-label="Hit rate comparison against baselines"
        className="space-y-3"
      >
        {rows.map((row) => {
          const pctVal =
            row.value != null && Number.isFinite(row.value)
              ? Number((clamp01(row.value) * 100).toFixed(2))
              : null;

          return (
            <div key={row.id} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <span
                    className={cn(
                      "truncate",
                      row.isPrimary
                        ? "font-bold text-[var(--al-on-surface)]"
                        : "font-medium text-[var(--al-on-surface-muted)]",
                    )}
                  >
                    {row.label}
                  </span>
                  {row.sublabel ? (
                    <span className="tabular-nums font-mono text-[10px] text-[var(--al-on-surface-muted)]">
                      {row.sublabel}
                    </span>
                  ) : null}
                </div>
                <span
                  className={cn(
                    "shrink-0 tabular-nums font-mono",
                    row.isPrimary
                      ? "text-sm font-extrabold text-[var(--al-on-surface)]"
                      : "text-xs font-semibold text-[var(--al-on-surface-muted)]",
                  )}
                >
                  {formatPct(row.value)}
                </span>
              </div>

              {/* Bullet track with dashed 50% guide line + optional Wilson 95% CI whisker */}
              <div
                role="meter"
                aria-label={row.label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pctVal != null ? Math.round(pctVal) : 0}
                aria-valuetext={formatPct(row.value)}
                className={cn(
                  "relative w-full rounded-full bg-[var(--al-bar-track)]",
                  row.isPrimary ? "h-4" : "h-2.5",
                )}
              >
                {/* Filled value bar */}
                {pctVal != null ? (
                  <div
                    className="al-bar-fill-smooth h-full rounded-full"
                    style={{
                      width: `${pctVal}%`,
                      background: row.barBackground,
                    }}
                  />
                ) : null}

                {/* Subtle vertical 50% coin-flip benchmark guide line */}
                <span
                  data-testid={
                    row.isPrimary ? "coin-flip-guide" : undefined
                  }
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1 -bottom-1 border-l border-dashed"
                  style={{
                    left: `${coinFlipPct}%`,
                    borderColor:
                      "color-mix(in srgb, var(--al-on-surface) 42%, transparent)",
                  }}
                />

                {/* Wilson 95% CI horizontal whisker overlay on MarketPulse Active bar */}
                {row.isPrimary && hasWilson ? (
                  <div
                    data-testid="wilson-ci-whisker"
                    role="img"
                    aria-label={`Wilson 95% confidence interval ${wilsonLowPct.toFixed(1)}% to ${wilsonHighPct.toFixed(1)}%`}
                    title={`Wilson 95% CI: ${wilsonLowPct.toFixed(1)}%–${wilsonHighPct.toFixed(1)}%`}
                    className="pointer-events-auto absolute top-1/2 flex h-3.5 -translate-y-1/2 items-center"
                    style={{
                      left: `${wilsonLowPct}%`,
                      width: `${wilsonSpanPct}%`,
                    }}
                  >
                    {/* Left whisker cap */}
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-[2px] shrink-0 rounded-full"
                      style={{
                        backgroundColor: "var(--al-on-surface)",
                        boxShadow: "0 0 0 1px var(--al-surface-elevated)",
                      }}
                    />
                    {/* Horizontal span line */}
                    <span
                      aria-hidden="true"
                      className="h-[2.5px] flex-1"
                      style={{
                        backgroundColor: "var(--al-on-surface)",
                        boxShadow: "0 0 0 1px var(--al-surface-elevated)",
                      }}
                    />
                    {/* Right whisker cap */}
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-[2px] shrink-0 rounded-full"
                      style={{
                        backgroundColor: "var(--al-on-surface)",
                        boxShadow: "0 0 0 1px var(--al-surface-elevated)",
                      }}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}

        {/* Bottom scale ruler aligned 0% → 100% */}
        <div
          aria-hidden="true"
          className="relative flex justify-between pt-1 tabular-nums font-mono text-[10px] text-[var(--al-on-surface-muted)]"
        >
          <span>0%</span>
          <span>25%</span>
          <span className="font-bold" style={{ color: "var(--al-gold)" }}>
            {Math.round(coinFlipPct)}% Coin flip
          </span>
          <span>75%</span>
          <span>100%</span>
        </div>
      </div>
    </div>
  );
}

// ── 3. CalibrationPlot ───────────────────────────────────────────────────────

export interface CalibrationBucket {
  bucket: string;
  n: number;
  avg_predicted: number;
  actual_up_rate: number;
}

export interface CalibrationPlotProps {
  buckets: CalibrationBucket[];
  brierScore?: number | null;
  className?: string;
}

const CAL_VIEW_W = 320;
const CAL_VIEW_H = 256;
const CAL_PAD_LEFT = 46;
const CAL_PAD_RIGHT = 20;
const CAL_PAD_TOP = 18;
const CAL_PAD_BOTTOM = 40;
const CAL_PLOT_W = CAL_VIEW_W - CAL_PAD_LEFT - CAL_PAD_RIGHT;
const CAL_PLOT_H = CAL_VIEW_H - CAL_PAD_TOP - CAL_PAD_BOTTOM;
const CAL_TICKS = [0, 0.25, 0.5, 0.75, 1] as const;

/**
 * CalibrationPlot — Reliability scatter/line diagram contrasting predicted up
 * probabilities against realized up rates, anchored to the y = x perfect
 * calibration diagonal with sample-sized nodes and interactive hover inspection.
 */
export function CalibrationPlot({
  buckets,
  brierScore,
  className,
}: CalibrationPlotProps) {
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);

  const sortedBuckets = React.useMemo(
    () =>
      [...buckets]
        .filter(
          (b) =>
            Number.isFinite(b.avg_predicted) &&
            Number.isFinite(b.actual_up_rate) &&
            b.n > 0,
        )
        .sort((a, b) => a.avg_predicted - b.avg_predicted),
    [buckets],
  );

  const brierBadge =
    typeof brierScore === "number" && Number.isFinite(brierScore) ? (
      <span
        data-testid="calibration-brier-badge"
        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-semibold"
        style={{
          borderColor: "var(--al-outline)",
          backgroundColor:
            brierScore <= 0.2
              ? "var(--al-green-bg)"
              : brierScore <= 0.25
                ? "var(--al-gold-container)"
                : "var(--al-red-bg)",
          color:
            brierScore <= 0.2
              ? "var(--al-green-fg)"
              : brierScore <= 0.25
                ? "var(--al-gold)"
                : "var(--al-red-fg)",
        }}
      >
        Brier {brierScore.toFixed(3)}
      </span>
    ) : null;

  if (sortedBuckets.length === 0) {
    return (
      <div
        role="status"
        aria-label="Calibration plot placeholder"
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface)]/60 px-4 py-7 text-center",
          className,
        )}
      >
        <div
          className="inline-flex size-8 items-center justify-center rounded-full"
          style={{
            backgroundColor: "var(--al-gold-container)",
            color: "var(--al-gold)",
          }}
        >
          <Target className="size-4" aria-hidden="true" />
        </div>
        {brierBadge}
        <p className="max-w-xs text-xs text-[var(--al-on-surface-muted)]">
          Calibration starts once calls include a probability forecast.
        </p>
      </div>
    );
  }

  const maxN = Math.max(1, ...sortedBuckets.map((b) => b.n));
  const toX = (prob: number): number =>
    Number((CAL_PAD_LEFT + clamp01(prob) * CAL_PLOT_W).toFixed(2));
  const toY = (rate: number): number =>
    Number((CAL_PAD_TOP + (1 - clamp01(rate)) * CAL_PLOT_H).toFixed(2));

  const nodes = sortedBuckets.map((bucket, index) => {
    const x = toX(bucket.avg_predicted);
    const y = toY(bucket.actual_up_rate);
    const radius = Number(
      (5 + (Math.sqrt(bucket.n) / Math.sqrt(maxN)) * 6).toFixed(2),
    );
    const gap = Math.abs(bucket.actual_up_rate - bucket.avg_predicted);
    const wellCalibrated = gap <= 0.12;
    return { bucket, index, x, y, radius, wellCalibrated };
  });

  const curvePath =
    nodes.length >= 2
      ? nodes
          .map((node, idx) => `${idx === 0 ? "M" : "L"} ${node.x} ${node.y}`)
          .join(" ")
      : null;

  const activeNode =
    hoveredIndex != null && hoveredIndex >= 0 && hoveredIndex < nodes.length
      ? nodes[hoveredIndex]
      : null;

  return (
    <div
      className={cn("space-y-3", className)}
      data-testid="calibration-plot"
    >
      {/* Top interactive readout + Brier score */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div
          data-testid="calibration-readout"
          aria-live="polite"
          className="min-w-0 truncate tabular-nums font-mono text-[11px] font-semibold text-[var(--al-on-surface)]"
        >
          {activeNode ? (
            <>
              Bucket {activeNode.bucket.bucket} · Pred{" "}
              {formatPct(activeNode.bucket.avg_predicted)} · Realized{" "}
              {formatPct(activeNode.bucket.actual_up_rate)} · n=
              {activeNode.bucket.n}
            </>
          ) : (
            <span className="font-sans font-normal text-[var(--al-on-surface-muted)]">
              Perfect calibration (y = x) · Hover a node to inspect
            </span>
          )}
        </div>
        {brierBadge}
      </div>

      {/* SVG Reliability Diagram */}
      <div className="overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)]/55 p-2">
        <svg
          viewBox={`0 0 ${CAL_VIEW_W} ${CAL_VIEW_H}`}
          role="img"
          aria-label={`Calibration reliability diagram across ${sortedBuckets.length} probability buckets`}
          className="mx-auto h-56 w-full max-w-[340px] select-none overflow-visible"
          onMouseLeave={() => setHoveredIndex(null)}
          onPointerLeave={() => setHoveredIndex(null)}
        >
          {/* Gridlines & axis ticks */}
          {CAL_TICKS.map((tick) => {
            const gx = toX(tick);
            const gy = toY(tick);
            const pctLabel = `${Math.round(tick * 100)}%`;
            return (
              <g key={tick}>
                <line
                  x1={CAL_PAD_LEFT}
                  y1={gy}
                  x2={CAL_VIEW_W - CAL_PAD_RIGHT}
                  y2={gy}
                  stroke="var(--al-outline)"
                  strokeOpacity={tick === 0 || tick === 1 ? 0.85 : 0.45}
                  strokeWidth={1}
                />
                <line
                  x1={gx}
                  y1={CAL_PAD_TOP}
                  x2={gx}
                  y2={CAL_PAD_TOP + CAL_PLOT_H}
                  stroke="var(--al-outline)"
                  strokeOpacity={tick === 0 || tick === 1 ? 0.85 : 0.45}
                  strokeWidth={1}
                />
                <text
                  x={CAL_PAD_LEFT - 7}
                  y={gy + 3.5}
                  textAnchor="end"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--al-on-surface-muted)"
                >
                  {pctLabel}
                </text>
                <text
                  x={gx}
                  y={CAL_PAD_TOP + CAL_PLOT_H + 15}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--al-on-surface-muted)"
                >
                  {pctLabel}
                </text>
              </g>
            );
          })}

          {/* Diagonal dashed Perfect calibration (y = x) reference line */}
          <line
            data-testid="calibration-perfect-line"
            x1={toX(0)}
            y1={toY(0)}
            x2={toX(1)}
            y2={toY(1)}
            stroke="var(--al-on-surface-muted)"
            strokeOpacity={0.65}
            strokeDasharray="4 4"
            strokeWidth={1.3}
          />
          <text
            x={toX(0.72)}
            y={toY(0.76)}
            textAnchor="middle"
            fontSize="8.5"
            fontWeight={600}
            fill="var(--al-on-surface-muted)"
            transform={`rotate(-38 ${toX(0.72)} ${toY(0.76)})`}
          >
            y = x
          </text>

          {/* Reliability connecting polyline */}
          {curvePath ? (
            <path
              d={curvePath}
              fill="none"
              stroke="var(--al-gold)"
              strokeOpacity={0.75}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {/* Sample-sized data nodes */}
          {nodes.map((node) => {
            const isHovered = hoveredIndex === node.index;
            const nodeColor = node.wellCalibrated
              ? "var(--al-bullish)"
              : "var(--al-gold)";
            const nodeLabel = `Bucket ${node.bucket.bucket}: predicted ${formatPct(node.bucket.avg_predicted)}, realized ${formatPct(node.bucket.actual_up_rate)}, n=${node.bucket.n}`;
            return (
              <g
                key={node.bucket.bucket}
                data-testid={`calibration-node-${node.index}`}
                tabIndex={0}
                aria-label={nodeLabel}
                className="cursor-pointer outline-none"
                onMouseEnter={() => setHoveredIndex(node.index)}
                onPointerEnter={() => setHoveredIndex(node.index)}
                onFocus={() => setHoveredIndex(node.index)}
                onBlur={() => setHoveredIndex(null)}
              >
                {isHovered ? (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={node.radius + 5}
                    fill={nodeColor}
                    fillOpacity={0.22}
                  />
                ) : null}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isHovered ? node.radius + 1.2 : node.radius}
                  fill={nodeColor}
                  fillOpacity={0.9}
                  stroke="var(--al-surface-elevated)"
                  strokeWidth={2}
                />
              </g>
            );
          })}

          {/* Axis titles */}
          <text
            x={CAL_PAD_LEFT + CAL_PLOT_W / 2}
            y={CAL_VIEW_H - 6}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight={700}
            fill="var(--al-on-surface-muted)"
          >
            Predicted up probability
          </text>
          <text
            x={13}
            y={CAL_PAD_TOP + CAL_PLOT_H / 2}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight={700}
            fill="var(--al-on-surface-muted)"
            transform={`rotate(-90 13 ${CAL_PAD_TOP + CAL_PLOT_H / 2})`}
          >
            Realized up rate
          </text>
        </svg>
      </div>

      {/* Compact legend rows underneath */}
      <div className="space-y-1.5 text-xs">
        {nodes.map((node) => {
          const isHovered = hoveredIndex === node.index;
          const dotColor = node.wellCalibrated
            ? "var(--al-bullish)"
            : "var(--al-gold)";
          return (
            <div
              key={node.bucket.bucket}
              onMouseEnter={() => setHoveredIndex(node.index)}
              onMouseLeave={() => setHoveredIndex(null)}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors"
              style={{
                borderColor: isHovered
                  ? "color-mix(in srgb, var(--al-gold) 55%, var(--al-outline))"
                  : "var(--al-outline)",
                backgroundColor: isHovered
                  ? "var(--al-hover)"
                  : "transparent",
              }}
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: dotColor }}
                />
                <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                  {node.bucket.bucket}
                </span>
              </div>
              <div className="flex items-center gap-3 tabular-nums font-mono text-[11px]">
                <span className="text-[var(--al-on-surface-muted)]">
                  Pred {formatPct(node.bucket.avg_predicted)}
                </span>
                <span className="font-semibold text-[var(--al-on-surface)]">
                  Actual {formatPct(node.bucket.actual_up_rate)}
                </span>
                <span className="text-[var(--al-on-surface-muted)]">
                  n={node.bucket.n}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── 4. OutcomeStreakRibbon ───────────────────────────────────────────────────

export interface OutcomeStreakRibbonProps {
  calls: PerformanceCall[];
  maxItems?: number;
  activeFilterLabel?: string | null;
  className?: string;
}

type CallOutcomeStatus = "HIT" | "MISS" | "PENDING" | "UNSCORED";

export type OutcomeStreakFilter = "all" | "hit" | "miss" | "pending";

export interface OutcomeStreakMarkdownInput {
  calls: readonly PerformanceCall[];
  streakText: string;
  activeFilterLabel?: string | null;
  outcomeFilter?: OutcomeStreakFilter;
  query?: string | null;
}

const OUTCOME_FILTER_DISPLAY_LABELS: Record<OutcomeStreakFilter, string> = {
  all: "All Outcomes",
  hit: "Hits",
  miss: "Misses",
  pending: "Pending",
};

const OUTCOME_FILTER_MARKDOWN_LABELS: Record<OutcomeStreakFilter, string> = {
  all: "All Outcomes",
  hit: "Hits Only",
  miss: "Misses Only",
  pending: "Pending Only",
};

function classifyOutcome(call: PerformanceCall): CallOutcomeStatus {
  if (call.correct === true) return "HIT";
  if (call.correct === false) return "MISS";
  if (call.change_pct == null) return "PENDING";
  return "UNSCORED";
}

/**
 * Pure deterministic outcome filter for OutcomeStreakRibbon.
 * Uses the same classifyOutcome(call) logic ("HIT", "MISS", "PENDING") and
 * never mutates the input array.
 */
export function filterOutcomeStreakCalls(
  calls: readonly PerformanceCall[],
  filter: OutcomeStreakFilter,
): PerformanceCall[] {
  if (filter === "all") return [...calls];
  return calls.filter((call) => {
    const status = classifyOutcome(call);
    if (filter === "hit") return status === "HIT";
    if (filter === "miss") return status === "MISS";
    return status !== "HIT" && status !== "MISS";
  });
}

function normalizeHkexStreakQuery(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return null;
  const match = /^(?:HKEX:)?0*([1-9]\d{0,3})(?:\.HK)?$/.exec(cleaned);
  if (!match) return null;
  return `${match[1].padStart(4, "0")}.HK`;
}

function canonicalizeHkexCallTicker(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return null;
  const match = /^(?:HKEX:0*([1-9]\d{0,3})(?:\.HK)?|0*([1-9]\d{0,3})\.HK)$/.exec(
    cleaned,
  );
  if (!match) return null;
  const digits = match[1] ?? match[2];
  return `${digits.padStart(4, "0")}.HK`;
}

/**
 * Pure non-mutating ticker search filter for OutcomeStreakRibbon.
 * Returns a shallow copy when `query.trim()` is empty. Matches trimmed
 * case-insensitive substrings on `(call.ticker ?? "").toUpperCase()` plus
 * canonical HKEX numeric shorthand (1–4 significant digits such as `"700"`,
 * `"0700"`, `"00700"`, `"700.hk"`, `"HKEX:700"` -> `"0700.HK"`, without
 * false-matching `"007"` or `"007.HK"` to `"0700.HK"`).
 */
export function filterOutcomeStreakByQuery(
  calls: readonly PerformanceCall[],
  query: string,
): PerformanceCall[] {
  const trimmed = (query ?? "").trim();
  if (!trimmed) {
    return [...calls];
  }

  const upperQuery = trimmed.toUpperCase();
  const hkexCanonicalQuery = normalizeHkexStreakQuery(trimmed);

  return calls.filter((call) => {
    const tickerUpper = (call.ticker ?? "").trim().toUpperCase();
    if (!tickerUpper) return false;
    if (tickerUpper.includes(upperQuery)) return true;
    if (hkexCanonicalQuery) {
      const callHkex = canonicalizeHkexCallTicker(tickerUpper);
      if (callHkex === hkexCanonicalQuery) return true;
    }
    return false;
  });
}

function sanitizeStreakMarkdownText(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function escapeStreakMarkdownCell(raw: string | null | undefined): string {
  const cleaned = sanitizeStreakMarkdownText(raw);
  if (!cleaned) return "—";
  return cleaned.replaceAll("|", "\\|");
}

/**
 * Pure Markdown receipt builder for OutcomeStreakRibbon 1-click clipboard copy.
 * Returns `""` when `calls.length === 0`. Escapes pipes/newlines cleanly in
 * table cells and emits zero personal dollar amounts.
 */
export function buildOutcomeStreakMarkdown({
  calls,
  streakText,
  activeFilterLabel,
  outcomeFilter = "all",
  query,
}: OutcomeStreakMarkdownInput): string {
  if (calls.length === 0) {
    return "";
  }

  let hitCount = 0;
  let missCount = 0;
  let pendingCount = 0;
  for (const call of calls) {
    const status = classifyOutcome(call);
    if (status === "HIT") hitCount += 1;
    else if (status === "MISS") missCount += 1;
    else pendingCount += 1;
  }

  const safeStreakText =
    sanitizeStreakMarkdownText(streakText) || "No scored streak yet";
  const safeFilterLabel = sanitizeStreakMarkdownText(activeFilterLabel);
  const safeQuery = sanitizeStreakMarkdownText(query).replace(/`/g, "");
  const callsUnit = calls.length === 1 ? "call" : "calls";

  const scopeParts: string[] = [];
  if (safeFilterLabel) {
    scopeParts.push(safeFilterLabel);
  }
  scopeParts.push(OUTCOME_FILTER_MARKDOWN_LABELS[outcomeFilter]);
  if (safeQuery) {
    scopeParts.push(`Search: \`${safeQuery}\``);
  }
  const scopeText = `${scopeParts.join(" · ")} (${calls.length} ${callsUnit})`;

  const lines: string[] = [
    "# MarketPulse Outcome Streak Receipt",
    "",
    `- **Current Streak:** ${safeStreakText}`,
    `- **Scope / Filter:** ${scopeText}`,
    `- **Tally:** ${hitCount} Hit · ${missCount} Miss · ${pendingCount} Pending`,
    "",
    "| Ticker | Direction | 5d Move | Outcome |",
    "| --- | --- | --- | --- |",
  ];

  for (const call of calls) {
    const status = classifyOutcome(call);
    const tickerCell = escapeStreakMarkdownCell(call.ticker);
    const directionCell = escapeStreakMarkdownCell(
      call.direction ? call.direction.toUpperCase() : "",
    );
    const moveCell =
      call.change_pct != null && Number.isFinite(call.change_pct)
        ? formatSignedPct(call.change_pct, 1)
        : "—";
    lines.push(`| ${tickerCell} | ${directionCell} | ${moveCell} | ${status} |`);
  }

  return lines.join("\n");
}

function buildCallTooltip(
  call: PerformanceCall,
  status: CallOutcomeStatus,
): string {
  const parts: string[] = [call.ticker];
  if (call.direction) {
    parts.push(call.direction.toUpperCase());
  }
  if (call.change_pct != null && Number.isFinite(call.change_pct)) {
    parts.push(formatSignedPct(call.change_pct, 1));
  }
  parts.push(status);
  return parts.join(" · ");
}

function computeCurrentStreak(calls: PerformanceCall[]): {
  kind: "hit" | "miss" | "none";
  count: number;
} {
  let kind: "hit" | "miss" | "none" = "none";
  let count = 0;

  for (const call of calls) {
    if (call.correct == null) continue;
    const outcome = call.correct ? "hit" : "miss";
    if (kind === "none") {
      kind = outcome;
      count = 1;
    } else if (kind === outcome) {
      count += 1;
    } else {
      break;
    }
  }

  return { kind, count };
}

/**
 * OutcomeStreakRibbon — Visual sequence of the latest up to 24 scored/pending
 * calls rendered as clickable semantic status tiles with instant streak and
 * Hit/Miss/Pending tallies.
 */
export function OutcomeStreakRibbon({
  calls,
  maxItems = 24,
  activeFilterLabel,
  className,
}: OutcomeStreakRibbonProps) {
  const [hoveredKey, setHoveredKey] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] =
    React.useState<OutcomeStreakFilter>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const { copied: copiedStreak, copyAndConfirm: copyStreakFeedback } =
    useCopyFeedback(2000);
  const visible = calls.slice(0, maxItems);

  if (visible.length === 0) {
    return (
      <div
        role="status"
        aria-label="Recent outcome streak placeholder"
        className={cn(
          "rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface)]/60 px-4 py-5 text-center text-xs text-[var(--al-on-surface-muted)]",
          className,
        )}
      >
        {activeFilterLabel
          ? `No recent calls for ${activeFilterLabel} in this filter yet.`
          : "No recent calls in this filter yet."}
      </div>
    );
  }

  const streak = computeCurrentStreak(calls);

  let hitCount = 0;
  let missCount = 0;
  let pendingCount = 0;
  for (const call of visible) {
    const status = classifyOutcome(call);
    if (status === "HIT") hitCount += 1;
    else if (status === "MISS") missCount += 1;
    else pendingCount += 1;
  }

  const distinctStatusCount =
    (hitCount > 0 ? 1 : 0) +
    (missCount > 0 ? 1 : 0) +
    (pendingCount > 0 ? 1 : 0);
  const showOutcomeFilter = visible.length > 1 && distinctStatusCount >= 2;
  const showTickerSearch = visible.length >= 4;
  const showControlsBar = showOutcomeFilter || showTickerSearch;

  const effectiveFilter: OutcomeStreakFilter =
    !showOutcomeFilter ||
    (statusFilter === "hit" && hitCount === 0) ||
    (statusFilter === "miss" && missCount === 0) ||
    (statusFilter === "pending" && pendingCount === 0)
      ? "all"
      : statusFilter;

  const effectiveSearchQuery = showTickerSearch ? searchQuery : "";
  const trimmedSearchQuery = effectiveSearchQuery.trim();

  const streakText =
    streak.kind === "hit"
      ? `${streak.count} Hit streak`
      : streak.kind === "miss"
        ? `${streak.count} Miss streak`
        : "No scored streak yet";

  const displayedCalls = filterOutcomeStreakByQuery(
    filterOutcomeStreakCalls(visible, effectiveFilter),
    effectiveSearchQuery,
  );
  const displayedItems = displayedCalls.map((call, index) => {
    const status = classifyOutcome(call);
    const key = `${call.source}-${call.id}-${index}`;
    const tooltip = buildCallTooltip(call, status);
    return { call, status, key, tooltip };
  });

  const hoveredItem =
    hoveredKey != null
      ? displayedItems.find((item) => item.key === hoveredKey) ?? null
      : null;

  const filterOptions: ReadonlyArray<{
    id: OutcomeStreakFilter;
    label: string;
    count: number;
    disabled: boolean;
  }> = [
    { id: "all", label: "All", count: visible.length, disabled: false },
    { id: "hit", label: "Hits", count: hitCount, disabled: hitCount === 0 },
    { id: "miss", label: "Misses", count: missCount, disabled: missCount === 0 },
    {
      id: "pending",
      label: "Pending",
      count: pendingCount,
      disabled: pendingCount === 0,
    },
  ];

  const handleSelectOutcomeFilter = (
    nextFilter: OutcomeStreakFilter,
    disabled: boolean,
  ) => {
    if (disabled) return;
    setStatusFilter(nextFilter);
    setHoveredKey(null);
    playDeskSound("tick");
  };

  const handleClearTickerSearch = () => {
    setSearchQuery("");
    setHoveredKey(null);
    playDeskSound("tick");
  };

  const handleResetStreakFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setHoveredKey(null);
    playDeskSound("tick");
  };

  const handleCopyStreak = () => {
    const markdown = buildOutcomeStreakMarkdown({
      calls: displayedCalls,
      streakText,
      activeFilterLabel,
      outcomeFilter: effectiveFilter,
      query: effectiveSearchQuery,
    });
    if (!markdown) return;
    void copyStreakFeedback(markdown, () => {
      playDeskSound("complete");
    });
  };

  const defaultReadoutCaption = trimmedSearchQuery
    ? displayedItems.length === 0
      ? effectiveFilter === "all"
        ? `No calls matching "${trimmedSearchQuery}" in latest ${visible.length} calls`
        : `No ${effectiveFilter} calls matching "${trimmedSearchQuery}" in latest ${visible.length} calls`
      : effectiveFilter === "all"
        ? `Showing ${displayedItems.length} ${
            displayedItems.length === 1 ? "match" : "matches"
          } for "${trimmedSearchQuery}" of ${visible.length} · Hover to inspect`
        : `Showing ${displayedItems.length} ${effectiveFilter} ${
            displayedItems.length === 1 ? "match" : "matches"
          } for "${trimmedSearchQuery}" of ${visible.length} · Hover to inspect`
    : effectiveFilter === "all"
      ? `Latest ${visible.length} calls (newest first) · Hover to inspect`
      : `Showing ${displayedItems.length} ${effectiveFilter} ${
          displayedItems.length === 1 ? "call" : "calls"
        } of ${visible.length} · Hover to inspect`;

  return (
    <div
      className={cn("min-w-0 max-w-full space-y-3", className)}
      data-testid="outcome-streak-ribbon"
    >
      {/* Summary header: Current streak + Hit / Miss / Pending tally + Copy Streak */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span className="al-eyebrow">Current streak</span>
          <span
            data-testid="current-streak-badge"
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-bold"
            style={
              streak.kind === "hit"
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }
                : streak.kind === "miss"
                  ? {
                      backgroundColor: "var(--al-red-bg)",
                      color: "var(--al-red-fg)",
                    }
                  : {
                      backgroundColor: "var(--al-gray-bg)",
                      color: "var(--al-gray-fg)",
                    }
            }
          >
            {streak.kind === "hit" ? (
              <Flame className="size-3" aria-hidden="true" />
            ) : null}
            {streakText}
          </span>
          {activeFilterLabel ? (
            <span
              data-testid="streak-filter-badge"
              className="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--al-gold) 14%, var(--al-surface-elevated))",
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                color: "var(--al-on-surface)",
              }}
            >
              {activeFilterLabel}
            </span>
          ) : null}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
          <div
            data-testid="streak-tally"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-3 tabular-nums font-mono text-[11px] font-semibold"
          >
            <span
              className="inline-flex items-center gap-1"
              style={{ color: "var(--al-green-fg)" }}
            >
              <CheckCircle2 className="size-3" aria-hidden="true" />
              {hitCount} Hit
            </span>
            <span
              className="inline-flex items-center gap-1"
              style={{ color: "var(--al-red-fg)" }}
            >
              <XCircle className="size-3" aria-hidden="true" />
              {missCount} Miss
            </span>
            <span
              className="inline-flex items-center gap-1"
              style={{ color: "var(--al-gray-fg)" }}
            >
              <Clock className="size-3" aria-hidden="true" />
              {pendingCount} Pending
            </span>
          </div>

          {displayedItems.length > 0 ? (
            <button
              type="button"
              data-testid="streak-copy-btn"
              data-copied={copiedStreak ? "true" : "false"}
              onClick={handleCopyStreak}
              aria-label={
                copiedStreak
                  ? "Copied outcome streak Markdown"
                  : "Copy outcome streak as Markdown"
              }
              title="Copy outcome streak receipt as Markdown"
              className={cn(
                "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer select-none items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                copiedStreak
                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-surface-elevated)]",
              )}
            >
              {copiedStreak ? (
                <>
                  <Check className="size-3 shrink-0" aria-hidden="true" />
                  <span>Copied Streak</span>
                </>
              ) : (
                <>
                  <Copy
                    className="size-3 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Copy Streak</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* Conditional interactive outcome filter pills + ticker search controls bar */}
      {showControlsBar ? (
        <div
          data-testid="streak-controls-bar"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
        >
          {showOutcomeFilter ? (
            <div
              role="group"
              aria-label="Filter recent call outcomes"
              data-testid="streak-outcome-filter"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
            >
              {filterOptions.map((opt) => {
                const isActive = effectiveFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`streak-filter-${opt.id}`}
                    aria-pressed={isActive}
                    data-active={isActive ? "true" : "false"}
                    disabled={opt.disabled}
                    onClick={() =>
                      handleSelectOutcomeFilter(opt.id, opt.disabled)
                    }
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--al-gold)] disabled:cursor-not-allowed disabled:opacity-45",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                    )}
                  >
                    {`${opt.label} (${opt.count})`}
                  </button>
                );
              })}
            </div>
          ) : null}

          {showTickerSearch ? (
            <div className="relative w-full min-w-0 max-w-full sm:w-44">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                aria-hidden="true"
              />
              <input
                type="text"
                data-testid="streak-ticker-search-input"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setHoveredKey(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && searchQuery) {
                    e.preventDefault();
                    handleClearTickerSearch();
                  }
                }}
                placeholder="Search ticker (NVDA, 700…)"
                aria-label="Search recent call outcomes by ticker"
                className={cn(
                  "w-full min-w-0 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] py-1 pl-7 font-mono text-[11px] font-medium text-[var(--al-on-surface)] placeholder:font-sans placeholder:text-[var(--al-on-surface-muted)] transition-colors focus-visible:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/40",
                  searchQuery ? "pr-7" : "pr-2.5",
                )}
              />
              {searchQuery ? (
                <button
                  type="button"
                  data-testid="streak-ticker-search-clear"
                  aria-label="Clear ticker search"
                  onClick={handleClearTickerSearch}
                  className="absolute right-1.5 top-1/2 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-surface-elevated)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Mini semantic status pill ribbon (latest first) or graceful empty search state */}
      {displayedItems.length === 0 ? (
        <div
          data-testid="streak-search-empty"
          role="status"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface)]/60 px-3.5 py-3 text-xs text-[var(--al-on-surface-muted)]"
        >
          <p className="min-w-0 leading-relaxed">
            No recent calls match{" "}
            {trimmedSearchQuery ? (
              <>
                <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                  “{trimmedSearchQuery}”
                </span>
                {effectiveFilter !== "all"
                  ? ` in ${OUTCOME_FILTER_DISPLAY_LABELS[effectiveFilter]}`
                  : ""}
              </>
            ) : (
              "the active filter"
            )}
            .
          </p>
          <button
            type="button"
            data-testid="streak-search-reset-btn"
            onClick={handleResetStreakFilters}
            className="al-print-hide print:hidden inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div
          role="list"
          aria-label={
            trimmedSearchQuery
              ? effectiveFilter === "all"
                ? `Filtered ${displayedItems.length} call outcomes matching ${trimmedSearchQuery} of ${visible.length}`
                : `Filtered ${displayedItems.length} ${effectiveFilter} call outcomes matching ${trimmedSearchQuery} of ${visible.length}`
              : effectiveFilter === "all"
                ? `Latest ${visible.length} call outcomes`
                : `Filtered ${displayedItems.length} ${effectiveFilter} call outcomes of ${visible.length}`
          }
          className="flex min-w-0 max-w-full flex-wrap gap-1.5"
        >
          {displayedItems.map(({ call, status, key, tooltip }) => {
            const tileStyle: React.CSSProperties =
              status === "HIT"
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 36%, transparent)",
                  }
                : status === "MISS"
                  ? {
                      backgroundColor: "var(--al-red-bg)",
                      color: "var(--al-red-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bearish) 36%, transparent)",
                    }
                  : {
                      backgroundColor: "var(--al-gray-bg)",
                      color: "var(--al-gray-fg)",
                      borderColor: "var(--al-outline)",
                    };

            const dotColor =
              status === "HIT"
                ? "var(--al-bullish)"
                : status === "MISS"
                  ? "var(--al-bearish)"
                  : "var(--al-on-surface-muted)";

            const pillContent = (
              <>
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: dotColor }}
                />
                <span className="font-mono text-[11px] font-bold tracking-tight">
                  {call.ticker}
                </span>
              </>
            );

            const sharedClass =
              "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 leading-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--al-gold)]";

            return (
              <div key={key} role="listitem">
                {call.signal_card_id != null ? (
                  <Link
                    href={`/signals/${call.signal_card_id}`}
                    title={tooltip}
                    aria-label={tooltip}
                    data-outcome={status.toLowerCase()}
                    className={cn(sharedClass, "cursor-pointer")}
                    style={tileStyle}
                    onMouseEnter={() => setHoveredKey(key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onFocus={() => setHoveredKey(key)}
                    onBlur={() => setHoveredKey(null)}
                  >
                    {pillContent}
                  </Link>
                ) : (
                  <span
                    title={tooltip}
                    aria-label={tooltip}
                    data-outcome={status.toLowerCase()}
                    tabIndex={0}
                    className={cn(sharedClass, "cursor-default")}
                    style={tileStyle}
                    onMouseEnter={() => setHoveredKey(key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onFocus={() => setHoveredKey(key)}
                    onBlur={() => setHoveredKey(null)}
                  >
                    {pillContent}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Live hover caption bar */}
      <div
        data-testid="streak-hover-readout"
        aria-live="polite"
        className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--al-on-surface-muted)]"
      >
        <span className="truncate font-mono">
          {hoveredItem ? (
            <span className="font-semibold text-[var(--al-on-surface)]">
              {hoveredItem.tooltip}
              {hoveredItem.call.created_at
                ? ` · ${formatChartDate(hoveredItem.call.created_at)}`
                : ""}
            </span>
          ) : (
            defaultReadoutCaption
          )}
        </span>
        {calls.length > maxItems ? (
          <span className="shrink-0 tabular-nums font-mono">
            Showing {visible.length} of {calls.length}
          </span>
        ) : null}
      </div>
    </div>
  );
}
