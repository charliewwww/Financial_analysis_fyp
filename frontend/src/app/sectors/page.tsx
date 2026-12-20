"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, BarChart3, TrendingDown, TrendingUp } from "lucide-react";
import {
  fetchMarketSectors,
  fetchReports,
  fetchSignals,
  type SectorRead,
} from "@/lib/api";
import type { Signal, SignalCard } from "@/types/api";
import { useMarket, MARKET_LABELS } from "@/lib/market-context";
import { MetricChip, Pill } from "@/components/primitives";
import { ErrorState, EmptyState } from "@/components/StateMessage";
import { ReportTable } from "@/components/ReportTable";
import { HubSubNav } from "@/components/HubSubNav";
import { DESK_SUB_NAV } from "@/lib/hub-nav";
import { Skeleton } from "@/components/ui/skeleton";

const EN_US_INT = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const EN_US_DEC1 = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const EN_US_DEC2 = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatInt(value: number): string {
  return EN_US_INT.format(value);
}

function formatLevel(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return EN_US_DEC2.format(value);
}

function pct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value > 0 ? "+" : ""}${EN_US_DEC2.format(value)}%`;
}

function pctAxis(value: number): string {
  return `${EN_US_DEC1.format(value)}%`;
}

function sectorMomentum(sector: SectorRead): {
  value: number | null;
  source: "etf" | "basket" | "none";
} {
  if (
    sector.instrument.change_1w_pct != null &&
    Number.isFinite(sector.instrument.change_1w_pct)
  ) {
    return { value: sector.instrument.change_1w_pct, source: "etf" };
  }
  if (
    sector.cap_weighted_change_1w_pct != null &&
    Number.isFinite(sector.cap_weighted_change_1w_pct)
  ) {
    return { value: sector.cap_weighted_change_1w_pct, source: "basket" };
  }
  return { value: null, source: "none" };
}

function ChangeValue({ value }: { value: number | null }) {
  if (value == null || !Number.isFinite(value)) return <span>—</span>;
  const tone =
    value > 0 ? "var(--al-bullish)" : value < 0 ? "var(--al-bearish)" : "var(--al-on-surface-muted)";
  return (
    <span style={{ color: tone }} className="inline-flex items-center gap-1 tabular-nums">
      {value > 0 ? (
        <TrendingUp className="size-3.5 shrink-0" aria-hidden />
      ) : value < 0 ? (
        <TrendingDown className="size-3.5 shrink-0" aria-hidden />
      ) : null}
      {pct(value)}
    </span>
  );
}

interface LiveSignalConsensus {
  signal: Signal;
  desks: number;
  bullish: number;
  neutral: number;
  bearish: number;
}

const SIGNAL_DOT_COLOR: Record<Signal, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-amber-bold)",
};

function normalizeSignal(raw: string | null | undefined): Signal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function buildSignalConsensusMap(
  items: SignalCard[] | undefined,
): Map<string, LiveSignalConsensus> {
  const grouped = new Map<string, SignalCard[]>();
  for (const card of items ?? []) {
    const key = card.ticker.trim().toUpperCase();
    if (!key) continue;
    const bucket = grouped.get(key);
    if (bucket) bucket.push(card);
    else grouped.set(key, [card]);
  }

  const map = new Map<string, LiveSignalConsensus>();
  for (const [ticker, cards] of grouped.entries()) {
    const sorted = [...cards].sort((a, b) => {
      const tA = Date.parse(a.created_at);
      const tB = Date.parse(b.created_at);
      if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
        return tB - tA;
      }
      return b.id - a.id;
    });

    const seenAgents = new Set<number>();
    const deskCards: SignalCard[] = [];
    for (const card of sorted) {
      if (card.agent_id != null) {
        if (seenAgents.has(card.agent_id)) continue;
        seenAgents.add(card.agent_id);
      }
      deskCards.push(card);
    }

    let bullish = 0;
    let neutral = 0;
    let bearish = 0;
    for (const card of deskCards) {
      const sig = normalizeSignal(card.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;
    }

    const signal: Signal =
      bullish > bearish && bullish >= neutral
        ? "BULLISH"
        : bearish > bullish && bearish >= neutral
          ? "BEARISH"
          : "NEUTRAL";

    map.set(ticker, {
      signal,
      desks: deskCards.length,
      bullish,
      neutral,
      bearish,
    });
  }

  return map;
}

function getSignalConsensus(
  signalMap: Map<string, LiveSignalConsensus>,
  ticker: string,
): LiveSignalConsensus | null {
  const key = ticker.trim().toUpperCase();
  return key ? (signalMap.get(key) ?? null) : null;
}

function LiveDeskDot({
  ticker,
  consensus,
}: {
  ticker: string;
  consensus: LiveSignalConsensus;
}) {
  const color = SIGNAL_DOT_COLOR[consensus.signal];
  const tooltip = `${ticker} · ${consensus.signal} consensus`;
  return (
    <span
      role="img"
      aria-label={tooltip}
      title={tooltip}
      data-consensus={consensus.signal}
      className="inline-block size-2 shrink-0 rounded-full"
      style={{
        background: color,
        boxShadow: `0 0 0 2px color-mix(in srgb, ${color} 22%, transparent)`,
      }}
    />
  );
}

function SectorRotationLeaderboard({
  sectors,
  signalMap,
}: {
  sectors: SectorRead[];
  signalMap: Map<string, LiveSignalConsensus>;
}) {
  const rows = useMemo(
    () =>
      sectors.map((sector) => ({
        sector,
        momentum: sectorMomentum(sector),
      })),
    [sectors],
  );

  const maxAbs = useMemo(() => {
    const peak = rows.reduce((acc, row) => {
      const val = row.momentum.value;
      return val != null ? Math.max(acc, Math.abs(val)) : acc;
    }, 0);
    return Math.max(1, peak);
  }, [rows]);

  const leadingCount = rows.filter((r) => (r.momentum.value ?? 0) > 0).length;
  const laggingCount = rows.filter((r) => (r.momentum.value ?? 0) < 0).length;
  const coveredMoverTickers = useMemo(() => {
    const seen = new Set<string>();
    for (const sector of sectors) {
      for (const m of [...sector.top_movers, ...sector.bottom_movers]) {
        const key = m.ticker.trim().toUpperCase();
        if (key && signalMap.has(key)) seen.add(key);
      }
    }
    return seen.size;
  }, [sectors, signalMap]);

  return (
    <section
      aria-label="Sector rotation momentum leaderboard"
      className="al-glass relative min-w-0 overflow-hidden p-4 sm:p-5 space-y-4"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background: "linear-gradient(90deg, var(--al-gold), var(--al-gold-light), transparent)",
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow inline-flex items-center gap-1.5">
            <BarChart3 className="size-3.5" aria-hidden style={{ color: "var(--al-gold)" }} />
            Sector rotation · 1-week momentum
          </div>
          <h2 className="mt-1 text-lg sm:text-xl">Leadership &amp; laggards</h2>
          <p className="mt-0.5 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
            Ranked strongest to weakest by 1-week ETF/index move (cap-weighted basket fallback).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {leadingCount > 0 ? (
            <Pill variant="green">{formatInt(leadingCount)} advancing</Pill>
          ) : null}
          {laggingCount > 0 ? (
            <Pill variant="red">{formatInt(laggingCount)} lagging</Pill>
          ) : null}
          {coveredMoverTickers > 0 ? (
            <Pill variant="gold">
              {formatInt(coveredMoverTickers)} desk-covered
            </Pill>
          ) : null}
        </div>
      </div>

      {coveredMoverTickers > 0 ? (
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <span className="text-[10px] font-semibold uppercase tracking-wider">
            Live desk dots:
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block size-2 rounded-full"
              style={{ background: "var(--al-bullish)" }}
              aria-hidden
            />
            Bullish
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block size-2 rounded-full"
              style={{ background: "var(--al-amber-bold)" }}
              aria-hidden
            />
            Neutral
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block size-2 rounded-full"
              style={{ background: "var(--al-bearish)" }}
              aria-hidden
            />
            Bearish
          </span>
        </div>
      ) : null}

      {/* Zero-axis scale header */}
      <div className="hidden sm:grid sm:grid-cols-[minmax(0,200px)_1fr_minmax(0,156px)] sm:items-center sm:gap-3 px-2.5 text-[10px] font-mono uppercase tracking-wider text-[var(--al-on-surface-muted)]">
        <span>Sector · ETF</span>
        <div className="flex items-center justify-between tabular-nums">
          <span style={{ color: "var(--al-bearish)" }}>−{pctAxis(maxAbs)}</span>
          <span className="font-bold text-[var(--al-on-surface)]">0%</span>
          <span style={{ color: "var(--al-bullish)" }}>+{pctAxis(maxAbs)}</span>
        </div>
        <span className="text-right">1W move · breadth</span>
      </div>

      <div className="flex items-center justify-between px-1 text-[10px] font-mono tabular-nums text-[var(--al-on-surface-muted)] sm:hidden">
        <span style={{ color: "var(--al-bearish)" }}>−{pctAxis(maxAbs)}</span>
        <span className="font-bold text-[var(--al-on-surface)]">0% axis</span>
        <span style={{ color: "var(--al-bullish)" }}>+{pctAxis(maxAbs)}</span>
      </div>

      <div className="space-y-1.5">
        {rows.map(({ sector, momentum }, index) => {
          const val = momentum.value;
          const isPositive = val != null && val > 0;
          const isNegative = val != null && val < 0;
          const barWidthPct =
            val != null && val !== 0
              ? Math.max(4, Math.min(100, (Math.abs(val) / maxAbs) * 100))
              : 0;
          const { advancers, decliners, total } = sector.breadth;
          const moveTone = isPositive
            ? "var(--al-bullish)"
            : isNegative
              ? "var(--al-bearish)"
              : "var(--al-on-surface-muted)";

          return (
            <a
              key={sector.id}
              href={`#sector-${sector.id}`}
              className="al-row-interactive block rounded-xl border border-transparent px-2.5 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            >
              <div className="flex flex-col gap-2 sm:grid sm:grid-cols-[minmax(0,200px)_1fr_minmax(0,156px)] sm:items-center sm:gap-3">
                {/* Identity (+ mobile move readout) */}
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="w-4 shrink-0 font-mono text-[11px] font-bold tabular-nums"
                      style={{
                        color: index === 0 ? "var(--al-gold)" : "var(--al-on-surface-muted)",
                      }}
                    >
                      {formatInt(index + 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--al-on-surface)]">
                        {sector.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--al-on-surface-muted)]">
                        <span className="font-mono font-semibold">{sector.instrument.ticker}</span>
                        {momentum.source === "basket" ? (
                          <span className="rounded border border-[var(--al-outline)] px-1 text-[9px] uppercase tracking-wide">
                            basket
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Mobile-only right summary */}
                  <div className="shrink-0 text-right sm:hidden">
                    <div
                      className="font-mono text-sm font-bold tabular-nums"
                      style={{ color: moveTone }}
                    >
                      {pct(val)}
                    </div>
                    <div className="text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                      {total > 0 ? (
                        <>
                          <span style={{ color: "var(--al-bullish)" }}>{formatInt(advancers)} up</span>
                          {" / "}
                          <span style={{ color: "var(--al-bearish)" }}>{formatInt(decliners)} down</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                </div>

                {/* Centered zero-axis proportional bar */}
                <div
                  role="img"
                  aria-label={`${sector.name} (${sector.instrument.ticker}): ${pct(val)} 1-week change, ${formatInt(advancers)} up and ${formatInt(decliners)} down`}
                  className="relative flex h-3 w-full items-center overflow-hidden rounded-full"
                  style={{ background: "var(--al-bar-track)" }}
                >
                  <div className="flex h-full w-1/2 justify-end pr-px">
                    {isNegative ? (
                      <div
                        className="al-bar-fill-smooth h-full rounded-l-full"
                        style={{
                          width: `${barWidthPct}%`,
                          background:
                            "linear-gradient(270deg, var(--al-bearish), color-mix(in srgb, var(--al-bearish) 75%, #fb7185))",
                        }}
                      />
                    ) : null}
                  </div>
                  <span
                    aria-hidden
                    className="z-10 h-full w-[2px] shrink-0"
                    style={{ background: "color-mix(in srgb, var(--al-on-surface-muted) 45%, transparent)" }}
                  />
                  <div className="flex h-full w-1/2 justify-start pl-px">
                    {isPositive ? (
                      <div
                        className="al-bar-fill-smooth h-full rounded-r-full"
                        style={{
                          width: `${barWidthPct}%`,
                          background:
                            "linear-gradient(90deg, var(--al-bullish), color-mix(in srgb, var(--al-bullish) 75%, #34d399))",
                        }}
                      />
                    ) : null}
                  </div>
                </div>

                {/* Desktop right metrics */}
                <div className="hidden min-w-0 text-right sm:block">
                  <div
                    className="inline-flex items-center justify-end gap-1 font-mono text-sm font-bold tabular-nums"
                    style={{ color: moveTone }}
                  >
                    {isPositive ? (
                      <TrendingUp className="size-3.5 shrink-0" aria-hidden />
                    ) : isNegative ? (
                      <TrendingDown className="size-3.5 shrink-0" aria-hidden />
                    ) : null}
                    {pct(val)}
                  </div>
                  <div className="truncate text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                    {total > 0 ? (
                      <>
                        <span style={{ color: "var(--al-bullish)" }}>{formatInt(advancers)} up</span>
                        {" / "}
                        <span style={{ color: "var(--al-bearish)" }}>{formatInt(decliners)} down</span>
                      </>
                    ) : (
                      "no priced breadth"
                    )}
                  </div>
                </div>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}

