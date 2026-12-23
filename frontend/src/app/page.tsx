"use client";

import Link from "next/link";
import {
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Compass,
  Scale,
  Search,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";

import * as api from "@/lib/api";
import { stripCitationTags } from "@/lib/citations";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import { formatDateTime } from "@/lib/format";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  marketForTicker,
  useMarket,
  type MarketId,
} from "@/lib/market-context";
import { cn } from "@/lib/utils";
import type { Signal, SignalCard } from "@/types/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Pill, type PillVariant } from "@/components/primitives";
import { CommuteBriefPanel } from "@/components/CommuteBriefPanel";
import { DailyActionQueuePanel } from "@/components/DailyActionQueuePanel";
import { GuidedDemoLauncher } from "@/components/GuidedDemoLauncher";
import { InstantThesisPulseModal } from "@/components/InstantThesisPulseModal";
import { PinnedIdeasRibbon } from "@/components/PinnedIdeasRibbon";

const STARTER_TICKERS: Record<MarketId, readonly string[]> = {
  us: ["NVDA", "MSFT", "LLY"],
  hk: ["0700.HK", "9988.HK", "1299.HK"],
};

const TICKER_DISPLAY_NAMES: Record<string, string> = {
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
  ASML: "ASML",
  NFLX: "Netflix",
  JPM: "JPMorgan Chase",
  "0700.HK": "Tencent 騰訊",
  "9988.HK": "Alibaba 阿里巴巴",
  "1299.HK": "AIA 友邦",
  "0005.HK": "HSBC 滙豐",
  "3690.HK": "Meituan 美團",
  "9618.HK": "JD.com 京東",
  "1810.HK": "Xiaomi 小米",
  "1398.HK": "ICBC 工商銀行",
  "0388.HK": "HKEX 港交所",
  "0941.HK": "China Mobile 中移動",
  "9999.HK": "NetEase 網易",
  "2318.HK": "Ping An 中國平安",
  "1211.HK": "BYD 比亞迪",
  "0981.HK": "SMIC 中芯國際",
  "9888.HK": "Baidu 百度",
  "2020.HK": "ANTA 安踏",
  "0883.HK": "CNOOC 中海油",
  "0939.HK": "CCB 建設銀行",
  "3988.HK": "Bank of China 中國銀行",
  "0016.HK": "SHK Properties 新鴻基地產",
  "0001.HK": "CK Hutchison 長和",
};

function displayNameForTicker(ticker: string): string | null {
  const upper = ticker.trim().toUpperCase();
  if (TICKER_DISPLAY_NAMES[upper]) {
    return TICKER_DISPLAY_NAMES[upper];
  }
  const hkMatch = upper.match(/^(\d{1,4})\.HK$/);
  if (hkMatch) {
    const padded = `${hkMatch[1].padStart(4, "0")}.HK`;
    return TICKER_DISPLAY_NAMES[padded] ?? null;
  }
  return null;
}

/**
 * Calm editorial signal palette:
 * Subtle emerald/crimson reserved strictly for BULLISH / BEARISH directional signals;
 * NEUTRAL stays calm neutral slate.
 */
const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

