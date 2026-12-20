"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpDown,
  Heart,
  LoaderCircle,
  RefreshCw,
  ScanSearch,
  Search,
  TrendingUp,
  X,
} from "lucide-react";

import {
  addToWatchlist,
  cancelBatch,
  createBatch,
  fetchAgents,
  fetchMarketQuotes,
  fetchPerformance,
  fetchRun,
  fetchSignals,
  fetchWatchlist,
  logoUrl,
  previewBatch,
  removeFromWatchlist,
  retryBatch,
  triggerBoardRun,
  type OutcomeBadge,
  type QuoteRow,
} from "@/lib/api";
import { useMarket } from "@/lib/market-context";
import { BatchProgress, batchStatusFor, useActiveBatch } from "@/components/BatchProgress";
import { HorizonBadges } from "@/components/HorizonCalls";
import { KpiCard, Pill, type PillVariant } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useOvernight,
} from "@/components/overnight/OvernightContext";
import { formatCostUsd, summarizeSpend } from "@/lib/token-cost";
import { cn } from "@/lib/utils";
import type { Signal, SignalCard } from "@/types/api";

type SortKey = "1d" | "1w" | "ticker";

const FAVOURITES = "__favourites__";
const DISABLED_AGENTS_KEY = "marketpulse-disabled-agents";
const SCAN_POLL_MS = 4_000;

function readDisabledAgentIds(): Set<number> {
  try {
    const raw = localStorage.getItem(DISABLED_AGENTS_KEY);
    const ids = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === "number") : []);
  } catch {
    return new Set();
  }
}

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

async function fetchRecentSignals(): Promise<SignalCard[]> {
  const all: SignalCard[] = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  while (all.length < total && page <= 5) {
    const response = await fetchSignals({ page, page_size: 100 });
    total = response.total;
    all.push(...response.items);
    if (response.items.length === 0) break;
    page += 1;
  }
  return all;
}

function latestByTicker(cards: SignalCard[]): Map<string, SignalCard> {
  const latest = new Map<string, SignalCard>();
  for (const card of cards) {
    const key = card.ticker.trim().toUpperCase();
    const prev = latest.get(key);
    if (!prev || card.created_at > prev.created_at) latest.set(key, card);
  }
  return latest;
}

