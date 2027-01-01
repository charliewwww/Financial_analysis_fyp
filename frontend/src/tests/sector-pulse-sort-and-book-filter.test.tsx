/**
 * Unit & component tests for Track 172C — `SectorPulse` 3-Lens Sort
 * (`Default` / `1W Perf` / `Breadth %`) & Conditional `My Book (N)` Filter:
 * - Pure helpers: `sectorContainsBookHolding` & `sortSectorReads`
 * - Conditional solid-editorial toolbar (`sector-pulse-toolbar`) above `sector-pulse-grid`
 * - Exact brushed-gold active & solid inactive pill craft, `aria-pressed`, `playDeskSound("tick")`
 * - US & HKEX canonicalized `My Book (N)` filtering, count telemetry, live auto-reset on clear & market switch
 * - Static & DOM craft guards (zero `.al-glass`, zero `backdrop-blur`, zero `useEffect`, mobile-safe flex-wrap)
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
  sectorContainsBookHolding,
  sortSectorReads,
} from "@/components/SectorPulse";
import * as api from "@/lib/api";
import type { SectorRead } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket, type MarketId } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import * as portfolioStore from "@/lib/portfolio-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";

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
  // Default API order: Energy (perf 1.2%, breadth 90%), AI Semis (perf 4.18%, breadth 80%), Cloud (perf -0.85%, breadth 30%)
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

function getRenderedSectorCardIds(container: HTMLElement): string[] {
  const grid = within(container).getByTestId("sector-pulse-grid");
  return Array.from(
    grid.querySelectorAll<HTMLElement>('[data-testid^="sector-pulse-card-"]'),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("sector-pulse-card-", ""),
  );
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

describe("Track 172C — sectorContainsBookHolding pure helper", () => {
  it("matches US tickers case-insensitively across top_movers and trims whitespace", () => {
    const sector = makeSector({
      top_movers: [
        { ticker: " nvda ", price: 196.4, change_1w_pct: 6.25, market_cap: null },
        { ticker: "BRK.B", price: 468.2, change_1w_pct: 1.85, market_cap: null },
      ],
      bottom_movers: [],
    });

    expect(sectorContainsBookHolding(sector, new Set(["NVDA"]))).toBe(true);
    expect(sectorContainsBookHolding(sector, new Set(["nvda"]))).toBe(true);
    expect(sectorContainsBookHolding(sector, new Set(["brk.b"]))).toBe(true);
  });

  it("matches HKEX tickers across zero-padded and unpadded canonical forms (700.HK vs 0700.HK)", () => {
    const unpaddedMover = makeSector({
      top_movers: [
        { ticker: "700.HK", price: 412.6, change_1w_pct: 4.5, market_cap: null },
      ],
      bottom_movers: [],
    });
    const paddedMover = makeSector({
      top_movers: [
        { ticker: "0005.HK", price: 78.2, change_1w_pct: 1.1, market_cap: null },
      ],
      bottom_movers: [
        { ticker: "09988.HK", price: 96.4, change_1w_pct: -2.4, market_cap: null },
      ],
    });

    expect(sectorContainsBookHolding(unpaddedMover, new Set(["0700.HK"]))).toBe(
      true,
    );
    expect(sectorContainsBookHolding(unpaddedMover, new Set(["700.hk"]))).toBe(
      true,
    );
    expect(sectorContainsBookHolding(paddedMover, new Set(["5.HK"]))).toBe(
      true,
    );
    expect(sectorContainsBookHolding(paddedMover, new Set(["9988.HK"]))).toBe(
      true,
    );
  });

  it("matches portfolio holdings appearing in bottom_movers when top_movers have no overlap", () => {
    const sector = makeSector({
      top_movers: [
        { ticker: "AVGO", price: 221.1, change_1w_pct: 4.1, market_cap: null },
      ],
      bottom_movers: [
        { ticker: "INTC", price: 21.5, change_1w_pct: -4.8, market_cap: null },
      ],
    });

    expect(sectorContainsBookHolding(sector, new Set(["INTC"]))).toBe(true);
  });

  it("returns false when no top_movers or bottom_movers overlap with heldKeys", () => {
    const sector = makeSector();
    expect(
      sectorContainsBookHolding(sector, new Set(["AAPL", "0700.HK", "MSFT"])),
    ).toBe(false);
  });

  it("returns false cleanly for empty movers, blank mover tickers, or empty heldKeys", () => {
    const emptyMovers = makeSector({ top_movers: [], bottom_movers: [] });
    const blankMover = makeSector({
      top_movers: [
        { ticker: "   ", price: 100, change_1w_pct: 1, market_cap: null },
      ],
      bottom_movers: [],
    });

    expect(sectorContainsBookHolding(emptyMovers, new Set(["NVDA"]))).toBe(
      false,
    );
    expect(sectorContainsBookHolding(blankMover, new Set(["   ", ""]))).toBe(
      false,
    );
    expect(sectorContainsBookHolding(makeSector(), new Set())).toBe(false);
  });
});

describe("Track 172C — sortSectorReads pure helper", () => {
  it("preserves exact API input order for 'default' mode and returns a new array copy", () => {
    const input = makeUsSectorsFixture();
    const sorted = sortSectorReads(input, "default");

    expect(sorted).not.toBe(input);
    expect(sorted.map((s) => s.id)).toEqual([
      "energy",
      "ai-semis",
      "cloud-software",
    ]);
  });

  it("sorts 'perf_1w' descending using cap_weighted_change_1w_pct with instrument.change_1w_pct fallback and null/non-finite last", () => {
    const sectors: SectorRead[] = [
      makeSector({
        id: "both-null",
        cap_weighted_change_1w_pct: null,
        instrument: {
          ticker: "N1",
          name: "Null ETF",
          price: 10,
          change_1w_pct: null,
          change_1m_pct: null,
        },
        breadth: { advancers: 9, decliners: 1, total: 10 },
      }),
      makeSector({
        id: "nan-cap-fallback-etf",
        cap_weighted_change_1w_pct: Number.NaN,
        instrument: {
          ticker: "F1",
          name: "Fallback ETF",
          price: 50,
          change_1w_pct: 2.5,
          change_1m_pct: null,
        },
      }),
      makeSector({
        id: "zero-cap",
        cap_weighted_change_1w_pct: 0,
        instrument: {
          ticker: "Z1",
          name: "Zero Cap ETF",
          price: 50,
          change_1w_pct: 9.9,
          change_1m_pct: null,
        },
      }),
      makeSector({
        id: "negative-cap",
        cap_weighted_change_1w_pct: -1.4,
        instrument: {
          ticker: "NEG",
          name: "Neg ETF",
          price: 50,
          change_1w_pct: 5.0,
          change_1m_pct: null,
        },
      }),
      makeSector({
        id: "null-cap-fallback-etf",
        cap_weighted_change_1w_pct: null,
        instrument: {
          ticker: "F2",
          name: "Fallback High ETF",
          price: 50,
          change_1w_pct: 5.2,
          change_1m_pct: null,
        },
      }),
      makeSector({
        id: "non-finite-both",
        cap_weighted_change_1w_pct: Number.POSITIVE_INFINITY,
        instrument: {
          ticker: "INF",
          name: "Inf ETF",
          price: 50,
          change_1w_pct: Number.NaN,
          change_1m_pct: null,
        },
        breadth: { advancers: 1, decliners: 9, total: 10 },
      }),
    ];

    const sorted = sortSectorReads(sectors, "perf_1w");
    expect(sorted.map((s) => s.id)).toEqual([
      "null-cap-fallback-etf",
      "nan-cap-fallback-etf",
      "zero-cap",
      "negative-cap",
      "both-null",
      "non-finite-both",
    ]);
  });

  it("tie-breaks equal 'perf_1w' values by breadth descending and then original input index", () => {
    const sectors: SectorRead[] = [
      makeSector({
        id: "tie-first-50",
        cap_weighted_change_1w_pct: 2.0,
        breadth: { advancers: 5, decliners: 5, total: 10 },
      }),
      makeSector({
        id: "tie-null-breadth",
        cap_weighted_change_1w_pct: 2.0,
        breadth: { advancers: 0, decliners: 0, total: 0 },
      }),
      makeSector({
        id: "tie-80",
        cap_weighted_change_1w_pct: 2.0,
        breadth: { advancers: 8, decliners: 2, total: 10 },
      }),
      makeSector({
        id: "tie-second-50",
        cap_weighted_change_1w_pct: 2.0,
        breadth: { advancers: 5, decliners: 5, total: 10 },
      }),
    ];

    const sorted = sortSectorReads(sectors, "perf_1w");
    expect(sorted.map((s) => s.id)).toEqual([
      "tie-80",
      "tie-first-50",
      "tie-second-50",
      "tie-null-breadth",
    ]);
  });

  it("sorts 'breadth' descending with null breadth last and tie-breaks by 1W perf descending then original index", () => {
    const sectors: SectorRead[] = [
      makeSector({
        id: "null-low-perf",
        cap_weighted_change_1w_pct: -2.0,
        breadth: { advancers: 0, decliners: 0, total: 0 },
      }),
      makeSector({
        id: "b60-first-2pct",
        cap_weighted_change_1w_pct: 2.0,
        breadth: { advancers: 6, decliners: 4, total: 10 },
      }),
      makeSector({
        id: "b60-high-perf",
        cap_weighted_change_1w_pct: 4.5,
        breadth: { advancers: 6, decliners: 4, total: 10 },
      }),
      makeSector({
        id: "b90",
        cap_weighted_change_1w_pct: -0.5,
        breadth: { advancers: 9, decliners: 1, total: 10 },
      }),
      makeSector({
        id: "b60-second-2pct",
        cap_weighted_change_1w_pct: 2.0,
        breadth: { advancers: 6, decliners: 4, total: 10 },
      }),
      makeSector({
        id: "null-high-perf",
        cap_weighted_change_1w_pct: 3.5,
        breadth: { advancers: 0, decliners: 0, total: 0 },
      }),
    ];

    const sorted = sortSectorReads(sectors, "breadth");
    expect(sorted.map((s) => s.id)).toEqual([
      "b90",
      "b60-high-perf",
      "b60-first-2pct",
      "b60-second-2pct",
      "null-high-perf",
      "null-low-perf",
    ]);
  });

  it("does not mutate the input array across 'perf_1w' and 'breadth' sorts", () => {
    const frozen = Object.freeze(makeUsSectorsFixture());
    const originalIds = frozen.map((s) => s.id);

    const byPerf = sortSectorReads(frozen, "perf_1w");
    const byBreadth = sortSectorReads(frozen, "breadth");

    expect(frozen.map((s) => s.id)).toEqual(originalIds);
    expect(byPerf.map((s) => s.id)).toEqual([
      "ai-semis",
      "energy",
      "cloud-software",
    ]);
    expect(byBreadth.map((s) => s.id)).toEqual([
      "energy",
      "ai-semis",
      "cloud-software",
    ]);
  });
});

describe("Track 172C — SectorPulse toolbar, sorting & My Book (N) UI", () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetStores();
  });

  it("hides sector-pulse-toolbar when sectors.length <= 1 and renders it directly above sector-pulse-grid when sectors.length > 1", async () => {
    const fetchSpy = vi
      .spyOn(api, "fetchMarketSectors")
      .mockResolvedValueOnce({
        market: { id: "us", name: "United States", currency: "USD" },
        sectors: [makeSector()],
      })
      .mockResolvedValueOnce({
        market: { id: "us", name: "United States", currency: "USD" },
        sectors: makeUsSectorsFixture(),
      });

    const firstView = renderSectorPulse();
    await screen.findByTestId("sector-pulse-card-ai-semis");
    expect(
      screen.queryByTestId("sector-pulse-toolbar"),
    ).not.toBeInTheDocument();
    firstView.unmount();

    const secondView = renderSectorPulse();
    const toolbar = await screen.findByTestId("sector-pulse-toolbar");
    const grid = screen.getByTestId("sector-pulse-grid");

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(
      Boolean(
        toolbar.compareDocumentPosition(grid) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "3 sectors",
    );
    expect(
      within(toolbar).getByRole("group", { name: "Sort market sectors" }),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("sector-pulse-sort-default"),
    ).toHaveAttribute("aria-pressed", "true");
    secondView.unmount();
  });

  it("reorders sector-pulse-card-* DOM order on 1W Perf, Breadth %, and Default clicks with brushed-gold active and solid inactive styling", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });

    const { container } = renderSectorPulse();
    await screen.findByTestId("sector-pulse-toolbar");

    const defaultBtn = screen.getByTestId("sector-pulse-sort-default");
    const perfBtn = screen.getByTestId("sector-pulse-sort-perf_1w");
    const breadthBtn = screen.getByTestId("sector-pulse-sort-breadth");

    // Initial Default order
    expect(getRenderedSectorCardIds(container)).toEqual([
      "energy",
      "ai-semis",
      "cloud-software",
    ]);
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(perfBtn).toHaveAttribute("aria-pressed", "false");
    expect(breadthBtn).toHaveAttribute("aria-pressed", "false");

    // Click 1W Perf -> AI Semis (+4.18%), Energy (+1.20%), Cloud (-0.85%)
    fireEvent.click(perfBtn);
    expect(getRenderedSectorCardIds(container)).toEqual([
      "ai-semis",
      "energy",
      "cloud-software",
    ]);
    expect(perfBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).toHaveAttribute("aria-pressed", "false");
    expect(perfBtn.className).toContain("border-[var(--al-gold)]");
    expect(perfBtn.className).toContain("bg-[#fef9eb]");
    expect(perfBtn.className).toContain("text-[#7c5a00]");
    expect(perfBtn.className).toContain("dark:bg-[#241d0c]");
    expect(perfBtn.className).toContain("dark:text-[#f5d57a]");
    expect(defaultBtn.className).toContain("border-[var(--al-outline)]");
    expect(defaultBtn.className).toContain("bg-white");
    expect(defaultBtn.className).toContain("text-slate-600");
    expect(defaultBtn.className).toContain("dark:bg-[#161e2e]");
    expect(defaultBtn.className).toContain("dark:text-slate-300");

    // Click Breadth % -> Energy (90%), AI Semis (80%), Cloud (30%)
    fireEvent.click(breadthBtn);
    expect(getRenderedSectorCardIds(container)).toEqual([
      "energy",
      "ai-semis",
      "cloud-software",
    ]);
    expect(breadthBtn).toHaveAttribute("aria-pressed", "true");
    expect(perfBtn).toHaveAttribute("aria-pressed", "false");
    expect(breadthBtn.className).toContain("bg-[#fef9eb]");
    expect(breadthBtn.className).toContain("dark:bg-[#241d0c]");

    // Click Default -> restores API order cleanly
    fireEvent.click(defaultBtn);
    expect(getRenderedSectorCardIds(container)).toEqual([
      "energy",
      "ai-semis",
      "cloud-software",
    ]);
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(breadthBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("calls playDeskSound('tick') on every sort pill and My Book filter pill click", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 140,
      currency: "USD",
    });

    renderSectorPulse();
    await screen.findByTestId("sector-pulse-toolbar");

    fireEvent.click(screen.getByTestId("sector-pulse-sort-perf_1w"));
    fireEvent.click(screen.getByTestId("sector-pulse-sort-breadth"));
    fireEvent.click(screen.getByTestId("sector-pulse-sort-default"));
    fireEvent.click(screen.getByTestId("sector-pulse-book-filter"));
    fireEvent.click(screen.getByTestId("sector-pulse-book-filter"));

    expect(soundSpy).toHaveBeenCalledTimes(5);
    expect(soundSpy.mock.calls).toEqual([
      ["tick"],
      ["tick"],
      ["tick"],
      ["tick"],
      ["tick"],
    ]);
  });

  it("hides sector-pulse-book-filter when portfolio has zero overlap or only non-positive/non-finite share holdings", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });

    // 1. Empty portfolio -> hidden
    const emptyView = renderSectorPulse();
    await screen.findByTestId("sector-pulse-toolbar");
    expect(
      screen.queryByTestId("sector-pulse-book-filter"),
    ).not.toBeInTheDocument();

    // 2. Non-overlapping holding -> still hidden
    act(() => {
      upsertPortfolioHolding({
        ticker: "TSLA",
        shares: 10,
        avgCost: 245,
        currency: "USD",
      });
    });
    expect(
      screen.queryByTestId("sector-pulse-book-filter"),
    ).not.toBeInTheDocument();
    emptyView.unmount();

    // 3. Invalid 0 / NaN share holdings from store -> ignored by finite shares > 0 guard
    vi.spyOn(portfolioStore, "usePortfolioState").mockReturnValue({
      holdings: [
        {
          id: "zero-nvda",
          ticker: "NVDA",
          shares: 0,
          avgCost: 130,
          currency: "USD",
          addedAt: "2026-01-01T00:00:00Z",
        },
        {
          id: "nan-crm",
          ticker: "CRM",
          shares: Number.NaN,
          avgCost: 280,
          currency: "USD",
          addedAt: "2026-01-01T00:00:00Z",
        },
      ],
      idleCashUsd: 0,
      idleCashHkd: 0,
    });

    renderSectorPulse();
    await screen.findByTestId("sector-pulse-toolbar");
    expect(
      screen.queryByTestId("sector-pulse-book-filter"),
    ).not.toBeInTheDocument();
  });

  it("renders My Book (N) for US top/bottom mover overlaps, filters cards, updates sector-pulse-count, and composes with sort lenses", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectorsFixture(),
    });

    // NVDA is top mover in ai-semis; CRM is bottom mover in cloud-software
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 30,
      avgCost: 136.5,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "CRM",
      shares: 12,
      avgCost: 275,
      currency: "USD",
    });

    const { container } = renderSectorPulse();
    await screen.findByTestId("sector-pulse-toolbar");

    const bookBtn = screen.getByTestId("sector-pulse-book-filter");
    expect(bookBtn).toHaveTextContent("My Book (2)");
    expect(bookBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "3 sectors",
    );

    // Activate My Book filter
    fireEvent.click(bookBtn);
    expect(bookBtn).toHaveAttribute("aria-pressed", "true");
    expect(bookBtn.className).toContain("border-[var(--al-gold)]");
    expect(bookBtn.className).toContain("bg-[#fef9eb]");
    expect(bookBtn.className).toContain("dark:bg-[#241d0c]");
    expect(getRenderedSectorCardIds(container)).toEqual([
      "ai-semis",
      "cloud-software",
    ]);
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "Showing 2 of 3 sectors",
    );

    // Compose with Breadth % sort while My Book filter stays active
    fireEvent.click(screen.getByTestId("sector-pulse-sort-breadth"));
    expect(getRenderedSectorCardIds(container)).toEqual([
      "ai-semis",
      "cloud-software",
    ]);
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "Showing 2 of 3 sectors",
    );

    // Toggle My Book filter off -> restores all 3 sectors in active Breadth % order
    fireEvent.click(bookBtn);
    expect(bookBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedSectorCardIds(container)).toEqual([
      "energy",
      "ai-semis",
      "cloud-software",
    ]);
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "3 sectors",
    );
  });

  it("matches HKEX portfolio holdings across canonical padding (0700.HK vs 700.HK) in My Book (N) with zero currency/cash leaks", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");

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
    setPortfolioIdleCash({ idleCashUsd: 12000, idleCashHkd: 120000 });

    const { container } = renderSectorPulse();
    await waitFor(() => {
      expect(screen.getByTestId("sector-pulse-grid")).toHaveAttribute(
        "data-market",
        "hk",
      );
    });

    const bookBtn = screen.getByTestId("sector-pulse-book-filter");
    expect(bookBtn).toHaveTextContent("My Book (1)");

    fireEvent.click(bookBtn);
    expect(getRenderedSectorCardIds(container)).toEqual(["hk-tech"]);
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "Showing 1 of 3 sectors",
    );

    const toolbarText =
      screen.getByTestId("sector-pulse-toolbar").textContent ?? "";
    expect(toolbarText).not.toContain("$");
    expect(toolbarText).not.toContain("HK$");
    expect(toolbarText).not.toContain("352");
    expect(toolbarText).not.toContain("120000");
  });

  it("auto-resets My Book filter when holdings are cleared and resets sort + book filter on US <-> HKEX market switch", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockImplementation(async (market) => ({
      market:
        market === "hk"
          ? { id: "hk", name: "Hong Kong", currency: "HKD" }
          : { id: "us", name: "United States", currency: "USD" },
      sectors: market === "hk" ? makeHkSectorsFixture() : makeUsSectorsFixture(),
    }));

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 135,
      currency: "USD",
    });

    const { container } = renderSectorPulse({ withMarketSwitch: true });
    await screen.findByTestId("sector-pulse-toolbar");

    // Activate 1W Perf + My Book (1) on US
    fireEvent.click(screen.getByTestId("sector-pulse-sort-perf_1w"));
    fireEvent.click(screen.getByTestId("sector-pulse-book-filter"));
    expect(getRenderedSectorCardIds(container)).toEqual(["ai-semis"]);
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "Showing 1 of 3 sectors",
    );

    // Clearing holdings falls back smoothly to all sectors with zero errors
    act(() => {
      clearPortfolioState();
    });
    expect(
      screen.queryByTestId("sector-pulse-book-filter"),
    ).not.toBeInTheDocument();
    expect(getRenderedSectorCardIds(container)).toEqual([
      "ai-semis",
      "energy",
      "cloud-software",
    ]);
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "3 sectors",
    );

    // Re-add US + HKEX holdings, enable Breadth % + My Book on US, then switch US -> HKEX
    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 135,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 352,
        currency: "HKD",
      });
    });

    fireEvent.click(screen.getByTestId("sector-pulse-sort-breadth"));
    const usBookBtn = screen.getByTestId("sector-pulse-book-filter");
    if (usBookBtn.getAttribute("aria-pressed") !== "true") {
      fireEvent.click(usBookBtn);
    }
    expect(usBookBtn).toHaveAttribute("aria-pressed", "true");

    // Switch market US -> HKEX -> sort & book filter reset automatically
    fireEvent.click(screen.getByTestId("test-switch-market"));
    await waitFor(() => {
      expect(screen.getByTestId("sector-pulse-grid")).toHaveAttribute(
        "data-market",
        "hk",
      );
    });

    expect(
      screen.getByTestId("sector-pulse-sort-default"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("sector-pulse-sort-breadth"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("sector-pulse-book-filter"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("sector-pulse-book-filter"),
    ).toHaveTextContent("My Book (1)");
    expect(getRenderedSectorCardIds(container)).toEqual([
      "hk-financials",
      "hk-tech",
      "hk-property",
    ]);
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "3 sectors",
    );
  });

  it("enforces static and DOM craft guards: zero .al-glass, zero backdrop-blur, zero useEffect, zero duplicate checkmarks, and mobile-safe layout", async () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/SectorPulse.tsx"),
      "utf8",
    );
    expect(source).not.toContain("al-glass");
    expect(source).not.toContain("backdrop-blur");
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
    expect(toolbar.className).toContain("min-w-0");
    expect(toolbar.className).toContain("max-w-full");
    expect(toolbar.className).toContain("flex-wrap");
    expect(toolbar.className).toContain("bg-white");
    expect(toolbar.className).toContain("dark:bg-[#161e2e]");

    expect(container.querySelector(".al-glass")).toBeNull();
    for (const el of Array.from(container.querySelectorAll("*"))) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toContain("al-glass");
      expect(cls).not.toContain("backdrop-blur");
    }
    expect(container.textContent ?? "").not.toContain("✓✓");
  });
});
