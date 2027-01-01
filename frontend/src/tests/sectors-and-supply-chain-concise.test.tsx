/**
 * Cycle 200 — Track 200B (`237th` Vitest Suite):
 * `/sectors` Concise Copy Diet & Smart Top-4 Sector Card Disclosure +
 * `/supply-chain` Concise Copy Diet & High-Contrast Solid Brushed-Gold Craft.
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
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import type {
  MarketQuotesResponse,
  MarketSectorCatalogResponse,
  MarketSectorsResponse,
  SectorRead,
  SupplyChainData,
  SupplyChainSummary,
} from "@/lib/api";
import type { Signal, SignalCard } from "@/types/api";

let mockedPathname = "/sectors";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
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
  fetchSupplyChain: vi.fn(),
  fetchSupplyChainSectors: vi.fn(),
}));

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function wordCount(text: string | null | undefined): number {
  const cleaned = (text ?? "").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

function renderWithProviders(ui: React.ReactElement) {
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
        data-testid="test-market-toggle-btn"
        onClick={() => setMarket(market === "us" ? "hk" : "us")}
      >
        Switch market ({market})
      </button>
      {children}
    </>
  );
}

let nextCardId = 700;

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
    key_risk: `${ticker} valuation risk.`,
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

function makeSector(
  id: string,
  name: string,
  etf: string,
  ret1w: number,
  ret1m: number,
  advancers: number,
  total: number,
  topTicker: string,
  botTicker: string,
): SectorRead {
  return {
    id,
    name,
    instrument: {
      ticker: etf,
      name: `${name} Select ETF`,
      price: 100,
      change_1w_pct: ret1w,
      change_1m_pct: ret1m,
    },
    cap_weighted_change_1w_pct: ret1w,
    breadth: { advancers, decliners: Math.max(0, total - advancers), total },
    constituent_count: total,
    top_movers: [
      {
        ticker: topTicker,
        price: 150,
        change_1w_pct: ret1w + 1.2,
        market_cap: 500_000_000_000,
      },
    ],
    bottom_movers: [
      {
        ticker: botTicker,
        price: 45,
        change_1w_pct: ret1w - 2.4,
        market_cap: 80_000_000_000,
      },
    ],
  };
}

/**
 * 6 US sectors designed so 1W Return, Breadth %, and A–Z produce distinct top-4 sets:
 * - Return (1W): Technology (+4.2) > Semiconductors (+3.1) > Financials (+1.8) > Healthcare (+0.7) > Utilities (-0.5) > Energy (-2.1)
 * - Breadth %:   Utilities (9/10=90%) > Energy (8/10=80%) > Healthcare (7/10=70%) > Technology (6/10=60%) > Semiconductors (4/10=40%) > Financials (2/10=20%)
 * - A–Z:         Energy > Financials > Healthcare > Semiconductors > Technology > Utilities
 */
const SIX_US_SECTORS: MarketSectorsResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    makeSector("us_technology", "Technology", "XLK", 4.2, 6.0, 6, 10, "NVDA", "INTC"),
    makeSector("us_semis", "Semiconductors", "SOXX", 3.1, 4.5, 4, 10, "AVGO", "MU"),
    makeSector("us_financials", "Financials", "XLF", 1.8, -1.5, 2, 10, "JPM", "BAC"),
    makeSector("us_healthcare", "Healthcare", "XLV", 0.7, 2.2, 7, 10, "LLY", "PFE"),
    makeSector("us_utilities", "Utilities", "XLU", -0.5, 3.0, 9, 10, "NEE", "DUK"),
    makeSector("us_energy", "Energy", "XLE", -2.1, 8.8, 8, 10, "XOM", "SLB"),
  ],
};

const SIX_US_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    { id: "us_technology", name: "Technology", instrument: "XLK", instrument_name: "XLK", constituents: ["NVDA", "INTC"] },
    { id: "us_semis", name: "Semiconductors", instrument: "SOXX", instrument_name: "SOXX", constituents: ["AVGO", "MU"] },
    { id: "us_financials", name: "Financials", instrument: "XLF", instrument_name: "XLF", constituents: ["JPM", "BAC"] },
    { id: "us_healthcare", name: "Healthcare", instrument: "XLV", instrument_name: "XLV", constituents: ["LLY", "PFE"] },
    { id: "us_utilities", name: "Utilities", instrument: "XLU", instrument_name: "XLU", constituents: ["NEE", "DUK"] },
    { id: "us_energy", name: "Energy", instrument: "XLE", instrument_name: "XLE", constituents: ["XOM", "SLB"] },
  ],
};

