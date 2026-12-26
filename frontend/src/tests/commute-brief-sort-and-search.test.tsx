/**
 * 182nd Vitest Suite — Cycle 181 Track 181A:
 * CommuteBriefPanel Live Ticker Search & 4-Lens Setup Sort (`Priority / 1D Move / Conviction / A–Z`):
 * - Pure `filterAndSortCommuteRows` unit guarantees (immutability, case-insensitive
 *   ticker/displayName/name/sector search, HKEX numeric shorthand, 4-lens sort rules,
 *   null/non-finite last ordering, priority tie-breaking).
 * - Live `CommuteBriefPanel` UI integration (conditional visibility when `rows.length > 1`,
 *   search input + inline clear + empty-search reset, 4-lens ARIA + tick audio on lens change,
 *   live DOM reordering, `30s Read` & `Start 60s Blitz` queue order alignment, triage filter
 *   composition, solid brushed-gold Light/Dark styling, print hiding, mobile-safe layout,
 *   and permanent zero-glass / zero-blur / zero-duplicate-checkmark guards).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CommuteBriefPanel,
  clearCommuteCatalystCache,
  clearCommuteQuotesCache,
  clearCommuteRegimeCache,
  filterAndSortCommuteRows,
  type CommuteBriefRow,
  type CommuteFilterSortableRow,
  type CommuteSortMode,
} from "@/components/CommuteBriefPanel";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearLastSeenSnapshots } from "@/lib/thesis-drift-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { Signal, SignalCard } from "@/types/api";

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  createBatch: vi.fn(),
}));

let nextCardId = 1;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number | null,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-181a-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} earnings catalyst.`,
    key_risk: `${ticker} downside risk.`,
    confidence: 0.86,
    signal_type: "fundamental",
    conviction_stated: conviction !== null,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-24T00:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

/**
 * 4 cross-market setups spanning US (NVDA, LLY) & HKEX (0700.HK, 9988.HK):
 * Default priority order (activeMarket="us"):
 * 1. NVDA     (US, Action, 90% evid., avgConviction 3.5)
 * 2. 0700.HK  (HK, Action, 88% evid., avgConviction 5.0)
 * 3. LLY      (US, Watch,  84% evid., avgConviction 4.0)
 * 4. 9988.HK  (HK, Ignore, 78% evid., avgConviction null — unstated)
 */
function buildSortSearchCards(): SignalCard[] {
  return [
    makeCard("NVDA", 1, "BULLISH", 4, {
      confidence: 0.9,
      sector_context: "Semiconductors",
    }),
    makeCard("NVDA", 2, "BULLISH", 3, {
      confidence: 0.9,
      sector_context: "Semiconductors",
    }),

    makeCard("0700.HK", 1, "BULLISH", 5, {
      confidence: 0.88,
      sector_context: "China Internet",
    }),
    makeCard("0700.HK", 2, "BULLISH", 5, {
      confidence: 0.88,
      sector_context: "China Internet",
    }),

    makeCard("LLY", 1, "BULLISH", 4, {
      confidence: 0.84,
      sector_context: "Biopharma",
    }),
    makeCard("LLY", 2, "BEARISH", 4, {
      confidence: 0.84,
      sector_context: "Biopharma",
    }),

    makeCard("9988.HK", 1, "NEUTRAL", null, {
      confidence: 0.78,
      conviction_stated: false,
      sector_context: "E-Commerce Cloud",
    }),
    makeCard("9988.HK", 2, "NEUTRAL", null, {
      confidence: 0.78,
      conviction_stated: false,
      sector_context: "E-Commerce Cloud",
    }),
  ];
}

function getRenderedRowTickers(container: HTMLElement): string[] {
  const list = within(container).getByRole("list", {
    name: "Commute brief tickers",
  });
  return Array.from(list.querySelectorAll<HTMLLIElement>("li[data-testid^='commute-row-']")).map(
    (li) => (li.getAttribute("data-testid") ?? "").replace("commute-row-", ""),
  );
}

const FIXED_NOW = new Date("2026-12-24T00:15:00Z");

beforeEach(() => {
  nextCardId = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  vi.mocked(api.fetchMarketQuotes).mockReset();
  vi.mocked(api.fetchMarketCatalysts).mockReset();
  vi.mocked(api.fetchMarketRegime).mockReset();
  vi.mocked(api.fetchSignalCard).mockReset();
});

