/**
 * Unit & component tests for Track 176A (/sectors 3-Lens Leaderboard Sort):
 * - Strict Next.js 16 default-only export on `src/app/sectors/page.tsx`
 * - 3-Lens Sort Bar (`Return` / `Breadth %` / `A–Z`) synced across:
 *   1) SectorRotationLeaderboard (`sector-leaderboard-row`)
 *   2) Sector cards grid (`sector-pulse-card`)
 *   3) Copy Rotation Brief Markdown (`sectors-copy-brief-btn`)
 * - High-contrast brushed-gold Light/Dark active styling & solid inactive pills
 * - Breadth % ordering (`total > 0 ? advancers / total : -1`), 0-total last,
 *   return descending & A–Z tie-breakers, case-insensitive A–Z localeCompare
 * - Horizon switching (1D / 1W / 1M) & My Sectors filter composition
 * - Immediate clearing of `Copied brief` confirmation on sort switch
 * - Market-scoped auto-reset to `"return"` on US <-> HKEX switch (zero useEffect setState)
 * - Visibility guard when `<= 1` sector & static/DOM zero-.al-glass / zero-backdrop-blur guard
 */

import fs from "node:fs";
import path from "node:path";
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
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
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

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function getLeaderboardOrder(): string[] {
  return screen
    .getAllByTestId("sector-leaderboard-row")
    .map((row) => row.getAttribute("data-sector-id") ?? "");
}

function getCardGridOrder(): string[] {
  return within(screen.getByTestId("sector-cards-grid"))
    .getAllByTestId("sector-pulse-card")
    .map((card) => card.getAttribute("data-sector-id") ?? "");
}

let nextCardId = 300;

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
    key_catalyst: `${ticker} quarterly earnings catalyst.`,
    key_risk: `${ticker} macro volatility risk.`,
    confidence: 0.85,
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

/**
 * 4 US sectors intentionally designed so 1W Return, Breadth %, and A–Z produce
 * 3 completely distinct orderings:
 * - Return (1W): Technology (+3.40%) > Financials (+1.20%) > Utilities (+0.45%) > Energy (-1.60%)
 * - Breadth %:   Utilities (9/10 = 90%) > Energy (4/5 = 80%) > Technology (5/8 = 62.5%) > Financials (2/8 = 25%)
 * - A–Z:         Energy > Financials > Technology > Utilities
 */
const US_SECTORS_RESPONSE: MarketSectorsResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "us_energy",
      name: "Energy",
      instrument: {
        ticker: "XLE",
        name: "Energy Select Sector SPDR",
        price: 91.2,
        change_1w_pct: -1.6,
        change_1m_pct: 8.4,
      },
      cap_weighted_change_1w_pct: -1.3,
      breadth: { advancers: 4, decliners: 1, total: 5 },
      constituent_count: 5,
      top_movers: [
        {
          ticker: "XOM",
          price: 118.5,
          change_1w_pct: 1.4,
          market_cap: 520_000_000_000,
        },
      ],
      bottom_movers: [
        {
          ticker: "SLB",
          price: 42.1,
          change_1w_pct: -2.8,
          market_cap: 60_000_000_000,
        },
      ],
    },
    {
      id: "us_technology",
      name: "Technology",
      instrument: {
        ticker: "XLK",
        name: "Technology Select Sector SPDR",
        price: 232.4,
        change_1w_pct: 3.4,
        change_1m_pct: 4.1,
      },
      cap_weighted_change_1w_pct: 3.6,
      breadth: { advancers: 5, decliners: 3, total: 8 },
      constituent_count: 8,
      top_movers: [
        {
          ticker: "NVDA",
          price: 145.2,
          change_1w_pct: 5.4,
          market_cap: 3_500_000_000_000,
        },
      ],
      bottom_movers: [
        {
          ticker: "INTC",
          price: 21.4,
          change_1w_pct: -3.2,
          market_cap: 92_000_000_000,
        },
      ],
    },
    {
      id: "us_utilities",
      name: "Utilities",
      instrument: {
        ticker: "XLU",
        name: "Utilities Select Sector SPDR",
        price: 78.6,
        change_1w_pct: 0.45,
        change_1m_pct: 1.9,
      },
      cap_weighted_change_1w_pct: 0.5,
      breadth: { advancers: 9, decliners: 1, total: 10 },
      constituent_count: 10,
      top_movers: [
        {
          ticker: "NEE",
          price: 76.0,
          change_1w_pct: 1.9,
          market_cap: 155_000_000_000,
        },
      ],
      bottom_movers: [
        {
          ticker: "DUK",
          price: 112.4,
          change_1w_pct: -0.4,
          market_cap: 86_000_000_000,
        },
      ],
    },
    {
      id: "us_financials",
      name: "Financials",
      instrument: {
        ticker: "XLF",
        name: "Financial Select Sector SPDR",
        price: 46.8,
        change_1w_pct: 1.2,
        change_1m_pct: -2.1,
      },
      cap_weighted_change_1w_pct: 1.05,
      breadth: { advancers: 2, decliners: 6, total: 8 },
      constituent_count: 8,
      top_movers: [
        {
          ticker: "JPM",
          price: 214.0,
          change_1w_pct: 1.8,
          market_cap: 600_000_000_000,
        },
      ],
      bottom_movers: [
        {
          ticker: "BAC",
          price: 41.2,
          change_1w_pct: -1.1,
          market_cap: 320_000_000_000,
        },
      ],
    },
  ],
};