function SectorPulseCard({
  sector,
  signalMap,
}: {
  sector: SectorRead;
  signalMap: Map<string, LiveSignalConsensus>;
}) {
  const { advancers, decliners, total } = sector.breadth;
  const momentum = sectorMomentum(sector);
  const accentColor =
    momentum.value != null && momentum.value > 0
      ? "var(--al-bullish)"
      : momentum.value != null && momentum.value < 0
        ? "var(--al-bearish)"
        : "var(--al-gold)";

  const deskTicker = sector.top_movers[0]?.ticker ?? sector.instrument.ticker;
  const advancingPct = total > 0 ? Math.round((advancers / total) * 100) : null;
  const advWidthPct = total > 0 ? (advancers / total) * 100 : 0;
  const decWidthPct = total > 0 ? (decliners / total) * 100 : 0;
  const flatCount = Math.max(0, total - advancers - decliners);
  const flatWidthPct = total > 0 ? (flatCount / total) * 100 : 0;

  const breadthTone =
    advancingPct == null
      ? "var(--al-on-surface-muted)"
      : advancingPct >= 55
        ? "var(--al-bullish)"
        : advancingPct <= 45
          ? "var(--al-bearish)"
          : "var(--al-gold)";

  const hasMovers = sector.top_movers.length > 0 || sector.bottom_movers.length > 0;
  const leader = sector.top_movers[0] ?? null;
  const laggard = sector.bottom_movers[0] ?? null;
  const canCompareLeaderLaggard = Boolean(
    leader &&
      laggard &&
      leader.ticker.trim().toUpperCase() !== laggard.ticker.trim().toUpperCase(),
  );

  return (
    <article
      id={`sector-${sector.id}`}
      className="al-glass relative flex min-w-0 flex-col justify-between overflow-hidden p-4 sm:p-5 space-y-4 scroll-mt-24"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{ background: accentColor }}
      />

      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-lg">{sector.name}</h3>
              <Pill variant="gray" className="shrink-0">
                {formatInt(sector.constituent_count)} names
              </Pill>
            </div>
            <p className="mt-0.5 truncate text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
              {sector.instrument.name} ·{" "}
              <span className="font-mono font-semibold">{sector.instrument.ticker}</span>
            </p>
          </div>
          <Link
            href={`/tickers?ticker=${encodeURIComponent(deskTicker)}`}
            aria-label={`Open Decision Desk for ${deskTicker}`}
            className="al-chip-btn shrink-0 whitespace-nowrap hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            style={{
              color: "var(--al-gold)",
              borderColor: "color-mix(in srgb, var(--al-gold) 40%, var(--al-outline))",
              background: "color-mix(in srgb, var(--al-gold) 8%, var(--al-surface-card))",
            }}
          >
            Open Desk →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <MetricChip
            className="min-w-0"
            label="Index / ETF · 1-week"
            value={<ChangeValue value={sector.instrument.change_1w_pct} />}
            sub={
              sector.instrument.price != null
                ? `level ${formatLevel(sector.instrument.price)}`
                : "the sector instrument"
            }
          />
          <MetricChip
            className="min-w-0"
            label="Cap-weighted basket · 1-week"
            value={<ChangeValue value={sector.cap_weighted_change_1w_pct} />}
            sub="weighted by market cap"
          />
          <MetricChip
            className="min-w-0"
            label="Breadth"
            value={
              total > 0
                ? `${formatInt(advancers)} up · ${formatInt(decliners)} down`
                : "—"
            }
            sub={`of ${formatInt(total)} priced names`}
          />
        </div>

        {/* Visual Breadth Ratio Bar */}
        <div
          className="rounded-xl border px-3 py-2.5 space-y-2"
          style={{
            borderColor: "var(--al-outline)",
            background: "color-mix(in srgb, var(--al-surface) 65%, transparent)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                Breadth ratio
              </span>
              {total > 0 ? (
                <span className="text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                  <strong style={{ color: "var(--al-bullish)" }}>{formatInt(advancers)}</strong> up /{" "}
                  <strong style={{ color: "var(--al-bearish)" }}>{formatInt(decliners)}</strong> down
                </span>
              ) : null}
            </div>
            <span
              className="font-mono text-xs font-bold tabular-nums"
              style={{ color: breadthTone }}
            >
              {advancingPct != null ? `${formatInt(advancingPct)}% Advancing` : "No breadth data"}
            </span>
          </div>

          <div
            role="img"
            aria-label={
              total > 0
                ? `Sector breadth: ${formatInt(advancers)} advancing (${formatInt(advancingPct ?? 0)}%), ${formatInt(decliners)} declining out of ${formatInt(total)} priced names`
                : "No breadth data available"
            }
            className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full"
            style={{ background: "var(--al-bar-track)" }}
          >
            {advWidthPct > 0 ? (
              <span
                className="al-bar-fill-smooth h-full first:rounded-l-full last:rounded-r-full"
                style={{ width: `${advWidthPct}%`, background: "var(--al-bullish)" }}
              />
            ) : null}
            {flatWidthPct > 0 ? (
              <span
                className="al-bar-fill-smooth h-full first:rounded-l-full last:rounded-r-full"
                style={{
                  width: `${flatWidthPct}%`,
                  background: "color-mix(in srgb, var(--al-on-surface-muted) 35%, transparent)",
                }}
              />
            ) : null}
            {decWidthPct > 0 ? (
              <span
                className="al-bar-fill-smooth h-full first:rounded-l-full last:rounded-r-full"
                style={{ width: `${decWidthPct}%`, background: "var(--al-bearish)" }}
              />
            ) : null}
          </div>
        </div>
      </div>

      {hasMovers ? (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              ...sector.top_movers.map((m) => ({ ...m, slot: "top" as const })),
              ...sector.bottom_movers.map((m) => ({ ...m, slot: "bot" as const })),
            ].map((m) => {
              const val = m.change_1w_pct;
              const isPositive = val != null && !Number.isNaN(val) && val > 0;
              const isNegative = val != null && !Number.isNaN(val) && val < 0;
              // Only paint red/down-arrow when the return is genuinely negative;
              // positive stocks sitting in the relative laggards slot use a calm muted-positive style.
              const isMutedPositiveLaggard = m.slot === "bot" && isPositive;
              const toneColor = isNegative
                ? "var(--al-bearish)"
                : isPositive
                  ? isMutedPositiveLaggard
                    ? "var(--al-on-surface-muted)"
                    : "var(--al-bullish)"
                  : "var(--al-on-surface-muted)";
              const borderColor = isNegative
                ? "color-mix(in srgb, var(--al-bearish) 30%, var(--al-outline))"
                : isPositive && !isMutedPositiveLaggard
                  ? "color-mix(in srgb, var(--al-bullish) 30%, var(--al-outline))"
                  : "var(--al-outline)";
              const background = isNegative
                ? "color-mix(in srgb, var(--al-bearish) 8%, var(--al-surface-card))"
                : isPositive && !isMutedPositiveLaggard
                  ? "color-mix(in srgb, var(--al-bullish) 8%, var(--al-surface-card))"
                  : "var(--al-surface-card)";
              const coverage = getSignalConsensus(signalMap, m.ticker);
              const polarity = isNegative ? "negative" : isPositive ? "positive" : "flat";

              return (
                <Link
                  key={`${m.slot}-${m.ticker}`}
                  href={`/tickers?ticker=${encodeURIComponent(m.ticker)}`}
                  data-polarity={polarity}
                  title={
                    coverage
                      ? `Open ${m.ticker} on the Decision Desk (${pct(val)} 1W) · ${m.ticker} · ${coverage.signal} consensus`
                      : `Open ${m.ticker} on the Decision Desk (${pct(val)} 1W)`
                  }
                  className="al-chip-btn px-2.5 py-1 font-mono tabular-nums hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                  style={{ color: toneColor, borderColor, background }}
                >
                  {coverage ? (
                    <LiveDeskDot ticker={m.ticker} consensus={coverage} />
                  ) : null}
                  <span className="font-bold text-foreground">{m.ticker}</span>
                  {isNegative ? (
                    <TrendingDown className="size-3 shrink-0" aria-hidden />
                  ) : isPositive ? (
                    <TrendingUp
                      className="size-3 shrink-0"
                      style={{ color: "var(--al-bullish)" }}
                      aria-hidden
                    />
                  ) : null}
                  <span>{pct(val)}</span>
                </Link>
              );
            })}
          </div>

          {canCompareLeaderLaggard && leader && laggard ? (
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5"
              style={{ borderColor: "var(--al-outline)" }}
            >
              <span
                className="min-w-0 truncate font-mono text-[11px]"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {leader.ticker} vs {laggard.ticker}
              </span>
              <Link
                href={`/tickers?ticker=${encodeURIComponent(leader.ticker)}&compare=${encodeURIComponent(laggard.ticker)}`}
                title={`Compare ${leader.ticker} vs ${laggard.ticker} in the Head-to-Head Compare Cockpit`}
                className="al-chip-btn max-w-full shrink-0 sm:whitespace-nowrap hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                style={{
                  color: "var(--al-gold)",
                  borderColor: "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
                  background: "color-mix(in srgb, var(--al-gold) 9%, var(--al-surface-card))",
                }}
              >
                <ArrowLeftRight className="size-3 shrink-0" aria-hidden />
                <span>Compare Leader vs Laggard →</span>
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function SectorPulse() {
  const { market } = useMarket();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["market-sectors", market],
    queryFn: () => fetchMarketSectors(market),
    staleTime: 5 * 60 * 1000,
  });

  const { data: liveSignals } = useQuery({
    queryKey: ["sectors", "live-signals", market],
    queryFn: () => fetchSignals({ market, page: 1, page_size: 40 }),
    staleTime: 60_000,
    retry: false,
  });

  const signalMap = useMemo(
    () => buildSignalConsensusMap(liveSignals?.items),
    [liveSignals?.items],
  );

  const sortedSectors = useMemo(() => {
    const raw = data?.sectors ?? [];
    return [...raw].sort((a, b) => {
      const ma = sectorMomentum(a).value;
      const mb = sectorMomentum(b).value;
      if (ma == null && mb == null) return a.name.localeCompare(b.name, "en-US");
      if (ma == null) return 1;
      if (mb == null) return -1;
      if (mb !== ma) return mb - ma;
      return a.name.localeCompare(b.name, "en-US");
    });
  }, [data?.sectors]);

  if (isError) {
    return (
      <ErrorState
        title="Failed to load sector data"
        detail={String(error)}
        onRetry={() => refetch()}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (sortedSectors.length === 0) {
    return <EmptyState title="No sectors configured for this market" />;
  }

  return (
    <div className="space-y-5">
      <SectorRotationLeaderboard sectors={sortedSectors} signalMap={signalMap} />
      <div className="grid gap-4 md:grid-cols-2">
        {sortedSectors.map((s) => (
          <SectorPulseCard key={s.id} sector={s} signalMap={signalMap} />
        ))}
      </div>
    </div>
  );
}

function ArchiveTab() {
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["reports", { page }],
    queryFn: () => fetchReports({ page, page_size: PAGE_SIZE }),
  });

  const total = data?.total ?? 0;
  const totalPages = total ? Math.ceil(total / PAGE_SIZE) : 1;

  if (isError) {
    return (
      <ErrorState
        title="Failed to load archive"
        detail={String(error)}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
        Legacy long-form sector essays kept for audit and historical context. New analysis
        lives on the Stocks desk as signal cards.
      </p>
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : total === 0 ? (
        <EmptyState
          title="No archived reports yet"
          detail="The current pipeline produces signal cards instead of long-form essays. This archive stays available for any legacy reports."
        />
      ) : (
        <section className="al-glass overflow-hidden p-2">
          <ReportTable reports={data?.items ?? []} />
        </section>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
          >
            ← Previous
          </button>
          <span className="text-sm text-muted-foreground tabular-nums">
            Page {formatInt(page)} of {formatInt(totalPages)}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}

export default function SectorsPage() {
  const { market } = useMarket();
  const [tab, setTab] = useState<"pulse" | "archive">("pulse");

  return (
    <div className="min-w-0 space-y-6">
      <HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />
      <header className="space-y-2">
        <div className="al-eyebrow">Sector research · {MARKET_LABELS[market].name}</div>
        <h1 className="text-3xl md:text-4xl">Sectors</h1>
        <p className="max-w-3xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          Each sector is read from a real instrument — a sector ETF or index — alongside a
          market-cap weighted aggregate of its largest names, so the number reflects the whole
          sector rather than a handful of tickers.
        </p>
      </header>

      <div role="tablist" aria-label="Sector views" className="inline-flex gap-1 rounded-full border border-border p-1 text-sm">
        <button
          role="tab"
          aria-selected={tab === "pulse"}
          onClick={() => setTab("pulse")}
          data-active={tab === "pulse"}
          className="al-chip-btn"
        >
          Sector pulse
        </button>
        <button
          role="tab"
          aria-selected={tab === "archive"}
          onClick={() => setTab("archive")}
          data-active={tab === "archive"}
          className="al-chip-btn"
        >
          Archive
        </button>
      </div>

      {tab === "pulse" ? <SectorPulse /> : <ArchiveTab />}
    </div>
  );
}