const SIX_US_QUOTES: MarketQuotesResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  scanned_at: 1_750_000_000,
  count: 6,
  rows: [
    { ticker: "XOM", sectors: ["Energy"], price: 120, change_1d_pct: 3.5, change_1w_pct: -2.1, volume: 10_000_000, error: null },
    { ticker: "NEE", sectors: ["Utilities"], price: 78, change_1d_pct: 2.0, change_1w_pct: -0.5, volume: 8_000_000, error: null },
    { ticker: "LLY", sectors: ["Healthcare"], price: 850, change_1d_pct: 1.1, change_1w_pct: 0.7, volume: 5_000_000, error: null },
    { ticker: "JPM", sectors: ["Financials"], price: 215, change_1d_pct: 0.4, change_1w_pct: 1.8, volume: 9_000_000, error: null },
    { ticker: "AVGO", sectors: ["Semiconductors"], price: 190, change_1d_pct: -0.8, change_1w_pct: 3.1, volume: 11_000_000, error: null },
    { ticker: "NVDA", sectors: ["Technology"], price: 145, change_1d_pct: -1.9, change_1w_pct: 4.2, volume: 45_000_000, error: null },
  ],
};

const FIVE_HK_SECTORS: MarketSectorsResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    makeSector("hk_tech", "Hang Seng TECH", "3033.HK", 3.8, 5.1, 7, 10, "0700.HK", "9988.HK"),
    makeSector("hk_fin", "HK Financials", "^HSCE", 1.9, 2.4, 6, 10, "0388.HK", "2318.HK"),
    makeSector("hk_tel", "China Telecom", "0941.HK", 1.1, 3.3, 8, 10, "0941.HK", "0728.HK"),
    makeSector("hk_ev", "HK Auto & EV", "1211.HK", -0.4, 1.2, 4, 10, "1211.HK", "9868.HK"),
    makeSector("hk_prop", "HK Property", "0016.HK", -1.7, -2.5, 2, 10, "0016.HK", "1113.HK"),
  ],
};

const US_SIGNALS: SignalCard[] = [
  makeSignalCard("NVDA", 1, "BULLISH"),
  makeSignalCard("AVGO", 1, "BULLISH"),
  makeSignalCard("JPM", 1, "NEUTRAL"),
  makeSignalCard("LLY", 1, "BULLISH"),
  makeSignalCard("NEE", 1, "BULLISH"),
  makeSignalCard("XOM", 1, "BEARISH"),
];

const SUPPLY_SECTORS: SupplyChainSummary[] = [
  {
    id: "ai_semiconductors",
    name: "AI & Semiconductors",
    description: "Chips -> servers -> cloud -> power",
    market: "us",
  },
  {
    id: "optical_communications",
    name: "Optical & Light Communication",
    description: "Test -> optical -> DC networking",
    market: "us",
  },
];

const AI_CHAIN: SupplyChainData = {
  id: "ai_semiconductors",
  name: "AI & Semiconductors",
  description: "Chips -> servers -> cloud -> power",
  chain_layers: [
    { name: "Fabrication", color: "#90CAF9" },
    { name: "Chip Design", color: "#81C784" },
    { name: "Cloud & AI Platforms", color: "#CE93D8" },
  ],
  companies: [
    {
      ticker: "TSM",
      name: "Taiwan Semiconductor (TSMC)",
      layer: "Fabrication",
      products: ["N3E chips", "CoWoS packaging"],
      supplies_to: ["NVDA"],
      receives_from: ["ASML"],
      revenue_segments: {
        "Advanced Process": { pct: 67, description: "AI/HPC nodes" },
      },
      cost_inputs: {
        Lithography: { pct: 22, source: "ASML (Netherlands)" },
      },
    },
    {
      ticker: "NVDA",
      name: "NVIDIA",
      layer: "Chip Design",
      products: ["B200 GPU", "GB200 NVL72"],
      supplies_to: ["MSFT"],
      receives_from: ["TSM"],
      revenue_segments: {
        "Data Center": { pct: 88, description: "AI GPUs" },
      },
      cost_inputs: {
        Foundry: { pct: 35, source: "TSMC in Taiwan" },
      },
    },
    {
      ticker: "MSFT",
      name: "Microsoft",
      layer: "Cloud & AI Platforms",
      products: ["Azure AI", "Copilot"],
      supplies_to: ["end_users"],
      receives_from: ["NVDA"],
      revenue_segments: {
        "Intelligent Cloud": { pct: 44, description: "Azure AI" },
      },
      cost_inputs: {
        "Data Center Capex": { pct: 30, source: "Servers & GPUs" },
      },
    },
  ],
  key_flows: [
    { from: "TSM", to: "NVDA", label: "Chip fabrication", value: 35 },
    { from: "NVDA", to: "MSFT", label: "GPU clusters", value: 45 },
  ],
};

