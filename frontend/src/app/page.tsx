"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Brain,
  Compass,
  FileSearch,
  Flame,
  Globe,
  Layers,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";

import {
  fetchLatestSignal,
  fetchPerformance,
  fetchSignals,
  type PerformanceReport,
} from "@/lib/api";
import { stripCitationTags } from "@/lib/citations";
import { formatDateTime } from "@/lib/format";
import {
  marketForTicker,
  useMarket,
  type MarketId,
} from "@/lib/market-context";
import { cn } from "@/lib/utils";
import type { HorizonMap, Signal, SignalCard } from "@/types/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Pill, type PillVariant, Term } from "@/components/primitives";
import { HorizonBadges } from "@/components/HorizonCalls";
import {
  CatalystRiskBalance,
  ConvictionPips,
  SignalCompassGauge,
} from "@/components/IntuitionSignals";

const STARTER_TICKERS: Record<MarketId, readonly string[]> = {
  us: ["NVDA", "MSFT", "LLY", "TSLA", "TSM", "AMD"],
  hk: ["0700.HK", "9988.HK", "1299.HK", "0005.HK", "3690.HK"],
};

const TICKER_DISPLAY_NAMES: Record<string, string> = {
  // US flagships
  NVDA: "NVIDIA",
  MSFT: "Microsoft",
  LLY: "Eli Lilly",
  TSLA: "Tesla",
  TSM: "TSMC",
  AMD: "AMD",
  AAPL: "Apple",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  GOOG: "Alphabet",
  META: "Meta",
  AVGO: "Broadcom",
  NFLX: "Netflix",
  JPM: "JPMorgan Chase",
  // HKEX flagships (bilingual English + Traditional Chinese)
  "0700.HK": "Tencent 騰訊",
  "9988.HK": "Alibaba 阿里巴巴",
  "1299.HK": "AIA 友邦",
  "0005.HK": "HSBC 滙豐",
  "3690.HK": "Meituan 美團",
  "9618.HK": "JD.com 京東",
  "1810.HK": "Xiaomi 小米",
  "1398.HK": "ICBC 工商銀行",
  "0388.HK": "HKEX 香港交易所",
  "0941.HK": "China Mobile 中國移動",
  "9999.HK": "NetEase 網易",
  "2318.HK": "Ping An 中國平安",
  "1211.HK": "BYD 比亞迪",
  "0981.HK": "SMIC 中芯國際",
  "9888.HK": "Baidu 百度",
};

function displayNameForTicker(ticker: string): string | null {
  return TICKER_DISPLAY_NAMES[ticker.trim().toUpperCase()] ?? null;
}

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "amber",
};

const SIGNAL_ACCENT_COLOR: Record<Signal, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-gold)",
};

const HUB_CARDS = [
  {
    icon: Compass,
    hub: "Desk",
    title: "Decision Desk & Watchlist",
    href: "/tickers",
    subLinks: [
      { label: "Watchlist", href: "/list" },
      { label: "Sectors", href: "/sectors" },
    ],
    description:
      "Run the 4-analyst debate board on any US or HKEX symbol, inspect the weighted House Verdict, and track sector breadth.",
    cta: "Open Desk",
  },
  {
    icon: FileSearch,
    hub: "Research",
    title: "Signals, Memos & Supply Chain",
    href: "/signals",
    subLinks: [
      { label: "Reports", href: "/reports" },
      { label: "Supply Chain", href: "/supply-chain" },
    ],
    description:
      "Browse grounded signal cards with clickable PageIndex filing citations, archived full reports, and upstream-downstream ripple graphs.",
    cta: "Open Research",
  },
  {
    icon: TrendingUp,
    hub: "Performance",
    title: "Directional Accuracy & Track Record",
    href: "/performance",
    subLinks: [{ label: "Track Record", href: "/accuracy" }],
    description:
      "Audit active directional hit rates, coverage, Wilson 95% intervals, and 5-trading-day outcomes vs SPY and Hang Seng.",
    cta: "Open Performance",
  },
  {
    icon: Users,
    hub: "Analysts",
    title: "Specialist Desks & Custom Skills",
    href: "/agents",
    subLinks: [],
    description:
      "Configure Supply Chain, Value, Momentum, and Risk desks or author custom skill-backed analysts for the next board run.",
    cta: "Manage Analysts",
  },
  {
    icon: Activity,
    hub: "System",
    title: "Telemetry, Spend & Model Settings",
    href: "/observability",
    subLinks: [
      { label: "Token Spend", href: "/spend" },
      { label: "Model Settings", href: "/settings" },
    ],
    description:
      "Inspect stage latency, Hybrid RAG + PageIndex hit quality, token spend, and browser-local BYO API model configuration.",
    cta: "Open System",
  },
] as const;

const ENGINE_PILLARS = [
  {
    icon: Layers,
    label: "Hybrid BM25+ & Vector RRF",
    detail: "Fuses exact ticker/CJK lexical search with dense semantic recall.",
  },
  {
    icon: BookOpen,
    label: "PageIndex Tree Retrieval",
    detail: "Navigates SEC 10-K/10-Q headings to exact section paths & page quotes.",
  },
  {
    icon: Brain,
    label: "Zero-Lookahead Agent Memory",
    detail: "Recalls prior theses & calibrated lessons strictly filtered by cutoff date.",
  },
  {
    icon: ShieldCheck,
    label: "Programmatic Verification",
    detail: "Deterministic numerical, structural quality, and citation grounding gates.",
  },
] as const;

interface TickerPulseSummary {
  ticker: string;
  cards: SignalCard[];
  deskCards: SignalCard[];
  leadCard: SignalCard;
  consensusSignal: Signal;
  bullish: number;
  neutral: number;
  bearish: number;
  deskCount: number;
  avgConviction: number | null;
  avgEvidencePct: number | null;
  thesisPreview: string;
  horizons: HorizonMap | null;
}

function normalizeSignal(raw: string | null | undefined): Signal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function confidenceToPct(value: number | null | undefined): number | null {
  if (value == null || Number.isNaN(value)) return null;
  const normalized = value <= 1 ? value * 100 : value <= 10 ? value * 10 : value;
  return Math.max(0, Math.min(Math.round(normalized), 100));
}

