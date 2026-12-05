"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, LoaderCircle, ScanSearch } from "lucide-react";

import {
  addToWatchlist,
  cancelBatch,
  createBatch,
  fetchAgents,
  fetchBatch,
  fetchMarketQuotes,
  fetchPerformance,
  fetchRun,
  fetchSignals,
  fetchWatchlist,
  previewBatch,
  removeFromWatchlist,
  retryBatch,
  triggerBoardRun,
  type PipelineBatchView,
  type OutcomeBadge,
  type QuoteRow,
} from "@/lib/api";
import { useMarket } from "@/lib/market-context";
import { HorizonBadges } from "@/components/HorizonCalls";
import { Pill, type PillVariant } from "@/components/primitives";
import {
  OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
  useOvernight,
} from "@/components/overnight/OvernightContext";
import { formatCostUsd, summarizeSpend } from "@/lib/token-cost";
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
  return value > 0 ? "#15803d" : "#b91c1c";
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
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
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
  const [batchId, setBatchId] = useState<string | null>(null);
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

  const rows = quotes.data?.rows ?? [];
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
  const batch = useQuery({
    queryKey: ["pipeline-batch", batchId],
    queryFn: () => fetchBatch(batchId as string),
    enabled: Boolean(batchId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "completed" || status === "cancelled" || status === "failed" ? false : 4000;
    },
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
        setBatchId(created.id);
        setConfirmScanAll(false);
      })
      .catch((error: unknown) => {
        setScanError(error instanceof Error ? error.message : "The batch did not start.");
      });
  }

  const currency = quotes.data?.market.currency ?? (market === "hk" ? "HKD" : "USD");
  const when = scannedLabel(quotes.data?.scanned_at);

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="al-eyebrow">Tracked universe</div>
          <h1 className="text-3xl md:text-4xl">Stock list</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            Every name MarketPulse already tracks, in one compact list. Tap the heart to save a favourite.
            The scan button runs your analysts on that stock. Scan all queues the list on the server, about eight stocks at a time.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="flex-1 rounded-full border border-border px-4 py-2 text-sm font-semibold sm:flex-none"
            onClick={() => {
              forceRefresh.current = true;
              void quotes.refetch();
            }}
            disabled={quotes.isFetching}
          >
            {quotes.isFetching ? "Refreshing…" : "Refresh prices"}
          </button>
          {batchRunning ? (
            <button
              type="button"
              className="flex-1 rounded-full border border-red-300 px-4 py-2 text-sm font-semibold text-red-600 sm:flex-none dark:text-red-400"
              onClick={() => batchId && void cancelBatch(batchId)}
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              className="al-gold-gradient flex-1 rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:flex-none"
              onClick={() => setConfirmScanAll(true)}
              disabled={!visible.length || analystCount === 0}
            >
              Scan all ({visible.length})
            </button>
          )}
        </div>
      </header>

      {confirmScanAll && !batchRunning ? (
        <section className="rounded-2xl border-2 p-4" style={{ borderColor: "var(--al-gold)" }}>
          <h2 className="text-base font-semibold">
            Scan {visible.length} {visible.length === 1 ? "stock" : "stocks"}?
          </h2>
          <p className="mt-1 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            {preview.data
              ? `${preview.data.note} About ${Math.ceil((preview.data.eta_seconds || 0) / 60)} minutes, ${preview.data.runs} runs.`
              : `This queues ${scanAllRuns} analyst runs, about eight stocks at a time.`}{" "}
            {preview.data?.estimated_cost_usd != null
              ? `Estimated cost about ${formatCostUsd(preview.data.estimated_cost_usd)}.`
              : scanAllCost == null
                ? "There is no recorded run yet to estimate the cost from."
                : `Estimated cost about ${formatCostUsd(scanAllCost)}, based on your recorded runs.`}
          </p>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={skipRecent} onChange={(event) => setSkipRecent(event.target.checked)} />
            Skip stocks scanned in the last 12 hours
          </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className="al-gold-gradient rounded-full px-4 py-2 text-sm font-semibold text-white"
              onClick={startScanAll}
            >
              Start scan
            </button>
            <button
              type="button"
              className="rounded-full border border-border px-4 py-2 text-sm font-semibold"
              onClick={() => setConfirmScanAll(false)}
            >
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      {batch.data ? <BatchPanel batch={batch.data} onRetry={() => batchId && void retryBatch(batchId)} /> : null}

      {scanError ? (
        <p className="rounded-xl border border-border px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {scanError}
        </p>
      ) : null}

      <div className="flex flex-col gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter by ticker"
          aria-label="Filter by ticker"
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm sm:max-w-xs"
        />
        <div className="flex gap-2 overflow-x-auto pb-1">
          <FilterChip active={sector === "all"} onClick={() => setSector("all")}>
            All
          </FilterChip>
          <FilterChip active={sector === FAVOURITES} onClick={() => setSector(FAVOURITES)}>
            ♥ Favourites
          </FilterChip>
          {sectors.map((name) => (
            <FilterChip key={name} active={sector === name} onClick={() => setSector(name)}>
              {name}
            </FilterChip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
          <span>
            {visible.length} of {rows.length || "—"} · {currency}
            {when ? ` · ${when}` : ""}
          </span>
          <span className="ml-auto flex gap-1">
            <SortChip active={sort === "1d"} onClick={() => setSort("1d")}>1D</SortChip>
            <SortChip active={sort === "1w"} onClick={() => setSort("1w")}>1W</SortChip>
            <SortChip active={sort === "ticker"} onClick={() => setSort("ticker")}>A–Z</SortChip>
          </span>
        </div>
      </div>

      {quotes.isError ? (
        <p className="rounded-xl border border-border px-3 py-3 text-sm">
          The list didn’t load. {quotes.error instanceof Error ? quotes.error.message : "Try Scan again."}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-border">
        <div
          className="hidden items-center gap-3 border-b border-border py-2 pl-3 pr-2 text-[11px] font-semibold uppercase tracking-wide sm:flex"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <span className="w-32">Ticker</span>
          <span className="min-w-0 flex-1">Sectors</span>
          <span className="w-20 text-right">Price</span>
          <span className="w-16 text-right">1D</span>
          <span className="w-16 text-right">1W</span>
          <span className="hidden w-14 text-right md:block">Vol</span>
          <span className="w-[5.5rem] text-right">Signal</span>
          <span className="w-[4.5rem] text-right">Actions</span>
        </div>
        {quotes.isLoading ? (
          <p className="px-3 py-6 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Scanning the list…
          </p>
        ) : visible.length === 0 ? (
          <p className="px-3 py-6 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            {sector === FAVOURITES
              ? "No favourites in this market yet. Tap a heart to add one."
              : "No tickers match this filter."}
          </p>
        ) : (
          <ul>
            {visible.map((row) => (
              <QuoteLine
                key={row.ticker}
                row={row}
                signal={latest.get(row.ticker)}
                outcome={outcomes.data?.latest?.[row.ticker]}
                favourite={favourites.has(row.ticker)}
                onToggleFavourite={() => toggleFavourite.mutate(row.ticker)}
                scanning={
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
      className={
        active
          ? "al-gold-gradient shrink-0 rounded-full border border-transparent px-3 py-1 text-xs font-semibold text-white"
          : "shrink-0 rounded-full border border-border px-3 py-1 text-xs font-semibold"
      }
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
      className="rounded-full px-2 py-1 font-semibold"
      style={active ? { color: "var(--al-gold)" } : undefined}
    >
      {children}
    </button>
  );
}

function CompanyLogo({ ticker }: { ticker: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-white text-[10px] font-semibold text-neutral-700"
      >
        {ticker.slice(0, 1)}
      </span>
    );
  }
  return (
    <img
      src={`https://financialmodelingprep.com/image-stock/${encodeURIComponent(ticker)}.png`}
      referrerPolicy="no-referrer"
      alt=""
      width={24}
      height={24}
      loading="lazy"
      className="size-6 shrink-0 rounded-md border border-border bg-white object-contain p-0.5"
      onError={() => setFailed(true)}
    />
  );
}

function BatchPanel({ batch, onRetry }: { batch: PipelineBatchView; onRetry: () => void }) {
  const done = batch.done_count + batch.skipped_count;
  const active = batch.status === "queued" || batch.status === "running";
  const eta = batch.eta_seconds == null ? "—" : `${Math.max(1, Math.ceil(batch.eta_seconds / 60))} min`;
  const changes = Array.isArray(batch.digest) ? batch.digest : [];
  return (
    <section className="space-y-2 rounded-xl border border-border px-3 py-2 text-sm">
      <p>
        Batch {done} of {batch.stock_count} done
        {batch.failed_count ? `, ${batch.failed_count} failed` : ""}
        {active ? ` · about ${eta} left` : ` · ${batch.status}`}.
        {batch.spend_usd != null ? ` Spend about ${formatCostUsd(batch.spend_usd)}.` : ""}
      </p>
      {batch.failures.length ? (
        <ul className="space-y-1">
          {batch.failures.map((item) => (
            <li key={item.ticker}>
              {item.ticker}: {item.error || "failed"}
            </li>
          ))}
        </ul>
      ) : null}
      {changes.length ? (
        <ul className="space-y-1">
          {changes.slice(0, 8).map((change) => (
            <li key={`${change.ticker}-${change.horizon}`}>
              {change.kind} {change.ticker} {change.horizon}: {change.from || "new"} → {change.to}
            </li>
          ))}
        </ul>
      ) : null}
      {batch.failed_count > 0 && !active ? (
        <button type="button" className="rounded-full border px-3 py-1" onClick={onRetry}>
          Retry failed
        </button>
      ) : null}
    </section>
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
    <span className="flex w-[4.5rem] shrink-0 items-center justify-end gap-1">
      <button
        type="button"
        onClick={onToggleFavourite}
        aria-pressed={favourite}
        aria-label={favourite ? `Remove ${ticker} from favourites` : `Add ${ticker} to favourites`}
        title={favourite ? "Remove from favourites" : "Add to favourites"}
        className="flex size-8 items-center justify-center rounded-full hover:bg-muted"
      >
        <Heart
          className="size-4"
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
        className="flex size-8 items-center justify-center rounded-full hover:bg-muted disabled:cursor-default"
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
  signal,
  outcome,
  favourite,
  onToggleFavourite,
  scanning,
  onScan,
}: {
  row: QuoteRow;
  signal?: SignalCard;
  outcome?: OutcomeBadge;
  favourite: boolean;
  onToggleFavourite: () => void;
  scanning: boolean;
  onScan: () => void;
}) {
  return (
    <li className="flex items-center border-b border-border pr-2 last:border-b-0 hover:bg-muted/40">
      <Link
        href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
        className="block min-w-0 flex-1 py-2.5 pl-3 pr-1 sm:pr-3"
      >
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="flex min-w-0 items-center gap-2 sm:w-32 sm:shrink-0">
            <CompanyLogo ticker={row.ticker} />
            <span className="truncate font-semibold tracking-tight">{row.ticker}</span>
          </span>
          <span className="hidden min-w-0 flex-1 truncate text-xs sm:block" style={{ color: "var(--al-on-surface-muted)" }}>
            {row.sectors.join(" · ") || "—"}
          </span>
          <span className="ml-auto w-20 shrink-0 text-right text-sm tabular-nums sm:ml-0">{priceText(row.price)}</span>
          <span className="w-14 shrink-0 text-right text-sm tabular-nums sm:w-16" style={{ color: pctColor(row.change_1d_pct) }}>
            {pctText(row.change_1d_pct)}
          </span>
          <span className="hidden w-16 shrink-0 text-right text-sm tabular-nums sm:block" style={{ color: pctColor(row.change_1w_pct) }}>
            {pctText(row.change_1w_pct)}
          </span>
          <span className="hidden w-14 shrink-0 text-right text-sm tabular-nums md:block" style={{ color: "var(--al-on-surface-muted)" }}>
            {volumeText(row.volume)}
          </span>
          <span className="hidden w-[9rem] shrink-0 justify-end gap-1 sm:flex">
            <OutcomeMark outcome={outcome} />
            <HorizonBadges horizons={signal?.horizons} />
            <SignalMark signal={signal} />
          </span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2 pl-8 sm:hidden">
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
