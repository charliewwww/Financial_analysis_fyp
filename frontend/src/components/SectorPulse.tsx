"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, TrendingDown, TrendingUp } from "lucide-react";

import { fetchMarketSectors, type SectorMover, type SectorRead } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { useMarket } from "@/lib/market-context";
import { usePinnedTickers } from "@/lib/pinned-tickers-store";
import { usePortfolioState } from "@/lib/portfolio-store";
import { MetricChip, Pill } from "@/components/primitives";
import { ErrorState, EmptyState } from "@/components/StateMessage";
import { Skeleton } from "@/components/ui/skeleton";

export type SectorPulseSortMode = "default" | "perf_1w" | "breadth";

const SECTOR_SORT_OPTIONS: ReadonlyArray<{
  id: SectorPulseSortMode;
  label: string;
}> = [
  { id: "default", label: "Default" },
  { id: "perf_1w", label: "1W Perf" },
  { id: "breadth", label: "Breadth %" },
];

const TOOLBAR_PILL_BASE_CLASS =
  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60";
const TOOLBAR_PILL_ACTIVE_CLASS =
  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";
const TOOLBAR_PILL_INACTIVE_CLASS =
  "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)]/60 hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white";

function normalizeSectorTicker(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function canonicalizeSectorTicker(raw: string | null | undefined): string {
  const compact = normalizeSectorTicker(raw);
  if (!compact) return "";
  const hkMatch = /^0*(\d{1,5})\.HK$/.exec(compact);
  if (hkMatch) {
    const num = Number.parseInt(hkMatch[1], 10);
    if (Number.isFinite(num) && num > 0) {
      const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
      return `${padded}.HK`;
    }
  }
  return compact;
}

/**
 * Pure helper computing clamped integer advancer breadth percentage (`0..100`),
 * returning `null` whenever `total <= 0` or either input is non-finite.
 */
export function computeSectorBreadthPct(
  advancers: number,
  total: number,
): number | null {
  if (
    typeof advancers !== "number" ||
    typeof total !== "number" ||
    !Number.isFinite(advancers) ||
    !Number.isFinite(total) ||
    total <= 0
  ) {
    return null;
  }
  const rounded = Math.round((advancers / total) * 100);
  return Math.max(0, Math.min(100, rounded));
}

/**
 * Pure helper selecting the first distinct valid top & bottom mover tickers
 * (normalized uppercase), returning `null` if either is missing or identical.
 */
export function selectSectorComparePair(
  sector: Pick<SectorRead, "top_movers" | "bottom_movers">,
): { leader: string; laggard: string } | null {
  const leader = normalizeSectorTicker(sector.top_movers?.[0]?.ticker);
  const laggard = normalizeSectorTicker(sector.bottom_movers?.[0]?.ticker);
  if (!leader || !laggard) return null;
  if (
    leader === laggard ||
    canonicalizeSectorTicker(leader) === canonicalizeSectorTicker(laggard)
  ) {
    return null;
  }
  return { leader, laggard };
}

function buildHeldTickerKeys(
  holdings: ReadonlyArray<{ ticker: string; shares: number }>,
): Set<string> {
  const set = new Set<string>();
  for (const holding of holdings) {
    if (
      typeof holding.shares !== "number" ||
      !Number.isFinite(holding.shares) ||
      holding.shares <= 0
    ) {
      continue;
    }
    const key = canonicalizeSectorTicker(holding.ticker);
    if (key) set.add(key);
  }
  return set;
}

function finiteNumberOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getSectorPerf1w(sector: SectorRead): number | null {
  return (
    finiteNumberOrNull(sector.cap_weighted_change_1w_pct) ??
    finiteNumberOrNull(sector.instrument?.change_1w_pct)
  );
}

function compareNullableDesc(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (a !== b) return b - a;
  return 0;
}

/**
 * Pure helper checking whether any top or bottom mover in `sector` matches a
 * canonicalized ticker in `heldKeys` (normalizing US case and HKEX zero-padding).
 */
export function sectorContainsBookHolding(
  sector: Pick<SectorRead, "top_movers" | "bottom_movers">,
  heldKeys: ReadonlySet<string>,
): boolean {
  if (!heldKeys || heldKeys.size === 0) return false;
  const movers = [
    ...(sector.top_movers ?? []),
    ...(sector.bottom_movers ?? []),
  ];
  if (movers.length === 0) return false;

  let normalizedHeld: Set<string> | null = null;
  for (const mover of movers) {
    const canonical = canonicalizeSectorTicker(mover?.ticker);
    if (!canonical) continue;
    if (heldKeys.has(canonical)) return true;
    if (normalizedHeld === null) {
      normalizedHeld = new Set<string>();
      for (const rawKey of heldKeys) {
        const key = canonicalizeSectorTicker(rawKey);
        if (key) normalizedHeld.add(key);
      }
    }
    if (normalizedHeld.has(canonical)) return true;
  }
  return false;
}

/**
 * Pure non-mutating deterministic sector sorter supporting API default order,
 * 1-week performance (cap-weighted with ETF fallback), and advancer breadth %.
 */
export function sortSectorReads(
  sectors: readonly SectorRead[],
  sortBy: SectorPulseSortMode,
): SectorRead[] {
  if (sortBy === "default") {
    return [...sectors];
  }

  const decorated = sectors.map((sector, index) => ({
    sector,
    index,
    perf1w: getSectorPerf1w(sector),
    breadth: computeSectorBreadthPct(
      sector.breadth?.advancers,
      sector.breadth?.total,
    ),
  }));

  decorated.sort((a, b) => {
    if (sortBy === "perf_1w") {
      const primary = compareNullableDesc(a.perf1w, b.perf1w);
      if (primary !== 0) return primary;
      const secondary = compareNullableDesc(a.breadth, b.breadth);
      if (secondary !== 0) return secondary;
      return a.index - b.index;
    }

    const primary = compareNullableDesc(a.breadth, b.breadth);
    if (primary !== 0) return primary;
    const secondary = compareNullableDesc(a.perf1w, b.perf1w);
    if (secondary !== 0) return secondary;
    return a.index - b.index;
  });

  return decorated.map((item) => item.sector);
}

function pct(value: number | null): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function ChangeValue({ value }: { value: number | null }) {
  if (value == null || Number.isNaN(value)) return <span>—</span>;
  const tone =
    value > 0
      ? "var(--al-bullish)"
      : value < 0
        ? "var(--al-bearish)"
        : "var(--al-on-surface-muted)";
  return (
    <span style={{ color: tone }} className="inline-flex items-center gap-1">
      {value > 0 ? (
        <TrendingUp className="size-3.5 shrink-0" aria-hidden />
      ) : value < 0 ? (
        <TrendingDown className="size-3.5 shrink-0" aria-hidden />
      ) : null}
      {pct(value)}
    </span>
  );
}

export function SectorPulseCard({ sector }: { sector: SectorRead }) {
  const magneticProps = useMagneticPointerProps<HTMLElement>();
  const portfolio = usePortfolioState();
  const pinnedTickers = usePinnedTickers();

  const heldKeys = useMemo(
    () => buildHeldTickerKeys(portfolio.holdings),
    [portfolio.holdings],
  );

  const pinnedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const ticker of pinnedTickers) {
      const key = canonicalizeSectorTicker(ticker);
      if (key) set.add(key);
    }
    return set;
  }, [pinnedTickers]);

  const { advancers, decliners, total } = sector.breadth;
  const breadthPct = computeSectorBreadthPct(advancers, total);
  const comparePair = selectSectorComparePair(sector);
  const hasMovers =
    sector.top_movers.length > 0 || sector.bottom_movers.length > 0;

  const breadthTone =
    breadthPct == null
      ? "neutral"
      : breadthPct >= 60
        ? "emerald"
        : breadthPct >= 40
          ? "gold"
          : "crimson";

  const breadthColor =
    breadthTone === "emerald"
      ? "var(--al-bullish)"
      : breadthTone === "gold"
        ? "var(--al-gold)"
        : "var(--al-bearish)";

  const breadthFillClass =
    breadthTone === "emerald"
      ? "bg-emerald-600 dark:bg-emerald-500"
      : breadthTone === "gold"
        ? "bg-[var(--al-gold)]"
        : "bg-rose-700 dark:bg-rose-500";

  const renderMoverPill = (m: SectorMover, slot: "top" | "bot") => {
    const canonical = canonicalizeSectorTicker(m.ticker);
    const isInBook = canonical !== "" && heldKeys.has(canonical);
    const isPinned = canonical !== "" && pinnedKeys.has(canonical);
    const tone = slot === "top" ? "var(--al-bullish)" : "var(--al-bearish)";
    const titleParts = [
      `Open ${m.ticker} on Decision Desk (${pct(m.change_1w_pct)} 1W)`,
    ];
    if (isInBook) titleParts.push("In Book");
    if (isPinned) titleParts.push("Pinned");

    return (
      <Link
        key={`${slot}-${m.ticker}`}
        href={`/tickers?ticker=${encodeURIComponent(m.ticker)}`}
        data-testid={`sector-pulse-mover-${m.ticker}`}
        data-in-book={isInBook ? "true" : undefined}
        data-pinned={isPinned ? "true" : undefined}
        title={titleParts.join(" · ")}
        className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 font-mono text-xs tabular-nums transition-colors hover:border-[var(--al-gold)]/60 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#0f172a] dark:hover:bg-[#1e293b]"
        style={{ color: tone }}
      >
        {slot === "top" ? (
          <TrendingUp className="size-3 shrink-0" aria-hidden />
        ) : (
          <TrendingDown className="size-3 shrink-0" aria-hidden />
        )}
        <span className="font-semibold text-foreground">{m.ticker}</span>
        <span>{pct(m.change_1w_pct)}</span>
        {isInBook ? (
          <span
            data-testid={`sector-pulse-in-book-${m.ticker}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold leading-none text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
          >
            <span
              aria-hidden="true"
              className="inline-block size-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400"
            />
            <span>In Book</span>
          </span>
        ) : null}
        {isPinned ? (
          <span
            data-testid={`sector-pulse-pinned-${m.ticker}`}
            aria-label="Pinned"
            className="inline-flex shrink-0 items-center font-sans text-[11px] font-bold leading-none"
            style={{ color: "var(--al-gold)" }}
          >
            ★
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <article
      data-testid={`sector-pulse-card-${sector.id}`}
      {...magneticProps}
      className="al-magnetic-card min-w-0 max-w-full space-y-4 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-5 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
    >
      <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg">{sector.name}</h3>
          <p
            className="mt-0.5 truncate text-xs"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {sector.instrument.name} · {sector.instrument.ticker}
          </p>
        </div>
        <Pill variant="gray" className="shrink-0">
          {sector.constituent_count} names
        </Pill>
      </div>

      <div className="grid min-w-0 max-w-full gap-3 sm:grid-cols-3">
        <MetricChip
          className="min-w-0 bg-slate-50 dark:bg-[#0f172a]"
          label="Index / ETF · 1-week"
          value={<ChangeValue value={sector.instrument.change_1w_pct} />}
          sub={
            sector.instrument.price != null
              ? `level ${sector.instrument.price}`
              : "the sector instrument"
          }
        />
        <MetricChip
          className="min-w-0 bg-slate-50 dark:bg-[#0f172a]"
          label="Cap-weighted basket · 1-week"
          value={<ChangeValue value={sector.cap_weighted_change_1w_pct} />}
          sub="weighted by market cap"
        />
        <MetricChip
          className="min-w-0 bg-slate-50 dark:bg-[#0f172a]"
          label="Breadth"
          value={total > 0 ? `${advancers} up · ${decliners} down` : "—"}
          sub={`of ${total} priced names`}
        />
      </div>

      {breadthPct !== null ? (
        <div
          data-testid={`sector-pulse-breadth-bar-${sector.id}`}
          data-breadth-pct={breadthPct}
          data-breadth-tone={breadthTone}
          className="min-w-0 max-w-full space-y-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 text-xs">
            <span
              className="text-[10px] font-bold uppercase tracking-wider"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Advancer breadth
            </span>
            <span
              className="font-mono text-xs font-semibold tabular-nums"
              style={{ color: breadthColor }}
            >
              {breadthPct}% advancing
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`${sector.name} advancer breadth`}
            aria-valuenow={breadthPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          >
            <div
              data-testid={`sector-pulse-breadth-fill-${sector.id}`}
              data-tone={breadthTone}
              className={`h-full rounded-full transition-all duration-300 ${breadthFillClass}`}
              style={{ width: `${breadthPct}%`, backgroundColor: breadthColor }}
            />
          </div>
        </div>
      ) : null}

      {hasMovers ? (
        <div className="flex min-w-0 max-w-full flex-wrap gap-2 pt-1 text-xs">
          {sector.top_movers.map((m) => renderMoverPill(m, "top"))}
          {sector.bottom_movers.map((m) => renderMoverPill(m, "bot"))}
        </div>
      ) : null}

      {comparePair ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-3 print:hidden">
          <span
            className="min-w-0 truncate text-[11px]"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Leader vs laggard
          </span>
          <Link
            href={`/tickers?ticker=${encodeURIComponent(comparePair.leader)}&compare=${encodeURIComponent(comparePair.laggard)}`}
            data-testid={`sector-pulse-compare-${sector.id}`}
            className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 font-mono text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710] print:hidden"
          >
            <ArrowLeftRight className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              Compare {comparePair.leader} vs {comparePair.laggard}
            </span>
          </Link>
        </div>
      ) : null}
    </article>
  );
}

/**
 * SectorPulse — the market-structure overview grid (breadth, movers,
 * cap-weighted performance). Extracted so it can be shown both on the standalone
 * Sectors route and embedded inside the Stocks page's Sector tab.
 */
export function SectorPulse() {
  const { market } = useMarket();
  const portfolio = usePortfolioState();
  const [sortSelection, setSortSelection] = useState<{
    market: string;
    sortMode: SectorPulseSortMode;
  }>({ market, sortMode: "default" });
  const [bookFilterSelection, setBookFilterSelection] = useState<{
    market: string;
    bookOnly: boolean;
  }>({ market, bookOnly: false });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["market-sectors", market],
    queryFn: () => fetchMarketSectors(market),
    staleTime: 5 * 60 * 1000,
  });

  const sectors = useMemo(() => data?.sectors ?? [], [data?.sectors]);

  const heldKeys = useMemo(
    () => buildHeldTickerKeys(portfolio.holdings),
    [portfolio.holdings],
  );

  const bookSectorCount = useMemo(() => {
    if (heldKeys.size === 0) return 0;
    let count = 0;
    for (const sector of sectors) {
      if (sectorContainsBookHolding(sector, heldKeys)) {
        count += 1;
      }
    }
    return count;
  }, [sectors, heldKeys]);

  const sortMode: SectorPulseSortMode =
    sortSelection.market === market ? sortSelection.sortMode : "default";
  const bookOnly =
    bookFilterSelection.market === market
      ? bookFilterSelection.bookOnly
      : false;
  const effectiveBookOnly =
    sectors.length > 1 && bookOnly && bookSectorCount > 0;

  const visibleSectors = useMemo(() => {
    const filtered = effectiveBookOnly
      ? sectors.filter((sector) => sectorContainsBookHolding(sector, heldKeys))
      : sectors;
    return sortSectorReads(filtered, sortMode);
  }, [sectors, effectiveBookOnly, heldKeys, sortMode]);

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
      <div
        className="grid min-w-0 max-w-full gap-4 md:grid-cols-2"
        data-testid="sector-pulse-loading"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-44 w-full" />
        ))}
      </div>
    );
  }

  if (sectors.length === 0) {
    return <EmptyState title="No sectors configured for this market" />;
  }

  return (
    <div className="min-w-0 max-w-full space-y-4">
      {sectors.length > 1 ? (
        <div
          data-testid="sector-pulse-toolbar"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white px-4 py-3 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] print:hidden"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <span
              className="text-[10px] font-bold uppercase tracking-wider"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Sort
            </span>
            <div
              role="group"
              aria-label="Sort market sectors"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {SECTOR_SORT_OPTIONS.map((option) => {
                const isActive = sortMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`sector-pulse-sort-${option.id}`}
                    aria-pressed={isActive}
                    onClick={() => {
                      playDeskSound("tick");
                      setSortSelection({ market, sortMode: option.id });
                    }}
                    className={`${TOOLBAR_PILL_BASE_CLASS} ${
                      isActive
                        ? TOOLBAR_PILL_ACTIVE_CLASS
                        : TOOLBAR_PILL_INACTIVE_CLASS
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {bookSectorCount > 0 ? (
              <button
                type="button"
                data-testid="sector-pulse-book-filter"
                aria-pressed={effectiveBookOnly}
                onClick={() => {
                  playDeskSound("tick");
                  setBookFilterSelection({
                    market,
                    bookOnly: !effectiveBookOnly,
                  });
                }}
                className={`${TOOLBAR_PILL_BASE_CLASS} ${
                  effectiveBookOnly
                    ? TOOLBAR_PILL_ACTIVE_CLASS
                    : TOOLBAR_PILL_INACTIVE_CLASS
                }`}
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400"
                />
                <span>My Book ({bookSectorCount})</span>
              </button>
            ) : null}
          </div>

          <span
            data-testid="sector-pulse-count"
            className="inline-flex shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 font-mono text-xs tabular-nums text-slate-600 dark:bg-[#0f172a] dark:text-slate-300"
          >
            {effectiveBookOnly
              ? `Showing ${visibleSectors.length} of ${sectors.length} sectors`
              : `${sectors.length} sectors`}
          </span>
        </div>
      ) : null}

      <div
        className="grid min-w-0 max-w-full gap-4 md:grid-cols-2"
        data-testid="sector-pulse-grid"
        data-market={market}
        data-sort-mode={sortMode}
      >
        {visibleSectors.map((s) => (
          <SectorPulseCard key={s.id} sector={s} />
        ))}
      </div>
    </div>
  );
}
