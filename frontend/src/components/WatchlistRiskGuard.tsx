"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Network, Scale, ShieldAlert, ShieldCheck } from "lucide-react";

import { Pill } from "@/components/primitives";
import { cn } from "@/lib/utils";

export type RiskGuardSignal = "BULLISH" | "BEARISH" | "NEUTRAL" | "MIXED" | null;

export interface WatchlistRiskRow {
  ticker: string;
  sector: string | null;
  signal: RiskGuardSignal;
  /** Evidence backing percentage (0-100 scale, or 0-1 automatically normalized). */
  evidencePct: number | null;
  /** Optional conviction (1-5) used as secondary tie-breaker when ranking top bull/hedge. */
  conviction?: number | null;
}

export interface WatchlistRiskGuardProps {
  rows: WatchlistRiskRow[];
  /** Currently selected sector filter (e.g. "all" or a sector name). */
  activeSector?: string;
  /** Optional callback triggered when clicking a sector breakdown chip. */
  onSelectSector?: (sector: string) => void;
  /** Optional concise scope caption (e.g. "US Universe" or "HK Favourites"). */
  scopeLabel?: string;
}

interface SectorBucket {
  sector: string;
  count: number;
  pctExact: number;
  pct: number;
  isFallback: boolean;
}

interface BarSegment {
  key: string;
  label: string;
  count: number;
  pctExact: number;
  pct: number;
  toneClass: string;
}

interface NormalizedRow {
  ticker: string;
  sector: string;
  isFallbackSector: boolean;
  signal: RiskGuardSignal;
  evidencePct: number | null;
  conviction: number | null;
  order: number;
}

export type ComparePairKind = "bull-vs-hedge" | "quality-vs-bearish" | "top-two";

export interface WatchlistComparePair {
  primary: string;
  secondary: string;
  bull: string;
  hedge: string;
  kind: ComparePairKind;
  label: string;
}

export interface WatchlistRiskSummary {
  totalStocks: number;
  sectorCount: number;
  topSector: SectorBucket;
  topThree: SectorBucket[];
  otherCount: number;
  otherPct: number;
  barSegments: BarSegment[];
  isConcentrated: boolean;
  coveredCount: number;
  signalCoveredCount: number;
  bullCount: number;
  bearCount: number;
  bullPct: number;
  bearPct: number;
  isBullishCrowded: boolean;
  isBearishCrowded: boolean;
  avgEvidence: number | null;
  comparePair: WatchlistComparePair | null;
}

const FALLBACK_SECTOR = "Unclassified";

/** Restrained editorial tones: warm gold + calm neutral slates/stone (zero neon). */
const SECTOR_BAR_TONES = [
  "bg-[var(--al-gold)]",
  "bg-slate-600 dark:bg-slate-400",
  "bg-slate-400 dark:bg-slate-500",
  "bg-stone-400 dark:bg-stone-600",
] as const;

function normalizeEvidencePct(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const scaled = value > 0 && value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}

function rankByBacking(a: NormalizedRow, b: NormalizedRow): number {
  const evDiff = (b.evidencePct ?? -1) - (a.evidencePct ?? -1);
  if (evDiff !== 0) return evDiff;
  const convDiff = (b.conviction ?? -1) - (a.conviction ?? -1);
  if (convDiff !== 0) return convDiff;
  return a.order - b.order;
}

