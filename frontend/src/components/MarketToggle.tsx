"use client";

import { useMemo } from "react";

import { playDeskSound } from "@/lib/desk-audio";
import {
  MARKET_LABELS,
  marketForTicker,
  useMarket,
  type MarketId,
} from "@/lib/market-context";
import { usePortfolioState } from "@/lib/portfolio-store";

const MARKETS: MarketId[] = ["us", "hk"];

/**
 * Pure helper counting held positions (`shares > 0`) split cleanly by market
 * (`{ us, hk }`) via `marketForTicker`. Strictly integer counts — zero dollar
 * or cost values are ever read or exposed.
 */
export function countHoldingsByMarket(
  holdings: ReadonlyArray<{ ticker: string; shares: number }>,
): Record<MarketId, number> {
  const counts: Record<MarketId, number> = { us: 0, hk: 0 };
  for (const holding of holdings) {
    if (
      !holding ||
      typeof holding.ticker !== "string" ||
      holding.ticker.trim() === "" ||
      typeof holding.shares !== "number" ||
      !Number.isFinite(holding.shares) ||
      holding.shares <= 0
    ) {
      continue;
    }
    counts[marketForTicker(holding.ticker)] += 1;
  }
  return counts;
}

/**
 * MarketToggle — global US / HK switch shown in the header.
 *
 * The selected market scopes quick-picks, sector reads and benchmarks across
 * every page via the MarketProvider context, while surfacing privacy-safe
 * integer held-position counts per market with tactile desk audio cues.
 */
export function MarketToggle() {
  const { market, setMarket } = useMarket();
  const portfolioState = usePortfolioState();

  const counts = useMemo(
    () => countHoldingsByMarket(portfolioState.holdings),
    [portfolioState.holdings],
  );

  return (
    <div
      role="group"
      aria-label="Market"
      className="inline-flex items-center rounded-full border border-border bg-white p-0.5 text-xs dark:bg-[#161e2e] print:hidden"
    >
      {MARKETS.map((m) => {
        const active = market === m;
        const heldCount = counts[m];
        const label =
          heldCount > 0
            ? `${MARKET_LABELS[m].name} (${heldCount} held)`
            : MARKET_LABELS[m].name;
        return (
          <button
            key={m}
            type="button"
            data-testid={`market-toggle-${m}`}
            aria-pressed={active}
            aria-label={label}
            onClick={() => {
              if (m === market) return;
              playDeskSound("tick");
              setMarket(m);
            }}
            title={label}
            className={
              active
                ? "inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 font-semibold text-foreground shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                : "inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-muted-foreground transition-all duration-150 hover:bg-slate-100 hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-[#1e293b]"
            }
            style={
              active
                ? { background: "var(--al-gold)", color: "#1a1206" }
                : undefined
            }
          >
            <span>{MARKET_LABELS[m].short}</span>
            {heldCount > 0 && (
              <>
                {" "}
                <span
                  data-testid={`market-toggle-count-${m}`}
                  aria-hidden="true"
                  className={
                    active
                      ? "inline-flex min-w-[1.125rem] items-center justify-center rounded-full bg-[#fef9eb] px-1 text-[10px] font-bold leading-4 tabular-nums text-[#1a1206]"
                      : "inline-flex min-w-[1.125rem] items-center justify-center rounded-full bg-slate-100 px-1 text-[10px] font-semibold leading-4 tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }
                >
                  {heldCount}
                </span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
