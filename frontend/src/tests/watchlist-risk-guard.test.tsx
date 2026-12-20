/**
 * Unit & integration tests for Track 16C:
 * - WatchlistRiskGuard: concentration detection (>= 45% in one sector with >= 3 names),
 *   balanced spread across sectors, one-sided bullish crowding (>= 75% with >= 3 covered),
 *   avg evidence backing readout, clickable sector chips, supply-chain & top-bull-vs-hedge links,
 *   and graceful null render when < 2 rows.
 * - FloatingEvidenceChat: mobile 390x844 compact circular FAB footprint & accessibility.
 */

import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import {
  WatchlistRiskGuard,
  type WatchlistRiskRow,
} from "@/components/WatchlistRiskGuard";
import { FloatingEvidenceChat } from "@/components/FloatingEvidenceChat";
import { ListBoard } from "@/components/ListBoard";
import type { MarketQuotesResponse, PerformanceReport } from "@/lib/api";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
}));

vi.mock("@/lib/api", () => ({
  addToWatchlist: vi.fn(),
  askSignalEvidence: vi.fn(),
  cancelBatch: vi.fn(),
  createBatch: vi.fn(),
  fetchAgents: vi.fn().mockResolvedValue([]),
  fetchBatch: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchRun: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 12 }),
  fetchWatchlist: vi.fn().mockResolvedValue([]),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
  previewBatch: vi.fn(),
  removeFromWatchlist: vi.fn(),
  retryBatch: vi.fn(),
  triggerBoardRun: vi.fn(),
}));

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/list");
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("WatchlistRiskGuard", () => {
  it("returns null gracefully when fewer than 2 rows are supplied", () => {
    const { container: emptyContainer } = render(<WatchlistRiskGuard rows={[]} />);
    expect(emptyContainer.firstChild).toBeNull();

    const singleRow: WatchlistRiskRow[] = [
      {
        ticker: "NVDA",
        sector: "AI & Semiconductors",
        signal: "BULLISH",
        evidencePct: 86,
      },
    ];
    const { container: singleContainer } = render(
      <WatchlistRiskGuard rows={singleRow} />,
    );
    expect(singleContainer.firstChild).toBeNull();
  });

  it("triggers the Concentrated amber pill and correlation notice when top sector >= 45% (>= 3 stocks)", () => {
    const concentratedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 82 },
      { ticker: "AVGO", sector: "AI & Semiconductors", signal: "NEUTRAL", evidencePct: 78 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "BULLISH", evidencePct: 84 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 80 },
    ];

    render(<WatchlistRiskGuard rows={concentratedRows} />);

    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(guard).toBeInTheDocument();
    expect(
      within(guard).getByText("PORTFOLIO GUARD · Concentration & Directional Exposure"),
    ).toBeInTheDocument();

    const statusPill = within(guard).getByTestId("risk-guard-status-pill");
    expect(statusPill).toHaveAttribute("data-variant", "amber");
    expect(statusPill).toHaveTextContent("Concentrated · 60% AI & Semiconductors");

    const sectorTile = within(guard).getByTestId("risk-tile-sector");
    expect(sectorTile).toHaveTextContent("Top Sector Weight");
    expect(sectorTile).toHaveTextContent("60%");
    expect(sectorTile).toHaveTextContent("in AI & Semiconductors");
    expect(sectorTile).toHaveTextContent(
      "Correlated drawdown risk if this theme reverses.",
    );

    const evidenceTile = within(guard).getByTestId("risk-tile-evidence");
    expect(evidenceTile).toHaveTextContent("83%");
    expect(evidenceTile).toHaveTextContent("across 5 covered stocks");
  });

  it("shows Balanced Spread neutral pill when 3 sectors are evenly split", () => {
    const balancedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 88 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 76 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 82 },
    ];

    render(<WatchlistRiskGuard rows={balancedRows} />);

    const statusPill = screen.getByTestId("risk-guard-status-pill");
    expect(statusPill).toHaveAttribute("data-variant", "gray");
    expect(statusPill).toHaveTextContent("Balanced Spread · 3 sectors");

    expect(
      screen.queryByText(/Correlated drawdown risk if this theme reverses/i),
    ).not.toBeInTheDocument();
  });

  it("flags one-sided bullish crowding when >= 75% of covered stocks (>= 3) are bullish", () => {
    const crowdedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 88 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "BULLISH", evidencePct: 84 },
      { ticker: "LLY", sector: "Healthcare", signal: "BULLISH", evidencePct: 80 },
      { ticker: "TSLA", sector: "EV & Autonomy", signal: "BEARISH", evidencePct: 72 },
    ];

    render(<WatchlistRiskGuard rows={crowdedRows} />);

    const crowdingTile = screen.getByTestId("risk-tile-crowding");
    expect(crowdingTile).toHaveTextContent("Directional Crowding");
    expect(crowdingTile).toHaveTextContent("75% Bullish");
    expect(crowdingTile).toHaveTextContent("25% Bearish");
    expect(crowdingTile).toHaveTextContent(/One-sided bullish bias/i);
  });

  it("triggers onSelectSector when clicking a sector chip and renders exact supply-chain & bull-vs-hedge links", () => {
    const onSelectSector = vi.fn();
    const rows: WatchlistRiskRow[] = [
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 76 },
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 80 },
      { ticker: "TSLA", sector: "EV & Autonomy", signal: "BEARISH", evidencePct: 85 },
      { ticker: "RIVN", sector: "EV & Autonomy", signal: "BEARISH", evidencePct: 68 },
    ];

    render(
      <WatchlistRiskGuard
        rows={rows}
        activeSector="all"
        onSelectSector={onSelectSector}
      />,
    );

    const semiChip = screen.getByRole("button", {
      name: /AI & Semiconductors · 40% \(2\)/i,
    });
    fireEvent.click(semiChip);
    expect(onSelectSector).toHaveBeenCalledTimes(1);
    expect(onSelectSector).toHaveBeenCalledWith("AI & Semiconductors");

    const shockLink = screen.getByRole("link", {
      name: /Simulate Supply-Chain Shock/i,
    });
    expect(shockLink).toHaveAttribute("href", "/supply-chain");

    // Top bull by evidence is NVDA (92% > AMD 76%); top hedge is TSLA (85% > RIVN 68%)
    const compareLink = screen.getByRole("link", {
      name: /Compare Top Bull vs Top Hedge/i,
    });
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=TSLA",
    );
  });

  it("falls back to top NEUTRAL ticker as hedge when no BEARISH ticker exists", () => {
    const rows: WatchlistRiskRow[] = [
      { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 86 },
      { ticker: "1299.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 78 },
      { ticker: "0005.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 71 },
    ];

    render(<WatchlistRiskGuard rows={rows} />);

    const compareLink = screen.getByRole("link", {
      name: /Compare Top Bull vs Top Hedge/i,
    });
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=1299.HK",
    );
  });
});