const US_CATALOG_RESPONSE: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "us_energy",
      name: "Energy",
      instrument: "XLE",
      instrument_name: "Energy Select Sector SPDR",
      constituents: ["XOM", "SLB"],
    },
    {
      id: "us_technology",
      name: "Technology",
      instrument: "XLK",
      instrument_name: "Technology Select Sector SPDR",
      constituents: ["NVDA", "INTC"],
    },
    {
      id: "us_utilities",
      name: "Utilities",
      instrument: "XLU",
      instrument_name: "Utilities Select Sector SPDR",
      constituents: ["NEE", "DUK"],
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

// 1D quotes order: Energy (+2.90%) > Utilities (+0.80%) > Financials (-0.60%) > Technology (-1.80%)
const US_QUOTES_RESPONSE: MarketQuotesResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  scanned_at: 1_750_000_000,
  count: 8,
  rows: [
    { ticker: "XOM", sectors: ["Energy"], price: 120.0, change_1d_pct: 3.4, change_1w_pct: 1.4, volume: 12_000_000, error: null },
    { ticker: "SLB", sectors: ["Energy"], price: 43.0, change_1d_pct: 2.4, change_1w_pct: -2.8, volume: 9_000_000, error: null },
    { ticker: "NEE", sectors: ["Utilities"], price: 77.0, change_1d_pct: 1.0, change_1w_pct: 1.9, volume: 7_000_000, error: null },
    { ticker: "DUK", sectors: ["Utilities"], price: 113.0, change_1d_pct: 0.6, change_1w_pct: -0.4, volume: 5_000_000, error: null },
    { ticker: "JPM", sectors: ["Financials"], price: 213.0, change_1d_pct: -0.4, change_1w_pct: 1.8, volume: 8_000_000, error: null },
    { ticker: "BAC", sectors: ["Financials"], price: 40.7, change_1d_pct: -0.8, change_1w_pct: -1.1, volume: 22_000_000, error: null },
    { ticker: "NVDA", sectors: ["Technology"], price: 142.0, change_1d_pct: -2.0, change_1w_pct: 5.4, volume: 45_000_000, error: null },
    { ticker: "INTC", sectors: ["Technology"], price: 21.0, change_1d_pct: -1.6, change_1w_pct: -3.2, volume: 30_000_000, error: null },
  ],
};

const US_SIGNALS: SignalCard[] = [
  makeSignalCard("NVDA", 1, "BULLISH"),
  makeSignalCard("NVDA", 2, "BULLISH"),
  makeSignalCard("XOM", 1, "BULLISH"),
  makeSignalCard("JPM", 1, "NEUTRAL"),
  makeSignalCard("NEE", 1, "BULLISH"),
];

/**
 * 3 HKEX sectors with distinct Return vs Breadth % vs A–Z order:
 * - Return (1W): Hang Seng TECH (+3.40%) > HK Financials (+1.10%) > China Telecom (-0.50%)
 * - Breadth %:   China Telecom (5/6 = 83.3%) > HK Financials (4/6 = 66.7%) > Hang Seng TECH (3/8 = 37.5%)
 * - A–Z:         China Telecom > Hang Seng TECH > HK Financials
 */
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
      breadth: { advancers: 3, decliners: 5, total: 8 },
      constituent_count: 8,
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
        change_1w_pct: 1.1,
        change_1m_pct: 2.2,
      },
      cap_weighted_change_1w_pct: 0.9,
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
    {
      id: "hk_telecom",
      name: "China Telecom",
      instrument: {
        ticker: "0941.HK",
        name: "China Mobile",
        price: 74.5,
        change_1w_pct: -0.5,
        change_1m_pct: 3.8,
      },
      cap_weighted_change_1w_pct: -0.4,
      breadth: { advancers: 5, decliners: 1, total: 6 },
      constituent_count: 6,
      top_movers: [
        {
          ticker: "0941.HK",
          price: 74.5,
          change_1w_pct: 0.9,
          market_cap: 1_600_000_000_000,
        },
      ],
      bottom_movers: [
        {
          ticker: "0728.HK",
          price: 4.6,
          change_1w_pct: -1.2,
          market_cap: 410_000_000_000,
        },
      ],
    },
  ],
};