export function computeWatchlistRiskSummary(
  rows: WatchlistRiskRow[],
): WatchlistRiskSummary | null {
  const seen = new Set<string>();
  const normalized: NormalizedRow[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const raw = rows[i];
    const ticker = raw.ticker.trim().toUpperCase();
    if (!ticker || seen.has(ticker)) continue;
    seen.add(ticker);
    const cleanSector = raw.sector?.trim() || "";
    const conviction =
      typeof raw.conviction === "number" && Number.isFinite(raw.conviction)
        ? raw.conviction
        : null;
    normalized.push({
      ticker,
      sector: cleanSector || FALLBACK_SECTOR,
      isFallbackSector: !cleanSector,
      signal: raw.signal ?? null,
      evidencePct: normalizeEvidencePct(raw.evidencePct),
      conviction,
      order: i,
    });
  }

  const totalStocks = normalized.length;
  if (totalStocks < 2) return null;

  const sectorCounts = new Map<string, { count: number; isFallback: boolean }>();
  for (const row of normalized) {
    const existing = sectorCounts.get(row.sector);
    if (existing) {
      existing.count += 1;
    } else {
      sectorCounts.set(row.sector, { count: 1, isFallback: row.isFallbackSector });
    }
  }

  const buckets: SectorBucket[] = Array.from(sectorCounts.entries())
    .map(([sector, info]) => {
      const pctExact = (info.count / totalStocks) * 100;
      return {
        sector,
        count: info.count,
        pctExact,
        pct: Math.round(pctExact),
        isFallback: info.isFallback,
      };
    })
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (a.isFallback !== b.isFallback) return a.isFallback ? 1 : -1;
      return a.sector.localeCompare(b.sector);
    });

  const topSector = buckets[0];
  const sectorCount = buckets.length;
  const topThree = buckets.slice(0, 3);
  const otherBuckets = buckets.slice(3);
  const otherCount = otherBuckets.reduce((sum, b) => sum + b.count, 0);
  const otherPctExact = (otherCount / totalStocks) * 100;
  const otherPct = otherCount > 0 ? Math.round(otherPctExact) : 0;

  const barSegments: BarSegment[] = topThree.map((bucket, idx) => ({
    key: bucket.sector,
    label: bucket.sector,
    count: bucket.count,
    pctExact: bucket.pctExact,
    pct: bucket.pct,
    toneClass: SECTOR_BAR_TONES[idx] ?? SECTOR_BAR_TONES[3],
  }));

  if (otherCount > 0) {
    barSegments.push({
      key: "__other__",
      label: "Other",
      count: otherCount,
      pctExact: otherPctExact,
      pct: otherPct,
      toneClass: SECTOR_BAR_TONES[3],
    });
  }

  const isConcentrated = totalStocks >= 3 && topSector.pct >= 45;

  let signalCoveredCount = 0;
  let coveredCount = 0;
  let bullCount = 0;
  let bearCount = 0;
  let evidenceSum = 0;
  let evidenceCount = 0;

  for (const row of normalized) {
    const hasSignal = row.signal != null;
    const hasEvidence = row.evidencePct != null;
    if (hasSignal || hasEvidence) coveredCount += 1;
    if (hasSignal) {
      signalCoveredCount += 1;
      if (row.signal === "BULLISH") bullCount += 1;
      else if (row.signal === "BEARISH") bearCount += 1;
    }
    if (hasEvidence) {
      evidenceSum += row.evidencePct as number;
      evidenceCount += 1;
    }
  }

  const bullPct =
    signalCoveredCount > 0 ? Math.round((bullCount / signalCoveredCount) * 100) : 0;
  const bearPct =
    signalCoveredCount > 0 ? Math.round((bearCount / signalCoveredCount) * 100) : 0;
  const isBullishCrowded = signalCoveredCount >= 3 && bullPct >= 75;
  const isBearishCrowded = signalCoveredCount >= 3 && bearPct >= 75;
  const avgEvidence =
    evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;

  const coveredRows = normalized
    .filter((r) => r.signal != null || r.evidencePct != null)
    .sort(rankByBacking);

  const bulls = coveredRows.filter((r) => r.signal === "BULLISH");
  const bears = coveredRows.filter((r) => r.signal === "BEARISH");
  const neutrals = coveredRows.filter((r) => r.signal === "NEUTRAL");
  const mixed = coveredRows.filter((r) => r.signal === "MIXED");

  let comparePair: WatchlistComparePair | null = null;
  if (coveredRows.length >= 2) {
    const topBull = bulls[0] ?? null;
    const topHedge = bears[0] ?? neutrals[0] ?? mixed[0] ?? null;

    if (topBull && topHedge && topBull.ticker !== topHedge.ticker) {
      comparePair = {
        primary: topBull.ticker,
        secondary: topHedge.ticker,
        bull: topBull.ticker,
        hedge: topHedge.ticker,
        kind: "bull-vs-hedge",
        label: "Compare Top Bull vs Top Hedge →",
      };
    } else {
      const topQuality = neutrals[0] ?? mixed[0] ?? null;
      const topBear = bears[0] ?? null;

      if (
        !topBull &&
        topQuality &&
        topBear &&
        topQuality.ticker !== topBear.ticker
      ) {
        comparePair = {
          primary: topQuality.ticker,
          secondary: topBear.ticker,
          bull: topQuality.ticker,
          hedge: topBear.ticker,
          kind: "quality-vs-bearish",
          label: "Compare Top Quality vs Bearish →",
        };
      } else {
        const first = topBull ?? topQuality ?? coveredRows[0];
        const second =
          coveredRows.find((r) => r.ticker !== first.ticker) ?? null;
        if (first && second) {
          comparePair = {
            primary: first.ticker,
            secondary: second.ticker,
            bull: first.ticker,
            hedge: second.ticker,
            kind: "top-two",
            label: "Compare Top Two Covered →",
          };
        }
      }
    }
  }

  return {
    totalStocks,
    sectorCount,
    topSector,
    topThree,
    otherCount,
    otherPct,
    barSegments,
    isConcentrated,
    coveredCount,
    signalCoveredCount,
    bullCount,
    bearCount,
    bullPct,
    bearPct,
    isBullishCrowded,
    isBearishCrowded,
    avgEvidence,
    comparePair,
  };
}