afterEach(() => {
  cleanup();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  vi.restoreAllMocks();
});

// ── Part A: Pure Helper `filterAndSortCommuteRows` (8 Tests) ─────────────────

describe("filterAndSortCommuteRows pure helper", () => {
  it("preserves exact original order by default ('priority') and never mutates the input array", () => {
    const input: CommuteFilterSortableRow[] = [
      { ticker: "NVDA", displayName: "NVIDIA", avgConviction: 3.5 },
      { ticker: "0700.HK", displayName: "Tencent 騰訊", avgConviction: 5 },
      { ticker: "AAPL", displayName: "Apple", avgConviction: 2 },
    ];
    const snapshot = input.map((r) => r.ticker);

    const outDefault = filterAndSortCommuteRows(input);
    const outPriority = filterAndSortCommuteRows(input, { sortBy: "priority" });

    expect(outDefault).not.toBe(input);
    expect(outDefault.map((r) => r.ticker)).toEqual(snapshot);
    expect(outPriority.map((r) => r.ticker)).toEqual(snapshot);
    expect(input.map((r) => r.ticker)).toEqual(snapshot);
  });

  it("filters case-insensitively with trimming across ticker, displayName, and name fallback", () => {
    const rows: CommuteFilterSortableRow[] = [
      { ticker: "NVDA", displayName: "NVIDIA" },
      { ticker: "0700.HK", displayName: "Tencent 騰訊" },
      { ticker: "AVGO", displayName: null, name: "Broadcom Inc." },
    ];

    expect(
      filterAndSortCommuteRows(rows, { query: "  nvda  " }).map((r) => r.ticker),
    ).toEqual(["NVDA"]);
    expect(
      filterAndSortCommuteRows(rows, { query: "TENCENT" }).map((r) => r.ticker),
    ).toEqual(["0700.HK"]);
    expect(
      filterAndSortCommuteRows(rows, { query: "騰訊" }).map((r) => r.ticker),
    ).toEqual(["0700.HK"]);
    expect(
      filterAndSortCommuteRows(rows, { query: "broadcom" }).map((r) => r.ticker),
    ).toEqual(["AVGO"]);
  });

  it("matches sector strings and SignalCard sector_context entries", () => {
    const rows: CommuteFilterSortableRow[] = [
      { ticker: "NVDA", displayName: "NVIDIA", sector: "Semiconductors" },
      {
        ticker: "LLY",
        displayName: "Eli Lilly",
        cards: [{ sector_context: "GLP-1 Biopharma" }],
      },
      { ticker: "MSFT", displayName: "Microsoft", sector: "Enterprise Cloud" },
    ];

    expect(
      filterAndSortCommuteRows(rows, { query: "semi" }).map((r) => r.ticker),
    ).toEqual(["NVDA"]);
    expect(
      filterAndSortCommuteRows(rows, { query: "biopharma" }).map((r) => r.ticker),
    ).toEqual(["LLY"]);
    expect(
      filterAndSortCommuteRows(rows, { query: "cloud" }).map((r) => r.ticker),
    ).toEqual(["MSFT"]);
  });

  it("supports HKEX numeric shorthand ('700', '00700', '5', '00005') without false positives", () => {
    const rows: CommuteFilterSortableRow[] = [
      { ticker: "0700.HK", displayName: "Tencent 騰訊" },
      { ticker: "0005.HK", displayName: "HSBC 滙豐" },
      { ticker: "0500.HK", displayName: "Sample HK 0500" },
      { ticker: "9988.HK", displayName: "Alibaba 阿里巴巴" },
      { ticker: "NVDA", displayName: "NVIDIA" },
    ];

    expect(
      filterAndSortCommuteRows(rows, { query: "700" }).map((r) => r.ticker),
    ).toEqual(["0700.HK"]);
    expect(
      filterAndSortCommuteRows(rows, { query: "00700" }).map((r) => r.ticker),
    ).toEqual(["0700.HK"]);
    expect(
      filterAndSortCommuteRows(rows, { query: "00700.hk" }).map((r) => r.ticker),
    ).toEqual(["0700.HK"]);
    expect(
      filterAndSortCommuteRows(rows, { query: "00005" }).map((r) => r.ticker),
    ).toEqual(["0005.HK"]);
    expect(
      filterAndSortCommuteRows(rows, { query: "  5.HK " }).map((r) => r.ticker),
    ).toEqual(["0005.HK"]);
  });

  it("sorts by largest absolute 1D move desc, breaking ties by priority index and ranking missing/null/non-finite strictly last", () => {
    const rows: CommuteFilterSortableRow[] = [
      { ticker: "NVDA" },
      { ticker: "0700.HK" },
      { ticker: "MSFT" },
      { ticker: "LLY" },
      { ticker: "AAPL" },
      { ticker: "9988.HK" },
      { ticker: "1299.HK" },
    ];
    const change1dByTicker = new Map<string, number | null | undefined>([
      ["NVDA", 3.0],
      ["0700.HK", -6.4],
      ["MSFT", null],
      ["LLY", -3.0],
      ["AAPL", 0],
      ["9988.HK", Number.NaN],
      ["1299.HK", Number.POSITIVE_INFINITY],
    ]);

    const sorted = filterAndSortCommuteRows(rows, {
      sortBy: "move",
      change1dByTicker,
    });

    // 0700.HK (6.4) > NVDA (3.0, orig idx 0) > LLY (3.0, orig idx 3) > AAPL (0.0)
    // Missing/null/NaN/Infinity strictly last in original priority order: MSFT, 9988.HK, 1299.HK
    expect(sorted.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "LLY",
      "AAPL",
      "MSFT",
      "9988.HK",
      "1299.HK",
    ]);
    // Input array untouched
    expect(rows[0].ticker).toBe("NVDA");
  });

  it("sorts by highest numeric conviction desc, supporting avgConviction/conviction, breaking ties by priority index, and placing null/missing last", () => {
    const rows: CommuteFilterSortableRow[] = [
      { ticker: "NVDA", avgConviction: 4.0 },
      { ticker: "9988.HK", avgConviction: null },
      { ticker: "0700.HK", avgConviction: 5.0 },
      { ticker: "LLY", conviction: 4.0 },
      { ticker: "MSFT", avgConviction: undefined },
      { ticker: "AAPL", avgConviction: Number.NaN },
      { ticker: "AMD", avgConviction: 2.5 },
    ];

    const sorted = filterAndSortCommuteRows(rows, { sortBy: "conviction" });

    expect(sorted.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "LLY",
      "AMD",
      "9988.HK",
      "MSFT",
      "AAPL",
    ]);
  });

  it("sorts alphabetically by ticker.localeCompare under 'alpha' without mutating input", () => {
    const rows: CommuteFilterSortableRow[] = [
      { ticker: "NVDA" },
      { ticker: "LLY" },
      { ticker: "9988.HK" },
      { ticker: "0700.HK" },
    ];

    const sorted = filterAndSortCommuteRows(rows, { sortBy: "alpha" });
    const expected = [...rows]
      .sort((a, b) => a.ticker.localeCompare(b.ticker))
      .map((r) => r.ticker);

    expect(sorted.map((r) => r.ticker)).toEqual(expected);
    expect(rows.map((r) => r.ticker)).toEqual([
      "NVDA",
      "LLY",
      "9988.HK",
      "0700.HK",
    ]);
  });

  it("composes query filtering with non-priority sorting and handles empty inputs cleanly", () => {
    const rows: CommuteBriefRow[] = [
      {
        ticker: "9988.HK",
        displayName: "Alibaba 阿里巴巴",
        market: "hk",
        consensusSignal: "BULLISH",
        bullish: 2,
        neutral: 0,
        bearish: 0,
        deskCount: 2,
        avgEvidencePct: 82,
        avgConviction: 3.0,
        bottomLine: "Cloud rebound.",
        bucket: "action",
        inWatchlist: false,
        comparePeer: "0700.HK",
      },
      {
        ticker: "0700.HK",
        displayName: "Tencent 騰訊",
        market: "hk",
        consensusSignal: "BULLISH",
        bullish: 2,
        neutral: 0,
        bearish: 0,
        deskCount: 2,
        avgEvidencePct: 88,
        avgConviction: 5.0,
        bottomLine: "Gaming margin expansion.",
        bucket: "action",
        inWatchlist: true,
        comparePeer: "9988.HK",
      },
      {
        ticker: "NVDA",
        displayName: "NVIDIA",
        market: "us",
        consensusSignal: "BULLISH",
        bullish: 2,
        neutral: 0,
        bearish: 0,
        deskCount: 2,
        avgEvidencePct: 90,
        avgConviction: 4.5,
        bottomLine: "Blackwell rack ramp.",
        bucket: "action",
        inWatchlist: true,
        comparePeer: "MSFT",
      },
    ];

    const hkByConviction = filterAndSortCommuteRows(rows, {
      query: ".hk",
      sortBy: "conviction",
    });
    expect(hkByConviction.map((r) => r.ticker)).toEqual(["0700.HK", "9988.HK"]);

    expect(filterAndSortCommuteRows([], { query: "NVDA", sortBy: "alpha" })).toEqual(
      [],
    );
    expect(
      filterAndSortCommuteRows(rows, { query: "NO_SUCH_SYMBOL", sortBy: "move" }),
    ).toEqual([]);
  });
});