function priceText(price: number | null): string {
  if (price == null) return "—";
  return price.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function pctText(value: number | null): string {
  if (value == null) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

function pctColor(value: number | null): string {
  if (value == null || value === 0) return "var(--al-on-surface-muted)";
  return value > 0 ? "var(--al-bullish)" : "var(--al-bearish)";
}

function volumeText(value: number | null): string {
  if (value == null) return "—";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(value);
}

function scannedLabel(epochSeconds: number | undefined): string {
  if (!epochSeconds) return "";
  const date = new Date(epochSeconds * 1000);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function ListBoard() {
  const { market } = useMarket();
  const queryClient = useQueryClient();
  const overnight = useOvernight();
  const forceRefresh = useRef(false);
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("all");
  const [sort, setSort] = useState<SortKey>("1d");
  const [confirmScanAll, setConfirmScanAll] = useState(false);
  const [skipRecent, setSkipRecent] = useState(true);
  const { batchId, batch, remember } = useActiveBatch();
  const [scanning, setScanning] = useState<Record<string, string[]>>({});
  const [scanError, setScanError] = useState<string | null>(null);

  const quotes = useQuery({
    queryKey: ["market-quotes", market],
    queryFn: () => {
      const refresh = forceRefresh.current;
      forceRefresh.current = false;
      return fetchMarketQuotes(market, { refresh });
    },
    staleTime: 60_000,
  });

  const signals = useQuery({
    queryKey: ["list-signals"],
    queryFn: fetchRecentSignals,
    staleTime: 60_000,
  });

  const outcomes = useQuery({
    queryKey: ["performance-latest", market],
    queryFn: () => fetchPerformance({ market }),
    staleTime: 60_000,
    retry: false,
  });

  const rows = useMemo(() => quotes.data?.rows ?? [], [quotes.data?.rows]);
  const sectors = useMemo(() => {
    const names: string[] = [];
    for (const row of rows) {
      for (const name of row.sectors) {
        if (!names.includes(name)) names.push(name);
      }
    }
    return names;
  }, [rows]);

  const latest = useMemo(
    () => latestByTicker(signals.data ?? []),
    [signals.data],
  );

  const watchlist = useQuery({
    queryKey: ["watchlist"],
    queryFn: fetchWatchlist,
    retry: false,
    staleTime: 30_000,
  });
  const favourites = useMemo(
    () => new Set((watchlist.data ?? []).map((item) => item.ticker.toUpperCase())),
    [watchlist.data],
  );

  const toggleFavourite = useMutation({
    mutationFn: async (ticker: string) => {
      if (favourites.has(ticker)) await removeFromWatchlist(ticker);
      else await addToWatchlist({ ticker });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["watchlist"] }),
  });

  const agents = useQuery({
    queryKey: ["agents"],
    queryFn: fetchAgents,
    retry: false,
    staleTime: 60_000,
  });

  function analystSelection(): { agentIds: number[] | undefined; count: number } {
    const all = (agents.data ?? []).map((agent) => agent.id);
    const disabled = readDisabledAgentIds();
    const enabled = all.filter((id) => !disabled.has(id));
    return {
      agentIds: disabled.size ? enabled : undefined,
      count: enabled.length,
    };
  }

  const scanOne = useMutation({
    mutationFn: async (ticker: string) => {
      const { agentIds, count } = analystSelection();
      if (agents.data && count === 0) {
        throw new Error("Every analyst is switched off on the Stocks page.");
      }
      const response = await triggerBoardRun({ ticker, agent_ids: agentIds });
      return { ticker, runIds: response.runs.map((run) => run.run_id) };
    },
    onMutate: () => setScanError(null),
    onSuccess: ({ ticker, runIds }) => {
      setScanning((prev) => ({ ...prev, [ticker]: runIds }));
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    },
    onError: (error) =>
      setScanError(error instanceof Error ? error.message : "The scan didn’t start."),
  });

  const scanningKey = Object.entries(scanning)
    .map(([ticker, ids]) => `${ticker}:${ids.length}`)
    .join(",");

  useEffect(() => {
    if (!scanningKey) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      const finished: string[] = [];
      for (const [ticker, runIds] of Object.entries(scanning)) {
        const statuses = await Promise.all(
          runIds.map((id) => fetchRun(id).then((run) => run.status).catch(() => "unknown")),
        );
        if (statuses.every((status) => status === "completed" || status === "failed")) {
          finished.push(ticker);
        }
      }
      if (cancelled || !finished.length) return;
      setScanning((prev) => {
        const next = { ...prev };
        for (const ticker of finished) delete next[ticker];
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["list-signals"] });
      queryClient.invalidateQueries({ queryKey: ["signals"] });
    }, SCAN_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [scanningKey, scanning, queryClient]);

  const queueTicker = overnight.status.currentTicker;
  const lastQueueCompleted = useRef(overnight.status.completedRuns);
  useEffect(() => {
    if (overnight.status.completedRuns !== lastQueueCompleted.current) {
      lastQueueCompleted.current = overnight.status.completedRuns;
      queryClient.invalidateQueries({ queryKey: ["list-signals"] });
    }
  }, [overnight.status.completedRuns, queryClient]);

  const visible = useMemo(() => {
    const needle = query.trim().toUpperCase();
    const filtered = rows.filter((row) => {
      if (sector === FAVOURITES) {
        if (!favourites.has(row.ticker)) return false;
      } else if (sector !== "all" && !row.sectors.includes(sector)) {
        return false;
      }
      if (needle && !row.ticker.includes(needle)) return false;
      return true;
    });
    const copy = [...filtered];
    copy.sort((a, b) => compareRows(a, b, sort));
    return copy;
  }, [rows, query, sector, sort, favourites]);

  const metrics = useMemo(() => {
    let advancers = 0;
    let decliners = 0;
    let favouriteInMarket = 0;
    let covered = 0;
    let bullishSignals = 0;
    let bearishSignals = 0;

    for (const row of rows) {
      if (row.change_1d_pct != null) {
        if (row.change_1d_pct > 0) advancers += 1;
        else if (row.change_1d_pct < 0) decliners += 1;
      }
      if (favourites.has(row.ticker)) favouriteInMarket += 1;
      const sig = latest.get(row.ticker);
      if (sig) {
        covered += 1;
        if (sig.signal === "BULLISH") bullishSignals += 1;
        else if (sig.signal === "BEARISH") bearishSignals += 1;
      }
    }
    const breadthTotal = advancers + decliners;
    const advPct = breadthTotal > 0 ? Math.round((advancers / breadthTotal) * 100) : 0;
    return {
      advancers,
      decliners,
      advPct,
      favouriteInMarket,
      covered,
      bullishSignals,
      bearishSignals,
    };
  }, [rows, favourites, latest]);

  const costPerRun = useMemo(() => {
    const recorded = summarizeSpend(signals.data ?? []).lines.filter(
      (line) => line.recorded && line.estimatedCostUsd != null,
    );
    if (!recorded.length) return null;
    return recorded.reduce((sum, line) => sum + (line.estimatedCostUsd ?? 0), 0) / recorded.length;
  }, [signals.data]);

  const analystCount = analystSelection().count;
  const scanAllRuns = visible.length * analystCount;
  const scanAllCost = costPerRun == null ? null : costPerRun * scanAllRuns;
  const preview = useQuery({
    queryKey: ["batch-preview", visible.map((row) => row.ticker).join(","), analystCount, scanAllCost, skipRecent],
    queryFn: () =>
      previewBatch({
        tickers: visible.map((row) => row.ticker),
        agent_ids: analystSelection().agentIds,
        cost_per_run: costPerRun,
        skip_if_recent_hours: skipRecent ? 12 : 0,
      }),
    enabled: confirmScanAll && visible.length > 0,
  });
  const batchRunning = Boolean(batch.data && !["completed", "cancelled", "failed"].includes(batch.data.status));

  function startScanAll() {
    const { agentIds } = analystSelection();
    setScanError(null);
    void createBatch({
      tickers: visible.map((row) => row.ticker),
      agent_ids: agentIds,
      skip_if_recent_hours: skipRecent ? 12 : 0,
      cost_per_run: costPerRun,
    })
      .then((created) => {
        remember(created.id);
        setConfirmScanAll(false);
      })
      .catch((error: unknown) => {
        setScanError(error instanceof Error ? error.message : "The batch did not start.");
      });
  }

  const currency = quotes.data?.market.currency ?? (market === "hk" ? "HKD" : "USD");
  const when = scannedLabel(quotes.data?.scanned_at);
  const hasActiveFilters = Boolean(query.trim()) || sector !== "all";

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="al-eyebrow">Tracked universe</div>
          <h1 className="text-3xl md:text-4xl">Stock list</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            Every name MarketPulse tracks, in one compact board. Tap the heart to save a favourite, or trigger
            an analyst scan on any ticker. Scan all queues the visible list across a shared 24-slot model pool.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="flex-1 rounded-full px-4 font-semibold active:scale-[0.985] sm:flex-none"
            onClick={() => {
              forceRefresh.current = true;
              void quotes.refetch();
            }}
            disabled={quotes.isFetching}
          >
            <RefreshCw
              data-icon="inline-start"
              className={cn("size-4", quotes.isFetching && "animate-spin")}
              aria-hidden
            />
            {quotes.isFetching ? "Refreshing…" : "Refresh prices"}
          </Button>
          {batchRunning ? (
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="flex-1 rounded-full border border-destructive/35 px-4 font-semibold active:scale-[0.985] sm:flex-none"
              onClick={() => batchId && void cancelBatch(batchId)}
            >
              <X data-icon="inline-start" className="size-4" aria-hidden />
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              className="al-gold-gradient flex-1 rounded-full border-0 px-4 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)] active:scale-[0.985] sm:flex-none"
              onClick={() => setConfirmScanAll(true)}
              disabled={!visible.length || analystCount === 0}
            >
              <ScanSearch data-icon="inline-start" className="size-4" aria-hidden />
              Scan all ({visible.length})
            </Button>
          )}
        </div>
      </header>

      {/* Summary KPI strip */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Watchlist summary">
        <KpiCard
          label="Tracked Names"
          value={quotes.isLoading ? "—" : rows.length}
          sub={
            <span className="tabular-nums">
              {visible.length} visible · {currency}
              {when ? ` · ${when}` : ""}
            </span>
          }
          adornment={<Pill variant="gold" className="normal-case">{market.toUpperCase()}</Pill>}
        />
        <KpiCard
          label="1D Breadth"
          value={
            quotes.isLoading ? (
              "—"
            ) : (
              <span className="inline-flex items-baseline gap-1.5">
                <span style={{ color: "var(--al-bullish)" }}>{metrics.advancers}</span>
                <span className="text-sm font-medium" style={{ color: "var(--al-on-surface-muted)" }}>/</span>
                <span style={{ color: "var(--al-bearish)" }}>{metrics.decliners}</span>
              </span>
            )
          }
          sub={
            <div className="mt-1 space-y-1">
              <div className="bar-track h-1.5">
                <div
                  className="bar-fill bar-bullish"
                  style={{ width: `${metrics.advPct}%` }}
                />
              </div>
              <span className="tabular-nums">{metrics.advPct}% advancing today</span>
            </div>
          }
          adornment={
            <TrendingUp
              className="size-4"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
          }
        />
        <KpiCard
          label="Signal Coverage"
          value={quotes.isLoading ? "—" : metrics.covered}
          sub={
            <span className="tabular-nums">
              {metrics.bullishSignals} bullish · {metrics.bearishSignals} bearish
            </span>
          }
          adornment={<Pill variant="gray" className="normal-case">{analystCount} analysts</Pill>}
        />
        <KpiCard
          label="Favourites"
          value={metrics.favouriteInMarket}
          sub={
            metrics.favouriteInMarket > 0
              ? "Pinned in this market"
              : "Tap a heart on any ticker"
          }
          adornment={
            <Heart
              className="size-4"
              style={{ color: metrics.favouriteInMarket > 0 ? "#e11d48" : "var(--al-on-surface-muted)" }}
              fill={metrics.favouriteInMarket > 0 ? "#e11d48" : "none"}
              aria-hidden
            />
          }
        />
      </section>

      {confirmScanAll && !batchRunning ? (
        <section
          className="al-glass relative overflow-hidden p-5"
          style={{ borderColor: "color-mix(in srgb, var(--al-gold) 55%, var(--al-outline))" }}
        >
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-[2px]"
            style={{ background: "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)" }}
          />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="al-eyebrow">Batch scan confirmation</div>
              <h2 className="mt-1 text-base font-bold">
                Scan {visible.length} {visible.length === 1 ? "stock" : "stocks"}?
              </h2>
            </div>
            <Pill variant="gold" className="normal-case tabular-nums">
              {preview.data ? `${preview.data.runs} runs` : `${scanAllRuns} runs`}
            </Pill>
          </div>
          <p className="mt-2 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            {preview.data
              ? `${preview.data.note} About ${Math.ceil((preview.data.eta_seconds || 0) / 60)} minutes, ${preview.data.runs} runs.`
              : `This queues ${scanAllRuns} analyst runs. Up to 24 model calls run at once.`}{" "}
            {preview.data?.estimated_cost_usd != null
              ? `Estimated cost about ${formatCostUsd(preview.data.estimated_cost_usd)}.`
              : scanAllCost == null
                ? "There is no recorded run yet to estimate the cost from."
                : `Estimated cost about ${formatCostUsd(scanAllCost)}, based on your recorded runs.`}
          </p>
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm select-none">
            <input
              type="checkbox"
              checked={skipRecent}
              onChange={(event) => setSkipRecent(event.target.checked)}
              className="size-4 cursor-pointer accent-[var(--al-gold)]"
            />
            <span>Skip stocks scanned in the last 12 hours</span>
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              className="al-gold-gradient rounded-full border-0 px-4 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)] active:scale-[0.985]"
              onClick={startScanAll}
            >
              <ScanSearch data-icon="inline-start" className="size-4" aria-hidden />
              Start scan
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-full px-4 font-semibold active:scale-[0.985]"
              onClick={() => setConfirmScanAll(false)}
            >
              Cancel
            </Button>
          </div>
        </section>
      ) : null}

      {batch.data ? (
        <BatchProgress batch={batch.data} onRetry={() => batchId && void retryBatch(batchId)} />
      ) : null}

      {scanError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
        >
          {scanError}
        </div>
      ) : null}

      {/* Filter & Sort toolbar */}
      <section className="al-glass space-y-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2"
              style={{ color: "var(--al-on-surface-muted)" }}
              aria-hidden
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter by ticker"
              aria-label="Filter by ticker"
              className={cn(
                "h-9 w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 pl-9 pr-8 font-mono text-sm",
                "text-[var(--al-on-surface)] placeholder:font-sans placeholder:text-[var(--al-on-surface-muted)]",
                "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
              )}
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear ticker filter"
                className={cn(
                  "absolute right-2 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full",
                  "text-[var(--al-on-surface-muted)] transition-all duration-150 hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)] active:scale-[0.95]",
                )}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            <span className="tabular-nums font-medium">
              {visible.length} of {rows.length || "—"} · {currency}
              {when ? ` · ${when}` : ""}
            </span>
            <span className="ml-auto inline-flex items-center gap-1" role="group" aria-label="Sort stocks">
              <ArrowUpDown className="mr-0.5 size-3.5" aria-hidden />
              <SortChip active={sort === "1d"} onClick={() => setSort("1d")}>1D</SortChip>
              <SortChip active={sort === "1w"} onClick={() => setSort("1w")}>1W</SortChip>
              <SortChip active={sort === "ticker"} onClick={() => setSort("ticker")}>A–Z</SortChip>
            </span>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter by sector">
          <FilterChip active={sector === "all"} onClick={() => setSector("all")}>
            All
          </FilterChip>
          <FilterChip active={sector === FAVOURITES} onClick={() => setSector(FAVOURITES)}>
            <Heart
              className="size-3"
              fill={sector === FAVOURITES ? "currentColor" : "none"}
              aria-hidden
            />
            Favourites
            {metrics.favouriteInMarket > 0 ? (
              <span className="tabular-nums opacity-85">({metrics.favouriteInMarket})</span>
            ) : null}
          </FilterChip>
          {sectors.map((name) => (
            <FilterChip key={name} active={sector === name} onClick={() => setSector(name)}>
              {name}
            </FilterChip>
          ))}
        </div>
      </section>

      {quotes.isError ? (
        <div className="al-glass flex flex-col items-start justify-between gap-3 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold">The list didn’t load.</p>
            <p className="mt-0.5 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
              {quotes.error instanceof Error ? quotes.error.message : "Try refreshing prices again."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="rounded-full px-4 active:scale-[0.985]"
            onClick={() => void quotes.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : null}

      <div className="al-glass overflow-hidden">
        <div
          className="hidden items-center gap-3 border-b border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/65 py-2.5 pl-3.5 pr-2.5 text-[11px] font-bold uppercase tracking-wider sm:flex"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <span className="w-36">Ticker</span>
          <span className="min-w-0 flex-1">Sectors</span>
          <span className="w-20 text-right">Price</span>
          <span className="w-16 text-right">1D</span>
          <span className="w-16 text-right">1W</span>
          <span className="hidden w-14 text-right md:block">Vol</span>
          <span className="w-[9rem] text-right">Signal</span>
          <span className="w-[4.75rem] text-right">Actions</span>
        </div>
        {quotes.isLoading ? (
          <div className="divide-y divide-[var(--al-outline)] p-3" aria-busy="true">
            <p className="pb-2 text-xs font-medium" style={{ color: "var(--al-on-surface-muted)" }}>
              Scanning the list…
            </p>
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 py-2.5">
                <Skeleton className="size-6 rounded-md" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="hidden h-3.5 flex-1 sm:block" />
                <Skeleton className="ml-auto h-4 w-16 sm:ml-0" />
                <Skeleton className="h-4 w-12" />
                <Skeleton className="hidden h-5 w-16 rounded-full sm:block" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <span
              className="flex size-10 items-center justify-center rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]"
              style={{ color: "var(--al-gold)" }}
            >
              {sector === FAVOURITES ? (
                <Heart className="size-5" aria-hidden />
              ) : (
                <Search className="size-5" aria-hidden />
              )}
            </span>
            <div>
              <p className="text-sm font-semibold">
                {sector === FAVOURITES ? "No favourites in this market yet" : "No tickers match this filter"}
              </p>
              <p className="mt-1 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                {sector === FAVOURITES
                  ? "Tap a heart on any row to pin a stock to your watchlist."
                  : "Try clearing the ticker search or switching back to all sectors."}
              </p>
            </div>
            {hasActiveFilters ? (
              <button
                type="button"
                className="al-chip-btn active:scale-[0.985]"
                onClick={() => {
                  setQuery("");
                  setSector("all");
                }}
              >
                Reset filters
              </button>
            ) : null}
          </div>
        ) : (
          <ul>
            {visible.map((row) => (
              <QuoteLine
                key={row.ticker}
                row={row}
                batchStatus={batchStatusFor(batch.data, row.ticker)}
                signal={latest.get(row.ticker)}
                outcome={outcomes.data?.latest?.[row.ticker]}
                favourite={favourites.has(row.ticker)}
                onToggleFavourite={() => toggleFavourite.mutate(row.ticker)}
                scanning={
                  batchStatusFor(batch.data, row.ticker) === "running" ||
                  Boolean(scanning[row.ticker]) ||
                  queueTicker === row.ticker ||
                  (scanOne.isPending && scanOne.variables === row.ticker)
                }
                onScan={() => scanOne.mutate(row.ticker)}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function compareRows(a: QuoteRow, b: QuoteRow, sort: SortKey): number {
  if (sort === "ticker") return a.ticker.localeCompare(b.ticker);
  const key = sort === "1w" ? "change_1w_pct" : "change_1d_pct";
  const av = a[key];
  const bv = b[key];
  if (av == null && bv == null) return a.ticker.localeCompare(b.ticker);
  if (av == null) return 1;
  if (bv == null) return -1;
  return bv - av;
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active ? "true" : "false"}
      aria-pressed={active}
      className="al-chip-btn shrink-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
    >
      {children}
    </button>
  );
}

function SortChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active ? "true" : "false"}
      aria-pressed={active}
      className="al-chip-btn px-2.5 py-1 text-[11px] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
    >
      {children}
    </button>
  );
}

const logoMemory = new Map<string, string | null>();
const logoLoads = new Map<string, Promise<string | null>>();

function loadLogo(ticker: string): Promise<string | null> {
  if (logoMemory.has(ticker)) return Promise.resolve(logoMemory.get(ticker) ?? null);
  const pending = logoLoads.get(ticker);
  if (pending) return pending;
  const next = fetch(logoUrl(ticker))
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => {
      const url = blob && blob.size > 0 ? URL.createObjectURL(blob) : null;
      logoMemory.set(ticker, url);
      return url;
    })
    .catch(() => {
      logoMemory.set(ticker, null);
      return null;
    })
    .finally(() => logoLoads.delete(ticker));
  logoLoads.set(ticker, next);
  return next;
}

function CompanyLogo({ ticker }: { ticker: string }) {
  const cached = logoMemory.get(ticker);
  const [src, setSrc] = useState<string | null>(cached ?? null);
  useEffect(() => {
    let gone = false;
    void loadLogo(ticker).then((url) => {
      if (!gone) setSrc(url);
    });
    return () => {
      gone = true;
    };
  }, [ticker]);
  if (!src) {
    return (
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] font-mono text-[10px] font-bold text-[var(--al-on-surface)]"
      >
        {ticker.slice(0, 1)}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      className="size-6 shrink-0 rounded-md border border-[var(--al-outline)] bg-white object-contain p-0.5"
    />
  );
}

function OutcomeMark({ outcome }: { outcome?: OutcomeBadge }) {
  if (!outcome) return null;
  const variant: PillVariant =
    outcome.status === "hit" ? "green" : outcome.status === "miss" ? "red" : "gray";
  const move =
    outcome.return_pct == null
      ? outcome.status
      : `${outcome.return_pct > 0 ? "+" : ""}${outcome.return_pct.toFixed(1)}%`;
  return <Pill variant={variant}>{outcome.status === "pending" ? "pending" : move}</Pill>;
}

function SignalMark({ signal }: { signal?: SignalCard }) {
  if (!signal) {
    return <span className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>—</span>;
  }
  return <Pill variant={SIGNAL_VARIANT[signal.signal]}>{signal.signal}</Pill>;
}

function RowActions({
  ticker,
  favourite,
  onToggleFavourite,
  scanning,
  onScan,
}: {
  ticker: string;
  favourite: boolean;
  onToggleFavourite: () => void;
  scanning: boolean;
  onScan: () => void;
}) {
  return (
    <span className="flex w-[4.75rem] shrink-0 items-center justify-end gap-1">
      <button
        type="button"
        onClick={onToggleFavourite}
        aria-pressed={favourite}
        aria-label={favourite ? `Remove ${ticker} from favourites` : `Add ${ticker} to favourites`}
        title={favourite ? "Remove from favourites" : "Add to favourites"}
        className={cn(
          "flex size-8 cursor-pointer items-center justify-center rounded-full border border-transparent",
          "transition-all duration-150 active:scale-[0.985]",
          "hover:border-[var(--al-outline)] hover:bg-[var(--al-surface-elevated)]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
        )}
      >
        <Heart
          className="size-4 transition-transform duration-150"
          style={{ color: favourite ? "#e11d48" : "var(--al-on-surface-muted)" }}
          fill={favourite ? "#e11d48" : "none"}
          aria-hidden
        />
      </button>
      <button
        type="button"
        onClick={onScan}
        disabled={scanning}
        aria-label={scanning ? `Scanning ${ticker}` : `Scan ${ticker}`}
        title={scanning ? "Scanning…" : "Scan this stock"}
        className={cn(
          "flex size-8 cursor-pointer items-center justify-center rounded-full border border-transparent",
          "transition-all duration-150 active:scale-[0.985] disabled:cursor-default disabled:opacity-60",
          "hover:border-[var(--al-gold)]/45 hover:bg-[var(--al-gold-container)]/60",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
        )}
        style={{ color: "var(--al-gold)" }}
      >
        {scanning ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
        ) : (
          <ScanSearch className="size-4" aria-hidden />
        )}
      </button>
    </span>
  );
}

function QuoteLine({
  row,
  batchStatus,
  signal,
  outcome,
  favourite,
  onToggleFavourite,
  scanning,
  onScan,
}: {
  row: QuoteRow;
  batchStatus: string | null;
  signal?: SignalCard;
  outcome?: OutcomeBadge;
  favourite: boolean;
  onToggleFavourite: () => void;
  scanning: boolean;
  onScan: () => void;
}) {
  return (
    <li className="al-row-interactive flex items-center border-b border-[var(--al-outline)] pr-2.5 last:border-b-0">
      <Link
        href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
        className="group block min-w-0 flex-1 py-2.5 pl-3.5 pr-1 sm:pr-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--al-gold)]/50"
      >
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="flex min-w-0 items-center gap-2.5 sm:w-36 sm:shrink-0">
            <CompanyLogo ticker={row.ticker} />
            <span className="truncate font-mono text-sm font-bold tracking-tight text-[var(--al-on-surface)] transition-colors duration-150 group-hover:text-[var(--al-gold)]">
              {row.ticker}
            </span>
            {batchStatus === "running" || batchStatus === "queued" ? (
              <span
                className="shrink-0 rounded-full border border-[var(--al-gold)]/40 bg-[var(--al-gold-container)]/60 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                style={{ color: "var(--al-gold)" }}
              >
                {batchStatus}
              </span>
            ) : null}
          </span>
          <span
            className="hidden min-w-0 flex-1 truncate text-xs sm:block"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {row.sectors.join(" · ") || "—"}
          </span>
          <span className="ml-auto w-20 shrink-0 text-right font-mono text-sm font-semibold tabular-nums text-[var(--al-on-surface)] sm:ml-0">
            {priceText(row.price)}
          </span>
          <span
            className="w-14 shrink-0 text-right font-mono text-sm font-semibold tabular-nums sm:w-16"
            style={{ color: pctColor(row.change_1d_pct) }}
          >
            {pctText(row.change_1d_pct)}
          </span>
          <span
            className="hidden w-16 shrink-0 text-right font-mono text-sm font-medium tabular-nums sm:block"
            style={{ color: pctColor(row.change_1w_pct) }}
          >
            {pctText(row.change_1w_pct)}
          </span>
          <span
            className="hidden w-14 shrink-0 text-right font-mono text-xs tabular-nums md:block"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {volumeText(row.volume)}
          </span>
          <span className="hidden w-[9rem] shrink-0 items-center justify-end gap-1 sm:flex">
            <OutcomeMark outcome={outcome} />
            <HorizonBadges horizons={signal?.horizons} />
            <SignalMark signal={signal} />
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 pl-8 sm:hidden">
          <span className="min-w-0 truncate text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            {row.sectors.join(" · ") || "—"}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <OutcomeMark outcome={outcome} />
            <HorizonBadges horizons={signal?.horizons} />
            <SignalMark signal={signal} />
          </span>
        </div>
      </Link>
      <RowActions
        ticker={row.ticker}
        favourite={favourite}
        onToggleFavourite={onToggleFavourite}
        scanning={scanning}
        onScan={onScan}
      />
    </li>
  );
}