export function WatchlistRiskGuard({
  rows,
  activeSector,
  onSelectSector,
  scopeLabel,
}: WatchlistRiskGuardProps) {
  const summary = useMemo(() => computeWatchlistRiskSummary(rows), [rows]);

  if (!summary) return null;

  return (
    <section
      data-testid="watchlist-risk-guard"
      aria-label="Portfolio guard: concentration and directional exposure"
      className="al-glass min-w-0 max-w-full space-y-3.5 p-3.5 sm:px-4 sm:py-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          {summary.isConcentrated ? (
            <ShieldAlert
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-amber-bold)" }}
              aria-hidden
            />
          ) : (
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-on-surface-muted)" }}
              aria-hidden
            />
          )}
          <span className="al-eyebrow">
            PORTFOLIO GUARD · Concentration &amp; Directional Exposure
          </span>
          {scopeLabel ? (
            <span
              className="text-xs tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              · {summary.totalStocks} names ({scopeLabel})
            </span>
          ) : null}
        </div>

        {summary.isConcentrated ? (
          <Pill
            variant="amber"
            data-testid="risk-guard-status-pill"
            className="normal-case tabular-nums"
          >
            Concentrated · {summary.topSector.pct}% {summary.topSector.sector}
          </Pill>
        ) : (
          <Pill
            variant="gray"
            data-testid="risk-guard-status-pill"
            className="normal-case tabular-nums"
          >
            Balanced Spread · {summary.sectorCount}{" "}
            {summary.sectorCount === 1 ? "sector" : "sectors"}
          </Pill>
        )}
      </div>

      {/* Visual Sector Allocation Bar + Top-3 Breakdown Strip */}
      <div className="space-y-2">
        <div
          className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
          role="img"
          aria-label={`Sector allocation: ${summary.barSegments
            .map((segment) => `${segment.label} ${segment.pct}%`)
            .join(", ")}`}
        >
          {summary.barSegments.map((segment) => (
            <span
              key={segment.key}
              title={`${segment.label}: ${segment.pct}% (${segment.count} of ${summary.totalStocks})`}
              className={cn(
                "h-full border-r border-white/30 transition-all duration-200 last:border-r-0 dark:border-slate-900/40",
                segment.toneClass,
              )}
              style={{
                width: `${segment.pctExact.toFixed(2)}%`,
                minWidth: "4px",
              }}
            />
          ))}
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Top sector breakdown"
        >
          {summary.topThree.map((bucket, idx) => {
            const clickable = Boolean(onSelectSector) && !bucket.isFallback;
            const normalizedActive = activeSector?.trim().toLowerCase() ?? "";
            const isActive = Boolean(
              normalizedActive &&
                normalizedActive !== "all" &&
                !bucket.isFallback &&
                normalizedActive === bucket.sector.trim().toLowerCase(),
            );
            const dotTone = SECTOR_BAR_TONES[idx] ?? SECTOR_BAR_TONES[3];
            const chipLabel = `${bucket.sector} · ${bucket.pct}% (${bucket.count})`;

            if (clickable) {
              return (
                <button
                  key={bucket.sector}
                  type="button"
                  onClick={() => onSelectSector?.(bucket.sector)}
                  aria-pressed={isActive}
                  data-active={isActive ? "true" : "false"}
                  title={
                    isActive
                      ? `Clear ${bucket.sector} filter`
                      : `Filter list to ${bucket.sector}`
                  }
                  className={cn(
                    "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-all duration-150",
                    "active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    isActive
                      ? "border-[var(--al-gold)] bg-[var(--al-gold-container)]/55 text-[var(--al-on-surface)] shadow-2xs"
                      : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn("size-2 shrink-0 rounded-full", dotTone)}
                  />
                  <span className="truncate">{chipLabel}</span>
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      data-testid="risk-sector-clear-cue"
                      className="ml-0.5 inline-flex shrink-0 items-center text-[12px] font-bold leading-none text-[var(--al-gold)]"
                    >
                      ×
                    </span>
                  ) : null}
                </button>
              );
            }

            return (
              <span
                key={bucket.sector}
                data-active={isActive ? "true" : "false"}
                className={cn(
                  "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums",
                  isActive
                    ? "border-[var(--al-gold)] bg-[var(--al-gold-container)]/55 font-semibold text-[var(--al-on-surface)]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/70 text-[var(--al-on-surface-muted)]",
                )}
              >
                <span
                  aria-hidden
                  className={cn("size-2 shrink-0 rounded-full", dotTone)}
                />
                <span className="truncate">{chipLabel}</span>
              </span>
            );
          })}

          {summary.otherCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)]/80 bg-[var(--al-surface-elevated)]/55 px-2.5 py-1 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
              <span
                aria-hidden
                className={cn("size-2 shrink-0 rounded-full", SECTOR_BAR_TONES[3])}
              />
              <span>
                Other · {summary.otherPct}% ({summary.otherCount})
              </span>
            </span>
          ) : null}
        </div>
      </div>

      {/* 3-Tile Risk Diagnostics Row */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {/* Tile 1: Top Sector Weight */}
        <div
          data-testid="risk-tile-sector"
          className="min-w-0 rounded-xl border p-3"
          style={
            summary.isConcentrated
              ? {
                  borderColor:
                    "color-mix(in srgb, var(--al-amber-bold) 36%, var(--al-outline))",
                  backgroundColor:
                    "color-mix(in srgb, var(--al-amber-bg) 55%, var(--al-surface-elevated))",
                }
              : {
                  borderColor: "var(--al-outline)",
                  backgroundColor: "var(--al-surface-elevated)",
                }
          }
        >
          <div className="al-eyebrow">Top Sector Weight</div>
          <div className="mt-1 flex items-baseline gap-1.5 truncate text-sm font-bold tabular-nums text-[var(--al-on-surface)]">
            <span
              style={
                summary.isConcentrated
                  ? { color: "var(--al-amber-fg)" }
                  : undefined
              }
            >
              {summary.topSector.pct}%
            </span>
            <span className="truncate font-semibold">
              in {summary.topSector.sector}
            </span>
          </div>
          <p
            className="mt-1 text-xs leading-snug"
            style={{
              color: summary.isConcentrated
                ? "var(--al-amber-fg)"
                : "var(--al-on-surface-muted)",
            }}
          >
            {summary.isConcentrated
              ? "Correlated drawdown risk if this theme reverses."
              : `No single theme above 45% across ${summary.sectorCount} ${summary.sectorCount === 1 ? "sector" : "sectors"}.`}
          </p>
        </div>

        {/* Tile 2: Directional Crowding */}
        <div
          data-testid="risk-tile-crowding"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
        >
          <div className="al-eyebrow">Directional Crowding</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-sm font-bold tabular-nums">
            {summary.signalCoveredCount > 0 ? (
              <>
                <span style={{ color: "var(--al-green-fg)" }}>
                  {summary.bullPct}% Bullish
                </span>
                <span
                  className="font-normal"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  ·
                </span>
                <span style={{ color: "var(--al-red-fg)" }}>
                  {summary.bearPct}% Bearish
                </span>
              </>
            ) : (
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                No directional calls yet
              </span>
            )}
          </div>
          <p
            className="mt-1 text-xs leading-snug"
            style={{
              color: summary.isBullishCrowded
                ? "var(--al-amber-fg)"
                : "var(--al-on-surface-muted)",
            }}
          >
            {summary.isBullishCrowded
              ? "One-sided bullish bias — consider pairing a hedge or defensive name."
              : summary.isBearishCrowded
                ? "One-sided bearish bias across covered names."
                : summary.signalCoveredCount > 0
                  ? `Balanced directional mix across ${summary.signalCoveredCount} covered ${summary.signalCoveredCount === 1 ? "stock" : "stocks"}.`
                  : "Scan names to check bullish vs. bearish crowding."}
          </p>
        </div>

        {/* Tile 3: Avg Evidence Backing */}
        <div
          data-testid="risk-tile-evidence"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
        >
          <div className="al-eyebrow">Avg Evidence Backing</div>
          <div className="mt-1 flex items-baseline gap-1.5 text-sm font-bold tabular-nums text-[var(--al-on-surface)]">
            <span>
              {summary.avgEvidence != null ? `${summary.avgEvidence}%` : "—"}
            </span>
            <span
              className="truncate text-xs font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              across {summary.coveredCount} covered{" "}
              {summary.coveredCount === 1 ? "stock" : "stocks"}
            </span>
          </div>
          <p
            className="mt-1 text-xs leading-snug"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {summary.avgEvidence == null
              ? "Run analyst scans to audit citation depth."
              : summary.avgEvidence >= 80
                ? "Strong citation grounding across active desk calls."
                : summary.avgEvidence >= 65
                  ? "Moderate audit depth — verify lower-conviction memos."
                  : "Thin evidence backing — review citations before sizing."}
          </p>
        </div>
      </div>

      {/* Actionable 1-Click Footer Links */}
      <div
        className="flex flex-wrap items-center gap-2 border-t pt-2.5"
        style={{
          borderColor: "color-mix(in srgb, var(--al-outline) 75%, transparent)",
        }}
      >
        <Link
          href="/supply-chain"
          data-testid="risk-guard-supply-chain-link"
          className={cn(
            "inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/90 px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-all duration-150",
            "hover:border-[var(--al-gold)]/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
          )}
        >
          <Network
            className="size-3.5 shrink-0"
            style={{ color: "var(--al-on-surface-muted)" }}
            aria-hidden
          />
          <span className="truncate">Simulate Supply-Chain Shock →</span>
        </Link>

        {summary.comparePair ? (
          <Link
            href={`/tickers?ticker=${encodeURIComponent(summary.comparePair.primary)}&compare=${encodeURIComponent(summary.comparePair.secondary)}`}
            data-testid="risk-guard-compare-link"
            data-compare-kind={summary.comparePair.kind}
            className={cn(
              "inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-150",
              "hover:border-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            )}
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-elevated))",
              borderColor:
                "color-mix(in srgb, var(--al-gold) 44%, var(--al-outline))",
              color: "var(--al-on-surface)",
            }}
          >
            <Scale
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
            <span className="truncate">{summary.comparePair.label}</span>
            <span
              className="hidden shrink-0 font-mono text-[11px] sm:inline"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {summary.comparePair.primary} / {summary.comparePair.secondary}
            </span>
          </Link>
        ) : null}
      </div>
    </section>
  );
}
