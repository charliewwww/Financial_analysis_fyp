/**
 * Unit & component tests for Cycle 193 — Track 193B (`SectorPulse`):
 * - Pure helpers: `computeSectorRotationSummary` & `buildSectorPulseMarkdown`
 * - Derived Sector Rotation Breadth Summary Strip (`sector-rotation-summary`)
 * - 1-click `Copy Pulse` Markdown brief button (`sector-pulse-copy-btn`)
 * - Audio cues (`complete`), 2000ms solid emerald confirmation, unmount safety,
 *   zero money/privacy leaks, and museum-editorial mobile-safe craft invariants.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SectorPulse,
  buildSectorPulseMarkdown,
  computeSectorRotationSummary,
} from "@/components/SectorPulse";
import * as api from "@/lib/api";
import type { SectorRead } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket, type MarketId } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";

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

function makeSector(overrides: Partial<SectorRead> = {}): SectorRead {
  return {
    id: "ai-semis",
    name: "AI & Semiconductors",
    instrument: {
      ticker: "SMH",
      name: "VanEck Semiconductor ETF",
      price: 254.8,
      change_1w_pct: 3.45,
      change_1m_pct: 8.12,
    },
    cap_weighted_change_1w_pct: 4.18,
    breadth: { advancers: 8, decliners: 2, total: 10 },
    constituent_count: 10,
    top_movers: [
      { ticker: "NVDA", price: 196.4, change_1w_pct: 6.25, market_cap: 3_200e9 },
      { ticker: "AVGO", price: 221.1, change_1w_pct: 4.1, market_cap: 1_040e9 },
    ],
    bottom_movers: [
      { ticker: "INTC", price: 21.5, change_1w_pct: -4.8, market_cap: 92e9 },
    ],
    ...overrides,
  };
}

function makeUsSectorsFixture(): SectorRead[] {
  return [
    makeSector({
      id: "energy",
      name: "Energy & Power",
      instrument: {
        ticker: "XLE",
        name: "Energy Select Sector SPDR",
        price: 92.4,
        change_1w_pct: 1.05,
        change_1m_pct: 3.1,
      },
      cap_weighted_change_1w_pct: 1.2,
      breadth: { advancers: 9, decliners: 1, total: 10 },
      top_movers: [
        { ticker: "XOM", price: 118.2, change_1w_pct: 2.1, market_cap: 520e9 },
      ],
      bottom_movers: [
        { ticker: "SLB", price: 42.6, change_1w_pct: -1.1, market_cap: 61e9 },
      ],
    }),
    makeSector({
      id: "ai-semis",
      name: "AI & Semiconductors",
      cap_weighted_change_1w_pct: 4.18,
      breadth: { advancers: 8, decliners: 2, total: 10 },
      top_movers: [
        { ticker: "NVDA", price: 196.4, change_1w_pct: 6.25, market_cap: 3_200e9 },
      ],
      bottom_movers: [
        { ticker: "INTC", price: 21.5, change_1w_pct: -4.8, market_cap: 92e9 },
      ],
    }),
    makeSector({
      id: "cloud-software",
      name: "Cloud & Software",
      instrument: {
        ticker: "IGV",
        name: "iShares Expanded Tech-Software ETF",
        price: 98.4,
        change_1w_pct: -1.15,
        change_1m_pct: 2.3,
      },
      cap_weighted_change_1w_pct: -0.85,
      breadth: { advancers: 3, decliners: 7, total: 10 },
      top_movers: [
        { ticker: "PLTR", price: 82.1, change_1w_pct: 5.1, market_cap: 185e9 },
      ],
      bottom_movers: [
        { ticker: "CRM", price: 292.0, change_1w_pct: -3.2, market_cap: 280e9 },
      ],
    }),
  ];
}

function makeHkSectorsFixture(): SectorRead[] {
  return [
    makeSector({
      id: "hk-financials",
      name: "HK Financials",
      instrument: {
        ticker: "2800.HK",
        name: "Tracker Fund of Hong Kong",
        price: 21.4,
        change_1w_pct: 0.9,
        change_1m_pct: 2.4,
      },
      cap_weighted_change_1w_pct: 1.15,
      breadth: { advancers: 7, decliners: 3, total: 10 },
      top_movers: [
        { ticker: "1299.HK", price: 66.2, change_1w_pct: 2.3, market_cap: 740e9 },
      ],
      bottom_movers: [
        { ticker: "0005.HK", price: 78.2, change_1w_pct: -0.9, market_cap: 1_450e9 },
      ],
    }),
    makeSector({
      id: "hk-tech",
      name: "Hang Seng Tech",
      instrument: {
        ticker: "3033.HK",
        name: "CSOP Hang Seng TECH Index ETF",
        price: 5.42,
        change_1w_pct: 2.15,
        change_1m_pct: 5.8,
      },
      cap_weighted_change_1w_pct: 2.85,
      breadth: { advancers: 5, decliners: 5, total: 10 },
      top_movers: [
        { ticker: "700.HK", price: 412.6, change_1w_pct: 4.5, market_cap: 3_800e9 },
      ],
      bottom_movers: [
        { ticker: "9988.HK", price: 96.4, change_1w_pct: -2.4, market_cap: 1_850e9 },
      ],
    }),
    makeSector({
      id: "hk-property",
      name: "HK Property",
      instrument: {
        ticker: "2828.HK",
        name: "Hang Seng China Enterprises ETF",
        price: 74.1,
        change_1w_pct: -1.4,
        change_1m_pct: -2.1,
      },
      cap_weighted_change_1w_pct: -1.25,
      breadth: { advancers: 2, decliners: 8, total: 10 },
      top_movers: [
        { ticker: "0016.HK", price: 76.5, change_1w_pct: 0.4, market_cap: 221e9 },
      ],
      bottom_movers: [
        { ticker: "1113.HK", price: 33.1, change_1w_pct: -2.9, market_cap: 116e9 },
      ],
    }),
  ];
}

function MarketSwitcherControl() {
  const { market, setMarket } = useMarket();
  const nextMarket: MarketId = market === "us" ? "hk" : "us";
  return (
    <button
      type="button"
      data-testid="test-switch-market"
      onClick={() => setMarket(nextMarket)}
    >
      Switch to {nextMarket}
    </button>
  );
}

function renderSectorPulse(options?: { withMarketSwitch?: boolean }) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        {options?.withMarketSwitch ? <MarketSwitcherControl /> : null}
        <SectorPulse />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function resetStores() {
  clearPortfolioState();
  clearPinnedTickers();
  window.localStorage.clear();
}

describe("Track 193B — computeSectorRotationSummary pure helper", () => {
  it("1. returns an empty/null summary for an empty array and does not mutate frozen inputs", () => {
    const empty: readonly SectorRead[] = Object.freeze([]);
    expect(computeSectorRotationSummary(empty)).toEqual({
      totalSectors: 0,
      avgPerf1wPct: null,
      totalAdvancers: 0,
      totalConstituents: 0,
      overallBreadthPct: null,
      leader: null,
      laggard: null,
    });

    const frozen = Object.freeze(makeUsSectorsFixture());
    const beforeIds = frozen.map((s) => s.id);
    const summary = computeSectorRotationSummary(frozen);
    expect(frozen.map((s) => s.id)).toEqual(beforeIds);
    expect(summary.totalSectors).toBe(3);
  });

  it("2. aggregates avgPerf1wPct, overallBreadthPct, leader, and laggard with cap-weighted 1W perf and ETF fallback", () => {
    const sectors: SectorRead[] = [
      makeSector({
        id: "cap-lead",
        name: "AI & Semiconductors",
        cap_weighted_change_1w_pct: 4.18,
        breadth: { advancers: 8, decliners: 2, total: 10 },
      }),
      makeSector({
        id: "etf-fallback",
        name: "Healthcare",
        cap_weighted_change_1w_pct: null,
        instrument: {
          ticker: "XLV",
          name: "Health Care Select SPDR",
          price: 145.0,
          change_1w_pct: 1.55,
          change_1m_pct: 2.0,
        },
        breadth: { advancers: 6, decliners: 4, total: 10 },
      }),
      makeSector({
        id: "cap-lag",
        name: "Cloud & Software",
        cap_weighted_change_1w_pct: -0.85,
        breadth: { advancers: 3, decliners: 7, total: 10 },
      }),
    ];

    const summary = computeSectorRotationSummary(sectors);
    expect(summary).toEqual({
      totalSectors: 3,
      avgPerf1wPct: 1.63, // (4.18 + 1.55 - 0.85) / 3 = 1.62666 -> 1.63
      totalAdvancers: 17,
      totalConstituents: 30,
      overallBreadthPct: 57,
      leader: { id: "cap-lead", name: "AI & Semiconductors", perf1wPct: 4.18 },
      laggard: { id: "cap-lag", name: "Cloud & Software", perf1wPct: -0.85 },
    });

    // Normalizes negative zero mean cleanly to 0
    const cancelling = [
      makeSector({ id: "pos", name: "Pos", cap_weighted_change_1w_pct: 1.5 }),
      makeSector({ id: "neg", name: "Neg", cap_weighted_change_1w_pct: -1.5 }),
    ];
    expect(Object.is(computeSectorRotationSummary(cancelling).avgPerf1wPct, 0)).toBe(
      true,
    );
  });

  it("3. skips invalid/non-positive breadth totals and clamps out-of-range advancers into [0, total]", () => {
    const sectors: SectorRead[] = [
      makeSector({
        id: "over-adv",
        breadth: { advancers: 14, decliners: 0, total: 10 }, // clamps to 10/10
      }),
      makeSector({
        id: "neg-adv",
        breadth: { advancers: -3, decliners: 10, total: 10 }, // clamps to 0/10
      }),
      makeSector({
        id: "zero-total",
        breadth: { advancers: 5, decliners: 0, total: 0 }, // skipped
      }),
      makeSector({
        id: "nan-total",
        breadth: { advancers: 4, decliners: 2, total: Number.NaN }, // skipped
      }),
      makeSector({
        id: "nan-adv",
        breadth: { advancers: Number.NaN, decliners: 5, total: 10 }, // skipped
      }),
    ];

    const summary = computeSectorRotationSummary(sectors);
    expect(summary.totalAdvancers).toBe(10);
    expect(summary.totalConstituents).toBe(20);
    expect(summary.overallBreadthPct).toBe(50);
  });

  it("4. sets laggard to null when fewer than 2 sectors have finite 1W performance", () => {
    const single = [makeSector({ id: "only", name: "Only Sector", cap_weighted_change_1w_pct: 2.5 })];
    const singleSummary = computeSectorRotationSummary(single);
    expect(singleSummary.leader).toEqual({
      id: "only",
      name: "Only Sector",
      perf1wPct: 2.5,
    });
    expect(singleSummary.laggard).toBeNull();
    expect(singleSummary.avgPerf1wPct).toBe(2.5);

    const oneFiniteAndOneNull = [
      makeSector({ id: "finite", name: "Finite", cap_weighted_change_1w_pct: -1.2 }),
      makeSector({
        id: "missing",
        name: "Missing",
        cap_weighted_change_1w_pct: null,
        instrument: {
          ticker: "MISS",
          name: "Missing ETF",
          price: null,
          change_1w_pct: Number.NaN,
          change_1m_pct: null,
        },
      }),
    ];
    const partialSummary = computeSectorRotationSummary(oneFiniteAndOneNull);
    expect(partialSummary.avgPerf1wPct).toBe(-1.2);
    expect(partialSummary.leader).toEqual({
      id: "finite",
      name: "Finite",
      perf1wPct: -1.2,
    });
    expect(partialSummary.laggard).toBeNull();
  });

  it("5. breaks leader and laggard ties deterministically (first wins) and returns null laggard when all finite sectors tie or share leader ID", () => {
    const tiedExtremes: SectorRead[] = [
      makeSector({ id: "lead-1", name: "Lead One", cap_weighted_change_1w_pct: 3.0 }),
      makeSector({ id: "lead-2", name: "Lead Two", cap_weighted_change_1w_pct: 3.0 }),
      makeSector({ id: "lag-1", name: "Lag One", cap_weighted_change_1w_pct: -2.0 }),
      makeSector({ id: "lag-2", name: "Lag Two", cap_weighted_change_1w_pct: -2.0 }),
    ];
    const tiedSummary = computeSectorRotationSummary(tiedExtremes);
    expect(tiedSummary.leader).toEqual({
      id: "lead-1",
      name: "Lead One",
      perf1wPct: 3.0,
    });
    expect(tiedSummary.laggard).toEqual({
      id: "lag-1",
      name: "Lag One",
      perf1wPct: -2.0,
    });

    const allEqual: SectorRead[] = [
      makeSector({ id: "a", name: "Sector A", cap_weighted_change_1w_pct: 1.5 }),
      makeSector({ id: "b", name: "Sector B", cap_weighted_change_1w_pct: 1.5 }),
    ];
    const equalSummary = computeSectorRotationSummary(allEqual);
    expect(equalSummary.leader).toEqual({
      id: "a",
      name: "Sector A",
      perf1wPct: 1.5,
    });
    expect(equalSummary.laggard).toBeNull();

    const duplicateId: SectorRead[] = [
      makeSector({ id: "same-id", name: "High", cap_weighted_change_1w_pct: 5.0 }),
      makeSector({ id: "same-id", name: "Low", cap_weighted_change_1w_pct: -3.0 }),
    ];
    expect(computeSectorRotationSummary(duplicateId).laggard).toBeNull();
  });
});

describe("Track 193B — buildSectorPulseMarkdown pure helper", () => {
  it("6. returns an empty string when sectors is empty", () => {
    expect(buildSectorPulseMarkdown([])).toBe("");
    expect(
      buildSectorPulseMarkdown([], {
        market: "us",
        sortMode: "perf_1w",
        bookOnly: true,
      }),
    ).toBe("");
  });

  it("7. builds a crisp US institutional Markdown brief with heading, metadata, and 5-column table in exact passed order", () => {
    const sectors = makeUsSectorsFixture();
    const md = buildSectorPulseMarkdown(sectors, {
      market: "us",
      sortMode: "breadth",
      bookOnly: false,
    });

    const lines = md.split("\n");
    expect(lines[0]).toBe("# MarketPulse Sector Rotation Brief — US");
    expect(lines[2]).toContain("Scope: All Sectors");
    expect(lines[2]).toContain("Sort: Breadth %");
    expect(lines[2]).toContain("Overall Breadth: 20/30 adv (67%)");
    expect(lines[2]).toContain("Leader: AI & Semiconductors (+4.2%)");
    expect(lines[2]).toContain("Laggard: Cloud & Software (-0.9%)");

    expect(lines[4]).toBe("| Sector | 1W Perf | Breadth | Top Mover | Laggard |");
    expect(lines[6]).toBe(
      "| Energy & Power (XLE) | +1.2% | 9/10 (90%) | XOM (+2.1%) | SLB (-1.1%) |",
    );
    expect(lines[7]).toBe(
      "| AI & Semiconductors (SMH) | +4.2% | 8/10 (80%) | NVDA (+6.3%) | INTC (-4.8%) |",
    );
    expect(lines[8]).toBe(
      "| Cloud & Software (IGV) | -0.9% | 3/10 (30%) | PLTR (+5.1%) | CRM (-3.2%) |",
    );
  });

  it("8. formats HKEX market label, defaults omitted market to Market, and reflects My Book Only scope and sort labels", () => {
    const hkMd = buildSectorPulseMarkdown(makeHkSectorsFixture(), {
      market: "hk",
      sortMode: "perf_1w",
      bookOnly: true,
    });
    expect(hkMd).toContain("# MarketPulse Sector Rotation Brief — HKEX");
    expect(hkMd).toContain("Scope: My Book Only");
    expect(hkMd).toContain("Sort: 1W Perf");
    expect(hkMd).toContain("Leader: Hang Seng Tech (+2.9%)");
    expect(hkMd).toContain("Laggard: HK Property (-1.3%)");

    const defaultMd = buildSectorPulseMarkdown([makeSector()]);
    expect(defaultMd).toContain("# MarketPulse Sector Rotation Brief — Market");
    expect(defaultMd).toContain("Scope: All Sectors");
    expect(defaultMd).toContain("Sort: Default");
  });

  it("9. escapes pipe characters, collapses multi-line whitespace, handles missing values with em-dash, and omits unavailable metadata", () => {
    const messy: SectorRead[] = [
      makeSector({
        id: "messy",
        name: "AI | Cloud\n  Compute",
        instrument: {
          ticker: "",
          name: "Messy ETF",
          price: null,
          change_1w_pct: null,
          change_1m_pct: null,
        },
        cap_weighted_change_1w_pct: null,
        breadth: { advancers: 0, decliners: 0, total: 0 },
        top_movers: [],
        bottom_movers: [
          { ticker: " mrvl ", price: 85, change_1w_pct: null, market_cap: null },
        ],
      }),
    ];

    const md = buildSectorPulseMarkdown(messy, { market: "   " });
    expect(md).toContain("# MarketPulse Sector Rotation Brief — Market");
    expect(md).not.toContain("Overall Breadth:");
    expect(md).not.toContain("Leader:");
    expect(md).not.toContain("Laggard:");
    expect(md).toContain("| AI \\| Cloud Compute | — | — | — | MRVL |");
    // Verify table row count matches strictly (no injected newline row splits)
    const tableRows = md
      .split("\n")
      .filter((line) => line.startsWith("| "));
    expect(tableRows).toHaveLength(3); // header + separator + 1 data row
  });

  it("10. contains zero dollar signs, currency symbols, share prices, or market cap figures", () => {
    const md = buildSectorPulseMarkdown(makeUsSectorsFixture(), {
      market: "us",
      sortMode: "default",
      bookOnly: true,
    });
    expect(md).not.toContain("$");
    expect(md).not.toContain("HK$");
    expect(md).not.toContain("254.8");
    expect(md).not.toContain("196.4");
    expect(md).not.toContain("3200");
  });
});

describe("Track 193B — SectorPulse rotation summary strip & Copy Pulse UI", () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.restoreAllMocks();
    resetStores();
  });

  it("11. renders sector-rotation-summary directly between toolbar and grid with Market Breadth, Avg 1W, Leader, and Laggard readouts", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });

    renderSectorPulse();

    const toolbar = await screen.findByTestId("sector-pulse-toolbar");
    const summary = screen.getByTestId("sector-rotation-summary");
    const grid = screen.getByTestId("sector-pulse-grid");

    // Exact DOM position: toolbar -> summary -> grid
    expect(
      Boolean(
        toolbar.compareDocumentPosition(summary) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        summary.compareDocumentPosition(grid) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Solid opaque museum-editorial surface classes
    expect(summary.className).toContain("bg-white");
    expect(summary.className).toContain("dark:bg-[#161e2e]");
    expect(summary.className).toContain("shadow-2xs");
    expect(summary.className).toContain("flex-wrap");
    expect(summary.className).toContain("min-w-0");
    expect(summary.className).toContain("max-w-full");

    const breadth = screen.getByTestId("sector-rotation-breadth");
    const avg = screen.getByTestId("sector-rotation-avg");
    const leader = screen.getByTestId("sector-rotation-leader");
    const laggard = screen.getByTestId("sector-rotation-laggard");

    expect(breadth).toHaveTextContent("Market Breadth");
    expect(breadth).toHaveTextContent("67% (20/30 adv)");
    expect(avg).toHaveTextContent("Avg 1W");
    expect(avg).toHaveTextContent("+1.5%");
    expect(leader).toHaveTextContent("Leader");
    expect(leader).toHaveTextContent("AI & Semiconductors +4.2%");
    expect(laggard).toHaveTextContent("Laggard");
    expect(laggard).toHaveTextContent("Cloud & Software -0.9%");

    for (const el of [breadth, avg, leader, laggard]) {
      expect(el.querySelector(".tabular-nums")).not.toBeNull();
    }
  });

  it("12. styles positive readouts emerald and negative readouts rose, and hides laggard when all sectors tie", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValueOnce({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        makeSector({
          id: "down-small",
          name: "Utilities",
          cap_weighted_change_1w_pct: -0.6,
          breadth: { advancers: 3, decliners: 7, total: 10 },
        }),
        makeSector({
          id: "down-big",
          name: "Real Estate",
          cap_weighted_change_1w_pct: -3.4,
          breadth: { advancers: 1, decliners: 9, total: 10 },
        }),
      ],
    });

    const firstView = renderSectorPulse();
    const leader = await screen.findByTestId("sector-rotation-leader");
    const laggard = screen.getByTestId("sector-rotation-laggard");
    const avg = screen.getByTestId("sector-rotation-avg");

    expect(leader).toHaveTextContent("Utilities -0.6%");
    expect(leader.innerHTML).toContain("text-rose-700");
    expect(laggard).toHaveTextContent("Real Estate -3.4%");
    expect(laggard.innerHTML).toContain("text-rose-700");
    expect(avg.innerHTML).toContain("text-rose-700");
    firstView.unmount();

    // All sectors tied at +2.0% -> emerald leader, no laggard rendered
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValueOnce({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        makeSector({ id: "t1", name: "Alpha", cap_weighted_change_1w_pct: 2.0 }),
        makeSector({ id: "t2", name: "Beta", cap_weighted_change_1w_pct: 2.0 }),
      ],
    });

    renderSectorPulse();
    const tiedLeader = await screen.findByTestId("sector-rotation-leader");
    expect(tiedLeader).toHaveTextContent("Alpha +2.0%");
    expect(tiedLeader.innerHTML).toContain("text-emerald-700");
    expect(
      screen.queryByTestId("sector-rotation-laggard"),
    ).not.toBeInTheDocument();
  });

  it("13. hides summary strip for single sector and updates dynamically under My Book (N) filter (Book Breadth vs hidden when 1 visible)", async () => {
    vi.spyOn(api, "fetchMarketSectors")
      .mockResolvedValueOnce({
        market: { id: "us", name: "United States", currency: "USD" },
        sectors: [makeSector()],
      })
      .mockResolvedValueOnce({
        market: { id: "us", name: "United States", currency: "USD" },
        sectors: makeUsSectorsFixture(),
      });

    const singleView = renderSectorPulse();
    await screen.findByTestId("sector-pulse-card-ai-semis");
    expect(
      screen.queryByTestId("sector-rotation-summary"),
    ).not.toBeInTheDocument();
    singleView.unmount();

    // Hold NVDA (ai-semis) and CRM (cloud-software) -> My Book (2)
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 135,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "CRM",
      shares: 10,
      avgCost: 270,
      currency: "USD",
    });

    renderSectorPulse();
    await screen.findByTestId("sector-rotation-summary");

    expect(screen.getByTestId("sector-rotation-breadth")).toHaveTextContent(
      "Market Breadth",
    );
    expect(screen.getByTestId("sector-rotation-breadth")).toHaveTextContent(
      "67% (20/30 adv)",
    );

    // Activate My Book (2) -> switches to Book Breadth across ai-semis (8/10) + cloud (3/10) = 11/20 (55%)
    fireEvent.click(screen.getByTestId("sector-pulse-book-filter"));
    expect(screen.getByTestId("sector-rotation-breadth")).toHaveTextContent(
      "Book Breadth",
    );
    expect(screen.getByTestId("sector-rotation-breadth")).toHaveTextContent(
      "55% (11/20 adv)",
    );

    // Filter down to 1 held sector by replacing portfolio with NVDA only -> summary hides cleanly
    act(() => {
      clearPortfolioState();
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 25,
        avgCost: 135,
        currency: "USD",
      });
    });

    expect(
      screen.queryByTestId("sector-rotation-summary"),
    ).not.toBeInTheDocument();
  });

  it("14. recomputes summary strip dynamically across US <-> HKEX market switches with zero personal currency/cost leaks", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockImplementation(async (market) => ({
      market:
        market === "hk"
          ? { id: "hk", name: "Hong Kong", currency: "HKD" }
          : { id: "us", name: "United States", currency: "USD" },
      sectors: market === "hk" ? makeHkSectorsFixture() : makeUsSectorsFixture(),
    }));

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    setPortfolioIdleCash({ idleCashUsd: 18500, idleCashHkd: 120000 });

    renderSectorPulse({ withMarketSwitch: true });
    await screen.findByTestId("sector-rotation-summary");

    expect(screen.getByTestId("sector-rotation-leader")).toHaveTextContent(
      "AI & Semiconductors +4.2%",
    );

    fireEvent.click(screen.getByTestId("test-switch-market"));
    await waitFor(() => {
      expect(screen.getByTestId("sector-pulse-grid")).toHaveAttribute(
        "data-market",
        "hk",
      );
    });

    const summary = screen.getByTestId("sector-rotation-summary");
    expect(screen.getByTestId("sector-rotation-breadth")).toHaveTextContent(
      "47% (14/30 adv)",
    );
    expect(screen.getByTestId("sector-rotation-leader")).toHaveTextContent(
      "Hang Seng Tech +2.9%",
    );
    expect(screen.getByTestId("sector-rotation-laggard")).toHaveTextContent(
      "HK Property -1.3%",
    );

    const text = summary.textContent ?? "";
    expect(text).not.toContain("$");
    expect(text).not.toContain("HK$");
    expect(text).not.toContain("18500");
    expect(text).not.toContain("120000");
    expect(text).not.toContain("352");
  });

  it("15. renders Copy Pulse button inside sector-pulse-toolbar beside count with al-print-hide print:hidden and hides when sectors.length <= 1", async () => {
    vi.spyOn(api, "fetchMarketSectors")
      .mockResolvedValueOnce({
        market: { id: "us", name: "United States", currency: "USD" },
        sectors: [makeSector()],
      })
      .mockResolvedValueOnce({
        market: { id: "us", name: "United States", currency: "USD" },
        sectors: makeUsSectorsFixture(),
      });

    const singleView = renderSectorPulse();
    await screen.findByTestId("sector-pulse-card-ai-semis");
    expect(
      screen.queryByTestId("sector-pulse-copy-btn"),
    ).not.toBeInTheDocument();
    singleView.unmount();

    renderSectorPulse();
    const toolbar = await screen.findByTestId("sector-pulse-toolbar");
    const count = within(toolbar).getByTestId("sector-pulse-count");
    const copyBtn = within(toolbar).getByTestId("sector-pulse-copy-btn");

    expect(
      Boolean(
        count.compareDocumentPosition(copyBtn) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(copyBtn).toHaveTextContent("Copy Pulse");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("shrink-0");
    expect(copyBtn.className).toContain("whitespace-nowrap");
  });

  it("16. clicking Copy Pulse copies Markdown matching active market, sort mode, and My Book filter", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 130,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "CRM",
      shares: 10,
      avgCost: 270,
      currency: "USD",
    });

    renderSectorPulse();
    await screen.findByTestId("sector-pulse-toolbar");

    // Activate 1W Perf sort + My Book (2)
    fireEvent.click(screen.getByTestId("sector-pulse-sort-perf_1w"));
    fireEvent.click(screen.getByTestId("sector-pulse-book-filter"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("sector-pulse-copy-btn"));
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMd = copySpy.mock.calls[0][0];
    expect(copiedMd).toContain("# MarketPulse Sector Rotation Brief — US");
    expect(copiedMd).toContain("Scope: My Book Only");
    expect(copiedMd).toContain("Sort: 1W Perf");
    expect(copiedMd).toContain("Overall Breadth: 11/20 adv (55%)");
    expect(copiedMd).toContain("AI & Semiconductors (SMH)");
    expect(copiedMd).toContain("Cloud & Software (IGV)");
    expect(copiedMd).not.toContain("Energy & Power");
    expect(copiedMd.indexOf("AI & Semiconductors")).toBeLessThan(
      copiedMd.indexOf("Cloud & Software"),
    );
  });

  it("17. on copy success fires playDeskSound('complete'), flips to solid emerald Copied Pulse with single <Check /> SVG (no literal checkmark), resets after 2000ms, and clears on sort change", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderSectorPulse();
    const copyBtn = await screen.findByTestId("sector-pulse-copy-btn");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent).toBe("Copied Pulse");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("border-emerald-600");
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("text-white");
    expect(copyBtn.className).toContain("dark:border-emerald-500");
    expect(copyBtn.className).toContain("dark:bg-emerald-500");
    expect(copyBtn.className).toContain("dark:text-slate-950");

    // Holds through 1999ms and resets cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.textContent).toBe("Copy Pulse");

    // Copying again and switching sort lens immediately clears confirmation
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    fireEvent.click(screen.getByTestId("sector-pulse-sort-perf_1w"));
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.textContent).toBe("Copy Pulse");
  });

  it("18. stays idle without throwing or playing audio when clipboard returns false or rejects", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard permission denied"));
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderSectorPulse();
    const copyBtn = await screen.findByTestId("sector-pulse-copy-btn");

    // 1. False return
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Pulse");
    expect(soundSpy).not.toHaveBeenCalled();

    // 2. Rejected promise
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Pulse");
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("19. cleans up pending 2000ms timer on unmount and ignores late async clipboard resolution after unmount", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    // Case A: unmount while 2000ms reset timer is active -> timer cleared cleanly
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValueOnce(true);
    const viewA = renderSectorPulse();
    const copyBtnA = await screen.findByTestId("sector-pulse-copy-btn");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    await act(async () => {
      fireEvent.click(copyBtnA);
    });
    expect(copyBtnA).toHaveAttribute("data-copied", "true");

    viewA.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    vi.useRealTimers();
    soundSpy.mockClear();

    // Case B: unmount while copyTextToClipboard promise is still pending -> late resolve is a no-op
    let resolveDeferred!: (ok: boolean) => void;
    const deferred = new Promise<boolean>((resolve) => {
      resolveDeferred = resolve;
    });
    vi.spyOn(tearSheet, "copyTextToClipboard").mockReturnValueOnce(deferred);

    const viewB = renderSectorPulse();
    const copyBtnB = await screen.findByTestId("sector-pulse-copy-btn");
    fireEvent.click(copyBtnB);
    viewB.unmount();

    await act(async () => {
      resolveDeferred(true);
      await deferred;
    });
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("20. enforces static and DOM craft guards: zero legacy glass/blur utilities, zero useEffect, zero nested interactive elements, and mobile-safe classes", async () => {
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/SectorPulse.tsx"),
      "utf8",
    );
    expect(source).not.toContain(forbiddenGlass);
    expect(source).not.toContain(forbiddenBlur);
    expect(source).not.toContain("useEffect");
    expect(source).not.toContain("✓✓");

    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 130,
      currency: "USD",
    });

    const { container } = renderSectorPulse();
    const toolbar = await screen.findByTestId("sector-pulse-toolbar");
    const summary = screen.getByTestId("sector-rotation-summary");

    for (const surface of [toolbar, summary]) {
      expect(surface.className).toContain("min-w-0");
      expect(surface.className).toContain("max-w-full");
      expect(surface.className).toContain("flex-wrap");
      expect(surface.className).toContain("bg-white");
      expect(surface.className).toContain("dark:bg-[#161e2e]");
    }

    // Zero legacy glass/blur classes and zero nested interactive elements across entire DOM
    for (const el of Array.from(container.querySelectorAll("*"))) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toContain(forbiddenGlass);
      expect(cls).not.toContain(forbiddenBlur);
    }
    for (const interactive of Array.from(
      container.querySelectorAll("button, a"),
    )) {
      expect(interactive.parentElement?.closest("button, a")).toBeNull();
    }
  });
});