// ── Part B: `CommuteBriefPanel` Live UI & Integration (12 Tests) ─────────────

describe("Cycle 181 Track 181A — CommuteBriefPanel Live Search & 4-Lens Sort Strip", () => {
  it("omits commute-search-and-sort while loading, empty, or with 1 row, and renders when rows.length > 1", () => {
    const cards = buildSortSearchCards();

    const loadingView = render(
      <CommuteBriefPanel cards={cards} activeMarket="us" isLoading now={FIXED_NOW} />,
    );
    expect(screen.queryByTestId("commute-search-and-sort")).not.toBeInTheDocument();
    loadingView.unmount();

    const emptyView = render(
      <CommuteBriefPanel cards={[]} activeMarket="us" now={FIXED_NOW} />,
    );
    expect(screen.queryByTestId("commute-search-and-sort")).not.toBeInTheDocument();
    emptyView.unmount();

    const singleRowView = render(
      <CommuteBriefPanel
        cards={[makeCard("NVDA", 1, "BULLISH", 4)]}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );
    expect(screen.queryByTestId("commute-search-and-sort")).not.toBeInTheDocument();
    singleRowView.unmount();

    // Multi-row brief with 1 US + 1 HKEX row: visible in combined (2 rows), hidden in US Only (1 row)
    render(
      <CommuteBriefPanel
        cards={[
          makeCard("NVDA", 1, "BULLISH", 4),
          makeCard("0700.HK", 1, "BULLISH", 5),
        ]}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );
    expect(screen.getByTestId("commute-search-and-sort")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("commute-scope-active"));
    expect(screen.queryByTestId("commute-search-and-sort")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("commute-scope-combined"));
    expect(screen.getByTestId("commute-search-and-sort")).toBeInTheDocument();
  });

  it("filters rows live by ticker, displayName, and HKEX numeric shorthand ('700' / '00700')", () => {
    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const input = within(panel).getByTestId("commute-search-input");
    expect(input).toHaveAttribute("type", "search");
    expect(input).toHaveAttribute("aria-label", "Filter commute setups");
    expect(input).toHaveAttribute("placeholder", "Filter ticker or name…");

    // Case-insensitive company name match
    fireEvent.change(input, { target: { value: "alibaba" } });
    expect(getRenderedRowTickers(panel)).toEqual(["9988.HK"]);

    // HKEX shorthand "700" -> 0700.HK
    fireEvent.change(input, { target: { value: "700" } });
    expect(getRenderedRowTickers(panel)).toEqual(["0700.HK"]);

    // HKEX 5-digit leading-zero shorthand "00700" -> 0700.HK
    fireEvent.change(input, { target: { value: "00700" } });
    expect(getRenderedRowTickers(panel)).toEqual(["0700.HK"]);

    // Sector context match ("biopharma" -> LLY)
    fireEvent.change(input, { target: { value: "biopharma" } });
    expect(getRenderedRowTickers(panel)).toEqual(["LLY"]);
  });

  it("conditionally shows commute-search-clear when non-empty, plays tick sound, and restores all rows", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const input = within(panel).getByTestId("commute-search-input");

    expect(within(panel).queryByTestId("commute-search-clear")).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "NVDA" } });
    expect(getRenderedRowTickers(panel)).toEqual(["NVDA"]);

    const clearBtn = within(panel).getByTestId("commute-search-clear");
    expect(clearBtn).toHaveAttribute("aria-label", "Clear commute search");

    fireEvent.click(clearBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(input).toHaveValue("");
    expect(within(panel).queryByTestId("commute-search-clear")).not.toBeInTheDocument();
    expect(getRenderedRowTickers(panel)).toEqual([
      "NVDA",
      "0700.HK",
      "LLY",
      "9988.HK",
    ]);
  });

  it("renders all 4 sort lenses with proper ARIA group/pressed/data-active states and fires tick sound strictly on lens change", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const sortBar = screen.getByTestId("commute-sort-bar");
    expect(sortBar).toHaveAttribute("role", "group");
    expect(sortBar).toHaveAttribute("aria-label", "Sort commute setups");

    const lenses: Array<{ id: CommuteSortMode; label: string }> = [
      { id: "priority", label: "Priority" },
      { id: "move", label: "1D Move" },
      { id: "conviction", label: "Conviction" },
      { id: "alpha", label: "A–Z" },
    ];

    for (const lens of lenses) {
      const btn = within(sortBar).getByTestId(`commute-sort-${lens.id}`);
      expect(btn).toHaveTextContent(lens.label);
      const isDefault = lens.id === "priority";
      expect(btn).toHaveAttribute("aria-pressed", String(isDefault));
      expect(btn).toHaveAttribute("data-active", String(isDefault));
    }

    // Re-clicking already-active Priority does NOT trigger desk audio
    fireEvent.click(within(sortBar).getByTestId("commute-sort-priority"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to A–Z fires tick exactly once
    const alphaBtn = within(sortBar).getByTestId("commute-sort-alpha");
    fireEvent.click(alphaBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(alphaBtn).toHaveAttribute("data-active", "true");
    expect(
      within(sortBar).getByTestId("commute-sort-priority"),
    ).toHaveAttribute("aria-pressed", "false");

    // Re-clicking active A–Z does NOT re-fire desk audio
    fireEvent.click(alphaBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
  });

  it("reorders rendered commute rows alphabetically on A–Z and restores triage priority order on Priority", () => {
    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const defaultOrder = getRenderedRowTickers(panel);
    expect(defaultOrder).toEqual(["NVDA", "0700.HK", "LLY", "9988.HK"]);

    fireEvent.click(within(panel).getByTestId("commute-sort-alpha"));
    const expectedAlpha = [...defaultOrder].sort((a, b) => a.localeCompare(b));
    expect(getRenderedRowTickers(panel)).toEqual(expectedAlpha);

    fireEvent.click(within(panel).getByTestId("commute-sort-priority"));
    expect(getRenderedRowTickers(panel)).toEqual(defaultOrder);
  });

  it("reorders rendered commute rows by Conviction desc with unstated/null conviction ranked strictly last", () => {
    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    fireEvent.click(within(panel).getByTestId("commute-sort-conviction"));

    // 0700.HK (5.0) > LLY (4.0) > NVDA (3.5) > 9988.HK (null)
    expect(getRenderedRowTickers(panel)).toEqual([
      "0700.HK",
      "LLY",
      "NVDA",
      "9988.HK",
    ]);
  });

  it("reorders rendered commute rows by largest absolute 1D Move desc using live quotes, ranking missing quotes strictly last", async () => {
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "HKEX", currency: "HKD" },
          scanned_at: 1766500000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              name: "Tencent",
              sectors: ["China Internet"],
              price: 420.0,
              change_1d_pct: -5.4,
              change_1w_pct: -2.1,
              volume: 18500000,
              error: null,
            },
            // 9988.HK intentionally omitted (missing quote -> ranked last)
          ],
        };
      }
      return {
        market: { id: "us", name: "US", currency: "USD" },
        scanned_at: 1766500000,
        count: 2,
        rows: [
          {
            ticker: "NVDA",
            name: "NVIDIA",
            sectors: ["Semiconductors"],
            price: 145.0,
            change_1d_pct: 1.2,
            change_1w_pct: 4.5,
            volume: 42000000,
            error: null,
          },
          {
            ticker: "LLY",
            name: "Eli Lilly",
            sectors: ["Biopharma"],
            price: 820.0,
            change_1d_pct: 3.8,
            change_1w_pct: 5.1,
            volume: 3900000,
            error: null,
          },
        ],
      };
    });

    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    await waitFor(() => {
      expect(
        within(panel).getByTestId("commute-move-1d-0700.HK"),
      ).toBeInTheDocument();
    });

    fireEvent.click(within(panel).getByTestId("commute-sort-move"));

    // |-5.4%| (0700.HK) > |+3.8%| (LLY) > |+1.2%| (NVDA) > missing (9988.HK)
    expect(getRenderedRowTickers(panel)).toEqual([
      "0700.HK",
      "LLY",
      "NVDA",
      "9988.HK",
    ]);
  });

  it("steps both 30s Read visibleTickerQueue and Start 60s Blitz in the exact filtered & sorted order", () => {
    const onQuickBrief = vi.fn();

    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        onQuickBrief={onQuickBrief}
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");

    // 1. Sort by Conviction -> 0700.HK, LLY, NVDA, 9988.HK
    fireEvent.click(within(panel).getByTestId("commute-sort-conviction"));

    const llyRow = within(panel).getByTestId("commute-row-LLY");
    fireEvent.click(
      within(llyRow).getByRole("button", { name: /30s Read for LLY/i }),
    );
    expect(onQuickBrief).toHaveBeenLastCalledWith("LLY", [
      "0700.HK",
      "LLY",
      "NVDA",
      "9988.HK",
    ]);

    const blitzBtn = within(panel).getByTestId("commute-start-blitz-btn");
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (4 left)");
    fireEvent.click(blitzBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("0700.HK", [
      "0700.HK",
      "LLY",
      "NVDA",
      "9988.HK",
    ]);

    // 2. Narrow with search ".hk" while still sorted by Conviction -> 0700.HK, 9988.HK
    fireEvent.change(within(panel).getByTestId("commute-search-input"), {
      target: { value: ".hk" },
    });
    expect(blitzBtn).toHaveTextContent("Start 60s Blitz (2 left)");
    fireEvent.click(blitzBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("0700.HK", [
      "0700.HK",
      "9988.HK",
    ]);
  });

  it("renders commute-empty-search when a search query matches 0 setups and recovers cleanly via Reset search", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onQuickBrief = vi.fn();

    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        onQuickBrief={onQuickBrief}
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const input = within(panel).getByTestId("commute-search-input");

    fireEvent.change(input, { target: { value: "  ZZZZ  " } });

    const emptySearch = within(panel).getByTestId("commute-empty-search");
    expect(emptySearch).toBeInTheDocument();
    expect(emptySearch).toHaveTextContent('No commute setups match "ZZZZ".');
    expect(
      within(panel).queryByTestId("commute-empty-state"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-start-blitz-btn"),
    ).not.toBeInTheDocument();
    // Toolbar stays visible so user can edit or reset search immediately
    expect(
      within(panel).getByTestId("commute-search-and-sort"),
    ).toBeInTheDocument();

    const resetBtn = within(emptySearch).getByTestId("commute-search-reset-btn");
    expect(resetBtn).toHaveTextContent("Reset search");

    fireEvent.click(resetBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(input).toHaveValue("");
    expect(
      within(panel).queryByTestId("commute-empty-search"),
    ).not.toBeInTheDocument();
    expect(getRenderedRowTickers(panel)).toEqual([
      "NVDA",
      "0700.HK",
      "LLY",
      "9988.HK",
    ]);
  });

  it("composes live search and sort cleanly with triage bucket tabs and Unreviewed (N) filter", () => {
    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        reviewedTickers={new Set(["NVDA"])}
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const triageGroup = within(panel).getByRole("group", {
      name: /action triage buckets/i,
    });

    // Action / Review has NVDA (3.5 conv) and 0700.HK (5.0 conv)
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Action \/ Review/i }),
    );
    expect(getRenderedRowTickers(panel)).toEqual(["NVDA", "0700.HK"]);

    // Sort by Conviction inside Action / Review -> 0700.HK first, NVDA second
    fireEvent.click(within(panel).getByTestId("commute-sort-conviction"));
    expect(getRenderedRowTickers(panel)).toEqual(["0700.HK", "NVDA"]);

    // Enable Unreviewed filter -> hides reviewed NVDA, leaves 0700.HK
    fireEvent.click(within(panel).getByTestId("commute-unreviewed-filter-btn"));
    expect(getRenderedRowTickers(panel)).toEqual(["0700.HK"]);

    // Search "nvda" while NVDA is filtered out by Unreviewed -> crisp empty-search state
    fireEvent.change(within(panel).getByTestId("commute-search-input"), {
      target: { value: "nvda" },
    });
    expect(within(panel).getByTestId("commute-empty-search")).toHaveTextContent(
      'No commute setups match "nvda".',
    );
  });

  it("applies high-contrast solid brushed-gold active/inactive styling, print:hidden, mobile-safe classes, and zero .al-chip-btn on sort lenses", () => {
    render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const strip = screen.getByTestId("commute-search-and-sort");
    expect(strip).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-col",
      "gap-2",
      "sm:flex-row",
      "sm:flex-wrap",
      "sm:items-center",
      "sm:justify-between",
    );

    const searchWrapper = within(strip).getByTestId("commute-search-wrapper");
    expect(searchWrapper).toHaveClass("w-full", "min-w-0", "max-w-full");
    expect(searchWrapper.className).toContain("sm:min-w-[200px]");
    expect(searchWrapper.className).toContain("sm:flex-1");

    const priorityBtn = within(strip).getByTestId("commute-sort-priority");
    const moveBtn = within(strip).getByTestId("commute-sort-move");
    const convBtn = within(strip).getByTestId("commute-sort-conviction");
    const alphaBtn = within(strip).getByTestId("commute-sort-alpha");

    // Active Priority styling (high-contrast solid Light + Dark brushed gold)
    expect(priorityBtn.className).toContain("border-[var(--al-gold)]");
    expect(priorityBtn.className).toContain("bg-[#fef9eb]");
    expect(priorityBtn.className).toContain("text-[#7c5a00]");
    expect(priorityBtn.className).toContain("dark:bg-[#241d0c]");
    expect(priorityBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive lens styling
    for (const inactiveBtn of [moveBtn, convBtn, alphaBtn]) {
      expect(inactiveBtn.className).toContain("border-[var(--al-outline)]");
      expect(inactiveBtn.className).toContain("bg-[var(--al-surface-elevated)]");
      expect(inactiveBtn.className).toContain("text-[var(--al-on-surface-muted)]");
    }

    // Strictly ZERO .al-chip-btn on all 4 sort buttons
    for (const btn of [priorityBtn, moveBtn, convBtn, alphaBtn]) {
      expect(btn.className).not.toContain("al-chip-btn");
    }
  });

  it("enforces static and DOM zero .al-glass, zero backdrop-blur, and zero duplicate checkmarks across search, empty-search, and all 4 sort lenses", () => {
    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/CommuteBriefPanel.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/backdrop-blur/);

    const { container } = render(
      <CommuteBriefPanel
        cards={buildSortSearchCards()}
        activeMarket="us"
        reviewedTickers={new Set(["NVDA", "0700.HK"])}
        now={FIXED_NOW}
      />,
    );

    const assertDomClean = () => {
      expect(container.querySelector(".al-glass")).toBeNull();
      for (const el of Array.from(container.querySelectorAll("*"))) {
        const cls = el.getAttribute("class") ?? "";
        expect(cls).not.toMatch(/\bal-glass\b/);
        expect(cls).not.toMatch(/backdrop-blur/i);
      }
      // Every reviewed check badge has strictly one checkmark (no duplicated ✓ + SVG Check)
      for (const check of screen.queryAllByTestId("commute-reviewed-check")) {
        expect(check.textContent?.trim()).toBe("✓");
        expect(check.querySelector("svg")).toBeNull();
      }
    };

    assertDomClean();

    // Switch through all 4 sort lenses
    for (const id of ["move", "conviction", "alpha", "priority"] as const) {
      fireEvent.click(screen.getByTestId(`commute-sort-${id}`));
      assertDomClean();
    }

    // Active search & empty-search states
    const input = screen.getByTestId("commute-search-input");
    fireEvent.change(input, { target: { value: "00700" } });
    assertDomClean();

    fireEvent.change(input, { target: { value: "UNMATCHED_XYZ" } });
    expect(screen.getByTestId("commute-empty-search")).toBeInTheDocument();
    assertDomClean();
  });
});