function getLeaderboardIds(): string[] {
  return screen
    .getAllByTestId("sector-leaderboard-row")
    .map((row) => row.getAttribute("data-sector-id") ?? "");
}

function getCardGridIds(): string[] {
  return within(screen.getByTestId("sector-cards-grid"))
    .getAllByTestId("sector-pulse-card")
    .map((card) => card.getAttribute("data-sector-id") ?? "");
}

beforeEach(async () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearTickerNotes();
  clearPinnedTickers();
  mockedPathname = "/sectors";
  nextCardId = 700;

  const api = await import("@/lib/api");
  vi.mocked(api.fetchMarketSectors).mockImplementation(async (market) =>
    market === "hk" ? FIVE_HK_SECTORS : SIX_US_SECTORS,
  );
  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (market) =>
    market === "hk"
      ? { market: { id: "hk", name: "Hong Kong", currency: "HKD" }, sectors: [] }
      : SIX_US_CATALOG,
  );
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
    market === "hk"
      ? {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1_750_000_000,
          count: 0,
          rows: [],
        }
      : SIX_US_QUOTES,
  );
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
  vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SUPPLY_SECTORS);
  vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearTickerNotes();
  clearPinnedTickers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("Cycle 200B: /sectors Concise Copy Diet & Smart Top-4 Card Disclosure", () => {
  it("1. renders concise copy on /sectors header, 1W/1D/1M leaderboard subtitles (<= 8 words), and Archive tab intro & EmptyState", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    const headerSub = await screen.findByTestId("sectors-header-subtitle");
    expect(headerSub).toHaveTextContent(
      "Sector ETF momentum, breadth, and desk coverage.",
    );
    expect(wordCount(headerSub.textContent)).toBeLessThanOrEqual(8);

    const rotSub = await screen.findByTestId("sector-rotation-subtitle");
    expect(rotSub).toHaveTextContent("Ranked by 1-week ETF or basket move.");
    expect(wordCount(rotSub.textContent)).toBeLessThanOrEqual(8);

    fireEvent.click(screen.getByTestId("sector-horizon-1d"));
    expect(rotSub).toHaveTextContent("Ranked by 1-day ETF or basket move.");
    expect(wordCount(rotSub.textContent)).toBeLessThanOrEqual(8);

    fireEvent.click(screen.getByTestId("sector-horizon-1m"));
    expect(rotSub).toHaveTextContent("Ranked by 1-month sector ETF move.");
    expect(wordCount(rotSub.textContent)).toBeLessThanOrEqual(8);

    fireEvent.click(screen.getByRole("tab", { name: "Archive" }));
    const archiveIntro = await screen.findByTestId("sectors-archive-intro");
    expect(archiveIntro).toHaveTextContent(
      "Legacy sector reports kept for audit.",
    );
    expect(wordCount(archiveIntro.textContent)).toBeLessThanOrEqual(8);

    const emptyStatus = await screen.findByRole("status");
    expect(emptyStatus).toHaveTextContent(
      "Current runs produce per-stock signal cards.",
    );
  });

  it("2. keeps all 6 sectors visible in SectorRotationLeaderboard while slicing sector-cards-grid to top 4 by default", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    const bar = await screen.findByTestId("sectors-cards-pagination-bar");
    expect(getLeaderboardIds()).toEqual([
      "us_technology",
      "us_semis",
      "us_financials",
      "us_healthcare",
      "us_utilities",
      "us_energy",
    ]);
    expect(getCardGridIds()).toEqual([
      "us_technology",
      "us_semis",
      "us_financials",
      "us_healthcare",
    ]);

    expect(bar).toHaveTextContent("Showing 4 of 6 sectors");
    const toggleBtn = within(bar).getByTestId("sectors-toggle-all-cards");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show all 6");
  });

  it("3. omits sectors-cards-pagination-bar cleanly when displayed sectors <= 4", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketSectors).mockResolvedValueOnce({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: SIX_US_SECTORS.sectors.slice(0, 4),
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    await screen.findByTestId("sector-cards-grid");
    expect(getLeaderboardIds()).toHaveLength(4);
    expect(getCardGridIds()).toHaveLength(4);
    expect(
      screen.queryByTestId("sectors-cards-pagination-bar"),
    ).not.toBeInTheDocument();

    cleanup();
    vi.mocked(api.fetchMarketSectors).mockResolvedValueOnce({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: SIX_US_SECTORS.sectors.slice(0, 2),
    });
    renderWithProviders(<SectorsPage />);
    await screen.findByTestId("sector-cards-grid");
    expect(getCardGridIds()).toHaveLength(2);
    expect(
      screen.queryByTestId("sectors-cards-pagination-bar"),
    ).not.toBeInTheDocument();
  });

  it("4. expands sector-cards-grid to all 6 via sectors-toggle-all-cards, sets aria-expanded='true', rotates chevron, and plays tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    const toggleBtn = await screen.findByTestId("sectors-toggle-all-cards");
    const chevron = toggleBtn.querySelector("svg");
    expect(chevron).not.toBeNull();
    expect(chevron?.getAttribute("class") ?? "").not.toContain("rotate-180");

    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(toggleBtn).toHaveTextContent("Show top 4");
    expect(chevron?.getAttribute("class") ?? "").toContain("rotate-180");
    expect(screen.getByTestId("sectors-cards-pagination-bar")).toHaveTextContent(
      "Showing 6 of 6 sectors",
    );
    expect(getCardGridIds()).toEqual([
      "us_technology",
      "us_semis",
      "us_financials",
      "us_healthcare",
      "us_utilities",
      "us_energy",
    ]);
  });

  it("5. collapses sector-cards-grid back to top 4 on second click of sectors-toggle-all-cards and fires tick again", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    const toggleBtn = await screen.findByTestId("sectors-toggle-all-cards");
    fireEvent.click(toggleBtn);
    expect(getCardGridIds()).toHaveLength(6);

    soundSpy.mockClear();
    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show all 6");
    expect(toggleBtn.querySelector("svg")?.getAttribute("class") ?? "").not.toContain(
      "rotate-180",
    );
    expect(screen.getByTestId("sectors-cards-pagination-bar")).toHaveTextContent(
      "Showing 4 of 6 sectors",
    );
    expect(getCardGridIds()).toHaveLength(4);
  });

  it("6. automatically resets expanded cards back to top 4 when switching horizon (1W -> 1D -> 1M)", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    const toggleBtn = await screen.findByTestId("sectors-toggle-all-cards");
    await waitFor(async () => {
      const api = await import("@/lib/api");
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    fireEvent.click(toggleBtn);
    expect(getCardGridIds()).toHaveLength(6);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");

    // Switch to 1D -> resets automatically to top 4 in 1D rank order
    fireEvent.click(screen.getByTestId("sector-horizon-1d"));
    expect(screen.getByTestId("sectors-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(getCardGridIds()).toEqual([
      "us_energy",
      "us_utilities",
      "us_healthcare",
      "us_financials",
    ]);

    // Expand on 1D then switch to 1M -> resets back to top 4 again
    fireEvent.click(screen.getByTestId("sectors-toggle-all-cards"));
    expect(getCardGridIds()).toHaveLength(6);

    fireEvent.click(screen.getByTestId("sector-horizon-1m"));
    expect(screen.getByTestId("sectors-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(getCardGridIds()).toHaveLength(4);
  });

  it("7. automatically resets expanded cards back to top 4 on sort change and slices newly ordered top 4", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    fireEvent.click(await screen.findByTestId("sectors-toggle-all-cards"));
    expect(getCardGridIds()).toHaveLength(6);

    // Switch to Breadth % -> resets to top 4 highest-breadth sectors
    fireEvent.click(screen.getByTestId("sectors-page-sort-breadth"));
    expect(screen.getByTestId("sectors-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(getCardGridIds()).toEqual([
      "us_utilities",
      "us_energy",
      "us_healthcare",
      "us_technology",
    ]);

    // Expand then switch to A–Z -> resets to alphabetical top 4
    fireEvent.click(screen.getByTestId("sectors-toggle-all-cards"));
    expect(getCardGridIds()).toHaveLength(6);

    fireEvent.click(screen.getByTestId("sectors-page-sort-alpha"));
    expect(screen.getByTestId("sectors-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(getCardGridIds()).toEqual([
      "us_energy",
      "us_financials",
      "us_healthcare",
      "us_semis",
    ]);
  });

  it("8. automatically resets expansion when toggling My Sectors filter and hides pagination bar when owned subset <= 4", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130 });
    upsertPortfolioHolding({ ticker: "XOM", shares: 20, avgCost: 110 });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    fireEvent.click(await screen.findByTestId("sectors-toggle-all-cards"));
    expect(getCardGridIds()).toHaveLength(6);

    // Activate My Sectors (NVDA matches Technology + Semiconductors, XOM matches Energy -> 3 owned sectors <= 4)
    const myBookBtn = screen.getByTestId("sectors-my-book-filter-btn");
    fireEvent.click(myBookBtn);
    expect(getCardGridIds()).toEqual([
      "us_technology",
      "us_semis",
      "us_energy",
    ]);
    expect(
      screen.queryByTestId("sectors-cards-pagination-bar"),
    ).not.toBeInTheDocument();

    // Toggling My Sectors back off restores all 6 sectors collapsed cleanly to top 4
    fireEvent.click(myBookBtn);
    expect(getLeaderboardIds()).toHaveLength(6);
    expect(getCardGridIds()).toHaveLength(4);
    expect(screen.getByTestId("sectors-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // With 5 owned sectors (> 4), activating My Sectors shows collapsed top 4 of 5
    act(() => {
      upsertPortfolioHolding({ ticker: "JPM", shares: 5, avgCost: 200 });
      upsertPortfolioHolding({ ticker: "LLY", shares: 3, avgCost: 800 });
    });
    fireEvent.click(screen.getByTestId("sectors-my-book-filter-btn"));
    expect(getLeaderboardIds()).toHaveLength(5);
    expect(getCardGridIds()).toHaveLength(4);
    expect(screen.getByTestId("sectors-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByTestId("sectors-cards-pagination-bar")).toHaveTextContent(
      "Showing 4 of 5 sectors",
    );
  });

  it("9. automatically resets expanded cards back to top 4 when switching markets (US <-> HKEX)", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(
      <MarketSwitchHarness>
        <SectorsPage />
      </MarketSwitchHarness>,
    );

    fireEvent.click(await screen.findByTestId("sectors-toggle-all-cards"));
    expect(getCardGridIds()).toHaveLength(6);

    // Switch US -> HKEX (5 HK sectors) -> resets to top 4 HK sectors
    fireEvent.click(screen.getByTestId("test-market-toggle-btn"));
    await waitFor(() => {
      expect(getLeaderboardIds()).toEqual([
        "hk_tech",
        "hk_fin",
        "hk_tel",
        "hk_ev",
        "hk_prop",
      ]);
    });
    expect(getCardGridIds()).toEqual(["hk_tech", "hk_fin", "hk_tel", "hk_ev"]);
    expect(screen.getByTestId("sectors-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByTestId("sectors-cards-pagination-bar")).toHaveTextContent(
      "Showing 4 of 5 sectors",
    );
  });

  it("10. clicking leaderboard row #5 (#sector-us_utilities) while collapsed auto-expands sector-cards-grid so the target card mounts and scrolls", async () => {
    const scrollIntoViewMock = vi.fn();
    const pendingFrames: FrameRequestCallback[] = [];
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        pendingFrames.push(cb);
        return pendingFrames.length;
      });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    await screen.findByTestId("sectors-cards-pagination-bar");
    expect(document.getElementById("sector-us_utilities")).toBeNull();

    // Patch scrollIntoView on Element prototype for jsdom
    const origScroll = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;
    try {
      const row5Anchor = document.querySelector(
        'a[href="#sector-us_utilities"]',
      ) as HTMLAnchorElement;
      expect(row5Anchor).toBeTruthy();

      fireEvent.click(row5Anchor);

      expect(getCardGridIds()).toHaveLength(6);
      const mountedCard = document.getElementById("sector-us_utilities");
      expect(mountedCard).not.toBeNull();
      expect(screen.getByTestId("sectors-toggle-all-cards")).toHaveAttribute(
        "aria-expanded",
        "true",
      );

      // Flush next animation frame after React commits the expanded card
      act(() => {
        for (const cb of pendingFrames.splice(0)) {
          cb(16);
        }
      });
      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
    } finally {
      HTMLElement.prototype.scrollIntoView = origScroll;
      rafSpy.mockRestore();
    }
  });

  it("11. clicking a leaderboard row inside top 4 (#2) while collapsed keeps sector-cards-grid collapsed at top 4", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    await screen.findByTestId("sectors-cards-pagination-bar");
    const row2Anchor = document.querySelector(
      'a[href="#sector-us_semis"]',
    ) as HTMLAnchorElement;
    expect(row2Anchor).toBeTruthy();

    fireEvent.click(row2Anchor);

    expect(getCardGridIds()).toHaveLength(4);
    expect(screen.getByTestId("sectors-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("12. Copy Rotation Brief and Print header cover ALL 6 displayedSectors even when sector-cards-grid is collapsed to top 4", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    await screen.findByTestId("sectors-cards-pagination-bar");
    expect(getCardGridIds()).toHaveLength(4);

    // Print header reports #1 Technology and #6 Energy (not #4 Healthcare!)
    const printHeader = screen.getByTestId("sectors-print-header");
    expect(printHeader).toHaveTextContent("Technology (+4.20%)");
    expect(printHeader).toHaveTextContent("Energy (-2.10%)");
    expect(printHeader).toHaveTextContent("6.30 pp");

    await act(async () => {
      fireEvent.click(screen.getByTestId("sectors-copy-brief-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const md = writeText.mock.calls[0][0] as string;
    expect(md).toContain(
      "Leader: Technology (+4.20%) · Laggard: Energy (-2.10%) · Dispersion: 6.30 pp",
    );
    expect(md).toContain("| 5 | Utilities (XLU) | -0.50% | NEE (BULLISH) |");
    expect(md).toContain("| 6 | Energy (XLE) | -2.10% | XOM (BEARISH) |");
  });

  it("13. enforces solid opaque pagination bar, brushed-gold active pill classes, print:hidden, mobile wrap, and zero nested interactive controls", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    const bar = await screen.findByTestId("sectors-cards-pagination-bar");
    expect(bar.className).toContain("al-print-hide");
    expect(bar.className).toContain("print:hidden");
    expect(bar.className).toContain("bg-white");
    expect(bar.className).toContain("dark:bg-[#161e2e]");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("flex-wrap");

    const toggleBtn = within(bar).getByTestId("sectors-toggle-all-cards");
    expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("bg-[#fef9eb]");
    expect(toggleBtn.className).toContain("text-[#7c5a00]");
    expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
    expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");
    expect(toggleBtn.className).toContain("tabular-nums");
    expect(toggleBtn.closest("a")).toBeNull();
    expect(toggleBtn.querySelector("a, button")).toBeNull();
  });

  it("14. renders /sectors tablist with solid high-contrast brushed-gold active pill styling and mobile-safe wrapping", async () => {
    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    const tablist = await screen.findByRole("tablist", { name: "Sector views" });
    expect(tablist.className).toContain("min-w-0");
    expect(tablist.className).toContain("max-w-full");
    expect(tablist.className).toContain("flex-wrap");

    const pulseTab = within(tablist).getByRole("tab", { name: "Sector pulse" });
    const archiveTab = within(tablist).getByRole("tab", { name: "Archive" });

    expect(pulseTab).toHaveAttribute("aria-selected", "true");
    expect(pulseTab.className).toContain("border-[var(--al-gold)]");
    expect(pulseTab.className).toContain("bg-[#fef9eb]");
    expect(pulseTab.className).toContain("text-[#7c5a00]");
    expect(pulseTab.className).toContain("dark:bg-[#241d0c]");
    expect(pulseTab.className).toContain("dark:text-[#f5d57a]");
    expect(archiveTab).toHaveAttribute("aria-selected", "false");

    fireEvent.click(archiveTab);
    expect(archiveTab).toHaveAttribute("aria-selected", "true");
    expect(archiveTab.className).toContain("bg-[#fef9eb]");
    expect(pulseTab).toHaveAttribute("aria-selected", "false");
  });
});

describe("Cycle 200B: /supply-chain Concise Copy Diet & Interactive Integrity", () => {
  it("15. renders concise copy across /supply-chain header, section subtitles, Research use note, and HKEX empty state", async () => {
    mockedPathname = "/supply-chain";
    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const headerSub = await screen.findByTestId("supply-chain-header-subtitle");
    expect(headerSub).toHaveTextContent(
      "Value-chain flows, suppliers, and shock impacts.",
    );
    expect(wordCount(headerSub.textContent)).toBeLessThanOrEqual(8);

    const researchCopy = await screen.findByTestId(
      "supply-chain-research-use-copy",
    );
    expect(researchCopy).toHaveTextContent(
      "Check headlines against suppliers, customers, and costs.",
    );
    expect(wordCount(researchCopy.textContent)).toBeLessThanOrEqual(8);

    expect(screen.getByText("Chain layers & company cards")).toBeInTheDocument();
    expect(screen.getByText("Revenue mix by segment")).toBeInTheDocument();
    expect(screen.getByText("Primary cost & supply inputs")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Disclosure-backed topology; confirm catalysts with signal cards.",
      ),
    ).toBeInTheDocument();

    // Verify concise empty-state detail in HKEX mode when no chains exist
    cleanup();
    window.localStorage.setItem("marketpulse-market", "hk");
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue([]);
    renderWithProviders(<SupplyChainPage />);
    const emptyStatus = await screen.findByRole("status");
    expect(emptyStatus).toHaveTextContent(
      "Switch to US for curated supply-chain maps.",
    );
  });

  it("16. styles shock scenario selector pills with solid brushed-gold active contrast and crisp scenario hints (<= 8 words)", async () => {
    mockedPathname = "/supply-chain";
    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const simulator = await screen.findByRole("region", {
      name: /supply chain shock simulator/i,
    });
    const baselineBtn = within(simulator).getByRole("button", {
      name: /^baseline$/i,
    });
    const bottleneckBtn = within(simulator).getByRole("button", {
      name: /upstream bottleneck/i,
    });
    const capexBtn = within(simulator).getByRole("button", {
      name: /capex surge \(\+15%\)/i,
    });
    const tariffBtn = within(simulator).getByRole("button", {
      name: /export \/ tariff shock/i,
    });

    expect(baselineBtn).toHaveAttribute("aria-pressed", "true");
    expect(baselineBtn.className).toContain("border-[var(--al-gold)]");
    expect(baselineBtn.className).toContain("bg-[#fef9eb]");
    expect(baselineBtn.className).toContain("text-[#7c5a00]");
    expect(baselineBtn.className).toContain("dark:bg-[#241d0c]");
    expect(baselineBtn.className).toContain("dark:text-[#f5d57a]");
    expect(baselineBtn.className).not.toContain("al-chip-btn");

    fireEvent.click(bottleneckBtn);
    expect(bottleneckBtn).toHaveAttribute("aria-pressed", "true");
    expect(bottleneckBtn.className).toContain("bg-[#fef9eb]");
    expect(
      within(simulator).getByText(
        "Upstream tightness lifts suppliers, squeezes downstream.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("ripple-readout-banner")).toBeInTheDocument();

    fireEvent.click(capexBtn);
    expect(
      within(simulator).getByText(
        "Higher capex drives upstream and volume tailwinds.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(tariffBtn);
    expect(
      within(simulator).getByText(
        "Tariffs pressure cross-border nodes; watch domestic substitutes.",
      ),
    ).toBeInTheDocument();
  });

  it("17. preserves all interactive /supply-chain workflows (search, layer pills, My Book, Copy Shock Table, Print / PDF, graph)", async () => {
    mockedPathname = "/supply-chain";
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130 });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const search = await screen.findByTestId("supply-chain-directory-search");
    fireEvent.change(search, { target: { value: "TSM" } });
    expect(screen.getAllByTestId("supply-chain-company-card")).toHaveLength(1);
    fireEvent.click(screen.getByTestId("supply-chain-directory-search-clear"));
    expect(screen.getAllByTestId("supply-chain-company-card")).toHaveLength(3);

    fireEvent.click(screen.getByTestId("supply-chain-my-book-filter-btn"));
    expect(screen.getAllByTestId("supply-chain-company-card")).toHaveLength(1);
    fireEvent.click(screen.getByTestId("supply-chain-my-book-filter-btn"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("supply-chain-copy-shock-btn"));
    });
    expect(writeText).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("supply-chain-print-btn"));
    expect(printSpy).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("supply-chain-graph-hud")).toBeInTheDocument();
  });
});