beforeEach(async () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearTickerNotes();
  nextCardId = 300;

  const api = await import("@/lib/api");
  vi.mocked(api.fetchMarketSectors).mockResolvedValue(US_SECTORS_RESPONSE);
  vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue(US_CATALOG_RESPONSE);
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue(US_QUOTES_RESPONSE);
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: US_SIGNALS,
    total: US_SIGNALS.length,
    page: 1,
    page_size: 40,
  });
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 20,
  });
  vi.mocked(api.fetchAgents).mockResolvedValue([]);
  vi.mocked(api.fetchSignalCard).mockResolvedValue(US_SIGNALS[0]);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearPortfolioState();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("Track 176A: /sectors 3-Lens Leaderboard Sort (Return / Breadth % / A–Z)", () => {
  it("1. enforces strict Next.js 16 default-only export on app/sectors/page.tsx", async () => {
    const sectorsModule = await import("@/app/sectors/page");
    expect(Object.keys(sectorsModule)).toEqual(["default"]);
    expect(typeof sectorsModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/sectors/page.tsx"),
      "utf8",
    );
    const codeOnly = stripTsxComments(source);
    const exportLines = codeOnly
      .split(/\r?\n/)
      .filter((line) => /^\s*export\b/.test(line));
    expect(exportLines).toEqual(["export default function SectorsPage() {"]);
  });

  it("2. defaults to Return sort active with high-contrast brushed-gold Light/Dark pill classes and preserves exact 1W return order", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const sortBar = await screen.findByTestId("sectors-page-sort-bar");
    expect(sortBar).toHaveAttribute("role", "group");
    expect(sortBar).toHaveAttribute("aria-label", "Sort sectors");
    expect(sortBar.className).toContain("al-print-hide");
    expect(sortBar.className).toContain("print:hidden");

    const returnBtn = within(sortBar).getByTestId("sectors-page-sort-return");
    const breadthBtn = within(sortBar).getByTestId("sectors-page-sort-breadth");
    const alphaBtn = within(sortBar).getByTestId("sectors-page-sort-alpha");

    expect(returnBtn).toHaveTextContent("Return");
    expect(breadthBtn).toHaveTextContent("Breadth %");
    expect(alphaBtn).toHaveTextContent("A–Z");

    // Active Return pill styling
    expect(returnBtn).toHaveAttribute("aria-pressed", "true");
    expect(returnBtn).toHaveAttribute("data-active", "true");
    expect(returnBtn.className).toContain("border-[var(--al-gold)]");
    expect(returnBtn.className).toContain("bg-[#fef9eb]");
    expect(returnBtn.className).toContain("text-[#7c5a00]");
    expect(returnBtn.className).toContain("dark:bg-[#241d0c]");
    expect(returnBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive pill styling
    for (const inactiveBtn of [breadthBtn, alphaBtn]) {
      expect(inactiveBtn).toHaveAttribute("aria-pressed", "false");
      expect(inactiveBtn).toHaveAttribute("data-active", "false");
      expect(inactiveBtn.className).toContain("border-[var(--al-outline)]");
      expect(inactiveBtn.className).toContain("bg-[var(--al-surface-card)]");
      expect(inactiveBtn.className).toContain("text-[var(--al-on-surface-muted)]");
      expect(inactiveBtn.className).toContain("hover:border-[var(--al-gold)]/55");
      expect(inactiveBtn.className).toContain("hover:text-[var(--al-on-surface)]");
    }

    // Default 1W return descending order in both leaderboard and cards grid
    const expectedReturnOrder = [
      "us_technology",
      "us_financials",
      "us_utilities",
      "us_energy",
    ];
    expect(getLeaderboardOrder()).toEqual(expectedReturnOrder);
    expect(getCardGridOrder()).toEqual(expectedReturnOrder);
  });

  it("3. clicking Breadth % reorders both sector-leaderboard-row and sector-pulse-card by advancer breadth % and plays tick sound", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const breadthBtn = await screen.findByTestId("sectors-page-sort-breadth");
    const returnBtn = screen.getByTestId("sectors-page-sort-return");

    fireEvent.click(breadthBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(breadthBtn).toHaveAttribute("aria-pressed", "true");
    expect(breadthBtn.className).toContain("border-[var(--al-gold)]");
    expect(breadthBtn.className).toContain("bg-[#fef9eb]");
    expect(breadthBtn.className).toContain("text-[#7c5a00]");
    expect(breadthBtn.className).toContain("dark:bg-[#241d0c]");
    expect(breadthBtn.className).toContain("dark:text-[#f5d57a]");
    expect(returnBtn).toHaveAttribute("aria-pressed", "false");
    expect(returnBtn.className).toContain("border-[var(--al-outline)]");

    // Utilities 90% > Energy 80% > Technology 62.5% > Financials 25%
    const expectedBreadthOrder = [
      "us_utilities",
      "us_energy",
      "us_technology",
      "us_financials",
    ];
    expect(getLeaderboardOrder()).toEqual(expectedBreadthOrder);
    expect(getCardGridOrder()).toEqual(expectedBreadthOrder);
  });

  it("4. Breadth % places 0% advancing sectors ahead of 0-total / missing breadth sectors (strictly last)", async () => {
    const api = await import("@/lib/api");
    const sectorsWithMissingBreadth: SectorRead[] = [
      {
        ...US_SECTORS_RESPONSE.sectors[1],
        id: "sec_missing",
        name: "No Breadth Sector",
        instrument: {
          ...US_SECTORS_RESPONSE.sectors[1].instrument,
          change_1w_pct: 9.5,
        },
        breadth: { advancers: 0, decliners: 0, total: 0 },
      },
      {
        ...US_SECTORS_RESPONSE.sectors[0],
        id: "sec_zero_pct",
        name: "All Declining Sector",
        instrument: {
          ...US_SECTORS_RESPONSE.sectors[0].instrument,
          change_1w_pct: -4.2,
        },
        breadth: { advancers: 0, decliners: 5, total: 5 },
      },
      {
        ...US_SECTORS_RESPONSE.sectors[2],
        id: "sec_half",
        name: "Half Advancing Sector",
        instrument: {
          ...US_SECTORS_RESPONSE.sectors[2].instrument,
          change_1w_pct: 0.2,
        },
        breadth: { advancers: 3, decliners: 3, total: 6 },
      },
    ];
    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: sectorsWithMissingBreadth,
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    // Default Return sort puts highest return (+9.5%) first even with 0 breadth
    await screen.findByTestId("sectors-page-sort-bar");
    expect(getLeaderboardOrder()).toEqual([
      "sec_missing",
      "sec_half",
      "sec_zero_pct",
    ]);

    // Breadth % puts 50% > 0% (0/5) > missing (0/0 -> -1)
    fireEvent.click(screen.getByTestId("sectors-page-sort-breadth"));
    const expected = ["sec_half", "sec_zero_pct", "sec_missing"];
    expect(getLeaderboardOrder()).toEqual(expected);
    expect(getCardGridOrder()).toEqual(expected);
  });

  it("5. Breadth % breaks ties by active horizon return descending, then alphabetically A–Z", async () => {
    const api = await import("@/lib/api");
    const tiedBreadthSectors: SectorRead[] = [
      {
        ...US_SECTORS_RESPONSE.sectors[0],
        id: "sec_zebra",
        name: "Zebra Industrials",
        instrument: {
          ...US_SECTORS_RESPONSE.sectors[0].instrument,
          change_1w_pct: 1.5,
          change_1m_pct: 2.0,
        },
        breadth: { advancers: 3, decliners: 3, total: 6 }, // 50%
      },
      {
        ...US_SECTORS_RESPONSE.sectors[1],
        id: "sec_alpha",
        name: "Alpha Materials",
        instrument: {
          ...US_SECTORS_RESPONSE.sectors[1].instrument,
          change_1w_pct: 1.5,
          change_1m_pct: 2.0,
        },
        breadth: { advancers: 2, decliners: 2, total: 4 }, // 50%
      },
      {
        ...US_SECTORS_RESPONSE.sectors[2],
        id: "sec_omega",
        name: "Omega Healthcare",
        instrument: {
          ...US_SECTORS_RESPONSE.sectors[2].instrument,
          change_1w_pct: 3.8,
          change_1m_pct: -1.0,
        },
        breadth: { advancers: 4, decliners: 4, total: 8 }, // 50%
      },
    ];
    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: tiedBreadthSectors,
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    await screen.findByTestId("sectors-page-sort-bar");
    fireEvent.click(screen.getByTestId("sectors-page-sort-breadth"));

    // All three are 50% breadth -> Omega (+3.8%) beats tied +1.5% -> Alpha beats Zebra A–Z
    expect(getLeaderboardOrder()).toEqual([
      "sec_omega",
      "sec_alpha",
      "sec_zebra",
    ]);
    expect(getCardGridOrder()).toEqual(["sec_omega", "sec_alpha", "sec_zebra"]);
  });

  it("6. clicking A–Z reorders both leaderboard and cards case-insensitively alphabetically and plays tick sound", async () => {
    const api = await import("@/lib/api");
    const mixedCaseSectors: SectorRead[] = [
      {
        ...US_SECTORS_RESPONSE.sectors[1],
        id: "sec_tech",
        name: "Technology",
      },
      {
        ...US_SECTORS_RESPONSE.sectors[0],
        id: "sec_bio",
        name: "biotech & Pharma",
      },
      {
        ...US_SECTORS_RESPONSE.sectors[2],
        id: "sec_ai",
        name: "AI Infrastructure",
      },
      {
        ...US_SECTORS_RESPONSE.sectors[3],
        id: "sec_fin",
        name: "Financials",
      },
    ];
    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: mixedCaseSectors,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const alphaBtn = await screen.findByTestId("sectors-page-sort-alpha");
    fireEvent.click(alphaBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(alphaBtn.className).toContain("border-[var(--al-gold)]");
    expect(alphaBtn.className).toContain("bg-[#fef9eb]");

    const expectedAlphaOrder = ["sec_ai", "sec_bio", "sec_fin", "sec_tech"];
    expect(getLeaderboardOrder()).toEqual(expectedAlphaOrder);
    expect(getCardGridOrder()).toEqual(expectedAlphaOrder);
  });

  it("7. clicking Return restores momentum order after Breadth % and A–Z transitions and fires tick cue each time", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const returnBtn = await screen.findByTestId("sectors-page-sort-return");
    const breadthBtn = screen.getByTestId("sectors-page-sort-breadth");
    const alphaBtn = screen.getByTestId("sectors-page-sort-alpha");

    fireEvent.click(breadthBtn);
    expect(getLeaderboardOrder()).toEqual([
      "us_utilities",
      "us_energy",
      "us_technology",
      "us_financials",
    ]);

    fireEvent.click(alphaBtn);
    expect(getLeaderboardOrder()).toEqual([
      "us_energy",
      "us_financials",
      "us_technology",
      "us_utilities",
    ]);

    fireEvent.click(returnBtn);
    const momentumOrder = [
      "us_technology",
      "us_financials",
      "us_utilities",
      "us_energy",
    ];
    expect(returnBtn).toHaveAttribute("aria-pressed", "true");
    expect(getLeaderboardOrder()).toEqual(momentumOrder);
    expect(getCardGridOrder()).toEqual(momentumOrder);
    expect(soundSpy).toHaveBeenCalledTimes(3);
  });

  it("8. switching horizon (1W -> 1D -> 1M) updates order cleanly while Return sort is active", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    await screen.findByTestId("sectors-page-sort-bar");
    await waitFor(async () => {
      const api = await import("@/lib/api");
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    // 1W default
    expect(getLeaderboardOrder()).toEqual([
      "us_technology",
      "us_financials",
      "us_utilities",
      "us_energy",
    ]);

    // 1D: Energy (+2.90%) > Utilities (+0.80%) > Financials (-0.60%) > Technology (-1.80%)
    fireEvent.click(screen.getByTestId("sector-horizon-1d"));
    await waitFor(() => {
      expect(getLeaderboardOrder()).toEqual([
        "us_energy",
        "us_utilities",
        "us_financials",
        "us_technology",
      ]);
    });
    expect(getCardGridOrder()).toEqual([
      "us_energy",
      "us_utilities",
      "us_financials",
      "us_technology",
    ]);
    expect(screen.getByTestId("sectors-page-sort-return")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // 1M: Energy (+8.40%) > Technology (+4.10%) > Utilities (+1.90%) > Financials (-2.10%)
    fireEvent.click(screen.getByTestId("sector-horizon-1m"));
    expect(getLeaderboardOrder()).toEqual([
      "us_energy",
      "us_technology",
      "us_utilities",
      "us_financials",
    ]);
    expect(getCardGridOrder()).toEqual([
      "us_energy",
      "us_technology",
      "us_utilities",
      "us_financials",
    ]);
  });

  it("9. switching horizon preserves active Breadth % sort and re-evaluates breadth ties by active horizon return", async () => {
    const api = await import("@/lib/api");
    // Tech & Energy share identical 50% breadth; Utilities leads at 90%.
    // 1W: Tech (+3.4%) > Energy (-1.6%); 1M: Energy (+8.4%) > Tech (+4.1%).
    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        {
          ...US_SECTORS_RESPONSE.sectors[0], // Energy
          breadth: { advancers: 4, decliners: 4, total: 8 }, // 50%
        },
        {
          ...US_SECTORS_RESPONSE.sectors[1], // Technology
          breadth: { advancers: 4, decliners: 4, total: 8 }, // 50%
        },
        {
          ...US_SECTORS_RESPONSE.sectors[2], // Utilities
          breadth: { advancers: 9, decliners: 1, total: 10 }, // 90%
        },
      ],
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const breadthBtn = await screen.findByTestId("sectors-page-sort-breadth");
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    fireEvent.click(breadthBtn);
    expect(breadthBtn).toHaveAttribute("aria-pressed", "true");
    // On 1W: Utilities (90%) -> Tech (50%, +3.4%) -> Energy (50%, -1.6%)
    expect(getLeaderboardOrder()).toEqual([
      "us_utilities",
      "us_technology",
      "us_energy",
    ]);

    // Switch to 1D: Breadth % stays active; Energy (+2.90%) now beats Tech (-1.80%) on the 50% tie-break!
    fireEvent.click(screen.getByTestId("sector-horizon-1d"));
    expect(breadthBtn).toHaveAttribute("aria-pressed", "true");
    expect(getLeaderboardOrder()).toEqual([
      "us_utilities",
      "us_energy",
      "us_technology",
    ]);
    expect(getCardGridOrder()).toEqual([
      "us_utilities",
      "us_energy",
      "us_technology",
    ]);

    // Switch to 1M: Breadth % stays active; Energy (+8.4%) still beats Tech (+4.1%) on tie-break
    fireEvent.click(screen.getByTestId("sector-horizon-1m"));
    expect(breadthBtn).toHaveAttribute("aria-pressed", "true");
    expect(getLeaderboardOrder()).toEqual([
      "us_utilities",
      "us_energy",
      "us_technology",
    ]);
  });

  it("10. switching horizon (1W -> 1D -> 1M) preserves active A–Z alphabetical sort cleanly", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const alphaBtn = await screen.findByTestId("sectors-page-sort-alpha");
    await waitFor(async () => {
      const api = await import("@/lib/api");
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    fireEvent.click(alphaBtn);
    const alphaOrder = [
      "us_energy",
      "us_financials",
      "us_technology",
      "us_utilities",
    ];
    expect(getLeaderboardOrder()).toEqual(alphaOrder);

    fireEvent.click(screen.getByTestId("sector-horizon-1d"));
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(getLeaderboardOrder()).toEqual(alphaOrder);
    expect(getCardGridOrder()).toEqual(alphaOrder);

    fireEvent.click(screen.getByTestId("sector-horizon-1m"));
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(getLeaderboardOrder()).toEqual(alphaOrder);
    expect(getCardGridOrder()).toEqual(alphaOrder);
  });

  it("11. composes My Sectors filter with Breadth % sort seamlessly across leaderboard and cards", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130 });
    upsertPortfolioHolding({ ticker: "XOM", shares: 25, avgCost: 110 });
    upsertPortfolioHolding({ ticker: "JPM", shares: 15, avgCost: 200 });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const myBookBtn = await screen.findByTestId("sectors-my-book-filter-btn");
    expect(myBookBtn).toHaveTextContent("My Sectors (3)");

    // Filter to My Sectors first -> default Return order: Tech, Financials, Energy
    fireEvent.click(myBookBtn);
    expect(getLeaderboardOrder()).toEqual([
      "us_technology",
      "us_financials",
      "us_energy",
    ]);

    // Switch to Breadth % -> owned subset sorts Energy (80%) > Tech (62.5%) > Financials (25%)
    fireEvent.click(screen.getByTestId("sectors-page-sort-breadth"));
    const ownedBreadthOrder = ["us_energy", "us_technology", "us_financials"];
    expect(getLeaderboardOrder()).toEqual(ownedBreadthOrder);
    expect(getCardGridOrder()).toEqual(ownedBreadthOrder);

    // Turning My Sectors off restores Utilities at #1 (90%) while keeping Breadth % active
    fireEvent.click(myBookBtn);
    expect(screen.getByTestId("sectors-page-sort-breadth")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getLeaderboardOrder()).toEqual([
      "us_utilities",
      "us_energy",
      "us_technology",
      "us_financials",
    ]);
  });

  it("12. composes A–Z sort with My Sectors filter toggle seamlessly", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130 });
    upsertPortfolioHolding({ ticker: "XOM", shares: 25, avgCost: 110 });
    upsertPortfolioHolding({ ticker: "NEE", shares: 30, avgCost: 70 });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const alphaBtn = await screen.findByTestId("sectors-page-sort-alpha");
    const myBookBtn = screen.getByTestId("sectors-my-book-filter-btn");

    fireEvent.click(alphaBtn);
    expect(getLeaderboardOrder()).toEqual([
      "us_energy",
      "us_financials",
      "us_technology",
      "us_utilities",
    ]);

    fireEvent.click(myBookBtn);
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    const ownedAlphaOrder = ["us_energy", "us_technology", "us_utilities"];
    expect(getLeaderboardOrder()).toEqual(ownedAlphaOrder);
    expect(getCardGridOrder()).toEqual(ownedAlphaOrder);
  });

  it("13. syncs Copy Rotation Brief Markdown rows to Breadth % sort order while keeping return leader/laggard summary accurate", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const breadthBtn = await screen.findByTestId("sectors-page-sort-breadth");
    const copyBtn = screen.getByTestId("sectors-copy-brief-btn");

    fireEvent.click(breadthBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const md = writeText.mock.calls[0][0] as string;
    // Financial accuracy: Leader/Laggard headline still names highest/lowest return sector
    expect(md).toContain(
      "Leader: Technology (+3.40%) · Laggard: Energy (-1.60%) · Dispersion: 5.00 pp",
    );
    // Table rows strictly mirror active Breadth % order: Utilities, Energy, Technology, Financials
    expect(md).toContain("| 1 | Utilities (XLU) | +0.45% | NEE (BULLISH) |");
    expect(md).toContain("| 2 | Energy (XLE) | -1.60% | XOM (BULLISH) |");
    expect(md).toContain("| 3 | Technology (XLK) | +3.40% | NVDA (BULLISH) |");
    expect(md).toContain("| 4 | Financials (XLF) | +1.20% | JPM (NEUTRAL) |");
  });

  it("14. syncs Copy Rotation Brief Markdown rows to A–Z order and restores Return order on switch back", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const alphaBtn = await screen.findByTestId("sectors-page-sort-alpha");
    const returnBtn = screen.getByTestId("sectors-page-sort-return");
    const copyBtn = screen.getByTestId("sectors-copy-brief-btn");

    fireEvent.click(alphaBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const mdAlpha = writeText.mock.calls[0][0] as string;
    expect(mdAlpha).toContain("| 1 | Energy (XLE) | -1.60% | XOM (BULLISH) |");
    expect(mdAlpha).toContain("| 2 | Financials (XLF) | +1.20% | JPM (NEUTRAL) |");
    expect(mdAlpha).toContain("| 3 | Technology (XLK) | +3.40% | NVDA (BULLISH) |");
    expect(mdAlpha).toContain("| 4 | Utilities (XLU) | +0.45% | NEE (BULLISH) |");

    // Switch back to Return -> copied table restores momentum rank order
    fireEvent.click(returnBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(2);
    const mdReturn = writeText.mock.calls[1][0] as string;
    expect(mdReturn).toContain("| 1 | Technology (XLK) | +3.40% | NVDA (BULLISH) |");
    expect(mdReturn).toContain("| 2 | Financials (XLF) | +1.20% | JPM (NEUTRAL) |");
    expect(mdReturn).toContain("| 3 | Utilities (XLU) | +0.45% | NEE (BULLISH) |");
    expect(mdReturn).toContain("| 4 | Energy (XLE) | -1.60% | XOM (BULLISH) |");
  });

  it("15. immediately clears active Copied brief badge and pending timer when switching sort mode", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    const copyBtn = await screen.findByTestId("sectors-copy-brief-btn");
    const breadthBtn = screen.getByTestId("sectors-page-sort-breadth");
    const alphaBtn = screen.getByTestId("sectors-page-sort-alpha");

    await waitFor(async () => {
      const api = await import("@/lib/api");
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      // Switching sort mode immediately clears Copied feedback & cancels the 2000ms timer
      clearTimeoutSpy.mockClear();
      fireEvent.click(breadthBtn);
      expect(clearTimeoutSpy).toHaveBeenCalled();
      expect(copyBtn).toHaveTextContent("Copy Rotation Brief");
      expect(copyBtn.style.backgroundColor).toBe("");

      // Copy again on Breadth %, then switch to A–Z -> clears immediately again
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied brief");

      fireEvent.click(alphaBtn);
      expect(copyBtn).toHaveTextContent("Copy Rotation Brief");
      expect(copyBtn.style.backgroundColor).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("16. auto-resets sort mode back to Return when switching US <-> HKEX markets", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketSectors).mockImplementation(async (m) =>
      m === "hk" ? HK_SECTORS_RESPONSE : US_SECTORS_RESPONSE,
    );
    vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (m) =>
      m === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong", currency: "HKD" },
            sectors: [],
          }
        : US_CATALOG_RESPONSE,
    );
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (m) =>
      m === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong", currency: "HKD" },
            scanned_at: 1_750_000_000,
            count: 0,
            rows: [],
          }
        : US_QUOTES_RESPONSE,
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
            items: US_SIGNALS,
            total: US_SIGNALS.length,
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

    // Activate A–Z on US
    const usAlphaBtn = await screen.findByTestId("sectors-page-sort-alpha");
    fireEvent.click(usAlphaBtn);
    expect(usAlphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(getLeaderboardOrder()).toEqual([
      "us_energy",
      "us_financials",
      "us_technology",
      "us_utilities",
    ]);

    // Switch US -> HKEX: sort auto-resets to Return (Hang Seng TECH > HK Financials > China Telecom)
    fireEvent.click(screen.getByTestId("test-switch-market-btn"));
    await waitFor(() => {
      expect(getLeaderboardOrder()).toEqual([
        "hk_tech",
        "hk_financials",
        "hk_telecom",
      ]);
    });
    expect(screen.getByTestId("sectors-page-sort-return")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("sectors-page-sort-alpha")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Activate Breadth % on HKEX: China Telecom (83.3%) > HK Financials (66.7%) > Hang Seng TECH (37.5%)
    fireEvent.click(screen.getByTestId("sectors-page-sort-breadth"));
    expect(getLeaderboardOrder()).toEqual([
      "hk_telecom",
      "hk_financials",
      "hk_tech",
    ]);

    // Switch HKEX -> US: sort auto-resets back to Return
    fireEvent.click(screen.getByTestId("test-switch-market-btn"));
    await waitFor(() => {
      expect(getLeaderboardOrder()).toEqual([
        "us_technology",
        "us_financials",
        "us_utilities",
        "us_energy",
      ]);
    });
    expect(screen.getByTestId("sectors-page-sort-return")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("sectors-page-sort-breadth")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("17. hides sectors-page-sort-bar when <= 1 sector is displayed (single-sector API or single-sector My Sectors filter)", async () => {
    // 1) API returns only 1 sector -> sort bar completely hidden
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketSectors).mockResolvedValueOnce({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [US_SECTORS_RESPONSE.sectors[1]],
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderSectorsPage(<SectorsPage />);

    await screen.findByTestId("sector-cards-grid");
    expect(getLeaderboardOrder()).toEqual(["us_technology"]);
    expect(
      screen.queryByTestId("sectors-page-sort-bar"),
    ).not.toBeInTheDocument();

    // 2) Full 4 sectors + My Sectors (1) -> hides while narrowed to 1, reappears when cleared
    cleanup();
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130 });

    renderSectorsPage(<SectorsPage />);
    expect(await screen.findByTestId("sectors-page-sort-bar")).toBeInTheDocument();

    const myBookBtn = screen.getByTestId("sectors-my-book-filter-btn");
    expect(myBookBtn).toHaveTextContent("My Sectors (1)");

    fireEvent.click(myBookBtn);
    expect(getLeaderboardOrder()).toEqual(["us_technology"]);
    expect(
      screen.queryByTestId("sectors-page-sort-bar"),
    ).not.toBeInTheDocument();

    fireEvent.click(myBookBtn);
    expect(screen.getByTestId("sectors-page-sort-bar")).toBeInTheDocument();
  });

  it("18. static + DOM guard: zero .al-glass, zero backdrop-blur, zero useEffect sort setState, print:hidden, mobile-safe wrapping, and zero duplicate checkmarks", async () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/sectors/page.tsx"),
      "utf8",
    );
    const codeOnly = stripTsxComments(source);

    // Static guards on app/sectors/page.tsx
    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(
      /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i,
    );
    // Ensure sort state is never mutated inside any useEffect block
    const useEffectBlocks = codeOnly.match(/useEffect\([\s\S]*?\}\s*,/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toContain("setSortSelection");
      expect(block).not.toContain("setSortMode");
    }

    // DOM guards across all 3 active sort states
    const { default: SectorsPage } = await import("@/app/sectors/page");
    const { container } = renderSectorsPage(<SectorsPage />);

    const sortBar = await screen.findByTestId("sectors-page-sort-bar");
    expect(sortBar.className).toContain("al-print-hide");
    expect(sortBar.className).toContain("print:hidden");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).toContain("flex-wrap");

    const parentControls = sortBar.parentElement as HTMLElement;
    expect(parentControls).toBeTruthy();
    expect(parentControls.className).toContain("min-w-0");
    expect(parentControls.className).toContain("max-w-full");
    expect(parentControls.className).toContain("flex-wrap");

    const sortButtons = [
      screen.getByTestId("sectors-page-sort-return"),
      screen.getByTestId("sectors-page-sort-breadth"),
      screen.getByTestId("sectors-page-sort-alpha"),
    ];

    for (const btn of sortButtons) {
      fireEvent.click(btn);
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
      expect(btn.textContent ?? "").not.toContain("✓");
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(container.innerHTML).not.toMatch(/\bal-glass\b/);
      expect(container.innerHTML).not.toMatch(
        /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i,
      );
    }
  });
});