function formatHitPct(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

function formatSignedPct(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

function hasHorizonData(horizons: HorizonMap | null | undefined): boolean {
  if (!horizons) return false;
  return Boolean(horizons.short?.stance || horizons.medium?.stance || horizons.long?.stance);
}

function compareLeadPriority(a: SignalCard, b: SignalCard): number {
  const convA =
    a.conviction_stated !== false &&
    typeof a.conviction === "number" &&
    Number.isFinite(a.conviction)
      ? a.conviction
      : -1;
  const convB =
    b.conviction_stated !== false &&
    typeof b.conviction === "number" &&
    Number.isFinite(b.conviction)
      ? b.conviction
      : -1;
  if (convA !== convB) return convB - convA;

  const confA = confidenceToPct(a.confidence) ?? -1;
  const confB = confidenceToPct(b.confidence) ?? -1;
  if (confA !== confB) return confB - confA;

  const tA = Date.parse(a.created_at);
  const tB = Date.parse(b.created_at);
  if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
    return tB - tA;
  }
  return b.id - a.id;
}

function resolveConsensusSignal(bullish: number, neutral: number, bearish: number): Signal {
  if (bullish > bearish && bullish >= neutral) return "BULLISH";
  if (bearish > bullish && bearish >= neutral) return "BEARISH";
  return "NEUTRAL";
}

function formatCompactVoteLabel(bullish: number, neutral: number, bearish: number): string {
  const parts: string[] = [];
  if (bullish > 0) parts.push(`${bullish} Bull`);
  if (neutral > 0) parts.push(`${neutral} Hold`);
  if (bearish > 0) parts.push(`${bearish} Bear`);
  return parts.length > 0 ? parts.join(" · ") : "No votes";
}

function buildTickerPulseMap(items: SignalCard[] | undefined): Map<string, TickerPulseSummary> {
  const grouped = new Map<string, SignalCard[]>();
  for (const card of items ?? []) {
    const key = card.ticker.trim().toUpperCase();
    if (!key) continue;
    const bucket = grouped.get(key);
    if (bucket) {
      bucket.push(card);
    } else {
      grouped.set(key, [card]);
    }
  }

  const summaries = new Map<string, TickerPulseSummary>();

  for (const [ticker, rawCards] of grouped.entries()) {
    const sorted = [...rawCards].sort((a, b) => {
      const tA = Date.parse(a.created_at);
      const tB = Date.parse(b.created_at);
      if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
        return tB - tA;
      }
      return b.id - a.id;
    });

    // Keep the most recent card per specialist desk so repeated runs do not double-count votes.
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
    let convictionSum = 0;
    let convictionCount = 0;
    let evidenceSum = 0;
    let evidenceCount = 0;

    for (const card of deskCards) {
      const sig = normalizeSignal(card.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;

      if (
        card.conviction_stated !== false &&
        typeof card.conviction === "number" &&
        Number.isFinite(card.conviction)
      ) {
        convictionSum += card.conviction;
        convictionCount += 1;
      }

      const pct = confidenceToPct(card.confidence);
      if (pct != null) {
        evidenceSum += pct;
        evidenceCount += 1;
      }
    }

    const consensusSignal = resolveConsensusSignal(bullish, neutral, bearish);
    const matchingConsensus = deskCards.filter(
      (card) => normalizeSignal(card.signal) === consensusSignal,
    );
    const leadPool = matchingConsensus.length > 0 ? matchingConsensus : deskCards;
    const rankedLeadPool = [...leadPool].sort(compareLeadPriority);
    const leadCard = rankedLeadPool[0] ?? sorted[0];

    const avgConviction =
      convictionCount > 0 ? Math.round((convictionSum / convictionCount) * 10) / 10 : null;
    const avgEvidencePct =
      evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;

    const rawThesis =
      (leadCard.one_line?.trim() ? leadCard.one_line : null) ??
      rankedLeadPool.find((c) => c.one_line?.trim())?.one_line ??
      deskCards.find((c) => c.one_line?.trim())?.one_line ??
      "";
    const thesisPreview = stripCitationTags(rawThesis);
    const horizons =
      (hasHorizonData(leadCard.horizons) ? leadCard.horizons : null) ??
      rankedLeadPool.find((c) => hasHorizonData(c.horizons))?.horizons ??
      deskCards.find((c) => hasHorizonData(c.horizons))?.horizons ??
      null;

    summaries.set(ticker, {
      ticker,
      cards: sorted,
      deskCards,
      leadCard,
      consensusSignal,
      bullish,
      neutral,
      bearish,
      deskCount: deskCards.length,
      avgConviction,
      avgEvidencePct,
      thesisPreview,
      horizons,
    });
  }

  return summaries;
}

function VoteSplitBar({
  bullish,
  neutral,
  bearish,
  heightClass = "h-1",
}: {
  bullish: number;
  neutral: number;
  bearish: number;
  heightClass?: string;
}) {
  const total = bullish + neutral + bearish;
  const bullPct = total > 0 ? (bullish / total) * 100 : 0;
  const neutralPct = total > 0 ? (neutral / total) * 100 : 0;
  const bearPct = total > 0 ? (bearish / total) * 100 : 0;

  return (
    <div
      role="img"
      aria-label={`Specialist vote split: ${bullish} bullish, ${neutral} neutral, ${bearish} bearish`}
      className={cn(
        "flex w-full gap-0.5 overflow-hidden rounded-full bg-[var(--al-bar-track)]",
        heightClass,
      )}
    >
      {bullPct > 0 ? (
        <span
          className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
          style={{ width: `${bullPct}%`, background: "var(--al-bullish)" }}
        />
      ) : null}
      {neutralPct > 0 ? (
        <span
          className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
          style={{ width: `${neutralPct}%`, background: "var(--al-amber-bold)" }}
        />
      ) : null}
      {bearPct > 0 ? (
        <span
          className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
          style={{ width: `${bearPct}%`, background: "var(--al-bearish)" }}
        />
      ) : null}
    </div>
  );
}

function TrackRecordProofRibbon({
  perf,
  market,
}: {
  perf: PerformanceReport | undefined;
  market: MarketId;
}) {
  if (!perf) return null;
  const totalCalls = perf.counts.calls ?? 0;
  const scoredCalls = perf.counts.scored ?? 0;
  if (totalCalls === 0 && scoredCalls === 0) return null;

  const hasDirectionalHit = perf.directional_hit_rate != null;
  const hitLabel = hasDirectionalHit ? "Dir. Hit Rate" : "Overall Hit";
  const hitRate = hasDirectionalHit ? perf.directional_hit_rate : perf.hit_rate;
  const hitSub =
    hasDirectionalHit && perf.counts.directional_scored != null
      ? `${perf.counts.directional_correct ?? 0}/${perf.counts.directional_scored} active`
      : `${perf.counts.correct}/${scoredCalls} scored`;

  const excessLabel = market === "hk" ? "Excess vs ^HSI" : "Excess vs SPY";
  const excess = perf.avg_excess_followed_pct;
  const excessColor =
    excess == null
      ? "var(--al-on-surface)"
      : excess > 0
        ? "var(--al-bullish)"
        : excess < 0
          ? "var(--al-bearish)"
          : "var(--al-on-surface)";

  return (
    <Link
      href="/performance"
      aria-label={`Inspect live 5-day ${market === "hk" ? "HKEX" : "US"} track record`}
      className="group block rounded-2xl border border-[var(--al-outline)] bg-background/60 p-3 backdrop-blur-md transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:shadow-[var(--al-shadow-glass)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-block size-1.5 rounded-full"
            style={{ background: "var(--al-gold)" }}
            aria-hidden
          />
          <span className="al-eyebrow">
            Live 5d Track Record · {market === "hk" ? "HKEX" : "US"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!perf.meaningful ? (
            <span
              className="rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--al-on-surface-muted)]"
              title={`Treated as a stable edge once ${perf.meaningful_min} calls mature`}
            >
              building sample
            </span>
          ) : null}
          <span
            className="inline-flex items-center gap-0.5 text-[11px] font-semibold"
            style={{ color: "var(--al-gold)" }}
          >
            Audit
            <ArrowUpRight
              className="size-3 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-[var(--al-outline)]/80 bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
          <div className="whitespace-nowrap truncate text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
            {hitLabel}
          </div>
          <div
            className="mt-0.5 font-heading text-base font-extrabold tracking-tight tabular-nums"
            style={{
              color:
                hitRate != null && hitRate >= 0.55
                  ? "var(--al-bullish)"
                  : "var(--al-on-surface)",
            }}
          >
            {formatHitPct(hitRate)}
          </div>
          <div className="truncate text-[10px] text-[var(--al-on-surface-muted)] tabular-nums">
            {hitSub}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[var(--al-outline)]/80 bg-[var(--al-surface-card)] px-2.5 py-2 sm:px-3">
          <div className="whitespace-nowrap truncate text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
            Scored (5d)
          </div>
          <div className="mt-0.5 font-heading text-base font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {scoredCalls}
          </div>
          <div className="truncate text-[10px] text-[var(--al-on-surface-muted)] tabular-nums">
            {perf.counts.pending > 0
              ? `${perf.counts.pending} pending`
              : `${totalCalls} total logged`}
          </div>
        </div>

        <div className="col-span-2 min-w-0 rounded-xl border border-[var(--al-outline)]/80 bg-[var(--al-surface-card)] px-2.5 py-2 sm:col-span-1 sm:px-3">
          <div className="whitespace-nowrap truncate text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
            {excessLabel}
          </div>
          <div
            className="mt-0.5 font-heading text-base font-extrabold tracking-tight tabular-nums"
            style={{ color: excessColor }}
          >
            {formatSignedPct(excess)}
          </div>
          <div className="truncate text-[10px] text-[var(--al-on-surface-muted)]">
            {!perf.meaningful ? `building sample (<${perf.meaningful_min})` : "5-day close alpha"}
          </div>
        </div>
      </div>
    </Link>
  );
}

interface MarketBreadth {
  total: number;
  bullish: number;
  neutral: number;
  bearish: number;
  bullishPct: number;
}

function selectStrongestConsensus(
  summaries: TickerPulseSummary[],
): TickerPulseSummary | null {
  if (summaries.length === 0) return null;
  const directional = summaries.filter(
    (s) => s.consensusSignal === "BULLISH" || s.consensusSignal === "BEARISH",
  );
  const pool = directional.length > 0 ? directional : summaries;

  const alignedVotes = (s: TickerPulseSummary) =>
    s.consensusSignal === "BULLISH"
      ? s.bullish
      : s.consensusSignal === "BEARISH"
        ? s.bearish
        : s.neutral;
  const opposingVotes = (s: TickerPulseSummary) =>
    s.consensusSignal === "BULLISH"
      ? s.bearish
      : s.consensusSignal === "BEARISH"
        ? s.bullish
        : 0;

  return [...pool].sort((a, b) => {
    const alignedA = alignedVotes(a);
    const alignedB = alignedVotes(b);
    const netA = alignedA - opposingVotes(a);
    const netB = alignedB - opposingVotes(b);
    if (netA !== netB) return netB - netA;

    const ratioA = a.deskCount > 0 ? alignedA / a.deskCount : 0;
    const ratioB = b.deskCount > 0 ? alignedB / b.deskCount : 0;
    if (ratioA !== ratioB) return ratioB - ratioA;

    if (alignedA !== alignedB) return alignedB - alignedA;

    const convA = a.avgConviction ?? -1;
    const convB = b.avgConviction ?? -1;
    if (convA !== convB) return convB - convA;

    const evidA = a.avgEvidencePct ?? -1;
    const evidB = b.avgEvidencePct ?? -1;
    if (evidA !== evidB) return evidB - evidA;

    return a.ticker.localeCompare(b.ticker);
  })[0];
}

function selectHighestDebateTension(
  summaries: TickerPulseSummary[],
): TickerPulseSummary | null {
  const contested = summaries.filter((s) => s.bullish > 0 && s.bearish > 0);
  if (contested.length === 0) return null;

  return [...contested].sort((a, b) => {
    const minA = Math.min(a.bullish, a.bearish);
    const minB = Math.min(b.bullish, b.bearish);
    if (minA !== minB) return minB - minA;

    const activeDirA = a.bullish + a.bearish;
    const activeDirB = b.bullish + b.bearish;
    if (activeDirA !== activeDirB) return activeDirB - activeDirA;

    if (a.deskCount !== b.deskCount) return b.deskCount - a.deskCount;

    const spreadA = Math.abs(a.bullish - a.bearish);
    const spreadB = Math.abs(b.bullish - b.bearish);
    if (spreadA !== spreadB) return spreadA - spreadB;

    const convA = a.avgConviction ?? -1;
    const convB = b.avgConviction ?? -1;
    if (convA !== convB) return convB - convA;

    return a.ticker.localeCompare(b.ticker);
  })[0];
}

function computeMarketBreadth(summaries: TickerPulseSummary[]): MarketBreadth {
  let bullish = 0;
  let neutral = 0;
  let bearish = 0;
  for (const summary of summaries) {
    if (summary.consensusSignal === "BULLISH") bullish += 1;
    else if (summary.consensusSignal === "BEARISH") bearish += 1;
    else neutral += 1;
  }
  const total = summaries.length;
  return {
    total,
    bullish,
    neutral,
    bearish,
    bullishPct: total > 0 ? Math.round((bullish / total) * 100) : 0,
  };
}

function formatConsensusAgreement(summary: TickerPulseSummary): string {
  if (summary.consensusSignal === "BULLISH") {
    return `${summary.bullish}/${summary.deskCount} Bullish`;
  }
  if (summary.consensusSignal === "BEARISH") {
    return `${summary.bearish}/${summary.deskCount} Bearish`;
  }
  return `${summary.neutral}/${summary.deskCount} Neutral`;
}

function resolveComparePeer(
  ticker: string,
  activeMarketSummaries: TickerPulseSummary[],
  activeMarket: MarketId,
): string {
  const sym = ticker.trim().toUpperCase();
  const others = activeMarketSummaries.filter((s) => s.ticker !== sym);
  if (others.length > 0) {
    const idx = activeMarketSummaries.findIndex((s) => s.ticker === sym);
    if (idx >= 0) {
      const next =
        activeMarketSummaries[(idx + 1) % activeMarketSummaries.length];
      if (next && next.ticker !== sym) return next.ticker;
    }
    return others[0].ticker;
  }
  const crossFlagship = activeMarket === "us" ? "0700.HK" : "NVDA";
  if (crossFlagship !== sym) return crossFlagship;
  return activeMarket === "us" ? "MSFT" : "9988.HK";
}

function CrossMarketExecutiveDigest({
  allSummaries,
  usSummaries,
  hkSummaries,
  market,
  onSwitchMarket,
}: {
  allSummaries: TickerPulseSummary[];
  usSummaries: TickerPulseSummary[];
  hkSummaries: TickerPulseSummary[];
  market: MarketId;
  onSwitchMarket: (nextMarket: MarketId) => void;
}) {
  const topConsensus = useMemo(
    () => selectStrongestConsensus(allSummaries),
    [allSummaries],
  );
  const highestTension = useMemo(
    () => selectHighestDebateTension(allSummaries),
    [allSummaries],
  );
  const usBreadth = useMemo(
    () => computeMarketBreadth(usSummaries),
    [usSummaries],
  );
  const hkBreadth = useMemo(
    () => computeMarketBreadth(hkSummaries),
    [hkSummaries],
  );

  if (allSummaries.length === 0) return null;

  const consensusMarket = topConsensus
    ? marketForTicker(topConsensus.ticker)
    : null;
  const consensusDisplayName = topConsensus
    ? displayNameForTicker(topConsensus.ticker)
    : null;
  const consensusAgreement = topConsensus
    ? formatConsensusAgreement(topConsensus)
    : "";

  const tensionMarket = highestTension
    ? marketForTicker(highestTension.ticker)
    : null;
  const tensionDisplayName = highestTension
    ? displayNameForTicker(highestTension.ticker)
    : null;
  const tensionDirectionalTotal = highestTension
    ? highestTension.bullish + highestTension.bearish
    : 0;
  const tensionBullPct =
    highestTension && tensionDirectionalTotal > 0
      ? (highestTension.bullish / tensionDirectionalTotal) * 100
      : 50;
  const tensionBearPct =
    highestTension && tensionDirectionalTotal > 0
      ? (highestTension.bearish / tensionDirectionalTotal) * 100
      : 50;

  const nextMarket: MarketId = market === "us" ? "hk" : "us";

  return (
    <section
      aria-label="Cross-Market Executive Digest"
      className="min-w-0 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="inline-block size-2 shrink-0 rounded-full"
            style={{ background: "var(--al-gold)" }}
            aria-hidden
          />
          <span className="al-eyebrow truncate">
            Cross-Market Morning Brief · Executive Digest
          </span>
        </div>
        <span className="shrink-0 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
          {usBreadth.total} US · {hkBreadth.total} HKEX covered
        </span>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
        {/* Card 1: Strongest Consensus Call */}
        {topConsensus ? (
          <Link
            href={`/tickers?ticker=${encodeURIComponent(topConsensus.ticker)}`}
            onClick={() => {
              if (consensusMarket && consensusMarket !== market) {
                onSwitchMarket(consensusMarket);
              }
            }}
            aria-label={`Strongest Consensus Call: ${topConsensus.ticker} ${consensusAgreement}`}
            className="al-glass al-card-interactive group relative flex min-w-0 flex-col justify-between overflow-hidden p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
              style={{
                background: SIGNAL_ACCENT_COLOR[topConsensus.consensusSignal],
              }}
            />

            <div className="min-w-0 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Award
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                  <span className="al-eyebrow truncate">
                    Strongest Consensus
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-full border border-[var(--al-outline)] bg-background/60 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                    {consensusMarket === "hk" ? "HKEX" : "US"}
                  </span>
                  <ArrowUpRight
                    className="size-3.5 opacity-55 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                </div>
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-lg font-extrabold leading-tight tracking-tight text-[var(--al-on-surface)]">
                    {topConsensus.ticker}
                  </div>
                  {consensusDisplayName ? (
                    <div
                      title={consensusDisplayName}
                      className="mt-0.5 truncate text-xs font-medium text-[var(--al-on-surface-muted)]"
                    >
                      {consensusDisplayName}
                    </div>
                  ) : null}
                </div>
                <Pill
                  variant={SIGNAL_VARIANT[topConsensus.consensusSignal]}
                  className="shrink-0 uppercase tracking-wider"
                >
                  {topConsensus.consensusSignal}
                </Pill>
              </div>

              <div className="space-y-1.5">
                <VoteSplitBar
                  bullish={topConsensus.bullish}
                  neutral={topConsensus.neutral}
                  bearish={topConsensus.bearish}
                  heightClass="h-1.5"
                />
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs tabular-nums">
                  <span
                    className="font-bold"
                    style={{
                      color:
                        topConsensus.consensusSignal === "BULLISH"
                          ? "var(--al-green-fg)"
                          : topConsensus.consensusSignal === "BEARISH"
                            ? "var(--al-red-fg)"
                            : "var(--al-amber-fg)",
                    }}
                  >
                    {consensusAgreement}
                  </span>
                  <span className="font-semibold text-[var(--al-on-surface)]">
                    {topConsensus.avgConviction != null
                      ? `${topConsensus.avgConviction.toFixed(1)}/5 conv`
                      : topConsensus.avgEvidencePct != null
                        ? `${topConsensus.avgEvidencePct}% evid.`
                        : `${topConsensus.deskCount} desks`}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
              <span
                className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold"
                style={{ color: "var(--al-gold)" }}
              >
                Open Desk →
              </span>
              {consensusMarket && consensusMarket !== market ? (
                <span className="truncate text-[10px] font-medium text-[var(--al-on-surface-muted)]">
                  Switches to {consensusMarket === "hk" ? "HKEX" : "US"}
                </span>
              ) : topConsensus.avgEvidencePct != null ? (
                <span className="shrink-0 text-[10px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
                  {topConsensus.avgEvidencePct}% avg evid.
                </span>
              ) : null}
            </div>
          </Link>
        ) : null}

        {/* Card 2: Highest Debate Tension */}
        {highestTension ? (
          <Link
            href={`/tickers?ticker=${encodeURIComponent(highestTension.ticker)}`}
            onClick={() => {
              if (tensionMarket && tensionMarket !== market) {
                onSwitchMarket(tensionMarket);
              }
            }}
            aria-label={`Highest Debate Tension: ${highestTension.ticker} ${highestTension.bullish} Bull vs ${highestTension.bearish} Bear`}
            className="al-glass al-card-interactive group relative flex min-w-0 flex-col justify-between overflow-hidden p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
              style={{
                background:
                  "linear-gradient(90deg, var(--al-bullish) 0%, var(--al-bullish) 48%, var(--al-bearish) 52%, var(--al-bearish) 100%)",
              }}
            />

            <div className="min-w-0 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Flame
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-amber-bold)" }}
                    aria-hidden
                  />
                  <span className="al-eyebrow truncate">
                    Highest Debate Tension
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-full border border-[var(--al-outline)] bg-background/60 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                    {tensionMarket === "hk" ? "HKEX" : "US"}
                  </span>
                  <ArrowUpRight
                    className="size-3.5 opacity-55 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                </div>
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-lg font-extrabold leading-tight tracking-tight text-[var(--al-on-surface)]">
                    {highestTension.ticker}
                  </div>
                  {tensionDisplayName ? (
                    <div
                      title={tensionDisplayName}
                      className="mt-0.5 truncate text-xs font-medium text-[var(--al-on-surface-muted)]"
                    >
                      {tensionDisplayName}
                    </div>
                  ) : null}
                </div>
                <Pill
                  variant="amber"
                  className="shrink-0 uppercase tracking-wider"
                >
                  {highestTension.bullish === highestTension.bearish
                    ? "Split Debate"
                    : "Active Clash"}
                </Pill>
              </div>

              <div className="space-y-1.5">
                <div
                  role="img"
                  aria-label={`Bull versus Bear debate bar: ${highestTension.bullish} bullish versus ${highestTension.bearish} bearish`}
                  className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                >
                  <span
                    className="h-full rounded-l-full transition-all duration-300"
                    style={{
                      width: `${tensionBullPct}%`,
                      background: "var(--al-bullish)",
                    }}
                  />
                  <span
                    className="h-full rounded-r-full transition-all duration-300"
                    style={{
                      width: `${tensionBearPct}%`,
                      background: "var(--al-bearish)",
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs tabular-nums">
                  <span className="font-bold text-[var(--al-on-surface)]">
                    {highestTension.bullish} Bull vs {highestTension.bearish}{" "}
                    Bear
                  </span>
                  <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                    {highestTension.neutral > 0
                      ? `+${highestTension.neutral} Hold`
                      : `${highestTension.deskCount} desks`}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
              <span
                className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold"
                style={{ color: "var(--al-gold)" }}
              >
                Inspect Debate →
              </span>
              {tensionMarket && tensionMarket !== market ? (
                <span className="truncate text-[10px] font-medium text-[var(--al-on-surface-muted)]">
                  Switches to {tensionMarket === "hk" ? "HKEX" : "US"}
                </span>
              ) : (
                <span className="shrink-0 text-[10px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
                  Bull vs Bear clash
                </span>
              )}
            </div>
          </Link>
        ) : (
          <div className="al-glass relative flex min-w-0 flex-col justify-between overflow-hidden p-4">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
              style={{ background: "var(--al-outline)" }}
            />
            <div className="min-w-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Flame
                    className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
                    aria-hidden
                  />
                  <span className="al-eyebrow truncate">
                    Highest Debate Tension
                  </span>
                </div>
                <Pill variant="gray" className="shrink-0">
                  aligned
                </Pill>
              </div>
              <div className="text-sm font-bold text-[var(--al-on-surface)]">
                No Bull vs Bear split
              </div>
              <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
                Covered tickers currently share a unified directional stance
                across specialist desks.
              </p>
            </div>
            <div className="mt-3 border-t border-border/60 pt-2.5">
              <Link
                href="/tickers"
                className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline"
                style={{ color: "var(--al-gold)" }}
              >
                Open Decision Desk →
              </Link>
            </div>
          </div>
        )}

        {/* Card 3: Cross-Market Breadth Pulse (US vs HKEX) */}
        <div className="al-glass relative flex min-w-0 flex-col justify-between overflow-hidden p-4">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
            style={{
              background:
                "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
            }}
          />

          <div className="min-w-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Globe
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span className="al-eyebrow truncate">
                  Cross-Market Breadth
                </span>
              </div>
              <span
                className="shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                style={{
                  borderColor:
                    "color-mix(in srgb, var(--al-gold) 40%, var(--al-outline))",
                  background:
                    "color-mix(in srgb, var(--al-gold) 10%, transparent)",
                  color: "var(--al-gold)",
                }}
              >
                {market === "hk" ? "HKEX Active" : "US Active"}
              </span>
            </div>

            <div className="grid min-w-0 grid-cols-2 gap-2">
              {/* US Breadth */}
              <div
                className={cn(
                  "min-w-0 space-y-1.5 rounded-xl border px-2.5 py-2 transition-colors",
                  market === "us"
                    ? "border-[var(--al-gold)]/55 bg-[var(--al-surface-elevated)]"
                    : "border-[var(--al-outline)]/80 bg-background/50",
                )}
              >
                <div className="text-[11px] font-bold leading-snug tabular-nums text-[var(--al-on-surface)]">
                  US · {usBreadth.bullish}/{usBreadth.total} Bullish
                </div>
                <VoteSplitBar
                  bullish={usBreadth.bullish}
                  neutral={usBreadth.neutral}
                  bearish={usBreadth.bearish}
                  heightClass="h-1.5"
                />
                <div className="truncate text-[10px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
                  {usBreadth.total > 0
                    ? `${usBreadth.bullishPct}% bull · ${usBreadth.total} covered`
                    : "No US signals"}
                </div>
              </div>

              {/* HKEX Breadth */}
              <div
                className={cn(
                  "min-w-0 space-y-1.5 rounded-xl border px-2.5 py-2 transition-colors",
                  market === "hk"
                    ? "border-[var(--al-gold)]/55 bg-[var(--al-surface-elevated)]"
                    : "border-[var(--al-outline)]/80 bg-background/50",
                )}
              >
                <div className="text-[11px] font-bold leading-snug tabular-nums text-[var(--al-on-surface)]">
                  HKEX · {hkBreadth.bullish}/{hkBreadth.total} Bullish
                </div>
                <VoteSplitBar
                  bullish={hkBreadth.bullish}
                  neutral={hkBreadth.neutral}
                  bearish={hkBreadth.bearish}
                  heightClass="h-1.5"
                />
                <div className="truncate text-[10px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
                  {hkBreadth.total > 0
                    ? `${hkBreadth.bullishPct}% bull · ${hkBreadth.total} covered`
                    : "No HKEX signals"}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
            <span className="truncate text-[10px] font-medium tabular-nums text-[var(--al-on-surface-muted)]">
              US vs HKEX pulse
            </span>
            <button
              type="button"
              onClick={() => onSwitchMarket(nextMarket)}
              className="al-chip-btn shrink-0 whitespace-nowrap border-[var(--al-gold)]/45 px-2.5 py-1 text-[11px] font-semibold text-[var(--al-on-surface)] hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            >
              {market === "us" ? "Switch to HK →" : "Switch to US →"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function PulseTile({
  summary,
  comparePeer,
  selected,
  onSelect,
}: {
  summary: TickerPulseSummary;
  comparePeer: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const voteLabel = formatCompactVoteLabel(
    summary.bullish,
    summary.neutral,
    summary.bearish,
  );
  const displayName = displayNameForTicker(summary.ticker);
  const showHorizons = hasHorizonData(summary.horizons);

  return (
    <div
      className={cn(
        "group relative flex w-full min-w-0 flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-150",
        selected
          ? "border-[var(--al-gold)] bg-[var(--al-surface-elevated)] ring-2 ring-[var(--al-gold)]/35 shadow-[var(--al-shadow-gold)]"
          : "border-[var(--al-outline)] bg-[var(--al-surface-card)] hover:-translate-y-0.5 hover:border-[var(--al-gold)]/50 hover:shadow-[var(--al-shadow-glass)]",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className="w-full min-w-0 flex-1 cursor-pointer rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              {selected ? (
                <span
                  className="inline-block size-2 shrink-0 rounded-full"
                  style={{ background: "var(--al-gold)" }}
                  aria-hidden
                />
              ) : null}
              <span className="truncate font-mono text-base font-extrabold leading-tight tracking-tight text-[var(--al-on-surface)]">
                {summary.ticker}
              </span>
            </div>
            {displayName ? (
              <div
                title={displayName}
                className="mt-0.5 truncate text-[11px] font-medium leading-4 text-[var(--al-on-surface-muted)]"
              >
                {displayName}
              </div>
            ) : null}
          </div>
          <Pill
            variant={SIGNAL_VARIANT[summary.consensusSignal]}
            className="shrink-0 uppercase tracking-wider"
          >
            {summary.consensusSignal}
          </Pill>
        </div>

        {/* 4px segmented specialist vote bar */}
        <div className="mt-2.5 space-y-1.5">
          <VoteSplitBar
            bullish={summary.bullish}
            neutral={summary.neutral}
            bearish={summary.bearish}
            heightClass="h-1"
          />
          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
            <span className="truncate font-medium">{voteLabel}</span>
            <span className="shrink-0 font-semibold text-[var(--al-on-surface)]">
              {summary.avgEvidencePct != null ? `${summary.avgEvidencePct}% evid.` : "—"}
            </span>
          </div>
        </div>

        <p className="mt-2 line-clamp-1 text-xs leading-5 text-[var(--al-on-surface-muted)]">
          {summary.thesisPreview || "Verified desk signal ready to inspect."}
        </p>

        <div className="mt-2.5 flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <ConvictionPips
              conviction={summary.avgConviction}
              stated={summary.avgConviction != null}
              signal={summary.consensusSignal}
              size="sm"
              showLabel={false}
            />
            {showHorizons ? (
              <>
                <span className="h-3 w-px shrink-0 bg-border/80" aria-hidden />
                <HorizonBadges horizons={summary.horizons} />
              </>
            ) : null}
          </div>
          <span
            className="shrink-0 whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider transition-colors"
            style={{
              color: selected ? "var(--al-gold)" : "var(--al-on-surface-muted)",
            }}
          >
            {selected ? "Inspecting" : `${summary.deskCount} ${summary.deskCount === 1 ? "desk" : "desks"}`}
          </span>
        </div>
      </button>

      {/* Quick Action Footer: Open Desk & One-Click Compare */}
      <div className="mt-2.5 flex w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t border-border/60 pt-2">
        <Link
          href={`/tickers?ticker=${encodeURIComponent(summary.ticker)}`}
          aria-label={`Open Desk for ${summary.ticker}`}
          className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap rounded text-[11px] font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
          style={{ color: "var(--al-gold)" }}
        >
          Open Desk →
        </Link>
        <Link
          href={`/tickers?ticker=${encodeURIComponent(summary.ticker)}&compare=${encodeURIComponent(comparePeer)}`}
          aria-label={`Compare ${summary.ticker} with ${comparePeer}`}
          title={`Compare ${summary.ticker} vs ${comparePeer}`}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-background/60 px-2 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-background/40"
        >
          <Scale className="size-3 shrink-0" aria-hidden />
          <span>Compare</span>
        </Link>
      </div>
    </div>
  );
}

function LiveSignalPreview({
  card,
  summary,
  ticker,
}: {
  card: SignalCard | null;
  summary: TickerPulseSummary | null;
  ticker: string;
}) {
  if (!card) {
    return (
      <div className="al-glass flex flex-col justify-between p-5">
        <div>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="al-eyebrow">Latest signal · {ticker}</div>
              <h2 className="mt-1 text-lg">Ready for first coverage</h2>
            </div>
            <Pill variant="gray">standby</Pill>
          </div>
          <p
            className="mt-3 text-sm leading-6"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Run a multi-analyst board or seed demo data to preview a live{" "}
            <Term name="signal card">signal card</Term> with verified PageIndex citations right
            here.
          </p>
        </div>
        <div className="mt-4">
          <Link
            href={`/tickers?ticker=${encodeURIComponent(ticker)}`}
            className={cn(
              buttonVariants({ size: "default" }),
              "al-gold-gradient rounded-full px-4 font-semibold",
            )}
          >
            <Sparkles data-icon="inline-start" className="size-4" aria-hidden />
            Analyze {ticker}
          </Link>
        </div>
      </div>
    );
  }

  const cardSignal = normalizeSignal(card.signal);
  const consensusSignal = summary?.consensusSignal ?? cardSignal;
  const bullish = summary?.bullish ?? (cardSignal === "BULLISH" ? 1 : 0);
  const neutral = summary?.neutral ?? (cardSignal === "NEUTRAL" ? 1 : 0);
  const bearish = summary?.bearish ?? (cardSignal === "BEARISH" ? 1 : 0);
  const deskCount = summary?.deskCount ?? 1;

  const cardEvidencePct = confidenceToPct(card.confidence);
  const avgEvidencePct = summary?.avgEvidencePct ?? cardEvidencePct;
  const avgConviction =
    summary?.avgConviction ??
    (card.conviction_stated === false ? null : card.conviction);

  const featuredHorizons =
    (hasHorizonData(card.horizons) ? card.horizons : null) ?? summary?.horizons ?? null;
  const sourceCount = card.sources?.length ?? 0;

  const consensusFallbackCards =
    summary?.deskCards.filter((c) => normalizeSignal(c.signal) === consensusSignal) ?? [];
  const fallbackPool =
    consensusFallbackCards.length > 0 ? consensusFallbackCards : (summary?.deskCards ?? []);

  const rawCatalyst =
    (card.key_catalyst?.trim() ? card.key_catalyst : null) ??
    fallbackPool.find((c) => c.key_catalyst?.trim())?.key_catalyst ??
    summary?.deskCards.find((c) => c.key_catalyst?.trim())?.key_catalyst ??
    null;
  const rawRisk =
    (card.key_risk?.trim() ? card.key_risk : null) ??
    fallbackPool.find((c) => c.key_risk?.trim())?.key_risk ??
    summary?.deskCards.find((c) => c.key_risk?.trim())?.key_risk ??
    null;
  const cleanCatalyst = stripCitationTags(rawCatalyst) || null;
  const cleanRisk = stripCitationTags(rawRisk) || null;
  const cleanThesis = stripCitationTags(card.one_line);
  const featuredDisplayName = displayNameForTicker(card.ticker);

  return (
    <article
      aria-label={`Featured intuition for ${card.ticker}`}
      className="al-glass relative flex min-w-0 flex-col justify-between overflow-hidden p-5"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{ background: SIGNAL_ACCENT_COLOR[consensusSignal] }}
      />

      <div>
        {/* Consensus Summary Header + SignalCompassGauge */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="al-eyebrow">
                Featured intuition · {deskCount}{" "}
                {deskCount === 1 ? "desk" : "desks"}
              </span>
              {card.created_at ? (
                <span className="text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                  · {formatDateTime(card.created_at)}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-2xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
                {card.ticker}
              </h2>
              {featuredDisplayName ? (
                <span className="truncate text-sm font-medium text-[var(--al-on-surface-muted)]">
                  · {featuredDisplayName}
                </span>
              ) : null}
              <Pill
                variant={SIGNAL_VARIANT[consensusSignal]}
                className="uppercase tracking-wider"
              >
                {consensusSignal}
              </Pill>
              {card.validation_score ? (
                <Pill
                  variant={
                    card.validation_score.toUpperCase().includes("PASS")
                      ? "green"
                      : "amber"
                  }
                >
                  {card.validation_score.toLowerCase()}
                </Pill>
              ) : null}
              <HorizonBadges horizons={featuredHorizons} />
            </div>

            {/* Specialist Vote Split */}
            <div className="space-y-1.5 rounded-xl border border-border/70 bg-background/50 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-medium text-[var(--al-on-surface)] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="inline-block size-2 rounded-full"
                      style={{ background: "var(--al-bullish)" }}
                      aria-hidden
                    />
                    <strong>{bullish}</strong>
                    <span className="text-[var(--al-on-surface-muted)]">Bullish</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="inline-block size-2 rounded-full"
                      style={{ background: "var(--al-amber-bold)" }}
                      aria-hidden
                    />
                    <strong>{neutral}</strong>
                    <span className="text-[var(--al-on-surface-muted)]">Neutral</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="inline-block size-2 rounded-full"
                      style={{ background: "var(--al-bearish)" }}
                      aria-hidden
                    />
                    <strong>{bearish}</strong>
                    <span className="text-[var(--al-on-surface-muted)]">Bearish</span>
                  </span>
                </div>
                <span className="text-[11px] text-[var(--al-on-surface-muted)] tabular-nums">
                  across {deskCount} {deskCount === 1 ? "desk" : "desks"}
                </span>
              </div>
              <VoteSplitBar
                bullish={bullish}
                neutral={neutral}
                bearish={bearish}
                heightClass="h-1.5"
              />
            </div>
          </div>

          <SignalCompassGauge
            signal={consensusSignal}
            conviction={avgConviction}
            confidencePct={avgEvidencePct}
            compact
            className="shrink-0 self-start sm:self-center"
          />
        </div>

        {/* Clean Thesis */}
        {cleanThesis ? (
          <p className="mt-3.5 text-sm leading-6 text-[var(--al-on-surface)]">
            {cleanThesis}
          </p>
        ) : null}

        {/* Catalyst vs Invalidation Risk */}
        <CatalystRiskBalance
          catalyst={cleanCatalyst}
          risk={cleanRisk}
          catalystFallback="No primary catalyst extracted for this pass."
          riskFallback="No invalidation trigger recorded for this pass."
          compact
          className="mt-4"
        />

        {/* Compact Grounding Metadata Strip */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--al-on-surface-muted)]">
          <div className="inline-flex items-center gap-2">
            <span className="al-eyebrow">Lead Consensus Desk</span>
            <ConvictionPips
              conviction={card.conviction}
              stated={card.conviction_stated}
              signal={cardSignal}
              size="sm"
              showLabel
            />
          </div>
          <span className="tabular-nums">
            <strong className="text-[var(--al-on-surface)]">
              {avgEvidencePct != null ? `${avgEvidencePct}%` : "—"}
            </strong>{" "}
            avg evidence
          </span>
          <span className="tabular-nums">
            <strong className="text-[var(--al-on-surface)]">{sourceCount}</strong>{" "}
            {sourceCount === 1 ? "verified source" : "verified sources"}
          </span>
        </div>
      </div>

      {/* Dual Clean Action Footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-border/70 pt-3.5">
        <Link
          href={`/signals/${card.id}`}
          className={cn(
            buttonVariants({ size: "sm" }),
            "al-gold-gradient rounded-full px-4 font-semibold",
          )}
        >
          Inspect Full Signal Card
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>

        <Link
          href={`/tickers?ticker=${encodeURIComponent(card.ticker)}`}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "rounded-full px-3.5 font-semibold",
          )}
        >
          Open Decision Desk
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </article>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { market, setMarket } = useMarket();
  const [symbolInput, setSymbolInput] = useState("");
  const [selection, setSelection] = useState<{
    market: MarketId;
    ticker: string;
  } | null>(null);

  const previewTicker = market === "hk" ? "0700.HK" : "NVDA";
  const starterSymbols = STARTER_TICKERS[market];
  const marketBadgeLabel = market === "hk" ? "HKEX" : "US";

  const perfQuery = useQuery({
    queryKey: ["landing", "performance", market],
    queryFn: () => fetchPerformance({ market, source: "all", horizon: "5" }),
    retry: false,
    staleTime: 60_000,
  });

  const signalsQuery = useQuery({
    queryKey: ["landing", "signals", "all"],
    queryFn: () => fetchSignals({ page: 1, page_size: 80 }),
    retry: false,
    staleTime: 60_000,
  });

  const allGroupedByTicker = useMemo(
    () => buildTickerPulseMap(signalsQuery.data?.items),
    [signalsQuery.data?.items],
  );

  const { usSummaries, hkSummaries, allSummaries } = useMemo(() => {
    const us: TickerPulseSummary[] = [];
    const hk: TickerPulseSummary[] = [];
    for (const summary of allGroupedByTicker.values()) {
      if (marketForTicker(summary.ticker) === "hk") {
        hk.push(summary);
      } else {
        us.push(summary);
      }
    }
    return {
      usSummaries: us,
      hkSummaries: hk,
      allSummaries: [...us, ...hk],
    };
  }, [allGroupedByTicker]);

  const groupedByTicker = useMemo(() => {
    const map = new Map<string, TickerPulseSummary>();
    const activeList = market === "hk" ? hkSummaries : usSummaries;
    for (const summary of activeList) {
      map.set(summary.ticker, summary);
    }
    return map;
  }, [market, usSummaries, hkSummaries]);

  const pulseSummaries = useMemo(() => {
    const starterOrder = STARTER_TICKERS[market];
    const starterRank = new Map<string, number>(
      starterOrder.map((sym, idx) => [sym, idx]),
    );
    return Array.from(groupedByTicker.values()).sort((a, b) => {
      const rankA = starterRank.get(a.ticker);
      const rankB = starterRank.get(b.ticker);
      if (rankA != null && rankB != null) return rankA - rankB;
      if (rankA != null) return -1;
      if (rankB != null) return 1;
      return a.ticker.localeCompare(b.ticker);
    });
  }, [groupedByTicker, market]);
  const visiblePulseSummaries = pulseSummaries.slice(0, 8);
  const pulseGridCols =
    visiblePulseSummaries.length <= 2
      ? "sm:grid-cols-2"
      : visiblePulseSummaries.length === 3
        ? "sm:grid-cols-2 lg:grid-cols-3"
        : "sm:grid-cols-2 lg:grid-cols-4";
  const firstTicker = pulseSummaries[0]?.ticker ?? null;

  const selectedTicker = selection?.market === market ? selection.ticker : null;
  const activeTicker =
    selectedTicker && groupedByTicker.has(selectedTicker)
      ? selectedTicker
      : (firstTicker ?? previewTicker);
  const activeSummary = groupedByTicker.get(activeTicker) ?? null;

  const fallbackLatest = useQuery({
    queryKey: ["landing", "demo-signal", activeTicker],
    queryFn: () => fetchLatestSignal(activeTicker),
    enabled: !activeSummary && !signalsQuery.isLoading,
    retry: false,
    staleTime: 60_000,
  });

  const featuredCard = activeSummary?.leadCard ?? fallbackLatest.data ?? null;
  const isPreviewLoading =
    signalsQuery.isLoading || (!activeSummary && fallbackLatest.isLoading);

  function handleTickerJump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = symbolInput.trim().toUpperCase().replace(/\s+/g, "");
    if (!cleaned) return;
    setMarket(marketForTicker(cleaned));
    router.push(`/tickers?ticker=${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="min-w-0 space-y-7 sm:space-y-8">
      {/* Executive Command Header + Track-Record Proof Ribbon + Instant Ticker Jump */}
      <section className="al-glass relative overflow-hidden p-5 sm:p-6 md:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
          }}
        />
        <div className="grid gap-6 lg:grid-cols-[1.25fr_0.95fr] lg:items-end">
          <div className="min-w-0 space-y-4">
            <div
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 35%, var(--al-outline))",
                background: "color-mix(in srgb, var(--al-gold) 8%, transparent)",
                color: "var(--al-gold)",
              }}
            >
              <Sparkles className="size-3.5 shrink-0" aria-hidden />
              <span>Multi-Analyst Research Desk · US &amp; HKEX</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
              Institutional equity debate — with every citation verified.
            </h1>

            <p
              className="max-w-2xl text-sm leading-6 md:text-base"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Four specialist AI desks debate each stock using Hybrid RAG, hierarchical
              PageIndex filing retrieval, and zero-lookahead memory, then grade every
              directional call against 5-trading-day closes.
            </p>

            {/* Live Track-Record Proof Ribbon (quietly hidden when offline or 0 calls) */}
            <TrackRecordProofRibbon perf={perfQuery.data} market={market} />
          </div>

          {/* Instant ticker jump bar */}
          <div className="min-w-0 space-y-3 rounded-2xl border border-border/80 bg-background/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="al-eyebrow">Quick Desk Launch</span>
              <span
                className="text-[11px]"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Press{" "}
                <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                  ⌘K
                </kbd>{" "}
                anywhere
              </span>
            </div>

            <form onSubmit={handleTickerJump} className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2"
                  style={{ color: "var(--al-on-surface-muted)" }}
                  aria-hidden
                />
                <input
                  type="text"
                  value={symbolInput}
                  onChange={(e) => setSymbolInput(e.target.value)}
                  placeholder={
                    market === "hk"
                      ? "0700.HK, 9988.HK…"
                      : "NVDA, MSFT, LLY…"
                  }
                  aria-label="Jump to ticker symbol"
                  className="w-full rounded-xl border border-border bg-background py-2 pl-9 pr-3 font-mono text-sm placeholder:text-xs sm:placeholder:text-sm focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
                />
              </div>
              <Button type="submit" className="al-gold-gradient shrink-0 rounded-xl px-4">
                Analyze
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              {starterSymbols.map((sym) => (
                <Link
                  key={sym}
                  href={`/tickers?ticker=${encodeURIComponent(sym)}`}
                  title={displayNameForTicker(sym) ?? undefined}
                  className="al-chip-btn font-mono"
                >
                  {sym}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3-Card Cross-Market Morning Brief Executive Digest */}
      {!signalsQuery.isLoading && allSummaries.length > 0 ? (
        <CrossMarketExecutiveDigest
          allSummaries={allSummaries}
          usSummaries={usSummaries}
          hkSummaries={hkSummaries}
          market={market}
          onSwitchMarket={setMarket}
        />
      ) : null}

      {/* Interactive Live Market Pulse Strip */}
      <section aria-label={`Live Market Pulse for ${marketBadgeLabel}`} className="space-y-3.5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="inline-block size-2 rounded-full"
                style={{ background: "var(--al-bullish)" }}
                aria-hidden
              />
              <span className="al-eyebrow">Live Coverage · {marketBadgeLabel}</span>
              {pulseSummaries.length > 0 ? (
                <span className="rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                  {pulseSummaries.length}{" "}
                  {pulseSummaries.length === 1 ? "ticker" : "tickers"}
                </span>
              ) : null}
            </div>
            <h2 className="mt-1 text-xl">Live Market Pulse</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/tickers?ticker=${encodeURIComponent(activeTicker)}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "rounded-full font-semibold",
              )}
            >
              Open Decision Desk
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            {pulseSummaries.length > visiblePulseSummaries.length ? (
              <Link
                href="/signals"
                className="text-xs font-semibold hover:underline"
                style={{ color: "var(--al-gold)" }}
              >
                All signals →
              </Link>
            ) : null}
          </div>
        </div>

        {signalsQuery.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, idx) => (
              <Skeleton key={idx} className="h-36 rounded-2xl" />
            ))}
          </div>
        ) : visiblePulseSummaries.length > 0 ? (
          <div className={cn("grid gap-3", pulseGridCols)}>
            {visiblePulseSummaries.map((summary) => (
              <PulseTile
                key={summary.ticker}
                summary={summary}
                comparePeer={resolveComparePeer(
                  summary.ticker,
                  pulseSummaries,
                  market,
                )}
                selected={summary.ticker === activeTicker}
                onSelect={() =>
                  setSelection({ market, ticker: summary.ticker })
                }
              />
            ))}
          </div>
        ) : (
          <div className="al-glass flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--al-on-surface)]">
                Standby for {marketBadgeLabel} live pulse
              </div>
              <p className="mt-0.5 text-xs leading-5 text-[var(--al-on-surface-muted)]">
                No published {marketBadgeLabel} signals yet. Launch a 4-specialist board on{" "}
                <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                  {previewTicker}
                </span>{" "}
                or any starter symbol above to populate live consensus tiles.
              </p>
            </div>
            <Link
              href={`/tickers?ticker=${encodeURIComponent(previewTicker)}`}
              className={cn(
                buttonVariants({ size: "sm" }),
                "al-gold-gradient shrink-0 rounded-full px-4 font-semibold",
              )}
            >
              Launch {previewTicker}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        )}
      </section>

      {/* Featured Intuition Preview + Verification Architecture */}
      <section className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="min-w-0">
          {isPreviewLoading ? (
            <Skeleton className="h-72 rounded-2xl" />
          ) : (
            <LiveSignalPreview
              card={featuredCard}
              summary={activeSummary}
              ticker={activeTicker}
            />
          )}
        </div>

        <div className="al-glass flex min-w-0 flex-col justify-between p-5">
          <div>
            <div className="al-eyebrow">Verification stack</div>
            <h2 className="mt-1 text-lg">Built to be audited, not guessed</h2>
            <ul className="mt-4 space-y-3">
              {ENGINE_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <li key={pillar.label} className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-background/70"
                      style={{ color: "var(--al-gold)" }}
                    >
                      <Icon className="size-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--al-on-surface)]">
                        {pillar.label}
                      </div>
                      <p
                        className="text-xs leading-5"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {pillar.detail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-border/70 pt-3">
            <Link
              href="/performance"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "rounded-full",
              )}
            >
              View directional track record
            </Link>
            <Link
              href="/observability"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "rounded-full",
              )}
            >
              Inspect telemetry
            </Link>
          </div>
        </div>
      </section>

      {/* Streamlined 5-Hub Workspaces */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="al-eyebrow">Workspaces</div>
            <h2 className="mt-1 text-xl">Five focused hubs, zero clutter</h2>
          </div>
          <span
            className="text-xs"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Every sub-tool is grouped inside its hub navigation bar
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {HUB_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.href}
                className="al-glass al-card-interactive group flex min-w-0 flex-col justify-between p-5"
              >
                <Link href={card.href} className="block space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className="flex size-9 items-center justify-center rounded-xl border border-border bg-background/80 transition-colors group-hover:border-[var(--al-gold)]/45"
                      style={{ color: "var(--al-gold)" }}
                    >
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <ArrowUpRight
                      className="size-4 opacity-40 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden
                    />
                  </div>
                  <div className="al-eyebrow pt-1">{card.hub}</div>
                  <h3 className="text-base font-bold leading-snug text-[var(--al-on-surface)]">
                    {card.title}
                  </h3>
                  <p
                    className="text-sm leading-6"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {card.description}
                  </p>
                </Link>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t border-border/60 pt-3">
                  <Link
                    href={card.href}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold hover:underline"
                    style={{ color: "var(--al-gold)" }}
                  >
                    {card.cta}
                    <ArrowRight className="size-3" aria-hidden />
                  </Link>
                  {card.subLinks.length > 0 ? (
                    <div className="flex flex-nowrap items-center gap-1.5">
                      {card.subLinks.map((sub) => (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          className="whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-background/50 px-2 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-background/35"
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
