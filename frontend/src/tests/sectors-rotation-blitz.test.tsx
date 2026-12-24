/**
 * Unit tests for Track 23A (/sectors Rotation & 30s Commuter Blitz Cockpit):
 * - Live 1D / 1W / 1M momentum horizon toggle on the Sector Rotation Leaderboard:
 *   re-ranking strongest to weakest, updating zero-axis scale, eyebrow, column
 *   header, advancing/lagging pill counts, and dynamic Compare Leader vs Laggard link.
 * - Inline covered-ticker stance pills (up to 3 per sector, prioritized by highest
 *   desk count, strict HTML validity with zero <button> nested inside <a>).
 * - In-place 30s Instant Brief drawer (`InstantThesisPulseModal`), live `R` commute
 *   review sync via `commute-review-store` displaying `✓`, `← / →` blitz stepping,
 *   and sibling `30s` triggers inside sector detail cards.
 */

import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider, useMarket } from "@/lib/market-context";
import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import type {
  MarketQuotesResponse,
  MarketSectorCatalogResponse,
  MarketSectorsResponse,
  SectorRead,
} from "@/lib/api";
import type { Signal, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/sectors",
}));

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
  fetchAgents: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchMarketSectors: vi.fn(),
  fetchReports: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
}));

function renderSectorsPage(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

let nextCardId = 100;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} earnings momentum catalyst.`,
    key_risk: `${ticker} valuation multiple compression.`,
    confidence: 0.86,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-06-15T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

const BASE_SECTORS_RESPONSE: MarketSectorsResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "us_technology",
      name: "Technology",
      instrument: {
        ticker: "XLK",
        name: "Technology Select Sector SPDR",
        price: 232.4,
        change_1w_pct: 2.85,
        change_1m_pct: 4.2,
      },
      cap_weighted_change_1w_pct: 3.1,
      breadth: { advancers: 6, decliners: 2, total: 8 },
      constituent_count: 8,
      top_movers: [
        { ticker: "NVDA", price: 145.2, change_1w_pct: 5.4, market_cap: 3_500_000_000_000 },
        { ticker: "MSFT", price: 428.0, change_1w_pct: 2.1, market_cap: 3_100_000_000_000 },
      ],
      bottom_movers: [
        { ticker: "INTC", price: 21.4, change_1w_pct: -4.2, market_cap: 92_000_000_000 },
        { ticker: "AMD", price: 156.8, change_1w_pct: -0.9, market_cap: 254_000_000_000 },
      ],
    },
    {
      id: "us_energy",
      name: "Energy",
      instrument: {
        ticker: "XLE",
        name: "Energy Select Sector SPDR",
        price: 91.2,
        change_1w_pct: -1.15,
        change_1m_pct: 9.6,
      },
      cap_weighted_change_1w_pct: -0.95,
      breadth: { advancers: 2, decliners: 5, total: 7 },
      constituent_count: 7,
      top_movers: [
        { ticker: "XOM", price: 118.5, change_1w_pct: 1.8, market_cap: 520_000_000_000 },
      ],
      bottom_movers: [
        { ticker: "SLB", price: 42.1, change_1w_pct: -2.9, market_cap: 60_000_000_000 },
      ],
    },
    {
      id: "us_financials",
      name: "Financials",
      instrument: {
        ticker: "XLF",
        name: "Financial Select Sector SPDR",
        price: 46.8,
        change_1w_pct: 0.6,
        change_1m_pct: -2.4,
      },
      cap_weighted_change_1w_pct: 0.55,
      breadth: { advancers: 4, decliners: 3, total: 7 },
      constituent_count: 7,
      top_movers: [
        { ticker: "JPM", price: 214.0, change_1w_pct: 1.1, market_cap: 600_000_000_000 },
      ],
      bottom_movers: [
        { ticker: "BAC", price: 41.2, change_1w_pct: -0.8, market_cap: 320_000_000_000 },
      ],
    },
  ],
};

const BASE_CATALOG_RESPONSE: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "us_technology",
      name: "Technology",
      instrument: "XLK",
      instrument_name: "Technology Select Sector SPDR",
      constituents: ["NVDA", "MSFT", "INTC", "AMD"],
    },
    {
      id: "us_energy",
      name: "Energy",
      instrument: "XLE",
      instrument_name: "Energy Select Sector SPDR",
      constituents: ["XOM", "SLB"],
    },
    {
      id: "us_financials",
      name: "Financials",
      instrument: "XLF",
      instrument_name: "Financial Select Sector SPDR",
      constituents: ["JPM", "BAC"],
    },
  ],
};

// 1D quotes intentionally invert the 1W ranking: Energy (+3.20%) > Financials (-0.80%) > Technology (-2.00%)
const BASE_QUOTES_RESPONSE: MarketQuotesResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  scanned_at: 1_750_000_000,
  count: 8,
  rows: [
    { ticker: "XOM", sectors: ["Energy"], price: 121.0, change_1d_pct: 3.8, change_1w_pct: 1.8, volume: 12_000_000, error: null },
    { ticker: "SLB", sectors: ["Energy"], price: 43.2, change_1d_pct: 2.6, change_1w_pct: -2.9, volume: 9_000_000, error: null },
    { ticker: "JPM", sectors: ["Financials"], price: 213.0, change_1d_pct: -0.5, change_1w_pct: 1.1, volume: 8_000_000, error: null },
    { ticker: "BAC", sectors: ["Financials"], price: 40.7, change_1d_pct: -1.1, change_1w_pct: -0.8, volume: 22_000_000, error: null },
    { ticker: "NVDA", sectors: ["Technology"], price: 141.7, change_1d_pct: -2.4, change_1w_pct: 5.4, volume: 45_000_000, error: null },
    { ticker: "MSFT", sectors: ["Technology"], price: 421.1, change_1d_pct: -1.6, change_1w_pct: 2.1, volume: 18_000_000, error: null },
    { ticker: "INTC", sectors: ["Technology"], price: 21.0, change_1d_pct: -2.0, change_1w_pct: -4.2, volume: 30_000_000, error: null },
    { ticker: "AMD", sectors: ["Technology"], price: 153.6, change_1d_pct: -2.0, change_1w_pct: -0.9, volume: 25_000_000, error: null },
  ],
};

const BASE_SIGNALS: SignalCard[] = [
  // Technology: 4 covered tickers -> NVDA (3 desks), INTC (2 desks), MSFT (1 desk), AMD (1 desk)
  makeSignalCard("NVDA", 1, "BULLISH", { one_line: "AI accelerator demand remains supply constrained." }),
  makeSignalCard("NVDA", 2, "BULLISH"),
  makeSignalCard("NVDA", 3, "BULLISH"),
  makeSignalCard("INTC", 1, "BEARISH", { one_line: "Foundry ramp lags peers on gross margin." }),
  makeSignalCard("INTC", 2, "BEARISH"),
  makeSignalCard("MSFT", 1, "BULLISH"),
  makeSignalCard("AMD", 1, "NEUTRAL"),
  // Energy: XOM (2 desks)
  makeSignalCard("XOM", 1, "BULLISH", { one_line: "Upstream cash flow supports buybacks." }),
  makeSignalCard("XOM", 2, "BULLISH"),
  // Financials: JPM (1 desk)
  makeSignalCard("JPM", 1, "NEUTRAL"),
];

beforeEach(async () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearTickerNotes();
  nextCardId = 100;

  const api = await import("@/lib/api");
  vi.mocked(api.fetchMarketSectors).mockResolvedValue(BASE_SECTORS_RESPONSE);
  vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue(BASE_CATALOG_RESPONSE);
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue(BASE_QUOTES_RESPONSE);
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: BASE_SIGNALS,
    total: BASE_SIGNALS.length,
    page: 1,
    page_size: 40,
  });
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 20,
  });
  vi.mocked(api.fetchAgents).mockResolvedValue([
    {
      id: 1,
      name: "Supply Chain Analyst",
      description: "Tracks upstream and downstream supply chains",
      is_builtin: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: null,
    },
    {
      id: 2,
      name: "Value Analyst",
      description: "Focuses on fundamental valuation",
      is_builtin: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: null,
    },
    {
      id: 3,
      name: "Momentum Analyst",
      description: "Tracks technicals and trend momentum",
      is_builtin: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: null,
    },
  ]);
  vi.mocked(api.fetchSignalCard).mockResolvedValue(BASE_SIGNALS[0]);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearPortfolioState();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("SectorsPage rotation horizon toggle & 30s commuter blitz", () => {
  it("toggles between 1W, 1D, and 1M horizons, re-ranks sectors cleanly, updates axis/headers/counts, and updates Compare Leader vs Laggard URL", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const toggle = await screen.findByTestId("sector-horizon-toggle");
    const btn1w = within(toggle).getByTestId("sector-horizon-1w");
    const btn1d = within(toggle).getByTestId("sector-horizon-1d");
    const btn1m = within(toggle).getByTestId("sector-horizon-1m");

    // Default state: 1W active
    expect(btn1w).toHaveAttribute("aria-pressed", "true");
    expect(btn1d).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("sector-rotation-eyebrow")).toHaveTextContent(
      /1-week momentum/i,
    );
    expect(screen.getByTestId("sector-axis-column-header")).toHaveTextContent(
      /1W move · breadth/i,
    );
    expect(screen.getByTestId("sector-axis-scale")).toHaveTextContent("−2.9%");
    expect(screen.getByTestId("sector-axis-scale")).toHaveTextContent("+2.9%");
    expect(screen.getByTestId("sector-advancing-pill")).toHaveTextContent(
      "2 advancing",
    );
    expect(screen.getByTestId("sector-lagging-pill")).toHaveTextContent(
      "1 lagging",
    );

    const getRowOrder = () =>
      screen
        .getAllByTestId("sector-leaderboard-row")
        .map((row) => row.getAttribute("data-sector-id"));

    expect(getRowOrder()).toEqual([
      "us_technology",
      "us_financials",
      "us_energy",
    ]);

    const compare1w = screen.getByTestId("sector-compare-leader-laggard");
    expect(compare1w).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=XOM",
    );

    // Wait for live 1D quotes to hydrate, then switch to 1D
    await waitFor(async () => {
      const api = await import("@/lib/api");
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    fireEvent.click(btn1d);

    await waitFor(() => {
      expect(getRowOrder()).toEqual([
        "us_energy",
        "us_financials",
        "us_technology",
      ]);
    });

    expect(btn1d).toHaveAttribute("aria-pressed", "true");
    expect(btn1w).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("sector-rotation-eyebrow")).toHaveTextContent(
      /1-day momentum/i,
    );
    expect(screen.getByTestId("sector-axis-column-header")).toHaveTextContent(
      /1D move · breadth/i,
    );
    expect(screen.getByTestId("sector-axis-scale")).toHaveTextContent("−3.2%");
    expect(screen.getByTestId("sector-axis-scale")).toHaveTextContent("+3.2%");
    expect(screen.getByTestId("sector-advancing-pill")).toHaveTextContent(
      "1 advancing",
    );
    expect(screen.getByTestId("sector-lagging-pill")).toHaveTextContent(
      "2 lagging",
    );

    // Leader is now Energy (XOM), laggard is now Technology (NVDA)
    expect(screen.getByTestId("sector-compare-leader-laggard")).toHaveAttribute(
      "href",
      "/tickers?ticker=XOM&compare=NVDA",
    );

    // Switch to 1M (instrument.change_1m_pct: Energy +9.6, Technology +4.2, Financials -2.4)
    fireEvent.click(btn1m);

    expect(btn1m).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("sector-rotation-eyebrow")).toHaveTextContent(
      /1-month momentum/i,
    );
    expect(screen.getByTestId("sector-axis-column-header")).toHaveTextContent(
      /1M move · breadth/i,
    );
    expect(screen.getByTestId("sector-axis-scale")).toHaveTextContent("−9.6%");
    expect(screen.getByTestId("sector-axis-scale")).toHaveTextContent("+9.6%");
    expect(getRowOrder()).toEqual([
      "us_energy",
      "us_technology",
      "us_financials",
    ]);
    expect(screen.getByTestId("sector-compare-leader-laggard")).toHaveAttribute(
      "href",
      "/tickers?ticker=XOM&compare=JPM",
    );

    // Switch back to 1W restores original order and labels
    fireEvent.click(btn1w);
    expect(getRowOrder()).toEqual([
      "us_technology",
      "us_financials",
      "us_energy",
    ]);
    expect(screen.getByTestId("sector-rotation-eyebrow")).toHaveTextContent(
      /1-week momentum/i,
    );
  });

  it("renders valid sibling covered-ticker stance pills (not nested in <a>), opens InstantThesisPulseModal in-place, and syncs R review checkmarks via commute-review-store", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const nvdaBriefBtn = await screen.findByTestId(
      "sector-leaderboard-brief-NVDA",
    );

    // Strict HTML validity: pill button must NEVER be nested inside an <a>
    expect(nvdaBriefBtn.tagName).toBe("BUTTON");
    expect(nvdaBriefBtn.closest("a")).toBeNull();

    const techRow = nvdaBriefBtn.closest(
      '[data-testid="sector-leaderboard-row"]',
    ) as HTMLElement;
    expect(techRow).toBeTruthy();

    const techAnchor = techRow.querySelector(
      'a[href="#sector-us_technology"]',
    ) as HTMLAnchorElement;
    expect(techAnchor).toBeTruthy();
    expect(techAnchor.querySelector("button")).toBeNull();

    // Technology has 4 covered tickers (NVDA=3 desks, INTC=2, MSFT=1, AMD=1) -> capped at top 3 by desk count
    const techButtons = within(techRow).getAllByRole("button");
    expect(techButtons.map((b) => b.getAttribute("data-testid"))).toEqual([
      "sector-leaderboard-brief-NVDA",
      "sector-leaderboard-brief-INTC",
      "sector-leaderboard-brief-MSFT",
    ]);
    expect(
      within(techRow).queryByTestId("sector-leaderboard-brief-AMD"),
    ).not.toBeInTheDocument();

    // Initially unreviewed
    expect(nvdaBriefBtn).toHaveAttribute("data-reviewed", "false");
    expect(
      screen.queryByTestId("sector-reviewed-check-NVDA"),
    ).not.toBeInTheDocument();

    // Clicking pill opens InstantThesisPulseModal in-place
    fireEvent.click(nvdaBriefBtn);

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByText("NVDA")).toBeInTheDocument();
    expect(
      within(drawer).getByText(/AI accelerator demand remains supply constrained/i),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent(/^1 \//);

    // Press R to mark NVDA reviewed via commute-review-store (and blitz-advance to next unreviewed)
    fireEvent.keyDown(document, { key: "r" });

    await waitFor(() => {
      expect(
        screen.getByTestId("sector-leaderboard-brief-NVDA"),
      ).toHaveAttribute("data-reviewed", "true");
    });
    expect(screen.getByTestId("sector-reviewed-check-NVDA")).toHaveTextContent(
      "✓",
    );

    const storedRaw = window.localStorage.getItem(
      getCommuteReviewedStorageKey(),
    );
    expect(storedRaw).toBeTruthy();
    expect(JSON.parse(storedRaw as string)).toContain("NVDA");

    // Blitz mode advanced the drawer to INTC; pressing ArrowLeft steps back to NVDA (now showing Reviewed)
    await waitFor(() => {
      expect(within(drawer).getByRole("heading", { name: "INTC" })).toBeInTheDocument();
    });
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    await waitFor(() => {
      expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    });
    expect(
      within(drawer).getByTestId("instant-brief-mark-reviewed"),
    ).toHaveAttribute("aria-pressed", "true");

    // Close drawer via Escape
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("instant-brief-drawer"),
      ).not.toBeInTheDocument();
    });

    // Sibling 30s button inside the sector detail card below also opens modal in-place (and is not nested in <a>)
    const cardIntcBriefBtn = screen.getByTestId(
      "sector-card-brief-us_technology-INTC",
    );
    expect(cardIntcBriefBtn.closest("a")).toBeNull();
    fireEvent.click(cardIntcBriefBtn);

    const reopenedDrawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(reopenedDrawer).getByRole("heading", { name: "INTC" }),
    ).toBeInTheDocument();
  });

  it("supports direct change_1d_pct fields on SectorRead and enforces distinct leader vs laggard tickers", async () => {
    const api = await import("@/lib/api");

    // Extended SectorRead shape with direct 1D fields and overlapping top mover NVDA
    const direct1dSectors: Array<
      SectorRead & {
        instrument: SectorRead["instrument"] & { change_1d_pct?: number | null };
        cap_weighted_change_1d_pct?: number | null;
      }
    > = [
      {
        id: "us_technology",
        name: "Technology",
        instrument: {
          ticker: "XLK",
          name: "Technology Select Sector SPDR",
          price: 232.4,
          change_1d_pct: -1.4,
          change_1w_pct: 2.5,
          change_1m_pct: 4.0,
        },
        cap_weighted_change_1w_pct: 2.4,
        breadth: { advancers: 5, decliners: 3, total: 8 },
        constituent_count: 8,
        top_movers: [
          { ticker: "NVDA", price: 145.2, change_1w_pct: 5.4, market_cap: 3_500_000_000_000 },
        ],
        bottom_movers: [
          { ticker: "INTC", price: 21.4, change_1w_pct: -4.2, market_cap: 92_000_000_000 },
        ],
      },
      {
        id: "us_semiconductors",
        name: "Semiconductors",
        instrument: {
          ticker: "SOXX",
          name: "iShares Semiconductor ETF",
          price: 224.0,
          change_1d_pct: 2.1,
          change_1w_pct: -0.9,
          change_1m_pct: 3.0,
        },
        cap_weighted_change_1w_pct: -0.8,
        breadth: { advancers: 3, decliners: 5, total: 8 },
        constituent_count: 8,
        top_movers: [
          { ticker: "NVDA", price: 145.2, change_1w_pct: 5.4, market_cap: 3_500_000_000_000 },
        ],
        bottom_movers: [
          { ticker: "MU", price: 96.0, change_1w_pct: -3.1, market_cap: 105_000_000_000 },
        ],
      },
    ];

    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: direct1dSectors,
    });
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_750_000_000,
      count: 0,
      rows: [],
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    // On 1W: Technology (+2.5) leads, Semiconductors (-0.9) lags — both share NVDA as top mover,
    // so the laggard falls back to distinct ETF ticker SOXX!
    const compare1w = await screen.findByTestId("sector-compare-leader-laggard");
    expect(compare1w).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=SOXX",
    );

    // Toggle to 1D: Semiconductors (+2.1) flips ahead of Technology (-1.4),
    // and laggard falls back from overlapping NVDA to distinct XLK!
    fireEvent.click(screen.getByTestId("sector-horizon-1d"));

    const order = screen
      .getAllByTestId("sector-leaderboard-row")
      .map((row) => row.getAttribute("data-sector-id"));
    expect(order).toEqual(["us_semiconductors", "us_technology"]);
    expect(screen.getByTestId("sector-compare-leader-laggard")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=XLK",
    );
  });

  it("copies a structured Markdown rotation brief reflecting active 1W/1D/1M horizons with 2s emerald 'Copied brief' confirmation and triggers window.print() via Print / PDF", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const copyBtn = await screen.findByTestId("sectors-copy-brief-btn");
    const printBtn = screen.getByTestId("sectors-print-btn");
    const printHeader = screen.getByTestId("sectors-print-header");

    // Print / screen utility classes
    expect(copyBtn.className).toContain("print:hidden");
    expect(printBtn.className).toContain("print:hidden");
    expect(printHeader.className).toContain("hidden");
    expect(printHeader.className).toContain("print:block");
    expect(printHeader).toHaveTextContent(
      /MarketPulse · Sector Rotation Matrix \(US · 1W\)/i,
    );

    // Wait for live 1D quotes to hydrate before enabling fake timers
    await waitFor(async () => {
      const api = await import("@/lib/api");
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    vi.useFakeTimers();
    try {
      // 1) Copy on default 1W horizon
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const md1w = writeText.mock.calls[0][0] as string;
      expect(md1w).toMatch(
        /^# MarketPulse Sector Rotation Brief \(US · 1W · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(md1w).toContain(
        "Leader: Technology (+2.85%) · Laggard: Energy (-1.15%) · Dispersion: 4.00 pp",
      );
      expect(md1w).toContain(
        "| Rank | Sector | 1W Return | Covered Stances |",
      );
      expect(md1w).toContain(
        "| 1 | Technology (XLK) | +2.85% | NVDA (BULLISH), INTC (BEARISH), MSFT (BULLISH) |",
      );
      expect(md1w).toContain(
        "| 2 | Financials (XLF) | +0.60% | JPM (NEUTRAL) |",
      );
      expect(md1w).toContain(
        "| 3 | Energy (XLE) | -1.15% | XOM (BULLISH) |",
      );
      expect(md1w).toContain(
        "> Generated by MarketPulse · Live sector momentum & multi-desk stances · Not financial advice.",
      );

      // Emerald confirmation holds for 2s then reverts
      expect(copyBtn).toHaveTextContent("✓ Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied brief");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Rotation Brief");

      // 2) Switch to 1D horizon -> copied table & print header reflect 1D ranking
      fireEvent.click(screen.getByTestId("sector-horizon-1d"));
      expect(printHeader).toHaveTextContent(
        /MarketPulse · Sector Rotation Matrix \(US · 1D\)/i,
      );

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(2);
      const md1d = writeText.mock.calls[1][0] as string;
      expect(md1d).toMatch(
        /^# MarketPulse Sector Rotation Brief \(US · 1D · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(md1d).toContain(
        "Leader: Energy (+3.20%) · Laggard: Technology (-2.00%) · Dispersion: 5.20 pp",
      );
      expect(md1d).toContain(
        "| Rank | Sector | 1D Return | Covered Stances |",
      );
      expect(md1d).toContain(
        "| 1 | Energy (XLE) | +3.20% | XOM (BULLISH) |",
      );
      expect(md1d).toContain(
        "| 3 | Technology (XLK) | -2.00% | NVDA (BULLISH), INTC (BEARISH), MSFT (BULLISH) |",
      );

      // 3) Switch to 1M horizon -> copied table reflects 1M ranking
      fireEvent.click(screen.getByTestId("sector-horizon-1m"));
      expect(printHeader).toHaveTextContent(
        /MarketPulse · Sector Rotation Matrix \(US · 1M\)/i,
      );

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(3);
      const md1m = writeText.mock.calls[2][0] as string;
      expect(md1m).toMatch(
        /^# MarketPulse Sector Rotation Brief \(US · 1M · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(md1m).toContain(
        "Leader: Energy (+9.60%) · Laggard: Financials (-2.40%) · Dispersion: 12.00 pp",
      );
      expect(md1m).toContain(
        "| Rank | Sector | 1M Return | Covered Stances |",
      );
      expect(md1m).toContain(
        "| 1 | Energy (XLE) | +9.60% | XOM (BULLISH) |",
      );
      expect(md1m).toContain(
        "| 3 | Financials (XLF) | -2.40% | JPM (NEUTRAL) |",
      );

      // 4) Print / PDF triggers window.print()
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      printSpy.mockRestore();
    }
  });
});

// ── Cycle 112 Track 112B: My Sectors Filter & 30s Sector Blitz Launcher ───────

const HK_SECTORS_RESPONSE: MarketSectorsResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    {
      id: "hk_tech",
      name: "Hang Seng TECH",
      instrument: {
        ticker: "3033.HK",
        name: "CSOP Hang Seng TECH ETF",
        price: 5.12,
        change_1w_pct: 3.4,
        change_1m_pct: 6.1,
      },
      cap_weighted_change_1w_pct: 3.1,
      breadth: { advancers: 5, decliners: 2, total: 7 },
      constituent_count: 7,
      top_movers: [
        {
          ticker: "0700.HK",
          price: 420.0,
          change_1w_pct: 4.1,
          market_cap: 3_800_000_000_000,
        },
      ],
      bottom_movers: [
        {
          ticker: "9988.HK",
          price: 96.5,
          change_1w_pct: -1.4,
          market_cap: 1_800_000_000_000,
        },
      ],
    },
    {
      id: "hk_financials",
      name: "HK Financials",
      instrument: {
        ticker: "^HSCE",
        name: "Hang Seng China Enterprises Index",
        price: 7200.0,
        change_1w_pct: 0.9,
        change_1m_pct: 2.2,
      },
      cap_weighted_change_1w_pct: 0.85,
      breadth: { advancers: 4, decliners: 2, total: 6 },
      constituent_count: 6,
      top_movers: [
        {
          ticker: "0388.HK",
          price: 310.0,
          change_1w_pct: 1.5,
          market_cap: 390_000_000_000,
        },
      ],
      bottom_movers: [
        {
          ticker: "2318.HK",
          price: 46.2,
          change_1w_pct: -0.6,
          market_cap: 820_000_000_000,
        },
      ],
    },
  ],
};

function MarketSwitchHarness({ children }: { children: React.ReactNode }) {
  const { market, setMarket } = useMarket();
  return (
    <>
      <button
        type="button"
        data-testid="test-switch-market-btn"
        onClick={() => setMarket(market === "us" ? "hk" : "us")}
      >
        Switch market ({market})
      </button>
      {children}
    </>
  );
}

describe("Cycle 112B: My Sectors filter pill & 30s Sector Blitz launcher", () => {
  it("hides My Sectors filter pill when portfolio is empty or unmatched, and displays exact sector count when holdings match", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    await screen.findByTestId("sector-cards-grid");

    // Empty portfolio -> filter pill stays completely hidden
    expect(
      screen.queryByTestId("sectors-my-book-filter-btn"),
    ).not.toBeInTheDocument();

    // Non-matching HKEX holding on US market -> filter pill remains hidden
    act(() => {
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 352,
        currency: "HKD",
      });
    });
    expect(
      screen.queryByTestId("sectors-my-book-filter-btn"),
    ).not.toBeInTheDocument();

    // Add US holdings across 2 sectors (Technology: NVDA, Energy: XOM)
    act(() => {
      upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
      upsertPortfolioHolding({ ticker: "XOM", shares: 20, avgCost: 112.0 });
    });

    const filterBtn = await screen.findByTestId("sectors-my-book-filter-btn");
    expect(filterBtn).toHaveTextContent("My Sectors (2)");
    expect(filterBtn).toHaveAttribute("aria-pressed", "false");
    expect(filterBtn.className).toContain("print:hidden");
    expect(filterBtn.className).toContain("border-[var(--al-outline)]");
    expect(filterBtn.className).toContain("bg-[var(--al-surface-card)]");
  });

  it("toggles My Sectors filter with brushed-gold high-contrast styling, aria-pressed='true', playDeskSound('tick'), and filters both leaderboard rows and sector-cards-grid", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const filterBtn = await screen.findByTestId("sectors-my-book-filter-btn");
    expect(filterBtn).toHaveTextContent("My Sectors (1)");
    expect(filterBtn).toHaveAttribute("aria-pressed", "false");

    const getCardIds = () =>
      within(screen.getByTestId("sector-cards-grid"))
        .getAllByTestId("sector-pulse-card")
        .map((card) => card.getAttribute("data-sector-id"));
    const getRowIds = () =>
      screen
        .getAllByTestId("sector-leaderboard-row")
        .map((row) => row.getAttribute("data-sector-id"));

    // All 3 sectors shown before activation
    expect(getCardIds()).toEqual([
      "us_technology",
      "us_financials",
      "us_energy",
    ]);
    expect(getRowIds()).toEqual([
      "us_technology",
      "us_financials",
      "us_energy",
    ]);
    expect(screen.getByTestId("sectors-start-blitz-btn")).toHaveTextContent(
      "30s Blitz (6 left)",
    );

    // Activate My Sectors filter
    fireEvent.click(filterBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(filterBtn).toHaveAttribute("aria-pressed", "true");
    expect(filterBtn.className).toContain("border-[var(--al-gold)]");
    expect(filterBtn.className).toContain("bg-[#fef9eb]");
    expect(filterBtn.className).toContain("text-[#7c5a00]");
    expect(filterBtn.className).toContain("dark:bg-[#241d0c]");
    expect(filterBtn.className).toContain("dark:text-[#f5d57a]");

    // Both sector-cards-grid and leaderboard rows filter strictly to owned sector
    expect(getCardIds()).toEqual(["us_technology"]);
    expect(getRowIds()).toEqual(["us_technology"]);
    expect(screen.getByTestId("sectors-start-blitz-btn")).toHaveTextContent(
      "30s Blitz (4 left)",
    );

    // Toggle off restores full sector list and plays tick cue again
    fireEvent.click(filterBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(filterBtn).toHaveAttribute("aria-pressed", "false");
    expect(getCardIds()).toEqual([
      "us_technology",
      "us_financials",
      "us_energy",
    ]);
    expect(getRowIds()).toEqual([
      "us_technology",
      "us_financials",
      "us_energy",
    ]);
  });

  it("matches HKEX 0700.HK in My Sectors filter and resets filter state cleanly when switching US ↔ HKEX", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });

    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketSectors).mockImplementation(async (m) =>
      m === "hk" ? HK_SECTORS_RESPONSE : BASE_SECTORS_RESPONSE,
    );
    vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (m) =>
      m === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong", currency: "HKD" },
            sectors: [
              {
                id: "hk_tech",
                name: "Hang Seng TECH",
                instrument: "3033.HK",
                instrument_name: "CSOP Hang Seng TECH ETF",
                constituents: ["0700.HK", "9988.HK"],
              },
              {
                id: "hk_financials",
                name: "HK Financials",
                instrument: "^HSCE",
                instrument_name: "Hang Seng China Enterprises Index",
                constituents: ["0388.HK", "2318.HK"],
              },
            ],
          }
        : BASE_CATALOG_RESPONSE,
    );
    vi.mocked(api.fetchSignals).mockImplementation(async (params) =>
      params?.market === "hk"
        ? {
            items: [
              makeSignalCard("0700.HK", 1, "BULLISH", {
                one_line: "Tencent gaming & WeChat ad margins expanding.",
              }),
            ],
            total: 1,
            page: 1,
            page_size: 40,
          }
        : {
            items: BASE_SIGNALS,
            total: BASE_SIGNALS.length,
            page: 1,
            page_size: 40,
          },
    );

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(
      <MarketSwitchHarness>
        <SectorsPage />
      </MarketSwitchHarness>,
    );

    // Activate My Sectors on US
    const usFilterBtn = await screen.findByTestId("sectors-my-book-filter-btn");
    expect(usFilterBtn).toHaveTextContent("My Sectors (1)");
    fireEvent.click(usFilterBtn);
    expect(usFilterBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      within(screen.getByTestId("sector-cards-grid"))
        .getAllByTestId("sector-pulse-card")
        .map((c) => c.getAttribute("data-sector-id")),
    ).toEqual(["us_technology"]);

    // Switch to HKEX -> filter resets cleanly to inactive and shows all HKEX sectors
    fireEvent.click(screen.getByTestId("test-switch-market-btn"));

    await waitFor(() => {
      const ids = within(screen.getByTestId("sector-cards-grid"))
        .getAllByTestId("sector-pulse-card")
        .map((c) => c.getAttribute("data-sector-id"));
      expect(ids).toEqual(["hk_tech", "hk_financials"]);
    });

    const hkFilterBtn = screen.getByTestId("sectors-my-book-filter-btn");
    expect(hkFilterBtn).toHaveTextContent("My Sectors (1)");
    expect(hkFilterBtn).toHaveAttribute("aria-pressed", "false");

    // Activating My Sectors on HKEX filters strictly to Hang Seng TECH (0700.HK)
    fireEvent.click(hkFilterBtn);
    expect(hkFilterBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      within(screen.getByTestId("sector-cards-grid"))
        .getAllByTestId("sector-pulse-card")
        .map((c) => c.getAttribute("data-sector-id")),
    ).toEqual(["hk_tech"]);
    expect(
      screen
        .getAllByTestId("sector-leaderboard-row")
        .map((r) => r.getAttribute("data-sector-id")),
    ).toEqual(["hk_tech"]);

    // Switching back to US resets cleanly again (all 3 US sectors shown)
    fireEvent.click(screen.getByTestId("test-switch-market-btn"));

    await waitFor(() => {
      const ids = within(screen.getByTestId("sector-cards-grid"))
        .getAllByTestId("sector-pulse-card")
        .map((c) => c.getAttribute("data-sector-id"));
      expect(ids).toEqual(["us_technology", "us_financials", "us_energy"]);
    });
    expect(screen.getByTestId("sectors-my-book-filter-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("displays 30s Blitz launcher with accurate unreviewed count, opens InstantThesisPulseModal on the first unreviewed ticker (skipping reviewed ones), and plays tick sound", async () => {
    // Queue in default 1W order: NVDA, INTC, MSFT, AMD, JPM, XOM (6 total).
    // Pre-mark first 2 reviewed so MSFT is the first unreviewed ticker.
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["NVDA", "INTC"]),
    );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const blitzBtn = await screen.findByTestId("sectors-start-blitz-btn");
    expect(blitzBtn).toHaveTextContent("30s Blitz (4 left)");
    expect(blitzBtn.className).toContain("print:hidden");
    expect(blitzBtn.className).toContain("border-[var(--al-gold)]");
    expect(blitzBtn.className).toContain("bg-[#fef9eb]");
    expect(blitzBtn.className).toContain("text-[#7c5a00]");
    expect(blitzBtn.className).toContain("dark:bg-[#241d0c]");
    expect(blitzBtn.className).toContain("dark:text-[#f5d57a]");

    fireEvent.click(blitzBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "MSFT" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("3 / 6");

    // Marking MSFT reviewed live-updates the remaining count to 3 left
    fireEvent.keyDown(document, { key: "r" });
    await waitFor(() => {
      expect(screen.getByTestId("sectors-start-blitz-btn")).toHaveTextContent(
        "30s Blitz (3 left)",
      );
    });
  });

  it("shows '30s Blitz · All reviewed' without duplicate checkmarks, falls back to first covered ticker on click, and hides when no tickers are covered", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["NVDA", "INTC", "MSFT", "AMD", "JPM", "XOM"]),
    );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const blitzBtn = await screen.findByTestId("sectors-start-blitz-btn");
    expect(blitzBtn).toHaveTextContent("30s Blitz · All reviewed");
    expect(blitzBtn.textContent).not.toContain("✓");

    // Falls back to first covered ticker (NVDA) when all are reviewed
    fireEvent.click(blitzBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 6");

    // When zero tickers are desk-covered, launcher hides completely
    cleanup();
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderSectorsPage(<SectorsPage />);
    await screen.findByTestId("sector-cards-grid");
    expect(
      screen.queryByTestId("sectors-start-blitz-btn"),
    ).not.toBeInTheDocument();
  });

  it("enforces strict Next.js 16 default-only page export and zero .al-glass tokens", async () => {
    const sectorsModule = await import("@/app/sectors/page");
    expect(Object.keys(sectorsModule)).toEqual(["default"]);
    expect(typeof sectorsModule.default).toBe("function");

    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    const SectorsPage = sectorsModule.default;
    const { container } = renderSectorsPage(<SectorsPage />);

    const filterBtn = await screen.findByTestId("sectors-my-book-filter-btn");
    expect(screen.getByTestId("sectors-start-blitz-btn")).toBeInTheDocument();
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");

    // Still zero .al-glass after toggling My Sectors active
    fireEvent.click(filterBtn);
    expect(filterBtn).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
  });
});

// ── Cycle 131B: Header Compare #1 vs Laggard & Save Leader to Note ───────────

describe("Cycle 131B: Header Compare #1 vs Laggard link & Save Leader to Note", () => {
  it("renders sectors-compare-top-bottom-link with exact top-vs-bottom /tickers href, print:hidden & mobile-safe classes, and fires playDeskSound('tick') on click", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const compareLink = await screen.findByTestId(
      "sectors-compare-top-bottom-link",
    );
    expect(compareLink.tagName).toBe("A");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=XOM",
    );
    expect(compareLink).toHaveTextContent("Compare NVDA vs XOM");
    expect(compareLink.querySelectorAll("svg")).toHaveLength(1);
    expect(compareLink.className).toContain("al-print-hide");
    expect(compareLink.className).toContain("print:hidden");
    expect(compareLink.className).toContain("min-w-0");
    expect(compareLink.className).toContain("max-w-full");
    expect(compareLink.className).toContain("shrink-0");
    expect(compareLink.className).toContain("whitespace-nowrap");

    fireEvent.click(compareLink);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("updates sectors-compare-top-bottom-link dynamically across 1D / 1W / 1M horizons and My Sectors toggle", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "JPM", shares: 10, avgCost: 205.0 });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    // Default 1W: #1 Technology (NVDA) vs #3 Energy (XOM)
    const compareLink = await screen.findByTestId(
      "sectors-compare-top-bottom-link",
    );
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=XOM",
    );
    expect(compareLink).toHaveTextContent("Compare NVDA vs XOM");

    // Wait for live 1D quotes to hydrate before switching to 1D
    await waitFor(async () => {
      const api = await import("@/lib/api");
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    // Switch to 1D: #1 Energy (+3.20%, XOM) vs #3 Technology (-2.00%, NVDA)
    fireEvent.click(screen.getByTestId("sector-horizon-1d"));
    await waitFor(() => {
      expect(
        screen.getByTestId("sectors-compare-top-bottom-link"),
      ).toHaveAttribute("href", "/tickers?ticker=XOM&compare=NVDA");
    });
    expect(
      screen.getByTestId("sectors-compare-top-bottom-link"),
    ).toHaveTextContent("Compare XOM vs NVDA");

    // Switch to 1M: #1 Energy (+9.60%, XOM) vs #3 Financials (-2.40%, JPM)
    fireEvent.click(screen.getByTestId("sector-horizon-1m"));
    expect(
      screen.getByTestId("sectors-compare-top-bottom-link"),
    ).toHaveAttribute("href", "/tickers?ticker=XOM&compare=JPM");
    expect(
      screen.getByTestId("sectors-compare-top-bottom-link"),
    ).toHaveTextContent("Compare XOM vs JPM");

    // Back to 1W + activate My Sectors (Technology & Financials) -> NVDA vs JPM
    fireEvent.click(screen.getByTestId("sector-horizon-1w"));
    expect(
      screen.getByTestId("sectors-compare-top-bottom-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=XOM");

    const mySectorsBtn = screen.getByTestId("sectors-my-book-filter-btn");
    expect(mySectorsBtn).toHaveTextContent("My Sectors (2)");
    fireEvent.click(mySectorsBtn);
    expect(
      screen.getByTestId("sectors-compare-top-bottom-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=JPM");
    expect(
      screen.getByTestId("sectors-compare-top-bottom-link"),
    ).toHaveTextContent("Compare NVDA vs JPM");

    // Deactivate My Sectors -> restores NVDA vs XOM
    fireEvent.click(mySectorsBtn);
    expect(
      screen.getByTestId("sectors-compare-top-bottom-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=XOM");
  });

  it("hides sectors-compare-top-bottom-link when fewer than 2 sectors or 2 distinct tickers exist, and falls back to pickRepresentativeTicker when uncovered", async () => {
    // 1) My Sectors with only 1 matched sector -> compare link hides, save leader note stays visible
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const mySectorsBtn = await screen.findByTestId("sectors-my-book-filter-btn");
    expect(
      screen.getByTestId("sectors-compare-top-bottom-link"),
    ).toBeInTheDocument();

    fireEvent.click(mySectorsBtn);
    expect(
      screen.queryByTestId("sectors-compare-top-bottom-link"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("sectors-save-leader-note-btn")).toHaveTextContent(
      "Save NVDA Note",
    );

    // 2) Two sectors with identical single ticker (NVDA only) -> hides self-compare link
    cleanup();
    clearPortfolioState();
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard("NVDA", 1, "BULLISH")],
      total: 1,
      page: 1,
      page_size: 40,
    });
    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        {
          id: "us_ai",
          name: "AI Leaders",
          instrument: {
            ticker: "NVDA",
            name: "NVIDIA Proxy",
            price: 145.2,
            change_1w_pct: 4.5,
            change_1m_pct: 8.0,
          },
          cap_weighted_change_1w_pct: 4.5,
          breadth: { advancers: 1, decliners: 0, total: 1 },
          constituent_count: 1,
          top_movers: [
            { ticker: "NVDA", price: 145.2, change_1w_pct: 4.5, market_cap: 3_500_000_000_000 },
          ],
          bottom_movers: [],
        },
        {
          id: "us_chips",
          name: "Chip Proxy",
          instrument: {
            ticker: "NVDA",
            name: "NVIDIA Proxy 2",
            price: 145.2,
            change_1w_pct: 1.2,
            change_1m_pct: 2.0,
          },
          cap_weighted_change_1w_pct: 1.2,
          breadth: { advancers: 1, decliners: 0, total: 1 },
          constituent_count: 1,
          top_movers: [
            { ticker: "NVDA", price: 145.2, change_1w_pct: 1.2, market_cap: 3_500_000_000_000 },
          ],
          bottom_movers: [],
        },
      ],
    });
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [],
    });
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_750_000_000,
      count: 0,
      rows: [],
    });

    renderSectorsPage(<SectorsPage />);
    await screen.findByTestId("sectors-save-leader-note-btn");
    expect(
      screen.queryByTestId("sectors-compare-top-bottom-link"),
    ).not.toBeInTheDocument();

    // 3) Uncovered sectors (0 signals), both positive -> falls back to pickRepresentativeTicker
    cleanup();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });
    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        {
          ...BASE_SECTORS_RESPONSE.sectors[0],
          instrument: {
            ...BASE_SECTORS_RESPONSE.sectors[0].instrument,
            change_1w_pct: 4.82,
          },
        },
        {
          ...BASE_SECTORS_RESPONSE.sectors[2],
          instrument: {
            ...BASE_SECTORS_RESPONSE.sectors[2].instrument,
            change_1w_pct: 0.6,
          },
        },
      ],
    });

    renderSectorsPage(<SectorsPage />);
    const fallbackLink = await screen.findByTestId(
      "sectors-compare-top-bottom-link",
    );
    expect(fallbackLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=JPM",
    );
    expect(fallbackLink).toHaveTextContent("Compare NVDA vs JPM");
    expect(screen.getByTestId("sectors-save-leader-note-btn")).toHaveTextContent(
      "Save NVDA Note",
    );
  });

  it("persists the live rotation note (<= 200 chars) to ticker-notes-store, plays complete cue, shows single-SVG solid emerald Saved {ticker} without duplicate checkmark, and reverts after 2000ms", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const saveBtn = await screen.findByTestId("sectors-save-leader-note-btn");
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn).toHaveTextContent("Save NVDA Note");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveBtn.className).toContain("al-print-hide");
    expect(saveBtn.className).toContain("print:hidden");

    // Wait for live 1D quotes before enabling fake timers
    await waitFor(async () => {
      const api = await import("@/lib/api");
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    vi.useFakeTimers();
    try {
      fireEvent.click(saveBtn);

      const savedEntry = getTickerNote("NVDA");
      expect(savedEntry).not.toBeNull();
      expect(savedEntry!.note).toBe(
        "[Sector Rotation · 1W] Technology #1 (+2.85%) · Leader NVDA · Spread 4.00% vs Energy",
      );
      expect(savedEntry!.note.length).toBeLessThanOrEqual(
        TICKER_NOTE_MAX_LENGTH,
      );

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn.textContent).toBe("Saved NVDA");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(saveBtn.style.color).toBe("var(--al-green-fg)");

      // Holds through 1900ms, reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn.textContent).toBe("Saved NVDA");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save NVDA Note");
      expect(saveBtn.style.backgroundColor).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("updates sectors-save-leader-note-btn and persisted summary across 1D / 1W / 1M horizons and resets Saved state immediately on horizon switch", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const saveBtn = await screen.findByTestId("sectors-save-leader-note-btn");
    await waitFor(async () => {
      const api = await import("@/lib/api");
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    // Save on 1W -> flips to Saved NVDA
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent).toBe("Saved NVDA");

    // Switch to 1D -> resets immediately & targets Energy leader XOM
    fireEvent.click(screen.getByTestId("sector-horizon-1d"));
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn).toHaveTextContent("Save XOM Note");

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent).toBe("Saved XOM");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(getTickerNote("XOM")?.note).toBe(
      "[Sector Rotation · 1D] Energy #1 (+3.20%) · Leader XOM · Spread 5.20% vs Technology",
    );

    // Switch to 1M -> resets immediately & persists 1M spread vs Financials
    fireEvent.click(screen.getByTestId("sector-horizon-1m"));
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn).toHaveTextContent("Save XOM Note");

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("XOM")?.note).toBe(
      "[Sector Rotation · 1M] Energy #1 (+9.60%) · Leader XOM · Spread 12.00% vs Financials",
    );
    expect(soundSpy).toHaveBeenCalledWith("complete");

    // Switching back to 1W resets immediately even within 2000ms
    fireEvent.click(screen.getByTestId("sector-horizon-1w"));
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn).toHaveTextContent("Save NVDA Note");
  });

  it("clears pending 2000ms timer cleanly on unmount and resets cleanly across US <-> HKEX market switches", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketSectors).mockImplementation(async (m) =>
      m === "hk" ? HK_SECTORS_RESPONSE : BASE_SECTORS_RESPONSE,
    );
    vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (m) =>
      m === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong", currency: "HKD" },
            sectors: [
              {
                id: "hk_tech",
                name: "Hang Seng TECH",
                instrument: "3033.HK",
                instrument_name: "CSOP Hang Seng TECH ETF",
                constituents: ["0700.HK", "9988.HK"],
              },
              {
                id: "hk_financials",
                name: "HK Financials",
                instrument: "^HSCE",
                instrument_name: "Hang Seng China Enterprises Index",
                constituents: ["0388.HK", "2318.HK"],
              },
            ],
          }
        : BASE_CATALOG_RESPONSE,
    );
    vi.mocked(api.fetchSignals).mockImplementation(async (params) =>
      params?.market === "hk"
        ? {
            items: [makeSignalCard("0700.HK", 1, "BULLISH")],
            total: 1,
            page: 1,
            page_size: 40,
          }
        : {
            items: BASE_SIGNALS,
            total: BASE_SIGNALS.length,
            page: 1,
            page_size: 40,
          },
    );

    const { default: SectorsPage } = await import("@/app/sectors/page");
    const { unmount } = renderSectorsPage(
      <MarketSwitchHarness>
        <SectorsPage />
      </MarketSwitchHarness>,
    );

    const usSaveBtn = await screen.findByTestId("sectors-save-leader-note-btn");
    fireEvent.click(usSaveBtn);
    expect(usSaveBtn).toHaveAttribute("data-saved", "true");
    expect(usSaveBtn.textContent).toBe("Saved NVDA");

    // Switch to HKEX -> resets cleanly & updates compare + save leader buttons to 0700.HK
    fireEvent.click(screen.getByTestId("test-switch-market-btn"));

    await waitFor(() => {
      expect(
        screen.getByTestId("sectors-compare-top-bottom-link"),
      ).toHaveAttribute("href", "/tickers?ticker=0700.HK&compare=0388.HK");
    });

    const hkSaveBtn = screen.getByTestId("sectors-save-leader-note-btn");
    expect(hkSaveBtn).toHaveAttribute("data-saved", "false");
    expect(hkSaveBtn).toHaveTextContent("Save 0700.HK Note");

    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      fireEvent.click(hkSaveBtn);
      expect(hkSaveBtn).toHaveAttribute("data-saved", "true");
      expect(hkSaveBtn.textContent).toBe("Saved 0700.HK");
      expect(getTickerNote("0700.HK")?.note).toBe(
        "[Sector Rotation · 1W] Hang Seng TECH #1 (+3.40%) · Leader 0700.HK · Spread 2.50% vs HK Financials",
      );

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("caps long sector names strictly at TICKER_NOTE_MAX_LENGTH (200 chars) with clean ellipsis truncation", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        {
          ...BASE_SECTORS_RESPONSE.sectors[0],
          name: "Global Semiconductors, Artificial Intelligence Compute Infrastructure, High-Bandwidth Memory & Sovereign Cloud Hardware Leadership Basket",
          instrument: {
            ...BASE_SECTORS_RESPONSE.sectors[0].instrument,
            change_1w_pct: 4.82,
          },
        },
        {
          ...BASE_SECTORS_RESPONSE.sectors[1],
          name: "Integrated Upstream Exploration, Refining, Midstream Pipeline & Traditional Thermal Energy Producers Complex",
          instrument: {
            ...BASE_SECTORS_RESPONSE.sectors[1].instrument,
            change_1w_pct: -1.28,
          },
        },
      ],
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const saveBtn = await screen.findByTestId("sectors-save-leader-note-btn");
    fireEvent.click(saveBtn);

    const saved = getTickerNote("NVDA");
    expect(saved).not.toBeNull();
    expect(saved!.note).toMatch(/^\[Sector Rotation · 1W\] Global Semiconductors/);
    expect(saved!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(saved!.note.endsWith("…")).toBe(true);
  });

  it("prioritizes top desk-covered ticker over uncovered top_mover for both compare link and save leader note", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        {
          ...BASE_SECTORS_RESPONSE.sectors[0],
          top_movers: [
            { ticker: "AVGO", price: 188.0, change_1w_pct: 6.2, market_cap: 880_000_000_000 },
            { ticker: "NVDA", price: 145.2, change_1w_pct: 5.4, market_cap: 3_500_000_000_000 },
          ],
        },
        {
          ...BASE_SECTORS_RESPONSE.sectors[1],
          top_movers: [
            { ticker: "CVX", price: 158.0, change_1w_pct: 2.0, market_cap: 290_000_000_000 },
            { ticker: "XOM", price: 118.5, change_1w_pct: 1.8, market_cap: 520_000_000_000 },
          ],
        },
      ],
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    // NVDA (3 covered desks) beats uncovered AVGO; XOM (2 covered desks) beats uncovered CVX
    const compareLink = await screen.findByTestId(
      "sectors-compare-top-bottom-link",
    );
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=XOM",
    );
    expect(compareLink).toHaveTextContent("Compare NVDA vs XOM");

    const saveBtn = screen.getByTestId("sectors-save-leader-note-btn");
    expect(saveBtn).toHaveTextContent("Save NVDA Note");
  });

  it("enforces strict default-only Next.js 16 export, zero .al-glass, zero backdrop-blur, print:hidden, and mobile-safe wrapping", async () => {
    const sectorsModule = await import("@/app/sectors/page");
    expect(Object.keys(sectorsModule)).toEqual(["default"]);
    expect(typeof sectorsModule.default).toBe("function");

    const SectorsPage = sectorsModule.default;
    const { container } = renderSectorsPage(<SectorsPage />);

    const compareLink = await screen.findByTestId(
      "sectors-compare-top-bottom-link",
    );
    const saveBtn = screen.getByTestId("sectors-save-leader-note-btn");

    // Trigger emerald saved state as well to verify both visual states
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    for (const el of [compareLink, saveBtn]) {
      expect(el.className).toContain("al-print-hide");
      expect(el.className).toContain("print:hidden");
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
      expect(el.className).toContain("shrink-0");
      expect(el.className).toContain("whitespace-nowrap");
    }

    const actionBar = compareLink.parentElement as HTMLElement;
    expect(actionBar).toBeTruthy();
    expect(actionBar.className).toContain("flex-wrap");
    expect(actionBar.className).toContain("min-w-0");
    expect(actionBar.className).toContain("max-w-full");
  });
});