describe("Cycle 200B: Strict Next.js 16 Exports, Zero useEffect setState & Craft Guards", () => {
  it("18. enforces strictly default-only Next.js 16 route exports on BOTH sectors/page.tsx and supply-chain/page.tsx", async () => {
    const [sectorsMod, supplyMod] = await Promise.all([
      import("@/app/sectors/page"),
      import("@/app/supply-chain/page"),
    ]);
    expect(Object.keys(sectorsMod)).toEqual(["default"]);
    expect(typeof sectorsMod.default).toBe("function");
    expect(Object.keys(supplyMod)).toEqual(["default"]);
    expect(typeof supplyMod.default).toBe("function");

    for (const [relPath, expectedLine] of [
      ["../app/sectors/page.tsx", "export default function SectorsPage() {"],
      [
        "../app/supply-chain/page.tsx",
        "export default function SupplyChainPage() {",
      ],
    ] as const) {
      const source = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      const codeOnly = stripTsxComments(source);
      const exportLines = codeOnly
        .split(/\r?\n/)
        .filter((line) => /^\s*export\b/.test(line));
      expect(exportLines).toEqual([expectedLine]);
    }
  });

  it("19. enforces zero React setState inside useEffect for card disclosure/filters across BOTH route pages", () => {
    const sectorsSource = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../app/sectors/page.tsx"),
        "utf8",
      ),
    );
    const supplySource = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../app/supply-chain/page.tsx"),
        "utf8",
      ),
    );

    const sectorsEffects =
      sectorsSource.match(/useEffect\([\s\S]*?\}\s*,/g) ?? [];
    for (const block of sectorsEffects) {
      expect(block).not.toContain("setExpandedSectorCardsForFilter");
      expect(block).not.toContain("setSortSelection");
      expect(block).not.toContain("setMySectorsOnlyMarket");
      expect(block).not.toContain("setHorizon");
    }

    const supplyEffects =
      supplySource.match(/useEffect\([\s\S]*?\}\s*,/g) ?? [];
    for (const block of supplyEffects) {
      expect(block).not.toContain("setDirectorySearchState");
      expect(block).not.toContain("setDirectoryLayerState");
      expect(block).not.toContain("setMyBookFilterScope");
      expect(block).not.toContain("setShockScenario");
    }
  });

  it("20. enforces zero forbidden glass/blur tokens, zero duplicate checkmarks, and 390x844 mobile-safe wrap classes in source and rendered DOM", async () => {
    for (const relPath of [
      "../app/sectors/page.tsx",
      "../app/supply-chain/page.tsx",
    ] as const) {
      const source = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(source).not.toContain(FORBIDDEN_GLASS_TOKEN);
      expect(source).not.toContain(FORBIDDEN_BLUR_TOKEN);
    }

    const { default: SectorsPage } = await import("@/app/sectors/page");
    const sectorsView = renderWithProviders(<SectorsPage />);
    const paginationBar = await screen.findByTestId(
      "sectors-cards-pagination-bar",
    );
    expect(sectorsView.container.innerHTML).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(sectorsView.container.innerHTML).not.toContain(FORBIDDEN_BLUR_TOKEN);
    expect(sectorsView.container.textContent ?? "").not.toContain("✓✓");
    expect(paginationBar.className).toContain("min-w-0");
    expect(paginationBar.className).toContain("max-w-full");
    expect(paginationBar.className).toContain("flex-wrap");
    sectorsView.unmount();

    mockedPathname = "/supply-chain";
    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    const supplyView = renderWithProviders(<SupplyChainPage />);
    await screen.findByTestId("supply-chain-header-subtitle");
    expect(supplyView.container.innerHTML).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(supplyView.container.innerHTML).not.toContain(FORBIDDEN_BLUR_TOKEN);
    expect(supplyView.container.textContent ?? "").not.toContain("✓✓");
    supplyView.unmount();
  });
});