interface TickerPulseSummary {
  ticker: string;
  deskCards: SignalCard[];
  leadCard: SignalCard;
  consensusSignal: Signal;
  bullish: number;
  neutral: number;
  bearish: number;
  deskCount: number;
  avgEvidencePct: number | null;
  thesisPreview: string;
  catalyst: string | null;
  risk: string | null;
  sourceCount: number;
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

function resolveConsensusSignal(
  bullish: number,
  neutral: number,
  bearish: number,
): Signal {
  if (bullish > bearish && bullish >= neutral) return "BULLISH";
  if (bearish > bullish && bearish >= neutral) return "BEARISH";
  return "NEUTRAL";
}

function formatCompactVoteLabel(
  bullish: number,
  neutral: number,
  bearish: number,
): string {
  const parts: string[] = [];
  if (bullish > 0) parts.push(`${bullish} Bull`);
  if (neutral > 0) parts.push(`${neutral} Hold`);
  if (bearish > 0) parts.push(`${bearish} Bear`);
  return parts.length > 0 ? parts.join(" · ") : "No votes";
}

function buildTickerPulseMap(
  items: SignalCard[] | undefined,
): Map<string, TickerPulseSummary> {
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
    let evidenceSum = 0;
    let evidenceCount = 0;

    for (const card of deskCards) {
      const sig = normalizeSignal(card.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;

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

    const avgEvidencePct =
      evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;

    const rawThesis =
      (leadCard.one_line?.trim() ? leadCard.one_line : null) ??
      rankedLeadPool.find((c) => c.one_line?.trim())?.one_line ??
      deskCards.find((c) => c.one_line?.trim())?.one_line ??
      "";
    const rawCatalyst =
      (leadCard.key_catalyst?.trim() ? leadCard.key_catalyst : null) ??
      rankedLeadPool.find((c) => c.key_catalyst?.trim())?.key_catalyst ??
      deskCards.find((c) => c.key_catalyst?.trim())?.key_catalyst ??
      null;
    const rawRisk =
      (leadCard.key_risk?.trim() ? leadCard.key_risk : null) ??
      rankedLeadPool.find((c) => c.key_risk?.trim())?.key_risk ??
      deskCards.find((c) => c.key_risk?.trim())?.key_risk ??
      null;

    summaries.set(ticker, {
      ticker,
      deskCards,
      leadCard,
      consensusSignal,
      bullish,
      neutral,
      bearish,
      deskCount: deskCards.length,
      avgEvidencePct,
      thesisPreview: stripCitationTags(rawThesis),
      catalyst: stripCitationTags(rawCatalyst) || null,
      risk: stripCitationTags(rawRisk) || null,
      sourceCount: leadCard.sources?.length ?? 0,
    });
  }

  return summaries;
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

function VoteSplitBar({
  bullish,
  neutral,
  bearish,
}: {
  bullish: number;
  neutral: number;
  bearish: number;
}) {
  const total = bullish + neutral + bearish;
  const bullPct = total > 0 ? (bullish / total) * 100 : 0;
  const neutralPct = total > 0 ? (neutral / total) * 100 : 0;
  const bearPct = total > 0 ? (bearish / total) * 100 : 0;

  return (
    <div
      role="img"
      aria-label={`Specialist vote split: ${bullish} bullish, ${neutral} neutral, ${bearish} bearish`}
      className="flex h-1 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--al-bar-track)]"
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
          style={{ width: `${neutralPct}%`, background: "var(--al-neutral)", opacity: 0.45 }}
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

function InsightPulseCard({
  summary,
  comparePeer,
  previewing,
  onTogglePreview,
  onQuickBrief,
}: {
  summary: TickerPulseSummary;
  comparePeer: string;
  previewing: boolean;
  onTogglePreview: () => void;
  onQuickBrief: () => void;
}) {
  const displayName = displayNameForTicker(summary.ticker);
  const voteLabel = formatCompactVoteLabel(
    summary.bullish,
    summary.neutral,
    summary.bearish,
  );
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  return (
    <article
      {...magneticCardProps}
      data-testid={`pulse-card-${summary.ticker}`}
      className={cn(
        "al-magnetic-card flex h-full min-w-0 flex-col justify-between rounded-2xl border p-4 transition-all duration-150",
        previewing
          ? "border-[var(--al-gold)] bg-[var(--al-surface-elevated)] ring-1 ring-[var(--al-gold)]/35 shadow-[var(--al-shadow-premium)]"
          : "border-[var(--al-outline)] bg-[var(--al-surface-card)] hover:border-[var(--al-gold)]/50 hover:shadow-[var(--al-shadow-premium)]",
      )}
    >
      <button
        type="button"
        onClick={onTogglePreview}
        aria-pressed={previewing}
        aria-label={`Preview ${summary.ticker} insight`}
        className="flex w-full min-w-0 flex-1 cursor-pointer flex-col items-stretch justify-start rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
      >
        <div className="flex w-full items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate font-mono text-base font-extrabold leading-tight tracking-tight text-[var(--al-on-surface)]">
              {summary.ticker}
            </div>
            {displayName ? (
              <div
                title={displayName}
                className="mt-0.5 truncate text-xs font-medium text-[var(--al-on-surface-muted)]"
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

        <div className="mt-3 w-full space-y-1.5">
          <VoteSplitBar
            bullish={summary.bullish}
            neutral={summary.neutral}
            bearish={summary.bearish}
          />
          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
            <span className="truncate font-medium">{voteLabel}</span>
            <span className="shrink-0 font-medium text-[var(--al-on-surface)]">
              {summary.avgEvidencePct != null
                ? `${summary.avgEvidencePct}% evid.`
                : `${summary.deskCount} desks`}
            </span>
          </div>
        </div>

        <p
          data-testid={`pulse-thesis-${summary.ticker}`}
          title={summary.thesisPreview || undefined}
          className="mt-2.5 w-full line-clamp-2 max-h-[2.5rem] overflow-hidden text-xs leading-5 text-[var(--al-on-surface-muted)] sm:min-h-[2.5rem]"
        >
          {summary.thesisPreview || "4-analyst consensus read ready to inspect."}
        </p>
      </button>

      <div className="mt-3.5 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-2.5">
        <Link
          href={`/tickers?ticker=${encodeURIComponent(summary.ticker)}`}
          aria-label={`Open insight for ${summary.ticker}`}
          className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap rounded text-xs font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
          style={{ color: "var(--al-gold)" }}
        >
          <span>Open Insight</span>
          <ArrowRight className="size-3 shrink-0" aria-hidden />
        </Link>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onQuickBrief}
            aria-label={`30s Read for ${summary.ticker}`}
            title={`Open 30-second instant brief for ${summary.ticker}`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)]/40 bg-[var(--al-gold-container)]/35 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
          >
            <Zap
              className="size-3 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
            <span>30s Read</span>
          </button>

          <Link
            href={`/tickers?ticker=${encodeURIComponent(summary.ticker)}&compare=${encodeURIComponent(comparePeer)}`}
            aria-label={`Compare ${summary.ticker} with ${comparePeer}`}
            title={`Compare ${summary.ticker} vs ${comparePeer}`}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-background/60 px-2.5 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
          >
            <Scale className="size-3 shrink-0" aria-hidden />
            <span>Compare</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

function CompactTickerPreview({
  summary,
  onClose,
}: {
  summary: TickerPulseSummary;
  onClose: () => void;
}) {
  const displayName = displayNameForTicker(summary.ticker);
  const lead = summary.leadCard;

  return (
    <article
      aria-label={`Quick preview for ${summary.ticker}`}
      data-testid="home-ticker-preview"
      className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="al-eyebrow">Quick Read</span>
            <span className="text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
              · {summary.deskCount} {summary.deskCount === 1 ? "desk" : "desks"}
              {lead.created_at ? ` · ${formatDateTime(lead.created_at)}` : ""}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-mono text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
              {summary.ticker}
            </h3>
            {displayName ? (
              <span className="text-sm font-medium text-[var(--al-on-surface-muted)]">
                {displayName}
              </span>
            ) : null}
            <Pill
              variant={SIGNAL_VARIANT[summary.consensusSignal]}
              className="uppercase tracking-wider"
            >
              {summary.consensusSignal}
            </Pill>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--al-outline)] text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      {summary.thesisPreview ? (
        <p className="text-sm leading-6 text-[var(--al-on-surface)]">
          {summary.thesisPreview}
        </p>
      ) : null}

      {(summary.catalyst || summary.risk) ? (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/65 p-3">
            <div className="al-eyebrow">Key Catalyst</div>
            <p className="mt-1 text-xs leading-5 text-[var(--al-on-surface)]">
              {summary.catalyst || "No primary catalyst recorded for this pass."}
            </p>
          </div>
          <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/65 p-3">
            <div className="al-eyebrow">Key Risk</div>
            <p className="mt-1 text-xs leading-5 text-[var(--al-on-surface)]">
              {summary.risk || "No invalidation risk recorded for this pass."}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--al-outline)]/70 pt-3">
        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-[var(--al-on-surface-muted)]">
          <span>{formatCompactVoteLabel(summary.bullish, summary.neutral, summary.bearish)}</span>
          {summary.avgEvidencePct != null ? (
            <span>· {summary.avgEvidencePct}% avg evidence</span>
          ) : null}
          {summary.sourceCount > 0 ? (
            <span>
              · {summary.sourceCount}{" "}
              {summary.sourceCount === 1 ? "source" : "sources"}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/signals/${lead.id}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "rounded-full px-3.5 text-xs font-semibold",
            )}
          >
            Read Signal Card
          </Link>
          <Link
            href={`/tickers?ticker=${encodeURIComponent(summary.ticker)}`}
            className={cn(
              buttonVariants({ size: "sm" }),
              "al-gold-gradient rounded-full px-4 text-xs font-semibold",
            )}
          >
            Open Full Dossier
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function HomePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { market, setMarket } = useMarket();
  const [symbolInput, setSymbolInput] = useState("");
  const [quickBriefTicker, setQuickBriefTicker] = useState<string | null>(null);
  const [quickBriefQueue, setQuickBriefQueue] = useState<string[]>([]);
  const [previewSelection, setPreviewSelection] = useState<{
    market: MarketId;
    ticker: string;
  } | null>(null);

  const {
    reviewedTickers,
    toggleReviewed: onToggleReviewed,
    clearReviewed: onClearReviewed,
  } = useCommuteReviewed();

  const starterSymbols = STARTER_TICKERS[market];
  const fallbackTicker = market === "hk" ? "0700.HK" : "NVDA";
  const marketBadgeLabel = market === "hk" ? "HKEX" : "US";

  const perfQuery = useQuery({
    queryKey: ["landing", "performance", market],
    queryFn: () =>
      api.fetchPerformance({ market, source: "all", horizon: "5" }),
    retry: false,
    staleTime: 60_000,
  });

  const signalsQuery = useQuery({
    queryKey: ["landing", "signals", "all"],
    queryFn: () => api.fetchSignals({ page: 1, page_size: 80 }),
    retry: false,
    staleTime: 60_000,
  });

  const watchlistQuery = useQuery({
    queryKey: ["landing", "watchlist"],
    queryFn: async () => {
      try {
        const items = await api.fetchWatchlist();
        return Array.isArray(items) ? items : [];
      } catch {
        return [];
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  const agentsQuery = useQuery({
    queryKey: ["landing", "agents"],
    queryFn: async () => {
      if (typeof api.fetchAgents !== "function") return [];
      try {
        const items = await api.fetchAgents();
        return Array.isArray(items) ? items : [];
      } catch {
        return [];
      }
    },
    retry: false,
    staleTime: 300_000,
  });

  const agentNames = useMemo(() => {
    const map = new Map<number, string>();
    for (const agent of agentsQuery.data ?? []) {
      map.set(agent.id, agent.name);
    }
    return map;
  }, [agentsQuery.data]);

  const watchlistTickers = useMemo(
    () => (watchlistQuery.data ?? []).map((item) => item.ticker),
    [watchlistQuery.data],
  );

  const allGroupedByTicker = useMemo(
    () => buildTickerPulseMap(signalsQuery.data?.items),
    [signalsQuery.data?.items],
  );

  const cardsByTicker = useMemo(() => {
    const map = new Map<string, SignalCard[]>();
    for (const [ticker, summary] of allGroupedByTicker.entries()) {
      map.set(ticker, summary.deskCards);
    }
    return map;
  }, [allGroupedByTicker]);

  const { usSummaries, hkSummaries } = useMemo(() => {
    const us: TickerPulseSummary[] = [];
    const hk: TickerPulseSummary[] = [];
    for (const summary of allGroupedByTicker.values()) {
      if (marketForTicker(summary.ticker) === "hk") {
        hk.push(summary);
      } else {
        us.push(summary);
      }
    }
    return { usSummaries: us, hkSummaries: hk };
  }, [allGroupedByTicker]);

  const pulseSummaries = useMemo(() => {
    const activeList = market === "hk" ? hkSummaries : usSummaries;
    const starterOrder = STARTER_TICKERS[market];
    const starterRank = new Map<string, number>(
      starterOrder.map((sym, idx) => [sym, idx]),
    );
    return [...activeList].sort((a, b) => {
      const rankA = starterRank.get(a.ticker);
      const rankB = starterRank.get(b.ticker);
      if (rankA != null && rankB != null) return rankA - rankB;
      if (rankA != null) return -1;
      if (rankB != null) return 1;
      return a.ticker.localeCompare(b.ticker);
    });
  }, [market, usSummaries, hkSummaries]);

  const visiblePulseSummaries = useMemo(
    () => pulseSummaries.slice(0, 3),
    [pulseSummaries],
  );

  const visiblePulseTickers = useMemo(
    () => visiblePulseSummaries.map((s) => s.ticker),
    [visiblePulseSummaries],
  );

  const previewSummary = useMemo(() => {
    if (!previewSelection || previewSelection.market !== market) return null;
    return (
      visiblePulseSummaries.find((s) => s.ticker === previewSelection.ticker) ??
      null
    );
  }, [previewSelection, market, visiblePulseSummaries]);

  const quickBriefSummary = useMemo(() => {
    if (!quickBriefTicker) return null;
    return allGroupedByTicker.get(quickBriefTicker) ?? null;
  }, [quickBriefTicker, allGroupedByTicker]);

  const liveTrackRecordStat = useMemo(() => {
    const perf = perfQuery.data;
    if (!perf) return null;
    const scored = perf.counts.scored ?? 0;
    if (scored <= 0) return null;
    const hasDir = perf.directional_hit_rate != null;
    const rate = hasDir ? perf.directional_hit_rate : perf.hit_rate;
    const sample =
      hasDir && perf.counts.directional_scored != null
        ? `${perf.counts.directional_correct ?? 0}/${perf.counts.directional_scored}`
        : `${perf.counts.correct}/${scored} scored`;
    return `Live ${marketBadgeLabel} 5d: ${formatHitPct(rate)} (${sample})`;
  }, [perfQuery.data, marketBadgeLabel]);

  function handleTickerJump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = symbolInput.trim().toUpperCase().replace(/\s+/g, "");
    if (!cleaned) return;
    setMarket(marketForTicker(cleaned));
    router.push(`/tickers?ticker=${encodeURIComponent(cleaned)}`);
  }

  function handleTogglePreview(ticker: string) {
    setPreviewSelection((prev) =>
      prev && prev.market === market && prev.ticker === ticker
        ? null
        : { market, ticker },
    );
  }

  function handleOpenQuickBrief(ticker: string, orderedTickers?: string[]) {
    const cleanTicker = ticker.trim().toUpperCase();
    if (!cleanTicker) return;
    playDeskSound("tick");
    const cleanQueue: string[] = [];
    const seen = new Set<string>();
    for (const item of orderedTickers ?? []) {
      const sym = item.trim().toUpperCase();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      cleanQueue.push(sym);
    }
    if (cleanQueue.length === 0) {
      cleanQueue.push(cleanTicker);
    } else if (!seen.has(cleanTicker)) {
      cleanQueue.unshift(cleanTicker);
    }
    setQuickBriefQueue(cleanQueue);
    setQuickBriefTicker(cleanTicker);
  }

  function handleCloseQuickBrief() {
    setQuickBriefTicker(null);
    setQuickBriefQueue([]);
  }

  return (
    <div className="min-w-0 space-y-8 sm:space-y-10">
      {/* Section 1 — Focused Hero ("One click to market insight.") */}
      <section
        aria-label="One click to market insight"
        className="relative overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-5 py-7 shadow-[var(--al-shadow-premium)] sm:px-8 sm:py-10"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
          }}
        />

        <div className="mx-auto max-w-2xl space-y-5 text-center">
          <div className="al-eyebrow">US &amp; HKEX Equity Research</div>

          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-4xl md:text-[2.75rem] md:leading-[1.1]">
            One click to market insight.
          </h1>

          <p className="mx-auto max-w-xl text-sm leading-6 text-[var(--al-on-surface-muted)] sm:text-base">
            Pick any stock for an instant 4-analyst consensus read — then
            generate a full, source-verified research dossier whenever you want
            to go deep.
          </p>

          {/* Prominent Search & Instant Launch Bar */}
          <form
            onSubmit={handleTickerJump}
            className="mx-auto flex max-w-xl flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                aria-hidden
              />
              <input
                type="text"
                value={symbolInput}
                onChange={(e) => setSymbolInput(e.target.value)}
                placeholder="NVDA, MSFT, 0700.HK…"
                aria-label="Enter ticker symbol for instant market insight"
                className="h-11 w-full rounded-xl border border-[var(--al-outline)] bg-background pl-10 pr-3.5 font-mono text-sm text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25 sm:h-12"
              />
            </div>
            <Button
              type="submit"
              className="al-gold-gradient h-11 shrink-0 rounded-xl px-5 font-semibold sm:h-12"
            >
              Get Insight →
            </Button>
          </form>

          {/* 1-Click Starter Stock Chips */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            <span className="text-xs font-medium text-[var(--al-on-surface-muted)]">
              1-click start:
            </span>
            {starterSymbols.map((sym) => {
              const name = displayNameForTicker(sym);
              return (
                <Link
                  key={sym}
                  href={`/tickers?ticker=${encodeURIComponent(sym)}`}
                  onClick={() => setMarket(marketForTicker(sym))}
                  title={name ? `Get insight for ${sym} (${name})` : `Get insight for ${sym}`}
                  className="al-chip-btn"
                >
                  <span className="font-mono font-bold text-[var(--al-on-surface)]">
                    {sym}
                  </span>
                  {name ? (
                    <span className="hidden text-[11px] font-normal text-[var(--al-on-surface-muted)] sm:inline">
                      {name}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>

          {/* Quiet 2-step workflow indicator (neutral slate) */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] font-medium text-[var(--al-on-surface-muted)]">
            <span className="rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/70 px-3 py-1">
              1. Instant 4-Desk Signal
            </span>
            <span aria-hidden className="hidden text-[var(--al-on-surface-muted)]/70 sm:inline">
              →
            </span>
            <span className="rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/70 px-3 py-1">
              2. Optional Full Dossier &amp; Proof
            </span>
          </div>
        </div>
      </section>

      {/* Section 2 — Ready-to-Read Market Insights (Clean 3-Card Pulse Grid) */}
      <section
        aria-label={`Ready-to-read market insights for ${marketBadgeLabel}`}
        className="min-w-0 space-y-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="al-eyebrow">Ready to read</div>
            <h2 className="mt-1 text-xl text-[var(--al-on-surface)]">
              Live Market Insights
            </h2>
          </div>

          {/* Integrated US / HKEX toggle (calm editorial styling) */}
          <div
            role="group"
            aria-label="Market coverage switch"
            className="inline-flex max-w-full self-start rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-1 sm:self-auto"
          >
            <button
              type="button"
              aria-pressed={market === "us"}
              onClick={() => {
                if (market !== "us") {
                  playDeskSound("tick");
                }
                setMarket("us");
              }}
              className={cn(
                "cursor-pointer whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                market === "us"
                  ? "bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-2xs ring-1 ring-[var(--al-outline)]"
                  : "text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
              )}
            >
              US · {usSummaries.length} covered
            </button>
            <button
              type="button"
              aria-pressed={market === "hk"}
              onClick={() => {
                if (market !== "hk") {
                  playDeskSound("tick");
                }
                setMarket("hk");
              }}
              className={cn(
                "cursor-pointer whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                market === "hk"
                  ? "bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-2xs ring-1 ring-[var(--al-outline)]"
                  : "text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
              )}
            >
              HKEX · {hkSummaries.length} covered
            </button>
          </div>
        </div>

        {signalsQuery.isLoading ? (
          <div className="grid min-w-0 grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, idx) => (
              <Skeleton key={idx} className="h-44 rounded-2xl" />
            ))}
          </div>
        ) : visiblePulseSummaries.length > 0 ? (
          <div className="grid min-w-0 grid-cols-1 items-stretch gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePulseSummaries.map((summary) => (
              <InsightPulseCard
                key={summary.ticker}
                summary={summary}
                comparePeer={resolveComparePeer(
                  summary.ticker,
                  pulseSummaries,
                  market,
                )}
                previewing={previewSummary?.ticker === summary.ticker}
                onTogglePreview={() => handleTogglePreview(summary.ticker)}
                onQuickBrief={() =>
                  handleOpenQuickBrief(summary.ticker, visiblePulseTickers)
                }
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-start justify-between gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--al-on-surface)]">
                No published {marketBadgeLabel} insights yet
              </div>
              <p className="mt-0.5 text-xs leading-5 text-[var(--al-on-surface-muted)]">
                Start with{" "}
                <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                  {fallbackTicker}
                </span>{" "}
                or enter any ticker above to run the 4-specialist desk.
              </p>
            </div>
            <Link
              href={`/tickers?ticker=${encodeURIComponent(fallbackTicker)}`}
              className={cn(
                buttonVariants({ size: "sm" }),
                "al-gold-gradient shrink-0 rounded-full px-4 font-semibold",
              )}
            >
              Analyze {fallbackTicker}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        )}

        {/* Single calm compact preview card, revealed only when user clicks a Pulse card */}
        {previewSummary ? (
          <CompactTickerPreview
            summary={previewSummary}
            onClose={() => setPreviewSelection(null)}
          />
        ) : null}
      </section>

      {/* Guided 3-Step Daily Action Queue & Pre-Sleep Futu/IBKR Checklist */}
      <DailyActionQueuePanel
        cards={signalsQuery.data?.items ?? []}
        activeMarket={market}
        onQuickBrief={handleOpenQuickBrief}
      />

      {/* ★ Pinned Stock Ideas Quick-Watch Ribbon (zero chrome when empty) */}
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={handleOpenQuickBrief}
        onSelectTicker={(sym) => setMarket(marketForTicker(sym))}
      />

      {/* 60-Second Commute Brief & HK/US Action Triage */}
      <CommuteBriefPanel
        cards={signalsQuery.data?.items ?? []}
        activeMarket={market}
        watchlistTickers={watchlistTickers}
        isLoading={signalsQuery.isLoading}
        reviewedTickers={reviewedTickers}
        onClearReviewed={onClearReviewed}
        onQuickBrief={handleOpenQuickBrief}
        onBatchQueued={() => {
          void queryClient.invalidateQueries({ queryKey: ["runs"] });
        }}
      />

      {/* Section 3 — Quiet 3-Tile Guide Strip ("How MarketPulse is Organized") */}
      <div className="min-w-0 space-y-3.5">
        <section
          aria-label="How MarketPulse is Organized"
          className="min-w-0 space-y-3.5"
        >
          <div className="min-w-0">
            <div className="al-eyebrow">App map</div>
            <h2 className="mt-1 text-lg text-[var(--al-on-surface)]">
              How MarketPulse is Organized
            </h2>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
            <Link
              href="/tickers"
              className="al-card-interactive group flex min-w-0 flex-col justify-between rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Compass
                      className="size-4 shrink-0 text-[var(--al-on-surface-muted)] transition-colors group-hover:text-[var(--al-gold)]"
                      aria-hidden
                    />
                    <h3 className="text-sm font-bold text-[var(--al-on-surface)]">
                      Analyze
                    </h3>
                  </div>
                  <ArrowUpRight
                    className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
                    aria-hidden
                  />
                </div>
                <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
                  Run 4 specialist desks &amp; generate full deep-dive dossiers on
                  any stock.
                </p>
              </div>
            </Link>

            <Link
              href="/signals"
              className="al-card-interactive group flex min-w-0 flex-col justify-between rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen
                      className="size-4 shrink-0 text-[var(--al-on-surface-muted)] transition-colors group-hover:text-[var(--al-gold)]"
                      aria-hidden
                    />
                    <h3 className="text-sm font-bold text-[var(--al-on-surface)]">
                      Library
                    </h3>
                  </div>
                  <ArrowUpRight
                    className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
                    aria-hidden
                  />
                </div>
                <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
                  Browse past signal cards and archived sector memos.
                </p>
              </div>
            </Link>

            <Link
              href="/performance"
              className="al-card-interactive group flex min-w-0 flex-col justify-between rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3
                      className="size-4 shrink-0 text-[var(--al-on-surface-muted)] transition-colors group-hover:text-[var(--al-gold)]"
                      aria-hidden
                    />
                    <h3 className="text-sm font-bold text-[var(--al-on-surface)]">
                      Track Record
                    </h3>
                  </div>
                  <ArrowUpRight
                    className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
                    aria-hidden
                  />
                </div>
                <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
                  Verify live 5-day hit rates &amp; benchmark alpha vs SPY / ^HSI.
                </p>
              </div>

              {liveTrackRecordStat ? (
                <div
                  data-testid="home-track-record-stat"
                  className="mt-3 border-t border-[var(--al-outline)]/70 pt-2 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)]"
                >
                  {liveTrackRecordStat}
                </div>
              ) : null}
            </Link>
          </div>
        </section>

        {/* Quiet Single-Bar Verified Rationale Strip */}
        <aside
          aria-label="Verified rationale and plans"
          data-testid="home-verified-rationale-strip"
          className="flex flex-col gap-2.5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-3 shadow-[var(--al-shadow-premium)] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-[var(--al-on-surface-muted)]">
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
            <span className="font-mono font-semibold text-[var(--al-on-surface)]">
              3 hrs → 60s
            </span>
            <span aria-hidden className="opacity-55">
              ·
            </span>
            <span>
              <strong
                className="font-mono font-semibold"
                style={{ color: "var(--al-green-fg)" }}
              >
                80.0%
              </strong>{" "}
              Zero-Lookahead Eval
            </span>
            <span aria-hidden className="opacity-55">
              ·
            </span>
            <span>
              <strong className="font-mono font-semibold text-[var(--al-on-surface)]">
                98.8%
              </strong>{" "}
              Cited Claims
            </span>
            <span aria-hidden className="opacity-55">
              ·
            </span>
            <span>
              <strong className="font-mono font-semibold text-[var(--al-on-surface)]">
                0/32
              </strong>{" "}
              Leaks
            </span>
          </div>

          <Link
            href="/plans"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded text-xs font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            style={{ color: "var(--al-gold)" }}
          >
            <span>Why MarketPulse &amp; Plans →</span>
          </Link>
        </aside>

        {/* Quiet 1-Click Full Interactive HK/US Guided Demo Launcher */}
        <GuidedDemoLauncher variant="inline" />
      </div>

      {/* 30-Second Instant Brief Slide-Over Drawer (0ms cached specialist desk read) */}
      <InstantThesisPulseModal
        ticker={quickBriefTicker}
        companyName={
          quickBriefTicker ? displayNameForTicker(quickBriefTicker) : null
        }
        cards={quickBriefSummary?.deskCards ?? []}
        agentNames={agentNames.size > 0 ? agentNames : undefined}
        tickerQueue={quickBriefQueue}
        reviewedTickers={reviewedTickers}
        onToggleReviewed={onToggleReviewed}
        onNavigateTicker={(nextSym) =>
          setQuickBriefTicker(nextSym.trim().toUpperCase())
        }
        onClose={handleCloseQuickBrief}
      />
    </div>
  );
}