describe("FloatingEvidenceChat mobile 390x844 FAB polish", () => {
  it("renders a compact circular icon FAB on mobile while keeping Chat accessible by role", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <FloatingEvidenceChat />
      </QueryClientProvider>,
    );

    const chatBtn = screen.getByRole("button", { name: /chat/i });
    expect(chatBtn).toHaveAttribute("aria-label", "Open Evidence Chat");
    expect(chatBtn.className).toContain("size-11");
    expect(chatBtn.className).toContain("rounded-full");
    expect(chatBtn.className).toContain("bottom-3");
    expect(chatBtn.className).toContain("right-3");
    expect(chatBtn.className).toContain("sm:bottom-5");
    expect(chatBtn.className).toContain("sm:right-5");

    const labelSpan = within(chatBtn).getByText("Chat");
    expect(labelSpan.className).toContain("hidden");
    expect(labelSpan.className).toContain("sm:inline");
  });
});

describe("ListBoard + WatchlistRiskGuard integration", () => {
  it("mounts WatchlistRiskGuard below Coverage Stance Spectrum and filters /list rows when clicking a sector chip", async () => {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 4,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.4,
          change_1w_pct: 5.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 162.0,
          change_1d_pct: 1.1,
          change_1w_pct: 3.0,
          volume: 28_000_000,
          error: null,
        },
        {
          ticker: "AVGO",
          sectors: ["AI & Semiconductors"],
          price: 174.5,
          change_1d_pct: 0.7,
          change_1w_pct: 1.9,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -1.4,
          change_1w_pct: -2.2,
          volume: 4_100_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 1,
      ticker: "NVDA",
      run_id: "run-1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Demand check.",
      key_catalyst: "Orders",
      key_risk: "Supply",
      confidence: 0.86,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-10T10:00:00Z",
      status: "active",
      ...overrides,
    });

    const agents: AgentSummary[] = [
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ];

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue(agents);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", confidence: 0.9 }),
        makeCard({ id: 2, ticker: "AMD", signal: "BULLISH", confidence: 0.8 }),
        makeCard({ id: 3, ticker: "AVGO", signal: "BULLISH", confidence: 0.82 }),
        makeCard({ id: 4, ticker: "LLY", signal: "BEARISH", confidence: 0.88 }),
      ],
      total: 4,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const guard = await screen.findByTestId("watchlist-risk-guard");
    expect(within(guard).getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Concentrated · 75% AI & Semiconductors",
    );
    expect(within(guard).getByTestId("risk-tile-crowding")).toHaveTextContent(
      /One-sided bullish bias/i,
    );
    expect(
      within(guard).getByRole("link", { name: /Compare Top Bull vs Top Hedge/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=LLY");

    // Clicking the Healthcare chip filters the table to LLY only
    fireEvent.click(
      within(guard).getByRole("button", { name: /Healthcare · 25% \(1\)/i }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Ask Evidence Chat about LLY" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Ask Evidence Chat about NVDA" }),
      ).not.toBeInTheDocument();
    });
  });
});
